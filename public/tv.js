// The big screen: a TV or a laptop. It shows a code, waits for the phone or laptop that will be the camera, and then shows what that device sends (screen.js).
// Written for older TV browsers too: no await outside a function.
import { loadDrawing, paint as still, showDrawing } from '/drawing.js';
import { qrSvg } from '/qr.js';
import { ask, breath, greeting, hasCamera } from '/screen.js';
import { about, follow, SETS } from '/solo.js';

if (!Element.prototype.replaceChildren) Element.prototype.replaceChildren = function (...all) { this.textContent = ''; this.append(...all); }; // Samsung TVs of 2022
const $ = (id) => document.getElementById(id), IDLE = 20 * 60_000;
let me = null, words = null, body = null, link = null, answered = 0, told = 0, joined = false, fresh = 0, round = 0, now = null, solo = null, heard = false, late = false;
const show = (name) => { for (const id of ['wait', 'pick', 'room', 'done']) $(id).hidden = id !== name; };
const direct = () => words && words.readyState === 'open';

// ---- Is there a camera here? ----
async function look() {
  const yes = await hasCamera();
  if (joined || $('wait').classList.contains('stale')) return;
  $('cam').textContent = yes ? 'This screen has a camera. Use it, or use your phone or laptop.' : 'No camera on this screen. Use your phone or laptop as the camera, or just follow along.';
  $('here').hidden = !yes;
  if (localStorage.getItem('account')) $('here').href = '/train';
}
if (navigator.mediaDevices) navigator.mediaDevices.addEventListener?.('devicechange', look); // a webcam was plugged in

// ---- The code ----
async function start() {
  const mine = ++round;
  drop();
  joined = false; look(); answered = told = 0; now = null; fresh = Date.now();
  $('wait').classList.remove('stale'); $('again').hidden = true; $('wait').classList.remove('linked'); $('head').innerHTML = 'Exercise on the <span>big screen</span>'; $('qr').textContent = $('code').textContent = '';
  show('wait');
  try { me = await ask({ do: 'open' }); } catch (error) { if (mine === round) stale(error.message); return; }
  if (mine !== round) return;
  $('where').textContent = `${location.host}/pair`;
  $('addr').textContent = `${location.host}/tv`;
  $('qr').innerHTML = qrSvg(`${location.origin}/pair#${me.code}`);
  $('code').textContent = me.code;
  listen(mine);
}
function stale(why) { if (away()) { me = null; return; } show('wait'); $('wait').classList.remove('linked'); $('wait').classList.add('stale'); $('again').hidden = false; $('cam').textContent = why; $('again').focus(); }

// Asks for news while the two are not linked directly: quickly when a phone is there, slowly when nobody is.
const away = () => solo || !$('pick').hidden || (now && now.solo); // someone is following along: the code can wait
async function listen(mine) {
  while (mine === round) {
    if (!direct()) {
      try {
        const room = await ask({ do: 'look', code: me.code, pass: me.pass });
        if (mine !== round) return;
        if (room.joined && !joined) { joined = true; fresh = Date.now(); hello(); }
        if (room.offered > answered) { answered = room.offered; fresh = Date.now(); reply(room.offer, room.offered).catch((error) => console.warn('link', error.message)); }
        if (room.told > told && !direct()) { told = room.told; fresh = Date.now(); read(room.state); }
      } catch (error) { if ([401, 404, 410].includes(error.status)) return stale(error.message); await breath(3000); }
      if (away()) fresh = Date.now();
      if (Date.now() - fresh > IDLE) { ask({ do: 'shut', code: me.code, pass: me.pass }).catch(() => {}); return stale('This code has rested. Get a new one when you are ready.'); }
    } else fresh = Date.now();
    await breath(direct() ? 1500 : away() ? 5000 : now && now.mode !== 'result' && Date.now() - fresh < 40_000 ? 900 : Date.now() - fresh < 180_000 ? 2000 : 4000);
  }
}
function hello() { if (solo) solo.leave(); solo = null; now = null; show('wait'); $('head').textContent = 'Connected. Now pick an exercise.'; $('wait').classList.add('linked'); $('cam').textContent = 'Pick it on the device that is the camera. It starts here by itself.'; $('here').hidden = true; }

