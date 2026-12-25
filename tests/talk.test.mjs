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
  assert.deepEqual(readAbout('{oops'), { habits: [], excuses: [], turns: [] });
  assert.deepEqual(readAbout('null'), { habits: [], excuses: [], turns: [] });
  const a = readAbout(JSON.stringify({ habits: Array(99).fill({ id: 'h1', name: 'x'.repeat(500), goal: 'NaN' }), turns: [null, { who: 'system', said: 'hi' }] }));
  assert.equal(a.habits.length, 40);
  assert.equal(a.habits[0].name.length, 40);
  assert.equal(a.habits[0].goal, 0);
  assert.equal(a.turns[1].who, 'person');
});
test('impossible numbers from the model are corrected', () => {
  const about = readAbout(JSON.stringify({ habits: [{ id: 'h1', name: 'Walk', unit: 'minute', goal: 30 }] }));
  assert.deepEqual(tidy('did', { done: [{ id: 'h1', amount: 20 }, { id: 'h1', amount: 5 }, { id: 'h9', amount: 5 }, { id: 'h1', amount: -3 }] }, about).done, [{ id: 'h1', amount: 20 }]);
  const [f] = tidy('food', { items: [{ name: 'Idli', count: 0, unit: 'piece', grams: 100, protein_g: 900, kcal: -5, group: 'grain' }] }, about).items;
  assert.deepEqual([f.protein, f.kcal, f.count], [40, 0, 1]);
  assert.equal(tidy('excuse', { reason: 'tired', move: 'squat', count: 500 }, about).count, 10);
  assert.deepEqual(tidy('new', { name: 'Read', amount: 0, unit: 'page', slot: 'night', days: ['6', '0', '0'] }, about).habit.days, [0, 6]);
});
test('every kind of sentence has a question for the model', () => {
  for (const kind of ['did', 'food', 'new', 'excuse', 'unwell', 'other']) { const [ask, schema] = task(kind, 'Telugu', readAbout('{}')); assert.ok(ask.includes('Telugu') && schema.properties.say, kind); }
});
