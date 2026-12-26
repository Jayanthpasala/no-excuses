// Home: the one thing to do now, today's habits, the week, the plate.
import { by, everything, keepFresh } from '/all.js';
import { esc, LANGS, thali, tick } from '/bits.js';
import { showDrawing } from '/drawing.js';
import { addDays, change, dayKey, goalOf, habitsOn, stateOn, stroke, strokeOf, strokes, timeText, words } from '/habits.js';
import { eaten, helpWith, missing, onDay } from '/keep.js';
import { nextThing, weekOf } from '/next.js';
import { weekdayOf } from '/plan.js';

const main = document.getElementById('main');
let turn = 0, player, fresh = '';

// ---- The first visit: which language to argue in ----
function start() {
  document.body.classList.add('full');
  main.className = 'start';
  main.innerHTML = `<h1>Which language do we argue in?</h1><ul class="langs">${LANGS.map(([k, l], i) => `<li><button type="button" data-lang="${k}" lang="${k.slice(0, 2)}" aria-pressed="${!i}">${l}</button></li>`).join('')}</ul><div class="go"><button type="button" class="btn" id="go">Continue</button></div>`;
  main.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'go') { localStorage.setItem('lang', main.querySelector('[aria-pressed="true"]').dataset.lang); document.body.classList.remove('full'); scrollTo(0, 0); return draw(); }
    for (const o of main.querySelectorAll('.langs button')) o.setAttribute('aria-pressed', String(o === b));
  };
}

const me = () => { try { return JSON.parse(localStorage.getItem('account')); } catch { return null; } };

const LYING = /push_up|plank|bridge|superman|prone|crunch|bird_dog|dead_bug|leg_raise|childs|climber|floor_press|bench_press|twist|donkey|cat_cow|hip_thrust/;
const TILT = [[14, 4, 10, 96], [11, 3, 14, 97], [15, 5, 11, 95], [12, 3, 13, 97], [16, 4, 10, 96]];
function five(all) {
  const { book, today } = all, list = habitsOn(book, today).sort((a, b) => (stateOn(book, a, today, today) === 'full') - (stateOn(book, b, today, today) === 'full')).slice(0, 5);
  return list.map((h, i) => {
    const [a, b, c, d] = TILT[i], n = strokes(book, h, today), goal = goalOf(h), each = strokeOf(h.amount), full = stateOn(book, h, today, today) === 'full', on = full ? 1 : n / goal;
    const small = full ? 'Done' : goal === 1 ? (h.time ? timeText(h.time) : 'Tap when done') : `${n * each} of ${words(h.amount, h.unit)}`;
    return `<button type="button" data-id="${h.id}" ${full ? 'disabled' : ''} aria-label="${esc(h.name)}, ${small}"><svg viewBox="0 0 25 100" aria-hidden="true"><path class="pen todo" d="M${a} ${b}Q${a - 4} 50 ${c} ${d}"/><path class="pen ${fresh === h.id ? 'fresh' : ''}" pathLength="1" style="stroke-dasharray:${on ? `${on} 2` : '0 2'}" ${on ? '' : 'hidden'} d="M${a} ${b}Q${a - 4} 50 ${c} ${d}"/></svg>${esc(h.name)}<small>${small}</small></button>`;
  }).join('');
}

function register(all) {
  const { today, food, health } = all, days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const weeks = days.map((k) => { const w = weekOf(all, addDays(k, -weekdayOf(k))), i = weekdayOf(k); return { habits: w.marks[i], exercise: w.exercise[i] }; });
  const plate = days.map((k) => eaten(food, k)), row = (name, cells) => `<tr><th scope="row">${name}</th>${cells.map((c, i) => `<td class="${c === 'A' ? 'miss' : ''} ${i === 6 ? 'is' : ''}">${c}</td>`).join('')}</tr>`;
  const small = tick().replace('style="', 'style="height:1.5rem;vertical-align:middle;');
  return `<table class="reg"><thead><tr><th></th>${days.map((k, i) => `<th scope="col" class="${i === 6 ? 'is' : ''}">${['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'][weekdayOf(k)]}<br>${+k.slice(8)}</th>`).join('')}</tr></thead><tbody>
    ${row('Habits', weeks.map(({ habits: [n, of] }) => (of ? n : '')))}${row('Exercise', weeks.map(({ exercise: s }) => (s === 'done' ? small : s === 'some' ? '<span aria-label="Partly done">½</span>' : s === 'missed' ? 'A' : '')))}${row('Protein', plate.map((p) => (p.any ? p.protein : '')))}${row('Sleep', days.map((k) => onDay(health, 'sleep', k) ?? ''))}</tbody></table>`;
}

