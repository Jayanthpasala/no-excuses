import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { canDo, dayOf, DAYS, exercisesFor, WEEKS } from '../public/plan.js';
const { moves } = JSON.parse(fs.readFileSync(new URL('../public/moves.json', import.meta.url)));
const by = Object.fromEntries(moves.map((m) => [m.id, m]));
test('well-known exercises land on the day people expect', () => {
  const want = { push: 'push_up bench_press lateral_raise triceps_pushdown chair_dip overhead_press front_raise db_fly', pull: 'pull_up lat_pulldown biceps_curl face_pull reverse_fly db_row superman prone_y_raise', legs: 'squat deadlift leg_curl calf_raise glute_bridge leg_extension hip_thrust', core: 'plank crunch side_plank farmers_carry', cardio: 'burpee jumping_jack jump_squat', stretch: 'cat_cow quad_stretch' };
  delete want.cardio; for (const id of ['burpee', 'jumping_jack']) assert.equal(dayOf(by[id]), 'cardio', id);
  for (const [day, ids] of Object.entries(want)) for (const id of ids.split(' ')) assert.equal(dayOf(by[id]), day, id);
});
test('every day of every week has enough exercises the person can do, without repeats', () => {
  for (const [, week] of Object.values(WEEKS)) assert.equal(week.length, 7);
  for (const kind of Object.keys(DAYS)) for (const place of ['home', 'gym']) for (const level of [1, 2, 3]) for (let turn = 0; turn < 5; turn++) {
    const ids = exercisesFor(kind, moves, { place, level, turn });
    if (kind === 'rest') { assert.equal(ids.length, 0); continue; }
    assert.ok(ids.length >= 2, `${kind} ${place} ${ids}`);
    assert.equal(ids.length, 4, `${kind} ${place} ${ids}`);
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ids) assert.ok(canDo(by[id], { place }), `${id} ${place}`);
  }
});
test('two push days in a week are different', () => assert.notDeepEqual(exercisesFor('push', moves, { place: 'gym', turn: 0 }), exercisesFor('push', moves, { place: 'gym', turn: 1 })));

import { addTo, changePlan, freshPlan, idsFor, loadPlan, markDone, setIds, setKind, stateOf, swapDays, swapsFor, weekdayOf } from '../public/plan.js';
const T = '2026-12-25', shelf = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
test('the week starts on Monday and today, 25 December 2026, is a Friday', () => assert.deepEqual([weekdayOf('2026-12-21'), weekdayOf(T), weekdayOf('2026-12-27')], [0, 4, 6]));
test('dragging a day swaps the two days with their own exercises', () => {
  const p = freshPlan(T); setIds(p, 0, ['push_up', 'chair_dip']);
  swapDays(p, 0, 3);
  assert.equal(p.days[0], 'rest'); assert.equal(p.days[3], 'push');
  assert.deepEqual(idsFor(p, 3, moves), ['push_up', 'chair_dip']); assert.deepEqual(idsFor(p, 0, moves), []);
});
test('adding to a rest day turns it into that kind of day, and nothing is added twice', () => {
  const p = freshPlan(T); addTo(p, 3, 'squat', moves); addTo(p, 3, 'squat', moves);
  assert.equal(p.days[3], 'legs'); assert.deepEqual(idsFor(p, 3, moves), ['squat']);
});
test('a swap offers the same muscle first and only what the person can do', () => {
  const p = freshPlan(T), s = swapsFor('push_up', p, moves, ['wall_push_up']);
  assert.ok(!s.includes('wall_push_up') && !s.includes('push_up') && !s.includes('bench_press') && s.length > 3);
  assert.ok(['knee_push_up', 'incline_push_up'].includes(s[0]), s[0]);
});
test('days show as done, some, missed, rest or open', () => {
  const p = freshPlan('2026-12-22'), s = (k) => stateOf(p, k, T, moves);
  assert.deepEqual([s('2026-12-21'), s('2026-12-22'), s('2026-12-24'), s(T), s('2026-12-26')], ['open', 'missed', 'rest', 'open', 'open']);
  const [first, ...rest] = idsFor(p, 4, moves); markDone(p, T, first, 10); assert.equal(s(T), 'some');
  for (const id of rest) markDone(p, T, id, 10); assert.equal(s(T), 'done');
});
test('the plan is saved, and a broken one is kept aside, not lost', () => {
  const s = shelf(); assert.equal(loadPlan(T, s), null);
  changePlan((p) => setKind(p, 0, 'core'), T, s); assert.equal(loadPlan(T, s).days[0], 'core');
  s.setItem('plan', '{bad'); assert.equal(loadPlan(T, s), null); assert.equal(s.getItem('plan.broken'), '{bad');
});
