import test from 'node:test';
import assert from 'node:assert/strict';
import LINES from '../api/_lines.js';
import { LANGUAGES, MOVES, readAbout, task, tidy } from '../api/talk.js';
import fs from 'node:fs';

test('the emergency line exists in every language and always has 112', () => {
  for (const code of Object.keys(LANGUAGES)) assert.match(LINES.danger[code], /112/, code);
});
test('every exercise the coach can offer is in the library', () => {
  const ids = JSON.parse(fs.readFileSync(new URL('../public/moves.json', import.meta.url))).moves.map((m) => m.id);
  for (const id of Object.keys(MOVES)) assert.ok(ids.includes(id), id);
});
test('odd input from the page is cut to size, never trusted', () => {
  assert.deepEqual(readAbout('{oops'), { habits: [], excuses: [], now: '', turns: [] });
  assert.deepEqual(readAbout('null'), { habits: [], excuses: [], now: '', turns: [] });
  const a = readAbout(JSON.stringify({ habits: Array(99).fill({ id: 'h1', name: 'x'.repeat(500), goal: 'NaN' }), turns: [null, { who: 'system', said: 'hi' }] }));
  assert.equal(a.habits.length, 40);
  assert.equal(a.habits[0].name.length, 40);
  assert.equal(a.habits[0].goal, 0);
  assert.equal(a.turns[1].who, 'person');
});
test('impossible numbers from the model are corrected', () => {
  const about = readAbout(JSON.stringify({ habits: [{ id: 'h1', name: 'Walk', unit: 'minute', goal: 30 }] }));
  assert.deepEqual(tidy('did', { done: [{ id: 'h1', amount: 20 }, { id: 'h1', amount: 5 }, { id: 'h9', amount: 5 }, { id: 'h1', amount: -3 }] }, about).done, [{ id: 'h1', amount: 20 }]);
  const [f] = tidy('food', { items: [{ name: 'Mystery', count: 0, unit: 'piece', grams: 100, protein_g: 900, kcal: -5, group: 'grain' }] }, about).items;
  assert.deepEqual([f.protein, f.kcal, f.count], [40, 0, 1]);
  assert.equal(tidy('excuse', { reason: 'tired', move: 'squat', count: 500 }, about).count, 10);
  assert.deepEqual(tidy('new', { name: 'Read', amount: 0, unit: 'page', slot: 'night', days: ['Saturday', 'Sunday', 'Sunday', 'Someday'] }, about).habit.days, [0, 6]);
});
test('common foods use typical numbers, not the guess', () => {
  const food = (name, count, unit, grams) => { const [f] = tidy('food', { items: [{ name, count, unit, grams, protein_g: 99, kcal: 99, group: 'other' }] }, {}).items; return [f.grams, f.protein, f.kcal]; };
  assert.deepEqual(food('Idli', 2, 'piece', 60), [90, 4, 122]);
  assert.deepEqual(food('idlis', 2, 'pieces', 900), [90, 4, 122]);
  assert.deepEqual(food('boiled eggs', 2, 'piece', 100), [100, 13, 150]);
  assert.deepEqual(food('Curd rice', 1, 'bowl', 250), [250, 8, 275]);
  assert.deepEqual(food('chicken', 200, 'grams', 200), [200, 54, 380]);
  assert.equal(food('steak pie', 1, 'piece', 100)[1], 40);
});
test('every kind of sentence has a question for the model', () => {
  for (const kind of ['did', 'food', 'new', 'excuse', 'unwell', 'other']) { const [ask, schema] = task(kind, 'Telugu', readAbout('{}')); assert.ok(ask.includes('Telugu') && schema.properties.say, kind); }
});

test('an answer that was never closed is closed, and one with a part missing is refused', async () => {
  const { closed, many, number, shape, text } = await import('../api/_sarvam.js');
  const wanted = shape({ say: text, days: many(text), items: many(shape({ name: text, count: number })) });
  const whole = { say: 'Hi', days: ['Monday'], items: [{ name: 'idli', count: 2 }] }, said = JSON.stringify(whole);
  for (const cut of [0, 1, 2, 3]) assert.deepEqual(closed(`${said.slice(0, said.length - cut)}\n  \n  `, wanted), whole);
  assert.throws(() => closed('{"say":"Hi","days":["Monday"]', wanted), SyntaxError);
  assert.throws(() => closed('{"say":"Hi', wanted), SyntaxError);
});
