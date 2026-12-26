// Checks the form of one known exercise: counts full reps, and says what is wrong and how to fix it.
// The app says which exercise it is, so only its rules are used. Plain geometry: no AI, no network.
import { readBody } from '/body.js';

// joint: the angle that makes the rep. bend or open: how far it must close or open, in degrees.
// place: how the body should be. checks: what else is watched.
const rule = (ids, joint, how, goal, place, ...checks) => ids.split(' ').map((id) => [id, { joint, [how]: goal, place, checks }]);
export const RULES = Object.fromEntries([
  ...rule('squat jump_squat back_squat', 'knee', 'bend', 105, 'up', 'chest', 'knees', 'even'),
  ...rule('goblet_squat front_squat sumo_squat thruster', 'knee', 'bend', 105, 'up', 'tall', 'knees', 'even'),
  ...rule('chair_squat', 'knee', 'bend', 112, 'up', 'chest', 'knees', 'even'),
  ...rule('reverse_lunge forward_lunge db_split_squat db_walking_lunge', 'knee', 'bend', 110, 'up', 'upright'),
  ...rule('side_lunge', 'knee', 'bend', 112, 'up', 'chest'),
  ...rule('step_up box_step_up', 'knee', 'bend', 118, 'up', 'chest'),
  ...rule('leg_press', 'knee', 'bend', 112, 'any'),
  ...rule('leg_extension', 'knee', 'open', 148, 'any'),
  ...rule('leg_curl', 'knee', 'bend', 105, 'any'),
  ...rule('butt_kicks', 'knee', 'bend', 95, 'up', 'upright'),
  ...rule('deadlift romanian_deadlift db_rdl good_morning kb_swing', 'hip', 'bend', 118, 'any', 'hinge'),
  ...rule('bw_single_leg_deadlift', 'hip', 'bend', 122, 'any'),
  ...rule('glute_bridge single_leg_bridge', 'hip', 'open', 148, 'back'),
  ...rule('leg_raise', 'hip', 'bend', 115, 'back', 'legs'),
  ...rule('dead_bug', 'hip', 'open', 140, 'back'),
  ...rule('bird_dog donkey_kick', 'hip', 'open', 140, 'any'),
  ...rule('hanging_knee_raise', 'hip', 'bend', 110, 'up', 'swing'),
  ...rule('march high_knees', 'hip', 'bend', 120, 'up', 'upright'),
  ...rule('mountain_climber', 'hip', 'bend', 100, 'down'),
  ...rule('push_up wide_push_up decline_push_up diamond_push_up', 'elbow', 'bend', 105, 'down', 'line', 'even'),
  ...rule('knee_push_up', 'elbow', 'bend', 105, 'down', 'line', 'even'),
  ...rule('incline_push_up', 'elbow', 'bend', 105, 'any', 'line', 'even'),
  ...rule('wall_push_up', 'elbow', 'bend', 105, 'up', 'line', 'even'),
  ...rule('chair_dip', 'elbow', 'bend', 112, 'up'),
  ...rule('db_shoulder_press overhead_press', 'elbow', 'open', 130, 'up', 'swing', 'even'),
  ...rule('db_floor_press bench_press db_bench_press incline_db_press', 'elbow', 'open', 112, 'any', 'even'),
  ...rule('triceps_pushdown', 'elbow', 'open', 112, 'up', 'elbows', 'swing', 'even'),
  ...rule('overhead_triceps', 'elbow', 'bend', 118, 'up', 'swing', 'even'),
  ...rule('triceps_kickback', 'elbow', 'open', 145, 'any', 'swing'),
  ...rule('biceps_curl hammer_curl barbell_curl', 'elbow', 'bend', 88, 'up', 'elbows', 'swing', 'even'),
  ...rule('db_row barbell_row band_row seated_cable_row face_pull', 'elbow', 'bend', 95, 'any', 'swing'),
  ...rule('pull_up band_assisted_pull_up lat_pulldown', 'elbow', 'bend', 90, 'up', 'even'),
  ...rule('lateral_raise front_raise', 'shoulder', 'open', 72, 'up', 'high', 'swing', 'even'),
  ...rule('jumping_jack', 'shoulder', 'open', 115, 'up', 'even'),
  ['plank', { hold: true, joint: 'hip', place: 'down', checks: ['line'] }],
  ['side_plank', { hold: true, joint: 'hip', place: 'side', checks: [] }],
  ['wall_sit', { hold: true, joint: 'knee', bend: 115, place: 'up', checks: ['upright'] }],
]);

