// The points in tests/points/check_*.json come from drawn figures seen by the tracker, never from a person.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { test } from 'node:test';

const here = new URL('../public', import.meta.url).href; // the browser's "/x.js" is public/x.js here
register(`data:text/javascript,${encodeURIComponent(`export const resolve = (s, c, next) => next(s.startsWith('/') ? ${JSON.stringify(here)} + s : s, c);`)}`);
const { createChecker, RULES } = await import('../public/checker.js');

async function play(id, file, change = () => {}) {
  const checker = createChecker(id), reps = [];
  for (const [now, ...n] of JSON.parse(await readFile(new URL(`points/${file}.json`, import.meta.url), 'utf8'))) {
    const picture = [], world = [];
    for (let i = 0; i < 33; i++) {
      const [x, y, visibility, wx, wy, wz] = n.slice(i * 6, i * 6 + 6);
      picture.push({ x, y, visibility });
      world.push({ x: wx, y: wy, z: wz });
    }
    change(world, picture);
    const { event } = checker.feed(world, picture, now, file === 'check_curl' ? 1 : 4 / 3);
    if (event) reps.push(event);
  }
  return { reps, total: checker.total };
}

test('full reps count and are called good', async () => {
  for (const [id, file] of [['squat', 'check_squat'], ['push_up', 'check_push_up'], ['biceps_curl', 'check_curl']]) {
    const { reps, total } = await play(id, file);
    assert.ok(total.good >= 2, `${id} counted ${total.good}`);
    assert.ok(reps.every((r) => r.clean), `${id}: ${reps.flatMap((r) => r.notes)}`);
  }
});

test('half squats never count', async () => {
  const { total } = await play('squat', 'check_squat_half');
  assert.equal(total.good, 0);
  assert.ok(total.short >= 3);
});

// The same squats, turned to face the camera.
const faceOn = (world, picture) => world.forEach((p, i) => {
  [p.x, p.z] = [p.z, -p.x];
  picture[i].x = 0.5 + p.x * 0.3;
  picture[i].visibility = 0.95;
});

test('squats count facing the camera too, and half squats still do not', async () => {
  const full = await play('squat', 'check_squat', faceOn), half = await play('squat', 'check_squat_half', faceOn);
  assert.equal(full.total.good, (await play('squat', 'check_squat')).total.good);
  assert.equal(half.total.good, 0);
  assert.ok(half.total.short >= 3);
});

test('bent knees while walking about are not squats', async () => {
  let x = 0;
  const { reps, total } = await play('squat', 'check_squat', (world, picture) => {
    x += 0.004;
    for (const p of picture) p.x += Math.sin(x * 12) * 0.3;
  });
  assert.equal(total.good + total.short, 0, JSON.stringify(reps));
});

test('sagging hips are caught in a push-up', async () => {
  const { reps } = await play('push_up', 'check_push_up', (world, picture) => {
    for (const i of [23, 24]) { world[i].y += 0.19; picture[i].y += 0.1; }
  });
  assert.ok(reps.length && reps.every((r) => r.notes.some((n) => n.includes('sagging'))));
});

test('every rule can start, and nobody in view says so', () => {
  for (const id in RULES) assert.equal(createChecker(id).feed(undefined, undefined, 1000).status, 'nobody');
});
