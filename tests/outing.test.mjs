// Made-up outings, with GPS that shakes like a real one. The app must neither add metres nor lose them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { carryOn, dropOuting, feed, finish, keepOuting, keepShape, kindOf, kmText, newOuting, paceText, pause, rhythmOf, setPart, shapeOf, shapes, silent, worth } from '../public/outing.js';
import { distances, freshPlan, leftOn, loadPlan, stateOf } from '../public/plan.js';
import { addHabit, change, load, strokes } from '../public/habits.js';
import { mergeText } from '../public/merge.js';
const T0 = new Date(2026, 11, 26, 18, 30).getTime(), HOME = [17.4, 78.48];
let seed = 1; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647, bell = () => Math.sqrt(-2 * Math.log(rand())) * Math.cos(2 * Math.PI * rand());
// GPS errors drift slowly; they do not jump anew each second.
function go(o, legs, { acc = 8, t = T0, from = [0, 0], each = 1, doppler = true } = {}) {
  let [x, y] = from, ex = 0, ey = 0, turn = 0; const news = [];
  for (const { v, secs, beat, bend = 0, silent: off } of legs) for (let s = 0; s < secs; s += each) {
    t += each * 1000; turn += (bend * each * Math.PI) / 180; x += Math.cos(turn) * v * each; y += Math.sin(turn) * v * each;
    ex = ex * 0.95 + bell() * acc * 0.12; ey = ey * 0.95 + bell() * acc * 0.12;
    if (off) continue;
    for (const n of feed(o, { lat: HOME[0] + (y + ey) / 110574, lon: HOME[1] + (x + ex) / (111320 * Math.cos((HOME[0] * Math.PI) / 180)), acc, speed: doppler ? Math.max(0, v + bell() * 0.1) : null, t }, beat)) news.push({ ...n, t: (t - T0) / 1000 });
  }
  return { news, t, at: [x, y] };
}
const WALK = { steps: 1.8, strength: 2, sure: 0.8 }, RUN = { steps: 2.7, strength: 8, sure: 0.85 }, RIDE = { steps: 1.6, strength: 1.6, sure: 0.2 };
const near = (got, want, off, what) => assert.ok(Math.abs(got - want) <= want * off, `${what}: ${got.toFixed(0)} instead of ${want}`);

