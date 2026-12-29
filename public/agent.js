// The coach's hands: writes down what was said, keeps today's list, and can take each thing back. Plain rules, no screen, so they can be tested.
import { addDays, addHabit, amountText, change, daysOf, editHabit, goalOf, habitsOn, isOn, load, removeHabit, setDone, SLOTS, slotAt, stateOn, strokeOf, strokes, timeText, weekday, words } from './habits.js';
import { addExcuse, addMeal, addNumber, dropMeal, eaten, eatenAt, excuses, fedBy, food, health, latest, mealOf, moveBack, moveMeal, notebook, NUMBERS, onDay, REASON } from './keep.js';
import { nowText, tipsOf, weekOf } from './next.js';
import { sumText } from './outing.js';
import { changePlan, DAYS, distances, idsFor, leftOn, loadPlan, startWeek, wentOut, weekdayOf } from './plan.js';

const DAYNAME = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const said = (key) => ({ sleep: 'Sleep', weight: 'Weight', steps: 'Steps', pressure: 'Blood pressure', sugar: 'Fasting sugar' })[key];
export const diary = notebook('coach', () => ({ v: 1, day: '', list: [] }), (b) => Array.isArray(b.list)); // today's list, on this phone only
export const todays = (today, store) => { const b = diary.load(store); return b.day === today ? b.list : []; };

// ---- What the coach may know before it answers ----
// Days as a person says them: the coach reads these out loud.
export function ago(day, today) {
  const n = Math.round((Date.parse(today) - Date.parse(day)) / 864e5);
  return n < 1 ? 'today' : n === 1 ? 'yesterday' : n < 7 ? `${n} days ago` : n < 14 ? 'last week' : n < 60 ? `${Math.floor(n / 7)} weeks ago` : 'long ago';
}
export function aboutText(all, turns = [], push = {}) {
  const { today, book, plan, moves } = all, list = todays(today), week = weekOf(all, addDays(today, -weekdayOf(today))), sleep = latest(all.health, 'sleep'), weight = latest(all.health, 'weight'), last = lastOf(list);
  const facts = [nowText(all), `This week so far: exercised on ${week.done} of ${week.planned} planned days, ${week.kept} of ${week.all} habits done.`, week.protein ? `Protein on an average day this week: ${week.protein} of ${all.need} g.` : '', sleep ? `Last sleep noted: ${sleep.value} hours${sleep.day === today ? '' : ` ${ago(sleep.day, today)}`}.` : '', weight ? `Last weight noted: ${weight.value} kg.` : '', tipsOf(plan).length ? `The camera's last corrections: ${tipsOf(plan).slice(0, 3).map((t) => `${moves.find((m) => m.id === t.id)?.name}: ${t.tip}`).join(' ')}` : ''];
  return {
    habits: book.habits.filter((h) => !h.until).map((h) => ({ id: h.id, name: h.name, amount: h.amount, unit: h.unit, time: h.time ?? '', part: h.slot, days: daysOf(h, today) })),
    week: plan.set ? plan.days.map((kind, day) => ({ day, kind, time: plan.times[day] })) : [], weekday: weekday(today), todo: idsFor(plan, weekdayOf(today), moves), meals: (all.food.days[today] ?? []).map((m) => ({ meal: mealOf(m), time: eatenAt(m), foods: m.items.map((f) => f.name) })),
    excuses: all.excuses.list.slice(-5).map(({ day, said: text }) => ({ day: ago(day, today), said: text })), last: last ? last.rows.filter((r) => !r.gone).map((r) => `${r.text}${r.note ? `, ${r.note}` : ''}`).join('; ') : '',
    now: facts.filter(Boolean).join(' '), turns, ...push,
  };
}

