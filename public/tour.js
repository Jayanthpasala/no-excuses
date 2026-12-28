// Looking around without a login: an example week of a made-up person, written with the same rules as a real one.
// It lives only in this browser under the account "tour", is never sent to the database, and cloud.js empties it when someone logs in.
import { act, keepRows } from './agent.js';
import { addDays, addHabit, change, dayKey, goalOf } from './habits.js';
import { addExcuse, addMeal, addNumber, excuses, food, health } from './keep.js';
import { BOOKS } from './merge.js';
import { keepOuting } from './outing.js';
import { changePlan, idsFor, markDone, setOf, startWeek, weekdayOf } from './plan.js';

const F = (name, count, unit, grams, protein, kcal, group) => ({ name, count, unit, grams, protein, kcal, group });
const IDLI = [F('idli', 3, 'piece', 135, 6, 183, 'grain'), F('sambar', 1, 'bowl', 200, 5, 120, 'protein')], EGGS = [F('boiled egg', 2, 'egg', 100, 13, 155, 'protein'), F('roti', 2, 'piece', 80, 6, 240, 'grain')];
const LUNCH = [F('rice', 1, 'bowl', 200, 5, 260, 'grain'), F('dal', 1, 'bowl', 200, 9, 200, 'protein'), F('curd', 1, 'bowl', 150, 5, 90, 'dairy')], DINNER = [F('roti', 3, 'piece', 120, 9, 360, 'grain'), F('paneer curry', 1, 'bowl', 150, 14, 300, 'protein'), F('beans fry', 1, 'bowl', 120, 3, 90, 'vegetable')];
const REPORT = {
  sample: true, lang: 'English', code: 'en-IN', questions: ['Do I need tablets for vitamin D, or is food and sunlight enough?', 'Should my haemoglobin be tested again, and when?'],
  say: 'Two results are outside the range. Your haemoglobin is a little low; it carries oxygen in the blood. Your vitamin D is low too; it helps your bones. Please show this report to a doctor.',
  tests: [
    { name: 'Haemoglobin', value: 11.2, unit: 'g/dL', low: 12, high: 15, range: '12 to 15', flag: 'low', about: 'Haemoglobin carries oxygen in your blood.' },
    { name: 'Vitamin D', value: 14, unit: 'ng/mL', low: 30, high: 100, range: '30 to 100', flag: 'low', about: 'Vitamin D helps your body use calcium for strong bones.' },
    { name: 'HbA1c', value: 5.4, unit: '%', low: 4, high: 5.6, range: '4 to 5.6', flag: 'fine', about: '' },
    { name: 'TSH', value: 2.1, unit: 'mIU/L', low: 0.4, high: 4, range: '0.4 to 4', flag: 'fine', about: '' },
  ],
};