test('distance is right within 5 percent, walking, running and cycling, with a good and a poor signal', () => {
  for (const [mode, v] of [['walk', 1.35], ['run', 2.9], ['cycle', 5.5]]) for (const acc of [5, 12, 20]) for (const bend of [0, 1.5]) {
    const o = newOuting(mode, T0); go(o, [{ v, secs: 1200, bend }], { acc });
    near(o.metres, v * 1200, 0.05, `${mode}, unsure by ${acc} m, bend ${bend}`); near(o.moving / 1000, 1200, 0.05, 'time');
  }
});
test('phones that send no speed are measured just as well', () => { const o = newOuting('walk', T0); go(o, [{ v: 1.3, secs: 1800, bend: 1 }], { acc: 10, doppler: false }); near(o.metres, 2340, 0.07, 'walk'); });
test('standing still for ten minutes adds almost nothing', () => {
  for (const doppler of [true, false]) { const o = newOuting('walk', T0); go(o, [{ v: 0, secs: 600 }], { acc: 10, doppler }); assert.ok(o.metres < (doppler ? 30 : 90), `${doppler}: ${o.metres.toFixed(0)}`); }
});
test('a stop at a crossing is not moving time', () => { const o = newOuting('run', T0); go(o, [{ v: 3, secs: 300 }, { v: 0, secs: 120 }, { v: 3, secs: 300 }]); near(o.metres, 1800, 0.05, 'run'); assert.ok(o.moving < 640_000, String(o.moving)); });
test('while the phone was locked nothing is counted, and it says so', () => {
  const o = newOuting('walk', T0), { news } = go(o, [{ v: 1.4, secs: 300 }, { v: 1.4, secs: 300, silent: true }, { v: 1.4, secs: 300 }]);
  near(o.metres, 840, 0.05, 'only what was seen'); assert.equal(o.gaps, 1); near(o.lost / 1000, 300, 0.05, 'lost'); assert.ok(news.some((n) => n.back)); assert.equal(finish(o).gaps[0], 1);
  assert.ok(silent(o, o.seen + 21_000)); assert.ok(!silent(o, o.seen + 5000));
});
test('a pause stops everything, also when the person walks on', () => {
  const o = newOuting('walk', T0), a = go(o, [{ v: 1.4, secs: 300 }]); pause(o, a.t); const b = go(o, [{ v: 1.4, secs: 200 }], { t: a.t, from: a.at }); carryOn(o, b.t); go(o, [{ v: 1.4, secs: 300 }], { t: b.t, from: b.at });
  near(o.metres, 840, 0.05, 'pause'); assert.equal(o.gaps, 0); assert.equal(Math.round(o.rested / 1000), 200);
});
test('one wild point is thrown away', () => {
  const o = newOuting('walk', T0), a = go(o, [{ v: 1.4, secs: 200 }]), was = o.metres; feed(o, { lat: HOME[0] + 0.02, lon: HOME[1], acc: 10, t: a.t + 1000 }); assert.equal(o.metres, was);
  go(o, [{ v: 1.4, secs: 200 }], { t: a.t + 1000, from: a.at }); near(o.metres, 560, 0.06, 'after the jump');
});
test('a bus ride is not cycling', () => { const o = newOuting('cycle', T0), a = go(o, [{ v: 5, secs: 200 }]), was = o.metres, b = go(o, [{ v: 19, secs: 200 }], { t: a.t, from: a.at }); assert.ok(b.news.some((n) => n.car)); assert.ok(o.metres < was + 350, String(o.metres - was)); });
test('a mix is split into its parts, with the movement sensor', () => {
  const o = newOuting('mix', T0), { news } = go(o, [{ v: 1.4, secs: 400, beat: WALK }, { v: 2.8, secs: 400, beat: RUN }, { v: 4.5, secs: 400, beat: RIDE }, { v: 1.3, secs: 300, beat: WALK }]), r = finish(o);
  assert.deepEqual(r.parts.map(([k]) => k), ['walk', 'run', 'cycle', 'walk']); [560, 1120, 1800, 390].forEach((want, i) => near(r.parts[i][1], want, 0.12, r.parts[i][0]));
  assert.deepEqual(news.filter((n) => n.kind).map((n) => n.kind), ['run', 'cycle', 'walk']); near(r.parts.reduce((n, p) => n + p[1], 0), r.metres, 0.01, 'the parts add up');
});
test('slow cycling is told from running by the missing steps, and a short sprint does not make a new part', () => {
  const o = newOuting('mix', T0); go(o, [{ v: 2.8, secs: 300, beat: RIDE }]); assert.deepEqual(finish(o).parts.map(([k]) => k), ['cycle']);
  const p = newOuting('mix', T0); go(p, [{ v: 1.4, secs: 300, beat: WALK }, { v: 3, secs: 12, beat: RUN }, { v: 1.4, secs: 300, beat: WALK }]); assert.deepEqual(finish(p).parts.map(([k]) => k), ['walk']);
});
test('without a movement sensor, speed alone decides', () => assert.deepEqual([1.3, 2.8, 5].map((v) => kindOf(v, null)), ['walk', 'run', 'cycle']));
test('steps are found in the shaking of a phone', () => {
  const shake = (hz, size, noise) => Array.from({ length: 300 }, (_, i) => [i * 16.7, 9.8 + size * Math.sin(2 * Math.PI * hz * i * 0.0167) + size * 0.4 * Math.sin(4 * Math.PI * hz * i * 0.0167 + 1) + size * 0.25 * Math.sin(Math.PI * hz * i * 0.0167) + bell() * noise]);
  const walk = rhythmOf(shake(1.8, 2.5, 0.6)), run = rhythmOf(shake(2.8, 11, 2)), ride = rhythmOf(shake(1, 0, 1.5));
  assert.ok(Math.abs(walk.steps - 1.8) < 0.15, `walk ${walk.steps}`); assert.ok(Math.abs(run.steps - 2.8) < 0.2, `run ${run.steps}`); assert.ok(walk.sure > 0.6 && run.sure > 0.6); assert.ok(ride.sure < 0.45, `ride ${ride.sure}`);
  assert.deepEqual([kindOf(1.4, walk), kindOf(2.6, run), kindOf(3.2, ride)], ['walk', 'run', 'cycle']); assert.equal(rhythmOf([]), null);
});
test('the coach hears of every kilometre, half the goal and the goal, once each', () => {
  const o = newOuting('run', T0, { km: 3 }), { news } = go(o, [{ v: 2.5, secs: 800 }, { v: 3.2, secs: 500 }]); assert.deepEqual(news.filter((n) => n.km).map((n) => n.km), [1, 2, 3]); assert.equal(news.filter((n) => n.half).length, 1); assert.equal(news.filter((n) => n.goal).length, 1); assert.equal(news.find((n) => n.km === 3).change, 'faster');
  const m = newOuting('walk', T0, { minutes: 10 }), g = go(m, [{ v: 1.4, secs: 700 }]).news.find((n) => n.goal); near(g.t, 600, 0.05, 'ten minutes');
});
test('words people use', () => { assert.equal(kmText(1239), '1.24'); assert.deepEqual(paceText('run', 2000, 720_000), ['6:00', 'min for 1 km']); assert.deepEqual(paceText('cycle', 5000, 1_200_000), ['15.0', 'km/h']); assert.equal(paceText('walk', 10, 9000)[0], ''); });

