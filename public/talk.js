// Speak: say it, the coach understands, answers out loud, and writes it down for you.
import { by, everything } from '/all.js';
import { esc, lang, LANGS, langName, MIC, post, tick } from '/bits.js';
import { showDrawing } from '/drawing.js';
import { addHabit, amountText, change, dayKey, goalOf, habitsOn, SLOTS, strokeOf, strokes, words } from '/habits.js';
import { addExcuse, addMeal, dropMeal, excuses, food } from '/keep.js';
import { nowText } from '/next.js';
import { dropListening, hush, listen, play, stopListening, wake } from '/sound.js';

const $ = (id) => document.getElementById(id), arguing = location.hash === '#excuse';
const SAY = arguing ? ['I am too tired today.', 'I have no time.', 'Guests are at home.'] : ['I drank four glasses of water and walked for half an hour.', 'I ate two idlis with sambar.', 'I am too tired today.', 'What should I do now?'];
let undoing, kept, offer = '', turns = [], busy = false, open = false, player, turn = 0;

for (const [k, l] of LANGS) $('lang').add(new Option(l, k));
$('lang').value = lang();
$('lang').onchange = () => { localStorage.setItem('lang', $('lang').value); if (!turns.length) hello(); };

const say = (html) => { $('you').innerHTML = html; };
async function figure(id) {
  const mine = ++turn;
  player?.destroy(); player = null;
  const box = $('back').querySelector('.fig');
  if (!box) return;
  const p = await showDrawing(box, `woman_${id}_a`, by[id]?.loops, () => mine === turn).catch(() => null);
  if (mine === turn) player = p; else p?.destroy();
}
function mic(text = 'Tap and talk', loud = true) { $('mic').innerHTML = `${MIC}<span>${text}</span>`; $('mic').classList.toggle('quietly', !loud); $('mic').disabled = busy; }

function hello() {
  say(`<p class="big">${arguing ? 'Go on. What is it this time?' : 'Tell me about your day.'}</p><p>${lang() === 'en-IN' ? 'Speak normally' : `Speak ${esc(langName())}, or mix in English`}. For example:</p><ul>${SAY.map((s) => `<li><button type="button" data-try>${s}</button></li>`).join('')}</ul>`);
  $('back').innerHTML = `<p class="big">${arguing ? 'I have heard them all.' : 'What you did, what you ate, or why you cannot exercise.'}</p><div class="fig" aria-hidden="true"></div>`;
  $('do').innerHTML = '';
  figure(arguing ? 'squat' : 'march');
  mic();
}

// ---- One turn ----
async function record() {
  if (busy) return;
  if (open) return stopListening();
  try {
    open = true;
    const heard = listen({ level: (n) => $('mic').style.setProperty('--loud', n) });
    mic('Listening. Tap when done');
    say('<p class="big wait">Listening…</p>');
    const wav = await heard;
    open = false;
    $('mic').style.setProperty('--loud', 0);
    if (wav) await send({ audio: wav });
  } catch (error) {
    open = false;
    $('mic').style.setProperty('--loud', 0);
    mic();
    say(`<p class="big">${error.name === 'NotAllowedError' ? 'I need your microphone. Allow it in the browser, or type below.' : error.name === 'NotFoundError' ? 'No microphone found. Type below instead.' : !navigator.mediaDevices ? 'This link cannot use the microphone. Type below instead.' : 'I could not hear that. Try again, or type below.'}</p>`);
    console.error(error);
  }
}

async function send({ audio, text }) {
  busy = true;
  hush();
  const all = everything(), today = all.today, form = new FormData();
  say(text ? `<p class="big">${esc(text)}</p>` : '<p class="big wait">One moment…</p>');
  mic('Thinking…');
  form.append('lang', lang());
  if (text) form.append('text', text); else form.append('audio', audio, 'speech.wav');
  form.append('about', JSON.stringify({ habits: habitsOn(all.book, today).map((h) => ({ id: h.id, name: h.name, unit: h.unit, goal: h.amount })), excuses: all.excuses.list.slice(-5).map(({ day, said }) => ({ day, said })), turns: turns.slice(-4), now: nowText(all) }));
  try {
    const a = await post('/api/talk', form);
    busy = false;
    show(a, today);
    play(a.audio).catch(console.error);
  } catch (error) {
    busy = false;
    mic('Try again');
    say(`<p class="big">${esc(error.message)}</p>`);
    $('back').innerHTML = '<p class="big">Nothing was written down.</p>';
    $('do').innerHTML = '';
    if (text) $('typed').value = text;
  }
}

