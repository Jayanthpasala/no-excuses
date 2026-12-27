// Speak: one coach for everything. Say it, and it is written down, changed or opened for you.
import { aboutText, act, dayLines, keepRows, takeOffer, todays, undo } from '/agent.js';
import { by, everything, keepFresh, moves } from '/all.js';
import { esc, lang, LANGS, langName, MIC, post, tally, tick } from '/bits.js';
import { showDrawing } from '/drawing.js';
import { timeText } from '/habits.js';
import { ownVoice, whose } from '/ownvoice.js';
import { dropListening, hush, listen, play, stopListening, wake } from '/sound.js';

const $ = (id) => document.getElementById(id), skipping = location.hash === '#excuse', about = { '#food': ['What did you eat?', 'Say it like you would tell a friend: two idlis, a bowl of sambar.', 'squat'], '#habits': ['What did you do?', 'Four glasses of water, a walk, ten pages. Say it all in one go.', 'march'] }[location.hash];
const ASK = ['What should I do now?', 'What should I eat next?', 'How was my week?'], EXCUSES = ['I am too tired today.', 'I have no time.', 'Guests are at home.'];
let turns = [], push = { offered: [], round: 0, count: 0 }, busy = false, open = false, player, turn = 0, fresh = -1;

for (const [k, l] of LANGS) $('lang').add(new Option(l, k));
$('lang').value = lang();
$('whose').textContent = whose('Coach’s voice');
$('lang').onchange = () => { localStorage.setItem('lang', $('lang').value); hint(); };

// ---- The voice band: pen strokes that move with the voice ----
const MARKS = 13, bands = [...document.querySelectorAll('.marks')];
for (const b of bands) b.innerHTML = Array.from({ length: MARKS }, (_, i) => `<i style="--i:${i};--t:${[-5, 3, -2, 6, -4, 2, 5][i % 7]}deg"></i>`).join('');
let heights = Array(MARKS).fill(0);
function level(n) {
  heights = [n, ...heights.slice(0, -1)];
  bands.forEach((b, side) => [...b.children].forEach((m, i) => m.style.setProperty('--h', heights[side ? i : MARKS - 1 - i].toFixed(2))));
}
function mood(name) { $('mouth').dataset.mood = name; if (name !== 'hear') { heights.fill(0); level(0); } }
function mic(label) { $('mic').innerHTML = MIC; $('mic').setAttribute('aria-label', label); $('mic').disabled = busy; }
const hint = (words) => { $('hint').textContent = words ?? (lang() === 'en-IN' ? 'Tap and talk' : `Tap and talk in ${langName()} or English`); };
const writing = () => !$('form').hidden; // what is said goes into the box first, not to the coach
function idle(words) { mood('rest'); mic(writing() ? 'Say the note' : 'Tap and talk'); hint(words ?? (writing() ? ($('typed').value ? 'Check it and send it, or tap and say more' : 'Tap and take your time, up to 28 seconds') : undefined)); }

// ---- What the coach says ----
const LOST = { did: 'what you did', food: 'the food', numbers: 'the sleep or health number', moves: 'the exercise', meal: 'the meal to move', habits: 'the change to your habits', week: 'the change to your week', open: 'the page you want' };
async function figure(id) {
  const mine = ++turn, box = $('says').querySelector('.fig');
  player?.destroy(); player = null;
  if (!box) return;
  const p = await showDrawing(box, `woman_${id}_a`, by[id]?.loops, () => mine === turn).catch(() => null);
  if (mine === turn) player = p; else p?.destroy();
}
function says({ heard, heardEnglish, words, english, code = 'en', extra = '', acts = '', move, look = '' }) {
  $('says').className = `says ${look} ${words.length > 110 ? 'long' : ''}`;
  if (heardEnglish === heard) heardEnglish = '';
  $('says').innerHTML = `${heard ? `<p class="heard" lang="${code}">${esc(heard)}${heardEnglish ? `<small lang="en">${esc(heardEnglish)}</small>` : ''}</p>` : ''}<p class="big" lang="${code}">${esc(words)}</p>${english ? `<p class="en">${esc(english)}</p>` : ''}${extra}${acts ? `<div class="acts">${acts}</div>` : ''}${move ? '<div class="fig" aria-hidden="true"></div>' : ''}`;
  figure(move);
}
function hello() {
  if (skipping) says({ words: 'Go on. What is it this time?', acts: EXCUSES.map((s) => `<button type="button" class="btn open" data-say="${s}">${s}</button>`).join(''), move: 'squat', look: 'first' });
  else { const [words, more, move] = about ?? ['Tell me. I do the rest.', 'Food, habits, sleep, exercise, changes to your week. Say it all in one go.', 'march']; says({ words, extra: `<p class="en">${more}</p>`, move, look: 'first' }); }
  idle();
}

