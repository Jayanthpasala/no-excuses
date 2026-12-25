// Every exercise in the list must have its drawings, tips, form lines and a body part to sit under.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { partOf, PARTS } from '../public/groups.js';

const at = (p) => new URL(`../public/${p}`, import.meta.url);
const { moves, gear } = JSON.parse(fs.readFileSync(at('moves.json')));

test('every exercise has four drawings and a form file', () => {
  const missing = moves.flatMap((m) => [`form/${m.id}.json`, ...['man', 'woman'].flatMap((w) => ['a', 'b'].map((v) => `moves/${w}_${m.id}_${v}.mv`))]).filter((p) => !fs.existsSync(at(p)));
  assert.deepEqual(missing, []);
});

test('every exercise has three tips, a place, known equipment and working links', () => {
  const ids = new Set(moves.map((m) => m.id));
  assert.equal(ids.size, moves.length);
  for (const m of moves) {
    assert.equal(m.tips.length, 3, m.id);
    assert.ok(m.places.length, m.id);
    for (const g of [...m.gear, ...m.anyGear]) assert.ok(gear[g], `${m.id} ${g}`);
    for (const k of ['easier', 'harder']) if (m[k]) assert.ok(ids.has(m[k]), `${m.id} ${k}`);
  }
});

test('every exercise sits under a body part', () => {
  const names = PARTS.map((p) => p.name ?? p[0] ?? p);
  for (const m of moves) assert.ok(names.includes(partOf(m)), `${m.id} ${partOf(m)}`);
});
