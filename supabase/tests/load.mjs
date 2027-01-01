// Load test against the LOCAL copy only. Each simulated device does what the real apps do:
// a change anywhere -> a "something changed" signal -> every device asks what changed.
// OPEN_OVER=30 spreads the opening over 30 s, ORDERS_PER_S=1 sets the pace (normally 2 a second per 100 devices).
//   node supabase/tests/load.mjs <old|new> <devices> <seconds>
import crypto from 'node:crypto';
const [how = 'old', devices = '100', seconds = '30'] = process.argv.slice(2), OPEN = +(process.env.OPEN_OVER || 3) * 1000;
const N = +devices, LEN = +seconds * 1000, URL_ = 'http://127.0.0.1:53000';
const SECRET = process.env.LOCAL_JWT_SECRET;
if (!SECRET) throw new Error('Run it through supabase/tests/run.sh');
const b64 = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
const token = (id, role) => { const b = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 7200, app_metadata: { role, staff_id: id } }); return b + '.' + crypto.createHmac('sha256', SECRET).update(b).digest('base64url'); };
const roleOf = (n) => (n % 20 === 0 ? 'admin' : n % 5 === 1 ? 'kitchen' : n % 5 === 2 ? 'bar' : 'server');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const stat = {}; let bytes = 0, requests = 0; const errors = {};
async function call(d, name, path, body, method = 'POST') {
  const t = performance.now(); requests += 1; let out = null;
  try {
    const r = await fetch(URL_ + path, { method, headers: { Authorization: 'Bearer ' + d.token, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify(body), signal: AbortSignal.timeout(12000) });
    const text = await r.text(); bytes += text.length;
    if (!r.ok) { const k = name + ': ' + text.slice(0, 110); errors[k] = (errors[k] || 0) + 1; } else out = text ? JSON.parse(text) : {};
  } catch (e) { const k = name + ': ' + e.name; errors[k] = (errors[k] || 0) + 1; }
  (stat[name] = stat[name] || []).push(performance.now() - t);
  return out;
}
const all = Array.from({ length: N }, (_, i) => ({ id: 's' + (i + 1), role: roleOf(i + 1), token: token('s' + (i + 1), roleOf(i + 1)), since: 0, ver: 0, dash: 0 }));
// Half the devices are phones, half are the website.
const READ = (d) => (how === 'old' || +d.id.slice(1) % 2 ? '/rpc/sync_delta' : '/rpc/app_changes');
let running = true, seq = 0, saved = 0;
const take = (d, r) => { if (r) { d.ver = r.ver; d.since = r.now - 2000; if (r.mine) d.mine = r.mine; } };
async function pull(d) {
  if (d.busy) { d.again = true; return; }
  d.busy = true;
  do {
    d.again = false;
    const t = performance.now();
    take(d, await call(d, 'read changes', READ(d), { since_ms: d.since, client_ver: d.ver })); d.last = performance.now() - t;
    const wantsDash = how === 'old' ? true : d.role === 'admin';
    if (wantsDash && Date.now() - d.dash > 20000) { d.dash = Date.now(); await call(d, 'dashboard', '/rpc/dashboard_stats', {}); }
  } while (d.again && running && how === 'old');
  d.busy = false;
  if (d.again && running) { d.again = false; later(d); }
}
// Old apps wait 300 ms after a signal. New apps spread out, and wait longer when the server is slow to answer.
function later(d) { if (!d.timer) d.timer = setTimeout(() => { d.timer = null; if (running) pull(d); }, how === 'old' ? 300 : 250 + Math.random() * (750 + Math.min(10000, 8 * (d.last || 0)))); }
function signal(v) { for (const d of all) { if (how === 'new' && v && d.mine === v) continue; later(d); } }
const tables = Array.from({ length: 60 }, (_, i) => i + 1);
async function order(d) {
  const k = 'x' + process.pid + '-' + (seq += 1), n = tables[seq % 60], o = 'open' + n, t = 't' + n;
  const rows = [1, 2, 3, 4].map((x) => ({ id: k + x, order_id: o, table_id: t, menu_id: 'm' + (1 + (seq * 7 + x) % 150), name: 'x', qty: 1, price: 1, station: 'kitchen', status: 'received' }));
  const t0 = performance.now();
  if (how === 'old') {
    await call(d, 'save step', '/order_items', rows); signal();
    await call(d, 'save step', '/dining_tables?id=eq.' + t, { status: 'waiting' }, 'PATCH'); signal();
    await call(d, 'save step', '/notes', Array.from({ length: Math.ceil(N / 5) }, (_, x) => ({ id: 'n' + k + '-' + x, to_staff: 's' + (1 + x * 5), msg: `Table ${n}: 4 new dishes` }))); signal();
  } else {
    const r = await call(d, 'save step', '/rpc/save_changes', { ops: [{ op: 'insert', table: 'order_items', rows }, { op: 'update', table: 'dining_tables', ids: [t], row: { status: 'waiting' } }], since_ms: d.since, client_ver: d.ver });
    take(d, r); signal(r && r.ver);
  }
  (stat['send an order'] = stat['send an order'] || []).push(performance.now() - t0); saved += 1;
}
// Everyone opens the app within three seconds, or within OPEN_OVER seconds.
await Promise.all(all.map(async (d) => { await wait(Math.random() * OPEN); take(d, await call(d, 'open the app', READ(d), { since_ms: 0, client_ver: 0 })); }));
const waiters = all.filter((d) => d.role === 'server'), end = Date.now() + LEN, gap = process.env.ORDERS_PER_S ? 1000 / process.env.ORDERS_PER_S : 50000 / N, began = Date.now(), jobs = [], opened = requests;
while (Date.now() < end) { jobs.push(order(waiters[seq % waiters.length])); await wait(gap); }
await Promise.all(jobs); const took = (Date.now() - began) / 1000; await wait(1500); running = false; all.forEach((d) => clearTimeout(d.timer));
const q = (a, p) => Math.round([...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))]);
console.log(`\n${how} apps, ${N} devices, ${saved} orders in ${took.toFixed(0)} s: ${requests} requests (${((requests - opened) / took).toFixed(0)}/s), ${(bytes / 1e6).toFixed(1)} MB sent to devices`);
console.table(Object.fromEntries(Object.entries(stat).map(([k, a]) => [k, { count: a.length, 'typical ms': q(a, 0.5), 'slowest 5% ms': q(a, 0.95), 'worst ms': q(a, 1) }])));
console.log('errors:', Object.keys(errors).length ? errors : 'none');
process.exit(0);
