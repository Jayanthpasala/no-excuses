import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import LINES from '../api/_lines.js';
import { AREAS, OFFERS, agreed, answerTask, answering, areasOf, excuseOf, jobs, offersFor, readAbout, tidy, tidyFood, wrote } from '../api/_agent.js';
import { LANGUAGES } from '../api/_sarvam.js';

const about = (more) => readAbout(JSON.stringify({ habits: [{ id: 'h1', name: 'Walk', unit: 'minute', amount: 30, time: '18:30', part: 'evening', days: [0, 1, 2, 3, 4, 5, 6] }, { id: 'h2', name: 'Drink water', unit: 'glass', amount: 8, part: 'any', days: [0, 1, 2, 3, 4, 5, 6] }], week: [{ day: 0, kind: 'push', time: '18:30' }, { day: 2, kind: 'legs', time: '18:30' }, { day: 5, kind: 'whole', time: '08:00' }], weekday: 6, ...more }));
const sure = (...on) => Object.fromEntries([...Object.keys(AREAS), 'past', 'agree', 'plan'].map((k) => [k, { noul: on.includes(k) ? 0.95 : 0.03 }]));

test('the emergency line exists in every language and always has 112', () => { for (const code of Object.keys(LANGUAGES)) assert.match(LINES.danger[code], /112/, code); });
test('every exercise the coach can offer is in the library', () => { const ids = JSON.parse(fs.readFileSync('public/moves.json')).moves.map((m) => m.id); for (const id of Object.keys(OFFERS)) assert.ok(ids.includes(id), id); });
test('odd input from the page is cut to size, never trusted', () => {
  for (const odd of ['{oops', 'null', '[]', '{"habits":5,"turns":"x","round":"many"}']) { const a = readAbout(odd); assert.deepEqual([a.habits, a.turns, a.offered, a.round, a.now], [[], [], [], 0, '']); }
  const a = readAbout(JSON.stringify({ habits: Array(99).fill({ id: 'h1', name: 'x'.repeat(500), amount: 'NaN' }), turns: [null, { who: 'system', said: 'hi' }], offered: ['__proto__', 'squat', {}], now: 'y'.repeat(9999), week: [{ day: 99, kind: 'x' }] }));
  assert.deepEqual([a.habits.length, a.habits[0].name.length, a.habits[0].amount, a.turns[1].who, a.offered, a.now.length, a.week.length], [40, 40, 0, 'person', ['squat'], 1100, 0]);
  assert.equal(readAbout(JSON.stringify({ habits: [{ id: 'h1"; drop', name: 'x' }] })).habits.length, 0);
});
test('danger and pain come before everything; nobody in pain is pushed to move', () => {
  assert.deepEqual(areasOf(sure('danger', 'food', 'excuse')), ['danger']);
  assert.deepEqual(areasOf(sure('unwell', 'excuse', 'food', 'open')), ['food', 'unwell']);
});
test('"no exercise today" never changes the week and never undoes a note; naming a day is a plan, not an excuse', () => {
  assert.deepEqual(areasOf(sure('excuse', 'week', 'undo'), { last: 'x' }), ['excuse']);
  assert.deepEqual(areasOf(sure('excuse', 'week', 'plan'), { last: 'x' }), ['week']);
  assert.deepEqual(areasOf({ ...sure('excuse', 'undo'), excuse: { noul: 0.6 } }, { last: 'x' }), ['undo']);
});
test('in a push-back, yes starts the exercise and anything unclear is one more excuse', () => {
  assert.deepEqual(areasOf(sure('agree'), { round: 2 }), ['agree']);
  assert.deepEqual(areasOf(sure(), { round: 1 }), ['excuse']);
  assert.deepEqual(areasOf(sure(), { round: 0 }), []);
  assert.deepEqual(agreed(about({ offered: ['squat', 'march'], count: 4 }), 4).href, '/live.html#march:4');
});
test('the coach never offers the same exercise twice before all were used', () => {
  for (let go = 0; go < 60; go++) {
    const offered = [];
    for (let round = 0; round < Object.keys(OFFERS).length; round++) { const list = offersFor({ offered, round: round > 4 ? 0 : round }); assert.ok(list.length && list.every((m) => !offered.slice(-3).includes(m)), `${offered}`); if (round < 5) assert.ok(list.every((m) => !offered.includes(m))); offered.push(list[0]); }
  }
});
test('moving, choosing and changing exercise days', () => {
  const week = (w) => tidy({ week: { from: 'none', to: 'none', days: '', training: 'as it is', time: '', ...w } }, about()).week;
  const moved = [{ day: 2, kind: 'rest', time: '' }, { day: 4, kind: 'legs', time: '18:30' }], sort = (l) => l.sort((a, b) => a.day - b.day);
  assert.deepEqual(sort(week({ do: 'move a day', from: 'Wednesday', to: 'Friday' })), moved);
  assert.deepEqual(sort(week({ do: 'move a day', to: 'Friday', training: 'legs' })), moved);
  assert.deepEqual(sort(week({ do: 'change some days', days: 'Friday', training: 'legs' })), moved);
  assert.deepEqual(sort(week({ do: 'choose the whole week', days: 'Monday, Thursday', time: '6:00' })), [{ day: 0, kind: 'push', time: '06:00' }, { day: 2, kind: 'rest', time: '' }, { day: 3, kind: '', time: '06:00' }, { day: 5, kind: 'rest', time: '' }]);
  assert.deepEqual(week({ do: 'change some days', days: 'Saturday', training: 'rest' }), [{ day: 5, kind: 'rest', time: '' }]);
  assert.deepEqual(sort(week({ do: 'change some days', from: 'Wednesday', to: 'Friday', days: 'Wednesday, Friday', training: 'legs' })), moved);
  assert.equal(week({ do: 'move a day', from: 'Tuesday', to: 'Friday' }), undefined);
});
test('a habit change keeps what was not said, and a change to nothing is none', () => {
  const habit = (h) => tidy({ habits: [{ do: 'change', id: 'h1', name: '', amount: 0, unit: 'time', time: '', part: '', days: '', ...h }] }, about());
  assert.deepEqual(habit({ amount: 45, unit: 'minute' }).habits, [{ do: 'change', id: 'h1', name: 'Walk', amount: 45, unit: 'minute', time: '18:30', slot: 'evening', days: [0, 1, 2, 3, 4, 5, 6] }]);
  assert.deepEqual(habit({ days: 'weekends' }).habits[0].days, [0, 6]);
  assert.deepEqual([habit({}).habits, habit({}).same], [undefined, 'the habit "Walk"']);
  assert.equal(habit({ do: 'add', id: 'new', name: 'walk', amount: 20, unit: 'minute' }).habits[0].do, 'change');
  assert.equal(habit({ id: 'h77', do: 'stop' }).habits, undefined);
});
test('impossible things from the model are corrected or dropped', () => {
  const did = (...d) => tidy({ did: d }, about()).did;
  assert.deepEqual(did({ id: 'h1', amount: 0.5, unit: 'hour' }), [{ id: 'h1', name: 'Walk', amount: 30, unit: 'minute' }]);
  assert.equal(did({ id: 'h2', amount: 1, unit: 'hour' }), undefined); // an hour of water
  assert.equal(did({ id: 'h1', amount: -3, unit: 'minute' }), undefined);
  assert.equal(did({ id: 'none', name: 'No exercise', amount: 1, unit: 'time' }), undefined);
  assert.deepEqual(tidy({ sleep_hours: 0, weight_kg: 68.04, steps: 0, pressure_upper: 118, pressure_lower: 76, fasting_sugar: 0 }, about()).numbers, [{ key: 'weight', value: '68' }, { key: 'pressure', value: '118/76' }]);
  assert.deepEqual(tidy({ moves: [{ move: 'squat', count: 20, unit: 'sets' }, { move: 'not in the list', count: 5, unit: 'times' }] }, about()).moves, [{ id: 'squat', count: 20, unit: 'times' }]);
  assert.equal(tidy({ day: 'yesterday', food: [{ name: 'Idli', count: 1, unit: 'piece', grams: 50 }] }, about(), false).yesterday, undefined);
  const [f] = tidyFood([{ name: 'Mystery', count: 0, unit: 'piece', grams: 100, protein_g: 900, kcal: -5, group: 'grain' }]);
  assert.deepEqual([f.protein, f.kcal, f.count], [40, 0, 1]);
  assert.equal(excuseOf({ move: '__proto__' }, 5), undefined);
});
test('common foods use typical numbers, not the guess', () => {
  const eat = (name, count, unit, grams) => { const [f] = tidyFood([{ name, count, unit, grams, protein_g: 99, kcal: 99, group: 'other' }]); return [f.grams, f.protein, f.kcal]; };
  assert.deepEqual(eat('Idli', 2, 'piece', 60), [90, 4, 122]); assert.deepEqual(eat('idlis', 2, 'pieces', 900), [90, 4, 122]); assert.deepEqual(eat('boiled eggs', 2, 'piece', 100), [100, 13, 150]);
  assert.deepEqual(eat('Curd rice', 1, 'bowl', 250), [250, 8, 275]); assert.deepEqual(eat('chicken', 200, 'grams', 200), [200, 54, 380]); assert.equal(eat('steak pie', 1, 'piece', 100)[1], 40);
});
test('the coach is told only what was really written down', () => {
  const a = about(), found = tidy({ did: [{ id: 'h2', amount: 4, unit: 'glass' }], sleep_hours: 7.5 }, a);
  assert.equal(wrote(found, a), '4 glasses for the habit "Drink water"; they slept 7.5 hours');
  assert.match(answerTask(['did'], 'Telugu', a, found).system, /exactly this: 4 glasses/);
  assert.match(answerTask(['did'], 'Telugu', a, {}).system, /could not work out/);
});
test('every part has a small question of its own, and every answer is in the chosen language', () => {
  const a = about(), all = Object.keys(AREAS);
  assert.deepEqual(jobs(all, a).length, 8);
  for (const k of [...all, 'agree']) { const t = answerTask([k], 'Telugu', a, {}); assert.ok(t.system.includes('Telugu') && t.schema.required.includes('say') && t.schema.required.includes('say_english'), k); }
});
test('an answer that was never closed is closed, and one with a part missing is refused', async () => {
  const { closed, many, number, shape, text } = await import('../api/_sarvam.js');
  const wanted = shape({ say: text, days: many(text), items: many(shape({ name: text, count: number })) }), whole = { say: 'Hi', days: ['Monday'], items: [{ name: 'idli', count: 2 }] }, said = JSON.stringify(whole);
  for (const cut of [0, 1, 2, 3]) assert.deepEqual(closed(`${said.slice(0, said.length - cut)}\n  \n  `, wanted), whole);
  assert.throws(() => closed('{"say":"Hi","days":["Monday"]', wanted), SyntaxError); assert.throws(() => closed('{"say":"Hi', wanted), SyntaxError);
});