// From the front, a bent knee or hip can look almost straight, so most are watched from the side. Squats read well from both (checked on a real person, 25 Dec).
// The tracker reads bent limbs a little straighter than they are, so a rep this close to the goal counts.
const SLACK = 8;
// Both feet stay where they are in these. Walking or turning also bends the knees, so a rep where both feet moved is not one.
const PLANTED = new Set(('squat back_squat goblet_squat front_squat sumo_squat chair_squat thruster deadlift romanian_deadlift db_rdl good_morning kb_swing '
  + 'biceps_curl hammer_curl barbell_curl db_shoulder_press overhead_press overhead_triceps triceps_pushdown lateral_raise front_raise').split(' '));
const MOVED = 0.35; // of the leg's length. Measured on a real person: squats up to 0.19, walking about from 0.9.
const FRONT = new Set(['lateral_raise', 'jumping_jack']);
const EITHER = new Set(['squat', 'jump_squat', 'back_squat', 'front_squat', 'goblet_squat', 'sumo_squat', 'chair_squat', 'thruster', 'biceps_curl', 'hammer_curl', 'barbell_curl', 'overhead_triceps', 'db_shoulder_press', 'overhead_press', 'pull_up', 'band_assisted_pull_up', 'lat_pulldown', 'march', 'high_knees']);
// Push-ups on the floor also work with the head towards the camera. Then the elbows hardly look bent (167° to 149° on a real person, 25 Dec),
// but the shoulders clearly sink towards the hands, so that is measured. The line of the back cannot be seen from there.
const HEAD_ON = new Set(['push_up', 'wide_push_up', 'decline_push_up', 'diamond_push_up', 'knee_push_up']);
export const backNeedsSide = (id) => HEAD_ON.has(id);
export const sayFix = (key) => FIX[key];
export const viewFor = (id) => (FRONT.has(id) ? 'front' : EITHER.has(id) || HEAD_ON.has(id) ? 'any' : 'side');

const FIX = {
  turn_side: 'Turn sideways to the camera.',
  turn_front: 'Turn to face the camera.',
  tall: 'Chest up. The weight in front needs an upright back.',
  chest: 'Chest up. You are leaning too far forward.',
  upright: 'Keep your back upright.',
  knees: 'Push your knees out. They are falling in.',
  sag: 'Lift your hips. Your back is sagging.',
  pike: 'Lower your hips. They are too high.',
  hinge: 'Push your hips back and bend your knees less.',
  legs: 'Keep your legs straighter.',
  swing: 'Keep your body still. You are swinging.',
  elbows: 'Keep your elbows by your sides.',
  high: 'Stop at shoulder height.',
  up: 'Stand up straight to start.',
  down: 'Get down on the floor, face down, on your hands.',
  back: 'Lie on your back to start.',
  side: 'Lie on your side, on one arm.',
};
const PLACES = {
  any: () => true,
  up: (b) => b.tilt < 62,
  down: (b) => b.headOn || (b.tilt > 52 && b.front[1] > 0.3),
  back: (b) => b.tilt > 52 && b.front[1] < -0.3,
  side: (b) => b.tilt > 48,
};
const PARTS = { knee: 'legs', hip: 'legs', elbow: 'arms', shoulder: 'arms' };
const LEG = new Set(['knee', 'hip']);
export { CHECKED } from '/checked.js';

const leanBetween = (a, b) => (Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180) / Math.PI;
const span = (list) => Math.max(...list) - Math.min(...list);

function feetMoved(part) {
  const moves = [0, 1].map((s) => part.map((f) => f.feet[s]).filter((p) => p.seen)).filter((list) => list.length >= 4)
    .map((list) => Math.max(span(list.map((p) => p.x)), span(list.map((p) => p.y))) / Math.max(...list.map((p) => p.leg)));
  return moves.length > 0 && Math.min(...moves) > MOVED;
}

