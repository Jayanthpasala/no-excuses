// The live coach: camera -> body points (on this device) -> checker.js -> coach.js -> recorded voice.
// Runs every exercise of the day one after the other, so nobody has to walk back to the phone.
import { tipText } from '/checked.js';
import { backNeedsSide, CHECKED, createChecker, drawnBackwards, viewFor } from '/checker.js';
import { createTalker } from '/coach.js';
import { showDrawing } from '/drawing.js';
import { dayKey, setDone } from '/habits.js';
import { amountOf, changePlan, DAYS, freshPlan, idsFor, keepTip, leftOn, loadPlan, markDone, markSmall, setOf, tipOf, weekdayOf } from '/plan.js';
import { ownSounds, whose } from '/ownvoice.js';
import { createScreen, hasCamera } from '/screen.js';
import { drawStills, stillHtml } from '/still.js';
import { getLighter, getTracker, look, onProgress } from '/tracker.js';

const $ = (id) => document.getElementById(id);
const [{ moves }, lines] = await Promise.all(['/moves.json', '/voice/lines.json'].map(async (f) => (await fetch(f)).json()));
const by = Object.fromEntries(moves.map((m) => [m.id, m])), today = dayKey(), plan = loadPlan(today) ?? freshPlan(today), kind = plan.days[weekdayOf(today)];
const video = $('video'), canvas = $('lines'), ctx = canvas.getContext('2d');
const GUEST = !localStorage.getItem('account'); // came straight from the front page: the exercise works, and nothing is written down
const REST = 20, PACE = 3200; // seconds between exercises, and the time of one rep when only counting along
// On this computer or the home network only: the points are kept (no picture), so a wrong count can be replayed and fixed.
const KEEPS = /^(localhost|127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);

// While testing on a phone, each step is told to the computer that runs the app, so a phone that gets stuck can be helped.
const opened = performance.now(), note = (step) => { if (KEEPS && location.protocol === 'https:') fetch('/note', { method: 'POST', body: `${((performance.now() - opened) / 1000).toFixed(1)}s ${step}` }).catch(() => {}); };
note(`opened ${navigator.userAgent}`);
addEventListener('error', (e) => note(`error ${e.message}`));
addEventListener('unhandledrejection', (e) => note(`error ${e.reason}`));

// The coach may ask for a small number: #squat:3. After a short night Home asks for half sets, and those finish the day: #easy,squat:5
const easy = /^#easy\b/.test(location.hash);
const few = {}, asked = location.hash.slice(1).split(',').map((x) => { const [id, n] = x.split(':'); if (n > 0 && n <= 50) few[id] = Math.round(n); return id; }).filter((id) => by[id]);
const tipFor = (id) => tipText(tipOf(plan, id)), remember = (id) => (CHECKED.has(id) && tipFor(id) ? `<span class="last">Last time: ${tipFor(id)}</span>` : '');
const setFor = (id) => { const set = setOf(by[id]); return few[id] && set.goal ? { goal: few[id] } : set; };
const queue = asked.length ? asked : idsFor(plan, weekdayOf(today), moves).length ? idsFor(plan, weekdayOf(today), moves) : ['squat'];
const watched = queue.filter((id) => CHECKED.has(id));
const PLACE = { side: 'Put the phone at your <b>side</b>', front: 'Put the phone in <b>front</b> of you', any: 'Put the phone in front of you or at your side' };
$('title').textContent = queue.length > 1 ? (kind === 'rest' ? `${queue.length} exercises` : `${DAYS[kind].name} day`) : by[queue[0]].name;
const alone = queue.length === 1;
$('set').innerHTML = alone ? `<div class="only"><div class="fig" aria-hidden="true"></div><p><b>${few[queue[0]] && setOf(by[queue[0]]).goal ? `${few[queue[0]]} times` : amountOf(by[queue[0]])}</b>${CHECKED.has(queue[0]) ? 'The camera counts and checks your form' : 'The coach counts with you'}${remember(queue[0])}</p></div>` : queue.map((id, i) => `<div class="ex">${stillHtml(id, i)}<div><b>${by[id].name}</b><span class="quiet">${few[id] && setOf(by[id]).goal ? `${few[id]} times` : amountOf(by[id])}. ${CHECKED.has(id) ? 'The camera checks your form' : 'The coach counts with you'}</span>${remember(id)}</div></div>`).join('');
if (alone) showDrawing(document.querySelector('.only .fig'), `man_${queue[0]}_a`, by[queue[0]].loops).catch(() => {}); else drawStills();
$('where').innerHTML = watched.length ? `${PLACE[queue.length > 1 && watched.some((id) => viewFor(id) === 'side') ? 'side' : viewFor(watched[0])]}, standing up, about knee high. Then go back 2 to 3 metres, so it sees your whole body.${watched.some(backNeedsSide) ? ' For push-ups, only the side view can also check your back.' : ''}` : 'No camera needed. Keep the phone where you can see it.';
$('keeps').textContent = !watched.length ? '' : KEEPS ? 'The camera picture stays on this device. For testing, your body points (numbers, no picture) are saved on the computer.' : 'The camera picture stays on this device. Nothing is recorded or sent.';
if (watched.length && localStorage.getItem('screen')) $('keeps').textContent = 'The camera picture stays on this device. Your big screen gets the count, the coach’s words and how far down or up you are.';
$('whose').textContent = whose();
if (GUEST) { $('whose').hidden = true; for (const a of document.querySelectorAll('[data-out]')) a.href = '/welcome'; }
$('lang').value = (GUEST && sessionStorage.getItem('tongue')) || localStorage.getItem('coachlang') || localStorage.getItem('lang') || 'te-IN';
if (!$('lang').value) $('lang').value = 'en-IN'; // the exercise voice is recorded in three languages
if (watched.length) getTracker().then(() => note(`tracker ready, processor only: ${localStorage.getItem('nogpu') === '1'}`), (error) => { note(`tracker failed ${error}`); console.error(error); }); // gets ready while the person is still reading

