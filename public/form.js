// Counts reps and judges form from body points. Plain geometry: no AI, no network, no camera code.
// Points are the 33 landmarks of MediaPipe Pose, x and y from 0 to 1.

const JOINTS = { shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27 }; // left side; right is one more

// joint: the angle that opens and closes in one rep. deep: how far it must close (degrees).
export const EXERCISES = {
  squat: { joint: ['hip', 'knee', 'ankle'], need: ['shoulder', 'hip', 'knee', 'ankle'], lying: false, deep: 105, lower: 'lower_squat', checks: ['chest'] },
  push_up: { joint: ['shoulder', 'elbow', 'wrist'], need: ['shoulder', 'elbow', 'wrist', 'hip', 'knee'], lying: true, deep: 105, lower: 'lower_push', checks: ['hips'] },
  knee_push_up: { joint: ['shoulder', 'elbow', 'wrist'], need: ['shoulder', 'elbow', 'wrist', 'hip', 'knee'], lying: true, deep: 105, lower: 'lower_push', checks: ['hips'] },
};

const LIMITS = {
  seen: 0.5,          // how sure the tracker must be of a joint
  sideways: 0.55,     // shoulder width against back length; more means facing the camera
  lean: 55,           // squat: back this far from upright is too much
  bend: 153,          // push-up: shoulder, hip and knee should be close to one line (180)
  faultMs: 250,       // a fault must last this long, so one shaky frame says nothing
  minRepMs: 450,      // faster than this is the tracker jumping, not a rep
  lostMs: 800,        // how long the body may vanish before a rep is dropped
};

const angle = (a, b, c) => {
  const d = Math.abs(Math.atan2(a.y - b.y, a.x - b.x) - Math.atan2(c.y - b.y, c.x - b.x)) * (180 / Math.PI);
  return d > 180 ? 360 - d : d;
};