// ---- The direct link ----
function drop() { const old = link; link = words = body = null; heard = false; if (old) old.close(); }
async function reply(offer, n) {
  if (!window.RTCPeerConnection) return; // then the slower way stays
  drop();
  const mine = (link = new RTCPeerConnection());
  mine.ondatachannel = ({ channel }) => {
    if (channel.label === 'body') { body = channel; channel.onmessage = ({ data }) => { if (mine === link) seen(data); }; return; }
    words = channel;
    late = true; // the first note after linking repeats a line the phone has already spoken
    channel.onopen = tellSound;
    if (channel.readyState === 'open') tellSound();
    channel.onmessage = ({ data }) => { if (mine !== link) return; if (data === 'bye') { if (now && now.mode !== 'result') { now = null; hello(); show('wait'); } drop(); } else read(data); };
    channel.onclose = () => { if (mine === link) { drop(); draw(); } };
  };
  mine.onconnectionstatechange = () => { if (mine === link && ['failed', 'disconnected'].includes(mine.connectionState)) { drop(); draw(); } };
  await mine.setRemoteDescription({ type: 'offer', sdp: offer });
  await mine.setLocalDescription(await mine.createAnswer());
  await ask({ do: 'answer', code: me.code, pass: me.pass, answer: await greeting(mine), n });
}

// ---- The coach's voice: the recorded lines, loaded once the language is known ----
let audio = null, clips = {}, spoken = 0, node = null, tongue = '';
const awake = () => audio && audio.state === 'running';
const tellSound = () => { if (!direct()) return; heard = !!(awake() && now && clips[now.lang] && !now.own); words.send(heard ? 'heard' : 'quiet'); };
async function sound() {
  audio = audio || new AudioContext();
  await audio.resume();
  $('sound').hidden = $('louder').hidden = awake();
  voices(); tellSound();
}
async function voices(lang = now && now.lang) {
  if (!awake() || !lang || clips[lang] || tongue === lang) return;
  tongue = lang;
  try {
    const book = (await (await fetch('/voice/lines.json')).json())[lang], found = {};
    if (!book) return;
    await Promise.all(Object.keys(book).flatMap((key) => book[key].map(async (_, i) => { found[`${key}:${i}`] = await clip(lang, key, i); })));
    clips[lang] = found;
  } catch (error) { console.warn('voice', error.message); } finally { tongue = ''; tellSound(); }
}
const clip = async (lang, key, i) => { const res = await fetch(`/voice/${lang}/${key}-${i}.mp3`); if (!res.ok) throw new Error(key); return audio.decodeAudioData(await res.arrayBuffer()); };
async function say([n, key, i]) {
  if (n === spoken) return;
  spoken = n;
  if (!heard || !awake() || !direct()) return; // until the phone knows, it speaks itself
  if (node) node.stop();
  node = null;
  if (key === 'hush') return;
  const lang = now.lang, one = clips[lang][`${key}:${i}`] || (/^name_\w+$/.test(key) && await clip(lang, key, i).catch(() => null)); // names of exercises come when they are needed
  if (!one || n !== spoken) return;
  clips[lang][`${key}:${i}`] = one;
  node = audio.createBufferSource(); node.buffer = one; node.connect(audio.destination); node.start();
}
// Without a phone: the lines come from solo.js, one after the other. A count never cuts off a sentence.
let playing = null;
async function play(lines, lang) {
  if (!awake() || !lines.length || (playing && playing !== 'count' && lines[0].kind === 'count')) return;
  const mine = ++spoken;
  if (node) { node.onended = null; node.stop(); }
  node = playing = null;
  for (const { key, kind } of lines) {
    const book = clips[lang] || {}, one = book[`${key}:0`] || (/^name_\w+$/.test(key) && await clip(lang, key, 0).catch(() => null));
    if (mine !== spoken) return;
    if (!one) continue;
    if (clips[lang]) clips[lang][`${key}:0`] = one;
    playing = kind;
    await new Promise((ok) => { node = audio.createBufferSource(); node.buffer = one; node.connect(audio.destination); node.onended = ok; node.start(); });
    if (mine !== spoken) return;
  }
  playing = null;
}
$('sound').onclick = $('louder').onclick = () => sound().catch(console.warn);
for (const b of document.querySelectorAll('[data-press]')) b.onclick = () => { if (solo) solo.press(b.dataset.press); else if (direct()) words.send(b.dataset.press); };
$('again').onclick = start;

