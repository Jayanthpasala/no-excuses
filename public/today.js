import { addDays, addHabit, amountText, change, dayKey, daysOf, editHabit, EVERY_DAY, goalOf, habitsOn, isOn, load, nextUp, READY, removeHabit, setHabitTime, slotAt, SLOTS, stateOn, streak, stroke, strokeOf, strokes, timeText, UNITS, weekday, words } from '/habits.js';
import { GO, goLink, kindOfHabit } from '/outing.js';

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...inside) => { const e = Object.assign(document.createElement(tag), props); e.append(...inside.filter((x) => x != null)); return e; };
const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const long = (key, options) => new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', ...options }).format(new Date(`${key}T00:00Z`));
let book = load(), today = dayKey(), day = today, shown = today.slice(0, 7), editing = null;
let choosing = !book.habits.length; // the first visit: stay on the ready list until the person says start
const painted = new Map(); // how full each strip was drawn last, so new paint can run in from there
const TICK = '<svg viewBox="0 0 36 30" aria-hidden="true"><path d="M4 16 13 25 32 4"/></svg>';
const mark = (html) => { const t = make('span', { className: 'tick' }); t.innerHTML = html; return t; };

// ---- Saving ----
function save(fn) {
  try {
    const out = change(fn);
    book = load();
    return out;
  } catch (error) {
    console.error(error);
    tell('This phone would not save that. Free some space, or leave private browsing, then try again.');
  }
}
let undoing;
function tell(text, undo) {
  clearTimeout(undoing);
  $('said').replaceChildren(text, ...(undo ? [' ', make('button', { type: 'button', textContent: 'Undo', onclick: () => { tell(''); undo(); } })] : []));
  if (undo) undoing = setTimeout(() => tell(''), 10000);
}
function add(h, by = 1) {
  save((b) => stroke(b, h.id, day, by));
  tell('');
  draw();
  document.querySelector(`[data-id="${h.id}"]${by < 0 && strokes(book, h, day) ? ' ~ .less' : ''}`)?.focus({ preventScroll: true });
}

// ---- One day: every habit is a strip that is painted blue, a stroke for each tap ----
const progress = (h, n) => {
  const goal = goalOf(h), each = strokeOf(h.amount), when = h.time ? timeText(h.time) : h.slot === 'any' ? '' : SLOTS.find(([k]) => k === h.slot)[1];
  const much = goal === 1 && h.unit === 'time' ? '' : n && n < goal ? `${n * each} of ${words(h.amount, h.unit)}` : words(h.amount, h.unit);
  return [much, when && (much && !h.time ? when.toLowerCase() : when)].filter(Boolean).join(', ') || 'Any time';
};
const doText = (h) => (goalOf(h) === 1 ? 'Mark it done' : `Add ${words(strokeOf(h.amount), h.unit)}`);
const share = (key) => { const on = habitsOn(book, key); return on.length ? on.reduce((n, h) => { const s = stateOn(book, h, key, today); return n + (s === 'full' ? 1 : s === 'half' ? Math.min(0.9, strokes(book, h, key) / (book.log[key][h.id][1] || 1)) : 0); }, 0) / on.length : null; };

function strip(h, next) {
  const n = strokes(book, h, day), goal = goalOf(h), full = stateOn(book, h, day, today) === 'full', part = full ? 1 : n / goal, key = `${day} ${h.id}`, before = painted.get(key) ?? part;
  const face = (cls) => make('span', { className: cls }, make('b', { textContent: h.name }), make('small', { textContent: progress(h, n) }), full ? mark(TICK) : null);
  const paint = face('coat'), button = make('button', { type: 'button', className: 'mark', disabled: full, onclick: () => add(h) }, face('bare'), paint);
  paint.ariaHidden = 'true';
  button.style.setProperty('--steps', goal);
  button.style.setProperty('--p', before);
  if (before !== part) requestAnimationFrame(() => requestAnimationFrame(() => button.style.setProperty('--p', part)));
  painted.set(key, part);
  button.setAttribute('aria-label', `${h.name}, ${full ? 'done' : `${progress(h, n)}. ${doText(h)}`}`);
  button.dataset.id = h.id;
  return make('li', { className: `${full ? 'full' : ''} ${next ? 'next1' : ''}` }, button, n ? make('button', { type: 'button', className: 'less', textContent: '−', ariaLabel: `Take one back from ${h.name}`, onclick: () => add(h, -1) }) : null, day === today && !full && kindOfHabit(h) ? make('a', { className: 'link goes', href: goLink(h, n), textContent: GO[kindOfHabit(h)] }) : null);
}
function draw() {
  const isToday = day === today, list = choosing ? [] : habitsOn(book, day), none = choosing || !book.habits.some((h) => !h.until), done = list.filter((h) => stateOn(book, h, day, today) === 'full').length;
  $('main').classList.toggle('empty', choosing);
  $('day').textContent = choosing ? 'Paint your day blue' : isToday ? 'Today' : NAMES[weekday(day)];
  const jump = (text, key) => make('button', { type: 'button', className: 'link', textContent: text, onclick: () => go(key) });
  $('date').replaceChildren(...(choosing ? [] : [long(day, { weekday: isToday ? 'long' : undefined, day: 'numeric', month: 'long' }), isToday ? (book.habits.some((h) => h.from < today) ? jump('Yesterday', addDays(today, -1)) : '') : jump('Back to today', today)]));
  $('tallyup').replaceChildren(...(list.length ? [String(done), make('span', { textContent: `of ${list.length} done` })] : []));
  const next = isToday && !choosing ? nextUp(book, today, new Date().getHours()) : null;
  $('list').replaceChildren(...list.map((h) => strip(h, next?.id === h.id)));
  if (!$('said').textContent && list.length && isToday && !next) $('said').textContent = 'The whole day is blue. See you tomorrow.';
  if (!$('said').textContent && !list.length && !none) $('said').textContent = 'Nothing planned for this day.';
  $('first').hidden = !none;
  if (none) { $('first').querySelector('div')?.remove(); $('begin').before(readyList()); }
  $('begin').hidden = !choosing || !book.habits.some((h) => !h.until);
  past();
  if (isToday && !none) import('/then.js').then((m) => m.showNext($('then'), 'habit')).catch(console.error); else $('then').hidden = true;
}

