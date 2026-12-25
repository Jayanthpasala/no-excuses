import { addDays, addHabit, amountText, change, dayKey, daysOf, editHabit, EVERY_DAY, goalOf, habitsOn, isOn, load, nextUp, READY, removeHabit, SLOTS, stateOn, streak, stroke, strokeOf, strokes, UNITS, weekday, words } from '/habits.js';

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...inside) => { const e = Object.assign(document.createElement(tag), props); e.append(...inside.filter((x) => x != null)); return e; };
const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const long = (key, options) => new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', ...options }).format(new Date(`${key}T00:00Z`));
let book = load(), today = dayKey(), day = today, end = today, editing = null, fresh = '';
let choosing = !book.habits.length; // the first visit: stay on the ready list until the person says start

// ---- Pen marks. Each stroke is a little uneven, always in the same way. ----
const TICK = 'M4 21 L12 30 L29 5';
const WOBBLE = [[0.6, -1], [-0.8, 0.6], [0.3, -0.4], [1, 0.8]];
function svg(paths, width, label) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', `0 0 ${width} 36`);
  s.setAttribute('class', 'tally');
  if (label) { s.setAttribute('role', 'img'); s.setAttribute('aria-label', label); } else s.setAttribute('aria-hidden', 'true');
  for (const [d, cls] of paths) { const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', d); p.setAttribute('class', cls); s.append(p); }
  return s;
}
function tally(goal, n, isNew) {
  if (goal === 1) return svg([[TICK, n ? `ink${isNew ? ' new' : ''}` : '']], 33);
  const paths = [];
  for (let i = 0; i < goal; i++) {
    const x = Math.floor(i / 5) * 48 + 6, k = i % 5, cls = i < n ? `ink${isNew && i === n - 1 ? ' new' : ''}` : '';
    if (k === 4) paths.push([`M${x - 4} 29 Q${x + 14} 17 ${x + 35} 6`, cls]);
    else { const [top, low] = WOBBLE[k], at = x + k * 9.5; paths.push([`M${at + top} ${4 + low} Q${at + low} 18 ${at - top} ${32 + top}`, cls]); }
  }
  const last = goal % 5;
  return svg(paths, Math.floor(goal / 5) * 48 + (last ? 6 + last * 9.5 : -6));
}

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
  fresh = by > 0 ? h.id : '';
  tell('');
  draw();
  fresh = '';
}

// ---- Today ----
const progress = (h, n) => {
  const goal = goalOf(h), each = strokeOf(h.amount), when = h.slot === 'any' ? '' : SLOTS.find(([k]) => k === h.slot)[1];
  const much = goal === 1 && h.unit === 'time' ? '' : n && n < goal ? `${n * each} of ${words(h.amount, h.unit)}` : words(h.amount, h.unit);
  return [much, when && (much ? when.toLowerCase() : when)].filter(Boolean).join(', ') || 'Any time';
};
const doText = (h) => (goalOf(h) === 1 ? 'Mark it done' : `Add ${words(strokeOf(h.amount), h.unit)}`);

let figure = null, figureOn = false;
async function showFigure(on) {
  $('now').classList.toggle('figure', on);
  if (on === figureOn) return;
  figureOn = on;
  figure?.destroy();
  figure = null;
  if (!on) return;
  try {
    const { showDrawing } = await import('/drawing.js');
    figure = await showDrawing($('figure'), 'man_squat_a', false, () => figureOn);
  } catch { figureOn = false; $('now').classList.remove('figure'); }
}

function draw() {
  const isToday = day === today, list = choosing ? [] : habitsOn(book, day), none = choosing || !book.habits.some((h) => !h.until);
  document.querySelector('main').classList.toggle('empty', choosing);
  $('day').textContent = NAMES[weekday(day)];
  $('date').replaceChildren(long(day, { day: 'numeric', month: 'long' }), isToday ? '' : make('button', { type: 'button', textContent: 'Back to today', onclick: () => go(today) }));

  const next = isToday && !choosing ? nextUp(book, today, new Date().getHours()) : null;
  $('now').hidden = !next;
  if (next) {
    const n = strokes(book, next, day);
    $('nowName').textContent = next.name;
    $('nowText').textContent = `Do this now. ${progress(next, n)}`;
    $('nowTally').replaceChildren(goalOf(next) > 1 ? tally(goalOf(next), n, fresh === next.id) : '');
    const done = make('button', { type: 'button', textContent: doText(next), className: next.kind ? '' : 'do', onclick: () => add(next) });
    $('nowDo').replaceChildren(...(next.kind ? [make('a', { href: '/live.html', className: 'do', textContent: 'Count with camera' }), done] : [done]));
  }
  showFigure(next?.kind === 'exercise');

  $('list').replaceChildren(...list.map((h) => {
    const n = strokes(book, h, day), goal = goalOf(h), full = stateOn(book, h, day, today) === 'full';
    const button = make('button', { type: 'button', className: 'mark', disabled: full, onclick: () => add(h) },
      make('span', {}, make('b', { textContent: h.name }), make('small', { textContent: progress(h, n) })), tally(goal, full ? goal : n, fresh === h.id));
    button.setAttribute('aria-label', `${h.name}, ${full ? 'done' : `${progress(h, n)}. ${doText(h)}`}`);
    button.dataset.id = h.id;
    return make('li', {}, button, make('button', { type: 'button', className: 'less', textContent: '−', hidden: !n, ariaLabel: `Take one back from ${h.name}`, onclick: () => add(h, -1) }));
  }));
  if (!$('said').textContent && list.length && isToday && !next) $('said').textContent = 'Everything is done. See you tomorrow.';
  if (!$('said').textContent && !list.length && !none) $('said').textContent = 'Nothing planned for this day.';
  $('first').hidden = !none;
  if (none) { $('first').querySelector('div')?.remove(); $('begin').before(readyList()); }
  $('begin').hidden = !choosing || !book.habits.some((h) => !h.until);
  register();
}

