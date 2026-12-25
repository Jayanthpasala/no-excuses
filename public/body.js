// Turns the 33 body points of one moment into facts: posture, which way the body faces, joint angles, where each hand is.
// Uses the tracker's 3D points (metres, y down, z towards the camera is negative), so it works from the front and the side.
// Plain geometry: no AI, no network. "left" and "right" are the person's own.
export const P = { nose: 0, shoulder: [11, 12], elbow: [13, 14], wrist: [15, 16], hip: [23, 24], knee: [25, 26], ankle: [27, 28], heel: [29, 30], toe: [31, 32] };
export const JOINTS = { knee: ['hip', 'knee', 'ankle'], hip: ['shoulder', 'hip', 'knee'], elbow: ['shoulder', 'elbow', 'wrist'], shoulder: ['hip', 'shoulder', 'elbow'] };
export const SIDES = ['left', 'right'];
const SEEN = 0.5;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(...a) || 1e-6;
const unit = (a) => { const l = len(a); return [a[0] / l, a[1] / l, a[2] / l]; };
const deg = (x) => (Math.acos(Math.max(-1, Math.min(1, x))) * 180) / Math.PI;
export const bend = (a, b, c) => deg(dot(unit(sub(a, b)), unit(sub(c, b))));

// world: 33 of { x, y, z }, image: 33 of { x, y, visibility } with x and y from 0 to 1, shape: picture width / height
export function readBody(world, image, shape = 1) {
  const flat = (name, s) => [image[P[name][s]].x * shape, image[P[name][s]].y, 0];
  const w = world.map((p) => [p.x, p.y, p.z]);
  const sure = image.map((p) => (p.x > -0.03 && p.x < 1.03 && p.y > -0.03 && p.y < 1.03 ? p.visibility ?? 1 : 0));
  const at = (name, s) => w[P[name][s]];
  const sureOf = (name, s) => sure[P[name][s]];
  const shoulders = mid(at('shoulder', 0), at('shoulder', 1)), hips = mid(at('hip', 0), at('hip', 1));
  const spine = sub(shoulders, hips), long = Math.max(len(spine), 0.3), up = unit(spine);
  const across = unit(sub(at('shoulder', 0), at('shoulder', 1))); // towards the person's left
  const front = unit(cross(across, up)); // out of the chest

  const angles = {}, seen = {};
  for (const [joint, parts] of Object.entries(JOINTS)) for (const s of [0, 1]) {
    // Measured against exact 3D figures: the tracker's depth makes bent limbs look straighter than they are,
    // so the smaller of the two readings is nearer the truth. For the shoulder the flat one is.
    const inPicture = bend(...parts.map((n) => flat(n, s)));
    angles[joint + s] = joint === 'shoulder' ? inPicture : Math.min(inPicture, bend(...parts.map((n) => at(n, s))));
    seen[joint + s] = Math.min(...parts.map((n) => sureOf(n, s)));
  }
  const tilt = deg(-up[1]); // 0 upright, 90 lying, more than 90 head down
  const legsSeen = Math.max(seen.knee0, seen.knee1) >= SEEN;

  const hands = [0, 1].map((s) => {
    const d = sub(at('wrist', s), shoulders), out = dot(d, across) * (s ? -1 : 1) / long;
    return { high: dot(d, up) / long, ahead: dot(d, front) / long, out, level: (hips[1] - at('wrist', s)[1]) / long, seen: sureOf('wrist', s) >= SEEN };
  });

  const view = viewOf(front);
  // more than 0: the hips are on the chest side of the line from shoulders to knees
  const sag = dot(front, sub(hips, mid(shoulders, mid(at('knee', 0), at('knee', 1)))));
  const kneeGap = dot(sub(at('knee', 0), at('knee', 1)), across) / Math.max(0.08, dot(sub(at('ankle', 0), at('ankle', 1)), across));
  // 0: chest (or back) to the camera, 90: side on. Lying down it is the length of the body that matters.
  const turn = tilt > 50 ? 90 - (Math.asin(Math.min(1, Math.abs(up[2]))) * 180) / Math.PI : (Math.atan2(Math.abs(front[0]), Math.abs(front[2])) * 180) / Math.PI;
  return { angles, seen, turn, sag, kneeGap, facing: turn < 25, tilt, chestUp: -front[1], hands, up, front, legsSeen, trunkSeen: Math.min(sureOf('shoulder', 0), sureOf('shoulder', 1)) >= SEEN, view, posture: postureOf(tilt, front, angles, legsSeen) };
}

// Which side the camera sees.
function viewOf(front) {
  const side = Math.hypot(front[0], front[2]) < 0.35 ? null : (Math.atan2(front[0], -front[2]) * 180) / Math.PI; // 0: chest to the camera
  if (side === null) return 'above or below';
  if (Math.abs(side) < 35) return 'facing the camera';
  if (Math.abs(side) > 145) return 'back to the camera';
  const half = Math.abs(side) < 65 || Math.abs(side) > 115;
  return `${half ? 'turned, ' : ''}${side > 0 ? 'right' : 'left'} side to the camera`;
}

function postureOf(tilt, front, a, legsSeen) {
  if (tilt > 60 && front[1] > 0.45) return tilt > 60 && legsSeen && Math.min(a.hip0, a.hip1) < 125 ? 'bent over' : 'face down';
  if (tilt > 60 && front[1] < -0.45) return 'on the back';
  if (tilt > 60) return 'on the side';
  if (!legsSeen) return 'upper body only';
  const knee = Math.min(a.knee0, a.knee1), hip = Math.min(a.hip0, a.hip1);
  if (tilt > 35 && knee > 125) return 'bent forward';
  if (knee < 125 && hip < 130) return 'knees bent';
  return 'standing';
}

export function handPlace({ high, ahead, out, seen }, posture) {
  if (!seen) return 'not in view';
  const reach = Math.hypot(ahead, out);
  if (posture === 'face down' && ahead > 0.45) return 'on the floor, under the shoulder';
  if (high > 0.62) return 'above the head';
  if (high > 0.2) return 'at head height';
  if (high > -0.35) {
    if (ahead > 0.65 && ahead > out) return 'stretched out in front';
    if (out > 0.75) return 'stretched out to the side';
    return high > -0.12 ? 'at the shoulder' : 'at the chest';
  }
  if (high > -0.72) return ahead > 0.5 ? 'in front of the belly' : 'at the waist';
  return reach > 0.75 ? 'low, away from the body' : high > -1.25 ? 'down by the hip' : 'low, by the knees';
}
