// The video test bench: shows everything the camera part understands. No AI service is called and nothing leaves this computer.
import { handPlace, SIDES } from '/body.js';
import { loadDrawing, paint } from '/drawing.js';
import { grouped, PLACES } from '/groups.js';
import { CHECKED, createChecker, RULES, viewFor } from '/checker.js';
import { getTracker, look } from '/tracker.js';

const $ = (id) => document.getElementById(id);
const canvas = $('picture'), ctx = canvas.getContext('2d'), video = $('video');
const LEFT = '#ffb238', RIGHT = '#59c3ff', MIDDLE = '#f2f5f7';
const BONES = [[11, 13], [13, 15], [11, 23], [23, 25], [25, 27], [27, 31]];
const { moves } = await (await fetch('/moves.json')).json();
for (const [value, label] of PLACES) $('place').add(new Option(label, value));
function fill(want) {
  $('exercise').replaceChildren(...grouped(moves.filter((m) => RULES[m.id]), $('place').value).map(({ title, moves: some }) => {
    const group = Object.assign(document.createElement('optgroup'), { label: title });
    group.append(...some.map((m) => new Option(CHECKED.has(m.id) ? m.name : `${m.name} (not reliable yet)`, m.id)));
    return group;
  }));
  if ([...$('exercise').options].some((o) => o.value === want)) $('exercise').value = want;
}
fill('squat');
const START = { side: 'Turn fully sideways to the camera.', front: 'Face the camera.', any: 'Face the camera or turn sideways.' };
const LONG = { 'on the back': 'lying on your back', 'face down': 'face down, like a push-up or plank', 'on the side': 'lying on your side', 'upper body only': 'close: I only see your upper body', 'knees bent': 'low, knees bent (squat, lunge or sitting)' };

let run = 0, tracker, checker, doing, source, mirrored, tape = [], shape = 1, said = '', took = [], lastTime = -1;
getTracker().then((t) => { tracker = t; if (!run) $('note').textContent = 'Ready. Pick an exercise, then start.'; }, (e) => { $('note').textContent = 'The tracker did not load. Reload the page.'; console.error(e); });

async function begin(getSource, mirror) {
  stop();
  const mine = ++run;
  $('note').textContent = 'Starting…';
  try {
    tracker = await getTracker();
    const made = await getSource();
    if (mine !== run) return made.end?.();
    source = made;
  } catch (error) {
    if (mine === run) $('note').textContent = { NotAllowedError: 'I need your camera. Allow it in the browser and try again.', NotFoundError: 'No camera found.', NotReadableError: 'Another app is using the camera. Close it and try again.' }[error.name] ?? 'That did not open. Try another.';
    console.error(error);
    return;
  }
  mirrored = mirror;
  doing = $('exercise').value;
  checker = createChecker(doing);
  tape = [];
  took = [];
  lastTime = -1;
  $('log').replaceChildren();
  $('name').textContent = moves.find((m) => m.id === $('exercise').value).name;
  $('verdict').textContent = $('depth').textContent = '';
  said = '';
  $('count').textContent = '0';
  $('stop').hidden = false;
  $('note').textContent = source.hint;
  const loop = () => { if (mine === run) { requestAnimationFrame(loop); step(); } };
  loop();
}

function step() {
  const picture = source.next();
  if (!picture) return;
  const now = performance.now(), seen = look(tracker, picture), cost = performance.now() - now;
  took.push(cost);
  if (took.length > 30) took.shift();
  const w = picture.videoWidth ?? picture.width, h = picture.videoHeight ?? picture.height;
  const out = checker.feed(seen.world, seen.image, now, w / h);
  shape = w / h;
  if (tape.length < 20000) tape.push([Math.round(now), ...(seen.image ?? []).flatMap((p, i) => [p.x, p.y, p.visibility ?? 1, seen.world[i].x, seen.world[i].y, seen.world[i].z].map((v) => +v.toFixed(3)))]);
  show(picture, seen.image, out, now);
}

