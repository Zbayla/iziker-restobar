/* Iziker live sync. Supabase Auth (one account per staff member), row level security, realtime. */
(() => {
  const CF = window.IZIKER_CONFIG || {};
  const SITE = CF.siteUrl || 'https://restobar.iziker.com';
  const placeholder = !CF.supabaseUrl || !CF.supabaseAnonKey || String(CF.supabaseUrl).includes('YOUR_PROJECT') || String(CF.supabaseAnonKey).includes('YOUR_SUPABASE');
  const LIVE = !placeholder && !!window.supabase;
  const DOM = 'staff.iziker.app';
  const badge = document.createElement('div');
  badge.style.cssText = 'position:fixed;top:calc(2px + env(safe-area-inset-top,0px));left:50%;transform:translateX(-50%);z-index:30;font:700 11px "DM Sans",sans-serif;padding:3px 10px;border-radius:99px;background:rgba(20,20,24,.85);border:1px solid rgba(255,255,255,.14);pointer-events:none';
  document.body.appendChild(badge);
  const setB = (t, c) => { badge.textContent = '\u25cf ' + t; badge.style.color = c; };
  if (!LIVE) { setB('Demo mode: nothing is saved', '#FFD60A'); return; }
  window.__IZIKER_LIVE = true;
  // Google Calendar link (edge function cal-connect).
  window.gcCall = async (body) => {
    const { data, error } = await sb.functions.invoke('cal-connect', { body });
    if (error) { let m = ''; try { m = (await error.context.json()).error; } catch (e) { /* no body */ } throw new Error(m || error.message || 'Request failed'); }
    return data;
  };
  window.izSaveSetting = async (id, data) => { const { error } = await sb.from('app_settings').upsert({ id, data }, { onConflict: 'id' }); if (error) throw error; };

  S.seq = Date.now();
  for (const k in S.sch) delete S.sch[k]; S.res.length = 0; S.gl.length = 0; S.items.length = 0; S.orders.length = 0; S.notes.length = 0; S.pj.length = 0; STAFF.length = 0;
  const sb = window.supabase.createClient(CF.supabaseUrl, CF.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true } });
  const st = (o) => JSON.stringify(o, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((a, x) => (a[x] = v[x], a), {}) : v);
  const rep = (arr, rows) => { arr.length = 0; arr.push(...rows); };
  const num = (n) => n == null || n === '' ? null : +n;
  let _rsRef = null;
  let ses = null, since = 0, ver = 0, chan = null, starting = false, pt, service = {}, q = Promise.resolve();
  const run = (f) => { q = q.then(f).catch((e) => { if (isAuthErr(e)) return expired(); setB('Sync problem: retrying', '#FF453A'); console.error(e); }); return q; };
  const role = () => (ses && ses.app_metadata && ses.app_metadata.role) || '';
  const CAN = {
    admin: ['tables', 'menu', 'stock', 'orders', 'items', 'res', 'guests', 'shifts', 'shiftTypes', 'printjobs', 'settings', 'notes'],
    server: ['tables', 'orders', 'items', 'res', 'guests', 'printjobs', 'notes'],
    kitchen: ['tables', 'items', 'printjobs', 'notes'],
    bar: ['tables', 'items', 'printjobs', 'notes'],
  };

  const snap = {
    tables: {}, menu: {}, stock: {}, orders: {}, items: {}, res: {}, guests: {}, shifts: {}, types: '', notes: {}, jobs: {}, settings: '',
  };
  const take = () => {
    snap.tables = {}; T.forEach((t) => snap.tables[t.id] = sv(t));
    snap.menu = {}; snap.stock = {};
    M.forEach((m) => { snap.menu[m.id] = st([m.name, m.category, m.station, m.price, m.description || '', m.image || '', m.ingredients || []]); snap.stock[m.id] = st([m.stock, !!m.soldOut]); });
    snap.orders = {}; S.orders.forEach((o) => snap.orders[o.id] = sv(o));
    snap.items = {}; S.items.forEach((i) => snap.items[String(i.id)] = sv(i));
    snap.res = {}; S.res.forEach((r) => snap.res[r.id] = sv(r));
    snap.guests = {}; S.gl.forEach((g) => snap.guests[g.id] = sv(g));
    snap.shifts = st(S.sch); snap.types = st(SH); snap.notes = {}; S.notes.forEach((n) => snap.notes[n.id] = sv(n));
    snap.jobs = {}; S.pj.forEach((j) => snap.jobs[j.id] = sv(j));
    snap.settings = st([S.pr, !!S.hh]);
  };
  // During a save each row is turned into text once; the snapshot reuses that text (and records what was actually sent).
  let fresh = null;
  const sv = (o) => { let x = fresh ? fresh.get(o) : undefined; if (x === undefined) { x = st(o); if (fresh) fresh.set(o, x); } return x; };
  const changed = (map, id, value) => map[id] !== sv(value);
  // Insert a new row; a row that is already saved (an earlier sync got it there) counts as done.
  const ins = async (table, row) => { const r = await sb.from(table).insert(row); return r.error && r.error.code === '23505' ? { error: null } : r; };

  function applyStaff(rows) {
    STAFF.length = 0;
    (rows || []).forEach((x) => { const a = [x.id, x.name, x.role]; if (x.off) a.off = true; STAFF.push(a); });
  }
  function apply(data, full) {
    const merge = (arr, rows, key) => {
      if (full) { rep(arr, rows); return; }
      rows.forEach((row) => {
        const i = arr.findIndex((x) => String(x[key] || x.id) === String(row.id));
        if (row.deleted) { if (i >= 0) arr.splice(i, 1); }
        else if (i >= 0) arr[i] = row; else arr.push(row);
      });
    };
    if (data.tables) merge(T, data.tables.filter((t) => full ? !t.deleted : true).map((t) => ({
      id: t.id, label: t.label, zone: t.zone, seats: +t.seats, x: +t.x, y: +t.y, w: +t.w, h: +t.h,
      shape: t.shape, rot: +t.rotation || 0, status: t.status, serverId: t.serverId || '', reservationId: t.reservationId || '', deleted: !!t.deleted,
    })), 'id');
    if (data.menu) {
      const rows = data.menu.map((m) => ({
        id: m.id, name: m.name, category: m.category, station: m.station, price: +m.price, soldOut: !!m.soldOut,
        stock: m.stock == null ? null : +m.stock, description: m.description || '', image: m.image || '', ingredients: Array.isArray(m.ingredients) ? m.ingredients : [], deleted: !!m.deleted,
      }));
      if (full) rep(M, rows.filter((m) => !m.deleted));
      else rows.forEach((m) => {
        const i = M.findIndex((x) => x.id === m.id);
        if (m.deleted) { if (i >= 0) M.splice(i, 1); }
        else if (i >= 0) M[i] = m; else M.push(m);
      });
    }
    if (data.orders) {
      const rows = data.orders.filter((o) => full ? o.status === 'open' || o.open : true).map((o) => ({
        id: o.id, tableId: o.tableId, open: o.status ? o.status === 'open' : !!o.open,
        disc: o.discountPct || 0, at: o.openedAt || null, by: o.serverId || o.by || '',
        paid: o.paymentMethod || false, tip: +o.tip || 0, tipTo: o.tipTo || 'waiter', deleted: !!o.deleted,
      }));
      if (full) rep(S.orders, rows.filter((o) => !o.deleted));
      else rows.forEach((o) => {
        const i = S.orders.findIndex((x) => x.id === o.id);
        if (o.deleted) { if (i >= 0) S.orders.splice(i, 1); }
        else if (i >= 0) S.orders[i] = o; else S.orders.push(o);
      });
    }
    if (data.items) {
      const rows = data.items.map((i) => ({ ...i, id: String(i.id), by: i.by || '' }));
      if (full) rep(S.items, rows.filter((i) => !i.deleted));
      else rows.forEach((i) => {
        const n = S.items.findIndex((x) => String(x.id) === i.id);
        if (i.deleted) { if (n >= 0) S.items.splice(n, 1); }
        else if (n >= 0) S.items[n] = i; else S.items.push(i);
      });
    }
    if (data.reservations) {
      const rows = data.reservations.map((r) => ({ ...r, src: r.src || r.source || 'Phone' }));
      if (full) rep(S.res, rows.filter((r) => !r.deleted));
      else rows.forEach((r) => {
        const i = S.res.findIndex((x) => x.id === r.id);
        if (r.deleted) { if (i >= 0) S.res.splice(i, 1); } else if (i >= 0) S.res[i] = r; else S.res.push(r);
      });
    }
    if (data.guests && (full || data.guests.length)) {
      const rows = data.guests;
      if (full) rep(S.gl, rows.filter((g) => !g.deleted));
      else rows.forEach((g) => {
        const i = S.gl.findIndex((x) => x.id === g.id);
        if (g.deleted) { if (i >= 0) S.gl.splice(i, 1); } else if (i >= 0) S.gl[i] = g; else S.gl.push(g);
      });
    }
    if (data.shifts && (full || data.shifts.length)) { data.shifts.forEach((s) => { S.sch[s.id] = s.d; }); }
    if (data.shiftTypes && data.shiftTypes[0] && data.shiftTypes[0].list) rep(SH, data.shiftTypes[0].list);
    if (data.notes) {
      const rows = data.notes.map((n) => ({ id: n.id, to: n.to, msg: String(n.msg).replace(/&/g, '&amp;').replace(/</g, '&lt;'), t: n.t, read: !!n.read }));
      if (full) rep(S.notes, rows);
      else rows.forEach((n) => { const i = S.notes.findIndex((x) => x.id === n.id); if (i >= 0) S.notes[i] = n; else S.notes.unshift(n); });
    }
    if (data.printJobs) {
      const rows = data.printJobs.map((j) => ({ id: j.id, station: j.station, text: j.text, at: j.at, printed: !!j.printed }));
      if (full) rep(S.pj, rows);
      else rows.forEach((j) => { const i = S.pj.findIndex((x) => x.id === j.id); if (i >= 0) S.pj[i] = j; else S.pj.push(j); });
    }
    if (data.settings) data.settings.forEach((row) => {
      if (row.id === 'print') Object.assign(S.pr, { mode: row.mode || S.pr.mode, via: row.via || S.pr.via });
      if (row.id === 'service') { service = row; S.hh = !!row.happyHour; }
      if (row.id === 'stats') return;
      if (row.id === 'rota' && window.izRota) window.izRota(row);
    });
    if (data.staff && data.staff.length) applyStaff(data.staff);
    if (data.ver) ver = data.ver;
    if (data.now) since = Math.max(0, data.now - 2000);
    take();
  }

  // Dashboard numbers are heavy to compute: refresh at most every 20 s per device.
  let dashAt = 0, dashT = null;
  async function loadDash(force) {
    const wait = 20000 - (Date.now() - dashAt);
    if (!force && wait > 0) {
      if (!dashT) dashT = setTimeout(() => { dashT = null; run(async () => { await loadDash(true); render(); }); }, wait);
      return;
    }
    dashAt = Date.now();
    const { data, error } = await sb.rpc('dashboard_stats');
    if (!error && data) S.dash = data;
  }
  // Many change signals in a burst become one pull. Screens do not all ask at the same moment, and wait longer when the
  // server is slow to answer, so a full restaurant never overloads the database.
  let pullT = null, took = 0;
  const soon = () => { if (pullT) return; pullT = setTimeout(() => { pullT = null; run(async () => { await flush(); await pull(); }); }, 200 + Math.random() * (600 + Math.min(10000, 8 * took))); };
  async function pull() {
    fresh = null;
    const began = Date.now();
    const { data, error } = await sb.rpc('sync_delta', { since_ms: since, client_ver: ver });
    took = Date.now() - began;
    if (error) throw error;
    const full = since === 0;
    if (!(data && data.unchanged)) apply(data, full);
    await loadDash(full);
    setB('Live', '#34C759');
    render();
  }

  // Saves all collected changes in one request (database function sync_push, same rules as row-by-row).
  const PUSH_T = { menu: 'menu_items', stock: 'menu_items', menuDel: 'menu_items', orders: 'orders', items: 'order_items', itemStatus: 'order_items', tables: 'dining_tables', tablesDel: 'dining_tables', res: 'reservations', resDel: 'reservations', guests: 'guests', guestsDel: 'guests', notes: 'notes', jobs: 'print_jobs' };
  let pushRpc = true;
  async function pushAll(PK) {
    const keys = Object.keys(PK).filter((k) => PK[k].length);
    if (!keys.length) return;
    const p = {}; keys.forEach((k) => { p[k] = PK[k]; delete PK[k]; });
    if (pushRpc) {
      const { error } = await sb.rpc('sync_push', { p });
      if (!error) return;
      if (error.code !== 'PGRST202') throw error;
      pushRpc = false; // older database: save row by row
    }
    for (const k of Object.keys(PUSH_T)) for (const x of (p[k] || [])) {
      const del = k.endsWith('Del');
      const { id, ...row } = del ? { id: x } : x;
      const { error } = await sb.from(PUSH_T[k]).update(del ? { deleted_at: new Date().toISOString() } : row).eq('id', id);
      if (error) throw error;
    }
  }

  // A signed-in screen with an expired server sign-in must never write as a guest: ask for the PIN again.
  let expiredShown = false;
  function expired() {
    if (!S.me || expiredShown) return;
    expiredShown = true; ses = null; chan && sb.removeChannel(chan); chan = null;
    S.pick = S.me[0]; S.me = null; S.pinErr = 'Your sign-in expired. Enter your PIN to continue; nothing on this screen is lost.';
    setB('Sign in again', '#FFD60A'); _rsRef && _rsRef();
  }
  const isAuthErr = (e) => !!e && (e.status === 401 || e.code === '42501' || e.code === 'PGRST301' || /JWT|row-level security|permission denied/i.test(e.message || ''));
  async function liveSession() {
    const { data } = await sb.auth.getSession();
    const s = data && data.session;
    if (!s) { expired(); return false; }
    if (s.expires_at && s.expires_at * 1000 < Date.now() + 30000) {
      const r = await sb.auth.refreshSession();
      if (r.error || !r.data.session) { expired(); return false; }
      ses = r.data.session.user;
    }
    return true;
  }

  async function flush() {
    if (!ses) return;
    if (!await liveSession()) return;
    const allow = CAN[role()] || [];
    const yes = (k) => allow.includes(k);
    // Changed rows are collected and saved together: one request per save instead of one per row.
    const PK = {};
    fresh = new WeakMap();
    const idc = new Map();
    const ids = (arr) => { let x = idc.get(arr); if (!x) { x = new Set(arr.map((o) => o.id)); idc.set(arr, x); } return x; };
    const up = (k, id, row) => (PK[k] = PK[k] || []).push({ id, ...row });
    const gone = (k, id) => (PK[k] = PK[k] || []).push(id);
    if (yes('settings') && snap.settings !== st([S.pr, !!S.hh])) {
      await sb.from('app_settings').upsert({ id: 'print', data: { mode: S.pr.mode || 'off', via: S.pr.via || 'dialog' } }, { onConflict: 'id' });
      const { id: _id, ...rest } = service;
      await sb.from('app_settings').upsert({ id: 'service', data: { timezone: 'Europe/Budapest', open: '11:00', last: '23:30', holdMinutes: 120, ...rest, happyHour: !!S.hh } }, { onConflict: 'id' });
    }
    if (yes('menu')) for (const m of M) {
      if (snap.menu[m.id] === st([m.name, m.category, m.station, m.price, m.description || '', m.image || '', m.ingredients || []])) continue;
      const row = { id: m.id, name: m.name, category: m.category || 'Other', station: m.station, price: +m.price, description: m.description || '', image: m.image || '', ingredients: m.ingredients || [] };
      if (!snap.menu[m.id]) { const { error } = await ins('menu_items', { ...row, sold_out: !!m.soldOut, stock: num(m.stock), sort: M.indexOf(m) }); if (error) throw error; }
      else up('menu', m.id, row);
    }
    if (yes('menu')) for (const id in snap.menu) if (!ids(M).has(id)) {
      gone('menuDel', id);
    }
    if (yes('stock')) for (const m of M) {
      if (!snap.stock[m.id] || snap.stock[m.id] === st([m.stock, !!m.soldOut])) continue;
      up('stock', m.id, { stock: num(m.stock), sold_out: !!m.soldOut });
    }
    await pushAll(PK);
    if (yes('orders')) for (const o of S.orders) {
      if (!changed(snap.orders, o.id, o)) continue;
      const row = { status: o.open ? 'open' : 'closed', discount_pct: o.disc || 0, server_id: o.by || null, payment_method: o.paid && o.paid !== true ? o.paid : (o.open ? null : 'card'), tip: +o.tip || 0, tip_to: o.tipTo === 'team' ? 'team' : 'waiter' };
      if (!snap.orders[o.id]) {
        const { error } = await ins('orders', { id: o.id, table_id: o.tableId, ...row, opened_at: o.at ? new Date(o.at).toISOString() : new Date().toISOString() });
        if (error) throw error;
      } else up('orders', o.id, row);
    }
    const newItems = [], later = [];
    if (yes('items')) for (const i of S.items) {
      const id = String(i.id);
      if (!changed(snap.items, id, i)) continue;
      const row = { order_id: i.orderId, table_id: i.tableId, menu_id: i.menuId || null, name: i.name, qty: i.qty, price: i.price, station: i.station, note: i.note || '', seat: i.seat || 0, status: i.status, edited: !!i.edited, printed: !!i.printed, served_by: i.by || null, removed: i.removed || [] };
      if (!snap.items[id]) {
        // New lines always start as 'received' (database rule); a later status is applied right after.
        newItems.push({ id, ...row, status: 'received' });
        if (row.status !== 'received') later.push([id, row.status]);
        continue;
      }
      else up('items', id, { qty: row.qty, note: row.note, seat: row.seat, status: row.status, edited: row.edited, printed: row.printed, served_by: row.served_by, removed: row.removed });
    }
    if (newItems.length) {
      // One request for all new lines of an order instead of one per line.
      const r = await sb.from('order_items').insert(newItems);
      if (r.error && r.error.code === '23505') { for (const row of newItems) { const { error } = await ins('order_items', row); if (error) throw error; } }
      else if (r.error) throw r.error;
      for (const [id, status] of later) up('itemStatus', id, { status });
    }
    if (yes('tables')) for (const t of T) {
      if (!changed(snap.tables, t.id, t)) continue;
      const row = { label: t.label, zone: t.zone || 'Main room', seats: +t.seats || 2, x: +t.x || 0, y: +t.y || 0, w: +t.w || 20, h: +t.h || 14, shape: t.shape || 'rect', rotation: ((Math.round(+t.rot || 0) % 360) + 360) % 360, status: t.status, server_id: t.serverId || null };
      if (!snap.tables[t.id]) { const { error } = await ins('dining_tables', { id: t.id, ...row }); if (error) throw error; }
      else up('tables', t.id, row);
    }
    if (yes('tables')) for (const id in snap.tables) if (!ids(T).has(id)) {
      gone('tablesDel', id);
    }
    if (yes('res')) for (const r of S.res) {
      if (!changed(snap.res, r.id, r)) continue;
      const row = { name: r.name, phone: r.phone || '', email: r.email || '', date: r.date, time: r.time, party: +r.party, table_id: r.tableId || null, notes: r.notes || '', source: r.src || 'Phone', status: r.status };
      if (!snap.res[r.id]) { const { error } = await ins('reservations', { id: r.id, ...row }); if (error) throw error; }
      else up('res', r.id, row);
    }
    if (yes('res')) for (const id in snap.res) if (!ids(S.res).has(id)) {
      gone('resDel', id);
    }
    if (yes('guests')) for (const g of S.gl) {
      if (!changed(snap.guests, g.id, g)) continue;
      const row = { name: g.name, phone: g.phone || '', email: g.email || '', notes: g.notes || '' };
      if (!snap.guests[g.id]) { const { error } = await ins('guests', { id: g.id, ...row }); if (error) throw error; }
      else up('guests', g.id, row);
    }
    if (yes('guests')) for (const id in snap.guests) if (!ids(S.gl).has(id)) {
      gone('guestsDel', id);
    }
    if (yes('shifts') && snap.shifts !== st(S.sch)) {
      // Only real staff accounts with a full week can be saved (demo rows are skipped). One request for all.
      const rows = Object.keys(S.sch).filter((id) => STAFF.find((x) => x[0] === id) && Array.isArray(S.sch[id]) && S.sch[id].length === 7).map((id) => ({ staff_id: id, days: S.sch[id] }));
      if (rows.length) { const { error } = await sb.from('shifts').upsert(rows, { onConflict: 'staff_id' }); if (error) { if (isAuthErr(error)) return expired(); console.warn('shifts not saved', error.message); } }
    }
    if (yes('shiftTypes') && snap.types !== st(SH)) {
      const { error } = await sb.from('shift_types').upsert(SH.map((label, sort) => ({ sort, label })), { onConflict: 'sort' }); if (error) throw error;
    }
    if (yes('notes')) for (const n of S.notes) {
      if (!n.id || !changed(snap.notes, n.id, n)) continue;
      const row = { to_staff: n.to, msg: n.msg, read: !!n.read };
      if (!snap.notes[n.id]) { const { error } = await ins('notes', { id: n.id, ...row }); if (error) throw error; }
      else up('notes', n.id, { read: !!n.read });
    }
    if (yes('printjobs')) for (const j of S.pj) {
      if (!changed(snap.jobs, j.id, j)) continue;
      if (!snap.jobs[j.id]) { const { error } = await ins('print_jobs', { id: j.id, station: j.station, body: j.text, printed: !!j.printed }); if (error) throw error; }
      else up('jobs', j.id, { printed: !!j.printed });
    }
    await pushAll(PK);
    take(); fresh = null;
    setB('Live', '#34C759');
  }

  async function start(user) {
    const back = expiredShown && S.pick === (user.app_metadata || {}).staff_id;
    starting = true; ses = user; expiredShown = false;
    const id = (user.app_metadata || {}).staff_id, r = (user.app_metadata || {}).role;
    // Signing back in after an expired sign-in: save what was changed meanwhile before reloading.
    if (back) { S.me = STAFF.find((x) => x[0] === id) || [id, 'Staff', r]; try { await flush(); } catch (e) { console.error(e); } }
    since = 0; ver = 0;
    await pull();
    S.me = STAFF.find((x) => x[0] === id) || [id, (user.user_metadata || {}).name || 'Staff', r];
    S.me[2] = r; S.pick = id; S.pinErr = '';
    S.tab = S.adm ? 'console' : (rolesTabs[r] ? rolesTabs[r][0] : 'dash');
    if (!chan) {
      // The database sends one small "something changed" signal per saved change; we then pull only what changed.
      chan = sb.channel('iziker-sync');
      chan.on('broadcast', { event: 'ver' }, soon);
      chan.subscribe((s) => setB(s === 'SUBSCRIBED' ? 'Live' : 'Reconnecting\u2026', s === 'SUBSCRIBED' ? '#34C759' : '#FFD60A'));
    }
    starting = false; render();
    alertsKeep();
  }

  // The database writes every alert (new, ready, changed, cancelled) together with the change itself, the same for all
  // versions of Restobar, so this screen no longer sends its own.
  ping = function () {};

  // Alerts while Restobar is closed. On iPhone this works once Restobar is on the Home Screen.
  const push = { can: 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window, on: false, busy: false };
  const iPhone = /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;
  const worker = async () => { await navigator.serviceWorker.register('sw.js'); return navigator.serviceWorker.ready; };
  const register = async (sub) => {
    const k = sub.toJSON();
    const { error } = await sb.rpc('alerts_on', { p_token: k.endpoint, p_p256dh: k.keys.p256dh, p_auth: k.keys.auth });
    if (error) throw error;
    push.on = window.__izPush = true;
  };
  async function alertsKeep() {
    if (!push.can || Notification.permission !== 'granted') return;
    try { const sub = await (await worker()).pushManager.getSubscription(); if (sub && ses) { await register(sub); render(); } } catch (e) { console.warn('alerts', e); }
  }
  async function alertsOff() {
    if (!push.on) return;
    push.on = window.__izPush = false;
    try { const sub = await (await worker()).pushManager.getSubscription(); if (sub) await sb.rpc('alerts_off', { p_token: sub.endpoint }); } catch (e) { console.warn('alerts', e); }
  }
  window.izAlerts = async () => {
    if (push.busy) return;
    if (!push.can) return toast(iPhone ? 'On iPhone: tap Share, then Add to Home Screen, and open Restobar from there' : 'This browser cannot show alerts while it is closed');
    push.busy = true;
    try {
      if (push.on) {
        await alertsOff();
        const sub = await (await worker()).pushManager.getSubscription(); if (sub) await sub.unsubscribe();
        toast('Alerts are off on this device');
      } else if (await Notification.requestPermission() !== 'granted') toast('Alerts are blocked. Allow them in the settings of this browser.');
      else {
        const reg = await worker();
        const { data, error } = await sb.functions.invoke('push-dispatch', { body: { action: 'key' } });
        if (error || !data.key) throw error || new Error('No key');
        const old = await reg.pushManager.getSubscription(); if (old) await old.unsubscribe();
        await register(await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: data.key }));
        toast('Alerts are on, also when Restobar is closed');
      }
    } catch (e) { console.error(e); toast('Alerts could not be changed. Try again.'); }
    push.busy = false; render();
  };
  const _pmA = pmenu; pmenu = function () {
    return _pmA().replace('<button class="btn danger"', `<button class="btn glass" style="justify-content:space-between" role="switch" aria-checked="${push.on}" onclick="izAlerts()"><span>Alerts when closed</span><span class="sw ${push.on ? 'on' : ''}" style="pointer-events:none"><i></i></span></button><button class="btn danger"`);
  };

  login = function () {
    const s = STAFF.find((x) => x[0] === S.pick);
    if (!s) { S.pinErr = 'Pick a name first'; return render(); }
    if (s.off) { S.pinErr = 'Account locked. Ask an admin.'; return render(); }
    const pin = $('#pin').value; setB('Signing in\u2026', '#FFD60A');
    run(async () => {
      const { data, error } = await sb.auth.signInWithPassword({ email: s[0] + '@' + DOM, password: 'iz-' + pin });
      if (error) { S.pinErr = 'Wrong PIN'; setB('Live', '#34C759'); return render(); }
      await start(data.session.user);
    });
  };
  chPin = function () {
    const n = $('#np').value, o = $('#op').value;
    if (!/^\d{4,6}$/.test(n)) return toast('Use 4 to 6 digits');
    run(async () => {
      const r = await sb.auth.signInWithPassword({ email: S.me[0] + '@' + DOM, password: 'iz-' + o });
      if (r.error) return toast('Current PIN is wrong');
      const { error } = await sb.auth.updateUser({ password: 'iz-' + n });
      toast(error ? error.message : 'PIN updated');
    });
  };
  const bt = (m) => { $('#toast').innerHTML = '<div>' + m + '</div>'; setTimeout(() => $('#toast').innerHTML = '', 15000); };
  const rp = () => String(Math.floor(100000 + Math.random() * 900000));
  const call = async (b) => {
    const { data, error } = await sb.functions.invoke('admin-staff', { body: b });
    if (error || (data && data.error)) { toast((data && data.error) || 'Request failed (admins only)'); return false; }
    return true;
  };
  window.admAct = (a, id, x) => run(async () => {
    const s = STAFF.find((z) => z[0] === id), b = { action: a, id };
    if (a === 'setpin') b.pin = rp(); if (a === 'lock') b.off = x;
    if (a === 'role') { const L = ['server', 'kitchen', 'bar', 'admin']; b.role = L[(L.indexOf(x) + 1) % 4]; }
    if (a === 'update') { b.name = x.name; b.role = x.role; if (x.pin) b.pin = x.pin; }
    if (!await call(b)) return;
    if (a === 'setpin') bt('New PIN for ' + (s ? s[1] : id) + ': <b>' + b.pin + '</b> (shown once)');
    since = 0; await pull();
  });
  const _ax = addX; addX = function (k) {
    if (k !== 'staff') return _ax(k);
    const nm = $('#x1').value.trim(), who = $('#x2').value || 'server';
    if (!nm) return toast('Enter a name');
    const pin = rp();
    run(async () => {
      if (!await call({ action: 'create', name: nm, role: who, pin })) return;
      bt('Account for ' + nm + ' created. PIN: <b>' + pin + '</b> (shown once)');
      since = 0; await pull();
    });
  };
  const _del = del; del = function (k, id) {
    if (k !== 'staff') return _del(k, id);
    if (id === S.me[0]) return toast('You can\u2019t delete yourself');
    admAct('delete', id);
  };
  EDT.staff.s = (id, v) => { if (v.pin && !/^\d{4,6}$/.test(v.pin)) return 'PIN must be 4 to 6 digits'; admAct('update', id, { name: v.name, role: v.role, pin: v.pin }); };
  // Admin console staff list: route its buttons to the real account actions.
  const _admStaff = window.admStaff;
  window.admStaff = function () {
    return _admStaff().replace(/PINS\['([^']+)'\]='1234';toast\('[^']*'\)/g, "admAct('setpin','$1')")
      .replace(/STAFF\.find\(x=>x\[0\]==='([^']+)'\)\.off=(true|false);render\(\)/g, "admAct('lock','$1',$2)");
  };
  const _addV = window.addV;
  if (_addV) window.addV = function () {
    return _addV().replace('Their first PIN is 1234. They can change it in their profile.', 'A PIN is created for them and shown once. They can change it in their profile.');
  };
  const _cv3 = conV; conV = function () {
    return _cv3().replace(/PINS\['([^']+)'\]='1234';toast\('PIN reset to 1234'\);render\(\)/g, "admAct('setpin','$1')")
      .replace(/STAFF\.find\(x=>x\[0\]==='([^']+)'\)\.off=(true|false);render\(\)/g, "admAct('lock','$1',$2)")
      .replace(/STAFF\.find\(x=>x\[0\]==='([^']+)'\)\[2\]=\[[^\]]*\]\[\(\[[^\]]*\]\.indexOf\('([^']+)'\)\+1\)%4\];render\(\)/g, "admAct('role','$1','$2')")
      .replace(/PIN \d+/g, 'PIN hidden');
  };
  sb.auth.onAuthStateChange((ev, s) => {
    if (ev === 'TOKEN_REFRESHED' && s) ses = s.user;
    if (ev === 'SIGNED_OUT' && S.me && !starting) expired();
  });
  const _rs = render; render = function () {
    _rs();
    if (!S.me && ses && !starting) {
      const old = chan; ses = null; chan = null;
      // Only this screen signs out: the same person stays signed in on their phone.
      run(async () => { if (old) await sb.removeChannel(old); await alertsOff(); await sb.auth.signOut({ scope: 'local' }); });
    }
    clearTimeout(pt); pt = setTimeout(() => run(flush), 400);
  };
  _rsRef = render;

  run(async () => {
    const { data } = await sb.rpc('public_staff');
    if (data) applyStaff(data);
    const { data: s } = await sb.auth.getSession();
    if (s && s.session) await start(s.session.user);
    else { setB('Live: sign in', '#34C759'); render(); }
  });
  setInterval(() => { if (ses) run(async () => { await flush(); await pull(); }); }, 60000);
  document.addEventListener('visibilitychange', () => { if (ses && document.visibilityState === 'visible') soon(); });
  void SITE;
})();
