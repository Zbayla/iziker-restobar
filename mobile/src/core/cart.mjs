// The order being put together before it is sent. Every function returns a new list of lines.
import { MAX_QTY } from './rules.mjs';

const plain = (l) => !l.note && !l.removed.length;
const change = (lines, id, more) => lines.map((l) => (l.id === id ? { ...l, ...more } : l));

export const count = (lines, menuId, seat) => lines.filter((l) => l.menuId === menuId && l.seat === seat).reduce((a, l) => a + l.qty, 0);
export function add(lines, menuId, seat, id) {
  const l = lines.find((x) => x.menuId === menuId && x.seat === seat && plain(x) && x.qty < MAX_QTY);
  return l ? change(lines, l.id, { qty: l.qty + 1 }) : [...lines, { id, menuId, seat, qty: 1, note: '', removed: [] }];
}
// Takes one off, plain portions first so a special request is not lost by accident.
export function take(lines, menuId, seat) {
  const mine = lines.filter((x) => x.menuId === menuId && x.seat === seat);
  const l = mine.find(plain) || mine[mine.length - 1];
  return l ? setQty(lines, l.id, l.qty - 1) : lines;
}
export const setQty = (lines, id, qty) => (qty < 1 ? lines.filter((l) => l.id !== id) : change(lines, id, { qty: Math.min(MAX_QTY, qty) }));
export const setNote = (lines, id, note) => change(lines, id, { note: note.slice(0, 120) });
export function toggleWord(note, word) {
  const words = note.split(', ').filter(Boolean);
  return (words.includes(word) ? words.filter((w) => w !== word) : [...words, word]).join(', ');
}
// Leaving something out of a line of several portions changes one portion and keeps the others as they were.
export function toggleRemoved(lines, id, ingredient, newId) {
  const l = lines.find((x) => x.id === id);
  if (!l) return lines;
  const removed = l.removed.includes(ingredient) ? l.removed.filter((x) => x !== ingredient) : [...l.removed, ingredient];
  if (l.qty > 1 && !l.removed.length) {
    return lines.flatMap((x) => (x.id === id ? [{ ...x, qty: x.qty - 1 }, { ...x, id: newId, qty: 1, removed }] : [x]));
  }
  return change(lines, id, { removed });
}
