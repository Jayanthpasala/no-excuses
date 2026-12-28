// A live call with the coach (Sarvam Voice Agents). Our server only hands out the link; the sound goes straight between this phone and Sarvam.
import { post } from '/bits.js';
import { words as amount } from '/habits.js';
import { wake } from '/sound.js';

const plain = (s) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, '').split(/\s+/).filter(Boolean);
// How many of the old words come back in the new ones, in the same order.
function kept(old, now) {
  let row = Array(now.length + 1).fill(0);
  for (const w of old) { const next = [0]; for (let i = 0; i < now.length; i++) next.push(w === now[i] ? row[i] + 1 : Math.max(row[i + 1], next[i])); row = next; }
  return row.at(-1);
}
// Words come in pieces: "I had two" and then "I had two idlis". The longer one takes the place of the shorter, together with the answer that was cut off.
// Once the coach has really answered, only a sentence that holds all of the old one does that, so "I ate a dosa" never swallows "I ate an idli".
export function addWords(lines, who, text, answered = false) {
  const said = String(text ?? '').trim();
  if (!said) return lines;
  if (who === 'person') {
    const at = lines.findLastIndex((l) => l.who === 'person');
    if (at >= 0) {
      const old = plain(lines[at].said), same = kept(old, plain(said));
      if (same === old.length || (!answered && same >= old.length * 0.6)) return [...lines.slice(0, at), { who, said }];
    }
  }
  return [...lines, { who, said }];
}
// What the person told the coach, for the part of the app that writes things down.
export function toldIn(lines, most = 800) {
  let told = '';
  for (const { said } of lines.filter((l) => l.who === 'person')) { const next = `${told} ${/[.?!।]$/.test(said) ? said : `${said}.`}`.trim(); if (next.length > most) break; told = next; }
  return told;
}
// The exercise both agreed on: the last one the coach named, with its number. Other languages say most of these names in their own letters.
const AGREED = [['chair_squat', 8, /chair|चेयर|कुर्सी|చైర్|కుర్చీ/i], ['wall_push_up', 8, /\bwall|वॉल|दीवार|వాల్|గోడ/i], ['calf_raise', 10, /calf|calves|काफ़? ?रे|పిక్క|కాఫ్/i], ['glute_bridge', 10, /bridge|ब्रिज|బ్రిడ్జ్/i], ['march', 0, /march|मार्च|మార్చ్/i], ['squat', 10, /squat|स्क्वा|స్క్వా/i]];
const NUMBER = [[5, /\bfive\b|पाँच|पांच|ఐదు/i], [6, /\bsix\b/i], [8, /\beight\b|आठ|ఎనిమిది/i], [10, /\bten\b|दस|పది/i], [12, /\btwelve\b|बारह/i], [15, /\bfifteen\b|पंद्रह/i], [20, /\btwenty\b|बीस|ఇరవై/i]];
export function agreedIn(lines) {
  for (const { said } of lines.filter((l) => l.who === 'coach').reverse()) for (const part of said.split(/[.?!।]+/).reverse()) {
    const found = AGREED.find(([, , name]) => name.test(part));
    if (found) { const n = +(/\d+/.exec(part)?.[0] ?? NUMBER.find(([, word]) => word.test(part))?.[0] ?? found[1]); return { id: found[0], count: found[1] && (n > 0 && n <= 30 ? n : found[1]) }; }
  }
  return null;
}
const OFFERS = ['March in place for one minute', '10 calf raises', '8 chair squats', '8 wall push-ups', '10 squats', '10 glute bridges'];
// What the coach may know during the call. The same facts Speak uses, as a short text.
export const notesFor = (about) => [about.now, about.habits?.length ? `Their habits: ${about.habits.slice(0, 15).map((h) => (h.amount > 1 ? `${h.name} (${amount(h.amount, h.unit)})` : h.name)).join(', ')}.` : '', about.meals?.length ? `Eaten today: ${about.meals.map((m) => `${m.foods.join(', ')} for ${m.meal.toLowerCase()}`).join('; ')}.` : '', about.excuses?.length ? `Excuses from earlier days: ${about.excuses.map((e) => e.said).join('; ')}.` : '', `Exercises you may offer: ${OFFERS.join(', ')}.`].filter(Boolean).join(' ').slice(0, 1800);

const pack = (ints) => { let s = ''; const bytes = new Uint8Array(ints.buffer); for (let i = 0; i < bytes.length; i += 4096) s += String.fromCharCode(...bytes.subarray(i, i + 4096)); return btoa(s); };
const unpack = (text) => { const b = Uint8Array.from(atob(text), (c) => c.charCodeAt(0)); return new Int16Array(b.buffer, 0, b.length >> 1); };
const SILENT = new Int16Array(640);