// ---- A TV or laptop as the big screen (screen.js). This device stays the camera ----
const tv = createScreen({ heard: (on) => { quiet = on; hush(); }, press: (what) => $(what).click(), lost: (words) => { bigLine(); $('status').textContent = words; } });
function bigLine() { const on = !!localStorage.getItem('screen'); $('big').textContent = on ? 'Your big screen is connected' : 'Show it on a TV or laptop'; }
bigLine();
if (watched.length) hasCamera().then((yes) => { $('nocam').hidden = yes; if (!yes) $('go').textContent = 'Try anyway'; });
let quiet = false, out, spokenNow = null, saying = 0, telling = false;
const hush = () => { if (out) out.gain.value = quiet ? 0 : 1; }; // the big screen speaks, so this device keeps time without sound
// What the big screen needs to know, gathered once after everything that changed in this moment.
function share() {
  if (!tv || telling) return;
  telling = true;
  queueMicrotask(() => {
    telling = false;
    const lang = $('lang').value, base = { lang, own: ownOn, line: spokenNow };
    if (!running) { if (!$('result').hidden) tv.tell({ ...base, mode: 'result', score: $('score').textContent, note: $('note').textContent, list: results.map((r) => [by[r.id].name, `${r.done}${r.unit}${r.watched && r.fault && tipText(r.fault) ? `. Next time: ${tipText(r.fault)}` : ''}`]) }); return; }
    const now = Math.min(at, queue.length - 1), id = queue[now], r = results[now], // after the last one, its last count and "Done" are still to be told
      rest = state === 'rest', set = setFor(id);
    tv.tell({ ...base, mode: state, id, name: by[id].name, loops: !!by[id].loops, at: now + 1, of: queue.length, n: rest ? 0 : r?.done ?? 0, want: r?.want ?? set.goal ?? set.seconds, unit: r?.unit ?? '', watched: CHECKED.has(id), text: $('say').textContent, fix: $('room').classList.contains('fix'), left: rest ? Math.max(0, Math.round(REST - (performance.now() - since) / 1000)) : 0 });
  });
}

// ---- Voice: every line is loaded before the start, so it plays at once ----
let ownOn = false, audio, clips = {}, clipsFor, voice = null, turn = {};
const RANK = { word: 1, count: 1, fix: 2, done: 3 };

async function loadVoice(lang) {
  if (clipsFor === lang) return;
  const mine = await ownSounds(lang), found = {}, all = { ...lines[lang], ...Object.fromEntries(queue.map((id) => [`name_${id}`, [by[id].name]])) };
  await Promise.all(Object.entries(all).flatMap(([key, texts]) => texts.map(async (text, i) => {
    const usual = async () => { const answer = await fetch(`/voice/${lang}/${key}-${i}.mp3`); if (!answer.ok) throw new Error(`No voice ${lang} ${key}`); return answer.arrayBuffer(); };
    (found[key] ??= [])[i] = { text, sound: await audio.decodeAudioData(mine.get(`${key}:${i}`) ?? await usual()) };
  })));
  clips = found;
  ownOn = mine.size > 0; // a voice recorded on this phone cannot come out of the TV, so then the phone speaks
  clipsFor = lang;
}

