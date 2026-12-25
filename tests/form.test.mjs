// Plays recorded body points through the counter. The points came from running the tracker on videos of the 3D figures.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createCoach } from '../public/form.js';

const load = (name) => JSON.parse(readFileSync(new URL(`./points/${name}.json`, import.meta.url)));
const toPoints = (frame) => frame.p && frame.p.map(([x, y, z, visibility]) => ({ x, y, z, visibility }));
const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const bent = (p, w, h, joints) => {
  const [a, b, c] = joints.map((i) => [p[i].x * w, p[i].y * h]);
  const d = Math.abs(Math.atan2(a[1] - b[1], a[0] - b[0]) - Math.atan2(c[1] - b[1], c[0] - b[0])) * 180 / Math.PI;
  return d > 180 ? 360 - d : d;
};
const KNEE = [24, 26, 28], ELBOW = [12, 14, 16];

// One rep: from standing or straight arms, down until the joint is bent to `stop` degrees, and back.
function onerep(name, stop = 0) {
  const { frames, w, h } = load(name);
  const f = frames.filter((x) => x.p).map(toPoints);
  const half = name.startsWith('squat') ? f.slice(2).reverse() : f.slice(0, Math.ceil(f.length / 2) + 1);
  const end = half.findIndex((p) => bent(p, w, h, name.startsWith('squat') ? KNEE : ELBOW) <= stop);
  const down = end < 0 ? half : half.slice(0, end + 1);
  return { w, h, seq: [...down, ...down.slice(0, -1).reverse()] };
}

function play(exercise, reps, { fps = 15, pause = 1, noise = 0, bend = (p) => p, drop = 0, seed = 7, speed = 1 } = {}) {
  const coach = createCoach(exercise, { target: 100 }), rand = rng(seed), log = [];
  let now = 1000;
  const { w, h } = reps[0];
  const show = (p) => {
    const q = rand() < drop ? null : bend(p.map((a) => ({ ...a, x: a.x + (rand() - 0.5) * noise, y: a.y + (rand() - 0.5) * noise })));
    log.push(...coach.feed(q, w, h, now).events.map((e) => e.key ?? e.type));
    now += 1000 / fps;
  };
  for (let i = 0; i < fps * pause; i++) show(reps[0].seq[0]);
  for (const r of reps) {
    for (let i = 0; i < r.seq.length; i += speed) show(r.seq[Math.floor(i)]);
    for (let i = 0; i < (fps / 3) * pause; i++) show(r.seq[0]);
  }
  return { ...coach.total, log };
}
const times = (n, x) => Array(n).fill(x);
const has = (r, key) => r.log.filter((k) => k === key).length;

for (const [ex, clip] of [['squat', 'squat_side'], ['push_up', 'push_up_side'], ['push_up', 'push_up_angle'], ['knee_push_up', 'knee_push_up_angle']]) {
  test(`${clip}: ten good reps count as ten, with no false corrections`, () => {
    for (const how of [{}, { noise: 0.008 }, { fps: 30, noise: 0.008 }, { fps: 8 }, { drop: 0.05, noise: 0.005 }, { speed: 2, fps: 15 }]) {
      const r = play(ex, times(10, onerep(clip)), how);
      assert.equal(r.count, 10, `${JSON.stringify(how)} ${JSON.stringify(r)}`);
      assert.equal(r.clean, 10, JSON.stringify(how) + r.log);
      assert.equal(has(r, 'lower_squat') + has(r, 'lower_push'), 0);
    }
  });
  test(`${clip}: half reps are not counted, and it says go lower`, () => {
    const r = play(ex, times(10, onerep(clip, 125)), { noise: 0.004 });
    assert.equal(r.count, 0, JSON.stringify(r));
    assert.ok(has(r, 'lower_squat') + has(r, 'lower_push') >= 3, String(r.log));
  });
}

test('good and half squats mixed', () => {
  const good = onerep('squat_side'), half = onerep('squat_side', 125);
  const r = play('squat', [good, half, good, good, half, half, good, half, good, good], { noise: 0.006 });
  assert.deepEqual([r.count, r.shallow], [6, 4]);
});

test('dropping or lifting the hips in a push-up is noticed', () => {
  const move = (by) => (p) => p.map((a, i) => (i === 23 || i === 24 ? { ...a, y: a.y + by } : a));
  assert.ok(has(play('push_up', times(4, onerep('push_up_side')), { bend: move(0.09) }), 'hips_up') > 0);
  assert.ok(has(play('push_up', times(4, onerep('push_up_side')), { bend: move(-0.09) }), 'hips_down') > 0);
});

test('a chest that falls forward in a squat is noticed', () => {
  // tip the upper body forward around the hip when the knees are bent
  const tip = (p) => {
    const hip = p[24], a = Math.max(0, 170 - bent(p, 720, 720, KNEE)) / 200;
    const way = Math.sign(p[12].x - hip.x || 1);
    return p.map((q, i) => { if (i > 22) return q; const x = q.x - hip.x, y = q.y - hip.y, t = way * a; return { ...q, x: hip.x + x * Math.cos(t) - y * Math.sin(t), y: hip.y + x * Math.sin(t) + y * Math.cos(t) }; });
  };
  assert.ok(has(play('squat', times(4, onerep('squat_side')), { bend: tip }), 'chest_up') > 0);
});

test('it asks for a side view, and for the whole body', () => {
  const front = play('squat', times(2, onerep('squat_front')));
  assert.equal(front.count, 0);
  assert.ok(has(front, 'turn_side') > 0, String(front.log));
  const cut = play('squat', times(2, onerep('squat_side')), { bend: (p) => p.map((a, i) => (i > 26 ? { ...a, visibility: 0.1 } : a)) });
  assert.equal(cut.count, 0);
  assert.ok(has(cut, 'step_back') > 0);
});

test('standing still, walking noise and the wrong exercise count nothing', () => {
  const still = { ...onerep('squat_side') }; still.seq = times(200, still.seq[0]);
  assert.equal(play('squat', [still], { noise: 0.02 }).count, 0);
  assert.equal(play('push_up', times(5, onerep('squat_side'))).count, 0);
  assert.equal(play('squat', times(5, onerep('push_up_side'))).count, 0);
});

test('the set ends at the target', () => {
  const coach = createCoach('squat', { target: 2 }), r = onerep('squat_side');
  let now = 0, ends = 0;
  for (const p of [...times(15, r.seq[0]), ...times(4, [...r.seq, ...times(5, r.seq[0])]).flat()]) ends += coach.feed(p, r.w, r.h, (now += 66)).events.filter((e) => e.done).length;
  assert.deepEqual([coach.total.count, ends], [2, 1]);
});

test('starting at once, with no pause between reps, loses at most the first rep', () => {
  for (const [ex, clip] of [['squat', 'squat_side'], ['push_up', 'push_up_side'], ['push_up', 'push_up_angle']]) {
    const r = play(ex, times(10, onerep(clip)), { pause: 0, noise: 0.004 });
    assert.ok(r.count >= 9 && r.count <= 10, clip + JSON.stringify(r));
  }
});
