// Small notebooks kept on this device only: food, health numbers and excuses.
import { addDays, goalOf, habitsOn, minutesOf, strokes } from './habits.js';

export function notebook(KEY, empty, good) {
  const load = (store = localStorage) => {
    const text = store.getItem(KEY);
    if (!text) return empty();
    try { const book = JSON.parse(text); if (book?.v === 1 && good(book)) return { ...empty(), ...book }; } catch { /* kept below */ }
    store.setItem(`${KEY}.broken`, text); // never throw away what we cannot read
    return empty();
  };
  // Reads the newest copy first, so two open pages do not overwrite each other.
  const change = (fn, store = localStorage) => { const book = load(store), out = fn(book); store.setItem(KEY, JSON.stringify(book)); return out; };
  return { load, change };
}

// ---- Food ----
export const food = notebook('food', () => ({ v: 1, days: {} }), (b) => b.days && typeof b.days === 'object');
export const BOWLS = { grain: ['Rice, idli, roti', 500], protein: ['Dal', 250], vegetable: ['Veg', 300], dairy: ['Curd', 300], fruit: ['Fruit', 100] }; // grams of cooked food for a full bowl, a rough guide for one adult and one day
// time is when they said they ate; meal is kept only when the person chose it, else the time decides.
export const addMeal = (book, day, items, at, { time, meal } = {}) => { const id = `m${Math.max(0, ...Object.values(book.days).flat().map((m) => +m.id.slice(1))) + 1}`; (book.days[day] ??= []).push({ id, at: time ? +time.slice(0, 2) : at, items, ...(time && { time }), ...(meal && { meal }) }); inOrder(book, day); return id; };
export const eatenAt = (m) => m.time ?? `${String(m.at).padStart(2, '0')}:00`;
const inOrder = (book, day) => book.days[day].sort((a, b) => minutesOf(eatenAt(a)) - minutesOf(eatenAt(b)) || a.id.slice(1) - b.id.slice(1));
export const dropMeal = (book, day, id) => { book.days[day] = (book.days[day] ?? []).filter((m) => m.id !== id); if (!book.days[day].length) delete book.days[day]; };
export function eaten(book, day) {
  const items = (book.days[day] ?? []).flatMap((m) => m.items), sum = (k, of = items) => of.reduce((n, f) => n + (f[k] || 0), 0);
  return { protein: sum('protein'), kcal: sum('kcal'), any: items.length > 0, bowls: Object.fromEntries(Object.entries(BOWLS).map(([g, [, full]]) => [g, Math.min(1, sum('grams', items.filter((f) => f.group === g)) / full)])) };
}
export const mealName = (hour) => (hour < 4 ? 'Late night' : hour < 11 ? 'Breakfast' : hour < 16 ? 'Lunch' : hour < 19 ? 'Snack' : 'Dinner');
export const MEALS = ['Breakfast', 'Lunch', 'Snack', 'Dinner'];
export const mealOf = (m) => m.meal ?? mealName(m.at);
// Puts a noted meal, or only some of its foods, into another meal or at another time. Returns what is needed to put it back.
export function moveMeal(book, day, id, { meal, time }, only) {
  const list = book.days[day] ?? [], m = list.find((x) => x.id === id);
  if (!m) return null;
  const before = structuredClone(m), some = only && only.length < m.items.length && only.length > 0;
  let to = m;
  if (some) {
    to = { ...structuredClone(m), id: addMeal(book, day, [], m.at), items: m.items.filter((_, i) => only.includes(i)) };
    m.items = m.items.filter((_, i) => !only.includes(i));
    book.days[day] = book.days[day].map((x) => (x.id === to.id ? to : x));
  }
  if (time) Object.assign(to, { time, at: +time.slice(0, 2) });
  if (meal) to.meal = meal;
  inOrder(book, day);
  return { day, before, made: some ? to.id : null, after: structuredClone(some ? [m, to] : [m]) };
}
export function moveBack(book, { day, before, made }) { book.days[day] = [...(book.days[day] ?? []).filter((m) => m.id !== before.id && m.id !== made), structuredClone(before)]; inOrder(book, day); }
// 0.83 g for each kg is the daily amount India's nutrition institute (ICMR-NIN) gives for a healthy adult; 60 g until a weight is known.
export const proteinNeed = (kg) => (kg >= 30 && kg <= 200 ? Math.round(kg * 0.83) : 60);
const HELP = { protein: ['a bowl of dal or two eggs', 'Dal'], dairy: ['a bowl of curd', 'Eat curd'], vegetable: ['a bowl of vegetables', 'Eat vegetables'], fruit: ['a banana or any fruit', 'Eat a fruit'] };
// The emptiest bowls first; protein first while there is far to go.
export function missing({ bowls, protein }, need) {
  const low = Object.keys(HELP).filter((g) => bowls[g] < 0.34 && (g !== 'protein' || protein < need * 0.8)).sort((a, b) => bowls[a] - bowls[b]);
  return low.slice(0, 2);
}
export const helpWith = (keys) => keys.map((k) => HELP[k][0]).join(' and ');
export const habitFor = (key) => HELP[key][1];

