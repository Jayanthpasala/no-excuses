// Walk, run, cycle, or a mix: turns GPS points and the shaking of the phone into distance, time and parts.
// Plain rules, no screen, so they can be tested. Distance is never guessed: where GPS was missing, nothing is added.
import { change, dayKey, goalOf, habitsOn, isOn, load, setDone, stateOn, strokeOf, strokes, words } from './habits.js';
import { changePlan, loadPlan } from './plan.js';

export const KINDS = { walk: 'Walk', run: 'Run', cycle: 'Cycle' };
export const MODES = { ...KINDS, mix: 'Mix' };
const TOO_FAST = 14; // metres a second, 50 km/h: that is a car, a bus or a train
const LOST = 20_000, WEAK = 40; // GPS silent for 20 seconds, or unsure by more than 40 metres
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

export const newOuting = (mode, now, goal = null) => ({ v: 1, mode, goal, start: now, seen: now, metres: 0, moving: 0, parts: [], route: [], splits: [], gaps: 0, lost: 0, rested: 0, paused: 0, half: false, reached: false, bad: 0, speed: 0 });

// ---- The shaking of the phone ----
// samples: [milliseconds, strength of the movement] for the last few seconds. Steps come back as a steady beat; a bicycle does not have one.
export function rhythmOf(samples) {
  if (samples.length < 60) return null;
  const span = samples.at(-1)[0] - samples[0][0], n = samples.length, each = span / (n - 1), mean = samples.reduce((s, [, m]) => s + m, 0) / n, wave = samples.map(([, m]) => m - mean), power = wave.reduce((s, x) => s + x * x, 0) / n;
  if (span < 2500 || each > 60) return null;
  const strength = Math.sqrt(power), like = [];
  for (let lag = Math.round(280 / each); lag <= Math.round(800 / each); lag++) {
    let sum = 0;
    for (let i = lag; i < n; i++) sum += wave[i] * wave[i - lag];
    like.push([lag, power ? sum / (n - lag) / power : 0]);
  }
  const best = Math.max(...like.map(([, r]) => r));
  // two steps look alike as well, so the shortest beat that is nearly as good is the step
  const at = like.findIndex(([, r], i) => r >= best * 0.85 && r >= (like[i + 1]?.[1] ?? -1) && r >= (like[i - 1]?.[1] ?? -1));
  return { steps: 1000 / (like[Math.max(0, at)][0] * each), strength, sure: best };
}

// speed in metres a second; beat from rhythmOf, or nothing when the phone has no movement sensor.
export function kindOf(speed, beat, last = 'walk') {
  if (speed > 6.2) return 'cycle'; // 22 km/h
  if (!beat) return speed < 2 ? 'walk' : speed < 3.6 ? 'run' : 'cycle';
  if (beat.sure < 0.45 || beat.strength < 0.9) return speed > 1.9 ? 'cycle' : last;
  return speed > 2.4 || (speed > 1.7 && (beat.strength > 4.5 || beat.steps > 2.45)) ? 'run' : 'walk';
}

// ---- One GPS point ----
// Returns what just happened, for the coach: { km, faster }, { half }, { goal }, { kind }, { back }, { car }
export function feed(o, { lat, lon, acc, speed, t }, beat) {
  const news = [];
  if (o.paused || t <= o.seen - 1000) return news;
  if (!(acc <= WEAK)) { o.weak = true; return news; }
  o.weak = false;
  o.at0 ??= [lat, lon];
  const x = (lon - o.at0[1]) * Math.cos((o.at0[0] * Math.PI) / 180) * 111320, y = (lat - o.at0[0]) * 110574;
  const begin = () => { o.now = { x, y, sure: acc * acc, t }; o.from = { x, y, t }; o.route.push([Math.round(x), Math.round(y), null]); o.seen = t; o.bad = 0; }; // null: a new line starts here
  if (!o.now) { begin(); return news; }
  const wait = t - o.now.t;
  if (wait <= 0) return news;
  if (wait > LOST) { o.gaps++; o.lost += wait; begin(); return [{ back: true }]; }
  const far = Math.hypot(x - o.now.x, y - o.now.y);
  if (far > (TOO_FAST * 3 * wait) / 1000 + acc) { // a jump no person makes
    if (++o.bad > 3) begin();
    return news;
  }
  o.bad = 0;
  o.seen = t;
  // Each point pulls the line only as much as it can be trusted, so a shaky signal does not become extra metres.
  const p = o.now;
  p.sure += (wait / 1000) * Math.max(2, o.speed) ** 2;
  const pull = p.sure / (p.sure + acc * acc);
  Object.assign(p, { x: p.x + pull * (x - p.x), y: p.y + pull * (y - p.y), sure: (1 - pull) * p.sure, t });
  const step = Math.hypot(p.x - o.from.x, p.y - o.from.y), took = t - o.from.t;
  if (step < clamp(acc * 0.6, 4, 15) || (speed >= 0 && speed < 0.3 && step < 25)) { if (took > 8000) o.speed *= 0.5; return news; }
  const v = step / (took / 1000);
  o.from = { x: p.x, y: p.y, t };
  if (Math.max(v, speed ?? 0) > TOO_FAST) { o.speed = TOO_FAST; o.fast = (o.fast ?? 0) + took; o.route.push([Math.round(p.x), Math.round(p.y), null]); return [{ car: true }]; }
  const went = Math.min(took, (step / 0.5) * 1000); // standing at a crossing is not moving time
  o.speed += (v - o.speed) * clamp(took / 6000, 0.2, 1);
  o.metres += step;
  o.moving += went;
  const was = o.parts.at(-1)?.kind, kind = o.mode === 'mix' ? sort(o, step, went, beat) : single(o, step, went);
  o.route.push([Math.round(p.x), Math.round(p.y), kind]);
  if (kind !== was && was) news.push({ kind });
  const km = Math.floor(o.metres / 1000);
  if (km > o.splits.length) {
    const took1 = o.moving - o.splits.reduce((a, b) => a + b, 0), before = o.splits.at(-1);
    o.splits.push(took1);
    news.push({ km, change: !before ? '' : took1 < before * 0.95 ? 'faster' : took1 > before * 1.12 ? 'slower' : '' });
  }
  return [...news, ...reach(o)];
}
export function reach(o) {
  if (!o.goal || o.reached) return [];
  const done = o.goal.km ? o.metres / 1000 / o.goal.km : o.moving / 60_000 / o.goal.minutes;
  if (done >= 1) { o.half = o.reached = true; return [{ goal: true }]; }
  if (done >= 0.5 && !o.half) { o.half = true; return [{ half: true }]; }
  return [];
}
function single(o, step, went) { const part = o.parts[0] ?? (o.parts[0] = { kind: o.mode, metres: 0, ms: 0 }); part.metres += step; part.ms += went; return o.mode; }

