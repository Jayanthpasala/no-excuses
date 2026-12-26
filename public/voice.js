// "The coach's voice": read a few lines out loud, and the coach counts, corrects and answers in that voice.
import { esc, post } from '/bits.js';
import { dayKey } from '/habits.js';
import { change, keep, learn, own, recording, remove, sample, toLearn, TONGUES } from '/ownvoice.js';
import { freshPlan, idsFor, loadPlan } from '/plan.js';
import { hush, listen, stopListening, wake } from '/sound.js';

const $ = (id) => document.getElementById(id), main = $('main'), LONGEST = 14.5;
// The yes is part of what is read out, so nobody's voice is used without it (api/_voice.js checks these same words).
const YES = {
  'en-IN': 'I am over eighteen, and this is my own voice. I say yes, this app may use my voice as the voice of the coach. Come on, one more! No excuses today.',
  'hi-IN': 'मेरी उम्र अठारह साल से ज़्यादा है और यह मेरी अपनी आवाज़ है। मेरी तरफ़ से हाँ है, यह ऐप मेरी आवाज़ को कोच की आवाज़ बना सकता है। चलो, एक और! आज कोई बहाना नहीं।',
  'te-IN': 'నా వయసు పద్దెనిమిది దాటింది, ఇది నా సొంత గొంతు. నేను ఒప్పుకుంటున్నాను, ఈ యాప్ నా గొంతుని కోచ్ గొంతుగా వాడుకోవచ్చు. రండి, ఇంకొకటి! ఈ రోజు సాకులు వద్దు.',
};
const TRY = [['7:0', 'Counting'], ['good:0', 'Well done'], ['lower_squat:0', 'Correcting you'], ['keep_going:1', 'When you stop']];
let tongue = TONGUES.some(([k]) => k === localStorage.getItem('lang')) ? localStorage.getItem('lang') : 'en-IN', busy = false, going = null, bars = [], again = false, playing;

// ---- The voice, drawn ----
function shapeOf(wav) {
  const s = new Int16Array(wav.slice(44).buffer), n = 46, each = Math.floor(s.length / n), out = [];
  for (let i = 0; i < n; i++) { let sum = 0; for (let k = i * each; k < (i + 1) * each; k += 8) sum += s[k] ** 2; out.push(Math.sqrt(sum / (each / 8))); }
  const top = Math.max(...out, 1);
  return out.map((v) => Math.sqrt(v / top));
}
const shape = (far = 1) => `<svg class="shape" viewBox="0 0 460 120" preserveAspectRatio="none" aria-hidden="true">${bars.map((v, i) => { const h = 5 + v * 48, x = i * 10 + 5, lean = [-1.5, 1, 0, 2, -1][i % 5]; return `<line vector-effect="non-scaling-stroke" class="${i / bars.length < far ? '' : 'later'}" x1="${x - lean}" y1="${60 - h}" x2="${x + lean}" y2="${60 + h}"/>`; }).join('')}</svg>`;

