// The live Restobar database: the same one restobar.iziker.com uses, with the same staff accounts and PINs.
import 'expo-sqlite/localStorage/install';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../config';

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

  async pull(since, version) { return check(await sb.rpc('sync_delta', { since_ms: since, client_ver: version })).data; },

  async save(op) {
    if (op.op === 'insert') {
      const { error } = await sb.from(op.table).insert(op.rows);
      if (!error) return;
      if (error.code !== '23505') throw problem(error);
      // Some of it arrived during an earlier try: add only what is missing.
      for (const row of op.rows) {
        const one = await sb.from(op.table).insert(row);
        if (one.error && one.error.code !== '23505') throw problem(one.error);
      }
      return;
    }
    const { count } = check(await sb.from(op.table).update(op.row, { count: 'exact' }).in('id', op.ids));
    if (count != null && count < op.ids.length) throw new Problem('rule', 'This changed on another device. Check it and try again.');
  },

  // Tells the other phones and screens that new dishes or ready dishes are waiting.
  notifyOthers() { sb.functions.invoke('push-dispatch', { body: {} }).catch(() => {}); },

  listen(onChange, onStatus) {
    const channel = sb.channel('iziker-sync');
    channel.on('broadcast', { event: 'ver' }, onChange).subscribe((s) => onStatus(s === 'SUBSCRIBED'));
    return () => { sb.removeChannel(channel); };
  },

  awake(on) { if (on) sb.auth.startAutoRefresh(); else sb.auth.stopAutoRefresh(); },
};

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
export const sample = {
  async pull() { return null; },
  async save() { await wait(60); },
  async signOut() {},
  notifyOthers() {},
  listen(_, onStatus) { onStatus(true); return () => {}; },
  awake() {},
};