function go(key) {
  day = key;
  tell('');
  draw();
  scrollTo({ top: 0 });
}

// ---- Register ----
const wide = matchMedia('(min-width: 64rem)'), CELL = { full: 'done', half: 'half done', missed: 'missed', open: 'not done yet', off: 'not planned' };
function register() {
  const many = wide.matches ? 14 : 7, dates = Array.from({ length: many }, (_, i) => addDays(end, i - many + 1));
  const rows = book.habits.filter((h) => dates.some((d) => isOn(h, d)));
  $('table').replaceChildren(
    make('thead', {}, make('tr', {}, make('th', { scope: 'col', textContent: long(end, { month: 'long' }) }), ...dates.map((d) => {
      const b = make('button', { type: 'button', disabled: d > today, onclick: () => go(d) }, make('small', { textContent: NAMES[weekday(d)].slice(0, 2) }), String(+d.slice(8)));
      b.setAttribute('aria-pressed', String(d === day));
      b.setAttribute('aria-label', long(d, { weekday: 'long', day: 'numeric', month: 'long' }));
      return make('th', { scope: 'col' }, b);
    }))),
    make('tbody', {}, ...rows.map((h) => {
      const { run, atRisk } = streak(book, h, today);
      const note = h.until ? 'Removed' : atRisk ? `${run} ${run === 1 ? 'day' : 'days'}, at risk` : run ? `${run} ${run === 1 ? 'day' : 'days'}` : '';
      return make('tr', {}, make('th', { scope: 'row' }, h.name, note ? make('small', { className: atRisk && !h.until ? 'risk' : '', textContent: note }) : null), ...dates.map((d) => {
        const s = stateOn(book, h, d, today), cell = make('td', { className: s });
        if (s === 'full') cell.append(svg([[TICK, 'ink']], 33, CELL.full));
        else if (s === 'half') cell.append(svg([['M9 30 L23 6', 'ink']], 33, CELL.half));
        else { cell.textContent = s === 'missed' ? 'A' : s === 'off' && d >= h.from ? '–' : ''; cell.ariaLabel = CELL[s]; }
        return cell;
      }));
    })));
  $('on').disabled = end >= today;
  $('back').disabled = !book.habits.some((h) => h.from < dates[0]);
}
$('back').onclick = () => { end = addDays(end, -7); register(); };
$('on').onclick = () => { end = addDays(end, 7); if (end > today) end = today; register(); };
wide.onchange = register;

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
    } }, make('span', {}, make('b', { textContent: h.name }), make('small', { textContent: amountText(h) })), tally(1, have ? 1 : 0));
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
$('begin').onclick = () => { choosing = false; go(today); };
$('change').onclick = () => { manage(); $('manage').showModal(); $('manage').scrollTop = 0; };
document.querySelector('.shut').onclick = () => $('manage').close();
$('own').onclick = () => edit(null);

for (const [unit, many] of Object.entries(UNITS)) $('unit').add(new Option(many, unit));
for (const [slot, name] of SLOTS) $('slot').add(new Option(name, slot));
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
  $('slot').value = h?.slot ?? 'any';
  const days = h ? daysOf(h, today) : EVERY_DAY;
  for (const b of $('days').querySelectorAll('button')) b.setAttribute('aria-pressed', String(days.includes(+b.dataset.d)));
  $('remove').hidden = !h;
  $('wrong').textContent = '';
  $('edit').showModal();
}
$('form').onsubmit = (e) => {
  e.preventDefault();
  const days = [...$('days').querySelectorAll('[aria-pressed="true"]')].map((b) => +b.dataset.d).sort();
  const h = { name: $('name').value, amount: +$('amount').value, unit: $('unit').value, slot: $('slot').value, days };
  if (!h.name.trim()) { $('wrong').textContent = 'Give the habit a name.'; return; }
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
  tell(`${name} is removed. Its past days stay in the register.`, () => { save((b) => { delete b.habits.find((h) => h.id === id).until; }); refresh(); });
};

// ---- A new day, or a change made on another page ----
function wake() {
  const now = dayKey();
  if (now !== today) { if (day === today) day = now; if (end === today) end = now; today = now; }
  book = load();
  draw();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
addEventListener('pageshow', (e) => { if (e.persisted) wake(); });
addEventListener('storage', wake);
setInterval(() => { if (dayKey() !== today) wake(); }, 30000);

// ---- Like an app ----
navigator.serviceWorker?.register('/worker.js').catch(console.error);
navigator.storage?.persist?.().catch(() => {});
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  $('install').replaceChildren(make('button', { type: 'button', textContent: 'Add No Excuses to your home screen', onclick: () => e.prompt() }));
  $('install').hidden = false;
});
addEventListener('appinstalled', () => { $('install').hidden = true; });
if (!installed && /iPhone|iPad/.test(navigator.userAgent)) { $('install').textContent = 'To keep this on your home screen: tap Share, then Add to Home Screen.'; $('install').hidden = false; }
draw();
