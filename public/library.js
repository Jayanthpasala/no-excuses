import { showDrawing } from '/drawing.js';
import { formLines, loadForm } from '/formlines.js';
import { bestSide, bodySvg, inWords, MUSCLES, nameOf, WORKS } from '/muscles.js';
import { addTo, changePlan, dayOf, DAYS } from '/plan.js';
import { dayKey } from '/habits.js';
import { CHECKED } from '/checker.js';

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...inside) => { const e = Object.assign(document.createElement(tag), props); e.append(...inside); return e; };
const { gear, moves } = await (await fetch('/moves.json')).json();
const LEVELS = ['', 'Starter', 'Regular', 'Strong'];
// Four ways to sort the same 94 exercises.
const WAYS = { day: 'Day', muscle: 'Muscle', items: 'Items', level: 'Level' };
const uses = (...names) => (m) => [...m.gear, ...m.anyGear].some((g) => names.includes(g));
const ITEMS = [['No items', 'Only your body', (m) => !m.gear.length && !m.anyGear.length], ['Chair, wall or step', 'Things every home has', uses('chair', 'wall', 'stairs', 'box', 'bench')], ['Dumbbells', 'And kettlebell', uses('dumbbells', 'kettlebell')], ['Band', 'Rubber exercise band', uses('band')], ['Bar', 'Barbell or pull-up bar', uses('barbell', 'pullUpBar')], ['Machine', 'Cable and gym machines', uses('machine', 'cable')]];
let way = 'day', muscle = 'chest', who = 'man', place = '', view = 'a', open = null, player = null, turn = 0;
const lower = (s) => s.replace(/^An? /, '').replace(/^\w/, (c) => c.toLowerCase());
const needs = (m) => {
  const list = m.gear.map((g) => lower(gear[g]));
  if (m.anyGear.length) list.push(m.anyGear.map((g) => lower(gear[g])).join(' or '));
  const s = list.join(' and ') || 'nothing';
  return s[0].toUpperCase() + s.slice(1);
};
const angleText = ({ joint, angles, hold, loops }) => {
  if (!joint) return '';
  const name = joint[0].toUpperCase() + joint.slice(1);
  if (angles.length === 1) return `${name} stays at about ${angles[0]}°`;
  if (loops) return `${name} moves between ${angles[0]}° and ${angles[1]}°`;
  // the figures stand with soft knees and elbows, so their number at that end is not one to copy
  const say = (a) => (a >= 130 && joint !== 'shoulder' && joint !== 'ankle' ? 'almost straight' : `about ${a}°`);
  return `${name} goes from ${say(angles[0])} to ${say(angles[1])}`;
};

// Only what is on screen is drawn; the rest is let go.
// They are read one after another, and an opened card goes before them.
const players = new Map();
let line = Promise.resolve(), card = Promise.resolve();
const seen = new IntersectionObserver((boxes) => {
  for (const { target, isIntersecting } of boxes) isIntersecting ? begin(target) : stop(target);
}, { rootMargin: '150px' });

async function begin(box) {
  if (players.has(box)) return;
  const mine = {};
  players.set(box, mine);
  box.classList.remove('bad');
  const before = line;
  let done;
  line = new Promise((r) => { done = r; });
  await before;
  await new Promise((r) => setTimeout(r)); // let a tap through
  await card;
  try {
    if (players.get(box) === mine) mine.player = await showDrawing(box, `${who}_${box.dataset.id}_a`, box.dataset.loops === 'true', () => players.get(box) === mine);
  } catch {
    if (players.get(box) === mine) box.classList.add('bad');
  } finally {
    done();
  }
}

function stop(box) {
  players.get(box)?.player?.destroy();
  players.delete(box);
}

function groups(some) {
  if (way === 'day') return ['push', 'pull', 'legs', 'core', 'cardio', 'stretch'].map((k) => ({ look: k, title: DAYS[k].name, say: DAYS[k].say, paint: DAYS[k].paint, moves: some.filter((m) => dayOf(m) === k) }));
  if (way === 'items') return ITEMS.map(([title, say, fits]) => ({ title, say, moves: some.filter(fits) }));
  if (way === 'level') return [1, 2, 3].map((n) => ({ title: LEVELS[n], say: ['', 'Good for the first weeks', 'When starter feels easy', 'Hard. Good form first'][n], moves: some.filter((m) => m.level === n) }));
  return [{ title: nameOf(muscle), say: 'Does most of the work', paint: [muscle], moves: some.filter((m) => WORKS[m.id].main.includes(muscle)) }, { title: 'Also helps', say: `${nameOf(muscle)} works along`, moves: some.filter((m) => WORKS[m.id].help.includes(muscle)) }];
}

const LOW = ['quads', 'hams', 'calves', 'inner', 'shins', 'glutes', 'hipflex'];
function list() {
  seen.disconnect();
  for (const box of [...players.keys()]) stop(box);
  const words = $('search').value.trim().toLowerCase();
  const some = moves.filter((m) => (!place || m.places.includes(place)) && `${m.name} ${[...WORKS[m.id].main, ...WORKS[m.id].help].map((x) => MUSCLES[x]).join(' ')} ${DAYS[dayOf(m)].name}`.toLowerCase().includes(words));
  const shown = groups(some).filter((g) => g.moves.length);
  $('list').replaceChildren(...shown.map(({ look = '', title, say, paint, moves: those }) => {
    const top = make('header', {}, make('div', {}, make('h2', { textContent: title }), make('p', { textContent: `${say}. ${those.length} ${those.length === 1 ? 'exercise' : 'exercises'}` })));
    if (paint) top.append(make('div', { className: 'mini', innerHTML: bodySvg({ main: paint }, bestSide({ main: paint })) }));
    top.querySelector('svg')?.setAttribute('aria-hidden', 'true');
    return make('section', { className: `group ${look} ${paint && LOW.includes(paint[0]) ? 'low' : ''}` }, top, make('ul', {}, ...those.map((m) => {
      const box = make('div', { className: 'stage' });
      box.dataset.id = m.id;
      box.dataset.loops = m.loops;
      return make('li', {}, make('button', { type: 'button', onclick: () => showCard(m) }, box, make('b', { textContent: m.name }), make('small', { textContent: inWords(WORKS[m.id].main) })));
    })));
  }));
  $('none').hidden = shown.length > 0;
  $('none').textContent = `Nothing here matches${words ? ` "${$('search').value.trim()}"` : ''}. Try another word${place ? ', or choose Everywhere' : ''}.`;
  for (const box of document.querySelectorAll('#list .stage')) seen.observe(box);
}