function go(key) {
  day = key;
  shown = key.slice(0, 7);
  tell('');
  draw();
  scrollTo({ top: 0 });
}

// ---- The month, and the chain of each habit ----
const wide = matchMedia('(min-width: 60rem)'), CELL = { full: 'done', half: 'half done', missed: 'missed', open: 'not done yet', off: 'not planned' };
const nextMonth = (m, by) => { const [y, n] = m.split('-').map(Number); return new Date(Date.UTC(y, n - 1 + by, 1)).toISOString().slice(0, 7); };
function past() {
  const first = `${shown}-01`, days = new Date(Date.UTC(+shown.slice(0, 4), +shown.slice(5), 0)).getUTCDate(), from = book.habits.map((h) => h.from).sort()[0] ?? today;
  $('month').textContent = long(first, { month: 'long', year: shown.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric' });
  $('grid').replaceChildren(...[1, 2, 3, 4, 5, 6, 0].map((d) => make('span', { textContent: NAMES[d].slice(0, 2), ariaHidden: 'true' })), ...Array.from({ length: days }, (_, i) => {
    const key = addDays(first, i), n = key < from || key > today ? null : share(key), b = make('button', { type: 'button', textContent: String(i + 1), disabled: key > today || key < from, onclick: () => go(key) });
    if (!i) b.style.gridColumnStart = (weekday(key) + 6) % 7 + 1;
    b.style.setProperty('--p', n ?? 0);
    if (n > 0.65) b.classList.add('lit');
    if (n === 0 && key < today) b.classList.add('lost');
    if (key === today) b.classList.add('now1');
    b.setAttribute('aria-pressed', String(key === day));
    b.setAttribute('aria-label', `${long(key, { weekday: 'long', day: 'numeric', month: 'long' })}${n === null ? '' : `, ${Math.round(n * 100)} percent done`}`);
    return b;
  }));
  $('on').disabled = shown >= today.slice(0, 7);
  $('back').disabled = shown <= from.slice(0, 7);
  const many = wide.matches ? 21 : 14, dates = Array.from({ length: many }, (_, i) => addDays(today, i - many + 1));
  $('chains').replaceChildren(...book.habits.filter((h) => !h.until).map((h) => ({ h, ...streak(book, h, today) })).sort((a, b) => b.run - a.run).map(({ h, run, atRisk }) => {
    const links = make('span', { className: 'links' });
    links.setAttribute('role', 'img');
    links.setAttribute('aria-label', `Last ${many} days: ${dates.filter((d) => stateOn(book, h, d, today) === 'full').length} done`);
    links.append(...dates.map((d) => make('i', { className: stateOn(book, h, d, today), title: `${long(d, { day: 'numeric', month: 'short' })}, ${CELL[stateOn(book, h, d, today)]}` })));
    const b = make('button', { type: 'button', className: 'link', textContent: h.name, ariaLabel: `Change ${h.name}`, onclick: () => edit(h) });
    return make('li', {}, b, make('span', { className: `run ${atRisk ? 'risk' : ''}` }, make('b', { textContent: String(run) }), `${run === 1 ? ' day' : ' days'}${atRisk ? ', at risk' : ''}`), links);
  }));
}
$('back').onclick = () => { shown = nextMonth(shown, -1); past(); };
$('on').onclick = () => { shown = nextMonth(shown, 1); past(); };
wide.onchange = past;

// ---- Adding and changing ----
function readyList() {
  const box = make('div');
  box.append(...READY.map(([title, list]) => make('div', { className: 'group' }, make('h3', { textContent: title }), make('ul', {}, ...list.map((h) => {
    const have = book.habits.find((x) => !x.until && x.name.toLowerCase() === h.name.toLowerCase());
    const b = make('button', { type: 'button', onclick: () => {
      if (have) { save((k) => removeHabit(k, have.id, today)); } else save((k) => addHabit(k, h, today));
      const top = $('manage').scrollTop;
      refresh();
      $('manage').scrollTop = top;
      (($('manage').open ? $('manage') : document).querySelector(`[data-ready="${h.name}"]`))?.focus({ preventScroll: true });
    } }, make('span', {}, make('b', { textContent: h.name }), make('small', { textContent: amountText(h) })), have ? mark(TICK) : null);
    b.dataset.ready = h.name;
    b.setAttribute('aria-pressed', String(!!have));
    return make('li', {}, b);
  })))));
  return box;
}
function manage() {
  const mine = book.habits.filter((h) => !h.until);
  $('mine').replaceChildren(...mine.map((h) => make('li', {}, make('span', { textContent: h.name }), make('button', { type: 'button', textContent: 'Change', ariaLabel: `Change ${h.name}`, onclick: () => edit(h) }))));
  $('ready').replaceChildren(readyList());
}
function refresh() {
  if ($('manage').open) manage();
  draw();
}
$('begin').onclick = () => { choosing = false; go(today); askTimes(); };
// Every habit with its own clock. Nothing is filled in: an empty one means any time.
function askTimes() {
  $('clock').replaceChildren(...book.habits.filter((h) => !h.until).map((h) => {
    const at = make('input', { type: 'time', value: h.time ?? '', onchange: () => { save((b) => setHabitTime(b, h.id, at.value)); draw(); } });
    return make('li', {}, make('label', {}, make('span', { textContent: h.name }), at));
  }));
  $('times').showModal();
}
$('setTimes').onclick = askTimes;
$('timesDone').onclick = () => $('times').close();
$('change').onclick = () => { manage(); $('manage').showModal(); $('manage').scrollTop = 0; };
document.querySelector('.shut').onclick = () => $('manage').close();
$('own').onclick = () => edit(null);

for (const [unit, many] of Object.entries(UNITS)) $('unit').add(new Option(many, unit));
for (const [slot, name] of SLOTS) $('slot').add(new Option(name, slot));
$('slot').add(new Option('At my own time', 'time'));
const clockOnly = () => { $('atbox').hidden = $('slot').value !== 'time'; };
$('slot').onchange = () => { clockOnly(); if ($('slot').value === 'time') $('at').focus(); };
for (const d of [1, 2, 3, 4, 5, 6, 0]) {
  const b = make('button', { type: 'button', textContent: NAMES[d].slice(0, 2), ariaLabel: NAMES[d], onclick: () => b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')) });
  b.dataset.d = d;
  $('days').append(b);
}
function edit(h) {
  editing = h;
  $('editTitle').textContent = h ? 'Change habit' : 'Your own habit';
  $('name').value = h?.name ?? '';
  $('amount').value = h?.amount ?? 1;
  $('unit').value = h?.unit ?? 'time';
  $('slot').value = h?.time ? 'time' : h?.slot ?? 'any';
  $('at').value = h?.time ?? '';
  clockOnly();
  const days = h ? daysOf(h, today) : EVERY_DAY;
  for (const b of $('days').querySelectorAll('button')) b.setAttribute('aria-pressed', String(days.includes(+b.dataset.d)));
  $('remove').hidden = !h;
  $('wrong').textContent = '';
  $('edit').showModal();
}
$('form').onsubmit = (e) => {
  e.preventDefault();
  const days = [...$('days').querySelectorAll('[aria-pressed="true"]')].map((b) => +b.dataset.d).sort();
  const time = $('slot').value === 'time' ? $('at').value : '', h = { name: $('name').value, amount: +$('amount').value, unit: $('unit').value, slot: time ? slotAt(+time.slice(0, 2)) : $('slot').value, time, days };
  if (!h.name.trim()) { $('wrong').textContent = 'Give the habit a name.'; return; }
  if (h.slot === 'time') { $('wrong').textContent = 'Set the time, or choose Any time.'; return; }
  if (!days.length) { $('wrong').textContent = 'Choose at least one day.'; return; }
  save((b) => (editing ? editHabit(b, editing.id, h, today) : addHabit(b, h, today)));
  $('edit').close();
  refresh();
};
$('cancel').onclick = () => $('edit').close();
$('remove').onclick = () => {
  const { id, name } = editing;
  save((b) => removeHabit(b, id, today));
  $('edit').close();
  $('manage').close();
  refresh();
  tell(`${name} is removed. Its past days stay in the calendar.`, () => { save((b) => { delete b.habits.find((h) => h.id === id).until; }); refresh(); });
};

// ---- A new day, or a change made on another page ----
function wake() {
  const now = dayKey();
  if (now !== today) { if (day === today) day = now; if (shown === today.slice(0, 7)) shown = now.slice(0, 7); today = now; }
  book = load();
  draw();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
addEventListener('pageshow', (e) => { if (e.persisted) wake(); });
addEventListener('storage', wake);
setInterval(() => { if (dayKey() !== today) wake(); }, 30000);

draw();
