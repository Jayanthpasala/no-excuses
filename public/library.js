import { showDrawing } from '/drawing.js';
import { formLines, loadForm } from '/formlines.js';

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...inside) => { const e = Object.assign(document.createElement(tag), props); e.append(...inside); return e; };
const { gear, moves } = await (await fetch('/moves.json')).json();
const LEVELS = ['', 'Starter', 'Regular', 'Strong'];
const ORDER = [['Legs', 'Legs'], ['Glutes', 'Glutes and hamstrings'], ['Chest', 'Chest, shoulders and triceps'], ['Back', 'Back and biceps'], ['Core', 'Core'], ['Cardio', 'Cardio'], ['Stretch', 'Stretches']];
let who = 'man', place = 'home', view = 'a', open = null, player = null, turn = 0;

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

function list() {
  seen.disconnect();
  for (const box of [...players.keys()]) stop(box);
  const words = $('search').value.trim().toLowerCase();
  const found = moves.filter((m) => m.places.includes(place) && `${m.name} ${m.areas.join(' ')} ${m.group}`.toLowerCase().includes(words));
  const groups = ORDER.filter(([g]) => found.some((m) => m.group === g));
  $('list').replaceChildren(...groups.map(([g, title]) => make('section', { id: g }, make('h2', { textContent: title }), make('ul', {}, ...found.filter((m) => m.group === g).map((m) => {
    const box = make('div', { className: 'stage' });
    box.dataset.id = m.id;
    box.dataset.loops = m.loops;
    const need = needs(m);
    return make('li', {}, make('button', { type: 'button', onclick: () => showCard(m) }, box, make('b', { textContent: m.name }), make('small', { textContent: need === 'Nothing' ? 'No equipment' : need })));
  })))));
  $('jump').replaceChildren(...groups.map(([g]) => make('a', { href: `#${g}`, textContent: g })));
  $('none').hidden = found.length > 0;
  const other = place === 'home' ? 'the gym' : 'home';
  $('none').textContent = `Nothing here matches "${$('search').value.trim()}". Try another word, or look under ${other}.`;
  for (const box of document.querySelectorAll('#list .stage')) seen.observe(box);
}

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
  open = m;
  view = 'a';
  $('side').setAttribute('aria-pressed', 'false');
  $('name').textContent = m.name;
  $('angle').textContent = angleText(m);
  $('tips').replaceChildren(...m.tips.map((textContent) => make('li', { textContent })));
  $('works').textContent = m.areas.join(', ');
  $('needs').textContent = needs(m);
  $('level').textContent = LEVELS[m.level];
  $('card').showModal();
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
for (const b of $('place').children) b.firstElementChild.textContent = moves.filter((m) => m.places.includes(b.dataset.v)).length;
$('search').oninput = list;
$('lines').onclick = () => { flip('lines'); player?.redraw(); };
$('slow').onclick = () => { flip('slow'); player?.slow(on('slow')); };
$('side').onclick = () => { flip('side'); view = on('side') ? 'b' : 'a'; drawCard(); };
$('close').onclick = () => $('card').close();
$('card').onclick = (e) => { if (e.target === $('card')) $('card').close(); };
$('card').onclose = () => { if ($('card').open) return; /* already showing the next one */ turn++; player?.destroy(); player = null; $('stage').replaceChildren(); };
list();
