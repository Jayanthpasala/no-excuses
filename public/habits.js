// The habit book: what to keep, what was kept, and the streak. Plain rules, no screen, so they can be tested.
// A habit is counted in strokes, like a tally. "30 minutes" is six strokes of 5 minutes.
const KEY = 'habits';
export const SLOTS = [['morning', 'Morning'], ['any', 'Any time'], ['afternoon', 'Afternoon'], ['evening', 'Evening'], ['night', 'Night']];
// "18:30" as people say it: 6:30 PM
export const timeText = (t) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
export const minutesOf = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const UNITS = { time: 'times', minute: 'minutes', glass: 'glasses', set: 'sets', page: 'pages', round: 'rounds', serving: 'servings', hour: 'hours' };
export const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]; // 0 is Sunday

// Ready habits come without a time: when to do them is the person's own choice.
const r = (name, amount = 1, unit = 'time', kind) => ({ name, amount, unit, slot: 'any', ...(kind && { kind }) });
export const READY = [
  ['Move', [r('Exercise', 3, 'set', 'exercise'), r('Walk', 30, 'minute'), r('Stretch', 10, 'minute'), r('Yoga', 20, 'minute'), r('Surya Namaskar', 6, 'round'), r('Take the stairs')]],
  ['Eat and drink', [r('Drink water', 8, 'glass'), r('Fruit and vegetables', 3, 'serving'), r('Eat breakfast', 1, 'time'), r('Home-cooked meal'), r('No sugary drinks', 1, 'time'), r('No junk food', 1, 'time')]],
  ['Sleep', [r('Wake up on time', 1, 'time'), r('No phone in bed', 1, 'time'), r('In bed on time', 1, 'time')]],
  ['Mind', [r('Deep breathing', 5, 'minute'), r('Meditate', 10, 'minute'), r('Read', 10, 'page'), r('Write a diary', 1, 'time'), r('Time outside', 20, 'minute'), r('Pray', 1, 'time')]],
  ['Look after yourself', [r('Brush at night', 1, 'time'), r('Take my medicine'), r('Break from the screen', 3, 'time'), r('No smoking', 1, 'time'), r('No alcohol', 1, 'time')]],
  ['Work and home', [r('Study', 50, 'minute'), r('Tidy up', 10, 'minute'), r('Call family', 1, 'time'), r('Write down spending', 1, 'time')]],
];

