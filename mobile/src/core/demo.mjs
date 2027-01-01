// Sample restaurant for trying the app without an account. Nothing here is sent anywhere.
import { addDays, localDate, localTime, minutes } from './rules.mjs';

const TABLES = [
  ['t1', 'Table 1', 'Window', 3, 3, 5, 22, 16, 'round'], ['t2', 'Table 2', 'Window', 2, 34, 8, 22, 16, 'round'],
  ['t8', 'Table 8', 'Terrace', 6, 68, 8, 28, 20, 'rect'], ['t4', 'Table 4', 'Main room', 4, 3, 38, 26, 18, 'rect'],
  ['t5', 'Table 5', 'Main room', 4, 36, 38, 26, 18, 'rect'], ['t12', 'Table 12', 'Main room', 4, 70, 38, 26, 18, 'rect'],
  ['t10', 'Table 10', 'Private room', 8, 62, 68, 34, 22, 'rect'], ['b1', 'Bar 1', 'Bar', 4, 3, 74, 46, 14, 'rect'],
];
const MENU = [
  ['m1', 'Goulash soup', 'Starters', 'kitchen', 9, ['Sour cream', 'Paprika', 'Onion']],
  ['m2', 'Burrata & tomato', 'Starters', 'kitchen', 12, ['Basil', 'Pine nuts']],
  ['m3', 'Duck breast', 'Mains', 'kitchen', 26, ['Cherry sauce', 'Cabbage']],
  ['m4', 'Mushroom risotto', 'Mains', 'kitchen', 19, ['Parmesan', 'Truffle oil']],
  ['m5', 'Chocolate fondant', 'Desserts', 'kitchen', 9, ['Ice cream']],
  ['d1', 'Aperol spritz', 'Cocktails', 'bar', 9, [], 24], ['d2', 'Old fashioned', 'Cocktails', 'bar', 13, [], 24],
  ['d3', 'Tokaji (glass)', 'Wine', 'bar', 8, [], 3], ['d4', 'Craft lager', 'Beer', 'bar', 6, [], 0],
  ['d5', 'Sparkling water', 'Soft drinks', 'bar', 4, [], 48],
];

export function demoState(now = Date.now()) {
  const ago = (m) => now - m * 60000;
  const today = localDate(now);
  const clock = (plus) => {
    const at = Math.min(23 * 60 + 30, Math.max(11 * 60, Math.ceil((minutes(localTime(now)) + plus) / 15) * 15));
    return String(Math.floor(at / 60)).padStart(2, '0') + ':' + String(at % 60).padStart(2, '0');
  };
  const live = { t4: ['waiting', 's2'], t8: ['waiting', 's3'], t2: ['served', 's2'], t12: ['dirty', ''], t10: ['reserved', ''] };
  const menu = MENU.map(([id, name, category, station, price, ingredients, stock]) => ({
    id, name, category, station, price, ingredients, stock: stock ?? null, soldOut: stock === 0, description: '', image: '',
  }));
  const item = (id, orderId, tableId, menuId, qty, status, min, more = {}) => {
    const m = menu.find((x) => x.id === menuId);
    return { id, orderId, tableId, menuId, name: m.name, price: m.price, station: m.station, qty, status, note: '', seat: 0, edited: false, printed: false, by: '', removed: [], createdAt: ago(min), ...more };
  };
  return {
    tables: TABLES.map(([id, label, zone, seats, x, y, w, h, shape]) => ({
      id, label, zone, seats, x, y, w, h, shape, rotation: 0, status: (live[id] || ['free'])[0], serverId: (live[id] || [])[1] || '',
    })),
    menu,
    orders: [
      { id: 'o1', tableId: 't4', open: true, status: 'open', discountPct: 0, tip: 0, tipTo: 'waiter', serverId: 's2', openedAt: ago(14) },
      { id: 'o2', tableId: 't8', open: true, status: 'open', discountPct: 0, tip: 0, tipTo: 'waiter', serverId: 's3', openedAt: ago(24) },
      { id: 'o3', tableId: 't2', open: true, status: 'open', discountPct: 10, tip: 0, tipTo: 'waiter', serverId: 's2', openedAt: ago(52) },
    ],
    items: [
      item('i1', 'o1', 't4', 'm1', 2, 'ready', 14), item('i2', 'o1', 't4', 'm3', 1, 'preparing', 14, { removed: ['Cherry sauce'] }),
      item('i3', 'o1', 't4', 'm4', 1, 'received', 6, { note: 'Nut allergy' }), item('i4', 'o1', 't4', 'd1', 2, 'received', 6),
      item('i5', 'o2', 't8', 'm3', 3, 'preparing', 24), item('i6', 'o2', 't8', 'd2', 2, 'ready', 10), item('i7', 'o2', 't8', 'd5', 4, 'served', 24),
      item('i8', 'o3', 't2', 'm2', 2, 'served', 52), item('i9', 'o3', 't2', 'd3', 2, 'served', 50),
    ],
    reservations: [
      { id: 'r1', name: 'Nagy family', phone: '+36 1 555 0101', email: '', date: today, time: clock(60), party: 6, tableId: 't10', notes: 'Birthday', src: 'Phone', status: 'booked' },
      { id: 'r2', name: 'Sample guest', phone: '+36 1 555 0102', email: '', date: addDays(today, 1), time: '19:30', party: 2, tableId: 't1', notes: '', src: 'Website', status: 'booked' },
    ],
    staff: [
      { id: 's1', name: 'Anna', role: 'admin', off: false }, { id: 's2', name: 'Réka', role: 'server', off: false },
      { id: 's3', name: 'Bálint', role: 'server', off: false }, { id: 's4', name: 'Noémi', role: 'kitchen', off: false },
      { id: 's5', name: 'Máté', role: 'bar', off: false },
    ],
    notes: [{ id: 'n1', to: 's2', msg: 'Table 4: 2× Goulash soup ready', t: localTime(ago(1)), read: false, createdAt: ago(1) }],
    settings: { service: { id: 'service', happyHour: false }, print: { id: 'print', mode: 'off', via: 'dialog' } },
  };
}

