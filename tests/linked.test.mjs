// The threads between the pages: what one part of the app writes down, another part uses.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { act, aboutText, ago, undo, keepRows } from '../public/agent.js';
import { addHabit, change, emptyBook, load, strokes } from '../public/habits.js';
import { fedBy, food, health } from '../public/keep.js';
import { mergeText } from '../public/merge.js';
import { nextThing, tipsOf, weekOf } from '../public/next.js';
import { freshPlan, halfOf, idsFor, keepTip, leftOn, markDone, markSmall, setKind, stateOf, tipOf } from '../public/plan.js';
const { moves } = JSON.parse(fs.readFileSync('public/moves.json')), T = '2026-12-28', MON = 0; // a Monday
const phone = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const planned = () => { const p = freshPlan('2026-12-01'); setKind(p, MON, 'legs'); return p; };
const all = (more = {}) => ({ today: T, hour: 15, book: emptyBook(), plan: planned(), moves, food: { v: 1, days: {} }, health: { v: 1, numbers: {}, report: null }, excuses: { v: 1, list: [] }, need: 60, ...more });

test('a small set counts for the day and the week, but the planned set stays open', () => {
  const p = planned(), before = leftOn(p, T, moves).length;
  markSmall(p, T, 'squat', 5); markSmall(p, T, 'squat', 5);
  assert.equal(stateOf(p, T, T, moves), 'some');
  assert.equal(leftOn(p, T, moves).length, before);
  const w = weekOf(all({ plan: p }), T);
  assert.deepEqual([w.done, w.small], [1, { squat: 10 }]);
});
test('a correction is remembered, replaced by a newer one, and gone after a whole set without it', () => {
  const p = planned();
  assert.equal(keepTip(p, T, 'squat', { faults: { chest: 1, knees: 4 } }, true), '');
  assert.equal(tipOf(p, 'squat'), 'knees');
  assert.equal(keepTip(p, T, 'squat', { faults: {} }, false), ''); // two good ones are not a set
  assert.equal(tipOf(p, 'squat'), 'knees');
  assert.equal(keepTip(p, T, 'squat', { faults: { chest: 2 } }, true), 'knees');
  assert.equal(tipOf(p, 'squat'), 'chest');
  assert.equal(keepTip(p, T, 'squat', { faults: {}, short: 0 }, true), 'chest');
  assert.deepEqual(tipsOf(p), []);
});
test('the coach hears the last corrections', () => {
  const p = planned();
  keepTip(p, T, 'squat', { faults: { knees: 2 } }, true);
  globalThis.localStorage = phone();
  assert.match(aboutText(all({ plan: p })).now, /corrections: .*quat.*: Push your knees out/);
});
test('after a short night half sets are offered', () => {
  const ids = idsFor(planned(), MON, moves), night = (value) => ({ v: 1, numbers: { sleep: [{ day: T, value }] }, report: null });
  assert.equal(nextThing(all()).easy, false);
  assert.equal(nextThing(all({ health: night(7) })).easy, false);
  const next = nextThing(all({ health: night(4.5) }));
  assert.equal(next.easy, true); assert.match(next.say, /4\.5 hours/);
  assert.match(halfOf(ids, moves), /^easy,\w+:(5|10)/);
});
test('a page leaves itself out of what comes next', () => {
  const book = emptyBook(), p = planned();
  addHabit(book, { name: 'Read', amount: 1, unit: 'time', slot: 'any' }, T);
  assert.equal(nextThing(all({ book })).type, 'exercise');
  assert.equal(nextThing(all({ book }), 'exercise').type, 'habit');
  for (const id of idsFor(p, MON, moves)) markDone(p, T, id, 10);
  assert.equal(nextThing(all({ book, plan: p }), 'habit').type, 'food');
  assert.equal(nextThing(all({ plan: p }), 'food').type, 'rest');
});
test('food keeps the habit it belongs to, once, and undo takes both back', () => {
  const s = phone(), eat = [{ name: 'Banana', count: 1, unit: 'piece', grams: 100, protein: 1, kcal: 90, group: 'fruit' }];
  change((b) => { addHabit(b, { name: 'Eat a fruit', amount: 1, unit: 'time', slot: 'any' }, T); addHabit(b, { name: 'Fruit and vegetables', amount: 3, unit: 'serving', slot: 'any' }, T); addHabit(b, { name: 'Read', amount: 1, unit: 'time', slot: 'any' }, T); }, s);
  const say = () => { const { rows } = act({ food: eat }, { today: T, hour: 13, time: '13:00', moves }, s); keepRows(rows, { today: T, at: '13:00', heard: 'x' }, s); return rows.length; };
  assert.equal(say(), 3); assert.equal(say(), 2); // the fruit habit is full by now
  const [fruit, both, read] = load(s).habits;
  assert.deepEqual([fruit, both, read].map((h) => strokes(load(s), h, T)), [1, 2, 0]);
  undo(T, 0, undefined, s);
  assert.deepEqual([strokes(load(s), fruit, T), strokes(load(s), both, T), food.load(s).days[T].length], [0, 1, 1]);
});
test('a habit said together with the food is not marked twice', () => {
  const book = emptyBook(), id = addHabit(book, { name: 'Fruit and vegetables', amount: 3, unit: 'serving', slot: 'any' }, T), eat = [{ name: 'Apple', group: 'fruit' }];
  assert.equal(fedBy(book, eat, 'Lunch', T).length, 1); assert.equal(fedBy(book, eat, 'Lunch', T, [id]).length, 0);
  assert.equal(health.load(phone()).report, null);
});
test('two phones: small sets and corrections from both stay, the newest correction wins', () => {
  const base = planned(), a = structuredClone(base), b = structuredClone(base);
  markSmall(a, T, 'squat', 5); a.tips.squat = '2026-12-27 knees'; b.tips.squat = '2026-12-28 chest'; markSmall(b, T, 'push_up', 4); a.tips.plank = '2026-12-28 sag';
  const out = JSON.parse(mergeText('plan', ...[base, a, b].map((x) => JSON.stringify(x))));
  assert.deepEqual(out.small[T], { push_up: 4, squat: 5 }); assert.deepEqual(out.tips, { squat: '2026-12-28 chest', plank: '2026-12-28 sag' });
  const old = structuredClone(base); delete old.small; delete old.tips; // a plan written by the version before
  assert.deepEqual(JSON.parse(mergeText('plan', JSON.stringify(old), JSON.stringify(a), JSON.stringify(old))).small[T], { squat: 5 });
});

test('the coach hears days the way a person says them, short enough for the server to keep whole', () => {
  const said = ['2026-12-29', '2026-12-28', '2026-12-26', '2026-12-20', '2026-12-13', '2026-11-01', '2026-01-01'].map((d) => ago(d, '2026-12-29'));
  assert.deepEqual(said, ['today', 'yesterday', '3 days ago', 'last week', '2 weeks ago', '8 weeks ago', 'long ago']);
  assert.ok(said.every((s) => s.length <= 12));
});