// ---- Doing it. Every row says what was written and holds what is needed to take it back. ----
export function act(found, { today, hour, time, moves, heard = '' }, store = localStorage) {
  const day = found.yesterday ? addDays(today, -1) : today, late = found.yesterday ? 'yesterday' : '', rows = [], failed = [], note = (...parts) => parts.filter(Boolean).join(', ');
  const row = (area, text, small, back, more) => rows.push({ area, text, note: small, back, ...more });

  for (const d of found.did ?? []) {
    if (!d.id) { rows.push({ area: 'habits', text: d.name, note: note(d.unit === 'time' ? '' : words(d.amount, d.unit), 'not a habit yet'), offer: { name: d.name, amount: d.amount, unit: d.unit } }); continue; }
    change((b) => {
      const h = b.habits.find((x) => x.id === d.id && !x.until);
      if (!h) return;
      if (!isOn(h, day)) return failed.push(`${h.name} is not planned for ${found.yesterday ? 'yesterday' : 'today'}.`);
      const each = strokeOf(h.amount), goal = goalOf(h), was = strokes(b, h, day), now = Math.min(goal, was + Math.max(1, Math.round(d.amount / each)));
      if (now === was) return failed.push(`${h.name} was already done.`);
      (b.log[day] ??= {})[h.id] = [now, goal];
      row('habits', h.name, note(goal === 1 && h.unit === 'time' ? 'done' : `${now * each} of ${words(h.amount, h.unit)}`, late), { do: 'mark', id: h.id, day, by: now - was });
    }, store);
  }
  // One note for each meal: "idli for breakfast and rice at one" are two.
  const groups = {};
  for (const { meal, time: ate, ...f } of found.food ?? []) (groups[`${meal ?? ''} ${ate ?? ''}`] ??= { meal, time: ate || time, items: [] }).items.push(f);
  for (const { meal, time: ate, items } of Object.values(groups)) {
    const id = food.change((b) => addMeal(b, day, items, hour, { time: ate, meal }), store), protein = items.reduce((n, f) => n + f.protein, 0), noted = food.load(store).days[day].find((m) => m.id === id);
    row('food', items.map((f) => `${+f.count.toFixed(1)} ${f.unit === 'g' ? 'g ' : ''}${f.name}${/^(piece|egg)s?$/.test(f.unit) && f.count > 1 && /(egg|banana|apple|orange|biscuit|samosa|almond|date|guava)$/i.test(f.name) ? 's' : ''}`).join(', '), note(`${mealOf(noted)} at ${timeText(eatenAt(noted))}`, `${protein} g protein`, late), { do: 'meal', id, day }, { href: '/food' });
    change((b) => { for (const [h, n] of fedBy(b, items, mealOf(noted), day, (found.did ?? []).map((d) => d.id))) { const now = strokes(b, h, day) + n; (b.log[day] ??= {})[h.id] = [now, goalOf(h)]; row('habits', h.name, note(h.amount === 1 ? 'done' : `${now * strokeOf(h.amount)} of ${words(h.amount, h.unit)}`, 'from your food', late), { do: 'mark', id: h.id, day, by: n }, { href: '/today' }); } }, store);
  }
  if (found.meal) food.change((b) => {
    const { from, to, time: ate, food: only } = found.meal, list = (b.days[today] ?? []).filter((m) => !from || mealOf(m) === from), chosen = from || only ? list : list.slice(-1), back = [], like = (f) => f.name.toLowerCase().includes(only) || only.includes(f.name.toLowerCase());
    for (const m of chosen) {
      const places = only ? m.items.flatMap((f, i) => (like(f) ? [i] : [])) : undefined;
      if (only && !places.length) continue;
      back.push(moveMeal(b, today, m.id, { meal: to, time: ate }, places));
    }
    if (!back.length) return failed.push(`${only || from || 'Food'} is not on today's plate.`);
    const m = back[0].after.at(-1);
    row('food', to ? `Moved to ${to.toLowerCase()}` : `${mealOf(m)} at ${timeText(eatenAt(m))}`, back.map((x) => (x.made && only ? only : x.after.at(-1).items.map((f) => f.name).join(', '))).join(', '), { do: 'replate', back }, { href: '/food' });
  }, store);
  for (const n of found.numbers ?? []) {
    const was = onDay(health.load(store), n.key, today) ?? null, wrong = health.change((b) => addNumber(b, n.key, n.value, today), store);
    if (wrong) failed.push(wrong); else row('health', said(n.key), `${n.value} ${NUMBERS[n.key][1]}`.trim(), { do: 'number', key: n.key, day: today, was, now: onDay(health.load(store), n.key, today) }, { href: '/health' });
  }
  for (const m of found.moves ?? []) {
    const move = moves.find((x) => x.id === m.id);
    if (!move) continue;
    const was = loadPlan(today, store)?.done[day]?.[m.id] ?? 0, amount = m.unit === 'minutes' ? m.count * 60 : m.count;
    changePlan((p) => { (p.done[day] ??= {})[m.id] = was + amount; }, today, store);
    const before = exerciseHabit(store, today), habit = found.yesterday ? undefined : setDone(store, today);
    row('exercise', move.name, note(m.unit === 'times' ? `${m.count} times` : words(m.count, m.unit.slice(0, -1)).replace(/seconds?$/, m.count === 1 ? 'second' : 'seconds'), late), { do: 'moved', id: m.id, day, was, now: was + amount, habit: habit ? before : null }, { href: '/train' });
  }
  for (const h of found.habits ?? []) change((b) => {
    if (h.do === 'add') { const id = addHabit(b, { ...h, slot: h.time ? slotAt(+h.time.slice(0, 2)) : h.slot }, today); return row('habits', h.name, note('new habit', whenText(h)), { do: 'added', id }, { href: '/today' }); }
    const old = b.habits.find((x) => x.id === h.id && !x.until);
    if (!old) return;
    if (h.do === 'stop') { removeHabit(b, h.id, today); return row('habits', old.name, 'off your list', { do: 'stopped', id: h.id }, { href: '/today' }); }
    const before = { name: old.name, amount: old.amount, unit: old.unit, slot: old.slot, time: old.time ?? '', days: [...daysOf(old, today)] };
    editHabit(b, h.id, { ...h, slot: h.time ? slotAt(+h.time.slice(0, 2)) : h.slot }, today);
    row('habits', h.name, whenText(h), { do: 'habit', id: h.id, before }, { href: '/today' });
  }, store);
  if (found.week) changePlan((p) => {
    const before = weekOnly(p), changed = Object.fromEntries(found.week.map((d) => [d.day, d]));
    const moved = found.week.length === 2 && ((a, b) => p.days[a.day] === b.kind && p.days[b.day] === a.kind)(...found.week) && found.week.map((d) => d.day);
    if (moved) { const [a, b] = moved, own = [p.own[a], p.own[b]]; delete p.own[a]; delete p.own[b]; if (own[0]) p.own[b] = own[0]; if (own[1]) p.own[a] = own[1]; for (const list of [p.days, p.where]) [list[a], list[b]] = [list[b], list[a]]; } // the exercises go along with the day
    startWeek(p, p.days.map((kind, i) => { const d = changed[i]; return d ? (d.kind === 'rest' ? null : { kind: d.kind, time: d.time, where: p.where[i] }) : kind === 'rest' ? null : { kind, time: p.times[i], where: p.where[i] }; }), { place: p.place || 'home', level: p.level || 1, gear: p.gear }, today);
    row('week', weekText(found.week.map((d) => [d.day, p.days[d.day] === 'rest' ? 'rest' : `${DAYS[p.days[d.day]].name.toLowerCase()}${p.times[d.day] ? ` at ${timeText(p.times[d.day])}` : ''}`])), 'every week', { do: 'week', before, after: weekOnly(p) }, { href: '/myweek' });
  }, today, store);
  if (found.excuse) excuses.change((b) => {
    const last = b.list.at(-1), fresh = !(last?.day === today && last.reason === found.excuse.reason);
    addExcuse(b, today, found.excuse.reason, short(heard, 120));
    if (fresh) row('excuse', `Excuse: ${REASON[found.excuse.reason].toLowerCase()}`, '', { do: 'excuse', reason: found.excuse.reason, day: today });
  }, store);
  return { rows, failed };
}
// Days with the same plan share one line: "Monday, Wednesday: legs at 7:00 AM. Friday: rest"
export const weekText = (list) => [...Map.groupBy(list, ([, what]) => what)].map(([what, days]) => `${days.map(([d]) => DAYNAME[d]).join(', ')}: ${what}`).join('. ');
const short = (text, most) => (text.length <= most ? text : `${text.slice(0, most - 1).replace(/\s+\S*$/, '')}…`);
const whenText = (h) => [amountText(h), h.time ? `at ${timeText(h.time)}` : h.slot === 'any' ? '' : SLOTS.find(([k]) => k === h.slot)[1].toLowerCase(), h.days.length === 7 ? '' : [...h.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => DAYNAME[(d + 6) % 7].slice(0, 3)).join(', ')].filter(Boolean).join(', ');
const weekOnly = ({ days, times, own, set, from, place, where, level, gear }) => JSON.parse(JSON.stringify({ days, times, own, set, from, place, where, level, gear }));
const exerciseHabit = (store, today) => { const b = load(store), h = habitsOn(b, today).find((x) => x.kind === 'exercise'); return h && stateOn(b, h, today, today) !== 'full' ? h.id : null; };