// What is wrong right now. deep: 0 to 1, how far into the rep.
function faultsNow(checks, b, deep, from) {
  const out = [], hip = Math.min(b.angles.hip0, b.angles.hip1);
  for (const c of checks) {
    if (c === 'chest' && b.tilt > 62) out.push('chest');
    if (c === 'tall' && b.tilt > 48) out.push('tall');
    if (c === 'upright' && b.tilt > 38) out.push('upright');
    if (c === 'knees' && deep > 0.6 && b.facing && b.kneeGap < 0.7) out.push('knees');
    if (c === 'line' && !b.headOn && b.seen.hip0 + b.seen.hip1 > 0.6 && hip < 140) out.push(b.sag > 0 ? 'sag' : 'pike');
    if (c === 'hinge' && deep > 0.6 && Math.min(b.angles.knee0, b.angles.knee1) < 85) out.push('hinge');
    if (c === 'legs' && Math.min(b.angles.knee0, b.angles.knee1) < 120) out.push('legs');
    if (c === 'high' && Math.min(b.angles.shoulder0, b.angles.shoulder1) > 125) out.push('high');
    if (c === 'swing' && from && leanBetween(b.up, from.up) > 24) out.push('swing');
    if (c === 'elbows' && from && [0, 1].some((s) => b.seen[`shoulder${s}`] > 0.6 && b.angles[`shoulder${s}`] - from.angles[`shoulder${s}`] > 45)) out.push('elbows');
  }
  return out;
}

// One arm or leg: finds the way out from rest and back again. dir: 1 opens, -1 bends.
function swing(dir) {
  let rest, restAt, far, farAt, out = false;
  return {
    get moving() { return out; },
    see(angle, now) {
      const v = angle * dir;
      if (rest === undefined || (!out && v <= rest + 3)) { rest = rest === undefined ? v : Math.min(rest, v); restAt = now; }
      if (!out) {
        if (now - restAt > 5000) { rest = v; restAt = now; } // a new resting position
        if (v - rest > 23) { out = true; far = v; farAt = now; }
        return null;
      }
      if (v > far) { far = v; farAt = now; }
      if (far - v > (far - rest) * 0.65) {
        const rep = { from: restAt, at: farAt, to: now, rest: rest * dir, far: far * dir, amount: far - rest };
        out = false; rest = v; restAt = now;
        return rep;
      }
      if (now - farAt > 7000) { out = false; rest = v; restAt = now; }
      return null;
    },
    get rest() { return rest * dir; },
  };
}

