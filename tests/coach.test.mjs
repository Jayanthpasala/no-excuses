// What the coach says, checked against body points of drawn figures and against every exercise it can watch.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { test } from 'node:test';
const here = new URL('../public', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export const resolve = (s, c, next) => next(s.startsWith('/') ? ${JSON.stringify(here)} + s : s, c);`)}`);
const { CHECKED, createChecker } = await import('../public/checker.js');
const { createTalker, LINE, MORE } = await import('../public/coach.js');
const lines = JSON.parse(await readFile(new URL('../public/voice/lines.json', import.meta.url), 'utf8'));

async function listen(id, file, set) {
  const checker = createChecker(id), hear = createTalker(id, set), said = [];
  for (const [now, ...n] of JSON.parse(await readFile(new URL(`points/${file}.json`, import.meta.url), 'utf8'))) {
    const picture = [], world = [];
    for (let i = 0; i < 33; i++) { const [x, y, visibility, wx, wy, wz] = n.slice(i * 6, i * 6 + 6); picture.push({ x, y, visibility }); world.push({ x: wx, y: wy, z: wz }); }
    for (const l of hear(checker.feed(world, picture, now, file === 'check_curl' ? 1 : 4 / 3), now)) said.push([now, l.key]);
  }
  return said;
}
const keys = (said) => said.map(([, k]) => k);

test('full squats are counted aloud, in order, with no correction', async () => {
  const k = keys(await listen('squat', 'check_squat', { goal: 10 }));
  assert.equal(k[0], 'start'); assert.deepEqual(k.filter((x) => +x).slice(0, 2), ['1', '2']); assert.ok(!k.some((x) => Object.values(LINE).includes(x) || x === 'lower_squat'), k.join());
});
test('half squats hear "lower", again and again but not without a pause, and never a number', async () => {
  const said = await listen('squat', 'check_squat_half', { goal: 10 }), low = said.filter(([, k]) => k === 'lower_squat');
  assert.ok(low.length >= 2, keys(said).join()); assert.ok(!keys(said).some((x) => +x));
  for (let i = 1; i < low.length; i++) assert.ok(low[i][0] - low[i - 1][0] >= 1300);
});
test('it stops at the goal and says nothing more', async () => assert.deepEqual(keys(await listen('push_up', 'check_push_up', { goal: 2 })).slice(-2), ['2', 'done']));

const ok = (more) => ({ status: 'ok', good: true, key: '', deep: 0, ...more });
test('stopping half way down is corrected during the rep, not after it', () => {
  const hear = createTalker('push_up'); let at = 0;
  for (let t = 0; t < 1500; t += 33) hear(ok(), t);
  for (let t = 1500; t < 4000 && !at; t += 33) if (hear(ok({ deep: Math.min(0.6, (t - 1500) / 1000) }), t).some((l) => l.key === 'lower_push')) at = t;
  assert.ok(at > 2600 && at < 3000, String(at));
});
test('going all the way down without stopping hears nothing', () => {
  const hear = createTalker('push_up'), said = [];
  for (let t = 0; t < 1500; t += 33) hear(ok(), t);
  for (let t = 1500; t < 4500; t += 33) said.push(...hear(ok({ deep: Math.min(1, (t - 1500) / 1400) }), t));
  assert.deepEqual(said, []);
});
test('someone who stops is called back, and someone out of view is told once, not every second', () => {
  const hear = createTalker('squat'), said = [];
  for (let t = 0; t < 12000; t += 33) said.push(...hear(ok(), t));
  assert.deepEqual(said.map((l) => l.key), ['start', 'keep_going']);
  const gone = [];
  for (let t = 12000; t < 18000; t += 33) gone.push(...hear({ status: 'nobody', key: '' }, t));
  assert.deepEqual(gone.map((l) => l.key), ['step_back']);
});
test('a plank is held: half way, the last five seconds, done', () => {
  const hear = createTalker('plank', { seconds: 30 }), said = [];
  for (let t = 0; t < 32000; t += 33) said.push(...hear(ok({ held: t / 1000 }), t));
  assert.deepEqual(said.map((l) => l.key), ['start', 'halfway', '5', '4', '3', '2', '1', 'done']);
});
test('every exercise the camera checks has a line for "do more", and every line is written in every language', () => {
  for (const id of CHECKED) assert.ok(MORE[id], id);
  const need = new Set([...Object.values(MORE).flat(), ...Object.values(LINE), 'start', 'done', 'halfway', 'two_more', 'good', 'keep_going', 'rest', 'follow', 'all_done', ...Array.from({ length: 20 }, (_, i) => String(i + 1))]);
  for (const lang in lines) for (const key of need) assert.ok(lines[lang][key]?.length, `${lang} ${key}`);
});
test('every line is recorded', () => {
  for (const lang in lines) for (const key in lines[lang]) lines[lang][key].forEach((_, i) => assert.ok(existsSync(new URL(`../public/voice/${lang}/${key}-${i}.mp3`, import.meta.url)), `${lang}/${key}-${i}`));
});
test('small dips that never become a rep hear "lower", not "keep going"', () => {
  const hear = createTalker('squat'), said = [];
  for (let t = 0; t < 14000; t += 33) said.push(...hear(ok({ deep: t < 1500 ? 0 : (0.28 * (1 - Math.cos((t - 1500) / 420))) / 2 }), t));
  const k = said.map((l) => l.key);
  assert.ok(k.filter((x) => x === 'lower_squat').length >= 3 && !k.includes('keep_going'), k.join());
});
test('a rep that is only just deep enough is never told to go lower', () => {
  const hear = createTalker('squat'), said = [];
  for (let t = 0; t < 1500; t += 50) hear(ok(), t);
  for (let t = 1500; t < 4100; t += 50) { const deep = 0.86 * (1 - Math.cos(((t - 1500) / 2600) * 2 * Math.PI)) / 2; said.push(...hear(ok({ deep, enough: deep > 0.84 }), t)); }
  assert.deepEqual(said, []);
});
test('after a rep is counted, coming up is not taken for a small dip', () => {
  const hear = createTalker('squat'), said = [];
  for (let t = 0; t < 1500; t += 50) hear(ok(), t);
  for (let t = 1500; t < 3000; t += 50) hear(ok({ deep: (t - 1500) / 1500, enough: t > 2800 }), t);
  said.push(...hear(ok({ deep: 0.4, event: { full: true, n: 1, keys: [] } }), 3000));
  for (let t = 3050; t < 4500; t += 50) said.push(...hear(ok({ deep: Math.max(0, 0.35 - (t - 3050) / 1500) }), t));
  assert.deepEqual(said.map((l) => l.key), ['1']);
});
