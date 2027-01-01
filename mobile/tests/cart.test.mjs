import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/core/cart.mjs';

test('adding and taking off dishes per seat', () => {
  let l = C.add([], 'm1', 0, 'a');
  l = C.add(l, 'm1', 0, 'b');
  l = C.add(l, 'm1', 2, 'c');
  assert.deepEqual([l.length, C.count(l, 'm1', 0), C.count(l, 'm1', 2)], [2, 2, 1]);
  l = C.take(l, 'm1', 2);
  assert.equal(l.length, 1);
});
test('leaving an ingredient out of one of three portions splits the line', () => {
  let l = C.setQty(C.add([], 'm1', 0, 'a'), 'a', 3);
  l = C.toggleRemoved(l, 'a', 'Onion', 'b');
  assert.deepEqual(l.map((x) => [x.qty, x.removed]), [[2, []], [1, ['Onion']]]);
  l = C.take(l, 'm1', 0);
  assert.deepEqual(l.map((x) => x.qty), [1, 1], 'the special portion stays');
  assert.deepEqual(C.toggleRemoved(l, 'b', 'Onion', 'z').map((x) => x.removed), [[], []]);
});
test('quick notes switch on and off without touching typed text', () => {
  const on = C.toggleWord('extra bread', 'Nut allergy');
  assert.equal(on, 'extra bread, Nut allergy');
  assert.equal(C.toggleWord(on, 'Nut allergy'), 'extra bread');
});
