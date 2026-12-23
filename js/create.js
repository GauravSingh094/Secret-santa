// Organizer page: collect names, draw, hand out links. Never receives or shows who got whom.
const KEY = 'ss-organizer'; // this browser remembers the organizer's links and redraw key
let names = [], saved = disk.get(KEY);
const f = { name: $('#gname'), budget: $('#budget'), date: $('#date') };
const now = new Date();
f.date.min = new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
$('#preview').hidden = !PREVIEW;

const fail = (msg, input) => { $('#error').textContent = msg; if (input) { input.setAttribute('aria-invalid', 'true'); input.focus(); } return false; };
const clearFail = () => { $('#error').textContent = ''; document.querySelectorAll('[aria-invalid]').forEach(i => i.removeAttribute('aria-invalid')); };
$('#form').addEventListener('input', clearFail);

function count() {
  const n = names.length;
  $('#count').textContent = n < 3 ? `${n ? n + ' so far. ' : ''}You need at least 3 people.` : `${n} people in the draw.`;
}
function tag(name) {
  const li = el('li', 'tag'), x = el('button', '', '×');
  li.append(el('span', '', name), x);
  x.type = 'button'; x.setAttribute('aria-label', `Remove ${name}`);
  x.onclick = () => {
    names = names.filter(n => n !== name); count(); clearFail(); $('#person').focus();
    if (CALM) li.remove(); else { li.style.pointerEvents = 'none'; gsap.to(li, { y: 60, rotation: 25, autoAlpha: 0, duration: .35, ease: 'power2.in', onComplete: () => li.remove() }); }
  };
  $('#tags').append(li);
  if (!CALM) gsap.from(li, { y: -50, rotation: -30, autoAlpha: 0, duration: .9, ease: 'elastic.out(1,.55)', clearProps: 'all' });
}
function add() {
  const input = $('#person'), name = cleanName(input.value); clearFail();
  if (!name) return fail('Type a name first.', input);
  if (names.some(n => sameName(n, name))) return fail(`${name} is already in. Add a surname or initial if it’s someone else.`, input);
  if (names.length >= 100) return fail('That’s the limit: 100 people per group.', input);
  names.push(name); tag(name); count(); input.value = ''; input.focus(); return true;
}
$('#add').onclick = add;
$('#person').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } };

$('#form').onsubmit = async e => {
  e.preventDefault(); clearFail();
  if ($('#person').value.trim() && !add()) return; // a name typed but not added yet
  const d = { name: f.name.value.trim(), budget: f.budget.value.trim(), date: f.date.value, names };
  if (!d.name) return fail('Give the group a name.', f.name);
  if (!d.budget) return fail('Set a gift budget.', f.budget);
  if (!d.date) return fail('Pick an exchange date.', f.date);
  if (d.date < f.date.min) return fail('That date has already passed.', f.date);
  if (names.length < 3) return fail('Add at least 3 people.', $('#person'));

  $('#draw').disabled = true;
  try {
    const [res] = await Promise.all([store.draw(d, saved), drawShow(names)]);
    saved = { ...d, ...res }; disk.set(KEY, saved);
    showLinks();
    $('#result h1').focus();
    if (!CALM) confetti({ particleCount: 90, spread: 100, origin: { y: .35 }, colors: ['#FFD166', '#C1121F', '#ffffff'] });
  } catch (err) { fail(err.message); }
  finally { $('#drawing').hidden = true; $('#draw').disabled = false; }
};

// Names spiral into the sack, the sack shakes, sparks fly.
function drawShow(list) {
  const box = $('#drawing'), swirl = $('#swirl'); box.hidden = false; swirl.replaceChildren();
  if (CALM) return Promise.resolve();
  const R = Math.min(innerWidth * .4, innerHeight * .27, 330), tl = gsap.timeline();
  list.slice(0, 24).forEach((n, i, all) => {
    const t = el('span', 'tag', n), s = { a: i / all.length * 6.283, r: R, k: 1 }; swirl.append(t);
    const place = () => gsap.set(t, { xPercent: -50, yPercent: -50, x: Math.cos(s.a) * s.r, y: Math.sin(s.a) * s.r * .55 - (R * .75) * Math.min(1, s.r / R), scale: s.k });
    place();
    tl.from(t, { autoAlpha: 0, duration: .4 }, i * .03)
      .to(s, { a: s.a + 9, r: 0, k: .15, duration: 1.7, ease: 'power2.in', onUpdate: place }, .35 + i * .045)
      .to(t, { autoAlpha: 0, duration: .08 }, 2.0 + i * .045);
  });
  const spark = () => confetti({ particleCount: 40, spread: 75, startVelocity: 34, scalar: .8, shapes: ['star'], origin: { y: .56 }, colors: ['#FFD166', '#fff3cf'], zIndex: 60 });
  tl.from('#sack', { y: 260, duration: .7, ease: 'back.out(1.4)' }, 0)
    .to('#sack', { keyframes: { rotation: [0, -9, 8, -10, 9, -6, 5, 0], scaleY: [1, .94, 1.05, .93, 1.05, .97, 1.02, 1] }, duration: 1.1, ease: 'none' }, 1.75 + Math.min(list.length, 24) * .045)
    .call(spark, null, '<.1').call(spark, null, '<.45');
  return new Promise(done => tl.eventCallback('onComplete', done));
}

function showLinks() {
  $('#form').hidden = true; $('#result').hidden = false; $('#sure').hidden = true; scrollTo(0, 0);
  $('#summary').textContent = `${saved.name} · ${saved.budget} · ${niceDate(saved.date)}`;
  $('#links').replaceChildren(...saved.links.map(({ name, token }) => {
    const link = new URL('reveal.html#' + token, location.href).href;
    const li = el('li'), copy = el('button', 'btn green', 'Copy link'), wa = el('a', 'btn wa', 'WhatsApp');
    copy.setAttribute('aria-label', `Copy ${name}’s link`); wa.setAttribute('aria-label', `Share ${name}’s link on WhatsApp`);
    copy.onclick = async () => {
      try { await navigator.clipboard.writeText(link); copy.textContent = 'Copied'; setTimeout(() => { copy.textContent = 'Copy link'; }, 1800); }
      catch { prompt(`Copy ${name}’s link`, link); } // clipboard is blocked on plain http
    };
    wa.href = 'https://wa.me/?text=' + encodeURIComponent(`Hi ${name}! Your Secret Santa name for ${saved.name} is wrapped and waiting. Only open it yourself: ${link}`);
    wa.target = '_blank'; wa.rel = 'noopener';
    li.append(el('b', '', name), copy, wa);
    if (PREVIEW) { const go = el('a', 'link', 'Open'); go.href = 'reveal.html#' + token; go.setAttribute('aria-label', `Open ${name}’s gift`); li.append(go); }
    return li;
  }));
}
function showForm(again) {
  $('#form').hidden = false; $('#result').hidden = true; $('#warn').hidden = $('#cancel').hidden = !again;
  $('#tags').replaceChildren(); names = again ? [...saved.names] : []; names.forEach(tag); count();
  for (const k in f) f[k].value = again ? saved[k] : '';
  clearFail(); scrollTo(0, 0);
}
$('#redraw').onclick = () => showForm(true);
$('#cancel').onclick = showLinks;
$('#fresh').onclick = () => { $('#sure').hidden = false; $('#yes').focus(); };
$('#no').onclick = () => { $('#sure').hidden = true; };
$('#yes').onclick = () => { saved = null; disk.set(KEY, null); showForm(false); };

if (saved) showLinks(); else showForm(false);
