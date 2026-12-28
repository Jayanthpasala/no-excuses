// Home: the one thing to do now, the reports, today's habits, the plate.
import { by, everything, keepFresh } from '/all.js';
import { esc, langName, LANGS, scale, thali, tick } from '/bits.js';
import { showDrawing } from '/drawing.js';
import { addDays, change, dayKey, goalOf, habitsOn, stateOn, stroke, strokeOf, strokes, timeText, words } from '/habits.js';
import { eaten, helpWith, missing, onDay } from '/keep.js';
import { nextThing, weekOf } from '/next.js';
import { distances, halfOf, weekdayOf } from '/plan.js';

const main = document.getElementById('main');
let fresh = '';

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

const TILT = [[14, 4, 10, 96], [11, 3, 14, 97], [15, 5, 11, 95], [12, 3, 13, 97], [16, 4, 10, 96]];
function five(all) {
  const { book, today } = all, list = habitsOn(book, today).sort((a, b) => (stateOn(book, a, today, today) === 'full') - (stateOn(book, b, today, today) === 'full')).slice(0, 5);
  return list.map((h, i) => {
    const [a, b, c, d] = TILT[i], n = strokes(book, h, today), goal = goalOf(h), each = strokeOf(h.amount), full = stateOn(book, h, today, today) === 'full', on = full ? 1 : n / goal;
    const small = full ? 'Done' : goal === 1 ? (h.time ? timeText(h.time) : 'Tap when done') : `${n * each} of ${words(h.amount, h.unit)}`;
    return `<button type="button" data-id="${h.id}" ${full ? 'disabled' : ''} aria-label="${esc(h.name)}, ${small}"><svg viewBox="0 0 25 100" aria-hidden="true"><path class="pen todo" d="M${a} ${b}Q${a - 4} 50 ${c} ${d}"/><path class="pen ${fresh === h.id ? 'fresh' : ''}" pathLength="1" style="stroke-dasharray:${on ? `${on} 2` : '0 2'}" ${on ? '' : 'hidden'} d="M${a} ${b}Q${a - 4} 50 ${c} ${d}"/></svg>${esc(h.name)}<small>${small}</small></button>`;
  }).join('');
}