// ---- Reading it out ----
function drawRead(wrong = '') {
  main.innerHTML = `<section class="who"><h1>Whose voice gets you moving?</h1><p class="lead">Record 10 seconds, and the coach counts, corrects and answers you in that voice. Yours, or pass the phone to your mother, brother or best friend.</p></section>
  <section class="read"><div class="top"><h2>Read this out loud</h2><select id="tongue" aria-label="Language to read in">${TONGUES.map(([k, l]) => `<option value="${k}" ${k === tongue ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <p class="words" id="words" lang="${tongue.slice(0, 2)}">${YES[tongue]}</p>
    <button type="button" class="btn rec" id="rec"><span>Record</span></button><p class="tell" id="tell" role="status">${esc(wrong)}</p>
    <p class="fine">Only the person whose voice it is may read this. The recording stays on this phone. It goes to Sarvam each time the coach learns a line or answers you, and it is not saved as a voice there. <a href="/privacy.html">Privacy</a></p>${own() ? '<button type="button" class="link" id="keepold">Keep the voice I have</button>' : ''}</section>`;
  $('tongue').onchange = (e) => { tongue = e.target.value; drawRead(); };
  $('rec').onclick = record;
  if ($('keepold')) $('keepold').onclick = () => { again = false; start(); };
}
async function record() {
  const b = $('rec'), span = b.querySelector('span');
  if (busy) return stopListening();
  busy = true;
  hush(); playing?.stop();
  $('tongue').disabled = true;
  $('tell').textContent = '';
  let clock, wav;
  try {
    const began = listen({ max: LONGEST, pause: 2600, level: () => { clock ??= performance.now(); b.style.setProperty('--far', Math.min(1, (performance.now() - clock) / 1000 / LONGEST)); span.textContent = 'Stop when you are done'; } });
    span.textContent = 'Allow the microphone';
    wav = await began;
    if (!wav) return;
    b.disabled = true;
    b.style.setProperty('--far', 0);
    span.textContent = 'Listening for the yes';
    const bytes = await wav.arrayBuffer(), form = new FormData();
    form.append('step', 'yes'); form.append('lang', tongue); form.append('voice', wav, 'voice.wav');
    const { pass } = await post('/api/voice', form);
    going?.abort();
    await keep(bytes, pass);
    again = false;
    await start();
  } catch (error) {
    console.error(error);
    drawRead(error.name === 'NotAllowedError' ? 'I need your microphone. Allow it in the browser and try again.' : error.name === 'NotFoundError' ? 'No microphone found.' : !navigator.mediaDevices ? 'This link cannot use the microphone.' : error.message);
  } finally { busy = false; if (!wav && $('rec')) drawRead($('tell').textContent); }
}

// ---- Learning, and everything after ----
let state = { have: 0, all: 1, ready: false }, note = '';
const soon = () => { const p = loadPlan(dayKey()) ?? freshPlan(dayKey()); return moves ? [...new Set([0, 1, 2, 3, 4, 5, 6].flatMap((d) => idsFor(p, d, moves)))] : []; };
let moves;
async function drawVoice() {
  const mine = own(), done = state.have >= state.all, language = TONGUES.find(([k]) => k === tongue)[2], sounds = (await Promise.all(TRY.map(async ([key, name]) => ((await sample(tongue, key)) ? [key, name] : null)))).filter(Boolean);
  if (again || !own() || document.activeElement?.id === 'name') return;
  main.innerHTML = `<section class="who"><h1>${mine.name ? `${esc(mine.name)} is your coach` : mine.ready.length ? 'Your coach has a new voice' : 'Learning the voice'}</h1>${shape(going ? state.have / state.all : 1)}</section>
  <section class="now2">
    ${done ? '' : `<div><b>${going ? `${state.have} of ${state.all} lines in ${language}` : `${state.all - state.have} lines are missing in ${language}`}</b><div class="bar" role="progressbar" aria-label="Lines learned" aria-valuemin="0" aria-valuemax="${state.all}" aria-valuenow="${state.have}"><i style="width:${(state.have / state.all) * 100}%"></i></div></div>`}
    <p role="status">${note ? `<b class="miss">${esc(note)}</b>` : done ? '' : !going ? '' : state.ready ? 'You can exercise now. Leave this page open for the rest, or come back to it later.' : 'Keep this page open. The exercise lines come first and take about a minute.'}</p>
    ${!going && !done ? '<button type="button" class="btn sun" data-do="learn">Learn the rest</button>' : ''}
    ${sounds.length ? `<div class="say">${sounds.map(([key, name]) => `<button type="button" data-hear="${key}">${name}</button>`).join('')}</div>` : ''}
    <div><label for="name">Whose voice is it?</label><input type="text" id="name" maxlength="20" autocomplete="off" placeholder="Amma" value="${esc(mine.name)}"></div>
    ${mine.ready.length ? '<a class="btn" href="/train.html">Exercise with this voice</a>' : ''}
    <ul class="set">${mine.ready.length ? `<li><b>The coach uses this voice</b><button type="button" class="btn open" data-do="switch" aria-pressed="${mine.on}">${mine.on ? 'On' : 'Off'}</button></li>` : ''}
      ${TONGUES.filter(([k]) => k !== tongue).map(([k, l, name]) => `<li><span><b lang="${k.slice(0, 2)}">${l}</b><small>${mine.ready.includes(k) ? `Speaks ${name}` : `Can also learn ${name}`}</small></span><button type="button" class="link" data-tongue="${k}">${mine.ready.includes(k) ? 'Open' : 'Learn it'}</button></li>`).join('')}</ul>
    <div class="links2"><button type="button" class="link" data-do="again">Record again</button><button type="button" class="link" data-do="delete">Delete this voice</button></div>
  </section>`;
  $('name').onblur = (e) => { if (own()) { change({ name: e.target.value.trim().slice(0, 20) }); setTimeout(drawVoice, 200); } };
  $('name').onkeydown = (e) => { if (e.key === 'Enter') e.target.blur(); };
}
async function teach() {
  going?.abort();
  const mine = (going = new AbortController());
  note = '';
  try { await learn(tongue, { soon: soon(), signal: mine.signal, tell: (s) => { state = s; if (going === mine) drawVoice(); } }); } catch (error) { console.error(error); if (going === mine) note = error.message; }
  if (going === mine) { going = null; if (!again) drawVoice(); }
}
async function start() {
  const kept = own() && (await recording().catch(() => null));
  if (!kept) return drawRead();
  bars = shapeOf(kept.wav);
  moves ??= (await (await fetch('/moves.json')).json()).moves;
  const parts = await toLearn(tongue, soon()), all = parts.reduce((n, p) => n + p.all, 0), left = parts.reduce((n, p) => n + p.left.length, 0);
  state = { have: all - left, all, ready: own().ready.includes(tongue) };
  if (left && !state.ready) return teach();
  drawVoice();
}
main.onclick = async (e) => {
  const b = e.target.closest('[data-do], [data-hear], [data-tongue]');
  if (!b) return;
  const { do: act, hear, tongue: other } = b.dataset;
  if (hear) {
    const sound = await sample(tongue, hear), audio = wake();
    if (!sound) return;
    playing?.stop();
    playing = new AudioBufferSourceNode(audio, { buffer: await audio.decodeAudioData(sound) });
    playing.connect(audio.destination);
    playing.start();
  }
  if (other) { going?.abort(); going = null; tongue = other; note = ''; start(); scrollTo({ top: 0 }); }
  if (act === 'learn') teach();
  if (act === 'switch') { change({ on: !own().on }); drawVoice(); }
  if (act === 'again') { again = true; going?.abort(); going = null; drawRead(); scrollTo({ top: 0 }); }
  if (act === 'delete') $('sheet').showModal();
};
$('cancel').onclick = () => $('sheet').close();
$('yes').onclick = async () => { going?.abort(); going = null; await remove(); $('sheet').close(); drawRead(); scrollTo({ top: 0 }); };
start();