// Says the lines one after the other. A correction may cut off a count; a count never cuts off a correction.
function speak([line, ...after]) {
  if (!line) return;
  const options = clips[line.key], rank = RANK[line.kind];
  if (!options || (voice && voice.rank > rank)) return;
  voice?.node.stop();
  const clip = options[(turn[line.key] = ((turn[line.key] ?? -1) + 1) % options.length)], node = audio.createBufferSource();
  node.buffer = clip.sound;
  if (!out) { out = audio.createGain(); out.connect(audio.destination); hush(); }
  node.connect(out);
  spokenNow = [++saying, line.key, turn[line.key]];
  share();
  const mine = (voice = { node, rank });
  node.onended = () => { if (voice === mine) { voice = null; speak(after); } };
  node.start();
  if (line.kind !== 'count') write(clip.text, line.kind === 'fix');
}
// Fill the screen, unless that would cut off much of the person: then show the whole picture.
function fit() { const box = [innerWidth, innerHeight - 220], a = video.videoWidth / video.videoHeight / (box[0] / box[1]); $('view').classList.toggle('whole', Math.max(a, 1 / a) > 1.35); }
addEventListener('resize', () => { if (running) fit(); });
function write(text, fix = false) { $('say').textContent = text; $('room').classList.toggle('fix', fix); share(); }

// ---- One exercise after the other ----
let running = false, state = '', at = 0, hear, checker, stream, tracker, awake, since = 0, results = [], tape = [], took = [], lastTime = -1, beat = null, model, switching = false;

async function begin() {
  $('go').disabled = true;
  audio ??= new AudioContext();
  audio.resume(); // phones only allow sound that starts from a tap
  try {
    if (watched.length) {
      $('status').textContent = 'Opening the camera…';
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } });
    }
    note('camera allowed');
    $('status').textContent = 'Getting the coach ready…';
    if (watched.length) onProgress((n) => { $('status').textContent = n < 99 ? `Getting the coach ready, ${n}%. This is only slow the first time.` : 'Almost ready…'; });
    [, tracker] = await Promise.all([loadVoice($('lang').value).then(() => note('voice ready')), watched.length ? getTracker() : null]);
    onProgress(() => {});
    if (stream) {
      $('setup').hidden = true;
      $('room').hidden = false; // some phones never start a video that is not on the screen
      video.srcObject = stream;
      await Promise.race([video.play(), new Promise((go) => setTimeout(go, 4000))]);
      note(`video ${video.videoWidth}x${video.videoHeight}`);
      fit();
    }
  } catch (error) {
    onProgress(() => {});
    note(`stopped ${error.name} ${error.message}`);
    close();
    $('setup').hidden = false;
    $('room').hidden = true;
    $('status').textContent = !navigator.mediaDevices ? 'This link cannot use the camera. Open the https link.' : { NotAllowedError: 'I need your camera. Allow it in the browser and try again.', NotFoundError: 'No camera found on this device.', NotReadableError: 'Another app is using the camera. Close it and try again.' }[error.name] ?? 'The coach did not load. Check your connection and try again.';
    console.error(error);
    return;
  } finally { $('go').disabled = false; }
  $('status').textContent = '';
  if (!GUEST) localStorage.setItem('coachlang', $('lang').value);
  $('say').lang = $('lang').value.slice(0, 2);
  $('view').classList.toggle('mirror', stream?.getVideoTracks()[0].getSettings().facingMode !== 'environment');
  $('setup').hidden = $('result').hidden = true;
  $('room').hidden = false;
  awake = await navigator.wakeLock?.request('screen').catch(() => null);
  results = [];
  at = 0;
  running = true;
  startSet();
  tv?.link(); // after the camera opened: browsers only tell their home address to a page that may use the camera
  requestAnimationFrame(tick);
}

const look_ = (name) => { state = name; share(); $('room').classList.toggle('rest', name === 'rest'); $('room').classList.toggle('guide', name === 'guide'); };
function showModel(id) { beat?.destroy(); beat = null; const mine = (model = {}); showDrawing($('model'), `man_${id}_a`, by[id].loops, () => model === mine).then((p) => { if (p) beat = p; }, console.error); }

