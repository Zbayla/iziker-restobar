import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as R from '../src/core/rules.mjs';
import { demoState } from '../src/core/demo.mjs';

const NOW = Date.parse('2027-01-15T17:00:00Z'); // 18:00 in Budapest
const state = () => demoState(NOW);
const [admin, waiter, , cook, barman] = state().staff;
const run = (s, p) => { assert.equal(p.error, undefined, p.error); return R.applyAll(s, p.ops, NOW); };
const line = (id, menuId, qty = 1, more = {}) => ({ id, menuId, qty, seat: 0, note: '', removed: [], ...more });
const tb = (s, id) => R.tableOf(s, id);

test('a whole visit: seat, order, cook, serve, pay, leave, clean', () => {
  let s = run(state(), R.seat(state(), waiter, 't1', NOW));
  assert.equal(tb(s, 't1').status, 'seated');
  assert.equal(tb(s, 't1').serverId, waiter.id);
  s = run(s, R.sendOrder(s, waiter, 't1', [line('a', 'm1', 2), line('b', 'd1')], 'k1', NOW));
  const order = R.openOrder(s, 't1');
  assert.equal(tb(s, 't1').status, 'waiting');
  assert.equal(R.bill(s, order).due, 27);
  assert.match(R.pay(s, waiter, 't1', 'card', NOW).error, /not served/);
  s = run(s, R.startItems(s, cook, 'ia', 'k2', NOW));
  s = run(s, R.readyItem(s, cook, 'ia', 'k3'));
  assert.ok(R.myNotes(s, waiter).some((n) => n.msg.includes('Goulash soup ready')));
  s = run(s, R.serveItems(s, waiter, ['ia']));
  assert.equal(tb(s, 't1').status, 'waiting', 'the drink is still coming');
  s = run(s, R.startItems(s, barman, 'ib', 'k4', NOW));
  s = run(s, R.readyItem(s, barman, 'ib', 'k5'));
  s = run(s, R.serveItems(s, waiter, ['ib']));
  assert.equal(tb(s, 't1').status, 'served');
  s = run(s, R.pay(s, waiter, 't1', 'card', NOW));
  assert.equal(R.openOrder(s, 't1'), undefined);
  assert.equal(tb(s, 't1').status, 'paid');
  s = run(s, R.guestsLeft(s, waiter, 't1'));
  s = run(s, R.cleaned(s, waiter, 't1'));
  assert.equal(tb(s, 't1').status, 'free');
});

test('sending again after a lost connection never doubles a dish', () => {
  let s = run(state(), R.seat(state(), waiter, 't1', NOW));
  const lines = [line('a', 'm1'), line('b', 'm3')];
  const first = R.sendOrder(s, waiter, 't1', lines, 'k', NOW);
  // The order and its dishes arrived, the answer did not.
  s = R.applyAll(s, first.ops.slice(0, 2), NOW);
  assert.deepEqual(R.sendOrder(s, waiter, 't1', lines, 'k', NOW).ops, []);
  s = run(s, R.sendOrder(s, waiter, 't1', [...lines, line('c', 'm5')], 'k', NOW));
  assert.equal(s.items.filter((i) => i.tableId === 't1').length, 3);
  assert.equal(s.orders.filter((o) => o.tableId === 't1').length, 1);
});

test('orders are refused for sold-out dishes, too little stock, wrong tables and wrong roles', () => {
  const s = state();
  assert.match(R.sendOrder(s, waiter, 't4', [line('a', 'd4')], 'k', NOW).error, /sold out/);
  assert.match(R.sendOrder(s, waiter, 't4', [line('a', 'd3', 2), line('b', 'd3', 2, { seat: 1 })], 'k', NOW).error, /Only 3/);
  assert.match(R.sendOrder(s, waiter, 't12', [line('a', 'm1')], 'k', NOW).error, /cleaning/);
  assert.match(R.sendOrder(s, cook, 't4', [line('a', 'm1')], 'k', NOW).error, /waiters/);
  assert.match(R.sendOrder(s, waiter, 't4', [], 'k', NOW).error, /something/);
});

