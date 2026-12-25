// The live coach: camera -> body points (MediaPipe, on this device) -> form.js -> voice.
import { showDrawing } from '/drawing.js';
import { createCoach, EXERCISES } from '/form.js';

const $ = (id) => document.getElementById(id);
const lines = await (await fetch('/voice/lines.json')).json();
const video = $('video'), canvas = $('lines'), ctx = canvas.getContext('2d');
const FIXES = new Set(['lower_squat', 'lower_push', 'chest_up', 'hips_up', 'hips_down', 'step_back', 'turn_side', 'get_down', 'stand_up']);
const BONES = [[11, 13], [13, 15], [11, 23], [23, 25], [25, 27]];

for (const box of document.querySelectorAll('#picks .stage')) showDrawing(box, `man_${box.previousElementSibling.value}_a`, false).catch(() => {});
$('lang').value = localStorage.getItem('lang') || 'te-IN';
if (!$('lang').value) $('lang').value = 'te-IN';

// ---- Voice: every line is loaded before the set, so it plays at once ----
let audio, clips = {}, clipsFor, voice = null, turn = {};

async function loadVoice(lang) {
  if (clipsFor === lang) return;
  const found = {};
  await Promise.all(Object.entries(lines[lang]).flatMap(([key, texts]) => texts.map(async (text, i) => {
    const sound = await audio.decodeAudioData(await (await fetch(`/voice/${lang}/${key}-${i}.mp3`)).arrayBuffer());
    (found[key] ??= [])[i] = { text, sound };
  })));
  clips = found;
  clipsFor = lang;
}

// A correction may cut off a count; nothing cuts off a correction.
function speak(key, then) {
  const options = clips[key], rank = FIXES.has(key) ? 2 : 1;
  if (!options) return;
  if (voice && voice.rank > rank) return;
  voice?.node.stop();
  const clip = options[(turn[key] = ((turn[key] ?? -1) + 1) % options.length)];
  const node = audio.createBufferSource();
  node.buffer = clip.sound;
  node.connect(audio.destination);
  const mine = (voice = { node, rank });
  node.onended = () => { if (voice === mine) { voice = null; if (then) speak(then); } };
  node.start();
  $('say').textContent = clip.text;
  $('say').classList.toggle('fix', rank === 2);
}

// ---- Body tracker ----
let tracker, trackerKind, clock = 0;

async function loadTracker(kind) {
  if (trackerKind === kind) return;
  const { FilesetResolver, PoseLandmarker } = await import('/pose/vision_bundle.mjs');
  const files = await FilesetResolver.forVisionTasks('/pose');
  const [model, delegate] = kind.split(' ');
  tracker?.close();
  tracker = trackerKind = undefined;
  tracker = await PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: `/pose/${model}.task`, delegate }, runningMode: 'VIDEO', numPoses: 1 });
  // The first look is slow, so spend it on an empty picture.
  const blank = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
  blank.getContext('2d').fillRect(0, 0, 64, 64);
  tracker.detectForVideo(blank, (clock = Math.max(clock + 1, Math.round(performance.now()))));
  trackerKind = kind;
}

// Gets ready while the person is still choosing. A failure is tried again when they press start.
let getting;
const getTracker = () => (getting ??= loadTracker('full GPU').catch(() => loadTracker('full CPU')).catch((error) => { getting = undefined; throw error; }));

// ---- The set ----
let coach, exercise, stream, running = false, lastTime = -1, speeds = [], awake;

async function start() {
  $('go').disabled = true;
  audio ??= new AudioContext();
  audio.resume(); // phones only allow sound that starts from a tap
  try {
    $('status').textContent = 'Opening the camera…';
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } });
    $('status').textContent = 'Getting the coach ready…';
    await Promise.all([loadVoice($('lang').value), getTracker()]);
    video.srcObject = stream;
    await video.play();
  } catch (error) {
    close();
    $('status').textContent = error.name === 'NotAllowedError' ? 'I need your camera. Allow it in the browser and try again.'
      : error.name === 'NotFoundError' ? 'No camera found on this device.'
      : error.name === 'NotReadableError' ? 'Another app is using the camera. Close it and try again.'
      : 'The coach did not load. Check your connection and try again.';
    console.error(error);
    return;
  } finally {
    $('go').disabled = false;
  }
  $('status').textContent = '';
  localStorage.setItem('lang', $('lang').value);
  exercise = document.querySelector('[name=ex]:checked').value;
  coach = createCoach(exercise);
  speeds = [];
  $('view').classList.toggle('mirror', stream.getVideoTracks()[0].getSettings().facingMode !== 'environment');
  $('count').textContent = '0';
  $('say').textContent = 'Get into position, sideways to the camera.';
  $('say').classList.remove('fix');
  $('setup').hidden = $('result').hidden = true;
  $('live').hidden = false;
  awake = await navigator.wakeLock?.request('screen').catch(() => null);
  running = true;
  requestAnimationFrame(watch);
}

