// The one thing to do now, and how the week went. Plain rules, no screen, no AI.
import { addDays, amountText, goalOf, habitsOn, minutesOf, nextUp, slotAt, stateOn, strokeOf, strokes, timeText, words } from './habits.js';
import { tipText } from './checked.js';
import { eaten, helpWith, missing, onDay, whyIn } from './keep.js';
import { GO, goLink, kindOfHabit, sumText } from './outing.js';
import { DAYS, distances, idsFor, leftOn, stateOf, tipOf, wentOut, weekdayOf } from './plan.js';

// Everything the pages know: { today, hour, book, plan, moves, food, need, health, excuses }. not: what the page is about already, so it is left out.
export function nextThing({ today, hour, minute = 0, book, plan, moves, food, need, health }, not = '') {
  const d = weekdayOf(today), kind = plan.days[d], ids = idsFor(plan, d, moves), left = not === 'exercise' ? [] : leftOn(plan, today, moves);
  const slept = health && onDay(health, 'sleep', today), easy = slept < 6; // no number: not known, so not easy
  const names = left.map((id) => moves.find((m) => m.id === id)?.name.toLowerCase());
  const habit = not === 'habit' ? undefined : nextUp(book, today, hour), late = hour >= 22 || hour < 4;
  // The person's own time decides what comes first: well before it, the open habits; then the exercise.
  const time = plan.times[d], wait = time ? minutesOf(time) - hour * 60 - minute : 0, first = easy ? `You slept ${words(slept, 'hour')}. Half of each set is enough today, and it counts.` : `Start with ${names[0]}. The whole thing takes about ${Math.max(5, left.length * 2)} minutes.${kind === 'cardio' ? ' Or go outside: a walk, a run or a ride of ten minutes counts too.' : ''}`;
  if (!plan.set && !late && not !== 'exercise') return { type: 'plan', title: 'No gym? No problem.', say: 'A mat is enough. Give me your days and I will plan the rest.' };
  if (left.length && !late && !(wait > 60 && habit && left.length === ids.length)) return { type: 'exercise', ids: left, easy, title: left.length < ids.length ? `${left.length} more and ${DAYS[kind].name.toLowerCase()} day is done.` : wait > 0 ? `${DAYS[kind].name} day at ${timeText(time)}.` : `${DAYS[kind].name} day. ${left.length} ${left.length === 1 ? 'exercise' : 'exercises'}.`, say: wait < -60 && left.length === ids.length ? `Your time was ${timeText(time)}. It still counts now. ${first}` : first };
  const later = left.length && wait > 60 ? ` ${DAYS[kind].name} day is at ${timeText(time)}.` : '';
  if (habit) {
    const n = strokes(book, habit, today), each = strokeOf(habit.amount);
    return { type: 'habit', habit, ...(kindOfHabit(habit) && { go: goLink(habit, n), goText: GO[kindOfHabit(habit)] }), title: `${habit.name}.`, say: (n ? `${n * each} of ${words(habit.amount, habit.unit)} done. Keep going.` : habit.amount === 1 && habit.unit === 'time' ? 'A small one. Do it now and mark it.' : `${amountText(habit)} today.`) + later };
  }
  const plate = eaten(food, today), low = missing(plate, need);
  if (hour >= 12 && !late && low.length && not !== 'food') return { type: 'food', title: plate.any ? 'Finish your plate.' : 'What did you eat today?', say: plate.any ? `Have ${helpWith(low)}.` : 'Say it out loud. It takes five seconds.' };
  if (!late && kind === 'rest' && !wentOut(plan, today)) return { type: 'rest', title: 'Rest day today. Enjoy it.', say: 'Muscles grow today. A walk is still a good idea.' };
  return { type: 'rest', title: late ? 'Go to sleep.' : 'You are done for today.', say: late ? 'Muscles grow at night. The rest can wait for tomorrow.' : 'Everything is finished. See you tomorrow.' };
}

export const namesOf = (counts, moves) => Object.entries(counts).map(([id, n]) => `${n} ${moves.find((m) => m.id === id)?.name.toLowerCase().replace(/s?$/, 's') ?? 'reps'}`).join(', ');
// What to work on, newest first: [{ id, tip, day }]
export const tipsOf = (plan) => Object.entries(plan.tips ?? {}).sort((a, b) => b[1].localeCompare(a[1])).map(([id, text]) => ({ id, day: text.slice(0, 10), tip: tipText(tipOf(plan, id)) })).filter((t) => t.tip);

// What the talking coach may know about today, in one short text.
export function nowText(all) {
  const { today, book, plan, moves, food, need } = all, d = weekdayOf(today), left = leftOn(plan, today, moves).map((id) => moves.find((m) => m.id === id).name), out = sumText(distances(plan, [today])), plate = eaten(food, today);
  const open = habitsOn(book, today).filter((h) => stateOn(book, h, today, today) !== 'full').map((h) => h.name);
  return [`It is ${slotAt(all.hour)}.`, !plan.set ? 'They have not set their exercise days yet.' : plan.days[d] === 'rest' ? 'Today is a rest day.' : left.length ? `${DAYS[plan.days[d]].name} day${plan.times[d] ? ` at ${timeText(plan.times[d])}` : ''}, still to do: ${left.join(', ')}.` : 'Today\'s exercise is done.', plan.small?.[today] ? `Small sets today: ${namesOf(plan.small[today], moves)}.` : '', out ? `Outside today they ${out}.` : '', open.length ? `Habits still open: ${open.slice(0, 6).join(', ')}.` : '', plate.any ? `Protein ${plate.protein} of ${need} g.` : 'No food noted yet.'].filter(Boolean).join(' ');
}