test('an allergy note is called out to the kitchen and only the kitchen', () => {
  const s = state();
  const p = R.sendOrder(s, waiter, 't4', [line('a', 'm1', 1, { note: 'Nut allergy' }), line('b', 'd1')], 'k', NOW);
  const notes = p.ops.find((o) => o.table === 'notes').rows;
  assert.match(notes.find((n) => n.to_staff === cook.id).msg, /Allergy/);
  assert.doesNotMatch(notes.find((n) => n.to_staff === barman.id).msg, /Allergy/);
});

test('each station only moves its own items, one step at a time', () => {
  const s = state();
  assert.match(R.startItems(s, barman, 'i3', 'k', NOW).error, /kitchen/);
  assert.match(R.readyItem(s, cook, 'i3', 'k').error, /moved on/);
  assert.match(R.serveItems(s, cook, ['i1']).error, /waiters/);
  assert.match(R.serveItems(s, waiter, ['i2']).error, /ready/);
});

test('changing and removing items follows how far the kitchen is', () => {
  const s = state();
  assert.match(R.editItem(s, waiter, 'i2', { qty: 2, removed: ['Cherry sauce'] }, 'k', NOW).error, /reduce/);
  assert.match(R.editItem(s, waiter, 'i1', { qty: 1 }, 'k', NOW).error, /no longer/);
  const s2 = run(s, R.editItem(s, waiter, 'i3', { qty: 3, note: 'Gluten-free', removed: ['Parmesan'] }, 'k', NOW));
  const i = s2.items.find((x) => x.id === 'i3');
  assert.deepEqual([i.qty, i.note, i.removed, i.edited], [3, 'Gluten-free', ['Parmesan'], true]);
  assert.deepEqual(R.editItem(s, waiter, 'i3', { qty: 1, note: 'Nut allergy', removed: [] }, 'k', NOW).ops, []);
  const s3 = run(s, R.voidItem(s, waiter, 'i3', 'k', NOW));
  assert.equal(R.bill(s3, R.openOrder(s3, 't4')).subtotal, 18 + 26 + 18);
});

test('bills: discount, tip and equal shares always add up to the cent', () => {
  let s = state();
  const o = R.openOrder(s, 't2'); // 2×12 + 2×8 = 40, 10% off
  assert.equal(R.bill(s, o).total, 36);
  s = run(s, R.setBill(s, waiter, o.id, { tip: R.tipFor(s, o, 15) }));
  const b = R.bill(s, R.openOrder(s, 't2'), 7);
  assert.equal(b.tip, 5.4);
  assert.equal(b.shares.reduce((a, x) => a + R.cents(x), 0), R.cents(41.4));
  assert.match(R.setBill(s, waiter, o.id, { discountPct: 50 }).error, /admin/);
  assert.equal(R.setBill(s, admin, o.id, { discountPct: 50 }).error, undefined);
  assert.match(R.setBill(s, waiter, o.id, { tip: -1 }).error, /tip/);
  assert.match(R.setBill(s, waiter, o.id, { tip: NaN }).error, /tip/);
});

test('happy hour takes 20% off drinks only', () => {
  const s = state(); s.settings.service.happyHour = true;
  assert.equal(R.priceOf(s, s.menu.find((m) => m.id === 'd1')), 7.2);
  assert.equal(R.priceOf(s, s.menu.find((m) => m.id === 'm1')), 9);
});

test('seating a walk-in leaves a booking for much later alone', () => {
  const s = state();
  s.reservations[0] = { ...s.reservations[0], time: '22:00' };
  const late = run(s, R.seat(s, waiter, 't10', NOW));
  assert.equal(late.reservations[0].status, 'booked');
  s.reservations[0] = { ...s.reservations[0], time: '18:30' };
  assert.equal(run(s, R.seat(s, waiter, 't10', NOW)).reservations[0].status, 'seated');
});