// Food that also keeps a habit: a banana is "Eat a fruit". Returns [[habit, strokes]] still open that day.
const FEEDS = { 'eat curd': (f) => f.group === 'dairy', 'eat vegetables': (f) => f.group === 'vegetable', 'eat a fruit': (f) => f.group === 'fruit', dal: (f) => /\bdal\b/i.test(f.name), 'fruit and vegetables': (f) => ['fruit', 'vegetable'].includes(f.group) };
export function fedBy(book, items, meal, day, skip = []) {
  return habitsOn(book, day).filter((h) => !skip.includes(h.id)).map((h) => {
    const name = h.name.toLowerCase(), open = goalOf(h) - strokes(book, h, day), n = name === 'eat breakfast' ? +(meal === 'Breakfast') : FEEDS[name] ? items.filter(FEEDS[name]).length : 0;
    return [h, Math.max(0, Math.min(open, n))];
  }).filter(([, n]) => n);
}

// ---- Health numbers and the last report ----
export const NUMBERS = { weight: ['Weight', 'kg', 20, 300], sleep: ['Sleep', 'hours', 0, 24], steps: ['Steps', '', 0, 100000], pressure: ['Blood pressure', '', 0, 0], sugar: ['Fasting sugar', 'mg/dL', 20, 600] };
export const health = notebook('health', () => ({ v: 1, numbers: {}, report: null }), (b) => b.numbers && typeof b.numbers === 'object');
// Returns what is wrong, or nothing when saved. Blood pressure is written like 118/76.
export function addNumber(book, key, value, day) {
  const [name, unit, low, high] = NUMBERS[key];
  let v;
  if (key === 'pressure') {
    const m = /^\s*(\d{2,3})\s*\/\s*(\d{2,3})\s*$/.exec(value);
    if (!m || +m[1] < 60 || +m[1] > 260 || +m[2] < 30 || +m[2] > 160 || +m[1] <= +m[2]) return 'Write it like 118/76.';
    v = `${+m[1]}/${+m[2]}`;
  } else {
    v = Number(String(value).replace(',', '.'));
    if (!String(value).trim() || !(v >= low && v <= high)) return `${name} should be from ${low} to ${high}${unit ? ` ${unit}` : ''}.`;
  }
  book.numbers[key] = [...(book.numbers[key] ?? []).filter((n) => n.day !== day), { day, value: v }].sort((a, b) => a.day.localeCompare(b.day)).slice(-400);
}
export const latest = (book, key) => book.numbers[key]?.at(-1);
export const onDay = (book, key, day) => book.numbers[key]?.find((n) => n.day === day)?.value;

// ---- Excuses: the coach remembers them ----
export const excuses = notebook('excuses', () => ({ v: 1, list: [] }), (b) => Array.isArray(b.list));
export const addExcuse = (book, day, reason, said) => { const last = book.list.at(-1); if (last?.day === day && last.reason === reason) last.said = said; else book.list.push({ day, reason, said }); book.list = book.list.slice(-300); };
export const REASON = { tired: 'Tired', 'no time': 'No time', guests: 'Guests', weather: 'Weather', 'work or study': 'Work or study', 'no mood': 'No mood', other: 'Something else' };
export const whyIn = (book, from, to) => Object.entries(book.list.filter((e) => e.day >= from && e.day <= to).reduce((n, e) => ({ ...n, [e.reason]: (n[e.reason] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);

export const lastDays = (today, n) => Array.from({ length: n }, (_, i) => addDays(today, i - n + 1));