// Tap a muscle on the body to see what trains it.
function pick() {
  $('pick').hidden = way !== 'muscle';
  if (way !== 'muscle') return;
  $('pick').innerHTML = `<p>Tap a muscle.</p>${bodySvg({ main: [muscle] })}`;
  $('pick').lastElementChild.classList.add('tap');
}
$('pick').onclick = (e) => { const m = e.target.dataset?.m; if (m && Object.values(WORKS).some((w) => [...w.main, ...w.help].includes(m))) { muscle = m; pick(); list(); } };

async function drawCard() {
  const mine = ++turn;
  player?.destroy();
  player = null;
  $('stage').replaceChildren();
  $('stage').classList.remove('bad');
  try {
    const m = open;
    const [form] = await Promise.all([loadForm(m.id), document.fonts.load('700 44px "Anek Latin"').catch(() => {})]);
    const paintLines = formLines(form, who, view);
    const over = (ctx, t) => { if (on('lines')) paintLines(ctx, t); };
    const made = await showDrawing($('stage'), `${who}_${m.id}_${view}`, m.loops, () => mine === turn, over);
    if (!made) return;
    player = made;
    player.slow(on('slow'));
  } catch {
    if (mine === turn) $('stage').classList.add('bad');
  }
}

function showCard(m) {
  const w = WORKS[m.id], need = needs(m), row = (k, title, text) => { const d = make('div', {}, make('dt', { textContent: title }), make('dd', { textContent: text })); d.style.setProperty('--k', k); return d; };
  open = m;
  view = 'a';
  $('side').setAttribute('aria-pressed', 'false');
  $('name').textContent = m.name;
  $('facts').textContent = `${DAYS[dayOf(m)].name} day, ${LEVELS[m.level].toLowerCase()} level. ${need === 'Nothing' ? 'No items needed.' : `You need ${lower(need)}.`}`;
  $('coach').hidden = !CHECKED.has(m.id);
  $('nocoach').hidden = CHECKED.has(m.id);
  $('coach').href = `/live.html#${m.id}`;
  $('tips').replaceChildren(...m.tips.map((textContent) => make('li', { textContent })));
  $('angle').textContent = angleText(m);
  $('body').innerHTML = bodySvg(w);
  const stretch = dayOf(m) === 'stretch';
  $('works').replaceChildren(row('#1f3fae', stretch ? 'Loosens' : 'Main', inWords(w.main)), ...(w.help.length ? [row('#92a8ec', stretch ? 'Also' : 'Helpers', inWords(w.help))] : []));
  $('next').replaceChildren(...[['easier', 'Easier'], ['harder', 'Harder']].flatMap(([k, word]) => { const other = moves.find((x) => x.id === m[k]); return other ? [make('button', { type: 'button', className: 'link', textContent: `${word}: ${other.name}`, onclick: () => showCard(other) })] : []; }));
  $('added').textContent = '';
  if (!$('card').open) $('card').showModal();
  $('card').scrollTop = 0;
  card = drawCard();
}

const on = (id) => $(id).getAttribute('aria-pressed') === 'true';
const flip = (id) => $(id).setAttribute('aria-pressed', String(!on(id)));
const choose = (id, then) => {
  $(id).onclick = (e) => {
    const b = e.target.closest('button');
    if (!b || b.getAttribute('aria-pressed') === 'true') return;
    for (const other of $(id).children) other.setAttribute('aria-pressed', String(other === b));
    then(b.dataset.v);
    list();
  };
};

choose('who', (v) => { who = v; });
choose('place', (v) => { place = v; });
$('by').replaceChildren(...Object.entries(WAYS).map(([k, name]) => { const b = make('button', { type: 'button', textContent: name }); b.dataset.v = k; b.setAttribute('aria-pressed', String(k === way)); return b; }));
choose('by', (v) => { way = v; pick(); scrollTo({ top: 0 }); });
$('search').oninput = list;
$('lines').onclick = () => { flip('lines'); player?.redraw(); };
$('slow').onclick = () => { flip('slow'); player?.slow(on('slow')); };
$('side').onclick = () => { flip('side'); view = on('side') ? 'b' : 'a'; drawCard(); };
$('close').onclick = () => $('card').close();
$('card').onclick = (e) => { if (e.target === $('card')) $('card').close(); };
$('card').onclose = () => { if ($('card').open) return; /* already showing the next one */ turn++; player?.destroy(); player = null; $('stage').replaceChildren(); };
list();
// Put this exercise on a day of the person's own week.
$('days').onclick = (e) => {
  const d = e.target.dataset.d;
  if (!d) return;
  changePlan((p) => addTo(p, +d, open.id, moves), dayKey());
  $('added').textContent = `${open.name} is in your ${e.target.getAttribute('aria-label')}.`;
};
const asked = moves.find((m) => m.id === location.hash.slice(1));
if (asked) showCard(asked);
