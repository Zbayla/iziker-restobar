// What the app knows right now, and the one path every change takes:
// plan it (rules.mjs) -> show it at once -> save it -> read back what the database made of it.
// If saving fails the change disappears from the screen again, so the screen never claims something that is not saved.
import { useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { live, sample } from './backend';
import { demoState } from './demo.mjs';
import { applyAll, applyOp, emptyState, merge, myNotes } from './rules.mjs';

let base = emptyState(); // what the database last confirmed
let pending = []; // changes still being saved
let snapshot = { ready: false, me: null, demo: false, data: base, link: 'connecting', staff: null, toast: null, message: '', carts: {} };
let backend = live;
let since = 0, version = 0, queue = Promise.resolve(), stopListening = null, pullTimer = null, toastTimer = null, session = 0;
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

function receive(data) {
  if (!data) return;
  const full = since === 0;
  if (!data.unchanged) {
    const known = new Set(base.notes.map((n) => n.id));
    base = merge(base, data, full);
    if (!full && snapshot.me) {
      const fresh = myNotes(base, snapshot.me).filter((n) => !n.read && !known.has(n.id));
      if (fresh.length) { buzz('alert'); toast(fresh.length === 1 ? fresh[0].msg : `${fresh.length} new alerts`, 'alert'); }
    }
  }
  version = data.ver || version;
  if (data.now) since = Math.max(1, data.now - 2000);
  show();
}
async function pull() {
  try {
    receive(await backend.pull(since, version));
    if (!snapshot.demo) set({ link: 'live' });
  } catch (e) {
    if (e.kind === 'auth') return expired();
    set({ link: 'offline' });
    throw e;
  }
}
export const refresh = () => inLine(pull).then(() => true, () => { toast('No connection. Showing the last saved state.', 'bad'); return false; });
const soon = () => { if (pullTimer) return; pullTimer = setTimeout(() => { pullTimer = null; inLine(pull).catch(() => {}); }, 300); };

// act(planner, ...args) runs one of the plans in rules.mjs. Resolves to true once it is really saved.
export function act(planner, ...args) {
  const p = planner(snapshot.data, snapshot.me, ...args);
  if (p.error) { buzz('bad'); toast(p.error, 'bad'); return Promise.resolve(false); }
  if (!p.ops.length) return Promise.resolve(true);
  const group = { ops: p.ops };
  pending = [...pending, group];
  show();
  return inLine(async () => {
    try {
      while (group.ops.length) {
        const op = group.ops[0];
        await backend.save(op);
        base = applyOp(base, op);
        group.ops = group.ops.slice(1);
      }
      if (p.push) backend.notifyOthers();
      return true;
    } catch (e) {
      buzz('bad');
      if (e.kind === 'auth') expired();
      else { if (e.kind === 'offline') set({ link: 'offline' }); toast(e.message, 'bad'); }
      return false;
    } finally {
      pending = pending.filter((g) => g !== group);
      show();
      if (snapshot.me) await pull().catch(() => {});
    }
  }).then((ok) => !!ok);
}

function open(me) {
  const known = base.staff.find((x) => x.id === me.id);
  set({ me: known ? { id: me.id, role: me.role, name: known.name } : me, message: '' });
  stopListening = backend.listen(soon, (ok) => { if (!snapshot.demo) set({ link: ok ? 'live' : 'connecting' }); if (ok) soon(); });
}
function close(message = '') {
  session += 1;
  if (stopListening) stopListening();
  clearTimeout(pullTimer);
  stopListening = null; pullTimer = null; pending = []; base = emptyState(); since = 0; version = 0; queue = Promise.resolve();
  backend = live;
  set({ me: null, demo: false, carts: {}, data: base, link: 'connecting', message });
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
  AppState.addEventListener('change', (s) => { backend.awake(s === 'active'); if (s === 'active' && snapshot.me) soon(); });
  // A safety net for when the instant connection is down.
  setInterval(() => { if (snapshot.me && !snapshot.demo && AppState.currentState !== 'background') soon(); }, 20000);
}