// ---- Taking it back. Returns what is wrong, or nothing when it is done. ----
const unmark = (b, h, day, by) => { const n = Math.max(0, strokes(b, h, day) - by), did = b.log[day]; if (n) did[h.id] = [n, goalOf(h)]; else if (did) { delete did[h.id]; if (!Object.keys(did).length) delete b.log[day]; } };
export function takeBack(back, today, store = localStorage) {
  const habit = (fn) => change((b) => { const h = b.habits.find((x) => x.id === back.id); return h ? fn(b, h) : undefined; }, store), changed = 'You changed this again later. Change it on its own page.';
  switch (back.do) {
    case 'mark': return habit((b, h) => unmark(b, h, back.day, back.by));
    case 'meal': return food.change((b) => { dropMeal(b, back.day, back.id); }, store);
    case 'replate': return food.change((b) => {
      for (const x of back.back) for (const m of x.after) if (JSON.stringify(b.days[x.day]?.find((y) => y.id === m.id)) !== JSON.stringify(m)) return changed;
      for (const x of back.back.toReversed()) moveBack(b, x);
    }, store);
    case 'number': return health.change((b) => {
      if (onDay(b, back.key, back.day) !== back.now) return changed;
      b.numbers[back.key] = b.numbers[back.key].flatMap((n) => (n.day !== back.day ? [n] : back.was === null ? [] : [{ ...n, value: back.was }]));
      if (!b.numbers[back.key].length) delete b.numbers[back.key];
    }, store);
    case 'moved':
      changePlan((p) => { const did = p.done[back.day]; if (!did) return; const n = (did[back.id] ?? 0) - (back.now - back.was); if (n > 0) did[back.id] = n; else delete did[back.id]; if (!Object.keys(did).length) delete p.done[back.day]; }, today, store);
      return back.habit ? change((b) => { const h = b.habits.find((x) => x.id === back.habit); if (h) unmark(b, h, back.day, 1); }, store) : undefined;
    case 'added': return habit((b, h) => { if (Object.values(b.log).some((d) => d[h.id])) removeHabit(b, h.id, today); else b.habits = b.habits.filter((x) => x !== h); });
    case 'habit': return habit((b) => { editHabit(b, back.id, back.before, today); });
    case 'stopped': return habit((b, h) => { delete h.until; });
    case 'week': return changePlan((p) => { if (JSON.stringify([p.days, p.times]) !== JSON.stringify([back.after.days, back.after.times])) return changed; Object.assign(p, back.before); }, today, store);
    case 'excuse': return excuses.change((b) => { const i = b.list.findLastIndex((e) => e.day === back.day && e.reason === back.reason); if (i >= 0) b.list.splice(i, 1); }, store);
    default: return undefined;
  }
}