function show(picture, points, { status, body, angle, goal, held, tell, good, event, total }, now) {
  const w = picture.videoWidth ?? picture.width, h = picture.videoHeight ?? picture.height;
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  ctx.save();
  if (mirrored) { ctx.translate(w, 0); ctx.scale(-1, 1); }
  ctx.drawImage(picture, 0, 0, w, h);
  ctx.restore();
  if (body) drawBody(points, body, w, h);
  // big enough to read from across the room
  banner(event ? (event.clean ? 'Good rep.' : event.notes[0]) : tell, now, w, h);

  $('speed').textContent = `${Math.round([...took].sort((a, b) => a - b)[took.length >> 1])} ms a look`;
  if (tell && status !== 'ok') say(tell, true);
  if (!body) { $('posture').textContent = 'not in view'; return; }
  $('posture').textContent = LONG[body.posture] ?? body.posture;
  $('view').textContent = body.view;
  $('lean').textContent = `${Math.round(body.tilt)}° from upright`;
  for (const s of [0, 1]) {
    $(`hand${s}`).textContent = handPlace(body.hands[s], body.posture);
    const limb = (joint, word) => body.seen[joint + s] < 0.5 ? 'not in view' : `${Math.round(body.angles[joint + s])}° at the ${joint}, ${word(body.angles[joint + s])}`;
    const words = (a) => (a > 150 ? 'straight' : a > 110 ? 'a little bent' : a > 70 ? 'bent' : 'closed');
    $(`arm${s}`).textContent = limb('elbow', words);
    $(`leg${s}`).textContent = limb('knee', words);
  }
  $('depth').textContent = angle === undefined ? '' : goal === undefined ? `${Math.round(angle)}°` : `${Math.round(angle)}° now, goal ${goal}°`;
  if (status !== 'ok') return;
  if (held !== undefined) {
    $('count').textContent = `${Math.floor(held)}s`;
    say(tell || 'Good. Hold it.', !good);
  } else if (event) {
    $('count').textContent = total.good;
    const words = event.clean ? 'Good rep.' : event.notes.join(' ');
    say(event.full && !event.clean ? `Counted. ${words}` : words, !event.clean);
    $('log').prepend(Object.assign(document.createElement('li'), { textContent: words }));
  } else if (tell) say(tell, true);
}

let sign = '', signUntil = 0;
function banner(words, now, w, h) {
  if (words) { sign = words; signUntil = now + 1600; }
  const size = Math.round(h / 12), pad = size * 0.5;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `800 ${size * 2.4}px system-ui, sans-serif`;
  const count = $('count').textContent, wide = ctx.measureText(count).width;
  ctx.fillStyle = '#101820cc';
  ctx.fillRect(0, 0, wide + pad * 2, size * 2.4 + pad);
  ctx.fillStyle = '#fff';
  ctx.fillText(count, pad, pad * 0.6);
  if (now > signUntil) return;
  ctx.font = `700 ${size}px system-ui, sans-serif`;
  const lines = [''];
  for (const word of sign.split(' ')) {
    const longer = `${lines.at(-1)} ${word}`.trim();
    if (ctx.measureText(longer).width < w - pad * 2) lines[lines.length - 1] = longer; else lines.push(word);
  }
  const top = h - lines.length * size * 1.15 - pad;
  ctx.fillStyle = '#101820cc';
  ctx.fillRect(0, top - pad * 0.5, w, h);
  ctx.fillStyle = sign === 'Good rep.' ? '#7be08a' : '#ffd166';
  lines.forEach((line, i) => ctx.fillText(line, pad, top + i * size * 1.15));
}

function say(words, fix) {
  if (words === said) return;
  said = words;
  $('verdict').textContent = words;
  $('verdict').classList.toggle('fix', fix);
}