export function createChecker(id) {
  const r = RULES[id];
  if (!r) throw new Error(`No form rules for ${id}`);
  const dir = r.open ? 1 : -1, goal = r.open ?? r.bend;
  const total = { good: 0, short: 0, faults: {} };
  let frames = [], limbs, smooth, flat, last = 0, lost = 0, wrongSince = 0, blindSince = 0, turnSince = 0, since = {}, start = null, lastRep = null, held = 0, top = 0, ground = 0, heights = [], looseSince = 0, settledAt = 0, turnAvg = null, headOn = false;
  const letGo = () => { top = ground = looseSince = settledAt = 0; heights = []; };
  const reset = () => { limbs = [swing(dir), swing(dir)]; letGo(); turnAvg = null; frames = []; smooth = flat = null; start = null; since = {}; };
  reset();

  // world, picture: the tracker's two lists. shape: picture width / height. status: ok, nobody, hidden, turn or place.
  function feed(world, picture, now, shape = 1) {
    const dt = last ? Math.min(now - last, 400) : 33;
    last = now;
    if (!world) {
      // low in a push-up the head hides the body for a moment: wait for the way up
      if ((lost += dt) > (headOn && limbs[0].moving ? 3000 : 800)) reset();
      return { status: 'nobody', tell: 'I cannot see you.', total };
    }
    if (lost > 300) smooth = flat = null; // start from what is seen now, not from before
    lost = 0;
    const k = 1 - Math.exp(-dt / 70);
    smooth = smooth ? smooth.map((p, i) => ({ x: p.x + (world[i].x - p.x) * k, y: p.y + (world[i].y - p.y) * k, z: p.z + (world[i].z - p.z) * k })) : world.map(({ x, y, z }) => ({ x, y, z }));
    flat = flat ? flat.map((p, i) => ({ x: p.x + (picture[i].x - p.x) * k, y: p.y + (picture[i].y - p.y) * k, visibility: picture[i].visibility })) : picture.map(({ x, y, visibility }) => ({ x, y, visibility }));
    const body = readBody(smooth, flat, shape);
    body.t = now;
    body.feet = [0, 1].map((s) => {
      const hip = flat[23 + s], foot = flat[27 + s];
      return { x: foot.x * shape, y: foot.y, seen: (foot.visibility ?? 1) >= 0.5, leg: Math.hypot((foot.x - hip.x) * shape, foot.y - hip.y) || 1e-6 };
    });
    const out = (status, more) => ({ status, body, total, ...more });

    if (HEAD_ON.has(id)) readHeadOn(body, dt, now);
    const between = headOn && !body.headOn; // getting up or down: the elbows say nothing here

    const sides = [0, 1].filter((s) => body.seen[r.joint + s] >= 0.5);
    if (!sides.length) {
      blindSince ||= now;
      return out('hidden', { key: now - blindSince > 700 ? 'hidden' : '', tell: now - blindSince > 700 ? `Step back. I cannot see your ${PARTS[r.joint]}.` : '' });
    }
    blindSince = 0;
    // leaning too far in the middle of a standing rep is a fault to fix, not a wrong start
    const inRep = r.place === 'up' && body.tilt < 85 && limbs.some((l) => l.moving);
    if (!inRep && !PLACES[r.place](body)) {
      wrongSince ||= now;
      if (now - wrongSince > 700) {
        limbs = [swing(dir), swing(dir)];
        frames = [];
        start = null;
        letGo();
        // leaning far forward in a standing exercise is a fault, not a wrong start
        const key = r.place === 'up' && r.checks.includes('chest') && body.legsSeen && Math.min(body.angles.knee0, body.angles.knee1) < 140 ? 'chest' : r.place;
        return out('place', { key, tell: FIX[key] });
      }
    } else wrongSince = 0;
    if (between) return out('ok', { deep: 0, key: '', tell: '', good: true });
    const want = viewFor(id), turned = want === 'any' || (want === 'side' ? body.turn > 52 : body.turn < 60);
    if (!turned && !limbs.some((l) => l.moving)) {
      turnSince ||= now;
      if (now - turnSince > 900) return out('turn', { key: `turn_${want}`, tell: FIX[`turn_${want}`] });
    } else turnSince = 0;

    frames.push(body);
    while (now - frames[0].t > 9000) frames.shift();
    const angle = (r.open ? Math.max : Math.min)(...sides.map((s) => body.angles[r.joint + s]));

    if (r.hold) {
      const now_ = faultsNow(r.checks, body, 1, null);
      if (r.bend && angle > r.bend) now_.push('low');
      const bad = lasting(now_, now);
      if (!bad) held += dt;
      return out('ok', { angle, held: held / 1000, key: bad ?? '', tell: bad === 'low' ? 'Sit lower, until your knees make a square corner.' : FIX[bad] ?? '', good: !bad });
    }

    let event = null;
    const moving = limbs.some((l) => l.moving);
    for (const s of sides) {
      const rep = limbs[s].see(body.angles[r.joint + s], now);
      if (rep && rep.to - rep.from > 350) event = judge({ ...rep, s }, now) ?? event;
    }
    if (!limbs.some((l) => l.moving)) { start = { up: body.up, angles: { ...body.angles } }; }
    const rest = limbs[sides[0]].rest, deep = Math.max(0, Math.min(1, (angle - rest) / (goal - rest || 1)));
    const bad = moving ? lasting(faultsNow(r.checks, body, deep, start), now) : null;
    return out('ok', { angle, goal, deep, enough: (angle - goal) * dir >= -SLACK, event, key: bad ?? '', tell: FIX[bad] ?? '', good: !bad });
  }

  // Head towards the camera: the height of the shoulders over the hands, against the highest of the last 7 seconds, as the elbow angle that gives it. The first few centimetres are only settling (1.07).
  function readHeadOn(body, dt, now) {
    if (body.tilt < 35 || body.front[1] < 0.5) return;
    turnAvg = turnAvg === null ? body.turn : turnAvg + (body.turn - turnAvg) * (1 - Math.exp(-dt / 500));
    const was = headOn;
    headOn = turnAvg < (was ? 60 : 52);
    if (was !== headOn) { limbs = [swing(dir), swing(dir)]; letGo(); }
    if (!headOn) return;
    const hands = [0, 1].filter((s) => (flat[15 + s].visibility ?? 1) >= 0.5).map((s) => flat[15 + s].y);
    if (hands.length) {
      const low = Math.max(...hands);
      ground = ground ? ground + (low - ground) * (1 - Math.exp(-dt / (low > ground ? 300 : 4000))) : low; // a hand that is misread for a moment does not move the floor
    }
    if (!ground) return;
    const high = Math.max(0.02, ground - (flat[11].y + flat[12].y) / 2);
    // Both hands on the floor. Only then is the height learned: on the way down to the floor the shoulders are much higher.
    body.planted = [15, 16].every((i) => (flat[i].visibility ?? 1) >= 0.4 && flat[i].y < 1.02 && Math.abs(flat[i].y - ground) < (top || high) * 0.2);
    if (body.planted) {
      looseSince = 0;
      heights.push([now, high]);
      settledAt ||= now;
      while (now - heights[0][0] > 7000) heights.shift();
      const highest = Math.max(...heights.map((h) => h[1]));
      top = limbs[0].moving ? Math.max(top, highest) : highest; // never lowered in the middle of a push-up
    } else if (now - (looseSince ||= now) > 1500) letGo();
    if (!top || now - settledAt < 1000) return; // still getting into place
    body.headOn = true;
    Object.assign(body, { high, top });
    body.angles.elbow0 = body.angles.elbow1 = (2 * Math.asin(Math.min(0.966, (high / top) * 1.07)) * 180) / Math.PI;
    body.seen.elbow0 = body.seen.elbow1 = 1;
  }

  // A fault must stay for a moment, so one shaky look says nothing.
  function lasting(list, now) {
    for (const key in since) if (!list.includes(key)) delete since[key];
    for (const key of list) if (now - (since[key] ??= now) > 280) return key;
    return null;
  }

  function judge(rep, now) {
    // both arms or legs together are one rep; one after the other are two
    if (lastRep && Math.min(lastRep.to, rep.to) - Math.max(lastRep.from, rep.from) > 0.35 * Math.min(lastRep.to - lastRep.from, rep.to - rep.from)) {
      if (lastRep.s !== rep.s || now - lastRep.to < 250) return null;
    }
    lastRep = rep;
    const part = frames.filter((f) => f.t >= rep.from);
    if (part.length < 4 || (PLANTED.has(id) && feetMoved(part))) return null;
    if (headOn && part.filter((f) => f.planted).length < part.length * 0.5) return null; // the hands were moving, not the body
    if (headOn && part.at(-1).high - Math.min(...part.map((f) => f.high ?? 9)) < 0.1 * Math.max(...part.map((f) => f.top ?? 0))) return null; // stayed low, and never came up
    const far = Math.round(rep.far), full = (rep.far - goal) * dir >= -SLACK, notes = [], keys = []; // keys: the same faults, for the voice
    const begin = part[0];
    const seen = {};
    for (const f of part) {
      const deep = Math.max(0, Math.min(1, (f.angles[r.joint + rep.s] - rep.rest) / (goal - rep.rest || 1)));
      for (const key of faultsNow(r.checks, f, deep, begin)) seen[key] = (seen[key] ?? 0) + 1;
    }
    if (!full) notes.push(r.open ? `Not full. Your ${r.joint} opened to ${far}°, go past ${goal}°.` : `Not full. Your ${r.joint} bent to ${far}°, go below ${goal}°.`);
    for (const key in seen) if (seen[key] >= Math.max(3, part.length * 0.18)) { notes.push(FIX[key]); keys.push(key); total.faults[key] = (total.faults[key] ?? 0) + 1; }
    if (r.checks.includes('even')) {
      const clear = part.filter((f) => f.facing && f.seen[r.joint + 0] > 0.6 && f.seen[r.joint + 1] > 0.6);
      if (clear.length > part.length * 0.8) {
        const [l, right] = [0, 1].map((s) => span(clear.map((f) => f.angles[r.joint + s])));
        if (Math.abs(l - right) > 35) { notes.push(`Uneven. Your ${l < right ? 'left' : 'right'} ${LEG.has(r.joint) ? 'leg' : 'arm'} moves less.`); keys.push('even'); total.faults.even = (total.faults.even ?? 0) + 1; }
      }
    }
    if (rep.to - rep.from < 700 && !['march', 'high_knees', 'butt_kicks', 'mountain_climber', 'jumping_jack', 'jump_squat', 'kb_swing'].includes(id)) { notes.push('Too fast. Slow down.'); keys.push('fast'); }
    full ? total.good++ : total.short++;
    return { type: 'rep', n: total.good, full, far, goal, notes, keys, clean: !notes.length, seconds: (rep.to - rep.from) / 1000 };
  }

  return { feed, total, rule: r };
}