test('"yes, add it" adds the habit and writes nothing else', () => {
  const asked = 'Nice. Do you want cleaning as a daily habit?';
  assert.deepEqual(answering(['did', 'habits'], 'Yes, add it', asked), ['habits']);
  assert.deepEqual(answering(['did', 'habits'], 'I walked for an hour, add that as a habit', asked), ['did', 'habits']);
  assert.deepEqual(answering(['did'], 'Yes, I walked', asked), ['did']);
  assert.deepEqual(answering(['did', 'habits'], 'Yes, add it', undefined), ['did', 'habits']);
});

test('a sentence keeps its other parts when one is cut off, and the lists have an end', () => {
  const work = jobs(['numbers', 'moves', 'food'], about());
  assert.ok(!('numbers' in work[0].schema.properties) && work[0].schema.properties.sleep_hours);
  for (const w of work.slice(1)) assert.ok(w.schema.properties[w.area].maxItems > 0);
  assert.match(answerTask(['did', 'numbers'], 'English', about(), { did: [{ id: 'h1', name: 'Walk', amount: 30, unit: 'minute' }], lost: ['numbers'] }).system, /did not catch the sleep or health number/);
});
test('food goes to the meal they named, and noted food can be moved', () => {
  const idli = { name: 'Idli', count: 2, unit: 'piece', grams: 90, group: 'grain' }, noted = { meals: [{ meal: 'Lunch', time: '13:20', foods: ['Idli', 'Rice'] }] };
  assert.deepEqual(tidy({ food: [{ ...idli, meal: 'Breakfast', time: '9:30' }] }, about()).food.map((f) => [f.meal, f.time]), [['Breakfast', '09:30']]);
  assert.ok(!('meal' in tidy({ food: [{ ...idli, meal: 'not said', time: 'morning' }] }, about()).food[0]));
  const move = (x, more = noted) => tidy({ meal: { from: 'Lunch', to: 'Breakfast', food: '', time: '', ...x } }, about(more));
  assert.deepEqual(move({}).meal, { from: 'Lunch', to: 'Breakfast', food: '', time: '' });
  assert.equal(move({ food: 'idli' }).meal.food, 'idli'); assert.equal(move({ food: 'pizza' }).meal.food, '');
  assert.deepEqual(move({ from: 'Lunch', to: 'as it is', time: '9:30' }).meal, { from: 'Lunch', to: '', food: '', time: '09:30' });
  assert.deepEqual([move({ from: 'Dinner' }).meal, move({ from: 'Dinner' }).gone], [undefined, 'dinner is empty today']);
  assert.equal(move({}, {}).meal, undefined);
  assert.deepEqual(areasOf({ ...sure('meal', 'undo', 'week'), food: { noul: 0.6 } }, { last: 'x' }), ['meal']);
});