// ---- Today's list ----
export function keepRows(rows, { today, at, heard }, store = localStorage) {
  if (rows.length) diary.change((b) => { if (b.day !== today) { b.day = today; b.list = []; } b.list.push({ at, heard: short(heard, 160), rows }); b.list = b.list.slice(-60); }, store);
}
const lastOf = (list) => list.findLast((e) => e.rows.some((r) => !r.gone && r.back && r.area !== 'excuse'));
// entry and row are places in today's list. Without them: everything from the last time something was written.
export function undo(today, entry, row, store = localStorage) {
  const list = todays(today, store), e = entry === undefined ? list.indexOf(lastOf(list)) : entry, wrong = [];
  if (!list[e]) return ['There is nothing to take back.'];
  for (const [i, r] of list[e].rows.entries()) {
    if ((row !== undefined && i !== row) || r.gone || !r.back) continue;
    const no = takeBack(r.back, today, store);
    if (typeof no === 'string') wrong.push(no); else diary.change((b) => { b.list[e].rows[i].gone = true; }, store);
  }
  return wrong;
}
// "Not a habit yet": the person says yes with a tap. It is added, and marked for today.
export function takeOffer(today, e, i, store = localStorage) {
  const r = todays(today, store)[e]?.rows[i];
  if (!r?.offer) return;
  const id = change((b) => { const h = addHabit(b, { ...r.offer, slot: 'any' }, today), it = b.habits.find((x) => x.id === h); (b.log[today] ??= {})[h] = [goalOf(it), goalOf(it)]; return h; }, store);
  diary.change((b) => { b.list[e].rows[i] = { area: 'habits', text: r.text, note: `new habit, ${amountText(r.offer)}`, back: { do: 'added', id }, href: '/today' }; }, store);
}