// ---- One turn ----
async function record(words) {
  if (busy) return;
  if (open) return stopListening();
  const note = writing();
  if (note && kept) return write(kept);
  wake();
  try {
    open = true;
    const heard = listen(note ? { level, max: 28, pause: 3000 } : { level });
    mood('hear');
    mic(note ? 'Stop' : 'Stop and send');
    hint(words ? `Say it your way: ${words}` : 'Listening. Tap when you are done');
    const wav = await heard;
    open = false;
    if (wav) await (note ? write(wav) : send({ audio: wav })); else if (!busy) idle();
  } catch (error) {
    open = false;
    idle(error.name === 'NotAllowedError' ? 'I need your microphone. Allow it in the browser, or type a note.' : error.name === 'NotFoundError' ? 'No microphone found. Type a note.' : !navigator.mediaDevices ? 'This link cannot use the microphone. Type a note.' : 'I could not hear that. Try again, or type a note.');
    console.error(error);
  }
}

// A long note becomes clean text in the box, after what is already there. The coach only gets it when the person sends it.
let kept; // a note that could not be sent: one tap sends it again
async function write(audio) {
  busy = true;
  kept = undefined;
  $('form').inert = true;
  mood('think');
  mic('One moment');
  hint('Writing it down…');
  const form = new FormData();
  form.append('lang', lang());
  form.append('audio', audio, 'note.wav');
  form.append('words', JSON.stringify(everything().book.habits.filter((h) => !h.until).map((h) => h.name)));
  let wrong;
  try { const { text } = await post('/api/note', form); $('typed').value = `${$('typed').value.trim()} ${text}`.trim().slice(0, 800); } catch (error) { wrong = error.message; if (!(error.status < 500)) { kept = audio; wrong = 'No connection just now. Your note is kept. Tap to send it again.'; } }
  busy = false;
  $('form').inert = false;
  idle(wrong);
  if (kept) mic('Send the note again');
}

async function send({ audio, text }) {
  busy = true;
  hush();
  const all = everything(), form = new FormData();
  mood('think');
  mic('One moment');
  hint('One moment…');
  form.append('lang', lang());
  if (text) form.append('text', text); else form.append('audio', audio, 'speech.wav');
  form.append('about', JSON.stringify(aboutText(all, turns.slice(-6), push)));
  try {
    const mine = await ownVoice(); // the coach answers in the voice this person recorded
    if (mine) { form.append('voice', mine.file, 'voice.wav'); form.append('pass', mine.pass); }
    const a = await post('/api/talk', form);
    busy = false;
    show(a, all);
  } catch (error) {
    busy = false;
    idle(error.message);
    if (text) { typing(true); $('typed').value = text; hint(error.message); }
  }
}

function show(a, all) {
  const found = a.found ?? {}, { today } = all, code = lang().slice(0, 2), now = new Date(), e = found.excuse, acts = [];
  const wrong = found.undo ? undo(today).filter((w) => found.did || found.food ? !w.startsWith('There is nothing') : true) : [];
  const at = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, { rows, failed } = act(found, { today, hour: now.getHours(), time: at, moves, heard: a.heard });
  keepRows(rows, { today, at, heard: a.heardEnglish || a.heard });
  fresh = rows.length ? todays(today).length - 1 : -1;
  if (e) push = { offered: [...push.offered, e.move], round: push.round + 1, count: e.count };
  else if (Object.keys(found).length || a.kind !== 'fine') push = { ...push, round: 0 };
  if (e) acts.push(`<a class="btn" href="/live.html#${e.move}:${e.count}">Fine, ${e.count} ${esc(e.moveName)}</a><button type="button" class="btn open" data-say="Not that one. Give me something else.">Something else</button>`);
  if (found.open) acts.push(`<a class="btn" href="${esc(found.open.href)}">${esc(found.open.name)}</a>`);
  if (a.kind === 'danger') acts.push('<a class="btn" href="tel:112">Call 112</a>');
  const no = [...wrong, ...failed, ...(found.still ? [`${found.still[0].toUpperCase()}${found.still.slice(1)}.`] : []), ...(found.lost ?? []).map((k) => `${LOST[k]}. Say that part once more.`)];
  says({ heard: a.heard, heardEnglish: a.heardEnglish, words: a.reply, english: a.replyEnglish, code, acts: acts.join(''), move: e?.move, look: e ? 'push' : '',
    extra: `${e && push.round > 1 ? `<p class="score">${tally(push.round, push.round, true)}<span>${push.round} excuses in a row</span></p>` : ''}${no.length ? `<p class="no">Not written: ${esc(no.join(' '))}</p>` : ''}` });
  turns = [...turns, { who: 'person', said: a.heard }, { who: 'coach', said: a.reply }].slice(-6);
  desk();
  scrollTo({ top: 0 });
  idle(e ? 'Tap and talk back' : undefined);
  if (a.audio) { mood('say'); play(a.audio, () => { if ($('mouth').dataset.mood === 'say') mood('rest'); }).catch(() => mood('rest')); }
}