// A mix: another kind counts only after it goes on for 20 seconds, and then from the moment it began.
function sort(o, step, went, beat) {
  let part = o.parts.at(-1);
  const like = kindOf(o.speed, beat, part?.kind);
  if (!part) o.parts.push((part = { kind: like, metres: 0, ms: 0 }));
  part.metres += step;
  part.ms += went;
  if (like === part.kind) { o.maybe = null; return part.kind; }
  if (o.maybe?.kind !== like) o.maybe = { kind: like, metres: 0, ms: 0, points: 0 };
  const m = o.maybe;
  m.metres += step; m.ms += went; m.points++;
  if (m.ms < 20_000 || m.metres < 25) return part.kind;
  part.metres -= m.metres;
  part.ms -= m.ms;
  if (part.ms < 15_000) o.parts.pop(); // it was this kind from the start
  for (const r of o.route.slice(1 - m.points)) if (r[2]) r[2] = like;
  if (o.parts.at(-1)?.kind === like) { o.parts.at(-1).metres += m.metres; o.parts.at(-1).ms += m.ms; } else o.parts.push({ kind: like, metres: m.metres, ms: m.ms });
  o.maybe = null;
  return like;
}

export function pause(o, now) { o.paused ||= now; }
export function carryOn(o, now) { if (!o.paused) return; o.rested += now - o.paused; o.paused = 0; o.now = o.from = null; o.speed = 0; o.seen = now; }
export const silent = (o, now) => !o.paused && now - o.seen > LOST;
export const still = (o, now) => !o.paused && !!o.from && now - o.from.t > 10_000;

// ---- Words ----
export const kmText = (metres) => (metres / 1000).toFixed(metres < 99_950 ? 2 : 1);
export const clockText = (ms) => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`; };
// Walkers and runners think in minutes for a kilometre, cyclists in kilometres an hour.
export function paceText(kind, metres, ms) {
  if (metres < 50 || ms < 10_000) return ['', kind === 'cycle' ? 'km/h' : 'min for 1 km'];
  return kind === 'cycle' ? [((metres / ms) * 3600).toFixed(1), 'km/h'] : [clockText((ms / metres) * 1000), 'min for 1 km'];
}

// ---- The end: what is worth keeping ----
export function finish(o) {
  const parts = [];
  for (const p of o.parts) { const last = parts.at(-1); if (last && (last.kind === p.kind || p.ms < 40_000)) { last.metres += p.metres; last.ms += p.ms; } else parts.push({ ...p }); }
  if (parts.length > 1 && parts[0].ms < 40_000) { const [first] = parts.splice(0, 1); parts[0].metres += first.metres; parts[0].ms += first.ms; }
  const began = new Date(o.start);
  return { id: `o${o.start}`, day: dayKey(began), at: `${String(began.getHours()).padStart(2, '0')}:${String(began.getMinutes()).padStart(2, '0')}`, mode: o.mode, metres: Math.round(o.metres), seconds: Math.round(o.moving / 1000), parts: parts.map((p) => [p.kind, Math.round(p.metres), Math.round(p.ms / 1000)]), splits: o.splits.map((s) => Math.round(s / 1000)), ...(o.gaps && { gaps: [o.gaps, Math.round(o.lost / 1000)] }) };
}
export const worth = (rec) => rec.metres >= 50 && rec.seconds >= 30;
// The route as a shape in metres from where it began: no place, no address. Never more than 300 points.
export function shapeOf(route) {
  const every = Math.ceil(route.length / 300);
  return route.filter((r, i) => i % every === 0 || !r[2] || !route[i + 1]?.[2] || r[2] !== route[i + 1][2]);
}

// ---- Keeping it: in the exercise plan, so it goes along to the account. The shape stays on this phone. ----
const HABIT = { walk: /\bwalk/i, run: /\b(run|running|jog|jogging)\b/i, cycle: /\b(cycl\w*|bike|biking|bicycle)\b/i };
export const kindOfHabit = (h) => Object.keys(HABIT).find((k) => HABIT[k].test(h.name));

// Where "Walk, 30 minutes" starts, with what is still left of it.
export function goLink(h, done = 0) {
  const kind = kindOfHabit(h), left = Math.round((h.amount - done * strokeOf(h.amount)) * (h.unit === 'hour' ? 60 : 1));
  return kind && `/move.html#${kind}${['minute', 'hour'].includes(h.unit) && left > 0 && left < 1000 ? `:${left}m` : ''}`;
}
export const GO = { walk: 'Start walking', run: 'Start running', cycle: 'Start cycling' };
// "ran 2.10 km in 14 minutes"
export const sumText = (sum) => Object.entries({ walk: 'walked', run: 'ran', cycle: 'cycled' }).flatMap(([k, did]) => (sum[k]?.[0] >= 50 ? [`${did} ${kmText(sum[k][0])} km in ${words(Math.max(1, Math.round(sum[k][1] / 60)), 'minute')}`] : [])).join(', ');