// Made-up figures that stay the same for the same day.
const day = (date) => {
  const n = [...date].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7), weekend = [0, 5, 6].includes(new Date(date + 'T12:00:00Z').getUTCDay());
  const bills = 18 + (n % 14) + (weekend ? 16 : 0);
  return { day: date, bills, revenue: bills * (41 + (n % 17)) };
};
export function sampleReport(from, to) {
  const days = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(day(d));
  const revenue = days.reduce((a, d) => a + d.revenue, 0), bills = days.reduce((a, d) => a + d.bills, 0), part = (x) => Math.round(revenue * x);
  return {
    from, to, bills, revenue, tips: part(0.08), discounts: part(0.03), days,
    items: [['Goulash soup', 0.62, 9], ['Duck breast', 0.44, 26], ['Aperol spritz', 0.41, 9], ['Mushroom risotto', 0.33, 19], ['Craft lager', 0.3, 6]].map(([name, x, price]) => ({ name, qty: Math.round(bills * x), revenue: Math.round(bills * x) * price })),
    stations: { kitchen: part(0.68), bar: revenue - part(0.68) }, payments: { card: part(0.81), cash: revenue - part(0.81) },
    staff: [{ id: 's2', name: 'Réka', bills: Math.ceil(bills * 0.54), revenue: part(0.56), tips: part(0.05) }, { id: 's3', name: 'Bálint', bills: bills - Math.ceil(bills * 0.54), revenue: revenue - part(0.56), tips: part(0.03) }],
    bookings: { total: days.length * 6, guests: days.length * 19, noShow: Math.floor(days.length / 3), cancelled: Math.floor(days.length / 2) },
  };
}
export function sampleHistory(text = '', now = Date.now()) {
  const line = (name, qty, price) => ({ id: name, name, qty, price, status: 'served', note: '', removed: [] });
  const all = [
    ['Table 5', 'Réka', 95, [line('Duck breast', 2, 26), line('Tokaji (glass)', 2, 8), line('Chocolate fondant', 1, 9)], 'card', 8],
    ['Table 1', 'Bálint', 190, [line('Goulash soup', 3, 9), line('Craft lager', 3, 6)], 'cash', 0], ['Bar 1', 'Réka', 260, [line('Old fashioned', 2, 13)], 'card', 3],
  ].map(([tableLabel, serverName, ago, items, method, tip], i) => {
    const total = items.reduce((a, x) => a + x.qty * x.price, 0);
    return { id: 'past' + i, tableLabel, serverName, updatedAt: now - ago * 60000, items, subtotal: total, total, discountPct: 0, tip, paymentMethod: method, payments: [] };
  });
  const q = text.trim().toLowerCase(), orders = all.filter((o) => !q || [o.tableLabel, o.serverName, ...o.items.map((i) => i.name)].some((x) => x.toLowerCase().includes(q)));
  return { total: orders.length, orders };
}