function drawBody(points, body, w, h) {
  const unit = Math.min(w, h) / 100;
  const at = (i) => [(mirrored ? 1 - points[i].x : points[i].x) * w, points[i].y * h];
  const line = (a, b, colour) => {
    const sure = Math.min(points[a].visibility ?? 1, points[b].visibility ?? 1);
    ctx.globalAlpha = sure < 0.5 ? 0.25 : 1;
    for (const [c, size] of [['#101820', 1.7], [colour, 0.9]]) { ctx.strokeStyle = c; ctx.lineWidth = unit * size; ctx.beginPath(); ctx.moveTo(...at(a)); ctx.lineTo(...at(b)); ctx.stroke(); }
  };
  ctx.lineCap = 'round';
  ctx.textBaseline = 'alphabetic';
  line(11, 12, MIDDLE);
  line(23, 24, MIDDLE);
  for (const [a, b] of BONES) { line(a, b, LEFT); line(a + 1, b + 1, RIGHT); }
  ctx.font = `700 ${unit * 3}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  const label = (i, text, colour, dy = 0) => {
    if ((points[i].visibility ?? 1) < 0.5) return;
    const [x, y] = at(i);
    ctx.globalAlpha = 1;
    ctx.lineWidth = unit * 0.9;
    ctx.strokeStyle = '#101820';
    ctx.strokeText(text, x, y + dy * unit);
    ctx.fillStyle = colour;
    ctx.fillText(text, x, y + dy * unit);
  };
  for (const s of [0, 1]) {
    const c = s ? RIGHT : LEFT;
    label(15 + s, `${SIDES[s]} hand`, c, -3);
    if (body.seen[`elbow${s}`] >= 0.5) label(13 + s, `${Math.round(body.angles[`elbow${s}`])}°`, c, 4);
    if (body.seen[`knee${s}`] >= 0.5) label(25 + s, `${Math.round(body.angles[`knee${s}`])}°`, c, 4);
  }
  ctx.globalAlpha = 1;
}

function stop() {
  run++;
  source?.end?.();
  source = null;
  sign = '';
  $('stop').hidden = true;
  // Only on this computer: the points (no picture), so a wrong count can be replayed and fixed.
  if (tape.length > 30) fetch('/save-points', { method: 'POST', body: JSON.stringify({ exercise: doing, at: new Date().toISOString(), shape, said: [...$('log').children].map((li) => li.textContent).reverse(), tape }) }).catch(() => {});
  tape = [];
}

const fromVideo = (hint, end) => ({ hint, end, next: () => { if (!video.videoWidth || video.currentTime === lastTime) return null; lastTime = video.currentTime; return video; } });

$('camera').onclick = () => begin(async () => {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } });
  const end = () => { stream.getTracks().forEach((t) => t.stop()); video.srcObject = null; };
  try { video.srcObject = stream; await video.play(); } catch (error) { end(); throw error; }
  return fromVideo(`Step back until I can see your whole body. ${START[viewFor($('exercise').value)]}`, end);
}, true);

$('file').onchange = () => {
  const [file] = $('file').files;
  $('file').value = '';
  if (file) begin(async () => {
    const url = URL.createObjectURL(file);
    const end = () => { video.pause(); video.removeAttribute('src'); video.load(); URL.revokeObjectURL(url); };
    try { video.src = url; await video.play(); } catch (error) { end(); throw error; }
    return fromVideo(file.name, end);
  }, false);
};

$('practice').onclick = () => {
  const id = $('exercise').value, m = moves.find((x) => x.id === id);
  if (m) begin(async () => {
    const data = await loadDrawing(`man_${id}_a`), small = Object.assign(document.createElement('canvas'), { width: 640, height: 640 }), full = Object.assign(document.createElement('canvas'), { width: 640, height: 640 });
    const a = small.getContext('2d'), b = full.getContext('2d'), frames = Math.floor(data.op), from = performance.now();
    return { hint: `Practice figure: ${m.name}`, next: () => {
      const t = (((performance.now() - from) / 1000) * data.fr) % (m.loops ? frames : frames * 2);
      paint(a, data, t > frames ? frames * 2 - t : t);
      b.fillStyle = '#cfcac0';
      b.fillRect(0, 0, 640, 640);
      b.drawImage(small, 0, 0);
      return full;
    } };
  }, false);
};
$('stop').onclick = () => { stop(); $('note').textContent = 'Stopped.'; };
$('exercise').onchange = () => { if (source) $('stop').click(); $('name').textContent = moves.find((m) => m.id === $('exercise').value).name; $('note').textContent = START[viewFor($('exercise').value)]; };
$('place').onchange = () => { fill($('exercise').value); $('exercise').onchange(); };
