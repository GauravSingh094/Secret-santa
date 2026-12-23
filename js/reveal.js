// Participant page. The token sits after the #, so it never appears in server logs or referrers.
const id = location.hash.slice(1), gift = $('#gift'), g = $('canvas', gift).getContext('2d'), LAST = 19;
addEventListener('hashchange', () => location.reload());
const frames = Array.from({ length: LAST + 1 }, (_, i) => { const im = new Image(); im.src = `img/gift/g${String(i).padStart(2, '0')}.webp`; return im; });
const show = i => { const im = frames[Math.round(i)]; if (im.complete && im.naturalWidth) { g.clearRect(0, 0, 480, 576); g.drawImage(im, 0, 0); } };
let me, opened = false, idle;

const seenState = () => {
  $('#seen').textContent = me.seen ? 'Seen' : 'Mark as seen'; $('#seen').disabled = me.seen;
  $('#seenNote').textContent = me.seen ? 'You can come back to this link any time.' : '';
};

async function open() {
  if (opened) return; opened = true;
  ['wheel', 'touchmove'].forEach(e => removeEventListener(e, open));
  if (idle) idle.kill();
  const result = () => { $('#ready').hidden = true; $('#card').hidden = false; document.body.classList.add('opened'); gift.disabled = true; $('#receiver').focus({ preventScroll: true }); };
  if (CALM) { show(LAST); return result(); }
  await Promise.all(frames.map(im => im.decode().catch(() => {}))); // slow phone: wait so the lid never skips
  const s = { i: 0 };
  gsap.timeline()
    .to('#ready', { autoAlpha: 0, duration: .3 }, 0)
    .to(gift, { keyframes: { rotation: [0, -4, 4, -5, 5, 0], y: [0, 0, 0, 0, 0, 0] }, duration: .55 }, 0)
    .to(s, { i: LAST, duration: 1.1, ease: 'power2.out', onUpdate: () => show(s.i) }, .5)
    .call(burst, null, .62)
    .call(result, null, 1.0)
    .fromTo('#card', { y: 160, scale: .5, autoAlpha: 0 }, { y: 0, scale: 1, autoAlpha: 1, duration: 1, ease: 'back.out(1.5)' }, 1.02);
}
function burst() {
  const y = .68, base = { origin: { y }, disableForReducedMotion: true };
  confetti({ ...base, particleCount: 130, spread: 80, startVelocity: 52, colors: ['#C1121F', '#FFD166', '#2f7a58', '#ffffff'] });
  confetti({ ...base, particleCount: 70, spread: 140, startVelocity: 34, gravity: .35, drift: .4, ticks: 420, scalar: .7, shapes: ['circle'], colors: ['#ffffff', '#dbe7ff'] }); // snow
  confetti({ ...base, particleCount: 26, spread: 100, startVelocity: 40, shapes: ['star'], colors: ['#FFD166'] });
}

$('#seen').onclick = async () => {
  $('#seen').disabled = true;
  try { await store.markSeen(id); me.seen = true; seenState(); }
  catch (e) { $('#seenNote').textContent = e.message; $('#seen').disabled = false; }
};
gift.onclick = open;

(async () => {
  try { me = id ? await store.reveal(id) : null; }
  catch (e) { $('#hi').textContent = 'The sleigh is stuck'; $('#hint').textContent = e.message; return; }
  if (!me) { $('#hi').textContent = 'This gift isn’t here'; $('#hint').textContent = 'The link may be cut short, or names were drawn again. Ask your organizer for a new one.'; return; }
  $('#hi').textContent = `Hi ${me.name}, ready?`; $('#hint').textContent = me.seen ? 'Tap the box to look again.' : 'Tap the box to open it.';
  $('#receiver').textContent = me.receiver; $('#budget').textContent = me.budget; $('#date').textContent = niceDate(me.date); seenState();
  gift.hidden = false; if (frames[0].complete) show(0); frames[0].onload = () => { if (!opened) show(0); };
  addEventListener('wheel', open, { passive: true }); addEventListener('touchmove', open, { passive: true });
  if (!CALM) { gsap.from(gift, { y: -500, duration: 1.1, ease: 'bounce.out' }); idle = gsap.to(gift, { keyframes: { rotation: [0, -3, 3, -2, 2, 0] }, duration: .6, repeat: -1, repeatDelay: 2.2, delay: 1.8 }); }
})();