function show(a, today) {
  const code = lang().slice(0, 2), english = (t) => (t ? `<p class="en">${esc(t)}</p>` : '');
  say(`<p class="big" lang="${code}">${esc(a.heard)}</p>${english(a.heardEnglish)}`);
  const list = [], act = [];
  let undo;
  if (a.kind === 'did') {
    const rows = change((b) => a.done.map(({ id, amount }) => {
      const h = b.habits.find((x) => x.id === id);
      if (!h) return null;
      const each = strokeOf(h.amount), was = strokes(b, h, today), now = Math.min(goalOf(h), was + Math.max(1, Math.round(amount / each)));
      (b.log[today] ??= {})[id] = [now, goalOf(h)];
      return { h, was, now, each };
    }).filter(Boolean));
    for (const { h, now, each } of rows) list.push(`<li><span>${esc(h.name)} <small>${goalOf(h) === 1 && h.unit === 'time' ? '' : `${now * each} of ${words(h.amount, h.unit)}`}</small></span>${tick('Written down')}</li>`);
    if (rows.length) undo = () => change((b) => { for (const { h, was } of rows) if (was) b.log[today][h.id] = [was, goalOf(h)]; else delete b.log[today][h.id]; });
  }
  if (a.kind === 'food' && a.items.length) {
    const id = food.change((b) => addMeal(b, today, a.items, new Date().getHours()));
    for (const f of a.items) list.push(`<li><span>${esc(f.name)} <small>${+f.count.toFixed(1)} ${esc(f.unit)}</small></span><small>${f.protein} g protein</small></li>`);
    undo = () => food.change((b) => dropMeal(b, today, id));
    act.push('<a class="btn" href="/food.html">See my plate</a>');
  }
  if (a.kind === 'new') {
    const { name, amount, unit, slot, days } = a.habit;
    list.push(`<li><span>${esc(name)} <small>${amountText({ amount, unit })}${slot === 'any' ? '' : `, ${SLOTS.find(([k]) => k === slot)[1].toLowerCase()}`}</small></span></li>`);
    act.push('<button type="button" class="btn sun" data-act="keep">Yes, add it</button><button type="button" class="btn open" data-act="no">No</button>');
    kept = { name, amount, unit, slot, days: days.length ? days : undefined };
  }
  if (a.kind === 'excuse') {
    excuses.change((b) => addExcuse(b, today, a.reason, a.heard.slice(0, 120)));
    offer = `<a class="btn sun" href="/live.html#${a.move}:${a.count}">Fine, ${a.count} ${esc(a.moveName)}</a>`;
  } else if (a.kind !== 'other') offer = '';
  if (offer) act.push(offer);
  if (a.kind === 'danger') act.push('<a class="btn sun" href="tel:112">Call 112</a>');
  if (undo) act.push('<button type="button" class="btn open" data-act="undo">That is wrong, undo</button>');
  undoing = undo;
  $('back').innerHTML = `<p class="big ${code === 'en' ? '' : 'in'}" lang="${code}">${esc(a.reply)}</p>${english(a.replyEnglish)}${list.length ? `<ul class="got">${list.join('')}</ul>` : ''}${a.kind === 'excuse' ? '<div class="fig" aria-hidden="true"></div>' : ''}`;
  $('do').innerHTML = act.join('');
  figure(a.move);
  mic(a.kind === 'excuse' ? 'Argue' : 'Say more', !act.some((x) => x.includes('btn sun')));
  // an argument goes on; anything else starts fresh
  turns = a.kind === 'excuse' || a.kind === 'other' ? [...turns, { who: 'person', said: a.heard }, { who: 'coach', said: a.reply }].slice(-4) : [];
}
$('do').onclick = (e) => {
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (!act) return;
  if (act === 'undo') { undoing?.(); undoing = null; $('back').querySelector('.got')?.remove(); }
  if (act === 'keep') change((b) => addHabit(b, kept, dayKey()));
  hush();
  $('do').innerHTML = act === 'keep' ? '<a class="btn" href="/today.html">See my habits</a>' : '';
  $('back').querySelector('.en')?.remove();
  Object.assign($('back').querySelector('.big'), { textContent: { undo: 'Taken back. Say it again, a little differently.', keep: 'Added. It starts today.', no: 'Fine. Say it again, a little differently.' }[act], className: 'big', lang: 'en' });
  mic(act === 'keep' ? 'Say more' : 'Say it again');
};

$('mic').onclick = () => { wake(); record(); };
$('you').onclick = (e) => { const b = e.target.closest('[data-try]'); if (b && !busy) { wake(); send({ text: b.textContent }); } };
$('form').onsubmit = (e) => { e.preventDefault(); const text = $('typed').value.trim(); if (!text || busy) return; wake(); if (open) dropListening(); $('typed').value = ''; $('typed').blur(); send({ text }); };
$('shut').onclick = (e) => { if (history.length > 1 && document.referrer.startsWith(location.origin)) { e.preventDefault(); history.back(); } };
document.addEventListener('visibilitychange', () => { if (document.hidden) { hush(); dropListening(); if (open) hello(); } });
hello();
