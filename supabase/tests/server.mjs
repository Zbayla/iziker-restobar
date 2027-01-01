// A stand-in for Supabase on this computer, to click through the website and the phone app against the LOCAL test database.
//   1. supabase/tests/run.sh new 20 5 supabase/migrations/*.sql     (starts the database and its API)
//   2. LOCAL_JWT_SECRET=... node supabase/tests/server.mjs <phone build folder>
// Website: http://127.0.0.1:8790   Phone app: http://127.0.0.1:8791   Any PIN works. Never point this at a real project.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeKeys } from '../functions/push-dispatch/webpush.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ws_ = createRequire(path.join(root, 'mobile/package.json'))('ws'), WebSocketServer = ws_.WebSocketServer || ws_.Server;
const API = 'http://127.0.0.1:53000', SECRET = process.env.LOCAL_JWT_SECRET, LIVE = /https:\/\/[a-z0-9]{20}\.supabase\.co/g;
if (!SECRET) throw new Error('LOCAL_JWT_SECRET is missing');
const b64 = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
const sign = (claims) => { const b = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ exp: Math.floor(Date.now() / 1000) + 3600, ...claims }); return b + '.' + crypto.createHmac('sha256', SECRET).update(b).digest('base64url'); };
const service = sign({ role: 'service_role', exp: Math.floor(Date.now() / 1000) + 86400 });
const api = async (url, init = {}) => { const r = await fetch(API + url, { ...init, headers: { Authorization: 'Bearer ' + service, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates', ...init.headers } }); return r.status === 204 || r.status === 201 ? null : r.json(); };
const keys = await makeKeys();
const users = new Map();
async function user(id) {
  const [p] = await api('/staff_profiles?id=eq.' + encodeURIComponent(id));
  return p && !p.locked && !p.deleted_at ? { id: crypto.randomUUID(), aud: 'authenticated', role: 'authenticated', email: id + '@staff.iziker.app', app_metadata: { role: p.role, staff_id: id }, user_metadata: { name: p.name }, created_at: new Date().toISOString() } : null;
}
const session = (u) => { const refresh = crypto.randomUUID(); users.set(refresh, u); return { access_token: sign({ role: 'authenticated', sub: u.id, app_metadata: u.app_metadata, user_metadata: u.user_metadata }), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: refresh, user: u }; };
const claims = (req) => { try { return JSON.parse(Buffer.from(req.headers.authorization.split('.')[1], 'base64url')); } catch { return {}; } };
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.ttf': 'font/ttf', '.wasm': 'application/wasm' };

async function staff(b) {
  const pin = String(crypto.randomInt(100000, 1000000));
  if (b.action === 'create') { await api('/staff_profiles', { method: 'POST', body: JSON.stringify({ id: 'u' + pin, name: b.name, role: b.role }) }); return { id: 'u' + pin, pin }; }
  if (b.action === 'setpin') return { ok: true, pin };
  const row = b.action === 'lock' ? { locked: !!b.off } : b.action === 'delete' ? { locked: true, deleted_at: new Date().toISOString() } : { name: b.name, role: b.role };
  await api('/staff_profiles?id=eq.' + b.id, { method: 'PATCH', body: JSON.stringify(row) });
  return { ok: true };
}
const sockets = new Set();
const serve = (port, folder) => {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x'), chunks = []; for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks).toString(), head = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
    const json = (x, status = 200) => { res.writeHead(status, { ...head, 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
    try {
      if (req.method === 'OPTIONS') { res.writeHead(200, head); return res.end(); }
      if (url.pathname === '/auth/v1/token') {
        const b = JSON.parse(body), u = url.searchParams.get('grant_type') === 'password' ? await user(b.email.split('@')[0]) : users.get(b.refresh_token);
        return u ? json(session(u)) : json({ code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400);
      }
      if (url.pathname.startsWith('/auth/v1/')) return json({});
      if (url.pathname === '/functions/v1/admin-staff') return claims(req).app_metadata?.role === 'admin' ? json(await staff(JSON.parse(body))) : json({ error: 'Admins only' }, 403);
      if (url.pathname === '/functions/v1/push-dispatch') return json({ ok: true, key: keys.publicKey });
      if (url.pathname.startsWith('/rest/v1/')) {
        // The public key of the real project means "visitor" here.
        const who = claims(req).role === 'authenticated' ? { Authorization: req.headers.authorization } : {};
        const pass = Object.fromEntries(['content-type', 'prefer', 'accept'].filter((k) => req.headers[k]).map((k) => [k, req.headers[k]]));
        const r = await fetch(API + url.pathname.slice(8) + url.search, { method: req.method, headers: { ...pass, ...who }, body: body || undefined });
        if (!r.ok) console.log(req.method, url.pathname, r.status, (await r.clone().text()).slice(0, 200));
        res.writeHead(r.status, { ...head, 'Content-Type': 'application/json', ...(r.headers.get('content-range') ? { 'Content-Range': r.headers.get('content-range') } : {}) }); return res.end(Buffer.from(await r.arrayBuffer()));
      }
      let file = path.join(folder, path.normalize(decodeURIComponent(url.pathname)));
      if (!file.startsWith(folder) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(folder, 'index.html');
      let data = fs.readFileSync(file);
      if (/\.(js|html)$/.test(file)) data = data.toString().replace(LIVE, `http://127.0.0.1:${port}`);
      res.writeHead(200, { 'Content-Type': TYPE[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(data);
    } catch (e) { console.error(e); json({ message: String(e) }, 500); }
  }).listen(port, '127.0.0.1');
  new WebSocketServer({ server }).on('connection', (ws) => {
    ws.on('message', (raw) => {
      const m = JSON.parse(raw), list = Array.isArray(m), [join, ref, topic, event] = list ? m : [m.join_ref, m.ref, m.topic, m.event], response = { status: 'ok', response: { postgres_changes: [] } };
      if (event === 'phx_join') { ws.say = (v) => { const p = { type: 'broadcast', event: 'ver', payload: { v } }; ws.send(JSON.stringify(list ? [null, null, topic, 'broadcast', p] : { topic, event: 'broadcast', payload: p, ref: null })); }; }
      ws.send(JSON.stringify(list ? [join, ref, topic, 'phx_reply', response] : { topic, event: 'phx_reply', ref, payload: response }));
    });
    sockets.add(ws); ws.on('close', () => sockets.delete(ws));
  });
};
serve(8790, path.join(root, 'site')); if (process.argv[2]) serve(8791, path.resolve(process.argv[2]));
// The real database announces each change itself; here its version number is watched.
let last = 0;
setInterval(async () => { const v = await api('/rpc/sync_ver', { method: 'POST', body: '{}' }).catch(() => last); if (typeof v === 'number' && v !== last) { last = v; sockets.forEach((w) => w.say && w.say(v)); } }, 200);
console.log('Website http://127.0.0.1:8790  Phone app http://127.0.0.1:8791');
