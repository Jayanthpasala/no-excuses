import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { act, dayLines, keepRows, takeOffer, todays, undo, weekText } from '../public/agent.js';
import { addHabit, change, load, stroke, strokes } from '../public/habits.js';
import { excuses, food, health, mealOf, moveBack, onDay } from '../public/keep.js';
import { changePlan, freshPlan, loadPlan, startWeek } from '../public/plan.js';
const { moves } = JSON.parse(fs.readFileSync('public/moves.json')), today = '2026-12-26', yesterday = '2026-12-25';
const phone = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), all: () => Object.fromEntries([...m].filter(([k]) => k !== 'coach').map(([k, v]) => [k, JSON.parse(v)])) }; };
function person() {
  const s = phone();
  change((b) => { addHabit(b, { name: 'Drink water', amount: 8, unit: 'glass', slot: 'any' }, '2026-12-01'); addHabit(b, { name: 'Walk', amount: 30, unit: 'minute', slot: 'evening', time: '18:30' }, '2026-12-01'); addHabit(b, { name: 'Exercise', amount: 3, unit: 'set', slot: 'any', kind: 'exercise' }, '2026-12-01'); stroke(b, 'h1', today, 1); }, s);
  changePlan((p) => startWeek(p, [{ kind: 'push', time: '18:30' }, null, { kind: 'legs', time: '18:30' }, null, null, { kind: 'whole', time: '08:00' }, null], { place: 'home', level: 1 }, '2026-12-01'), '2026-12-01', s);
  food.change(() => 0, s); health.change((b) => { b.numbers.sleep = [{ day: today, value: 6 }]; }, s); excuses.change(() => 0, s);
  return s;
}
const say = (s, found) => { const out = act(found, { today, hour: 9, moves, heard: 'x' }, s); keepRows(out.rows, { today, at: '09:00', heard: 'x' }, s); return out; };
const meal = [{ name: 'Idli', count: 2, unit: 'piece', grams: 90, protein: 4, kcal: 122, group: 'grain' }];
const can = {
  'marks a habit': [{ did: [{ id: 'h1', amount: 4 }] }, (s) => assert.equal(strokes(load(s), load(s).habits[0], today), 5)],
  'marks it for yesterday': [{ did: [{ id: 'h2', amount: 30 }], yesterday: true }, (s) => assert.equal(strokes(load(s), load(s).habits[1], yesterday), 6)],
  'writes a meal': [{ food: meal }, (s) => assert.equal(food.load(s).days[today].length, 1)],
  'writes a number over an older one': [{ numbers: [{ key: 'sleep', value: '7.5' }] }, (s) => assert.equal(onDay(health.load(s), 'sleep', today), 7.5)],
  'writes a first number': [{ numbers: [{ key: 'pressure', value: '118/76' }] }, (s) => assert.equal(onDay(health.load(s), 'pressure', today), '118/76')],
  'marks an exercise, and a set of the exercise habit': [{ moves: [{ id: 'squat', count: 20, unit: 'times' }] }, (s) => { assert.equal(loadPlan(today, s).done[today].squat, 20); assert.equal(strokes(load(s), load(s).habits[2], today), 1); }],
  'adds a habit with a time': [{ habits: [{ do: 'add', name: 'Meditation', amount: 10, unit: 'minute', time: '21:30', slot: 'any', days: [1, 4] }] }, (s) => { const h = load(s).habits[3]; assert.deepEqual([h.name, h.time, h.slot], ['Meditation', '21:30', 'night']); }],
  'changes a habit': [{ habits: [{ do: 'change', id: 'h2', name: 'Walk', amount: 45, unit: 'minute', time: '18:30', slot: 'evening', days: [0, 1, 2, 3, 4, 5, 6] }] }, (s) => assert.equal(load(s).habits[1].amount, 45)],
  'stops a habit': [{ habits: [{ do: 'stop', id: 'h2' }] }, (s) => assert.equal(load(s).habits[1].until, today)],
  'moves an exercise day': [{ week: [{ day: 2, kind: 'rest', time: '' }, { day: 4, kind: 'legs', time: '19:00' }] }, (s) => { const p = loadPlan(today, s); assert.deepEqual([p.days[2], p.days[4], p.times[4], p.days[0]], ['rest', 'legs', '19:00', 'push']); }],
  'notes an excuse': [{ excuse: { reason: 'tired', move: 'squat', count: 5 } }, (s) => assert.equal(excuses.load(s).list.length, 1)],
};
for (const [name, [found, check]] of Object.entries(can)) test(`the coach ${name}, and undo puts everything back`, () => {
  const s = person(), before = s.all();
  const { rows, failed } = say(s, found);
  assert.deepEqual([rows.length, failed], [1, []]);
  check(s);
  assert.deepEqual(undo(today, 0, 0, s), []);
  const now = s.all();
  for (const h of now.habits.habits) h.plan = h.plan.slice(-1);
  assert.deepEqual(now, before);
  assert.equal(todays(today, s)[0].rows[0].gone, true);
});
test('several things at once, each with its own undo; "undo" alone takes back the last time', () => {
  const s = person();
  say(s, { food: meal });
  assert.equal(say(s, { did: [{ id: 'h1', amount: 2 }], numbers: [{ key: 'weight', value: '68' }] }).rows.length, 2);
  undo(today, undefined, undefined, s);
  assert.equal(strokes(load(s), load(s).habits[0], today), 1); assert.equal(onDay(health.load(s), 'weight', today), undefined); assert.equal(food.load(s).days[today].length, 1);
  undo(today, undefined, undefined, s);
  assert.equal(food.load(s).days[today], undefined);
  assert.match(undo(today, undefined, undefined, s)[0], /nothing/);
});
test('it says so when something could not be written, and never undoes a later change by the person', () => {
  const s = person();
  const { rows, failed } = say(s, { numbers: [{ key: 'weight', value: '900' }] });
  assert.deepEqual([rows.length, failed.length], [0, 1]);
  say(s, { numbers: [{ key: 'sleep', value: '8' }] });
  health.change((b) => { b.numbers.sleep[0].value = 5; }, s);
  assert.match(undo(today, 0, 0, s)[0], /changed this again/);
  assert.equal(onDay(health.load(s), 'sleep', today), 5);
});
test('something that is not a habit yet is only offered, and added with one tap', () => {
  const s = person(), n = load(s).habits.length;
  say(s, { did: [{ id: null, name: 'Clean house', amount: 60, unit: 'minute' }] });
  assert.equal(load(s).habits.length, n);
  takeOffer(today, 0, 0, s);
  assert.equal(load(s).habits.at(-1).name, 'Clean house');
  undo(today, 0, 0, s);
});
test('the list starts new each day, and the day lines work for a new person too', () => {
  const s = person();
  say(s, { food: meal });
  assert.equal(todays('2026-12-27', s).length, 0);
  const lines = dayLines({ today, hour: 9, book: load(phone()), plan: freshPlan(today), moves, food: food.load(phone()), health: health.load(phone()), need: 60 });
  assert.ok(lines.length >= 4 && lines.every((l) => l.say && !l.done));
});
test('a late breakfast: the named meal, the real time, moving it, and undo', () => {
  const s = person(), rice = { ...meal[0], name: 'Rice' }, day = () => food.load(s).days[today].map((m) => [m.items.map((f) => f.name).join(), m.meal, m.time]);
  const tell = (found) => { const out = act(found, { today, hour: 13, time: '13:20', moves, heard: 'x' }, s); keepRows(out.rows, { today, at: '13:20', heard: 'x' }, s); return out; };
  const { rows } = tell({ food: [{ ...meal[0], meal: 'Breakfast' }, rice] });
  assert.deepEqual(rows.map((r) => r.note), ['Breakfast at 1:20 PM, 4 g protein', 'Lunch at 1:20 PM, 4 g protein']);
  assert.deepEqual(day(), [['Idli', 'Breakfast', '13:20'], ['Rice', undefined, '13:20']]);
  const before = food.load(s);
  tell({ meal: { from: 'Breakfast', to: '', food: '', time: '09:30' } });
  tell({ meal: { from: 'Lunch', to: 'Snack', food: '', time: '' } });
  assert.deepEqual(day(), [['Idli', 'Breakfast', '09:30'], ['Rice', 'Snack', '13:20']]);
  assert.deepEqual([undo(today, undefined, undefined, s), undo(today, undefined, undefined, s)], [[], []]);
  assert.deepEqual(food.load(s), before);
  assert.equal(tell({ meal: { from: 'Dinner', to: 'Lunch', food: '', time: '' } }).failed.length, 1);
});
test('only one food of a meal can be moved, and an older note without minutes still works', () => {
  const s = person();
  food.change((b) => { b.days[today] = [{ id: 'm1', at: 13, items: [meal[0], { ...meal[0], name: 'Rice' }] }]; }, s);
  const before = food.load(s);
  act({ meal: { from: 'Lunch', to: 'Breakfast', food: 'idli', time: '' } }, { today, hour: 14, time: '14:00', moves }, s);
  assert.deepEqual(food.load(s).days[today].map((m) => [m.items.map((f) => f.name).join(), mealOf(m)]), [['Rice', 'Lunch'], ['Idli', 'Breakfast']]);
  const b = food.load(s), split = b.days[today];
  moveBack(b, { day: today, before: before.days[today][0], made: split[1].id });
  assert.deepEqual(b, before);
});

test('days with the same plan share one line, and a long message is cut between words', () => {
  assert.equal(weekText([[0, 'whole body at 7:00 AM'], [2, 'whole body at 7:00 AM'], [4, 'rest']]), 'Monday, Wednesday: whole body at 7:00 AM. Friday: rest');
  const s = phone(); keepRows([{ area: 'food', what: 'x', more: '' }], { today, at: 600, heard: 'three idlis '.repeat(30) }, s);
  const { heard } = todays(today, s)[0]; assert.ok(heard.length <= 160 && /(three|idlis)…$/.test(heard), heard);
});