const doneOn = (plan, key) => Object.keys({ ...plan.done[key], ...plan.small?.[key] }).length > 0 || wentOut(plan, key);
// One week, Monday to Sunday, counted up to today.
export function weekOf({ today, book, plan, moves, food, excuses }, monday) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i)), past = days.filter((k) => k <= today);
  const marks = past.map((k) => { const on = habitsOn(book, k); return [on.filter((h) => stateOn(book, h, k, today) === 'full').length, on.length]; });
  const exercise = past.map((k) => stateOf(plan, k, today, moves)), done = past.filter((k) => doneOn(plan, k)).length;
  const ate = past.map((k) => eaten(food, k)).filter((e) => e.any), why = whyIn(excuses, monday, days[6]);
  const small = {};
  for (const k of past) for (const [id, n] of Object.entries(plan.small?.[k] ?? {})) small[id] = (small[id] ?? 0) + n;
  const missed = past.filter((_, i) => exercise[i] === 'missed');
  return { days, marks, exercise, done, planned: past.filter((k, i) => k >= plan.from && exercise[i] !== 'rest' && exercise[i] !== 'open').length, kept: marks.reduce((n, m) => n + m[0], 0), all: marks.reduce((n, m) => n + m[1], 0), protein: ate.length ? Math.round(ate.reduce((n, e) => n + e.protein, 0) / ate.length) : null, why, missed, small, out: distances(plan, past) };
}

// What the planner may know: kinds of days and counts for each weekday, Monday first. No names, no words of the person. Null until there is something to read.
export function factsOf({ today, plan, moves, food, need, health, excuses }) {
  const past = Array.from({ length: 28 }, (_, i) => addDays(today, -1 - i)), of = (k) => weekdayOf(k), marks = Array.from({ length: 7 }, () => ({ done: 0, some: 0, missed: 0 })), slept = Array.from({ length: 7 }, () => []), why = {};
  for (const k of past) { const state = stateOf(plan, k, today, moves); if (state in marks[0] && plan.days[of(k)] !== 'rest') marks[of(k)][state]++; }
  if (!plan.set || marks.reduce((n, m) => n + m.done + m.some + m.missed, 0) < 3) return null;
  for (const { day, value } of health?.numbers?.sleep ?? []) if (past.includes(day) || day === today) slept[of(day)].push(+value);
  for (const e of excuses.list) if (past.includes(e.day) || e.day === today) { const key = `${e.reason} ${of(e.day)}`; why[key] = [e.reason, of(e.day), (why[key]?.[2] ?? 0) + 1]; }
  const ate = past.map((k) => eaten(food, k)).filter((e) => e.any);
  return { today: of(today), keep: doneOn(plan, today), week: [...plan.days], marks, why: Object.values(why), sleep: slept.map((l) => (l.length ? Math.round((l.reduce((a, b) => a + b, 0) / l.length) * 10) / 10 : null)), ...(ate.length && { protein: Math.round(ate.reduce((n, e) => n + e.protein, 0) / ate.length), need }) };
}
// A changed week in one or two short sentences, from the days themselves.
export function saysOf(was, days) {
  const NAME = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], open = days.flatMap((k, i) => (k === was[i] ? [] : [i])), out = [];
  for (const i of [...open]) {
    const from = open.find((j) => j !== i && was[j] === days[i] && days[i] !== 'rest');
    if (!open.includes(i) || from === undefined) continue;
    out.push(`${DAYS[days[i]].name} moves from ${NAME[from]} to ${NAME[i]}.`);
    open.splice(open.indexOf(i), 1);
    if (days[from] === 'rest') open.splice(open.indexOf(from), 1);
  }
  for (const i of open) out.push(days[i] === 'rest' ? `Rest on ${NAME[i]}.` : `${DAYS[days[i]].name} on ${NAME[i]}.`);
  return out.join(' ');
}

// The weekday that was missed most often in the last four weeks, and a rest day it could change places with.
export function betterDay({ today, plan, moves }) {
  const count = Array(7).fill(0);
  for (let i = 1; i <= 28; i++) { const k = addDays(today, -i); if (stateOf(plan, k, today, moves) === 'missed') count[weekdayOf(k)]++; }
  const most = Math.max(...count), hard = count.indexOf(most), rest = plan.days.map((k, i) => (k === 'rest' ? i : -1)).filter((i) => i >= 0 && i !== hard);
  if (most < 2 || plan.days[hard] === 'rest') return null;
  return { hard, times: most, rest: rest.sort((a, b) => count[a] - count[b])[0] ?? null };
}