// { hang, mute, done }. done gives { lines, why: 'person' | 'coach' | 'time' | 'lost', error }.
export function openLine({ lang, notes, onWords, onSound, onTime, onUp }) {
  const context = wake(), queue = new Set();
  let lines = [], socket, stream, ear, source, voice, meter, clock, until = 0, muted = false, up = false, over = false, micLoud = 0, spokeAt = 0, answered = 0, finish;
  const done = new Promise((ok) => { finish = ok; });
  const send = (more) => { if (socket?.readyState === 1) socket.send(JSON.stringify({ origin: 'client', timestamp: Date.now() / 1000, ...more })); };
  const quiet = () => { for (const s of queue) try { s.stop(); } catch { /* it had ended */ } queue.clear(); until = 0; };
  function end(why, error) {
    if (over) return;
    over = true;
    clearInterval(meter); clearInterval(clock);
    quiet();
    if (ear) ear.port.onmessage = null;
    for (const node of [source, ear, voice]) node?.disconnect();
    stream?.getTracks().forEach((t) => t.stop());
    if (socket && socket.readyState < 2) socket.close();
    finish({ lines, why, error });
  }
  function hear({ audio_base64: text, sample_rate: rate }) {
    const ints = unpack(text), at = context.currentTime;
    if (!ints.length) return;
    let loud = 0;
    for (let i = 0; i < ints.length; i += 8) loud = Math.max(loud, Math.abs(ints[i]));
    if (loud < 200 && until - at > 0.25) return; // the quiet between sentences does not hold up what comes next
    const buffer = context.createBuffer(1, ints.length, rate || 16000), data = buffer.getChannelData(0), node = context.createBufferSource();
    for (let i = 0; i < ints.length; i++) data[i] = ints[i] / 32768;
    node.buffer = buffer;
    node.connect(voice);
    until = Math.max(until, at + 0.06);
    node.start(until);
    until += buffer.duration;
    queue.add(node);
    node.onended = () => queue.delete(node);
  }
  function message(m) {
    if (over) return;
    if (m.type === 'server.media.audio_chunk') { if (m.audio_base64) hear(m); }
    else if (m.type === 'server.system.ping') send({ type: 'client.system.pong', event_id: m.event_id });
    else if (m.type === 'server.event.user_interrupt') quiet();
    else if (m.type === 'server.event.transcription') { const mine = m.role === 'user'; lines = addWords(lines, mine ? 'person' : 'coach', m.content, answered > 1500); if (mine) answered = 0; onWords(lines); }
    else if (m.type === 'server.action.interaction_connected') { up = true; onUp(); }
    else if (m.type === 'server.action.interaction_end') setTimeout(() => end('coach'), Math.min(5000, Math.max(0, until - context.currentTime) * 1000 + 200)); // the last words are heard to the end
  }
  (async () => {
    // the microphone first: a call without one would cost money for nothing
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (over) return stream.getTracks().forEach((t) => t.stop());
    if (!context.hasEar) { await context.audioWorklet.addModule('/ear.js'); context.hasEar = true; }
    const { line, language, seconds } = await post('/api/call', { lang });
    if (over) return;
    voice = context.createAnalyser(); voice.fftSize = 1024; voice.connect(context.destination);
    source = context.createMediaStreamSource(stream);
    ear = new AudioWorkletNode(context, 'ear');
    source.connect(ear).connect(context.destination); // gives no sound of its own; it only keeps the ear awake
    ear.port.onmessage = ({ data }) => {
      const piece = muted ? SILENT : data;
      let loud = 0; for (const v of piece) loud += v * v;
      micLoud = Math.sqrt(loud / piece.length) / 32768;
      send({ type: 'client.media.audio_chunk', audio_base64: pack(piece), format: 'audio/wav', sample_rate: 16000 });
    };
    socket = new WebSocket(line);
    socket.onopen = () => send({ type: 'client.action.interaction_start', agent_variables: { day_notes: notes }, initial_language_name: language });
    socket.onmessage = ({ data }) => { try { message(JSON.parse(data)); } catch (error) { console.error('call', error.name); } };
    socket.onclose = () => end(up ? 'coach' : 'lost');
    const began = performance.now(), wave = new Float32Array(1024);
    clock = setInterval(() => {
      const gone = (performance.now() - began) / 1000;
      if (!up && gone > 12) return end('lost');
      onTime(Math.max(0, Math.ceil(seconds - gone)));
      if (gone > seconds) end('time');
    }, 250);
    meter = setInterval(() => {
      voice.getFloatTimeDomainData(wave);
      const loud = Math.hypot(...wave) / 32, now = performance.now();
      if (loud > 0.012) spokeAt = now;
      const coach = now - spokeAt < 350;
      if (coach) answered += 60;
      onSound(coach ? 'coach' : 'person', Math.min(1, coach ? loud * 5 : micLoud * 8));
    }, 60);
  })().catch((error) => end('lost', error));
  return { hang: () => end('person'), mute: (on) => { muted = on; }, done };
}
