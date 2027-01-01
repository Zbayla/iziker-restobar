// Restobar's working rules, kept free of any screen or network code so they can be tested on their own.
// Every action is planned here as a short list of database changes ("ops"). The same list is used to
// update the screen at once, to save to the live database, and to run the sample-data mode.
// The database enforces the same rules again, so a mistake here cannot bypass a role.

export const TABLE_STATUS = ['free', 'reserved', 'seated', 'ordering', 'waiting', 'served', 'billed', 'paid', 'dirty'];
export const STATUS_LABEL = {
  free: 'Free', reserved: 'Reserved', seated: 'Seated', ordering: 'Ordering', waiting: 'Waiting',
  served: 'Served', billed: 'Billed', paid: 'Paid', dirty: 'Needs cleaning',
};
export const IN_SERVICE = ['seated', 'ordering', 'waiting', 'served', 'billed'];
export const CAN_ORDER = ['seated', 'ordering', 'waiting', 'served'];
export const ACTIVE = ['received', 'preparing', 'ready'];
export const QUICK_NOTES = ['Nut allergy', 'Gluten-free', 'Lactose-free', 'No onion', 'Vegetarian', 'Extra spicy', 'Well done'];
export const ROLE_LABEL = { admin: 'Admin', server: 'Waiter', kitchen: 'Kitchen', bar: 'Bar' };
export const ROLE_TABS = {
  server: ['floor', 'orders', 'bookings'],
  kitchen: ['kitchen', 'floor', 'dishes'],
  bar: ['bar', 'floor', 'dishes'],
  admin: ['manage', 'floor', 'orders', 'kitchen', 'bar', 'bookings'],
};
export const TIME_ZONE = 'Europe/Budapest';
export const MAX_QTY = 20;

export const emptyState = () => ({ tables: [], menu: [], orders: [], items: [], reservations: [], staff: [], notes: [], settings: {} });

/* ---------- small helpers ---------- */