export function fill({ today, hour, moves, lang = 'en-IN' }, store = localStorage) {
  const ago = (n) => addDays(today, -n), start = ago(24), d = weekdayOf(today), days = Array(7).fill(null);
  store.setItem('account', JSON.stringify({ uid: 'tour', name: 'Asha', email: '', day: today }));
  store.setItem('lang', lang);
  // Her week is laid out around today, so there is always an exercise day to try.
  for (const [n, kind] of [[0, 'legs'], [2, 'push'], [4, 'pull'], [5, 'whole']]) days[(d + n) % 7] = { kind, time: '' };
  changePlan((p) => {
    startWeek(p, days, { place: 'home', level: 1 }, start);
    p.from = start;
    for (let n = 1; n <= 24; n++) {
      const ids = idsFor(p, weekdayOf(ago(n)), moves);
      if (n === 5 || n === 12 || n === 16) continue; // days that got away
      for (const id of n === 2 ? ids.slice(0, 2) : ids) { const set = setOf(moves.find((m) => m.id === id)); markDone(p, ago(n), id, set.goal ?? set.seconds); }
    }
    p.tips = { push_up: `${ago(12)} sag` };
  }, today, store);
  change((b) => {
    const own = [['Exercise', 3, 'set', 'any', '', 'exercise'], ['Drink water', 8, 'glass', 'any'], ['Eat a fruit', 1, 'time', 'any'], ['Walk', 30, 'minute', 'evening', '18:30'], ['Read', 10, 'page', 'night']].map(([name, amount, unit, slot, time, kind]) => addHabit(b, { name, amount, unit, slot, time, kind }, start));
    for (let n = 1; n <= 24; n++) {
      const log = (b.log[ago(n)] = {});
      for (const [i, id] of own.entries()) { const goal = goalOf(b.habits.find((h) => h.id === id)), luck = (n * 7 + i * 5) % 11; if (luck > 1) log[id] = [luck === 2 ? Math.ceil(goal / 2) : goal, goal]; }
    }
  }, store);
  food.change((b) => {
    for (let n = 1; n <= 9; n++) { addMeal(b, ago(n), n % 3 ? IDLI : EGGS, 8); if (n !== 4) addMeal(b, ago(n), LUNCH, 13); if (n % 4) addMeal(b, ago(n), DINNER, 20); }
    if (hour >= 14) addMeal(b, today, LUNCH, 13);
  }, store);
  health.change((b) => {
    for (const [i, hours] of [6.5, 7, 5.5, 8, 7, 6, 7.5].entries()) addNumber(b, 'sleep', hours, ago(i + 1));
    addNumber(b, 'weight', 58, ago(6));
    b.report = { ...REPORT, at: ago(3) };
  }, store);
  excuses.change((b) => { for (const [n, why, said] of [[16, 'tired', 'I am too tired today'], [12, 'guests', 'Guests are at home'], [9, 'tired', 'My legs are tired'], [5, 'no time', 'I have no time today'], [2, 'tired', 'Only two, I am tired']]) addExcuse(b, ago(n), why, said); }, store);
  keepOuting({ id: `o${Date.parse(`${ago(3)}T13:05Z`)}`, day: ago(3), at: '18:35', mode: 'walk', metres: 2340, seconds: 1690, parts: [['walk', 2340, 1690]] }, store);
  // This morning she spoke to the coach once.
  const time = `${String(Math.min(hour, 8)).padStart(2, '0')}:00`, b = JSON.parse(store.getItem('habits')), water = b.habits.find((h) => h.name === 'Drink water').id, heard = 'I slept seven hours, had three idlis with sambar and a banana, and drank three glasses of water.';
  keepRows(act({ numbers: [{ key: 'sleep', value: 7 }], food: [...IDLI, F('banana', 1, 'piece', 100, 1, 90, 'fruit')], did: [{ id: water, name: 'Drink water', amount: 3, unit: 'glass' }] }, { today, hour: Math.min(hour, 8), time, moves, heard }, store).rows, { today, at: time, heard }, store);
}

const mine = () => { try { return JSON.parse(localStorage.getItem('account')); } catch { return null; } };
const moves = async () => (await (await fetch('/moves.json')).json()).moves;
// Starts the example week. A real account, or notes without an account, are never touched.
export async function enter() {
  const me = mine();
  if (me?.uid && me.uid !== 'tour') return true;
  if (!me && BOOKS.some((name) => name !== 'prefs' && localStorage.getItem(name))) return false;
  const all = await moves(), { clear } = await import('/cloud.js');
  clear();
  fill({ today: dayKey(), hour: new Date().getHours(), moves: all, lang: sessionStorage.getItem('tongue') ?? 'en-IN' });
  return true;
}

// ---- On every page of the tour ----
const WORDS = {
  look: ['You are here without a login.', 'This week belongs to Asha, who is made up. Log in with Google, and your own week starts today.', 'Keep looking'],
  spent: ['That was the free part for today.', 'The coach costs a little each time it talks. Log in with Google to go on. The camera coach works without a login all day.', 'Close'],
};
export function remind(why = 'look') {
  document.querySelector('.popin')?.remove();
  const box = document.createElement('aside'), [title, text, no] = WORDS[why];
  box.className = 'popin';
  box.setAttribute('role', 'status');
  box.innerHTML = `<div><b>${title}</b><p>${text}</p></div><div class="two"><a class="btn sun" href="/welcome#in">Continue with Google</a><button type="button" class="link">${no}</button></div>`;
  box.querySelector('button').onclick = () => box.remove();
  document.body.append(box);
}
export async function onPage() {
  if (mine().day !== dayKey()) { await enter(); return location.reload(); } // yesterday's example would look empty today
  const line = document.createElement('p');
  line.className = 'example';
  line.innerHTML = 'Asha’s example week <a href="/welcome#in">Log in for your own</a>';
  document.body.prepend(line);
  // The second page, and then every fifth: often enough to know, not on every tap.
  const seen = Number(sessionStorage.getItem('looked') ?? 0) + 1;
  sessionStorage.setItem('looked', seen);
  if (seen % 5 === 2) setTimeout(() => { if (!document.querySelector('.popin, dialog[open], [data-call]:not(button), [data-mood="hear"], [data-mood="say"]')) remind(); }, 3500);
}
