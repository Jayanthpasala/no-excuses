import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { addHabit, emptyBook, stroke } from '../public/habits.js';
import { addExcuse, addMeal, addNumber, dropMeal, eaten, excuses, food, health, latest, missing, proteinNeed } from '../public/keep.js';
import { betterDay, nextThing, nowText, weekOf } from '../public/next.js';
import { freshPlan, idsFor, markDone, weekdayOf } from '../public/plan.js';

const { moves } = JSON.parse(fs.readFileSync(new URL('../public/moves.json', import.meta.url)));
const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const FRI = '2026-12-25';
const all = (x = {}) => ({ today: FRI, hour: 18, book: emptyBook(), plan: freshPlan(FRI), moves, food: { v: 1, days: {} }, need: 60, excuses: { v: 1, list: [] }, ...x });

test('a meal fills the plate, and taking it back empties it', () => {
  const s = store(), id = food.change((b) => addMeal(b, FRI, [{ name: 'dal', grams: 125, protein: 7, kcal: 130, group: 'protein' }, { name: 'rice', grams: 900, protein: 20, kcal: 900, group: 'grain' }], 9), s);
  const e = eaten(food.load(s), FRI);
  assert.deepEqual([e.protein, e.bowls.protein, e.bowls.grain, e.bowls.fruit], [27, 0.5, 1, 0]);
  assert.deepEqual(missing(e, 60).includes('vegetable'), true);
  food.change((b) => dropMeal(b, FRI, id), s);
  assert.equal(eaten(food.load(s), FRI).any, false);
});
test('what cannot be read is set aside, never lost', () => {
  const s = store(); s.setItem('health', '{oops');
  assert.deepEqual(health.load(s).numbers, {});
  assert.equal(s.getItem('health.broken'), '{oops');
});
test('health numbers are checked; one per day', () => {
  const b = health.load(store());
  assert.match(addNumber(b, 'pressure', '118', FRI), /118\/76/);
  assert.match(addNumber(b, 'pressure', '70/110', FRI), /118\/76/);
  assert.match(addNumber(b, 'weight', '', FRI), /20 to 300/);
  assert.equal(addNumber(b, 'pressure', ' 118 / 76', FRI), undefined);
  addNumber(b, 'weight', '70', FRI); addNumber(b, 'weight', '68,4', FRI); addNumber(b, 'weight', '69', '2026-12-20');
  assert.equal(latest(b, 'weight').value, 68.4);
  assert.equal(b.numbers.weight.length, 2);
  assert.deepEqual([proteinNeed(68.4), proteinNeed(undefined)], [57, 60]);
});
test('exercise first, then habits, then food, then rest', () => {
  assert.equal(nextThing(all()).type, 'exercise');
  assert.equal(nextThing(all({ hour: 23 })).type, 'rest');
  const plan = freshPlan(FRI), ids = idsFor(plan, weekdayOf(FRI), moves);
  markDone(plan, FRI, ids[0], 10);
  assert.match(nextThing(all({ plan })).title, new RegExp(`^${ids.length - 1} more`));
  for (const id of ids) markDone(plan, FRI, id, 10);
  const book = emptyBook(), h = addHabit(book, { name: 'Drink water', amount: 8, unit: 'glass', slot: 'any' }, FRI);
  stroke(book, h, FRI, 3);
  assert.match(nextThing(all({ plan, book })).say, /3 of 8 glasses/);
  stroke(book, h, FRI, 5);
  assert.equal(nextThing(all({ plan, book })).type, 'food');
  assert.equal(nextThing(all({ plan, book, hour: 9 })).type, 'rest');
  assert.ok(nowText(all({ plan, book })).length < 500);
});
test('the week is counted, and the hardest day finds a rest day', () => {
  const plan = { ...freshPlan('2026-12-01'), days: ['push', 'pull', 'legs', 'rest', 'push', 'pull', 'rest'] };
  for (let d = 1; d <= 25; d++) { const k = `2026-12-${String(d).padStart(2, '0')}`; if (![1, 8, 15, 22].includes(d)) for (const id of idsFor(plan, weekdayOf(k), moves)) markDone(plan, k, id, 10); }
  const ex = excuses.load(store()); addExcuse(ex, '2026-12-22', 'tired', 'a'); addExcuse(ex, '2026-12-22', 'tired', 'b'); addExcuse(ex, '2026-12-23', 'tired', 'c'); addExcuse(ex, '2026-12-23', 'guests', 'd');
  const w = weekOf(all({ plan, excuses: ex }), '2026-12-21');
  assert.deepEqual([w.done, w.planned, w.missed], [3, 4, ['2026-12-22']]);
  assert.deepEqual(w.why[0], ['tired', 2]);
  const b = betterDay(all({ plan }));
  assert.equal(b.hard, 1);
  assert.ok([3, 6].includes(b.rest));
  assert.equal(betterDay(all()), null);
});
