// The points in tests/points/check_*.json come from drawn figures seen by the tracker, never from a person.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { test } from 'node:test';

const here = new URL('../public', import.meta.url).href; // the browser's "/x.js" is public/x.js here
register(`data:text/javascript,${encodeURIComponent(`export const resolve = (s, c, next) => next(s.startsWith('/') ? ${JSON.stringify(here)} + s : s, c);`)}`);
const { createChecker, drawnBackwards, RULES } = await import('../public/checker.js');

// Facing the camera, a push-up starts with a moment of holding still.
const settled = (tape) => [...Array(15)].map((_, i) => [tape[0][0] - 1500 + i * 100, ...tape[0].slice(1)]).concat(tape);

async function play(id, file, change = () => {}, begin = (tape) => tape) {
  const checker = createChecker(id), reps = [];
  for (const [now, ...n] of begin(JSON.parse(await readFile(new URL(`points/${file}.json`, import.meta.url), 'utf8')))) {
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

// The same push-ups with the head towards the camera. part: how much of the way down is done. The hands stay where they are.
const headOn = (part = 1, change = () => {}) => {
  let first, n = 0;
  return (world, picture) => {
    const hands = (world[15].y + world[16].y) / 2;
    const now = world.map((p) => ({ x: p.z, y: p.y - hands, z: -p.x }));
    first ??= now;
    world.forEach((p, i) => {
      for (const c of ['x', 'y', 'z']) p[c] = first[i][c] + (now[i][c] - first[i][c]) * part;
      Object.assign(picture[i], { x: 0.5 + p.x * 0.6, y: 0.8 + p.y * 0.9, visibility: 0.95 });
    });
    change(world, picture, n++);
  };
};

test('push-ups count with the head towards the camera too, and shallow ones do not', async () => {
  const side = await play('push_up', 'check_push_up'), full = await play('push_up', 'check_push_up', headOn(), settled), half = await play('push_up', 'check_push_up', headOn(0.4), settled);
  assert.equal(full.total.good, side.total.good);
  assert.ok(full.reps.every((r) => r.clean), JSON.stringify(full.reps));
  assert.equal(half.total.good, 0);
});

test('a push-up counts when the head hides the body for a moment at the bottom, after it was seen low', async () => {
  const checker = createChecker('push_up'), turn = headOn();
  const tape = settled(JSON.parse(await readFile(new URL('points/check_push_up.json', import.meta.url), 'utf8'))), full = await play('push_up', 'check_push_up', headOn(), settled);
  let hidden = 0;
  for (const [now, ...n] of tape) {
    const at = (i, k) => n[i * 6 + k], picture = [], world = [];
    for (let i = 0; i < 33; i++) { picture.push({ x: at(i, 0), y: at(i, 1), visibility: at(i, 2) }); world.push({ x: at(i, 3), y: at(i, 4), z: at(i, 5) }); }
    turn(world, picture);
    const low = picture[15].y - picture[11].y < 0.255;
    if (low) hidden++;
    checker.feed(low ? undefined : world, low ? undefined : picture, now, 4 / 3);
  }
  assert.ok(hidden > 5, `hidden ${hidden}`);
  assert.equal(checker.total.good, full.total.good);
});

test('getting down to the floor is not a push-up', async () => {
  let n = 0;
  const { reps } = await play('push_up', 'check_push_up', headOn(0, (world, picture) => { const up = Math.max(0, 1 - n++ / 40); picture.forEach((p, i) => { if (![15, 16].includes(i)) p.y -= up * 0.4; else p.y -= up * 0.25; }); }), settled);
  assert.equal(reps.length, 0, JSON.stringify(reps));
});

test('moving the hands while facing the camera is not a push-up', async () => {
  const { reps } = await play('push_up', 'check_push_up', headOn(0, (world, picture, n) => { for (const i of [15, 16]) picture[i].y -= 0.15 * (1 - Math.cos(n / 4)); }), settled);
  assert.equal(reps.length, 0, JSON.stringify(reps));
});

test('every rule can start, and nobody in view says so', () => {
  for (const id in RULES) assert.equal(createChecker(id).feed(undefined, undefined, 1000).status, 'nobody');
});

test('the model on the big screen can follow every counted exercise, and we know which drawings start at the end', async () => {
  const { moves } = JSON.parse(await readFile(new URL('../public/moves.json', import.meta.url), 'utf8')), by = Object.fromEntries(moves.map((m) => [m.id, m]));
  for (const id in RULES) assert.ok(by[id]?.angles && (by[id].loops || RULES[id].hold || by[id].angles.length === 2), id);
  assert.deepEqual(Object.keys(RULES).filter((id) => drawnBackwards(by[id])), ['jump_squat', 'step_up', 'box_step_up', 'kb_swing', 'leg_raise', 'bench_press']);
});
