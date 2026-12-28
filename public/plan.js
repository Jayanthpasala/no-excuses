// Which day an exercise belongs to (push, pull, legs...), and which exercises a day gets. Plain rules, no screen.
import { CHECKED } from './checked.js';
import { WORKS } from './muscles.js';

export const DAYS = {
  push: { name: 'Push', say: 'Chest, shoulders and back of arms', paint: ['chest', 'shoulders', 'triceps'] },
  pull: { name: 'Pull', say: 'Back and front of arms', paint: ['lats', 'upperback', 'traps', 'rear', 'biceps', 'lowback'] },
  legs: { name: 'Legs', say: 'Thighs, glutes and calves', paint: ['quads', 'hams', 'glutes', 'calves', 'inner'] },
  upper: { name: 'Upper body', say: 'Chest, back, shoulders and arms', paint: ['chest', 'shoulders', 'triceps', 'lats', 'upperback', 'traps', 'rear', 'biceps', 'forearms'] },
  whole: { name: 'Whole body', say: 'A little of everything', paint: ['quads', 'glutes', 'hams', 'chest', 'lats', 'upperback', 'shoulders', 'abs'] },
  core: { name: 'Belly', say: 'Belly, sides and lower back', paint: ['abs', 'sides', 'lowback', 'hipflex'] },
  cardio: { name: 'Cardio', say: 'Heart and breath', paint: ['quads', 'calves', 'hipflex', 'glutes'] },
  stretch: { name: 'Stretch', say: 'Loosen up', paint: ['hams', 'hipflex', 'calves', 'lowback', 'chest'] },
  rest: { name: 'Rest', say: 'Muscles grow today', paint: [] },
};
// What the coach suggests when the person picks the days but leaves the training to the coach: by the number of days.
const SPLIT = [[], ['whole'], ['whole', 'whole'], ['whole', 'whole', 'whole'], ['upper', 'legs', 'upper', 'legs'], ['push', 'pull', 'legs', 'upper', 'legs'], ['push', 'pull', 'legs', 'push', 'pull', 'legs'], ['push', 'pull', 'legs', 'stretch', 'push', 'pull', 'legs']];

const PUSH = ['chest', 'shoulders', 'triceps'], LEGS = ['quads', 'hams', 'glutes', 'calves', 'inner'];
export function dayOf(m) {
  if (m.pattern === 'mobility') return 'stretch';
  if (m.pattern === 'conditioning') return 'cardio';
  if (m.group === 'Core') return 'core';
  const first = WORKS[m.id].main[0];
  if (LEGS.includes(first) || ['knee', 'hip'].includes(m.pattern)) return 'legs';
  return PUSH.includes(first) ? 'push' : 'pull';
}

// The muscles each day should cover, most important first.
const COVER = {
  push: ['chest', 'shoulders', 'triceps', 'chest', 'shoulders'], pull: ['lats upperback', 'rear upperback', 'biceps', 'lowback traps', 'lats'],
  legs: ['quads', 'hams', 'glutes', 'calves', 'quads'], upper: ['chest', 'lats upperback', 'shoulders', 'biceps', 'triceps'],
  whole: ['quads', 'chest', 'lats upperback lowback', 'hams glutes', 'abs'], core: ['abs', 'sides', 'lowback', 'abs', 'hipflex'],
  cardio: ['quads', 'calves', 'hipflex', 'glutes', 'abs'], stretch: ['hams', 'hipflex', 'lowback', 'chest', 'calves'],
};
const FROM = { upper: ['push', 'pull'], whole: ['push', 'pull', 'legs', 'core'] };
const AROUND = ['wall', 'chair', 'stairs']; // what every home has

const bare = (m) => !m.gear.length && !m.anyGear.length;
export const canDo = (m, { place, gear = [] }) => (place === 'gym' ? m.places.includes('gym') || bare(m) : m.places.includes('home')) && (place === 'gym' || (m.gear.every((g) => AROUND.includes(g) || gear.includes(g)) && (!m.anyGear.length || m.anyGear.some((g) => AROUND.includes(g) || gear.includes(g)))));

// Where a day happens. In a mixed week each day has its own place, and it is at home until the person says gym.
export const placeOn = (p, day) => (p.place === 'mix' ? p.where[day] || 'home' : p.place || 'home');
export const thatDay = (p, day) => ({ ...p, place: placeOn(p, day) });