// ---- What the phone says ----
// It is only shown as text, and a drawing's name must look like one, so nothing sent here can do anything else.
function read(text) { try { const next = JSON.parse(text); if (next && typeof next.mode === 'string') { if (solo) { solo.leave(); solo = null; } if (late && direct()) { late = false; if (next.line) spoken = next.line[0]; } now = { ...next, solo: false, came: performance.now() }; draw(); } } catch { /* half a note: the next one comes soon */ } }
const TV = { te: 1, hi: 1, en: 1 };
let drawing = null, drawn = '';
async function picture() {
  const box = $('guide'), want = `guide ${now.id}`;
  if (want === drawn || !/^[a-z0-9_]{2,40}$/.test(now.id)) return;
  drawn = want;
  if (drawing) drawing.destroy();
  drawing = null;
  const p = await showDrawing(box, `man_${now.id}_a`, !!now.loops, () => want === drawn).catch(() => null);
  if (want === drawn) drawing = p; else if (p) p.destroy();
}
let ticking = 0;
function draw() {
  clearInterval(ticking);
  if (!now) return;
  if (now.mode === 'result') return result();
  show('room');
  const room = $('room'), rest = now.mode === 'rest', watch = now.mode === 'watch' || now.mode === 'over';
  room.classList.toggle('solo', !!solo); room.classList.toggle('held', !!now.paused);
  room.classList.toggle('rest', rest); room.classList.toggle('fix', !!now.fix && !rest); room.classList.toggle('long', !rest && now.n > 99);
  $('which').textContent = rest ? `Next: ${now.name}` : now.of > 1 ? `${now.name}, ${now.at} of ${now.of}` : now.name;
  $('goal').textContent = rest ? 'seconds to rest' : `of ${now.want}${now.unit}`;
  $('say').textContent = now.text; $('say').lang = now.lang && TV[now.lang.slice(0, 2)] ? now.lang.slice(0, 2) : 'en';
  $('hint').hidden = direct() || !watch || !now.watched || !told;
  $('press').hidden = !direct() && !solo; $('pause').hidden = !solo; $('pause').textContent = now.paused ? 'Go on' : 'Pause'; $('skip').textContent = rest ? 'Start now' : now.at < now.of ? (solo ? 'Next' : 'Next exercise') : 'Finish';
  $('louder').hidden = !!awake() || !!now.own || !!solo;
  const count = () => { const n = String(rest ? Math.max(0, Math.min(20, Math.ceil(now.left - (now.paused ? 0 : (performance.now() - now.came) / 1000)))) : now.n); if ($('count').textContent !== n) $('count').textContent = n; };
  count();
  if (rest) ticking = setInterval(count, 200);
  if (rest && drawing) drawing.follow(null);
  picture();
  if (now.line) say(now.line).catch(console.warn);
  voices(); tellSound();
}
function result() {
  show('done');
  drawn = '';
  $('score').textContent = now.score;
  $('list').replaceChildren(...(Array.isArray(now.list) ? now.list : []).slice(0, 20).map(([what, how]) => { const li = document.createElement('li'), b = document.createElement('b'); b.textContent = what; li.append(b, String(how)); return li; }));
  $('more').textContent = now.note || 'To go on, pick the next exercise on the device that is the camera.';
  $('home').hidden = !now.solo;
  if (now.solo) { solo = null; $('home').focus(); }
  if (now.line) say(now.line).catch(console.warn);
}