// ---- The reports: the last seven days, and the lab report ----
const WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
function lastSeven(all) {
  const { today, food, health } = all, days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const weeks = days.map((k) => { const w = weekOf(all, addDays(k, -weekdayOf(k))), i = weekdayOf(k); return { habits: w.marks[i], exercise: w.exercise[i] }; });
  const plate = days.map((k) => eaten(food, k)), sleep = days.map((k) => onDay(health, 'sleep', k) ?? ''), small = tick().replace('style="', 'style="height:1.5rem;vertical-align:middle;');
  const rows = [
    ['Habits', weeks.map(({ habits: [n, of] }) => (of ? n : '')), weeks.some(({ habits: [n] }) => n)],
    ['Exercise', weeks.map(({ exercise: s }) => (s === 'done' ? small : s === 'some' ? '<span aria-label="Partly done">½</span>' : s === 'missed' ? 'A' : ''))],
    ['Km outside', days.map((k) => { const m = Object.values(distances(all.plan, [k])).reduce((n, [x]) => n + x, 0); return m >= 50 ? (m / 1000).toFixed(m < 9950 ? 1 : 0) : ''; })],
    ['Protein', plate.map((p) => (p.any ? p.protein : ''))],
    ['Sleep', sleep],
  ].filter(([, cells, any = cells.some((c) => c !== '')]) => any);
  const kept = weeks.reduce((n, w) => n + w.habits[0], 0), of = weeks.reduce((n, w) => n + w.habits[1], 0), moved = weeks.filter((w) => w.exercise === 'done' || w.exercise === 'some').length;
  const say = moved && kept ? `You exercised on ${WORD[moved]} ${moved === 1 ? 'day' : 'days'} and kept ${kept} of ${of} habits.` : moved ? `You exercised on ${WORD[moved]} ${moved === 1 ? 'day' : 'days'}.` : kept ? `You kept ${kept} of ${of} habits.` : rows.length ? 'Your notes are here. Exercise is still missing.' : '';
  const table = rows.length ? `<table class="reg"><thead><tr><th></th>${days.map((k, i) => `<th scope="col" class="${i === 6 ? 'is' : ''}">${['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'][weekdayOf(k)]}<br>${+k.slice(8)}</th>`).join('')}</tr></thead><tbody>${rows.map(([name, cells]) => `<tr><th scope="row">${name}</th>${cells.map((c, i) => `<td class="${c === 'A' ? 'miss' : ''} ${i === 6 ? 'is' : ''}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '';
  return { say, table };
}
function lab(report) {
  if (!report || (report.sample && me()?.uid !== 'tour')) return `<h2>Got a lab report?</h2><p>Take a photo of it. Every result comes back in simple words, in ${esc(langName())}.</p><a class="btn" href="/health">Add a lab report</a>`;
  const off = report.tests.filter((t) => t.flag === 'low' || t.flag === 'high'), n = off.length;
  return `<h2>${n ? `Ask your doctor about ${n === 1 ? 'one result' : `${WORD[n] ?? n} results`}` : 'Lab report: every compared result is in its range'}</h2>${off.slice(0, 2).map((t) => scale(t, false)).join('')}<a class="btn" href="/health">Open my lab report</a>`;
}
function reports(all) {
  const { say, table } = lastSeven(all);
  return `<section class="reports" aria-label="My reports"><div class="seven${table ? "" : " none"}"><p>${say ? 'My last seven days' : 'My report'}</p><h2>${say || 'Do one thing today. Your report starts with it.'}</h2>${table}${say ? '<a class="btn sun" href="/week">Open my report</a>' : ''}</div><div class="lab">${lab(all.health.report)}</div></section>`;
}

// One in the gym, one at home. Both are among the calmest drawings we have, and they stay in place when the page is drawn again, so nothing blinks.
const figures = [['gym', 'man_lat_pulldown_a'], ['mat', 'woman_push_up_a']].map(([where, name]) => ({ name, box: Object.assign(document.createElement('div'), { className: `fig ${where}` }) }));
function pair() {
  for (const f of figures) {
    f.box.setAttribute('aria-hidden', 'true');
    main.querySelector('.now .low').append(f.box);
    f.on ??= showDrawing(f.box, f.name, false).catch(() => { f.on = null; });
  }
}

function draw() {
  if (!localStorage.getItem('lang')) return start();
  const all = everything(), { today, book } = all, next = nextThing(all), on = habitsOn(book, today), kept = on.filter((h) => stateOn(book, h, today, today) === 'full').length;
  const plate = eaten(all.food, today), low = missing(plate, all.need);
  const go = { plan: () => '<a class="btn" href="/myweek">Set my week</a><a class="link" href="/live#squat">Try one exercise first</a>', exercise: () => `<a class="btn" href="/live#${next.ids.join(',')}">Start</a>${next.easy ? `<a class="link" href="/live#${halfOf(next.ids, all.moves)}">Start with half sets</a>` : ''}<a class="link" href="/talk#excuse">I have an excuse</a>${next.easy ? '' : '<a class="link" href="/talk#call">Call the coach</a>'}`, habit: () => `${next.go ? `<a class="btn" href="${next.go}">${next.goText}</a>` : ''}<button type="button" class="${next.go ? 'link' : 'btn'}" data-do="${next.habit.id}">${goalOf(next.habit) === 1 ? 'Mark it done' : `Add ${words(strokeOf(next.habit.amount), next.habit.unit)}`}</button><a class="link" href="/today">All habits</a>`, food: () => '<a class="btn" href="/talk">Say what you ate</a>', rest: () => '<a class="link" href="/week">See my week</a>' }[next.type]();
  main.className = 'home';
  main.onclick = tap;
  main.innerHTML = `
    <section class="now"><a class="me" href="/account">${me()?.uid === 'tour' ? 'Log in' : esc((me()?.name || me()?.email || 'Account').split(/[ @]/)[0])}</a><p class="date">${new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}</p><h1>${esc(next.title)}</h1><div class="low"><div class="say"><p>${esc(next.say.replace(/ (?=[AP]M)/g, '\u00a0'))}</p>${go}</div></div></section>
    ${reports(all)}
    <section class="pad today"><div class="head"><h2>Today</h2><a class="link" href="/today">${on.length ? `${kept} of ${on.length} done` : 'Habits'}</a></div>${on.length ? `<div class="five">${five(all)}</div>` : '<p class="lead">Water, a walk, ten pages. Pick two or three small things and mark them here every day.</p><a class="btn gap" href="/today">Choose habits</a>'}</section>
    <section class="pad eat"><a class="plate" href="/food">${thali(plate.bowls, false)}<div><h2>${!plate.any ? 'Your plate is empty' : low.length ? `Add ${helpWith(low)}` : 'A good plate today'}</h2><p class="quiet gap">${plate.any ? `${plate.protein} of about ${all.need} g protein so far.` : 'Say what you ate, or take a photo.'}</p></div></a></section>
    <p class="pad install" id="install" ${tip ? '' : 'hidden'}>${tip}</p>`;
  if (asking) installButton();
  fresh = '';
  pair();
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
