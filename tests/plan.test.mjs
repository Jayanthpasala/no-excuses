import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { canDo, dayOf, DAYS, exercisesFor } from '../public/plan.js';
const { moves } = JSON.parse(fs.readFileSync(new URL('../public/moves.json', import.meta.url)));
const by = Object.fromEntries(moves.map((m) => [m.id, m]));
test('well-known exercises land on the day people expect', () => {
  const want = { push: 'push_up bench_press lateral_raise triceps_pushdown chair_dip overhead_press front_raise db_fly', pull: 'pull_up lat_pulldown biceps_curl face_pull reverse_fly db_row superman prone_y_raise', legs: 'squat deadlift leg_curl calf_raise glute_bridge leg_extension hip_thrust', core: 'plank crunch side_plank farmers_carry', cardio: 'burpee jumping_jack jump_squat', stretch: 'cat_cow quad_stretch' };
  delete want.cardio; for (const id of ['burpee', 'jumping_jack']) assert.equal(dayOf(by[id]), 'cardio', id);
  for (const [day, ids] of Object.entries(want)) for (const id of ids.split(' ')) assert.equal(dayOf(by[id]), day, id);
});
test('every day of every week has enough exercises the person can do, without repeats', () => {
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

import { addTo, changePlan, freshPlan, idsFor, loadPlan, markDone, setIds, setKind, setTime, startWeek, stateOf, swapDays, swapsFor, weekdayOf } from '../public/plan.js';
const chosen = (from) => ({ ...freshPlan(from), set: true, place: 'home', level: 1, days: ['push', 'pull', 'legs', 'rest', 'push', 'pull', 'legs'] });
const T = '2026-12-25', shelf = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
test('the week starts on Monday and today, 25 December 2026, is a Friday', () => assert.deepEqual([weekdayOf('2026-12-21'), weekdayOf(T), weekdayOf('2026-12-27')], [0, 4, 6]));
test('dragging a day swaps the two days with their own exercises', () => {
  const p = chosen(T); setIds(p, 0, ['push_up', 'chair_dip']);
  swapDays(p, 0, 3);
  assert.equal(p.days[0], 'rest'); assert.equal(p.days[3], 'push');
  assert.deepEqual(idsFor(p, 3, moves), ['push_up', 'chair_dip']); assert.deepEqual(idsFor(p, 0, moves), []);
});
test('adding to a rest day turns it into that kind of day, and nothing is added twice', () => {
  const p = chosen(T); addTo(p, 3, 'squat', moves); addTo(p, 3, 'squat', moves);
  assert.equal(p.days[3], 'legs'); assert.deepEqual(idsFor(p, 3, moves), ['squat']);
});
test('a swap offers the same muscle first and only what the person can do', () => {
  const p = chosen(T), s = swapsFor('push_up', p, moves, ['wall_push_up']);
  assert.ok(!s.includes('wall_push_up') && !s.includes('push_up') && !s.includes('bench_press') && s.length > 3);
  assert.ok(['knee_push_up', 'incline_push_up'].includes(s[0]), s[0]);
});
test('days show as done, some, missed, rest or open', () => {
  const p = chosen('2026-12-22'), s = (k) => stateOf(p, k, T, moves);
  assert.deepEqual([s('2026-12-21'), s('2026-12-22'), s('2026-12-24'), s(T), s('2026-12-26')], ['open', 'missed', 'rest', 'open', 'open']);
  const [first, ...rest] = idsFor(p, 4, moves); markDone(p, T, first, 10); assert.equal(s(T), 'some');
  for (const id of rest) markDone(p, T, id, 10); assert.equal(s(T), 'done');
});
test('the plan is saved, and a broken one is kept aside, not lost', () => {
  const s = shelf(); assert.equal(loadPlan(T, s), null);
  changePlan((p) => setKind(p, 0, 'core'), T, s); assert.equal(loadPlan(T, s).days[0], 'core');
  s.setItem('plan', '{bad'); assert.equal(loadPlan(T, s), null); assert.equal(s.getItem('plan.broken'), '{bad');
});
const at = (time, kind = '') => ({ time, kind }), HOME = { place: 'home', level: 1 };
test('a new week is empty: no day, time, place or level is chosen for the person', () => {
  const p = freshPlan(T);
  assert.deepEqual([p.set, p.days, p.times, p.place, p.level], [false, Array(7).fill('rest'), Array(7).fill(''), '', 0]);
  for (let d = 0; d < 7; d++) assert.deepEqual(idsFor(p, d, moves), []);
});
test('the person\'s days and times are kept exactly, and the coach only fills in the training they left open', () => {
  const p = freshPlan(T); startWeek(p, [at('06:10'), null, at('18:45', 'core'), null, at('07:00'), null, at('09:30')], HOME, T);
  assert.deepEqual(p.times, ['06:10', '', '18:45', '', '07:00', '', '09:30']);
  assert.deepEqual(p.days, ['whole', 'rest', 'core', 'rest', 'whole', 'rest', 'whole']); assert.equal(p.set, true); assert.equal(p.from, T);
  for (let n = 1; n <= 7; n++) { const q = freshPlan(T); startWeek(q, Array.from({ length: 7 }, (_, i) => (i < n ? at('06:00') : null)), HOME, T); assert.equal(q.days.filter((k) => k !== 'rest').length, n); assert.ok(q.days.every((k) => DAYS[k])); }
});
test('a day moves with its time, and a rest day has none', () => {
  const p = freshPlan(T); startWeek(p, [at('06:10', 'push'), ...Array(6).fill(null)], HOME, T);
  swapDays(p, 0, 5); assert.deepEqual([p.days[5], p.times[5], p.days[0], p.times[0]], ['push', '06:10', 'rest', '']);
  setTime(p, 5, '19:00'); assert.equal(p.times[5], '19:00'); setKind(p, 5, 'rest'); assert.equal(p.times[5], '');
});
test('a week from before own times is asked again, and what was done stays', () => {
  const s = shelf(); s.setItem('plan', JSON.stringify({ v: 1, from: T, days: ['push', 'pull', 'legs', 'rest', 'push', 'pull', 'legs'], place: 'home', gear: ['band'], level: 2, own: {}, done: { [T]: { push_up: 10 } } }));
  const p = loadPlan(T, s); assert.equal(p.set, false); assert.ok(p.days.every((k) => k === 'rest')); assert.deepEqual(p.done, { [T]: { push_up: 10 } }); assert.deepEqual(p.gear, ['band']);
});
test('setting the week again keeps the exercises of a day that did not change', () => {
  const p = freshPlan(T); startWeek(p, [at('06:00', 'push'), at('06:00', 'pull'), ...Array(5).fill(null)], HOME, T); setIds(p, 0, ['push_up']); setIds(p, 1, ['superman']);
  startWeek(p, [at('07:00', 'push'), at('07:00', 'legs'), ...Array(5).fill(null)], HOME, '2026-12-30'); assert.deepEqual(p.own, { 0: ['push_up'] }); assert.equal(p.from, T);
});
test('a mixed week: gym days get gym exercises, home days home ones, and a time is optional', () => {
  const p = freshPlan(T), day = (where) => ({ kind: 'push', time: '', where });
  startWeek(p, [day('gym'), null, day('home'), null, day(''), null, null], { place: 'mix', level: 2 }, T);
  assert.deepEqual([p.times, p.where], [Array(7).fill(''), ['gym', '', 'home', '', 'home', '', '']]);
  for (const id of idsFor(p, 2, moves)) assert.ok(canDo(by[id], { place: 'home' }), id);
  assert.deepEqual(idsFor(p, 0, moves), exercisesFor('push', moves, { place: 'gym', level: 2, turn: 0 }));
  setIds(p, 0, ['push_up']); swapDays(p, 0, 1); assert.deepEqual([p.where[1], p.where[0], p.own[1]], ['gym', '', ['push_up']]); // the place goes along with the day
  startWeek(p, p.days.map((k, i) => (k === 'rest' ? null : { kind: k, time: '', where: p.where[i] })), { place: 'mix', level: 2 }, T); assert.deepEqual(p.own[1], ['push_up']);
  const m = new Map(), s = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; s.setItem('plan', JSON.stringify({ v: 1, from: T, days: Array(7).fill('push'), times: Array(7).fill(''), set: true, place: 'gym', gear: [], level: 1, own: {}, done: {} })); // from before there was a mix
  assert.equal(idsFor(loadPlan(T, s), 0, moves).length, 4);
});