// ---- Days, as "2026-12-25", always the person's own calendar day ----
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (key, n) => new Date(Date.parse(`${key}T00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const weekday = (key) => new Date(`${key}T00:00Z`).getUTCDay();

// The biggest amount for one stroke that keeps a habit to ten strokes or fewer.
export const strokeOf = (amount) => [1, 5, 10, 15, 20, 25, 30, 50, 100].find((s) => amount % s === 0 && amount / s <= 10) ?? amount;
export const words = (n, unit) => `${n} ${n === 1 ? unit : UNITS[unit] ?? unit}`;
export const goalOf = (h) => h.amount / strokeOf(h.amount);
export const amountText = (h) => (h.amount === 1 && h.unit === 'time' ? 'Once' : words(h.amount, h.unit));

export const emptyBook = () => ({ v: 1, ownTimes: true, habits: [], log: {} });

export function addHabit(book, { name, amount, unit, slot, time, kind, days = EVERY_DAY }, today) {
  const id = `h${Math.max(0, ...book.habits.map((h) => +h.id.slice(1))) + 1}`;
  book.habits.push({ id, name: name.trim(), amount, unit, slot, ...(time && { time }), ...(kind && { kind }), plan: [{ from: today, days: [...days] }], from: today });
  return id;
}

export function editHabit(book, id, { name, amount, unit, slot, time, days }, today) {
  const h = book.habits.find((x) => x.id === id), was = strokeOf(h.amount);
  Object.assign(h, { name: name.trim(), amount, unit, slot });
  if (time) h.time = time; else delete h.time;
  if (String(planOn(h, today)) !== String(days)) h.plan = [...h.plan.filter((p) => p.from < today), { from: today, days: [...days] }]; // earlier days keep the old plan
  const now = book.log[today]?.[id];
  if (now) book.log[today][id] = [Math.min(goalOf(h), Math.round((now[0] * was) / strokeOf(amount))), goalOf(h)];
}

// An exact time also says which part of the day it is. No time means any time.
export function setHabitTime(book, id, time) {
  const h = book.habits.find((x) => x.id === id);
  if (time) h.time = time; else delete h.time;
  h.slot = time ? slotAt(+time.slice(0, 2)) : 'any';
}

// It leaves the list from today; the days before stay in the register.
export function removeHabit(book, id, today) {
  book.habits.find((h) => h.id === id).until = today;
}

const planOn = (h, key) => h.plan.findLast((p) => p.from <= key)?.days ?? [];
export const isOn = (h, key) => key >= h.from && !(h.until && key >= h.until) && planOn(h, key).includes(weekday(key));
export const daysOf = (h, key) => planOn(h, key);
export const habitsOn = (book, key) => SLOTS.flatMap(([slot]) => book.habits.filter((h) => h.slot === slot && isOn(h, key)).sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99')));
export const strokes = (book, h, key) => book.log[key]?.[h.id]?.[0] ?? 0;

export function stroke(book, id, key, by = 1) {
  const h = book.habits.find((x) => x.id === id), [n, goal] = book.log[key]?.[id] ?? [0, goalOf(h)];
  const next = Math.max(0, Math.min(goal, n + by));
  if (next) (book.log[key] ??= {})[id] = [next, goal]; else if (book.log[key]) delete book.log[key][id];
  return next;
}

// full, half (some of it), missed, open (today, nothing yet) or off (not planned that day)
export function stateOn(book, h, key, today) {
  if (!isOn(h, key)) return 'off';
  const [n, goal] = book.log[key]?.[h.id] ?? [0, 1];
  return n >= goal ? 'full' : n > 0 ? 'half' : key >= today ? 'open' : 'missed';
}

// Full days in a row. A half day or one missed day keeps the streak; two missed in a row end it.
export function streak(book, h, today) {
  let run = 0, missed = 0;
  for (let key = h.from; key <= today; key = addDays(key, 1)) {
    const s = stateOn(book, h, key, today);
    if (s === 'full') { run++; missed = 0; }
    if (s === 'half') missed = 0;
    if (s === 'missed' && ++missed > 1) run = 0;
  }
  return { run, atRisk: missed === 1 && run > 0 && stateOn(book, h, today, today) === 'open' };
}

export const slotAt = (hour) => (hour < 4 ? 'night' : hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : hour < 21 ? 'evening' : 'night');

// What to do now: this part of the day first, then what is late, then any time, then later.
export function nextUp(book, today, hour) {
  const order = ['morning', 'afternoon', 'evening', 'night'], now = order.indexOf(slotAt(hour));
  const rank = (h) => { const at = order.indexOf(h.slot); return at === now ? 0 : at < 0 ? 2 : at < now ? 1 : 3; };
  return habitsOn(book, today).filter((h) => stateOn(book, h, today, today) !== 'full').sort((a, b) => rank(a) - rank(b))[0];
}

// Books from before people set their own times: a ready habit that still has the time of day we gave it goes back to any time.
const GAVE = { Walk: 'evening', Stretch: 'morning', Yoga: 'morning', 'Surya Namaskar': 'morning', 'Eat breakfast': 'morning', 'No sugary drinks': 'night', 'No junk food': 'night', 'Wake up on time': 'morning', 'No phone in bed': 'night', 'In bed on time': 'night', Meditate: 'morning', Read: 'night', 'Write a diary': 'night', Pray: 'morning', 'Brush at night': 'night', 'Break from the screen': 'afternoon', 'No smoking': 'night', 'No alcohol': 'night', Study: 'evening', 'Tidy up': 'evening', 'Call family': 'evening', 'Write down spending': 'night' };
function ownTimes(book) {
  if (book.ownTimes) return book;
  for (const h of book.habits) if (!h.time && GAVE[h.name] === h.slot) h.slot = 'any';
  return { ...book, ownTimes: true };
}

// ---- Kept on this device only ----
export function load(store = localStorage) {
  const text = store.getItem(KEY);
  if (!text) return emptyBook();
  try {
    const book = JSON.parse(text);
    if (book?.v === 1 && Array.isArray(book.habits) && book.log) return ownTimes(book);
  } catch { /* handled below */ }
  store.setItem(`${KEY}.broken`, text); // never throw away what we cannot read
  return emptyBook();
}

// Reads the newest copy first, so two open pages do not overwrite each other.
export function change(fn, store = localStorage) {
  const book = load(store), out = fn(book);
  store.setItem(KEY, JSON.stringify(book));
  return out;
}

// A finished camera set counts as one set of exercise. Returns the habit's name, or nothing if it is not in today's list.
export function setDone(store = localStorage, today = dayKey()) {
  return change((book) => {
    const h = habitsOn(book, today).find((x) => x.kind === 'exercise');
    if (!h || stateOn(book, h, today, today) === 'full') return undefined;
    stroke(book, h.id, today);
    return h.name;
  }, store);
}
