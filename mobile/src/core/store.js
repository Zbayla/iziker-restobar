// What the app knows right now, and the one path every change takes:
// plan it (rules.mjs) -> show it at once -> save it -> read back what the database made of it.
// If saving fails the change disappears from the screen again, so the screen never claims something that is not saved.
import { useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { live, sample } from './backend';
import { demoState } from './demo.mjs';
import { applyAll, emptyState, merge, myNotes, noteKind, whatRings } from './rules.mjs';
import { chime, lockScreen, onDuty, prefs, setDuty, setPref, startRinging, stopRinging } from './ring';

let base = emptyState(); // what the database last confirmed
let pending = []; // changes still being saved
let snapshot = { ready: false, me: null, demo: false, data: base, link: 'connecting', staff: null, toast: null, message: '', carts: {}, alarms: [], prefs: prefs() };
let backend = live;
let since = 0, version = 0, mine = 0, took = 0, queue = Promise.resolve(), stopListening = null, pullTimer = null, toastTimer = null, testTimer = null, session = 0;
const listeners = new Set();

const set = (change) => { snapshot = { ...snapshot, ...change }; listeners.forEach((f) => f()); };
const show = () => set({ data: pending.reduce((s, g) => applyAll(s, g.ops), base) });
export const useStore = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => snapshot, () => snapshot);

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const buzz = (kind = 'tap') => {
  if (Platform.OS === 'web') return;
  const p = kind === 'tap' ? Haptics.selectionAsync()
    : Haptics.notificationAsync(Haptics.NotificationFeedbackType[{ good: 'Success', bad: 'Error', alert: 'Warning' }[kind]]);
  p.catch(() => {});
};
export function toast(text, tone = 'info') {
  clearTimeout(toastTimer);
  set({ toast: { text, tone, id: uid() } });
  toastTimer = setTimeout(() => set({ toast: null }), tone === 'bad' ? 4500 : 2600);
}

// What a waiter has tapped but not sent yet, per table. It survives leaving the screen.
export const setCart = (tableId, change) => {
  const old = snapshot.carts[tableId] || { key: uid(), lines: [] };
  const lines = change(old.lines);
  set({ carts: { ...snapshot.carts, [tableId]: lines.length ? { ...old, lines } : undefined } });
};

const inLine = (job) => { const mine = session; const run = queue.then(() => (mine === session ? job() : undefined)); queue = run.catch(() => {}); return run; };

/* ---------- ringing ---------- */

function announce({ alarms, chimes }) {
  if (chimes.length) {
    buzz('alert');
    toast(chimes.length === 1 ? chimes[0].msg : `${chimes.length} new alerts`, 'alert');
    if (snapshot.prefs.ring && !alarms.length && !snapshot.alarms.length) { chime(); lockScreen(chimes.length === 1 ? chimes[0].msg : `${chimes.length} new alerts`); }
  }
  // Somebody may have read an alert on another device meanwhile: then it stops here too.
  const unread = new Set(base.notes.filter((n) => !n.read).map((n) => n.id));
  const list = [...snapshot.alarms.filter((a) => a.id === 'test' || unread.has(a.id)), ...alarms];
  if (alarms.length || (snapshot.alarms.length && !list.length)) ringFor(list);
  else if (list.length !== snapshot.alarms.length) set({ alarms: list });
}
function ringFor(list) {
  if (list.length && !snapshot.prefs.ring) { buzz('alert'); toast(list.at(-1).msg, 'alert'); list = []; }
  set({ alarms: list });
  if (list.length) { buzz('alert'); startRinging(() => buzz('alert')); lockScreen(list.at(-1).msg + (list.length > 1 ? ` (+${list.length - 1} more)` : '')); } else stopRinging();
}
export const stopAlarm = () => ringFor([]);
export function choose(name, value) {
  set({ prefs: setPref(name, value) });
  if (name === 'ring') { if (value) chime(); else stopAlarm(); }
  listenWhileLocked();
}
const listenWhileLocked = () => setDuty(!!snapshot.me && snapshot.prefs.ring && snapshot.prefs.locked);
// Shows and sounds exactly like a real one. Later: time to lock the phone first.
export function testRing(later) {
  clearTimeout(testTimer);
  if (later) { toast('Lock the phone now. It rings in 10 seconds.', 'good'); testTimer = setTimeout(() => testRing(), 10000); return; }
  if (!snapshot.me) return;
  ringFor([{ id: 'test', kind: ['kitchen', 'bar'].includes(snapshot.me.role) ? 'new' : 'ready', msg: 'This is only a test.' }]);
}

function receive(data) {
  if (!data) return;
  const full = since === 0;
  if (!data.unchanged) {
    const before = base;
    base = merge(base, data, full);
    if (!full && snapshot.me) announce(whatRings(before, base, snapshot.me, snapshot.prefs.everything));
  }
  version = data.ver || version;
  if (data.now) since = Math.max(1, data.now - 2000);
  show();
}
async function pull() {
  const began = Date.now();
  try {
    receive(await backend.pull(since, version));
    took = Date.now() - began;
    if (!snapshot.demo) set({ link: 'live' });
  } catch (e) {
    if (e.kind === 'auth') return expired();
    set({ link: 'offline' });
    throw e;
  }
}
export const refresh = () => inLine(pull).then(() => true, () => { toast('No connection. Showing the last saved state.', 'bad'); return false; });
// Many signals in a row become one read. Phones do not all ask at the same moment, and wait longer when the server is
// slow to answer, so a full restaurant never overloads it. The signal of this phone's own save is skipped.
const soon = (v) => {
  if (pullTimer || (v && v === mine)) return;
  pullTimer = setTimeout(() => { pullTimer = null; inLine(pull).catch(() => {}); }, 200 + Math.random() * (600 + Math.min(10000, 8 * took)));
};