// turn: changes the pick, so two push days in a week are not the same.
export function exercisesFor(kind, moves, { place = 'home', gear = [], level = 1, count = 4, turn = 0 } = {}) {
  if (kind === 'rest') return [];
  const all = moves.filter((m) => (FROM[kind] ?? [kind]).includes(dayOf(m)) && canDo(m, { place, gear }));
  const near = (m) => Math.abs(m.level - level) + (place === 'gym' && bare(m) ? 2 : 0) + (CHECKED.has(m.id) ? 0 : 0.5); // in a gym, use the gym. Of two alike, the one the camera can check
  const out = [];
  const take = (list) => {
    const free = list.filter((m) => !out.includes(m)), best = Math.min(...free.map(near)), top = free.filter((m) => near(m) === best);
    if (top.length) out.push(top[turn % top.length]);
  };
  for (const muscles of COVER[kind]) if (out.length < count) take(all.filter((m) => muscles.split(' ').includes(WORKS[m.id].main[0])));
  while (out.length < Math.min(count, all.length)) take(all);
  // Pulling needs something to pull. With nothing at home, the rest of the back day comes from back and belly work.
  if (out.length < count && kind === 'pull') { const more = moves.filter((m) => dayOf(m) === 'core' && canDo(m, { place, gear })).sort((a, b) => WORKS[b.id].main.includes('lowback') - WORKS[a.id].main.includes('lowback') || near(a) - near(b)); out.push(...more.slice(0, count - out.length)); }
  return out.map((m) => m.id);
}

// How much of one exercise makes a set. The coach counts to the same number.
export const setOf = (m) => {
  if (m.hold && m.id !== 'jumping_jack') return { seconds: 30 };
  if (dayOf(m) === 'stretch' || (dayOf(m) === 'cardio' && !CHECKED.has(m.id))) return { seconds: 30 };
  return { goal: m.perSide || m.id === 'jumping_jack' ? 20 : 10 };
};
export const amountOf = (m) => { const { seconds, goal } = setOf(m); return seconds ? `${seconds} seconds` : m.perSide ? '10 each side' : `${goal} times`; };

// ---- The person's own week, kept on this device. Day 0 is Monday. ----
// It starts empty. Days are never filled in for the person; "set" says they chose them. A time is optional.
// place: home, gym or mix; where: for a mix, home or gym for each day.
const KEY = 'plan';
export const weekdayOf = (key) => (new Date(`${key}T00:00Z`).getUTCDay() + 6) % 7;
export const freshPlan = (today) => ({ v: 1, from: today, days: Array(7).fill('rest'), times: Array(7).fill(''), set: false, place: '', where: Array(7).fill(''), gear: [], level: 0, own: {}, done: {}, small: {}, tips: {}, outings: {} });

export function loadPlan(today, store = localStorage) {
  const text = store.getItem(KEY);
  if (!text) return null;
  try {
    const p = JSON.parse(text);
    if (p?.v === 1 && p.days?.length === 7 && p.days.every((k) => DAYS[k])) {
      // A week from before people set their own times: what was done is kept, the week itself is asked again.
      return p.set ? { ...freshPlan(today), ...p } : { ...freshPlan(today), gear: p.gear ?? [], done: p.done ?? {}, small: p.small ?? {}, tips: p.tips ?? {}, outings: p.outings ?? {} };
    }
  } catch { /* kept below */ }
  store.setItem(`${KEY}.broken`, text); // never throw away what we cannot read
  return null;
}

// Reads the newest copy first, so two open pages do not overwrite each other.
export function changePlan(fn, today, store = localStorage) {
  const p = loadPlan(today, store) ?? freshPlan(today), out = fn(p);
  store.setItem(KEY, JSON.stringify(p));
  return out;
}

// The exercises of one weekday: the person's own list, or a fresh pick by the rules.
export function idsFor(p, day, moves) {
  if (p.days[day] === 'rest') return [];
  if (p.own[day]) return p.own[day].filter((id) => WORKS[id]);
  return exercisesFor(p.days[day], moves, { ...thatDay(p, day), level: p.level || 1, turn: p.days.slice(0, day).filter((k) => k === p.days[day]).length });
}

const thatPlaces = (p) => Array.from({ length: 7 }, (_, d) => placeOn(p, d));
// The first set-up. days: for each weekday null (rest), or { time: '18:30' or '', kind: 'push', where: 'gym' } with kind '' for "let the coach choose".
export function startWeek(p, days, { place, level, gear = [] }, today) {
  const free = SPLIT[days.filter((d) => d && !d.kind).length];
  let i = 0;
  const kinds = days.map((d) => (d ? d.kind || free[i++] : 'rest'));
  const was = thatPlaces(p), where = days.map((d) => (d && place === 'mix' ? d.where || 'home' : '')), now = thatPlaces({ place, where });
  p.own = Object.fromEntries(Object.entries(p.own).filter(([d]) => kinds[d] === p.days[d] && was[d] === now[d] && p.level === level)); // the same day keeps its exercises
  Object.assign(p, { where, days: kinds, times: days.map((d) => d?.time ?? ''), place, level, gear, set: true, from: p.set ? p.from : today });
}
export function setTime(p, day, time) { p.times[day] = time; }
export function setWhere(p, day, where) { p.where[day] = where; }
export function setKind(p, day, kind) { p.days[day] = kind; p.set = true; delete p.own[day]; if (kind === 'rest') p.times[day] = ''; }
export function setIds(p, day, ids) { p.own[day] = [...new Set(ids)]; p.set = true; }
// Drag one day onto another: the two change places, with their times.
export function swapDays(p, a, b) {
  for (const list of [p.days, p.times, p.where]) [list[a], list[b]] = [list[b], list[a]];
  const x = p.own[a], y = p.own[b];
  delete p.own[a]; delete p.own[b];
  if (y) p.own[a] = y;
  if (x) p.own[b] = x;
}
// Takes over a whole new week. A kind that moves to another weekday takes its time, place and exercises along. Returns what the week was, for undo.
export function useWeek(p, days) {
  const before = structuredClone({ days: p.days, times: p.times, where: p.where, own: p.own });
  for (let i = 0; i < 7; i++) {
    if (p.days[i] === days[i]) continue;
    const from = days.findIndex((k, j) => j !== i && p.days[j] !== k && p.days[j] === days[i]);
    if (from >= 0) swapDays(p, i, from); else setKind(p, i, days[i]);
  }
  return before;
}
export function addTo(p, day, id, moves) {
  const now = p.days[day] === 'rest' ? [] : idsFor(p, day, moves);
  if (p.days[day] === 'rest') p.days[day] = dayOf(moves.find((m) => m.id === id));
  setIds(p, day, [...now, id]);
}

