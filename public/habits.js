// The habit book: what to keep, what was kept, and the streak. Plain rules, no screen, so they can be tested.
// A habit is counted in strokes, like a tally. "30 minutes" is six strokes of 5 minutes.
const KEY = 'habits';
export const SLOTS = [['morning', 'Morning'], ['any', 'Any time'], ['afternoon', 'Afternoon'], ['evening', 'Evening'], ['night', 'Night']];
export const UNITS = { time: 'times', minute: 'minutes', glass: 'glasses', set: 'sets', page: 'pages', round: 'rounds', serving: 'servings', hour: 'hours' };
export const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]; // 0 is Sunday

const r = (name, amount = 1, unit = 'time', slot = 'any', kind) => ({ name, amount, unit, slot, ...(kind && { kind }) });
export const READY = [
  ['Move', [r('Exercise', 3, 'set', 'any', 'exercise'), r('Walk', 30, 'minute', 'evening'), r('Stretch', 10, 'minute', 'morning'), r('Yoga', 20, 'minute', 'morning'), r('Surya Namaskar', 6, 'round', 'morning'), r('Take the stairs')]],
  ['Eat and drink', [r('Drink water', 8, 'glass'), r('Fruit and vegetables', 3, 'serving'), r('Eat breakfast', 1, 'time', 'morning'), r('Home-cooked meal'), r('No sugary drinks', 1, 'time', 'night'), r('No junk food', 1, 'time', 'night')]],
  ['Sleep', [r('Wake up on time', 1, 'time', 'morning'), r('No phone in bed', 1, 'time', 'night'), r('In bed on time', 1, 'time', 'night')]],
  ['Mind', [r('Deep breathing', 5, 'minute'), r('Meditate', 10, 'minute', 'morning'), r('Read', 10, 'page', 'night'), r('Write a diary', 1, 'time', 'night'), r('Time outside', 20, 'minute'), r('Pray', 1, 'time', 'morning')]],
  ['Look after yourself', [r('Brush at night', 1, 'time', 'night'), r('Take my medicine'), r('Break from the screen', 3, 'time', 'afternoon'), r('No smoking', 1, 'time', 'night'), r('No alcohol', 1, 'time', 'night')]],
  ['Work and home', [r('Study', 50, 'minute', 'evening'), r('Tidy up', 10, 'minute', 'evening'), r('Call family', 1, 'time', 'evening'), r('Write down spending', 1, 'time', 'night')]],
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

export const emptyBook = () => ({ v: 1, habits: [], log: {} });

export function addHabit(book, { name, amount, unit, slot, kind, days = EVERY_DAY }, today) {
  const id = `h${Math.max(0, ...book.habits.map((h) => +h.id.slice(1))) + 1}`;
  book.habits.push({ id, name: name.trim(), amount, unit, slot, ...(kind && { kind }), plan: [{ from: today, days: [...days] }], from: today });
  return id;
}

export function editHabit(book, id, { name, amount, unit, slot, days }, today) {
  const h = book.habits.find((x) => x.id === id), was = strokeOf(h.amount);
  Object.assign(h, { name: name.trim(), amount, unit, slot });
  if (String(planOn(h, today)) !== String(days)) h.plan = [...h.plan.filter((p) => p.from < today), { from: today, days: [...days] }]; // earlier days keep the old plan
  const now = book.log[today]?.[id];
  if (now) book.log[today][id] = [Math.min(goalOf(h), Math.round((now[0] * was) / strokeOf(amount))), goalOf(h)];
}

// It leaves the list from today; the days before stay in the register.
export function removeHabit(book, id, today) {
  book.habits.find((h) => h.id === id).until = today;
}

const planOn = (h, key) => h.plan.findLast((p) => p.from <= key)?.days ?? [];
export const isOn = (h, key) => key >= h.from && !(h.until && key >= h.until) && planOn(h, key).includes(weekday(key));
export const daysOf = (h, key) => planOn(h, key);
export const habitsOn = (book, key) => SLOTS.flatMap(([slot]) => book.habits.filter((h) => h.slot === slot && isOn(h, key)));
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

export const slotAt = (hour) => (hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : hour < 21 ? 'evening' : 'night');

// What to do now: this part of the day first, then what is late, then any time, then later.
export function nextUp(book, today, hour) {
  const order = ['morning', 'afternoon', 'evening', 'night'], now = order.indexOf(slotAt(hour));
  const rank = (h) => { const at = order.indexOf(h.slot); return at === now ? 0 : at < 0 ? 2 : at < now ? 1 : 3; };
  return habitsOn(book, today).filter((h) => stateOn(book, h, today, today) !== 'full').sort((a, b) => rank(a) - rank(b))[0];
}

// ---- Kept on this device only ----
export function load(store = localStorage) {
  const text = store.getItem(KEY);
  if (!text) return emptyBook();
  try {
    const book = JSON.parse(text);
    if (book?.v === 1 && Array.isArray(book.habits) && book.log) return book;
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
