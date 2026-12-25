import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { bestSide, bodySvg, MUSCLES, WORKS } from '../public/muscles.js';
const { moves } = JSON.parse(fs.readFileSync(new URL('../public/moves.json', import.meta.url)));
const AREA = { Quadriceps: ['quads'], Glutes: ['glutes'], Calves: ['calves'], Hips: ['hipflex', 'inner', 'glutes'], Core: ['abs', 'sides'], Hamstrings: ['hams'], Back: ['upperback', 'lowback', 'traps', 'lats'], Chest: ['chest'], Triceps: ['triceps'], Shoulders: ['shoulders', 'rear'], Lats: ['lats'], Biceps: ['biceps'], 'Full body': Object.keys(MUSCLES) };

test('every exercise says which muscles it works, and each one is drawn', () => {
  assert.deepEqual(Object.keys(WORKS).sort(), moves.map((m) => m.id).sort());
  for (const [id, w] of Object.entries(WORKS)) {
    assert.ok(w.main.length, id);
    const all = [...w.main, ...w.help];
    assert.equal(new Set(all).size, all.length, `${id} names a muscle twice`);
    for (const m of all) assert.ok(MUSCLES[m] && bodySvg({ main: [m] }).includes('class="m main"'), `${id} ${m}`);
    assert.ok(bodySvg({ main: [w.main[0]] }, bestSide(w)).includes('m main'), `${id}: main muscle not visible on the small picture`);
  }
});
test('the muscles agree with the areas that came with the library', () => {
  for (const m of moves) { const w = WORKS[m.id];
    assert.ok(AREA[m.areas[0]].some((x) => w.main.includes(x)), `${m.id} main ${m.areas[0]}`);
    for (const a of m.areas) assert.ok(AREA[a].some((x) => [...w.main, ...w.help].includes(x)), `${m.id} ${a}`); }
});
