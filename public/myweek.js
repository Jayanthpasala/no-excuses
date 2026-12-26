// My week. First the person says which days, where, and how strong; a time is optional. No day is chosen for them.
// Then seven bands: hold and drag one to swap days, tap one to change it.
import { esc } from '/bits.js';
import { dayKey, timeText } from '/habits.js';
import { bestSide, bodySvg, inWords, WORKS } from '/muscles.js';
import { addTo, canDo, changePlan, dayOf, DAYS, freshPlan, idsFor, loadPlan, placeOn, setIds, setKind, setTime, setWhere, startWeek, swapDays, swapsFor, thatDay, weekdayOf } from '/plan.js';
import { drawStills, stillHtml } from '/still.js';
import { offer } from '/swap.js';

const $ = (id) => document.getElementById(id), NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const { moves } = await (await fetch('/moves.json')).json(), by = Object.fromEntries(moves.map((m) => [m.id, m]));
const today = dayKey(), HAVE = { dumbbells: 'Dumbbells', band: 'Band', pullUpBar: 'Pull-up bar', kettlebell: 'Kettlebell', bench: 'Bench', barbell: 'Barbell' };
let open = -1, again = false, draft = null;
const plan = () => loadPlan(today) ?? freshPlan(today);
const change = (fn) => { changePlan(fn, today); show(); };

