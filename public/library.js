import { showDrawing } from '/drawing.js';

const $ = (id) => document.getElementById(id);
const { gear, moves } = await (await fetch('/moves.json')).json();
const levels = ['', 'Easy', 'Medium', 'Hard'];
let who = 'man', group = 'All', side = 'a', open = null, openPlayer = null, openTurn = 0;

const needs = (m) => {
  const any = m.anyGear.map((g) => gear[g]);
  return [...m.gear.map((g) => gear[g]), ...(any.length ? [any.join(' or ')] : [])].join(', ') || 'No equipment';
};

// Draws only what is on screen, and lets go of the rest.
const players = new Map();
const seen = new IntersectionObserver((boxes) => {
  for (const { target, isIntersecting } of boxes) isIntersecting ? start(target) : stop(target);
}, { rootMargin: '100px' });

async function start(box) {
  if (players.has(box)) return;
  const turn = {};
  players.set(box, turn);
  box.classList.remove('bad');
  try {
    turn.player = await showDrawing(box, `${who}_${box.dataset.id}_a`, box.dataset.loops === 'true', () => players.get(box) === turn);
  } catch {
    if (players.get(box) === turn) box.classList.add('bad');
  }
}

function stop(box) {
  players.get(box)?.player?.destroy();
  players.delete(box);
}

function draw() {
  seen.disconnect();
  for (const box of [...players.keys()]) stop(box);
  const words = $('search').value.trim().toLowerCase();
  const shown = moves.filter((m) => (group === 'All' || m.group === group) && `${m.name} ${m.areas.join(' ')}`.toLowerCase().includes(words));
  $('grid').replaceChildren(...shown.map((m) => {
    const item = document.createElement('li'), button = document.createElement('button');
    const box = document.createElement('div'), small = document.createElement('small');
    button.type = 'button';
    box.className = 'stage';
    box.dataset.id = m.id;
    box.dataset.loops = m.loops;
    small.textContent = m.areas.join(', ');
    button.append(box, m.name, small);
    button.onclick = () => showCard(m);
    item.append(button);
    return item;
  }));
  $('count').textContent = shown.length === moves.length ? `${moves.length} exercises. Tap one to see how it's done.` : `${shown.length} of ${moves.length} exercises`;
  document.querySelectorAll('#grid .stage').forEach((box) => seen.observe(box));
}

async function drawCard() {
  const turn = ++openTurn;
  openPlayer?.destroy();
  openPlayer = null;
  $('stage').replaceChildren();
  $('stage').classList.remove('bad');
  try {
    const player = await showDrawing($('stage'), `${who}_${open.id}_${side}`, open.loops, () => turn === openTurn);
    if (player) openPlayer = player;
  } catch {
    if (turn === openTurn) $('stage').classList.add('bad');
  }
}

function showCard(m) {
  open = m;
  side = 'a';
  press('side', side);
  $('name').textContent = m.name;
  $('facts').textContent = [m.areas.join(', '), levels[m.level], needs(m), m.hold ? 'Hold' : 'Reps'].join(' · ');
  $('tips').replaceChildren(...m.tips.map((t) => Object.assign(document.createElement('li'), { textContent: t })));
  $('card').showModal();
  $('card').scrollTop = 0;
  drawCard();
}

function press(id, value) {
  for (const b of $(id).children) b.setAttribute('aria-pressed', String(Object.values(b.dataset)[0] === value));
}

$('groups').append(...['All', ...new Set(moves.map((m) => m.group))].map((g) => {
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: g });
  b.dataset.group = g;
  b.setAttribute('aria-pressed', String(g === 'All'));
  return b;
}));
$('groups').onclick = (e) => { const g = e.target.dataset.group; if (g) { group = g; press('groups', g); draw(); } };
$('who').onclick = (e) => { const w = e.target.dataset.who; if (w) { who = w; press('who', w); draw(); } };
$('side').onclick = (e) => { const s = e.target.dataset.side; if (s) { side = s; press('side', s); drawCard(); } };
$('search').oninput = draw;
$('close').onclick = () => $('card').close();
$('card').onclick = (e) => { if (e.target === $('card')) $('card').close(); };
$('card').onclose = () => { openTurn++; openPlayer?.destroy(); openPlayer = null; $('stage').replaceChildren(); };
draw();