export function createCoach(name, { target = 10 } = {}) {
  const ex = EXERCISES[name];
  if (!ex) throw new Error(`Unknown exercise ${name}`);
  const smooth = {}, since = {}, saidAt = {};
  const total = { count: 0, clean: 0, shallow: 0, faults: {}, bestDepth: 180 };
  let side = 0, sure = [0, 0], last = 0, readyAt = 0, wasReady = false, lastMove = 0, lostAt = 0;
  let top = 0, rep = null, done = false, events = [];

  const ease = (key, value, dt, tau = 70) => (smooth[key] = smooth[key] === undefined ? value : smooth[key] + (value - smooth[key]) * (1 - Math.exp(-dt / tau)));
  const lasting = (key, on, now, ms) => {
    if (!on) { delete since[key]; return false; }
    return now - (since[key] ??= now) >= ms;
  };
  const say = (key, now, gap) => {
    if (now - (saidAt[key] ?? -Infinity) < gap) return;
    saidAt[key] = now;
    events.push({ type: 'say', key });
  };
  const fault = (key, now) => {
    if (rep) {
      if (rep.faults.has(key)) return;
      rep.faults.add(key);
      total.faults[key] = (total.faults[key] ?? 0) + 1;
    }
    say(key, now, 3500);
  };
  const forget = () => { for (const key in smooth) delete smooth[key]; rep = null; };

  // Returns what to show and what to say for this moment.
  function feed(points, width, height, now) {
    events = [];
    const dt = last ? Math.min(now - last, 500) : 33;
    last = now;
    const out = (status, more = {}) => ({ status, side, count: total.count, done, events, ...more });
    if (done) return out('done');

    const at = (joint, s = side) => {
      const p = points[JOINTS[joint] + s];
      return { x: p.x * width, y: p.y * height, inside: p.x > -0.02 && p.x < 1.02 && p.y > -0.02 && p.y < 1.02, sure: p.visibility ?? 1 };
    };

    let hidden = !points;
    if (points) {
      sure = sure.map((v, s) => v + (ex.need.reduce((sum, j) => sum + at(j, s).sure, 0) / ex.need.length - v) * 0.15);
      if (!rep && sure[1 - side] > sure[side] + 0.05) { side = 1 - side; for (const key in smooth) delete smooth[key]; }
      hidden = ex.need.some((j) => at(j).sure < LIMITS.seen || !at(j).inside);
    }
    if (hidden) {
      lostAt ||= now;
      if (now - lostAt > LIMITS.lostMs) { forget(); readyAt = 0; delete since.settle; }
      if (lasting('hidden', true, now, 1500)) say('step_back', now, 7000);
      return out('hidden');
    }
    lostAt = 0;
    delete since.hidden;

    const p = Object.fromEntries(Object.keys(JOINTS).map((j) => [j, at(j)]));
    const other = at('shoulder', 1 - side);
    const back = Math.hypot(p.shoulder.x - p.hip.x, p.shoulder.y - p.hip.y);
    const lean = ease('lean', Math.atan2(Math.abs(p.shoulder.x - p.hip.x), p.hip.y - p.shoulder.y) * (180 / Math.PI), dt);
    const across = ease('across', Math.abs(p.shoulder.x - other.x) / (back || 1), dt, 300);
    const main = ease('main', angle(...ex.joint.map((j) => p[j])), dt);

    if (!rep && across > LIMITS.sideways) {
      readyAt = 0;
      delete since.settle;
      if (lasting('turn', true, now, 1500)) say('turn_side', now, 7000);
      return out('turn', { angle: main });
    }
    delete since.turn;

    if (!rep && (ex.lying ? lean < 50 : lean > 60)) {
      readyAt = 0;
      delete since.settle;
      if (lasting('posture', true, now, 2500)) say(ex.lying ? 'get_down' : 'stand_up', now, 9000);
      return out('posture', { angle: main });
    }
    delete since.posture;

    // The straight position differs a little for every body and camera angle, so learn it.
    if (main > 135) top = Math.max(main, top - dt * 0.002);
    const up = Math.min(155, Math.max(135, top - 15)), start = up - 12;

    if (!readyAt) {
      // in place for a moment, then the first straight position starts the set: no need to hold still
      if (!lasting('settle', true, now, 600) || main < up) return out('settle', { angle: main });
      readyAt = lastMove = now;
      delete since.settle;
      if (!wasReady) { wasReady = true; say('start', now, 0); }
    }

    if (ex.checks.includes('chest') && rep && lasting('chest', lean > LIMITS.lean, now, LIMITS.faultMs)) fault('chest_up', now);
    if (ex.checks.includes('hips')) {
      const bend = ease('bend', angle(p.shoulder, p.hip, p.knee), dt);
      const f = (p.hip.x - p.shoulder.x) / (p.knee.x - p.shoulder.x || 1);
      const drop = p.hip.y - (p.shoulder.y + (p.knee.y - p.shoulder.y) * f); // more than 0: below the line
      if (lasting('hips', bend < LIMITS.bend, now, LIMITS.faultMs)) fault(drop > 0 ? 'hips_up' : 'hips_down', now);
    }

    if (!rep && main < start) rep = { from: now, low: main, told: false, faults: new Set() };
    else if (rep) {
      if (main < rep.low) rep.low = main;
      if (!rep.told && rep.low > ex.deep && main > rep.low + 12) { rep.told = true; say(ex.lower, now, 2500); }
      if (main >= up) {
        const { from, low, faults } = rep;
        rep = null;
        if (now - from >= LIMITS.minRepMs) {
          lastMove = now;
          if (low <= ex.deep) {
            total.count++;
            if (!faults.size) total.clean++;
            total.bestDepth = Math.min(total.bestDepth, low);
            done = total.count >= target;
            events.push({ type: 'rep', n: total.count, clean: !faults.size, done });
          } else {
            total.shallow++;
            events.push({ type: 'half' });
          }
        }
      }
    }
    if (!rep && now - lastMove > 7000) { lastMove = now; say('keep_going', now, 0); }

    return out('ok', { angle: main, depth: Math.min(1, Math.max(0, (top - main) / (top - ex.deep || 1))) });
  }

  return { feed, total, target };
}
