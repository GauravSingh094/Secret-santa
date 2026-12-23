// Shared atmosphere: snow, string lights, music toggle.
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, el = document) => el.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const niceDate = d => new Date(d + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

// Falling snow. window.snow.wind and .fade let the landing page steer it.
const snow = window.snow = { wind: 0, fade: 1 };
(function () {
  const c = $('#snow');
  if (!c || CALM) return;
  const x = c.getContext('2d'); let W, H, flakes, last = 0;
  const size = () => {
    const d = Math.min(devicePixelRatio, 2);
    W = innerWidth; H = innerHeight; c.width = W * d; c.height = H * d; x.setTransform(d, 0, 0, d, 0, 0); x.fillStyle = '#fff';
    flakes = Array.from({ length: Math.min(170, W * H / 6500) }, () => {
      const z = Math.random() ** 2.2; // most flakes are far away: small, slow, faint
      return { x: Math.random() * W, y: Math.random() * H, z, r: .7 + z * 3.4, p: Math.random() * 6.3 };
    });
  };
  const tick = t => {
    requestAnimationFrame(tick);
    const dt = Math.min(50, t - last) / 16.7; last = t;
    x.clearRect(0, 0, W, H);
    if (snow.fade <= 0.01) return;
    for (const f of flakes) {
      f.y += (.35 + f.z * 1.7) * dt; f.x += (Math.sin(t / 1400 + f.p) * .35 + snow.wind * (.3 + f.z)) * dt;
      if (f.y > H + 5) { f.y = -5; f.x = Math.random() * W; }
      if (f.x > W + 5) f.x = -5; else if (f.x < -5) f.x = W + 5;
      x.globalAlpha = (.35 + f.z * .5) * snow.fade;
      x.beginPath(); x.arc(f.x, f.y, f.r, 0, 6.3); x.fill();
    }
  };
  size(); addEventListener('resize', size); requestAnimationFrame(tick);
})();

// String lights: bulbs hung on repeating swags.
(function () {
  const box = $('.lights'); if (!box) return;
  const swags = Math.max(2, Math.round(innerWidth / 300)), per = 7;
  let wire = 'M0 6';
  for (let s = 0; s < swags; s++) {
    wire += `Q${(s + .5) * 100} 62 ${(s + 1) * 100} 6`;
    for (let i = 0; i < per; i++) {
      const u = (i + .5) / per, b = el('i');
      b.style.cssText = `left:${(s + u) / swags * 100}%;top:${6 + 112 * u * (1 - u)}px;--d:${(-Math.random() * 4).toFixed(2)}s;--c:var(--b${(s * per + i) % 4})`;
      box.append(b);
    }
  }
  box.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 ${swags * 100} 70" preserveAspectRatio="none"><path d="${wire}" vector-effect="non-scaling-stroke"/></svg>`);
})();

// Music box: "Jingle Bells" (1857, public domain) played with oscillators. Off until asked for.
(function () {
  const btn = $('#music'); if (!btn) return;
  // [semitones from C5, beats]
  const tune = [4,1,4,1,4,2, 4,1,4,1,4,2, 4,1,7,1,0,1.5,2,.5,4,4, 5,1,5,1,5,1.5,5,.5,5,1,4,1,4,1,4,.5,4,.5, 4,1,2,1,2,1,4,1,2,2,7,2,
                4,1,4,1,4,2, 4,1,4,1,4,2, 4,1,7,1,0,1.5,2,.5,4,4, 5,1,5,1,5,1.5,5,.5,5,1,4,1,4,1,4,.5,4,.5, 7,1,7,1,5,1,2,1,0,4];
  const bass = [0,0,0,0,5,0,2,7, 0,0,0,0,5,0,7,0]; // one root per bar
  const beat = .42; let ac, out, timer;
  const ding = (semi, t, vol, len) => [[1, 1], [3.01, .22], [5.4, .07]].forEach(([mul, g]) => {
    const o = ac.createOscillator(), a = ac.createGain();
    o.frequency.value = 523.25 * 2 ** (semi / 12) * mul;
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(vol * g, t + .006); a.gain.exponentialRampToValueAtTime(.0001, t + len / mul ** .5);
    o.connect(a).connect(out); o.start(t); o.stop(t + len);
  });
  const play = () => {
    let t = ac.currentTime + .1; const start = t;
    for (let i = 0; i < tune.length; i += 2) { ding(tune[i], t, .16, 1.6); t += tune[i + 1] * beat; }
    bass.forEach((s, bar) => [0, 7, 12, 7].forEach((k, q) => ding(s - 24 + k, start + (bar * 4 + q) * beat, .07, 1.2)));
    timer = setTimeout(play, (t - start) * 1000);
  };
  btn.onclick = async () => {
    const on = btn.getAttribute('aria-pressed') !== 'true';
    btn.setAttribute('aria-pressed', on);
    if (!on) { clearTimeout(timer); await ac.close(); ac = null; return; }
    ac = new AudioContext(); out = ac.createGain(); out.gain.value = .5; out.connect(ac.destination); play();
  };
})();