// act(planner, ...args) runs one of the plans in rules.mjs. Resolves to true once it is really saved.
export function act(planner, ...args) {
  const p = planner(snapshot.data, snapshot.me, ...args);
  if (p.error) { buzz('bad'); toast(p.error, 'bad'); return Promise.resolve(false); }
  const ops = snapshot.demo ? p.ops : p.ops.filter((op) => !op.auto);
  if (!ops.length) return Promise.resolve(true);
  const group = { ops };
  pending = [...pending, group];
  show();
  return inLine(async () => {
    let news = null;
    try {
      // One request: all of it is saved, or nothing. The answer already holds what changed.
      news = await backend.save(ops, since, version);
      base = applyAll(base, ops);
      if (news && news.mine) mine = news.mine;
      if (!snapshot.demo) set({ link: 'live' });
      return true;
    } catch (e) {
      buzz('bad');
      if (e.kind === 'auth') expired();
      else { if (e.kind === 'offline') set({ link: 'offline' }); toast(e.message, 'bad'); }
      return false;
    } finally {
      pending = pending.filter((g) => g !== group);
      if (news) receive(news);
      else { show(); if (snapshot.me) await pull().catch(() => {}); }
    }
  }).then((ok) => !!ok);
}

function open(me) {
  const known = base.staff.find((x) => x.id === me.id);
  set({ me: known ? { id: me.id, role: me.role, name: known.name } : me, message: '' });
  listenWhileLocked();
  // Orders that came in just before this phone was opened still ring.
  if (!snapshot.demo) announce({ chimes: [], alarms: myNotes(base, me).filter((n) => !n.read && n.createdAt > Date.now() - 300000 && noteKind(n) !== 'info').map((n) => ({ id: n.id, kind: noteKind(n), msg: n.msg })) });
  stopListening = backend.listen(soon, (ok) => { if (!snapshot.demo) set({ link: ok ? 'live' : 'connecting' }); if (ok) soon(); });
}
function close(message = '') {
  session += 1;
  stopAlarm();
  if (stopListening) stopListening();
  clearTimeout(pullTimer);
  stopListening = null; pullTimer = null; pending = []; base = emptyState(); since = 0; version = 0; mine = 0; took = 0; queue = Promise.resolve();
  backend = live;
  set({ me: null, demo: false, carts: {}, data: base, link: 'connecting', message });
  listenWhileLocked();
}
function expired() { if (snapshot.me) close('Your sign-in expired. Enter your PIN again.'); }

export async function loadStaff() {
  try { set({ staff: await live.staff(), link: 'live' }); } catch { set({ link: 'offline' }); }
}
export async function signIn(id, pin) {
  try {
    const me = await live.signIn(id, pin);
    backend = live;
    receive(await live.pull(0, 0));
    open(me);
    buzz('good');
    return '';
  } catch (e) { buzz('bad'); return e.message || 'Could not sign in'; }
}
export async function signOut() {
  const from = backend;
  close();
  await from.signOut().catch(() => {});
  loadStaff();
}
export function startDemo(id) {
  if (!snapshot.demo) { close(); base = demoState(); }
  if (stopListening) stopListening();
  backend = sample;
  set({ demo: true, link: 'demo' });
  show();
  open(base.staff.find((x) => x.id === id));
}

/* ---------- for admins ---------- */

export const report = (from, to) => backend.report(from, to);
export const history = (query) => backend.history(query);
// Accounts live with the sign-in service, so these go to the server directly and then read the staff list again.
export async function staffAction(body) {
  try {
    const answer = await backend.staffAction(body, base.staff);
    if (answer.staff) { base = { ...base, staff: answer.staff }; show(); } else await inLine(pull).catch(() => {});
    buzz('good');
    return answer;
  } catch (e) { buzz('bad'); toast(e.message, 'bad'); return null; }
}
export async function setHappyHour(on) {
  const service = { ...base.settings.service, id: 'service', happyHour: on };
  try {
    await backend.saveService(service);
    base = { ...base, settings: { ...base.settings, service } };
    show();
    toast(on ? 'Happy hour is on: 20% off bar drinks on new orders' : 'Happy hour is off', 'good');
  } catch (e) { buzz('bad'); toast(e.message, 'bad'); }
}

let started = false;
export async function start() {
  if (started) return;
  started = true;
  try {
    const me = await live.restore();
    if (me) { await inLine(pull); open(me); }
  } catch { set({ message: 'No connection. Sign in again when you are online.' }); }
  set({ ready: true });
  if (!snapshot.me) loadStaff();
  AppState.addEventListener('change', (s) => { backend.awake(s === 'active' || onDuty()); if (s === 'active' && snapshot.me) soon(); });
  // A safety net: often while the instant connection is down, now and then while it works.
  let beat = 0;
  setInterval(() => { beat += 1; if (snapshot.me && !snapshot.demo && (AppState.currentState !== 'background' || onDuty()) && (snapshot.link !== 'live' || beat % 3 === 0)) soon(); }, 20000);
}