// Marks the habits this outing belongs to. Returns [id, strokes] for each, so it can be taken back.
function mark(rec, store) {
  const marks = [];
  change((b) => {
    for (const h of b.habits) {
      const kind = kindOfHabit(h), seconds = rec.parts.filter(([k]) => k === kind).reduce((n, [, , s]) => n + s, 0);
      if (!kind || !isOn(h, rec.day) || seconds < 300) continue;
      const amount = { minute: seconds / 60, hour: seconds / 3600, time: 1 }[h.unit], was = strokes(b, h, rec.day), goal = goalOf(h);
      if (!amount) continue;
      const now = Math.min(goal, was + Math.max(h.unit === 'time' ? 1 : 0, Math.round(amount / strokeOf(h.amount))));
      if (now > was) { (b.log[rec.day] ??= {})[h.id] = [now, goal]; marks.push([h.id, now - was]); }
    }
  }, store);
  return marks;
}
function unmark(rec, store) {
  change((b) => {
    for (const [id, by] of rec.marks ?? []) {
      const h = b.habits.find((x) => x.id === id), did = b.log[rec.day], n = h && did?.[id] ? did[id][0] - by : 0;
      if (n > 0) did[id][0] = n; else if (did) { delete did[id]; if (!Object.keys(did).length) delete b.log[rec.day]; }
    }
  }, store);
}
// Ten minutes or more is one set of the "Exercise" habit, like a set in front of the camera.
function exercise(rec, store) {
  if (rec.seconds < 600) return [];
  const b = load(store), h = habitsOn(b, rec.day).find((x) => x.kind === 'exercise');
  return h && stateOn(b, h, rec.day, rec.day) !== 'full' && setDone(store, rec.day) ? [[h.id, 1]] : [];
}
export function keepOuting(rec, store = localStorage) {
  const kept = { ...rec, marks: [...mark(rec, store), ...exercise(rec, store)] };
  changePlan((p) => { p.outings[rec.id] = kept; }, rec.day, store);
  return kept;
}
export function dropOuting(id, today = dayKey(), store = localStorage) {
  const rec = loadPlan(today, store)?.outings[id];
  if (!rec) return;
  unmark(rec, store);
  changePlan((p) => { delete p.outings[id]; }, today, store);
  const all = shapes(store);
  delete all[id];
  store.setItem('routes', JSON.stringify(all));
}
// The app took a run for a ride: the person knows better.
export function setPart(id, i, kind, today = dayKey(), store = localStorage) {
  const rec = loadPlan(today, store)?.outings[id];
  if (!rec?.parts[i] || !KINDS[kind]) return rec;
  unmark(rec, store);
  return keepOuting({ ...rec, parts: rec.parts.map((p, n) => (n === i ? [kind, p[1], p[2]] : p)) }, store);
}
export const shapes = (store = localStorage) => { try { return JSON.parse(store.getItem('routes')) ?? {}; } catch { return {}; } };
export function keepShape(id, route, store = localStorage) {
  const all = { ...shapes(store), [id]: shapeOf(route) }, last = Object.keys(all).sort().slice(-30);
  store.setItem('routes', JSON.stringify(Object.fromEntries(last.map((k) => [k, all[k]]))));
}
export const markText = (rec, book) => (rec.marks ?? []).flatMap(([id]) => { const h = book.habits.find((x) => x.id === id); return h ? [`${h.name}: ${h.unit === 'time' ? 'done' : `${strokes(book, h, rec.day) * strokeOf(h.amount)} of ${words(h.amount, h.unit)}`}`] : []; });