// ---- Just following along: no camera, no phone ----
let moves = null, book = null, tongueNow = '';
const TONGUES = [['te-IN', 'తెలుగు'], ['hi-IN', 'हिन्दी'], ['en-IN', 'English']];
async function pick() {
  if ($('pick').hidden) history.pushState('pick', '');
  try { if (!book) { const [m, l] = await Promise.all(['/moves.json', '/voice/lines.json'].map(async (f) => (await fetch(f)).json())); moves = {}; for (const x of m.moves) moves[x.id] = x; book = l; } } catch { history.back(); $('cam').textContent = 'No connection. Check your internet and try again.'; return; }
  now = { solo: true, mode: 'pick' };
  show('pick');
  tongueNow = tongueNow || localStorage.getItem('coachlang') || 'en-IN';
  if (!book[tongueNow]) tongueNow = 'en-IN';
  $('tongues').replaceChildren(...TONGUES.map(([key, name]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.lang = key.slice(0, 2); b.setAttribute('aria-pressed', key === tongueNow); b.onclick = () => { tongueNow = key; for (const x of $('tongues').children) x.setAttribute('aria-pressed', x === b); sound().then(() => voices(key)).catch(console.warn); }; return b; }));
  if (!$('sets').children.length) $('sets').append(...SETS.map(({ name, ids }) => {
    const b = document.createElement('button'), i = document.createElement('i'), what = document.createElement('b'), how = document.createElement('span'), c = document.createElement('canvas');
    b.type = 'button'; what.textContent = name || moves[ids[0]].name; how.textContent = about(ids, moves); i.append(c); b.append(i, what, how);
    c.width = c.height = 420;
    loadDrawing(`man_${ids[/^(Whole|Legs)/.test(name) ? 1 : 0]}_a`).then((d) => still(c.getContext('2d'), d, Math.floor(d.op) * 0.8), () => {});
    b.onclick = () => begin(ids);
    return b;
  }));
  $('sets').firstElementChild.focus();
}
async function begin(ids) {
  const lang = tongueNow;
  await Promise.race([sound().then(() => voices(lang)).catch(console.warn), breath(5000)]); // the voice is there in a moment; without it the words still show
  if ($('pick').hidden) return;
  drawn = '';
  solo = { press() {}, leave() {} }; // so the room is already drawn the right way
  solo = follow({ ids, by: moves, lang, figure: () => (drawn === `guide ${now.id}` ? drawing : null), words: (key) => (book[lang][key] || [''])[0], play: (lines) => play(lines, lang), tell: (state) => { now = { solo: true, ...state, came: performance.now() }; draw(); } });
  $('skip').focus();
}
function backHome() { if (solo) solo.leave(); solo = null; spoken++; if (node) node.stop(); node = playing = null; drawn = ''; now = null; clearInterval(ticking); if (!me) return start(); show('wait'); if (joined) hello(); else $('alone').focus(); }
$('alone').onclick = pick;
$('home').onclick = pick;
$('back').onclick = () => history.back(); // the Back button of the remote does the same
addEventListener('popstate', () => { if (away()) backHome(); });

// ---- The model moves with you. The phone only says how far you are into the movement: 0 at the start, 1 all the way in ----
let moved = 0, quiet = 0;
function seen(text) {
  let m;
  try { m = JSON.parse(text); } catch { return; }
  if (!drawing || solo || !now || (now.mode !== 'watch' && now.mode !== 'over')) return;
  clearTimeout(quiet);
  quiet = setTimeout(() => { if (drawing && !solo) drawing.follow(null); }, 2000);
  const part = typeof m.d === 'number' ? Math.min(1, Math.max(0, m.d)) : null;
  if (part > 0.08) moved = performance.now();
  // Before your first repetition, and when the camera cannot see you well, it shows you the exercise.
  drawing.follow(part === null || (!now.n && performance.now() - moved > 2500) ? null : m.b ? 1 - part : part);
}
addEventListener('resize', () => { drawn = ''; if (now && now.mode !== 'result') picture(); });
addEventListener('pagehide', () => { if (me) navigator.sendBeacon?.('/api/tv', JSON.stringify({ do: 'shut', code: me.code, pass: me.pass })); });
if (navigator.wakeLock) { const stay = () => navigator.wakeLock.request('screen').catch(() => {}); stay(); document.addEventListener('visibilitychange', () => { if (!document.hidden) stay(); }); }
$('alone').focus();
start();