// ---- The day at a glance: what is noted, and what to say for the rest ----
export function dayLines(all) {
  const { today, book, plan, moves } = all, on = habitsOn(book, today), open = on.filter((h) => stateOn(book, h, today, today) !== 'full'), plate = eaten(all.food, today), d = weekdayOf(today), ids = idsFor(plan, d, moves), did = Object.keys(plan.done[today] ?? {}), out = wentOut(plan, today), went = distances(plan, [today]), left = leftOn(plan, today, moves), sleep = onDay(all.health, 'sleep', today);
  const next = plan.set ? [1, 2, 3, 4, 5, 6].map((n) => (d + n) % 7).find((i) => plan.days[i] !== 'rest') : undefined;
  return [
    { area: 'Sleep', done: sleep !== undefined, value: sleep === undefined ? '' : words(sleep, 'hour'), say: 'I slept seven hours.', href: '/health' },
    { area: 'Food', done: plate.any, value: plate.any ? `${plate.protein} of ${all.need} g protein` : '', say: all.hour < 12 ? 'I ate two idlis with sambar.' : 'I had dal, rice and curd.', href: '/food' },
    { area: 'Habits', done: on.length > 0 && !open.length, value: on.length ? `${on.length - open.length} of ${on.length} done` : '', say: on.length ? (open.length ? (open[0].amount === 1 && open[0].unit === 'time' ? `${open[0].name} is done.` : `${open[0].name}, ${words(open[0].amount, open[0].unit)}.`) : 'Add reading, ten pages every night.') : 'Add walking, twenty minutes every evening.', href: '/today' },
    { area: 'Exercise', done: (did.length > 0 || out) && !left.length, value: !plan.set ? '' : did.length || (out && !left.length) ? (left.length ? `${did.length} done, ${left.length} left` : 'done') : ids.length ? `${DAYS[plan.days[d]].name} day${plan.times[d] ? ` at ${timeText(plan.times[d])}` : ''}` : 'Rest day', say: plan.set ? `I did ten ${left.length ? moves.find((m) => m.id === left[0]).name.toLowerCase().replace(/s?$/, 's') : 'squats'}.` : 'I exercise on Monday and Friday at seven.', href: plan.set ? '/train' : '/myweek' },
    { area: 'Outside', done: Object.keys(went).length > 0, value: sumText(went).replace(/^./, (c) => c.toUpperCase()), say: all.hour < 17 ? 'Start a walk for twenty minutes.' : 'Start a run.', href: '/move' },
    ...(next === undefined ? [] : [{ area: 'My week', done: true, value: `${DAYS[plan.days[next]].name} on ${DAYNAME[next]}`, say: `Move ${DAYNAME[next]} to ${DAYNAME[(next + 1) % 7]}.`, href: '/myweek' }]),
  ];
}