// ---- The desk: today's list, the day so far, and things to ask ----
function desk() {
  const all = everything(), list = todays(all.today), many = list.flatMap((e) => e.rows).filter((r) => !r.gone && r.back).length;
  $('many').textContent = many ? `${many} ${many === 1 ? 'thing' : 'things'}` : '';
  $('diary').innerHTML = list.length ? `<ol>${list.map((e, i) => `<li class="${i === fresh ? 'fresh2' : ''}"><p class="said"><time>${timeText(e.at)}</time><q>${esc(e.heard)}</q></p><ul>${e.rows.map((r, j) => `<li class="${r.gone ? 'gone' : ''} ${esc(r.area)}">${r.offer ? '<i></i>' : r.area === 'excuse' ? tally(1, 1, true) : tick(r.gone ? 'Taken back' : 'Written down')}<span><b>${r.href && !r.gone ? `<a href="${esc(r.href)}">${esc(r.text)}</a>` : esc(r.text)}</b>${r.note ? `<small>${esc(r.gone ? 'taken back' : r.note)}</small>` : ''}</span>${r.gone ? '' : r.offer ? `<button type="button" class="link" data-offer="${i} ${j}">Make it a habit</button>` : `<button type="button" class="link" data-undo="${i} ${j}" aria-label="Undo ${esc(r.text)}">Undo</button>`}</li>`).join('')}</ul></li>`).reverse().join('')}</ol>` : '<p class="blank">Still a blank page. Say one thing, and it is written here with an undo next to it.</p>';
  $('lines').innerHTML = dayLines(all).map((l) => `<li class="${l.done ? 'done' : ''}"><a href="${l.href}"><b>${l.area}</b>${l.value ? `<span>${esc(l.value)}</span>` : ''}</a>${l.done && l.area !== 'My week' ? tick('Noted') : `<button type="button" data-hint="${esc(l.say)}"><q>${esc(l.say)}</q>${MIC}</button>`}</li>`).join('');
  $('ask').innerHTML = [...ASK, EXCUSES[new Date().getDate() % 3]].map((s) => `<li><button type="button" data-say="${s}">${s}</button></li>`).join('');
}

function typing(on) { $('form').hidden = !on; $('type').setAttribute('aria-expanded', String(on)); $('type').textContent = on ? 'Close note' : 'Write a note'; kept = undefined; if (!busy) { if (open) dropListening(); idle(); } }
$('mic').onclick = () => record();
$('type').onclick = () => typing($('form').hidden);
$('form').onsubmit = (e) => { e.preventDefault(); const text = $('typed').value.trim(); if (!text || busy) return; wake(); if (open) dropListening(); $('typed').value = ''; $('typed').blur(); typing(false); send({ text }); };
$('typed').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer: fine)').matches) { e.preventDefault(); $('form').requestSubmit(); } };
document.addEventListener('click', (e) => {
  if (e.target.closest('.nav .speak')) { e.preventDefault(); scrollTo({ top: 0 }); return record(); }
  const b = e.target.closest('[data-say], [data-hint], [data-undo], [data-offer]');
  if (!b || busy) return;
  const { say, hint: words, undo: row, offer } = b.dataset, today = everything().today;
  if (say) { wake(); if (open) dropListening(); send({ text: say }); }
  if (words) { scrollTo({ top: 0 }); if (!open) { typing(false); record(words); } } // the person says their own amount; nothing is written from the example
  if (row) { const wrong = undo(today, ...row.split(' ').map(Number)); fresh = -1; desk(); if (wrong.length) hint(wrong[0]); }
  if (offer) { takeOffer(today, ...offer.split(' ').map(Number)); desk(); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) { hush(); dropListening(); mood('rest'); } });
hello();
desk();
keepFresh(desk);
