// My week: seven bands. Hold and drag one to swap days, tap one to change it.
import { dayKey } from '/habits.js';
import { bestSide, bodySvg, inWords, WORKS } from '/muscles.js';
import { addTo, canDo, changePlan, dayOf, DAYS, freshPlan, idsFor, loadPlan, setIds, setKind, swapDays, swapsFor, useWeek, weekdayOf, WEEKS } from '/plan.js';
import { drawStills, stillHtml } from '/still.js';
import { offer } from '/swap.js';

const $ = (id) => document.getElementById(id), NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const { moves } = await (await fetch('/moves.json')).json(), by = Object.fromEntries(moves.map((m) => [m.id, m]));
const today = dayKey(), HAVE = { dumbbells: 'Dumbbells', band: 'Band', pullUpBar: 'Pull-up bar', kettlebell: 'Kettlebell', bench: 'Bench', barbell: 'Barbell' };
let open = -1;
const plan = () => loadPlan(today) ?? freshPlan(today);
const change = (fn) => { changePlan(fn, today); show(); };

function show() {
  const p = plan(), week = Object.keys(WEEKS).find((k) => String(WEEKS[k][1]) === String(p.days)) ?? 'own';
  const choice = (id, options, now) => `<select id="${id}" aria-label="${{ week: 'Kind of week', place: 'Where', level: 'Level' }[id]}">${options.map(([v, t]) => `<option value="${v}" ${String(v) === String(now) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  $('sets').innerHTML = `<p>${choice('week', [...Object.entries(WEEKS).map(([k, [name]]) => [k, name]), ...(week === 'own' ? [['own', 'My own plan']] : [])], week)} at ${choice('place', [['home', 'home'], ['gym', 'the gym']], p.place)}, ${choice('level', [[1, 'starter'], [2, 'regular'], [3, 'strong']], p.level)} level.</p>${p.place === 'home' ? `<div class="have" role="group" aria-label="What I have at home">${Object.entries(HAVE).map(([k, t]) => `<button type="button" data-have="${k}" aria-pressed="${p.gear.includes(k)}">${t}</button>`).join('')}</div>` : ''}`;
  $('bands').innerHTML = p.days.map((k, i) => {
    const paint = DAYS[k].paint, ids = open === i ? idsFor(p, i, moves) : [];
    return `<section class="band ${k} ${i === weekdayOf(today) ? 'is' : ''}" data-i="${i}"><button type="button" aria-expanded="${open === i}" aria-label="${LONG[i]}, ${DAYS[k].name}"><span class="d">${NAMES[i]}</span><span class="big">${DAYS[k].name}</span>${paint.length ? `<span class="bd">${bodySvg({ main: paint }, bestSide({ main: paint }))}</span>` : ''}</button>${open === i ? `<div class="inside"><div class="kinds" role="group" aria-label="Kind of day">${Object.entries(DAYS).map(([key, d]) => `<button type="button" data-kind="${key}" aria-pressed="${key === k}">${d.name}</button>`).join('')}</div>${ids.length ? `<div class="pickd">${ids.map((id, j) => `<div class="ex">${stillHtml(id, j)}<div><b>${by[id].name}</b><span class="quiet">${inWords(WORKS[id].main)}</span></div><div><button type="button" class="link" data-change="${id}">Change</button><button type="button" class="link" data-drop="${id}">Remove</button></div></div>`).join('')}</div>` : ''}${k === 'rest' ? '' : '<button type="button" class="btn sun" data-add>Add an exercise</button>'}</div>` : ''}</section>`;
  }).join('');
  drawStills($('bands'));
}

$('sets').onchange = ({ target: t }) => change((p) => {
  if (t.id === 'week' && t.value !== 'own') useWeek(p, t.value);
  if (t.id === 'place' || t.id === 'level') { p[t.id] = t.id === 'level' ? +t.value : t.value; fits(p); }
});
$('sets').onclick = (e) => { const k = e.target.dataset.have; if (k) change((p) => { p.gear = p.gear.includes(k) ? p.gear.filter((g) => g !== k) : [...p.gear, k]; fits(p); }); };
// A day keeps the person's own list, minus what can no longer be done there.
function fits(p) { for (const d in p.own) { p.own[d] = p.own[d].filter((id) => canDo(by[id], p)); if (!p.own[d].length) delete p.own[d]; } }

let dragged = false;
$('bands').onclick = (e) => {
  const b = e.target.closest('button'), i = +e.target.closest('.band')?.dataset.i;
  if (!b || dragged) { dragged = false; return; }
  const { kind, change: old, drop } = b.dataset, p = plan(), ids = idsFor(p, i, moves);
  if (kind) return change((q) => setKind(q, i, kind));
  if (drop) return change((q) => (ids.length > 1 ? setIds(q, i, ids.filter((x) => x !== drop)) : setKind(q, i, 'rest')));
  if (old) return offer(`Instead of ${by[old].name.toLowerCase()}`, swapsFor(old, p, moves, ids), by, (other) => change((q) => setIds(q, i, ids.map((x) => (x === old ? other : x)))));
  if ('add' in b.dataset) return offer(`Add to ${LONG[i]}`, moves.filter((m) => canDo(m, p) && !ids.includes(m.id)).sort((a, c) => (dayOf(c) === p.days[i]) - (dayOf(a) === p.days[i])).map((m) => m.id), by, (id) => change((q) => addTo(q, i, id, moves)));
  open = open === i ? -1 : i;
  show();
  $('bands').children[i].firstElementChild.focus({ preventScroll: true });
};

// ---- Hold, then drag onto another day ----
let hold = null;
const bandAt = (y) => [...$('bands').children].find((s) => s !== hold.el && y >= s.getBoundingClientRect().top && y < s.getBoundingClientRect().bottom);
function lift() { hold.up = true; hold.el.classList.add('up'); navigator.vibrate?.(15); }
function letGo(swap) {
  if (!hold) return;
  clearTimeout(hold.timer);
  const { el, up, over } = hold;
  el.classList.remove('up'); el.style.transform = ''; over?.classList.remove('over');
  hold = null;
  if (!up) return;
  dragged = true;
  setTimeout(() => { dragged = false; }, 60);
  if (!swap || !over) return;
  const a = +el.dataset.i, b = +over.dataset.i;
  open = -1;
  change((p) => swapDays(p, a, b));
  $('said').textContent = `${LONG[a]} and ${LONG[b]} changed places.`;
}
$('bands').onpointerdown = (e) => {
  const el = e.target.closest('.band');
  if (e.button || !e.target.closest('.band > button')) return;
  hold = { el, y: e.clientY, touch: e.pointerType !== 'mouse' };
  hold.timer = setTimeout(lift, hold.touch ? 260 : 150);
};
addEventListener('pointermove', (e) => {
  if (!hold) return;
  const by_ = e.clientY - hold.y;
  if (!hold.up) { if (Math.abs(by_) > 8) { if (hold.touch) letGo(false); else { clearTimeout(hold.timer); lift(); } } return; }
  hold.el.style.transform = `translate(6px, ${by_}px) rotate(-1.5deg)`;
  const over = bandAt(e.clientY);
  if (over !== hold.over) { hold.over?.classList.remove('over'); over?.classList.add('over'); hold.over = over; }
});
addEventListener('pointerup', () => letGo(true));
addEventListener('pointercancel', () => letGo(false));
document.addEventListener('touchmove', (e) => { if (hold?.up) e.preventDefault(); }, { passive: false }); // no scrolling while a day is held
$('bands').oncontextmenu = (e) => { if (hold) e.preventDefault(); };
// Without a pointer: Alt and the arrow keys move a day.
$('bands').onkeydown = (e) => {
  const i = +e.target.closest('.band')?.dataset.i, to = i + { ArrowUp: -1, ArrowDown: 1 }[e.key];
  if (!e.altKey || !(to >= 0 && to < 7)) return;
  e.preventDefault(); open = -1; change((p) => swapDays(p, i, to)); $('bands').children[to].firstElementChild.focus();
};
show();