async function draw() {
  if (!localStorage.getItem('lang')) return start();
  const all = everything(), { today, book } = all, next = nextThing(all), on = habitsOn(book, today), kept = on.filter((h) => stateOn(book, h, today, today) === 'full').length;
  const plate = eaten(all.food, today), low = missing(plate, all.need), off = (all.health.report?.sample ? [] : all.health.report?.tests ?? []).filter((t) => t.flag === 'low' || t.flag === 'high');
  const go = { plan: () => '<a class="btn" href="/myweek.html">Set my week</a><a class="link" href="/live.html#squat">Try one exercise first</a>', exercise: () => `<a class="btn" href="/live.html#${next.ids.join(',')}">Start</a><a class="link" href="/talk.html#excuse">I have an excuse</a>`, habit: () => `<button type="button" class="btn" data-do="${next.habit.id}">${goalOf(next.habit) === 1 ? 'Mark it done' : `Add ${words(strokeOf(next.habit.amount), next.habit.unit)}`}</button><a class="link" href="/today.html">All habits</a>`, food: () => '<a class="btn" href="/talk.html">Say what you ate</a>', rest: () => '<a class="link" href="/week.html">See my week</a>' }[next.type]();
  main.className = 'home';
  main.onclick = tap;
  main.innerHTML = `
    <section class="now"><a class="me" href="/account.html">${esc((me()?.name || me()?.email || 'Account').split(/[ @]/)[0])}</a><p class="date">${new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}</p><h1>${esc(next.title)}</h1><div class="low"><div class="say"><p>${esc(next.say)}</p>${go}</div><div class="fig" aria-hidden="true"></div></div></section>
    <section class="pad"><div class="head"><h2>Today</h2><a class="link" href="/today.html">${on.length ? `${kept} of ${on.length} done` : 'Habits'}</a></div>${on.length ? `<div class="five">${five(all)}</div>` : '<p class="lead">Water, a walk, ten pages. Pick two or three small things and mark them here every day.</p><a class="btn gap" href="/today.html">Choose habits</a>'}</section>
    <section class="pad week"><div class="head"><h2>Last seven days</h2><a class="link" href="/week.html">My report</a></div>${register(all)}</section>
    <section class="pad eat"><a class="plate" href="/food.html">${thali(plate.bowls, false)}<div><h2>${!plate.any ? 'Your plate is empty' : low.length ? `Add ${helpWith(low)}` : 'A good plate today'}</h2><p class="quiet gap">${plate.any ? `${plate.protein} of about ${all.need} g protein so far.` : 'Say what you ate, or take a photo.'}</p></div></a></section>
    ${off.length ? `<section class="note"><h3>${esc(off[0].name)} is ${off[0].flag} in your report</h3><p class="quiet">${off.length > 1 ? `And ${off.length - 1} more. ` : ''}Ask a doctor about it at your next visit.</p><a class="link" href="/health.html">Open health</a></section>` : '<section class="note plain"><h3>Got a lab report?</h3><p class="quiet">Get it explained in simple words, in your language.</p><a class="link" href="/health.html">Open health</a></section>'}
    <p class="pad install" id="install" ${tip ? '' : 'hidden'}>${tip}</p>`;
  if (asking) installButton();
  fresh = '';
  const mine = ++turn, id = next.type === 'exercise' ? next.ids[0] : { plan: 'march', habit: 'march', food: 'squat', rest: 'childs_pose' }[next.type];
  player?.destroy(); player = null;
  main.querySelector('.now .fig').classList.toggle('lying', LYING.test(id) && !/wall|hanging/.test(id));
  const p = await showDrawing(main.querySelector('.now .fig'), `man_${by[id] ? id : 'squat'}_a`, by[id]?.loops, () => mine === turn).catch(() => null);
  if (mine === turn) player = p; else p?.destroy();
}
function tap(e) {
  const id = e.target.closest('[data-id]')?.dataset.id ?? e.target.closest('[data-do]')?.dataset.do;
  if (!id) return;
  change((b) => stroke(b, id, dayKey()));
  fresh = id;
  draw();
}

// ---- Like an app ----
let asking = null, tip = '';
function installButton() { const box = document.getElementById('install'); if (!box) return; const b = Object.assign(document.createElement('button'), { type: 'button', className: 'link', textContent: 'Add No Excuses to your home screen', onclick: () => asking.prompt() }); box.replaceChildren(b); box.hidden = false; }
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); asking = e; installButton(); });
addEventListener('appinstalled', () => { asking = null; const box = document.getElementById('install'); if (box) box.hidden = true; });
if (/iPhone|iPad/.test(navigator.userAgent) && !matchMedia('(display-mode: standalone)').matches && !navigator.standalone) tip = 'To keep this on your home screen: tap Share, then Add to Home Screen.';
navigator.storage?.persist?.().catch(() => {});
draw();
keepFresh(draw);