let switching = false;

function watch() {
  if (!running) return;
  requestAnimationFrame(watch);
  if (switching || video.currentTime === lastTime || !video.videoWidth) return;
  lastTime = video.currentTime;
  const now = performance.now();
  clock = Math.max(clock + 1, Math.round(now)); // the tracker needs time that only goes up
  const points = tracker.detectForVideo(video, clock).landmarks[0];
  speeds.push(performance.now() - now);
  const seen = coach.feed(points, video.videoWidth, video.videoHeight, now);
  draw(points, seen);
  react(seen);
  if (speeds.length === 25) quicken();
}

// A slow device gets the lighter tracker, because a late correction is worse than a slightly rougher one.
async function quicken() {
  const middle = speeds.slice(5).sort((a, b) => a - b)[10];
  if (middle < 90 || trackerKind.startsWith('lite')) return;
  switching = true;
  try { await loadTracker(`lite ${trackerKind.split(' ')[1]}`); } catch (error) { console.error(error); await loadTracker('lite CPU'); } finally { switching = false; }
}

function react(seen) {
  for (const e of seen.events) {
    if (e.type === 'say') speak(e.key);
    if (e.type === 'rep') {
      $('count').textContent = e.n;
      speak(String(e.n), e.done ? 'done' : e.n === 5 ? 'halfway' : e.n === 8 ? 'two_more' : e.clean && e.n % 3 === 0 ? 'good' : undefined);
      if (e.done) { const set = coach; setTimeout(() => set === coach && finish(), 2600); }
    }
  }
}

function draw(points, seen) {
  if (canvas.width !== video.videoWidth) { canvas.width = video.videoWidth; canvas.height = video.videoHeight; }
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  $('depth').firstElementChild.style.transform = `scaleY(${(seen.depth ?? 0).toFixed(3)})`;
  $('depth').classList.toggle('full', seen.depth >= 1);
  if (!points) return;
  const at = (i) => [points[i + seen.side].x * canvas.width, points[i + seen.side].y * canvas.height];
  const unit = canvas.width / 160;
  ctx.lineCap = 'round';
  ctx.globalAlpha = seen.status === 'ok' ? 1 : 0.45;
  for (const [style, width] of [['#06140f', unit * 2.2], ['#ffc845', unit * 1.2]]) {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    for (const [a, b] of BONES) { ctx.beginPath(); ctx.moveTo(...at(a)); ctx.lineTo(...at(b)); ctx.stroke(); }
  }
  const [x, y] = at(EXERCISES[exercise].lying ? 13 : 25);
  ctx.fillStyle = seen.depth >= 1 ? '#4fd18b' : '#fbf6e9';
  ctx.beginPath(); ctx.arc(x, y, unit * 2.4, 0, 7); ctx.fill();
}

function close() {
  running = false;
  stream?.getTracks().forEach((t) => t.stop());
  stream = video.srcObject = null;
  awake?.release();
  awake = null;
}

function finish() {
  if (!running) return;
  close();
  const { count, clean, shallow, faults } = coach.total;
  const worst = Object.entries({ ...faults, [EXERCISES[exercise].lower]: shallow }).sort((a, b) => b[1] - a[1])[0];
  $('score').textContent = `${count} good ${count === 1 ? 'rep' : 'reps'}`;
  $('summary').textContent = worst?.[1] ? `Next time: ${lines['en-IN'][worst[0]][0]}` : count ? 'Nothing to fix. Clean set!' : 'No full reps yet. Try again with your whole body in view, from the side.';
  $('numbers').replaceChildren(...[['Without any correction', clean], ['Not low enough', shallow]].flatMap(([a, b]) => [Object.assign(document.createElement('dt'), { textContent: a }), Object.assign(document.createElement('dd'), { textContent: b })]));
  $('live').hidden = true;
  $('result').hidden = false;
}

$('go').onclick = start;
getTracker().catch(console.error);
$('stop').onclick = finish;
$('again').onclick = () => { $('result').hidden = true; $('setup').hidden = false; };
document.addEventListener('visibilitychange', () => { if (document.hidden && running) finish(); });