const shelf = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; }, D = '2026-12-26';
const rec = (parts, id = 'o1') => ({ id, day: D, at: '18:30', mode: 'mix', metres: parts.reduce((n, p) => n + p[1], 0), seconds: parts.reduce((n, p) => n + p[2], 0), parts, splits: [] });
test('a walk marks the walking habit; correcting it or throwing it away takes the marks back', () => {
  const s = shelf(); let walk, run; change((b) => { walk = addHabit(b, { name: 'Evening walk', amount: 30, unit: 'minute', slot: 'any' }, D); run = addHabit(b, { name: 'Jogging', amount: 20, unit: 'minute', slot: 'any' }, D); }, s);
  const n = (id) => { const b = load(s); return strokes(b, b.habits.find((h) => h.id === id), D); };
  keepOuting(rec([['walk', 1600, 1200], ['run', 1700, 600]]), s); assert.deepEqual([n(walk), n(run)], [4, 2]); // in strokes of five minutes
  setPart('o1', 0, 'run', D, s); assert.equal(n(walk), 0); assert.equal(n(run), 4);
  keepShape('o1', [[0, 0, null], [5, 5, 'walk']], s); dropOuting('o1', D, s); assert.deepEqual([n(walk), n(run)], [0, 0]); assert.deepEqual(loadPlan(D, s).outings, {}); assert.deepEqual(shapes(s), {});
});
test('ten minutes outside is exercise, and on a cardio day it is the whole exercise', () => {
  const moves = [], p = { ...freshPlan('2026-12-20'), set: true, outings: { o1: rec([['run', 2000, 700]]) } }; assert.equal(stateOf(p, D, D, moves), 'done'); assert.equal(stateOf({ ...p, outings: { o1: rec([['run', 900, 400]]) } }, D, D, moves), 'rest');
  const own = { 5: ['burpee', 'jumping_jack'] }; assert.deepEqual(leftOn({ ...p, days: Array(7).fill('cardio'), own }, D, moves), []); assert.equal(stateOf({ ...p, days: Array(7).fill('legs'), own }, D, D, moves), 'some');
  assert.deepEqual(distances(p, [D]), { run: [2000, 700] });
});
test('outings from two phones are both kept, and one thrown away stays away', () => {
  const book = (outings) => JSON.stringify({ ...freshPlan(D), outings }), a = rec([['walk', 900, 700]], 'o1'), b = rec([['run', 900, 400]], 'o2');
  assert.deepEqual(Object.keys(JSON.parse(mergeText('plan', book({}), book({ o1: a }), book({ o2: b }))).outings).sort(), ['o1', 'o2']); assert.deepEqual(Object.keys(JSON.parse(mergeText('plan', book({ o1: a }), book({}), book({ o1: a, o2: b }))).outings), ['o2']);
  const old = JSON.stringify({ ...freshPlan(D), outings: undefined }); assert.deepEqual(Object.keys(JSON.parse(mergeText('plan', old, book({ o1: a }), JSON.stringify({ ...JSON.parse(old), level: 2 }))).outings), ['o1']);
});
test('the kept route has no place in it, and stays small', () => {
  const o = newOuting('cycle', T0); go(o, [{ v: 6, secs: 5000, bend: 0.2 }]); const shape = shapeOf(o.route); assert.ok(shape.length <= 305, String(shape.length)); assert.deepEqual(shape[0], [0, 0, null]); assert.doesNotMatch(JSON.stringify([shape, finish(o)]), /17\.4|78\.4/);
  assert.ok(worth(finish(o))); assert.ok(!worth(finish(newOuting('walk', T0))));
});