test('bookings are checked like on the website', () => {
  const s = state();
  const b = { name: 'Test', phone: '123456', email: '', date: '2027-01-15', time: '20:00', party: 2, tableId: 't1', notes: '' };
  assert.equal(R.checkBooking(s, b, NOW), '');
  assert.match(R.checkBooking(s, { ...b, time: '10:00' }, NOW), /11:00/);
  assert.match(R.checkBooking(s, { ...b, time: '17:00' }, NOW), /passed/);
  assert.match(R.checkBooking(s, { ...b, date: '2027-01-14' }, NOW), /today/);
  assert.match(R.checkBooking(s, { ...b, party: 4 }, NOW), /seats 3/);
  assert.match(R.checkBooking(s, { ...b, tableId: 't10' }, NOW), /held/);
  assert.match(R.checkBooking(s, { ...b, email: 'nope' }, NOW), /email/);
  const s2 = run(s, R.addBooking(s, waiter, b, 'k', NOW));
  assert.equal(tb(s2, 't1').status, 'reserved');
  const s3 = run(s2, R.actOnBooking(s2, waiter, 'rk', 'cancelled', NOW));
  assert.equal(tb(s3, 't1').status, 'free');
  assert.match(R.actOnBooking(s, waiter, 'r2', 'seated', NOW).error, /not for today/);
});

test('updates from the database: changes replace, deletions remove, the rest stays', () => {
  const s = state();
  const next = R.merge(s, { tables: [{ ...s.tables[0], status: 'dirty' }, { ...s.tables[1], deleted: true }, { id: 'tx', label: 'New' }], menu: [] }, false);
  assert.equal(next.tables.length, s.tables.length);
  assert.equal(tb(next, 't1').status, 'dirty');
  assert.equal(tb(next, 't2'), undefined);
  assert.equal(next.menu, s.menu);
});

test('a phone prints only through the printer bridge', () => {
  const s = state();
  s.settings.print = { mode: 'sent', via: 'dialog' };
  assert.ok(!R.sendOrder(s, waiter, 't4', [line('a', 'm1')], 'k', NOW).ops.some((o) => o.table === 'print_jobs'));
  s.settings.print = { mode: 'sent', via: 'bridge' };
  const jobs = R.sendOrder(s, waiter, 't4', [line('a', 'm1', 2, { note: 'Nut allergy' }), line('b', 'd1')], 'k', NOW).ops.find((o) => o.table === 'print_jobs').rows;
  assert.deepEqual(jobs.map((j) => j.station), ['kitchen', 'bar']);
  assert.match(jobs[0].body, /2 x Goulash soup[\s\S]*!! Nut allergy/);
});

test('the app talks to the same database as the website', () => {
  const box = { window: {} };
  vm.runInNewContext(fs.readFileSync(new URL('../../site/config.js', import.meta.url), 'utf8'), box);
  const mine = fs.readFileSync(new URL('../src/config.js', import.meta.url), 'utf8');
  assert.ok(mine.includes(`'${box.window.IZIKER_CONFIG.supabaseUrl}'`));
  assert.ok(mine.includes(`'${box.window.IZIKER_CONFIG.supabaseAnonKey}'`));
});