function startSet() {
  const id = queue[at], set = setFor(id);
  since = performance.now();
  $('which').textContent = queue.length > 1 ? `${by[id].name}, ${at + 1} of ${queue.length}` : by[id].name;
  $('skip').textContent = at < queue.length - 1 ? 'Next exercise' : 'Finish';
  $('count').textContent = '0';
  hear = createTalker(id, set);
  results[at] = { id, done: 0, want: set.goal ?? set.seconds, unit: set.goal ? '' : ' seconds', watched: CHECKED.has(id) };
  tape = [];
  piece = 0;
  showModel(id);
  if (CHECKED.has(id)) {
    look_('watch');
    checker = createChecker(id);
    if (!at) speak([{ key: `name_${id}`, kind: 'word' }]);
    write(tipFor(id) ? `Remember: ${tipFor(id)}` : by[id].tips[0]);
  } else {
    look_('guide');
    checker = null;
    speak([...(at ? [] : [{ key: `name_${id}`, kind: 'word' }]), { key: 'follow', kind: 'word' }]);
    since += at ? 3000 : 4500; // time to say it
  }
}

// Sent in small pieces, so closing the page loses only the last few seconds.
let piece = 0;
function keepTape() {
  if (KEEPS && (piece || tape.length > 30)) fetch('/save-points', { method: 'POST', body: JSON.stringify({ exercise: results[at].id, set: Math.round(performance.timeOrigin + since), piece: piece++, at: new Date().toISOString(), shape: video.videoWidth / video.videoHeight, said: [], tape }) }).catch(() => {});
  tape = [];
}

function endSet() {
  const r = results[at];
  if (checker) {
    const { faults, short } = checker.total;
    r.short = short;
    r.fault = Object.entries(faults).sort((a, b) => b[1] - a[1])[0]?.[0];
    keepTape();
    if (r.done && !GUEST) changePlan((p) => { r.fixed = keepTip(p, today, r.id, checker.total, r.done >= r.want); }, today);
  }
  if (GUEST) return;
  const whole = r.done >= r.want, set = setOf(by[r.id]), full = whole && (easy || !few[r.id] || !set.goal || r.done >= set.goal);
  if (full) changePlan((p) => markDone(p, today, r.id, r.done), today);
  else if (!r.unit && (whole || (r.watched && r.done > 2))) { r.small = true; changePlan((p) => markSmall(p, today, r.id, r.done), today); }
  if (whole) setDone();
}

function next(wait) {
  endSet();
  if (++at >= queue.length) return finish(true, wait);
  const id = queue[at];
  look_('rest');
  since = performance.now() + (wait ? 2600 : 0);
  $('which').textContent = `Next: ${by[id].name}`;
  $('skip').textContent = 'Skip the rest';
  setTimeout(() => { if (running && state === 'rest' && queue[at] === id) { showModel(id); speak([{ key: 'rest', kind: 'word' }, { key: `name_${id}`, kind: 'word' }]); } }, wait ? 2600 : 0);
}

function tick() {
  if (!running) return;
  requestAnimationFrame(tick);
  const now = performance.now();
  if (state === 'rest') {
    const left = Math.ceil(REST - (now - since) / 1000);
    const show = String(Math.max(0, Math.min(REST, left)));
    if ($('count').textContent !== show) $('count').textContent = show;
    if (left <= 0) startSet();
    return;
  }
  if (state === 'guide') return count(now);
  if (state !== 'watch' || switching || video.currentTime === lastTime || !video.videoWidth) return;
  lastTime = video.currentTime;
  const points = look(tracker, video);
  took.push(performance.now() - now);
  if (took.length === 25) note(`one look takes ${Math.round(took.slice(5).sort((a, b) => a - b)[10])} ms, person seen: ${!!points.image}`);
  if (took.length === 25) quicken();
  if (tape.length >= 150) keepTape();
  if (KEEPS) tape.push([Math.round(now), ...(points.image ?? []).flatMap((p, i) => [p.x, p.y, p.visibility ?? 1, points.world[i].x, points.world[i].y, points.world[i].z].map((v) => +v.toFixed(3)))]);
  const seen = checker.feed(points.world, points.image, now, video.videoWidth / video.videoHeight);
  draw(points.image, seen);
  if (tv?.direct()) tv.depth(seen.status === 'ok' ? seen.deep : null, drawnBackwards(by[results[at]?.id]));
  react(seen, now);
}

// The camera cannot judge this one, so the coach only keeps the beat.
function count(now) {
  const t = now - since, r = results[at];
  if (t < 0) return;
  const seen = { status: 'ok', good: true, key: '', deep: 0 };
  if (r.unit) seen.held = t / 1000;
  else if (Math.floor(t / PACE) > r.done) seen.event = { full: true, n: r.done + 1, keys: [] };
  react(seen, now);
}

function react(seen, now) {
  const r = results[at], before = r.done;
  if (seen.held !== undefined) r.done = Math.min(r.want, Math.floor(seen.held));
  if (seen.event?.full) r.done = seen.event.n;
  if (r.done !== before) { $('count').textContent = r.done; share(); }
  const said = hear(seen, now);
  speak(said);
  if (said.some((l) => l.kind === 'done')) { state = 'over'; next(true); }
}