import { existsSync, readFileSync } from 'node:fs';
import { nextThing, nowText, weekOf } from '../public/next.js';
import { goLink, sumText } from '../public/outing.js';
import { readWeek } from '../api/week.js';
import { readAbout, tidy } from '../api/_agent.js';
import { emptyBook } from '../public/habits.js';
import { excuses, food } from '../public/keep.js';
test('every outdoor line is recorded in all three languages, with the same keys', () => {
  const lines = JSON.parse(readFileSync('public/voice/out.json')), keys = Object.keys(lines['en-IN']); assert.equal(Object.keys(lines).length, 3);
  for (const lang in lines) { assert.deepEqual(Object.keys(lines[lang]), keys); for (const k of keys) assert.ok(existsSync(`public/voice/${lang}/${k}-0.mp3`), `${lang} ${k}`); }
  const used = [...readFileSync('public/move.js', 'utf8').matchAll(/speak(?:Now)?\('(\w+)'\)/g)].map((m) => m[1]).filter((k) => k !== 'half'); assert.ok(used.length > 5); for (const k of [...used, 'walk', 'run', 'cycle', 'mix', 'now_walk', 'now_run', 'now_cycle', 'faster', 'slower', 'km', 'km_1', 'km_12']) assert.ok(keys.includes(`out_${k}`), k);
});
test('Home offers to start the walk that is still open, and the week counts it', () => {
  const s = shelf(); change((b) => addHabit(b, { name: 'Walk', amount: 30, unit: 'minute', slot: 'any' }, D), s); const plan = { ...freshPlan(D), set: true, from: D };
  const all = { today: D, hour: 18, book: load(s), plan, moves: [], food: food.load(s), excuses: excuses.load(s), need: 60 }; assert.equal(nextThing(all).go, '/move.html#walk:30m');
  keepOuting(rec([['walk', 1200, 900]]), s); const after = { ...all, book: load(s), plan: { ...loadPlan(D, s), set: true } }; assert.equal(nextThing(after).go, '/move.html#walk:15m'); assert.match(nowText(after), /Outside today they walked 1\.20 km in 15 minutes\./);
  const w = weekOf(after, '2026-12-21'); assert.equal(w.done, 1); assert.deepEqual(w.out, { walk: [1200, 900] }); assert.deepEqual(readWeek({ km: { walk: 1.2, run: 'x', cycle: 1e9 } }), { walked_km: 1.2, cycled_km: 2000 });
  assert.equal(goLink({ name: 'Read', unit: 'page', amount: 10 }), undefined); assert.equal(goLink({ name: 'Morning run', unit: 'time', amount: 1 }), '/move.html#run'); assert.equal(sumText({ run: [2100, 840], cycle: [10, 5] }), 'ran 2.10 km in 14 minutes'); assert.ok(emptyBook());
});
test('the coach can open the start of a walk, run or ride, and nothing else gets into the link', () => {
  const go = (open) => tidy({ start: 'nothing', minutes: 0, km: 0, times: 0, exercise: 'none', look_at: 'none', ...open }, readAbout('{}')).open;
  assert.deepEqual(go({ start: 'walk', minutes: 20 }), { href: '/move.html#walk:20m', name: 'Start a 20 minute walk' }); assert.deepEqual(go({ start: 'cycle', km: 5 }), { href: '/move.html#cycle:5km', name: 'Start a 5 km ride' }); assert.equal(go({ start: 'run' }).href, '/move.html#run'); assert.equal(go({ start: 'walk', km: 1e9 }).href, '/move.html#walk:300km');
  assert.deepEqual(go({ start: 'exercise', exercise: 'squat', times: 10 }), { href: '/live.html#squat:10', name: 'Start 10 squats' }); assert.equal(go({ look_at: 'food' }).href, '/food.html'); assert.equal(go({ start: '<b>', minutes: 1 }), undefined); assert.equal(go({ start: 'constructor' }), undefined); assert.equal(go({}), undefined);
});
