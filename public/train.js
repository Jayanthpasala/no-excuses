// Exercise: the week on top, the chosen day open below.
import { addDays, dayKey, timeText } from '/habits.js';
import { bodySvg } from '/muscles.js';
import { kmText, MODES, sumText } from '/outing.js';
import { amountOf, changePlan, DAYS, distances, freshPlan, idsFor, leftOn, loadPlan, outingsOn, placeOn, setIds, stateOf, swapsFor, thatDay, weekdayOf } from '/plan.js';
import { drawStills, stillHtml } from '/still.js';
import { offer } from '/swap.js';

const $ = (id) => document.getElementById(id), NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const { moves } = await (await fetch('/moves.json')).json(), by = Object.fromEntries(moves.map((m) => [m.id, m]));
let today = dayKey(), open = today;
const TICK = '<svg viewBox="0 0 36 36" aria-label="Done"><path class="pen" d="M4 21 13 31 32 5"/></svg>';

function show() {
  const p = loadPlan(today) ?? freshPlan(today), monday = addDays(today, -weekdayOf(today)), d = weekdayOf(open), kind = p.days[d], ids = idsFor(p, d, moves), did = p.done[open] ?? {}, went = outingsOn(p, open);
  $('outside').innerHTML = `<h2>${went.length ? 'Outside' : 'Or go outside'}</h2>${went.map((r) => `<a class="went" href="/move.html#${r.id}"><b>${kmText(r.metres)} km</b><span>${sumText(distances({ outings: { r } }, [open])).replace(/^./, (c) => c.toUpperCase()).replace(/ [\d.]+ km/g, '') || 'A short one'}, at ${timeText(r.at)}</span></a>`).join('')}${open === today ? `<div class="stones">${Object.entries(MODES).map(([k, name]) => `<a class="stone" href="/move.html#${k}">${name}</a>`).join('')}</div>` : ''}`;
  $('outside').hidden = !went.length && open !== today;
  $('strip').innerHTML = NAMES.map((n, i) => { const key = addDays(monday, i), k = p.days[i], s = stateOf(p, key, today, moves); return `<button type="button" class="${k} ${key === today ? 'is' : ''}" data-key="${key}" aria-pressed="${key === open}"><span>${n}</span><b>${+key.slice(8)}</b><small>${s === 'done' ? TICK : s === 'missed' ? '<span class="miss">Missed</span>' : p.set ? DAYS[k].name.split(' ')[0] : ''}</small></button>`; }).join('');
  if (!p.set) {
    $('day').className = 'day push';
    $('day').innerHTML = '<div><h2>When can you exercise?</h2><p>Choose your own days, at home, in the gym or a mix. The exercises follow from that.</p></div>';
    $('todo').innerHTML = `<a class="btn sun" href="/myweek.html">Set my week</a><div class="links"><a class="link" href="/live.html#squat">Try one exercise first</a><a class="link" href="/library.html">All ${moves.length} exercises</a></div>`;
    return;
  }
  const name = kind === 'rest' ? 'Rest day' : `${DAYS[kind].name} day`;
  $('day').className = `day ${kind}`;
  $('day').innerHTML = `<div><h2>${name}</h2><p>${p.times[d] ? `<b>${timeText(p.times[d])}</b> ` : ''}${p.place === 'mix' && kind !== 'rest' ? `<b>${placeOn(p, d) === 'gym' ? 'In the gym' : 'At home'}</b><br>` : ''}${DAYS[kind].say}</p></div>${bodySvg({ main: DAYS[kind].paint })}`;
  const left = leftOn(p, open, moves);
  $('todo').innerHTML = ids.map((id, i) => `<div class="ex"><a href="/library.html#${id}">${stillHtml(id, i)}<span><b>${by[id].name}</b><span class="${did[id] ? 'did' : 'quiet'}">${did[id] ? 'Done' : amountOf(by[id])}</span></span></a>${did[id] ? TICK.replace('<svg', '<svg style="height:2rem"') : `<button type="button" class="link" data-id="${id}">Change</button>`}</div>`).join('')
    + (left.length && open === today ? `<a class="btn" href="/live.html#${left.join(',')}">${left.length < ids.length ? 'Carry on' : `Start ${name.toLowerCase()}`}</a>` : '')
    + (ids.length && !left.length ? `<p style="font-size:1.3rem;padding:1rem 0">${ids.some((id) => !did[id]) ? 'You went outside. That is the whole exercise for this day.' : 'All done. Well played.'}</p>` : '')
    + (!ids.length ? '<p style="font-size:1.3rem;padding:1.2rem 0 .3rem">Nothing to do. A walk is still a good idea.</p>' : '')
    + `<div class="links"><a class="link" href="/myweek.html">Change my week</a><a class="link" href="/library.html">All ${moves.length} exercises</a></div>`;
  drawStills();
}

$('strip').onclick = (e) => { const b = e.target.closest('button'); if (b) { open = b.dataset.key; show(); } };
$('todo').onclick = (e) => {
  const id = e.target.closest('button')?.dataset.id;
  if (!id) return;
  const p = loadPlan(today) ?? freshPlan(today), d = weekdayOf(open), ids = idsFor(p, d, moves);
  offer(`Instead of ${by[id].name.toLowerCase()}`, swapsFor(id, thatDay(p, d), moves, ids), by, (other) => { changePlan((q) => setIds(q, d, ids.map((x) => (x === id ? other : x))), today); show(); });
};
addEventListener('storage', show);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (today !== dayKey()) open = today = dayKey(); show(); } });
show();