function show() {
  const p = plan();
  $('setup').hidden = p.set && !again; $('mine').hidden = !$('setup').hidden;
  if (!$('setup').hidden) return ask(p);
  const choice = (id, options, now) => `<select id="${id}" aria-label="${{ place: 'Where', level: 'Level' }[id]}">${options.map(([v, t]) => `<option value="${v}" ${String(v) === String(now) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  $('sets').innerHTML = `<p>At ${choice('place', [['home', 'home'], ['gym', 'the gym'], ['mix', 'home and the gym']], p.place)}, ${choice('level', [[1, 'starter'], [2, 'regular'], [3, 'strong']], p.level)} level.</p><button type="button" class="link" id="redo">Set my whole week again</button>${p.place === 'mix' ? '<p class="mixed">Tap a day to say home or gym. What do you have at home?</p>' : ''}${p.place !== 'gym' ? `<div class="have" role="group" aria-label="What I have at home">${Object.entries(HAVE).map(([k, t]) => `<button type="button" data-have="${k}" aria-pressed="${p.gear.includes(k)}">${t}</button>`).join('')}</div>` : ''}`;
  $('bands').innerHTML = p.days.map((k, i) => {
    const paint = DAYS[k].paint, ids = open === i ? idsFor(p, i, moves) : [];
    return `<section class="band ${k} ${i === weekdayOf(today) ? 'is' : ''}" data-i="${i}"><button type="button" aria-expanded="${open === i}" aria-label="${LONG[i]}, ${DAYS[k].name}${p.times[i] ? `, ${timeText(p.times[i])}` : ''}${k !== 'rest' && p.place === 'mix' ? `, ${placeOn(p, i) === 'gym' ? 'gym' : 'home'}` : ''}"><span class="d">${NAMES[i]}${k === 'rest' ? '' : `<small>${p.times[i] ? timeText(p.times[i]) : 'Any time'}</small>`}</span><span class="big">${DAYS[k].name}${k !== 'rest' && p.place === 'mix' ? `<small>${placeOn(p, i) === 'gym' ? 'In the gym' : 'At home'}</small>` : ''}</span>${paint.length ? `<span class="bd">${bodySvg({ main: paint }, bestSide({ main: paint }))}</span>` : ''}</button>${open === i ? `<div class="inside">${k === 'rest' ? '' : `${p.place === 'mix' ? `<div class="kinds" role="group" aria-label="Where on ${LONG[i]}">${[['home', 'At home'], ['gym', 'In the gym']].map(([w, t]) => `<button type="button" data-where="${w}" aria-pressed="${w === placeOn(p, i)}">${t}</button>`).join('')}</div>` : ''}<label class="at"><span>My time<small>Only if you want one</small></span> <input type="time" data-time value="${esc(p.times[i])}"></label>`}<div class="kinds" role="group" aria-label="Kind of day">${Object.entries(DAYS).map(([key, d]) => `<button type="button" data-kind="${key}" aria-pressed="${key === k}">${d.name}</button>`).join('')}</div>${ids.length ? `<div class="pickd">${ids.map((id, j) => `<div class="ex">${stillHtml(id, j)}<div><b>${by[id].name}</b><span class="quiet">${inWords(WORKS[id].main)}</span></div><div><button type="button" class="link" data-change="${id}">Change</button><button type="button" class="link" data-drop="${id}">Remove</button></div></div>`).join('')}</div>` : ''}${k === 'rest' ? '' : '<button type="button" class="btn sun" data-add>Add an exercise</button>'}</div>` : ''}</section>`;
  }).join('');
  drawStills($('bands'));
}

$('sets').onchange = ({ target: t }) => change((p) => {
  if (t.id === 'place' || t.id === 'level') { p[t.id] = t.id === 'level' ? +t.value : t.value; fits(p); }
});
$('sets').onclick = (e) => { const k = e.target.dataset.have; if (e.target.id === 'redo') { again = true; show(); scrollTo(0, 0); } if (k) change((p) => { p.gear = p.gear.includes(k) ? p.gear.filter((g) => g !== k) : [...p.gear, k]; fits(p); }); };
// A day keeps the person's own list, minus what can no longer be done there.
function fits(p) { for (const d in p.own) { p.own[d] = p.own[d].filter((id) => canDo(by[id], thatDay(p, +d))); if (!p.own[d].length) delete p.own[d]; } }

$('bands').onchange = (e) => { if ('time' in e.target.dataset) { const i = +e.target.closest('.band').dataset.i, time = e.target.value; changePlan((p) => setTime(p, i, time), today); $('bands').children[i].querySelector('.d small').textContent = time ? timeText(time) : 'Any time'; } };

// ---- The first set-up. Everything starts empty and is asked. ----
function ask(p = plan()) {
  draft ??= { days: p.days.map((k, i) => (k === 'rest' ? null : { time: p.times[i], kind: k, where: p.where[i] })), place: p.place, level: p.level, gear: [...p.gear] };
  const { days, place, level, gear } = draft, one = days.find((d) => d?.time)?.time, bare = days.some((d) => d && !d.time);
  const pickOne = (name, list, now) => `<div class="picks" role="group" aria-labelledby="ask-${name}">${list.map(([v, t, say]) => `<button type="button" data-${name}="${v}" aria-pressed="${String(v) === String(now)}"><b>${t}</b>${say ? `<small>${say}</small>` : ''}</button>`).join('')}</div>`;
  $('setup').innerHTML = `<header><h1>When can you exercise?</h1><p>Tap the days that suit you. A time is optional: leave it empty to go any time that day.</p></header>
  <div class="when">${days.map((d, i) => `<div class="row ${d ? 'on' : ''}" data-i="${i}"><button type="button" data-day aria-pressed="${!!d}">${LONG[i]}</button>${d ? `<input type="time" data-at aria-label="Time on ${LONG[i]}, optional" value="${esc(d.time)}"><select data-kind aria-label="What to train on ${LONG[i]}"><option value="">Coach chooses the training</option>${Object.entries(DAYS).filter(([k]) => k !== 'rest').map(([k, t]) => `<option value="${k}" ${k === d.kind ? 'selected' : ''}>${t.name}</option>`).join('')}</select>` : '<span>Free</span>'}</div>`).join('')}</div>
  <button type="button" class="link" id="same" ${one && bare ? '' : 'hidden'}>${one ? `Use ${timeText(one)} for the other days too` : ''}</button>
  <h2 id="ask-place">Where?</h2>${pickOne('place', [['home', 'At home'], ['gym', 'In a gym'], ['mix', 'A mix', 'Some days each']], place)}
  ${place === 'mix' ? (days.some(Boolean) ? `<p>Tap the days you go to the gym. The others are at home.</p><div class="have" role="group" aria-label="My gym days">${days.map((d, i) => (d ? `<button type="button" data-gym="${i}" aria-pressed="${d.where === 'gym'}">${LONG[i]}</button>` : '')).join('')}</div>` : '<p>Choose your days above first. Then say which ones are in the gym.</p>') : ''}
  ${['home', 'mix'].includes(place) ? `<p>Tap what you have at home. Nothing is fine too.</p><div class="have" role="group" aria-label="What I have at home">${Object.entries(HAVE).map(([k, t]) => `<button type="button" data-have="${k}" aria-pressed="${gear.includes(k)}">${t}</button>`).join('')}</div>` : ''}
  <h2 id="ask-level">How fit are you now?</h2>${pickOne('level', [[1, 'Starting', 'New, or after a long break'], [2, 'Regular', 'Most weeks'], [3, 'Strong', 'Push-ups are easy']], level)}
  <p id="lacks" role="alert"></p><button type="button" class="btn sun" id="make">Make my week</button>${again ? '<button type="button" class="link" id="keepold">Keep my week as it was</button>' : ''}`;
}
$('setup').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const i = +b.closest('.row')?.dataset.i, { place, level, have, gym } = b.dataset;
  if (b.id === 'keepold') { again = false; draft = null; return show(); }
  if (b.id === 'make') return make();
  if ('day' in b.dataset) draft.days[i] = draft.days[i] ? null : { time: '', kind: '', where: '' };
  if (b.id === 'same') { const t = draft.days.find((d) => d?.time).time; for (const d of draft.days) if (d && !d.time) d.time = t; }
  if (place) draft.place = place;
  if (level) draft.level = +level;
  if (have) draft.gear = draft.gear.includes(have) ? draft.gear.filter((g) => g !== have) : [...draft.gear, have];
  if (gym) draft.days[gym].where = draft.days[gym].where === 'gym' ? 'home' : 'gym';
  const back = gym ? `[data-gym="${gym}"]` : 'day' in b.dataset ? `.row[data-i="${i}"] [data-day]` : place ? `[data-place="${place}"]` : level ? `[data-level="${level}"]` : have ? `[data-have="${have}"]` : '#make';
  ask(); $('setup').querySelector(back).focus({ preventScroll: true });
};
$('setup').onchange = (e) => {
  const d = draft.days[+e.target.closest('.row')?.dataset.i];
  if (!d) return;
  if ('kind' in e.target.dataset) d.kind = e.target.value;
  else { d.time = e.target.value; const one = d.time || draft.days.find((x) => x?.time)?.time; $('same').hidden = !(one && draft.days.some((x) => x && !x.time)); $('same').textContent = one ? `Use ${timeText(one)} for the other days too` : ''; }
};
function make() {
  const { days, place, level, gear } = draft;
  const [lacks, at] = !days.some(Boolean) ? ['Choose at least one day.', '[data-day]'] : !place ? ['Say where you exercise.', '[data-place]'] : place === 'mix' && !days.some((d) => d?.where === 'gym') ? ['Tap at least one gym day, or choose At home.', '[data-gym]'] : !level ? ['Say how fit you are now.', '[data-level]'] : [];
  if (lacks) { $('lacks').textContent = lacks; const el = $('setup').querySelector(at); el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'center' }); return; }
  again = false; draft = null; open = -1;
  change((p) => startWeek(p, days, { place, level, gear }, today));
  scrollTo(0, 0);
}

