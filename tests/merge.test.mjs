import test from 'node:test';
import assert from 'node:assert/strict';
import { addHabit, emptyBook, habitsOn, stroke } from '../public/habits.js';
import { addExcuse, addMeal, addNumber } from '../public/keep.js';
import { mergeText, same } from '../public/merge.js';
import { freshPlan, startWeek } from '../public/plan.js';
const D = '2026-12-25', E = '2026-12-26', T = JSON.stringify, J = JSON.parse, copy = (x) => J(T(x));
const join = (name, base, a, b) => J(mergeText(name, base && T(base), T(a), T(b)));
const add = (b, name) => addHabit(b, { name, amount: 8, unit: 'glass', slot: 'any' }, D);

test('one side changed: that side is taken as it is', () => {
  assert.equal(mergeText('habits', 'a', 'a', 'b'), 'b'); assert.equal(mergeText('habits', 'a', 'b', 'a'), 'b'); assert.equal(mergeText('food', null, 'x', 'x'), 'x');
});
test('two phones add and mark habits without a connection: all of it stays, and no number is used twice', () => {
  const base = emptyBook(); add(base, 'Walk'); const a = copy(base), b = copy(base);
  add(a, 'Read'); stroke(a, 'h2', D, 2); stroke(a, 'h1', D, 1);
  add(b, 'Yoga'); stroke(b, 'h2', D, 5); stroke(b, 'h1', D, 3);
  const m = join('habits', base, a, b), marks = Object.fromEntries(m.habits.map((h) => [h.name, m.log[D][h.id]?.[0]]));
  assert.deepEqual(marks, { Walk: 3, Yoga: 5, Read: 2 }); assert.equal(new Set(m.habits.map((h) => h.id)).size, 3);
});
test('the first login on a phone that was used without login: same habits become one, with both histories', () => {
  const mine = emptyBook(), account = emptyBook(); add(mine, 'Read'); add(mine, 'Walk'); add(account, 'walk'); add(account, 'Drink water');
  stroke(mine, 'h2', E, 4); stroke(mine, 'h1', E, 1); stroke(account, 'h1', D, 6);
  const m = join('habits', null, mine, account); assert.deepEqual(m.habits.map((h) => h.name).sort(), ['Drink water', 'Read', 'walk']);
  const walk = m.habits.find((h) => h.name === 'walk').id, read = m.habits.find((h) => h.name === 'Read').id;
  assert.equal(m.log[D][walk][0], 6); assert.equal(m.log[E][walk][0], 4); assert.equal(m.log[E][read][0], 1); assert.equal(habitsOn(m, E).length, 3);
});
test('a mark taken back on one phone stays taken back', () => {
  const base = emptyBook(); add(base, 'Walk'); stroke(base, 'h1', D, 2); const a = copy(base), b = copy(base); stroke(a, 'h1', D, -2); add(b, 'Read');
  const m = join('habits', base, a, b); assert.equal(m.log[D]?.h1, undefined); assert.equal(m.habits.length, 2);
});
test('meals from both phones are kept, a removed one stays removed', () => {
  const base = { v: 1, days: {} }; addMeal(base, D, [{ name: 'Idli' }], 8); const a = copy(base), b = copy(base);
  addMeal(a, D, [{ name: 'Dal' }], 13); a.days[D].shift(); addMeal(b, D, [{ name: 'Curd' }], 13); addMeal(b, E, [{ name: 'Egg' }], 9);
  const m = join('food', base, a, b); assert.deepEqual(m.days[D].map((x) => x.items[0].name).sort(), ['Curd', 'Dal']); assert.equal(m.days[E].length, 1);
  assert.equal(new Set(Object.values(m.days).flat().map((x) => x.id)).size, 3);
});
test('health numbers join by day, and a lab report is never half of two', () => {
  const base = { v: 1, numbers: {}, report: null }, a = copy(base), b = copy(base);
  addNumber(a, 'weight', '70', D); addNumber(b, 'weight', '71', E); addNumber(b, 'sleep', '7', E); a.report = { say: 'a', tests: [1] }; b.report = { say: 'b', questions: [2] };
  const m = join('health', base, a, b); assert.deepEqual(m.numbers.weight.map((n) => n.value), [70, 71]); assert.equal(m.numbers.sleep.length, 1); assert.deepEqual(m.report, a.report);
  const gone = { ...copy(a), report: null }; assert.equal(join('health', a, gone, { ...copy(a), numbers: b.numbers }).report, null); // a removed report stays removed
});
test('a week is taken whole; the account wins at the first login; done exercises always join', () => {
  const day = (time) => [{ time, kind: 'push' }, ...Array(6).fill(null)], H = { place: 'home', level: 1 }, a = freshPlan(D), b = freshPlan(D);
  startWeek(a, day('06:00'), H, D); a.done = { [D]: { push_up: 10 } }; startWeek(b, day('19:00'), { place: 'gym', level: 3 }, D); b.done = { [D]: { push_up: 12, squat: 5 } };
  let m = join('plan', null, a, b); assert.deepEqual([m.times[0], m.place, m.level], ['19:00', 'gym', 3]); assert.deepEqual(m.done, { [D]: { push_up: 12, squat: 5 } });
  m = join('plan', null, a, freshPlan(D)); assert.equal(m.times[0], '06:00'); assert.equal(m.set, true);
  m = join('plan', b, a, b); assert.equal(m.times[0], '06:00');
});
test('excuses and language join too', () => {
  const base = { v: 1, list: [] }, a = copy(base), b = copy(base); addExcuse(a, D, 'tired', 'x'); addExcuse(b, D, 'guests', 'y'); addExcuse(b, D, 'tired', 'z');
  assert.equal(join('excuses', base, a, b).list.length, 2);
  assert.deepEqual(join('prefs', null, { lang: 'te-IN' }, { lang: 'hi-IN', coachlang: 'hi-IN' }), { lang: 'hi-IN', coachlang: 'hi-IN' });
});
test('joining again changes nothing, so two phones settle', () => {
  const base = emptyBook(); add(base, 'Walk'); const a = copy(base), b = copy(base); add(a, 'Read'); add(b, 'Yoga'); stroke(b, 'h1', D);
  const text = mergeText('habits', T(base), T(a), T(b)); assert.equal(mergeText('habits', T(b), text, T(b)), text); assert.equal(mergeText('habits', T(a), text, text), text); assert.ok(same(J(text), J(text)));
});