// Same main muscle first, then the rest of that kind of day.
export function swapsFor(id, p, moves, without = []) {
  const m = moves.find((x) => x.id === id), main = WORKS[id].main, can = moves.filter((x) => x.id !== id && !without.includes(x.id) && canDo(x, p));
  const same = can.filter((x) => WORKS[x.id].main.some((k) => main.includes(k)) && dayOf(x) === dayOf(m)).sort((a, b) => WORKS[b.id].main.includes(main[0]) - WORKS[a.id].main.includes(main[0]) || Math.abs(a.level - p.level) - Math.abs(b.level - p.level));
  return [...same, ...can.filter((x) => dayOf(x) === dayOf(m) && !same.includes(x))].map((x) => x.id);
}

export function markDone(p, key, id, n) { ((p.done[key] ??= {})[id] = Math.max(p.done[key][id] ?? 0, n)); }
// A few reps instead of nothing (a deal with the coach, or a set cut short). They count for the day, but the planned set stays open.
export function markSmall(p, key, id, n) { ((p.small[key] ??= {})[id] = (p.small[key][id] ?? 0) + n); }
// The camera's last correction, as "2026-12-28 knees". faults: { knees: 3 }. Returns the old one when it is gone after a whole set.
export const tipOf = (p, id) => p.tips?.[id]?.slice(11) ?? '';
export function keepTip(p, key, id, { faults = {}, short = 0 }, whole) {
  const was = tipOf(p, id), now = Object.entries(faults).sort((a, b) => b[1] - a[1])[0]?.[0] ?? (short > 1 ? 'short' : ''), fixed = whole && was && !(was === 'short' ? short > 1 : faults[was]);
  if (now) p.tips[id] = `${key} ${now}`; else if (fixed) delete p.tips[id];
  return fixed ? was : '';
}
// Half of every set, for a day after a short night. Done like this, the day is done.
export const halfOf = (ids, moves) => `easy,${ids.map((id) => { const { goal } = setOf(moves.find((m) => m.id === id)); return goal ? `${id}:${goal / 2}` : id; }).join(',')}`;
// ---- Walks, runs and rides (outing.js) ----
export const outingsOn = (p, key) => Object.values(p.outings ?? {}).filter((o) => o.day === key).sort((a, b) => a.id.localeCompare(b.id));
// Ten minutes outside is exercise. On a cardio day it is the exercise.
export const wentOut = (p, key) => outingsOn(p, key).reduce((n, o) => n + o.seconds, 0) >= 600;
export function leftOn(p, key, moves) {
  const did = p.done[key] ?? {}, day = weekdayOf(key);
  return p.days[day] === 'cardio' && wentOut(p, key) ? [] : idsFor(p, day, moves).filter((id) => !did[id]);
}
// { walk: [metres, seconds], run: ..., cycle: ... } for these days
export function distances(p, keys) {
  const sum = {};
  for (const o of Object.values(p.outings ?? {})) if (keys.includes(o.day)) for (const [kind, m, s] of o.parts) { const x = (sum[kind] ??= [0, 0]); x[0] += m; x[1] += s; }
  return sum;
}

// rest, done, some, missed or open
export function stateOf(p, key, today, moves) {
  const did = [...Object.keys(p.done[key] ?? {}), ...Object.keys(p.small?.[key] ?? {})], out = wentOut(p, key), ids = idsFor(p, weekdayOf(key), moves);
  if ((did.length || out) && !leftOn(p, key, moves).length) return 'done';
  if (did.length || out) return 'some';
  if (!ids.length) return 'rest';
  return key < today && key >= p.from ? 'missed' : 'open';
}