// A slow phone gets the lighter tracker, because a late correction is worse than a slightly rougher one.
async function quicken() {
  if (took.slice(5).sort((a, b) => a - b)[10] < 90) return;
  switching = true;
  try { tracker = await getLighter(); } catch (error) { console.error(error); } finally { switching = false; }
}

const BONES = [[11, 13], [13, 15], [11, 23], [23, 25], [25, 27]];
function draw(points, seen) {
  if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) { canvas.width = video.videoWidth; canvas.height = video.videoHeight; }
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const deep = seen.deep || 0;
  $('depth').hidden = seen.held !== undefined;
  $('depth').firstElementChild.style.transform = `scaleY(${deep.toFixed(3)})`;
  $('depth').classList.toggle('full', deep >= 0.97);
  if (!points) return;
  const unit = canvas.width / 160;
  ctx.lineCap = 'round';
  for (const s of [0, 1]) for (const [colour, width] of [['#15202b', unit * 2.4], [seen.status === 'ok' && !seen.key ? '#fff' : '#ffb300', unit * 1.3]]) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    for (const [a, b] of BONES) {
      const p = points[a + s], q = points[b + s];
      if (Math.min(p.visibility ?? 1, q.visibility ?? 1) < 0.5) continue;
      ctx.beginPath(); ctx.moveTo(p.x * canvas.width, p.y * canvas.height); ctx.lineTo(q.x * canvas.width, q.y * canvas.height); ctx.stroke();
    }
  }
}

function close() {
  running = false;
  stream?.getTracks().forEach((t) => t.stop());
  stream = video.srcObject = null;
  awake?.release();
  awake = null;
  model = null;
  beat?.destroy();
  beat = null;
}

function finish(all, wait) {
  state = 'over';
  setTimeout(() => {
    if (!running) return;
    close();
    if (all && results.every((r) => r.done >= r.want)) speak([{ key: 'all_done', kind: 'done' }]);
    result('');
  }, wait ? 2600 : 0);
}
function result(note) {
  const did = results.filter((r) => r.done >= r.want).length;
  $('score').textContent = queue.length > 1 ? `${did} of ${queue.length} done` : did ? 'Done' : 'Not finished';
  $('sum').innerHTML = results.map((r, i) => `<div class="ex">${stillHtml(r.id, i)}<div><b>${by[r.id].name}: ${r.done}${r.unit}</b><span class="quiet">${!r.watched ? 'Not checked by the camera.' : r.fault && tipText(r.fault) ? `Next time: ${tipText(r.fault)}` : r.short ? `${r.short} did not go far enough.` : r.done ? 'Clean form.' : 'No full one seen yet.'}</span>${r.fixed ? `<span class="did">Fixed since last time: ${tipText(r.fixed)}</span>` : ''}${r.small ? '<span class="did">Noted as a small set. It counts for today.</span>' : ''}</div></div>`).join('');
  drawStills($('sum'));
  $('note').textContent = note;
  $('note').hidden = !note;
  $('room').hidden = true;
  $('result').hidden = false;
  share();
  if (note) $('then').hidden = true; else if (GUEST) invite(results.some((r) => r.done)); else import('/then.js').then((m) => m.showNext($('then'), leftOn(loadPlan(today) ?? plan, today, moves).length ? '' : 'exercise')).catch(console.error);
}
function invite(did) {
  $('then').className = 'then';
  $('then').hidden = false;
  $('then').innerHTML = `<div><h2>${did ? 'That one is on me.' : 'Not today? I have more.'}</h2><p>You are not logged in, so this set is not written down. Look at a whole week first, or log in and start your own.</p></div><div class="two"><a class="btn" href="/tour">Look around first</a><a class="btn open" href="/welcome#in">Continue with Google</a></div>`;
}
function stopNow(note = '') { if (!running) return; if (state === 'watch' || state === 'guide') endSet(); voice?.node.stop(); spokenNow = [++saying, 'hush', 0]; close(); result(note); }

$('go').onclick = begin;
$('stop').onclick = () => stopNow();
$('hurt').onclick = () => stopNow('Stop here for today. Rest, and do not push through pain. If your chest hurts, you feel faint or cannot breathe well, call 112 now. If the pain stays, see a doctor.');
$('skip').onclick = () => { if (!running) return; voice?.node.stop(); voice = null; if (state === 'rest') startSet(); else if (state !== 'over') next(false); };
$('again').onclick = () => { $('result').hidden = true; $('setup').hidden = false; };
document.addEventListener('visibilitychange', () => { if (document.hidden) stopNow(); });
