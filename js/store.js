// The only code that talks to the backend. Preview mode mirrors the SQL functions in localStorage.
const PREVIEW = !SUPABASE_URL;

// localStorage can be blocked (private windows, embedded pages); the page must still work for this visit.
const memory = {};
const disk = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return memory[k] || null; } },
  set(k, v) { memory[k] = v; try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* memory only */ } },
};

const cleanName = s => s.trim().replace(/\s+/g, ' ');
const sameName = (a, b) => cleanName(a).toLowerCase() === cleanName(b).toLowerCase();

async function rpc(fn, args) {
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    });
  } catch { throw new Error('No connection. Check your internet and try again.'); }
  const body = await res.text();
  if (res.ok) return body ? JSON.parse(body) : null;
  let err = {};
  try { err = JSON.parse(body); } catch { /* not JSON: use the generic message */ }
  // P0001 is a message written in supabase.sql for people to read
  throw new Error(err.code === 'P0001' ? err.message : 'Something went wrong on our side. Please try again.');
}

// ---- preview mode ----
const randomInt = max => { // unbiased
  const limit = 2 ** 32 - (2 ** 32 % max), a = new Uint32Array(1);
  do crypto.getRandomValues(a); while (a[0] >= limit);
  return a[0] % max;
};
const token = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('');

// Shuffle, then each person gives to the next and the last gives to the first. Returns receiver index per giver index.
function drawPairs(n) {
  for (;;) {
    const order = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i--) { const j = randomInt(i + 1); [order[i], order[j]] = [order[j], order[i]]; }
    const receiver = [];
    order.forEach((p, i) => { receiver[p] = order[(i + 1) % n]; });
    if (new Set(receiver).size === n && receiver.every((r, giver) => r !== giver)) return receiver;
  }
}
const previewDb = () => disk.get('ss-preview') || {};
function previewDraw(id, d) {
  const receiver = drawPairs(d.names.length), db = previewDb();
  for (const t in db) if (db[t].id === id) delete db[t];
  const links = d.names.map((name, i) => {
    const t = token();
    db[t] = { id, name, receiver: d.names[receiver[i]], group: d.name, budget: d.budget, date: d.date, seen: false };
    return { name, token: t };
  });
  disk.set('ss-preview', db);
  return { group_id: id, admin_token: 'preview', links };
}

// ---- used by the pages ----
const store = {
  draw(d, admin) { // d = {name, budget, date, names}; admin = {group_id, admin_token} when redrawing
    if (PREVIEW) return Promise.resolve(previewDraw(admin ? admin.group_id : token(), d));
    const args = { p_name: d.name, p_budget: d.budget, p_date: d.date, p_names: d.names };
    return admin ? rpc('redraw_group', { p_group: admin.group_id, p_admin: admin.admin_token, ...args }) : rpc('create_group', args);
  },
  reveal: async t => PREVIEW ? (previewDb()[t] || null) : rpc('reveal', { p_token: t }),
  async markSeen(t) {
    if (!PREVIEW) return rpc('mark_seen', { p_token: t });
    const db = previewDb(); db[t].seen = true; disk.set('ss-preview', db);
  },
};
