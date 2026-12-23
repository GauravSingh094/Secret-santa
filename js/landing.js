// The scroll story: a rendered camera flight, scrubbed frame by frame on a canvas.
const VALLEY = 87, ROOM = 39, FRAMES = VALLEY + ROOM;
const stage = $('#stage'), canvas = $('#film'), ctx = canvas.getContext('2d'), world = $('#world');
const film = { f: 0 }; // where the scroll says we are
let shown = 0;          // what is on the canvas, easing toward it
let set, frames = [], W, H;

const url = (s, i) => `img/film/${s}_${i < VALLEY ? 'v' : 'r'}_${String(i < VALLEY ? i : i - VALLEY).padStart(2, '0')}.webp`;

function load(s) {
  set = s; const mine = frames = [];
  // coarse to fine, so a fast scroller always has something close to show
  const order = CALM ? [0] : [...new Set([0, 8, 4, 2, 1].flatMap(step => step ? Array.from({ length: Math.ceil(FRAMES / step) }, (_, i) => i * step) : [0, FRAMES - 1]))];
  let next = 0;
  const pull = () => {
    if (next >= order.length || mine !== frames) return;
    const i = order[next++], im = new Image();
    im.onload = () => { mine[i] = im; if (mine === frames) draw(); pull(); };
    im.onerror = pull;
    im.src = url(s, i);
  };
  for (let k = 0; k < 6; k++) pull();
}
function nearest(i) {
  for (let d = 0; d < FRAMES; d++) { if (frames[i - d]) return frames[i - d]; if (frames[i + d]) return frames[i + d]; }
}
function draw() {
  const i = Math.floor(shown), a = nearest(i); if (!a) return;
  const put = im => { // object-fit: cover
    const s = Math.max(W / im.width, H / im.height), w = im.width * s, h = im.height * s;
    ctx.drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
  };
  ctx.globalAlpha = 1; put(a);
  const mix = shown - i, b = frames[i + 1];
  if (mix > .02 && b && a === frames[i]) { ctx.globalAlpha = mix; put(b); }
}
function size() {
  const d = Math.min(devicePixelRatio, 1.5); W = canvas.width = stage.clientWidth * d; H = canvas.height = stage.clientHeight * d;
  const s = W > H ? 'l' : 'p', [w, h] = s === 'l' ? [1024, 576] : [540, 960], k = Math.max(W / w, H / h) / d;
  // #world has the same box as the covered picture, so the sleigh can be placed relative to the moon
  world.style.width = w * k + 'px'; world.style.height = h * k + 'px'; world.dataset.set = s;
  if (s !== set) load(s); else draw();
}
size(); addEventListener('resize', size);

if (CALM) {
  document.body.classList.add('calm'); // CSS shows the title and the button together on a still picture
} else {
  gsap.registerPlugin(ScrollTrigger);
  const lenis = new Lenis({ lerp: .09 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(t => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0);
  ScrollTrigger.config({ ignoreMobileResize: true });

  gsap.from('.hero > *', { y: 26, autoAlpha: 0, duration: 1.1, stagger: .14, ease: 'power3.out', delay: .15 });

  const moonY = () => (world.dataset.set === 'l' ? 32.8 : 37);
  const tl = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: stage, pin: true, start: 'top top', end: '+=620%', scrub: .6, invalidateOnRefresh: true },
  });
  tl.to(film, { f: 26, duration: 30 }, 0)               // drift through the valley
    .to(film, { f: VALLEY - 1, duration: 40 }, 30)      // to the house and down the chimney
    .to(film, { f: FRAMES - 1, duration: 22 }, 70)      // out of the fire, into the room
    .to({}, { duration: 8 }, 92)
    .to('#halo', { opacity: 0, duration: 5 }, 27)
    .to('#intro', { autoAlpha: 0, yPercent: -12, duration: 6 }, 2)
    // Santa crosses the moon
    .fromTo('#sleigh', { left: '-45%', top: () => moonY() + 16 + '%', rotation: -13 }, { left: '50%', top: () => moonY() + '%', rotation: -5, duration: 13, ease: 'sine.out' }, 5)
    .to('#sleigh', { left: '150%', top: () => moonY() - 12 + '%', rotation: -13, duration: 13, ease: 'sine.in' }, 18)
    .fromTo('#say1', { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 4 }, 30).to('#say1', { autoAlpha: 0, y: -40, duration: 3 }, 41)
    .fromTo('#say2', { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 3 }, 50).to('#say2', { autoAlpha: 0, scale: 1.5, duration: 4 }, 57)
    .to(snow, { fade: 0, duration: 5 }, 58)
    .fromTo('#flash', { opacity: 0 }, { opacity: 1, duration: 5, ease: 'power2.in' }, 65).to('#flash', { opacity: 0, duration: 7 }, 70)
    .fromTo('#land', { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 6 }, 86);
  // While moving, blend neighbouring frames. At rest, settle on a rendered frame (every other one) so it is sharp.
  let lastF = 0, still = 0;
  const settle = f => { const base = f < VALLEY - .5 ? 0 : VALLEY; return base + 2 * Math.round((f - base) / 2); };
  gsap.ticker.add((t, ms) => {
    still = film.f === lastF ? still + ms : 0; lastF = film.f;
    const goal = still > 90 ? Math.min(FRAMES - 1, settle(film.f)) : film.f, gap = goal - shown;
    if (!gap) return;
    shown = Math.abs(gap) < .02 ? goal : shown + gap * (1 - Math.exp(-ms / 60)); draw();
  });
  // gusts follow scroll speed
  gsap.ticker.add(() => { snow.wind += (Math.max(-3, Math.min(3, lenis.velocity * .05)) - snow.wind) * .05; });
}