let dragged = false;
$('bands').onclick = (e) => {
  const b = e.target.closest('button'), i = +e.target.closest('.band')?.dataset.i;
  if (!b || dragged) { dragged = false; return; }
  const { kind, change: old, drop, where } = b.dataset, p = plan(), ids = idsFor(p, i, moves);
  if (kind) return change((q) => setKind(q, i, kind));
  if (where) return change((q) => { setWhere(q, i, where); fits(q); });
  if (drop) return change((q) => (ids.length > 1 ? setIds(q, i, ids.filter((x) => x !== drop)) : setKind(q, i, 'rest')));
  if (old) return offer(`Instead of ${by[old].name.toLowerCase()}`, swapsFor(old, thatDay(p, i), moves, ids), by, (other) => change((q) => setIds(q, i, ids.map((x) => (x === old ? other : x)))));
  if ('add' in b.dataset) return offer(`Add to ${LONG[i]}`, moves.filter((m) => canDo(m, thatDay(p, i)) && !ids.includes(m.id)).sort((a, c) => (dayOf(c) === p.days[i]) - (dayOf(a) === p.days[i])).map((m) => m.id), by, (id) => change((q) => addTo(q, i, id, moves)));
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
// Another page or phone changed the week.
addEventListener('storage', () => { if (hold || $('swap').open || again) return; if (plan().set) draft = null; show(); });