export const cents = (euros) => Math.round((+euros || 0) * 100);
export const money = (euros) => {
  const c = cents(euros);
  const whole = Math.floor(Math.abs(c) / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const rest = Math.abs(c) % 100;
  return (c < 0 ? '-' : '') + '€' + whole + (rest ? '.' + String(rest).padStart(2, '0') : '');
};
export const localDate = (now = Date.now()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
export const localTime = (now = Date.now()) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(now));
export const minutes = (hhmm) => +String(hhmm).slice(0, 2) * 60 + +String(hhmm).slice(3, 5);
export const addDays = (date, n) => new Date(Date.parse(date + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const waited = (since, now = Date.now()) => Math.max(0, Math.floor((now - since) / 60000));

const fail = (error) => ({ error });
const plan = (ops, extra = {}) => ({ ops: ops.filter(Boolean), ...extra });
const update = (table, ids, row) => ({ op: 'update', table, ids: [].concat(ids), row });
const insert = (table, rows) => ({ op: 'insert', table, rows: [].concat(rows) });
// The live database writes these alerts by itself, together with the change. Only the sample restaurant needs them from here.
const alerts = (rows) => ({ ...insert('notes', rows), auto: true });
const isFloorStaff = (me) => me.role === 'admin' || me.role === 'server';

export const tableOf = (s, id) => s.tables.find((t) => t.id === id);
export const staffName = (s, id) => (s.staff.find((x) => x.id === id) || {}).name || '';
export const openOrder = (s, tableId) => s.orders.find((o) => o.tableId === tableId && o.open);
export const orderItems = (s, orderId) => s.items.filter((i) => i.orderId === orderId);
export const liveItems = (s, orderId) => orderItems(s, orderId).filter((i) => i.status !== 'void');
export const happyHour = (s) => !!(s.settings.service && s.settings.service.happyHour);
export const priceOf = (s, m) => (happyHour(s) && m.station === 'bar' ? Math.round(m.price * 80) / 100 : m.price);

/* ---------- money ---------- */

export function bill(s, order, people = 1) {
  const subtotal = liveItems(s, order.id).reduce((sum, i) => sum + cents(i.price) * i.qty, 0);
  const total = Math.round((subtotal * (100 - (order.discountPct || 0))) / 100);
  const tip = cents(order.tip);
  const due = total + tip;
  const share = Math.floor(due / people);
  const extra = due - share * people;
  return {
    subtotal: subtotal / 100, discount: (subtotal - total) / 100, total: total / 100, tip: tip / 100, due: due / 100,
    shares: Array.from({ length: people }, (_, i) => (share + (i < extra ? 1 : 0)) / 100),
  };
}
export const tipFor = (s, order, percent) => Math.round((cents(bill(s, order).total) * percent) / 100) / 100;
export const discountsFor = (me) => (me.role === 'admin' ? [0, 5, 10, 15, 20, 30, 50] : [0, 5, 10, 15, 20]);

/* ---------- alerts and kitchen tickets ---------- */

const note = (key, to, msg) => ({ id: 'n' + key + to, to_staff: to, msg: msg.slice(0, 400), read: false });
const stationStaff = (s, station) => s.staff.filter((x) => x.role === station && !x.off);

export function ticket(s, station, tableId, items, kind, now = Date.now()) {
  const t = tableOf(s, tableId) || { label: 'Table', zone: '' };
  const line = '-'.repeat(32);
  return [
    kind === 'NEW' ? (station === 'bar' ? 'BAR TICKET' : 'KITCHEN TICKET') : `*** ${kind} ***`,
    `${t.label} (${t.zone})`,
    'Waiter: ' + (staffName(s, t.serverId) || '-'),
    localDate(now).split('-').reverse().slice(0, 2).join('/') + ', ' + localTime(now),
    line,
    ...items.flatMap((i) => [
      `${i.qty} x ${i.name}${i.seat ? `   [seat ${i.seat}]` : ''}`,
      ...(i.removed && i.removed.length ? ['   NO ' + i.removed.join(', NO ').toUpperCase()] : []),
      ...(i.note ? ['   !! ' + i.note] : []),
    ]),
    line,
  ].join('\n');
}
// A phone cannot open the browser's print window, so it only prints through the printer bridge.
const printer = (s) => s.settings.print || { mode: 'off', via: 'dialog' };
const printsOn = (s, moment) => printer(s).mode === moment && printer(s).via !== 'dialog';
const canPrintChanges = (s) => printer(s).mode !== 'off' && printer(s).via !== 'dialog';
function jobs(s, key, tableId, items, kind, now) {
  return ['kitchen', 'bar'].flatMap((station) => {
    const list = items.filter((i) => i.station === station);
    return list.length ? [{ id: 'p' + key + station[0], station, body: ticket(s, station, tableId, list, kind, now), printed: false }] : [];
  });
}

/* ---------- ordering ---------- */

// lines: [{ id, menuId, qty, seat, note, removed }]. A line keeps its id until it is saved, so a retry after a lost
// connection can never send the same dish twice: lines that already arrived are left out.
export function sendOrder(s, me, tableId, lines, key, now = Date.now()) {
  const t = tableOf(s, tableId);
  if (!isFloorStaff(me)) return fail('Only waiters can take orders');
  if (!t) return fail('This table was removed');
  if (!CAN_ORDER.includes(t.status)) return fail(`${t.label} is ${STATUS_LABEL[t.status].toLowerCase()}`);
  if (!lines.length) return fail('Add something first');
  const existing = openOrder(s, tableId);
  const orderId = existing ? existing.id : 'o' + key;
  const print = printsOn(s, 'sent');
  const arrived = new Set(s.items.map((i) => i.id));
  const wanted = {};
  const rows = [];
  for (const l of lines) {
    if (arrived.has('i' + l.id)) continue;
    const m = s.menu.find((x) => x.id === l.menuId);
    if (!m) return fail('One of the items is no longer on the menu');
    if (m.soldOut) return fail(`${m.name} is sold out`);
    if (!(l.qty >= 1 && l.qty <= MAX_QTY)) return fail(`Order 1 to ${MAX_QTY} of ${m.name}`);
    wanted[m.id] = (wanted[m.id] || 0) + l.qty;
    if (m.stock != null && wanted[m.id] > m.stock) return fail(`Only ${m.stock} ${m.name} left`);
    rows.push({
      id: 'i' + l.id, order_id: orderId, table_id: tableId, menu_id: m.id, name: m.name, qty: l.qty, price: priceOf(s, m),
      station: m.station, note: (l.note || '').slice(0, 120), seat: l.seat || 0, status: 'received', edited: false, printed: print,
      served_by: null, removed: l.removed || [],
    });
  }
  if (!rows.length) return plan([]);
  const notes = [];
  for (const [station, word] of [['kitchen', 'dish'], ['bar', 'drink']]) {
    const mine = rows.filter((r) => r.station === station);
    const qty = mine.reduce((a, r) => a + r.qty, 0);
    if (!qty) continue;
    const allergy = mine.some((r) => /allerg|nut|gluten|lactose/i.test(r.note));
    const text = `${allergy ? '⚠ Allergy note. ' : ''}${t.label}: ${qty} new ${qty === 1 ? word : word === 'dish' ? 'dishes' : 'drinks'}`;
    stationStaff(s, station).forEach((x) => notes.push(note(key, x.id, text)));
  }
  const withWaiter = { ...s, tables: s.tables.map((x) => (x.id === tableId ? { ...x, serverId: x.serverId || me.id } : x)) };
  const printJobs = print ? jobs(withWaiter, key, tableId, rows, 'NEW', now) : [];
  return plan([
    !existing && insert('orders', { id: orderId, table_id: tableId, status: 'open', discount_pct: 0, server_id: me.id, opened_at: new Date(now).toISOString() }),
    insert('order_items', rows),
    update('dining_tables', tableId, { status: 'waiting', ...(t.serverId ? {} : { server_id: me.id }) }),
    notes.length && alerts(notes),
    printJobs.length && insert('print_jobs', printJobs),
  ], { push: true });
}

function tableAfter(s, tableId, changedIds, status) {
  const t = tableOf(s, tableId);
  if (!t || !CAN_ORDER.includes(t.status)) return null;
  const order = openOrder(s, tableId);
  const left = (order ? orderItems(s, order.id) : []).map((i) => (changedIds.includes(i.id) ? status : i.status)).filter((x) => x !== 'void');
  const next = !left.length ? 'seated' : left.some((x) => ACTIVE.includes(x)) ? 'waiting' : 'served';
  return next === t.status ? null : update('dining_tables', tableId, { status: next });
}

// Kitchen and bar: starting one line starts everything that station received with that order.
export function startItems(s, me, itemId, key, now = Date.now()) {
  const i = s.items.find((x) => x.id === itemId);
  if (!i || i.status !== 'received') return fail('This item has already moved on');
  if (me.role !== 'admin' && me.role !== i.station) return fail(`That item belongs to the ${i.station}`);
  const group = s.items.filter((x) => x.orderId === i.orderId && x.station === i.station && x.status === 'received');
  const print = printsOn(s, 'start');
  return plan([
    update('order_items', group.map((x) => x.id), { status: 'preparing', ...(print ? { printed: true } : {}) }),
    print && insert('print_jobs', jobs(s, key, i.tableId, group, 'NEW', now)),
  ]);
}

export function readyItem(s, me, itemId, key) {
  const i = s.items.find((x) => x.id === itemId);
  if (!i || i.status !== 'preparing') return fail('This item has already moved on');
  if (me.role !== 'admin' && me.role !== i.station) return fail(`That item belongs to the ${i.station}`);
  const t = tableOf(s, i.tableId) || {};
  const order = s.orders.find((o) => o.id === i.orderId) || {};
  const to = t.serverId || order.serverId;
  return plan([
    update('order_items', itemId, { status: 'ready' }),
    to && alerts(note(key, to, `${t.label || 'Table'}: ${i.qty}× ${i.name} ready`)),
  ], { push: true });
}

export function serveItems(s, me, itemIds) {
  const list = s.items.filter((i) => itemIds.includes(i.id) && i.status === 'ready');
  if (!isFloorStaff(me)) return fail('Only waiters can mark items as served');
  if (!list.length) return fail('Nothing is ready to serve');
  const ids = list.map((i) => i.id);
  return plan([update('order_items', ids, { status: 'served', served_by: me.id }), tableAfter(s, list[0].tableId, ids, 'served')]);
}

const canChange = (i) => i && ['received', 'preparing'].includes(i.status);
export function editItem(s, me, itemId, change, key, now = Date.now()) {
  const i = s.items.find((x) => x.id === itemId);
  if (!isFloorStaff(me)) return fail('Only waiters can change an order');
  if (!canChange(i)) return fail('This item can no longer be changed');
  const next = { qty: change.qty, note: (change.note || '').trim().slice(0, 120), removed: change.removed || [] };
  if (!(next.qty >= 1 && next.qty <= MAX_QTY)) return fail(`Order 1 to ${MAX_QTY}`);
  if (i.status === 'preparing' && next.qty > i.qty) return fail('It is already being prepared: you can only reduce it');
  const same = next.qty === i.qty && next.note === (i.note || '') && String([...next.removed].sort()) === String([...(i.removed || [])].sort());
  if (same) return plan([]);
  const t = tableOf(s, i.tableId) || { label: 'Table' };
  const text = `✎ ${t.label}: ${i.name} changed (${i.qty} → ${next.qty})${next.removed.length ? ' · no ' + next.removed.join(', no ').toLowerCase() : ''}${next.note ? ' · ' + next.note : ''}`;
  const notes = stationStaff(s, i.station).map((x) => note(key, x.id, text));
  return plan([
    update('order_items', itemId, { ...next, edited: true }),
    notes.length && alerts(notes),
    i.printed && canPrintChanges(s) && insert('print_jobs', jobs(s, key, i.tableId, [{ ...i, ...next }], 'AMENDED', now)),
  ]);
}

export function voidItem(s, me, itemId, key, now = Date.now()) {
  const i = s.items.find((x) => x.id === itemId);
  if (!isFloorStaff(me)) return fail('Only waiters can change an order');
  if (!canChange(i)) return fail('This item can no longer be removed');
  const t = tableOf(s, i.tableId) || { label: 'Table' };
  const notes = stationStaff(s, i.station).map((x) => note(key, x.id, `✖ ${t.label}: ${i.name} cancelled`));
  return plan([
    update('order_items', itemId, { status: 'void', edited: true }),
    tableAfter(s, i.tableId, [itemId], 'void'),
    notes.length && alerts(notes),
    i.printed && canPrintChanges(s) && insert('print_jobs', jobs(s, key, i.tableId, [i], 'CANCELLED', now)),
  ]);
}

/* ---------- bill ---------- */

export function setBill(s, me, orderId, change) {
  const o = s.orders.find((x) => x.id === orderId && x.open);
  if (!isFloorStaff(me)) return fail('Only waiters can change a bill');
  if (!o) return fail('This bill is already closed');
  const row = {};
  if ('discountPct' in change) {
    if (!discountsFor(me).includes(change.discountPct)) return fail('Ask an admin for a discount over 20%');
    row.discount_pct = change.discountPct;
  }
  if ('tip' in change) {
    if (!(change.tip >= 0 && change.tip <= 10000)) return fail('Enter a tip between €0 and €10,000');
    row.tip = Math.round(change.tip * 100) / 100;
  }
  if ('tipTo' in change) row.tip_to = change.tipTo === 'team' ? 'team' : 'waiter';
  return plan([update('orders', orderId, row)]);
}

// Records that the guests paid. It does not charge a card: that happens on the payment terminal.
export function pay(s, me, tableId, method, now = Date.now()) {
  const o = openOrder(s, tableId);
  if (!isFloorStaff(me)) return fail('Only waiters can close a bill');
  if (!o) return fail('This bill is already closed');
  if (!['card', 'cash'].includes(method)) return fail('Choose card or cash');
  if (orderItems(s, o.id).some((i) => ACTIVE.includes(i.status))) return fail('Some items are not served yet');
  const empty = !liveItems(s, o.id).length;
  const today = localDate(now);
  const done = s.reservations.filter((r) => r.tableId === tableId && r.date === today && r.status === 'seated').map((r) => r.id);
  return plan([
    update('orders', o.id, { status: 'closed', payment_method: method }),
    update('dining_tables', tableId, { status: empty ? 'dirty' : 'paid' }),
    done.length && update('reservations', done, { status: 'completed' }),
  ]);
}

/* ---------- tables ---------- */

export function seat(s, me, tableId, now = Date.now()) {
  const t = tableOf(s, tableId);
  if (!isFloorStaff(me)) return fail('Only waiters can seat guests');
  if (!t || !['free', 'reserved'].includes(t.status)) return fail('This table is taken');
  // Only a booking around now belongs to these guests; one for tonight stays booked when a lunch guest sits down.
  const at = minutes(localTime(now));
  const booked = s.reservations
    .filter((r) => r.tableId === tableId && r.date === localDate(now) && r.status === 'booked' && Math.abs(minutes(r.time) - at) < 120)
    .sort((a, b) => Math.abs(minutes(a.time) - at) - Math.abs(minutes(b.time) - at))[0];
  return plan([
    update('dining_tables', tableId, { status: 'seated', ...(t.serverId ? {} : { server_id: me.id }) }),
    booked && update('reservations', booked.id, { status: 'seated' }),
  ]);
}
export function guestsLeft(s, me, tableId) {
  const t = tableOf(s, tableId);
  if (!isFloorStaff(me)) return fail('Only waiters can do this');
  if (!t || !['seated', 'paid'].includes(t.status)) return fail('This table is still in service');
  if (openOrder(s, tableId)) return fail('Close the open bill first');
  return plan([update('dining_tables', tableId, { status: 'dirty' })]);
}
export function cleaned(s, me, tableId) {
  const t = tableOf(s, tableId);
  if (!isFloorStaff(me)) return fail('Only waiters can do this');
  if (!t || t.status !== 'dirty') return fail('This table does not need cleaning');
  return plan([update('dining_tables', tableId, { status: 'free' })]);
}
export function assign(s, me, tableId, staffId) {
  if (!isFloorStaff(me)) return fail('Only waiters can do this');
  const person = s.staff.find((x) => x.id === staffId);
  if (staffId && (!person || person.off || !isFloorStaff(person))) return fail('Pick a waiter');
  return plan([update('dining_tables', tableId, { server_id: staffId || null })]);
}

/* ---------- bookings ---------- */

export function checkBooking(s, b, now = Date.now()) {
  const t = tableOf(s, b.tableId);
  const at = minutes(b.time);
  if (!b.name.trim()) return 'Enter a name';
  if (b.phone.trim().length < 6) return 'Enter a phone number';
  if (b.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email.trim())) return 'Check the email address';
  if (!/^\d{4}-\d\d-\d\d$/.test(b.date) || b.date < localDate(now)) return 'Pick today or later';
  if (!/^\d\d:\d\d$/.test(b.time) || at < 660 || at > 1410) return 'We take bookings 11:00 to 23:30';
  if (b.date === localDate(now) && at < minutes(localTime(now))) return 'That time has passed';
  if (!(b.party >= 1)) return 'Enter the party size';
  if (!t) return 'Pick a table';
  if (b.party > t.seats) return `${t.label} seats ${t.seats}`;
  if (b.party > 20) return 'Bookings are for up to 20 guests';
  const clash = s.reservations.some((r) => r.tableId === b.tableId && r.date === b.date && r.status === 'booked' && Math.abs(minutes(r.time) - at) < 120);
  return clash ? `${t.label} is held within 2 hours of this time` : '';
}
export const freeTables = (s, b, now = Date.now()) =>
  s.tables.filter((t) => !checkBooking(s, { ...b, name: 'x', phone: '000000', email: '', tableId: t.id }, now)).sort((a, c) => a.seats - c.seats);

export function addBooking(s, me, b, key, now = Date.now()) {
  if (!isFloorStaff(me)) return fail('Only waiters can add bookings');
  const problem = checkBooking(s, b, now);
  if (problem) return fail(problem);
  return plan([
    insert('reservations', {
      id: 'r' + key, name: b.name.trim(), phone: b.phone.trim(), email: (b.email || '').trim(), date: b.date, time: b.time, party: b.party,
      table_id: b.tableId, notes: (b.notes || '').trim(), source: 'Phone', status: 'booked',
    }),
    b.date === localDate(now) && tableOf(s, b.tableId).status === 'free' && update('dining_tables', b.tableId, { status: 'reserved' }),
  ]);
}
export function actOnBooking(s, me, id, status, now = Date.now()) {
  const r = s.reservations.find((x) => x.id === id);
  if (!isFloorStaff(me)) return fail('Only waiters can change bookings');
  if (!r || r.status !== 'booked') return fail('This booking has already changed');
  const t = tableOf(s, r.tableId);
  if (status === 'seated') {
    if (r.date !== localDate(now)) return fail('This booking is not for today');
    if (!t) return fail('This booking has no table');
    if (!['free', 'reserved'].includes(t.status)) return fail(`${t.label} is ${STATUS_LABEL[t.status].toLowerCase()}`);
    return plan([
      update('reservations', id, { status }),
      update('dining_tables', t.id, { status: 'seated', ...(t.serverId ? {} : { server_id: me.id }) }),
    ]);
  }
  if (!['no_show', 'cancelled'].includes(status)) return fail('Unknown change');
  const others = s.reservations.some((x) => x.id !== id && x.tableId === r.tableId && x.date === localDate(now) && x.status === 'booked');
  const frees = t && t.status === 'reserved' && r.date === localDate(now) && !others;
  return plan([update('reservations', id, { status }), frees && update('dining_tables', t.id, { status: 'free' })]);
}

/* ---------- alerts ---------- */

export const myNotes = (s, me) => s.notes.filter((n) => n.to === me.id);
export function readNotes(s, me) {
  const ids = myNotes(s, me).filter((n) => !n.read).map((n) => n.id);
  return plan(ids.length ? [update('notes', ids, { read: true })] : []);
}

/* ---------- what should ring ---------- */

const PLAIN = /^(⚠ Allergy note\. |✎ |✖ )/;
// Messages people write (their id starts with "m") are never taken for an order.
export const noteKind = ({ id, msg }) => (id[0] === 'm' ? 'info' : /: \d+ new (dish|drink)(es|s)?$/.test(msg) ? 'new' : /: .+ ready$/.test(msg) && !/^[✎✖]/.test(msg) ? 'ready' : 'info');
export const noteTable = (s, msg) => s.tables.find((t) => msg.replace(PLAIN, '').startsWith(t.label + ': '));
// Compares what this phone knew with what just arrived. alarms ring until somebody taps, chimes ring once.
// Admins can also hear (once) every order and ready dish that is meant for somebody else.
export function whatRings(before, after, me, everything = false) {
  const known = new Set(before.notes.map((n) => n.id));
  const fresh = myNotes(after, me).filter((n) => !n.read && !known.has(n.id)).map((n) => ({ id: n.id, kind: noteKind(n), msg: n.msg }));
  const alarms = fresh.filter((n) => n.kind !== 'info'), chimes = fresh.filter((n) => n.kind === 'info');
  if (everything && me.role === 'admin') {
    const was = new Map(before.items.map((i) => [i.id, i.status])), groups = new Map();
    for (const i of after.items) {
      const kind = i.status === 'received' && !was.has(i.id) ? 'new' : i.status === 'ready' && was.get(i.id) !== 'ready' ? 'ready' : '';
      if (!kind) continue;
      const t = tableOf(after, i.tableId), key = kind + i.tableId;
      if (kind === 'ready' && alarms.some((a) => a.kind === 'ready' && noteTable(after, a.msg) === t)) continue;
      const g = groups.get(key) || { id: 'x' + key, kind: 'info', label: t ? t.label : 'An order', verb: kind === 'new' ? 'new order' : 'ready', list: [] };
      g.list.push(`${i.qty}× ${i.name}`);
      groups.set(key, g);
    }
    for (const g of groups.values()) chimes.push({ id: g.id, kind: g.kind, msg: `${g.label}, ${g.verb}: ${g.list.join(', ')}` });
  }
  return { alarms, chimes };
}

/* ---------- running the restaurant (admins) ---------- */

const isAdmin = (me) => me.role === 'admin';
export const categories = (s) => [...new Set(s.menu.map((m) => m.category))].sort((a, b) => a.localeCompare(b));

// A number somebody typed: "12,50", "12.5" or "€12". Empty or unclear text gives null.
export const typed = (text) => {
  const t = String(text ?? '').replace(/[€\s]/g, '').replace(',', '.');
  return /^\d+(\.\d{1,2})?$/.test(t) ? +t : null;
};
// dish: { id, name, category, station, price, stock, description, ingredients, soldOut }, price and stock as typed.
export function saveDish(s, me, dish, key) {
  if (!isAdmin(me)) return fail('Only admins can change the menu');
  const old = dish.id ? s.menu.find((m) => m.id === dish.id) : null;
  if (dish.id && !old) return fail('This item was removed');
  const name = dish.name.trim(), category = dish.category.trim(), price = typed(dish.price);
  const stock = String(dish.stock ?? '').trim() === '' ? null : typed(dish.stock);
  if (!name || name.length > 80) return fail('Enter a name');
  if (!category) return fail('Enter a category');
  if (!['kitchen', 'bar'].includes(dish.station)) return fail('Pick kitchen or bar');
  if (price == null || price > 10000) return fail('Enter a price, like 12.50');
  if (String(dish.stock ?? '').trim() !== '' && !(Number.isInteger(stock) && stock <= 100000)) return fail('Stock is a whole number, or empty');
  if (s.menu.some((m) => m.id !== dish.id && m.name.toLowerCase() === name.toLowerCase())) return fail(`${name} is already on the menu`);
  const ingredients = [...new Set(dish.ingredients.split(',').map((x) => x.trim()).filter(Boolean))];
  const row = { name, category, station: dish.station, price, stock, description: dish.description.trim(), ingredients, sold_out: !!dish.soldOut };
  if (!old) return plan([insert('menu_items', { id: 'm' + key, ...row, sort: s.menu.reduce((n, m) => Math.max(n, +m.sort || 0), 0) + 1 })]);
  const change = {};
  for (const [k, now] of Object.entries(row)) {
    const before = k === 'sold_out' ? !!old.soldOut : k === 'price' ? +old.price : old[k] ?? (k === 'stock' ? null : k === 'ingredients' ? [] : '');
    // Only what really changed is sent: dishes sold meanwhile keep counting down the stock.
    if (JSON.stringify(before) !== JSON.stringify(now)) change[k] = now;
  }
  return plan([Object.keys(change).length && update('menu_items', dish.id, change)]);
}
export function setSoldOut(s, me, id, soldOut) {
  if (!isAdmin(me)) return fail('Only admins can change the menu');
  return plan([update('menu_items', id, { sold_out: soldOut })]);
}
export function removeDish(s, me, id, now = Date.now()) {
  if (!isAdmin(me)) return fail('Only admins can change the menu');
  return plan([update('menu_items', id, { deleted_at: new Date(now).toISOString() })]);
}

// to: 'all', a role, or the id of one person.
export const receivers = (s, me, to) => s.staff.filter((x) => !x.off && x.id !== me.id && (to === 'all' || x.role === to || x.id === to));
export function sendMessage(s, me, to, text, key) {
  if (!isAdmin(me)) return fail('Only admins can send messages');
  const people = receivers(s, me, to), msg = text.trim();
  if (!msg) return fail('Write a message first');
  if (!people.length) return fail('Nobody to send this to');
  // The "m" marks a message written by a person.
  return plan([insert('notes', people.map((x) => ({ id: 'm' + key + x.id, to_staff: x.id, msg: `${me.name}: ${msg}`.slice(0, 400), read: false })))]);
}

// What is happening this minute, from what the phone already knows.
export function rightNow(s, now = Date.now()) {
  const open = s.orders.filter((o) => o.open), cooking = s.items.filter((i) => ['received', 'preparing'].includes(i.status));
  return {
    tables: s.tables.filter((t) => IN_SERVICE.includes(t.status)).length, allTables: s.tables.length,
    openMoney: open.reduce((n, o) => n + cents(bill(s, o).total), 0) / 100, bills: open.length,
    dishes: cooking.filter((i) => i.station === 'kitchen').reduce((n, i) => n + i.qty, 0), drinks: cooking.filter((i) => i.station === 'bar').reduce((n, i) => n + i.qty, 0),
    late: cooking.filter((i) => waited(i.createdAt, now) >= 20).length, ready: s.items.filter((i) => i.status === 'ready').length,
    low: s.menu.filter((m) => m.stock != null && m.stock <= 5).length, soldOut: s.menu.filter((m) => m.soldOut).length,
    bookings: s.reservations.filter((r) => r.date === localDate(now) && r.status === 'booked').length,
  };
}
export const PERIODS = [['today', 'Today'], ['yesterday', 'Yesterday'], ['week', '7 days'], ['month', '30 days'], ['quarter', '90 days']];
export function period(name, now = Date.now()) {
  const today = localDate(now);
  if (name === 'yesterday') return [addDays(today, -1), addDays(today, -1)];
  return [addDays(today, { today: 0, week: -6, month: -29, quarter: -89 }[name]), today];
}
// Up to 31 bars stay readable on a phone; longer periods are added up per week.
export function bars(days) {
  if (days.length <= 31) return days.map((d) => ({ key: d.day, from: d.day, to: d.day, revenue: +d.revenue, bills: +d.bills }));
  const out = [];
  days.forEach((d, i) => {
    if (i % 7 === 0) out.push({ key: d.day, from: d.day, to: d.day, revenue: 0, bills: 0 });
    const w = out.at(-1); w.to = d.day; w.revenue += +d.revenue; w.bills += +d.bills;
  });
  return out;
}

/* ---------- applying changes to what is on screen ---------- */

const KEY = { orders: 'orders', order_items: 'items', dining_tables: 'tables', reservations: 'reservations', notes: 'notes', menu_items: 'menu' };
const NAME = { to_staff: 'to', served_by: 'by', source: 'src' };
function toLocal(table, row) {
  const out = {};
  for (const k of Object.keys(row)) {
    const name = NAME[k] || k.replace(/_(\w)/g, (_, c) => c.toUpperCase());
    out[name] = (k === 'server_id' || k === 'table_id') && row[k] == null ? '' : row[k];
  }
  if (table === 'orders' && 'status' in row) out.open = row.status === 'open';
  if ('opened_at' in row) out.openedAt = Date.parse(row.opened_at);
  return out;
}
export function applyOp(s, op, now = Date.now()) {
  const key = KEY[op.table];
  if (!key) return s;
  if (op.op === 'insert') {
    const have = new Set(s[key].map((x) => x.id));
    const rows = op.rows.filter((r) => !have.has(r.id)).map((r) => ({ createdAt: now, ...(key === 'notes' ? { t: localTime(now) } : {}), ...toLocal(op.table, r) }));
    return { ...s, [key]: key === 'notes' ? [...rows, ...s[key]] : [...s[key], ...rows] };
  }
  if (op.row.deleted_at) return { ...s, [key]: s[key].filter((x) => !op.ids.includes(x.id)) };
  const change = toLocal(op.table, op.row);
  return { ...s, [key]: s[key].map((x) => (op.ids.includes(x.id) ? { ...x, ...change } : x)) };
}
export const applyAll = (s, ops, now) => ops.reduce((a, op) => applyOp(a, op, now), s);

// Joins what the database sent: everything on the first load, only changed rows after that.
export function merge(s, data, full) {
  const next = { ...s };
  for (const key of ['tables', 'menu', 'orders', 'items', 'reservations', 'notes']) {
    const rows = data[key];
    if (!rows) continue;
    if (full) { next[key] = rows.filter((r) => !r.deleted); continue; }
    if (!rows.length) continue;
    const byId = new Map(rows.map((r) => [r.id, r]));
    const kept = s[key].filter((x) => !(byId.get(x.id) || {}).deleted).map((x) => byId.get(x.id) || x);
    const have = new Set(s[key].map((x) => x.id));
    const added = rows.filter((r) => !r.deleted && !have.has(r.id));
    next[key] = key === 'notes' ? [...added, ...kept] : [...kept, ...added];
  }
  if (data.staff && data.staff.length) next.staff = data.staff;
  if (data.settings && data.settings.length) next.settings = { ...s.settings, ...Object.fromEntries(data.settings.map((r) => [r.id, r])) };
  return next;
}
