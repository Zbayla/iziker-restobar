// The live Restobar database: the same one restobar.iziker.com uses, with the same staff accounts and PINs.
import 'expo-sqlite/localStorage/install';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../config';
import { sampleHistory, sampleReport } from './demo.mjs';

const STAFF_DOMAIN = 'staff.iziker.app';
const TIMEOUT = 12000;

// Restaurant Wi-Fi drops: give up after a few seconds so the person can try again instead of waiting forever.
const fetchWithTimeout = (url, options = {}) => {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIMEOUT);
  if (options.signal) options.signal.addEventListener('abort', () => stop.abort());
  return fetch(url, { ...options, signal: stop.signal }).finally(() => clearTimeout(timer));
};

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { storage: localStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  global: { fetch: fetchWithTimeout },
});

class Problem extends Error {
  constructor(kind, message) { super(message); this.kind = kind; }
}
// The database answers "code|message" when one of its own rules says no; that message is written for people.
function problem(error) {
  const text = String((error && error.message) || error || '');
  if (error && error.code === 'P0001') return new Problem('rule', text.slice(text.indexOf('|') + 1) || 'Not allowed');
  if ((error && (error.status === 401 || error.code === 'PGRST301')) || /JWT|refresh token/i.test(text)) return new Problem('auth', 'Your sign-in expired. Enter your PIN again.');
  if (error && error.code === '42501') return new Problem('rule', 'Your role cannot do this');
  if (/network|fetch|abort|timed? ?out|load failed/i.test(text)) return new Problem('offline', 'No connection. Check the Wi-Fi and try again.');
  return new Problem('other', 'That could not be saved. Try again.');
}
const check = ({ data, error, count }) => { if (error) throw problem(error); return { data, count }; };

const person = (user) => {
  const a = user.app_metadata || {};
  return a.staff_id && a.role ? { id: a.staff_id, role: a.role, name: (user.user_metadata || {}).name || 'Staff' } : null;
};

export const live = {
  async staff() { return check(await sb.rpc('public_staff')).data || []; },

  async restore() {
    const { data } = await sb.auth.getSession();
    return data.session ? person(data.session.user) : null;
  },

  async signIn(id, pin) {
    const { data, error } = await sb.auth.signInWithPassword({ email: `${id}@${STAFF_DOMAIN}`, password: 'iz-' + pin });
    if (error) {
      if (error.code === 'invalid_credentials' || error.status === 400) throw new Problem('pin', 'Wrong PIN');
      if (error.status === 429) throw new Problem('pin', 'Too many tries. Wait a minute, then try again.');
      throw problem(error);
    }
    const me = person(data.user);
    if (!me) { await sb.auth.signOut({ scope: 'local' }); throw new Problem('pin', 'This account cannot use the staff app'); }
    return me;
  },

  // Only this phone is signed out; the same person stays signed in on other devices.
  async signOut() { await sb.auth.signOut({ scope: 'local' }); },

  async pull(since, version) { return check(await sb.rpc('app_changes', { since_ms: since, client_ver: version })).data; },

  // One action is one request: everything in it is saved, or nothing. Sending it again never doubles anything.
  async save(ops, since, version) {
    const rows = ops.map(({ op, table, rows: list, ids, row }) => (op === 'insert' ? { op, table, rows: list } : { op, table, ids, row }));
    return check(await sb.rpc('save_changes', { ops: rows, since_ms: since, client_ver: version })).data;
  },

  async report(from, to) { return check(await sb.rpc('admin_report', { p_from: from, p_to: to })).data; },
  async history({ text = '', from = 0, to = 0 }) {
    return check(await sb.rpc('history', { p_from: from, p_to: to, p_q: text, p_server_id: '', p_min_total: 0, p_limit: 50 })).data;
  },
  async staffAction(body) {
    const { data, error } = await sb.functions.invoke('admin-staff', { body });
    if (!error) return data || {};
    let said = '';
    try { said = (await error.context.json()).error; } catch { /* no answer at all */ }
    throw said ? new Problem('rule', said) : problem(error);
  },
  async saveService({ id, ...data }) {
    check(await sb.from('app_settings').upsert({ id, data: { timezone: 'Europe/Budapest', open: '11:00', last: '23:30', holdMinutes: 120, ...data } }, { onConflict: 'id' }));
  },

  listen(onChange, onStatus) {
    const channel = sb.channel('iziker-sync');
    channel.on('broadcast', { event: 'ver' }, (m) => onChange(m.payload && m.payload.v)).subscribe((s) => onStatus(s === 'SUBSCRIBED'));
    return () => { sb.removeChannel(channel); };
  },

  awake(on) { if (on) sb.auth.startAutoRefresh(); else sb.auth.stopAutoRefresh(); },
};

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
export const sample = {
  async pull() { return null; },
  async save() { await wait(60); },
  async signOut() {},
  async report(from, to) { await wait(200); return sampleReport(from, to); },
  async history({ text }) { await wait(200); return sampleHistory(text); },
  async staffAction(body, staff) {
    await wait(200);
    const pin = String(100000 + Math.floor(Math.random() * 900000)), change = (more) => staff.map((x) => (x.id === body.id ? { ...x, ...more } : x));
    if (body.action === 'create') return { pin, staff: [...staff, { id: 'u' + pin, name: body.name, role: body.role, off: false }] };
    if (body.action === 'setpin') return { pin, staff };
    if (body.action === 'lock') return { staff: change({ off: body.off }) };
    if (body.action === 'update') return { staff: change({ name: body.name, role: body.role }) };
    return { staff: staff.filter((x) => x.id !== body.id) };
  },
  async saveService() {},
  listen(_, onStatus) { onStatus(true); return () => {}; },
  awake() {},
};