test('admins change the menu; only what changed is sent', () => {
  const s = state(), m = s.menu.find((x) => x.id === 'm1');
  const form = { id: 'm1', name: m.name, category: m.category, station: m.station, price: String(m.price), stock: '', description: '', ingredients: m.ingredients.join(', '), soldOut: false };
  assert.deepEqual(R.saveDish(s, admin, form, 'k').ops, []);
  assert.deepEqual(R.saveDish(s, admin, { ...form, price: '9,50' }, 'k').ops[0].row, { price: 9.5 });
  assert.match(R.saveDish(s, waiter, form, 'k').error, /admins/);
  for (const bad of [{ price: 'abc' }, { price: '' }, { price: '-3' }, { name: ' ' }, { stock: '1.5' }, { name: 'duck BREAST' }]) assert.ok(R.saveDish(s, admin, { ...form, ...bad }, 'k').error, JSON.stringify(bad));
  const more = run(s, R.saveDish(s, admin, { ...form, id: '', name: 'Lángos', price: '7', stock: '12', ingredients: 'Garlic, Cheese, Garlic' }, 'new'));
  const made = more.menu.find((x) => x.name === 'Lángos');
  assert.deepEqual([made.price, made.stock, made.soldOut, made.ingredients], [7, 12, false, ['Garlic', 'Cheese']]);
  assert.equal(run(more, R.setSoldOut(more, admin, made.id, true)).menu.find((x) => x.id === made.id).soldOut, true);
  assert.equal(run(more, R.removeDish(more, admin, made.id, NOW)).menu.some((x) => x.id === made.id), false);
});
test('messages go to the right people, never to locked accounts or yourself', () => {
  const s = state();
  s.staff.find((x) => x.id === 's3').off = true;
  assert.deepEqual(R.sendMessage(s, admin, 'all', 'Hi', 'k').ops[0].rows.map((n) => n.to_staff), ['s2', 's4', 's5']);
  assert.deepEqual(R.sendMessage(s, admin, 'server', 'Hi', 'k').ops[0].rows.map((n) => [n.to_staff, n.msg, n.id[0]]), [['s2', 'Anna: Hi', 'm']]);
  assert.ok(R.sendMessage(s, admin, 'all', '  ', 'k').error);
  assert.match(R.sendMessage(s, cook, 'all', 'Hi', 'k').error, /admins/);
});
test('the dashboard counts what is happening now', () => {
  const now = R.rightNow(state(), NOW);
  assert.deepEqual([now.dishes, now.drinks, now.late, now.ready, now.bookings], [5, 2, 1, 2, 1]);
  assert.deepEqual(R.period('week', NOW), ['2027-01-09', '2027-01-15']);
  const days = Array.from({ length: 90 }, (_, i) => ({ day: R.addDays('2026-10-01', i), revenue: 1, bills: 1 }));
  assert.equal(R.bars(days).length, 13);
  assert.equal(R.bars(days).reduce((n, b) => n + b.revenue, 0), 90);
});
test('alerts written by the database are marked, so the phone does not send them twice', () => {
  const s = state(), p = R.sendOrder(s, waiter, 't4', [line('zz', 'm1')], 'k', NOW);
  assert.deepEqual(p.ops.filter((o) => o.auto).map((o) => o.table), ['notes']);
  assert.ok(R.sendMessage(s, admin, 'all', 'Hi', 'k').ops.every((o) => !o.auto));
});

test('new orders and ready dishes ring until tapped, other alerts ring once', () => {
  const before = state(), note = (id, to, msg) => ({ id, to, msg, t: '', read: false, createdAt: NOW });
  const after = { ...before, notes: [...before.notes, note('a1', 's4', '⚠ Allergy note. Table 1: 2 new dishes'), note('a2', 's2', 'Table 4: 1× Duck breast ready'),
    note('a3', 's4', '✖ Table 1: Duck breast cancelled'), note('m4', 's4', 'Anna: dinner is ready')] };
  const ids = (me) => { const r = R.whatRings(before, after, me, true); return [r.alarms.map((a) => a.id), r.chimes.map((a) => a.id)]; };
  assert.deepEqual(ids(cook), [['a1'], ['a3', 'm4']]);
  assert.deepEqual(ids(waiter), [['a2'], []]);
  assert.deepEqual(ids(barman), [[], []]);
  assert.equal(R.noteTable(after, '⚠ Allergy note. Table 1: 2 new dishes').id, 't1');
  assert.equal(R.noteKind({ id: 'a9', msg: 'Table 3: 1 new drink' }), 'new');
});
test('admins hear every order once, but not their own and not twice', () => {
  const before = state(), sent = R.sendOrder(before, waiter, 't4', [line('q', 'm1', 2)], 'k', NOW);
  const after = R.applyAll(before, sent.ops, NOW);
  const r = R.whatRings(before, after, admin, true);
  assert.deepEqual([r.alarms.length, r.chimes.map((c) => c.msg)], [0, ['Table 4, new order: 2× Goulash soup']]);
  assert.deepEqual(R.whatRings(before, after, admin, false).chimes, []);
  assert.deepEqual(R.whatRings(before, after, waiter, true).chimes, []);
  assert.deepEqual(R.whatRings(after, after, admin, true).chimes, [], 'an order from this phone is already known');
});
test('kitchen and bar can look at the menu, but not change it', () => {
  for (const p of [cook, barman]) {
    assert.ok(R.ROLE_TABS[p.role].includes('dishes'));
    assert.match(R.setSoldOut(state(), p, 'm1', true).error, /admins/);
  }
});
