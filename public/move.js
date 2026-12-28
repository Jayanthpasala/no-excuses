// Walk, run, cycle or a mix: the phone's own GPS and movement sensor -> outing.js -> recorded voice. The place never leaves the phone.
import { dayKey, load, timeText } from '/habits.js';
import { carryOn, clockText, dropOuting, feed, finish, keepOuting, keepShape, KINDS, kmText, markText, MODES, newOuting, paceText, pause, rhythmOf, setPart, shapeOf, shapes, silent, still, worth } from '/outing.js';
import { ownSounds } from '/ownvoice.js';
import { freshPlan, loadPlan } from '/plan.js';
import { routeSvg, sample } from '/route.js';

const $ = (id) => document.getElementById(id), GOING = 'going';
// On this computer or the home network only: the raw points are kept (metres from the start, no place), so a wrong distance can be replayed and fixed.
const KEEPS = /^(localhost|127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);
const ABOUT = { walk: 'Any walk counts: to the shop, around the block, up and down the terrace.', run: 'Start slowly. If you can still talk, the speed is right.', cycle: 'Put the phone in your pocket or on the handlebar.', mix: 'Do all three in any order. The phone works out which is which, and you can correct it afterwards.' };
const GOALS = { walk: [[0, 1, 2, 3, 5], [10, 20, 30, 45, 60]], run: [[0, 1, 2, 3, 5, 10], [10, 20, 30, 45, 60]], cycle: [[0, 5, 10, 20, 30], [15, 30, 45, 60, 90]], mix: [[0, 2, 5, 10, 20], [20, 30, 45, 60, 90]] };
let mode = 'walk', o = null, watch = null, lock = null, timer, shown = 0, view = null;

// ---- Before the start ----
function setup(want) {
  for (const id of ['road', 'result']) $(id).hidden = true;
  $('setup').hidden = false;
  document.title = 'Go outside: No Excuses';
  $('keeps').textContent = KEEPS ? 'Your place stays on this phone. For testing, the shape of the route (metres from the start, no place) is saved on the computer.' : 'Your place stays on this phone. Only the distance and the time are saved to your account.';
  $('lang').value = localStorage.getItem('coachlang') || localStorage.getItem('lang') || 'te-IN';
  if (!$('lang').value) $('lang').value = 'en-IN'; // recorded in three languages
  choose(mode, want);
  const old = unfinished();
  $('open').hidden = !old;
  if (old) $('open').innerHTML = `<h2>${MODES[old.mode]} not finished</h2><p>${kmText(old.metres)} km so far. It stopped when this page was closed.</p><button type="button" class="btn sun" data-do="on">Carry on</button><button type="button" class="link" data-do="end">Finish it here</button>`;
  const p = loadPlan(dayKey()) ?? freshPlan(dayKey()), all = shapes(), list = Object.values(p.outings).sort((a, b) => +b.id.slice(1) - +a.id.slice(1)).slice(0, 10);
  $('earlier').innerHTML = list.length ? `<h2>Earlier</h2><ul class="gone">${list.map((r) => `<li><a href="#${r.id}">${all[r.id] ? routeSvg(all[r.id], r.metres, { size: [160, 130] }) : '<span></span>'}<span><b>${nameOf(r)}</b><span class="quiet">${dayText(r)}</span></span><strong>${kmText(r.metres)} km</strong></a></li>`).join('')}</ul>` : '';
}
const nameOf = (r) => (new Set(r.parts.map(([k]) => k)).size > 1 ? [...new Set(r.parts.map(([k]) => KINDS[k]))].join(', ').replace(/, (?=[^,]*$)/, ' and ').replace(/(?<=[ ])[RWC]/g, (c) => c.toLowerCase()) : KINDS[r.parts[0][0]]);
const dayText = (r) => `${r.day === dayKey() ? 'Today' : new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${r.day}T00:00Z`))} at ${timeText(r.at)}`;
function choose(next, want = null) {
  mode = next;
  $('modes').innerHTML = Object.entries(MODES).map(([k, name]) => `<button type="button" class="stone" role="radio" data-mode="${k}" aria-checked="${k === mode}" tabindex="${k === mode ? 0 : -1}">${name}</button>`).join('');
  $('about').textContent = ABOUT[mode];
  $('go').textContent = mode === 'mix' ? 'Start' : `Start the ${{ walk: 'walk', run: 'run', cycle: 'ride' }[mode]}`;
  const [kms, mins] = GOALS[mode].map((l) => [...l]);
  if (want?.km && !kms.includes(want.km)) kms.push(want.km); if (want?.minutes && !mins.includes(want.minutes)) mins.push(want.minutes);
  const sort = (l) => l.sort((a, b) => a - b);
  $('goal').innerHTML = sort(kms).map((n) => `<option value="${n ? `km:${n}` : ''}">${n ? `for ${n} km` : 'for as long as I like'}</option>`).join('') + sort(mins).map((n) => `<option value="minutes:${n}">for ${n} minutes</option>`).join('');
  $('goal').value = want?.km ? `km:${want.km}` : want?.minutes ? `minutes:${want.minutes}` : '';
}
$('modes').onclick = (e) => { const m = e.target.closest('[data-mode]')?.dataset.mode; if (m) { choose(m); $('modes').querySelector('[aria-checked="true"]').focus(); } };
$('modes').onkeydown = (e) => { const all = Object.keys(MODES), by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!by) return; e.preventDefault(); choose(all[(all.indexOf(mode) + by + 4) % 4]); $('modes').querySelector('[aria-checked="true"]').focus(); };
$('lang').onchange = () => localStorage.setItem('coachlang', $('lang').value);

// ---- Voice: loaded before the start, because there may be no internet outside ----
let audio, clips = {}, clipsFor, playing = null, sound = null, line = [];
async function loadVoice(lang) {
  if (clipsFor === lang) return;
  const mine = await ownSounds(lang), [out, all] = await Promise.all(['out', 'lines'].map(async (f) => (await fetch(`/voice/${f}.json`)).json())), found = {};
  await Promise.all(Object.entries({ ...out[lang], out_half: all[lang].halfway }).map(async ([key, [text]]) => {
    const name = key === 'out_half' ? 'halfway' : key, usual = async () => { const answer = await fetch(`/voice/${lang}/${name}-0.mp3`); if (!answer.ok) throw new Error(`No voice ${lang} ${key}`); return answer.arrayBuffer(); };
    found[key.slice(4)] = { text, sound: await audio.decodeAudioData(mine.get(`${name}:0`) ?? await usual()) };
  }));
  clips = found;
  clipsFor = lang;
}
function speak(...keys) { line.push(...keys.filter((k) => clips[k])); line = line.slice(-4); if (!playing) next(); }
function speakNow(key) { line = clips[key] ? [key] : []; if (sound) sound.stop(); else if (!playing) next(); } // an answer to a button does not wait
async function next() {
  const key = line.shift();
  if (!key) return void (playing = null);
  playing = key;
  $('say').textContent = clips[key].text;
  $('say').lang = clipsFor.slice(0, 2);
  if (audio.state !== 'running') await Promise.race([audio.resume().catch(() => {}), new Promise((r) => setTimeout(r, 1000))]); // after a phone call
  const node = (sound = audio.createBufferSource());
  node.buffer = clips[key].sound;
  node.connect(audio.destination);
  let gone = false;
  const after = () => { if (!gone) { gone = true; sound = null; next(); } };
  node.onended = after;
  setTimeout(after, node.buffer.duration * 1000 + 1500); // never stuck, even when the phone is silent
  node.start();
}

// ---- The sensors ----
let shaking = [], beat = null, raw = [], best = Infinity, asked = 0;
function shake(e) {
  const a = e.accelerationIncludingGravity;
  if (a?.x === null || a?.x === undefined) return;
  const now = e.timeStamp || performance.now();
  shaking.push([now, Math.hypot(a.x, a.y, a.z)]);
  if (shaking.length > 700) shaking = shaking.slice(-600);
}
function readShaking() {
  const last = shaking.at(-1)?.[0] ?? 0, now = performance.now(), recent = shaking.filter(([t]) => t > last - 5000);
  if (!recent.length || now - last > 2000) return null;
  const skip = Math.max(1, Math.round(20 / ((recent.at(-1)[0] - recent[0][0]) / Math.max(1, recent.length - 1)))); // about fifty a second is enough
  return rhythmOf(recent.filter((_, i) => i % skip === 0));
}
function point({ coords, timestamp }) {
  if (!o) return;
  // some phones give the time of an old point; the clock of the page is used for everything
  const t = Math.abs(Date.now() - timestamp) > 60_000 ? Date.now() : timestamp;
  if (Date.now() - t > 10_000) return;
  best = Math.min(best, coords.accuracy);
  beat = readShaking();
  const news = feed(o, { lat: coords.latitude, lon: coords.longitude, acc: coords.accuracy, speed: coords.speed, t }, beat);
  if (KEEPS && o.at0 && raw.length < 12_000) raw.push([t - o.start, +((coords.longitude - o.at0[1]) * Math.cos((o.at0[0] * Math.PI) / 180) * 111320).toFixed(1), +((coords.latitude - o.at0[0]) * 110574).toFixed(1), Math.round(coords.accuracy), coords.speed === null ? null : +coords.speed.toFixed(2), ...(beat ? [beat.steps, beat.strength, beat.sure].map((n) => +n.toFixed(2)) : [])]);
  tell(news);
  draw(true);
}
function trouble(error) {
  if (error.code !== 1) return; // no signal yet: the clock below says so
  stop();
  o = null;
  localStorage.removeItem(GOING);
  setup();
  $('status').textContent = 'The app may not see where you are. Allow location for this page in your browser, then press Start again.';
}
function listen() { if (watch !== null) navigator.geolocation.clearWatch(watch); watch = navigator.geolocation.watchPosition(point, trouble, { enableHighAccuracy: true, maximumAge: 0, timeout: 30_000 }); }
const stayOn = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* low battery: the page still works while it is open */ } };

// ---- What the coach says ----
let stood = false, bus = -Infinity;
function tell(news) {
  for (const n of news) {
    if (n.km) speak(n.km <= 12 ? `km_${n.km}` : 'km', ...(n.change ? [n.change] : []));
    if (n.kind) speak(`now_${n.kind}`);
    if (n.half) speak('half');
    if (n.goal) speak('goal');
    if (n.back && o.metres) speak('lost');
    if (n.car && Date.now() - bus > 120_000) { bus = Date.now(); speak('car'); }
  }
}

// ---- The road ----
$('go').onclick = async () => {
  const [unit, n] = $('goal').value.split(':');
  await begin(newOuting(mode, Date.now(), unit ? { [unit]: +n } : null), mode);
};
async function begin(outing, first) {
  if (!navigator.geolocation || !isSecureContext) return void ($('status').textContent = 'This browser cannot tell where you are. Open the app in Chrome or Safari on your phone.');
  $('go').disabled = true;
  $('status').textContent = '';
  try {
    audio ??= new AudioContext();
    audio.resume();
    if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) await DeviceMotionEvent.requestPermission().catch(() => {}); // iPhones ask
    await loadVoice($('lang').value);
  } catch (error) {
    console.error(error);
    $('status').textContent = 'The coach\'s voice did not load. Check your internet and press Start again.';
    $('go').disabled = false;
    return;
  }
  $('go').disabled = false;
  [o, raw, shaking, best, asked, stood, shown, line] = [outing, [], [], Infinity, 0, false, outing.moving, []];
  $('setup').hidden = $('result').hidden = true;
  $('road').hidden = false;
  document.title = `${MODES[o.mode]}: No Excuses`;
  addEventListener('devicemotion', shake);
  listen();
  stayOn();
  clearInterval(timer);
  timer = setInterval(tick, 1000);
  $('map').innerHTML = '';
  speak(first);
  paused();
  light();
  save();
  tick();
}
let saved = 0, dimAt = 0;
function save() { saved = Date.now(); if (o) localStorage.setItem(GOING, JSON.stringify(o)); }
const unfinished = () => { try { const old = JSON.parse(localStorage.getItem(GOING)); return old?.v === 1 && old.metres ? old : null; } catch { return null; } };
function clock() { // between two points the clock runs on, but not while the person stands
  const now = Date.now(), run = o.paused || !o.from || still(o, now) ? 0 : Math.min(5000, Math.max(0, now - o.from.t));
  return (shown = Math.max(shown, o.moving + run));
}
function tick() {
  if (!o) return;
  const now = Date.now();
  if (!o.paused) {
    if (!o.now && ++asked === 12) speak('signal');
    if (still(o, now) && now - o.from.t > 60_000 && !silent(o, now) && !stood) { stood = true; speak('still'); }
    if (!still(o, now)) stood = false;
  }
  if (now - saved > 10_000) save();
  if (!$('road').hidden && $('dark').hidden && !o.paused && now > dimAt) $('dark').hidden = false;
  draw();
}
function draw(moved = false) {
  if (!o) return;
  const now = Date.now(), kind = o.parts.at(-1)?.kind ?? (o.mode === 'mix' ? '' : o.mode), ms = clock(), [pace, unit] = o.speed > 0.4 && !still(o, now) && !o.paused ? paceText(kind || 'walk', o.speed * 60, 60_000) : paceText(kind || 'walk', o.metres, o.moving);
  $('km').textContent = $('darkkm').textContent = kmText(o.metres);
  $('time').textContent = clockText(ms);
  $('darktime').textContent = `${clockText(ms)}${o.now || o.paused ? '' : ', waiting for GPS'}`;
  $('kind').textContent = kind ? KINDS[kind] : 'Mix';
  $('pace').textContent = pace || '0:00'.slice(0, kind === 'cycle' ? 1 : 4);
  $('unit').textContent = kind === 'cycle' ? 'Km an hour' : 'Minutes for 1 km';
  $('signal').textContent = o.paused ? 'Paused' : !o.now ? (asked > 25 && best > 200 && best < Infinity ? 'Allow the precise location for this page' : 'Looking for GPS. Step outside.') : silent(o, now) ? 'GPS is gone. Nothing is counted now.' : o.weak ? 'Weak GPS' : still(o, now) ? 'Standing still' : goalText();
  if (moved && $('dark').hidden) $('map').innerHTML = routeSvg(shapeOf(o.route), o.metres, { live: true });
}
const goalText = () => (!o.goal ? 'GPS is good' : o.reached ? 'Goal reached' : o.goal.km ? `${kmText(Math.max(0, o.goal.km * 1000 - o.metres))} km to go` : `${clockText(Math.max(0, o.goal.minutes * 60_000 - o.moving))} to go`);
function paused() { $('pause').textContent = o.paused ? 'Carry on' : 'Pause'; $('end').hidden = !o.paused; }
$('pause').onclick = () => {
  if (o.paused) { carryOn(o, Date.now()); listen(); speakNow('on'); } else { pause(o, Date.now()); speakNow('pause'); }
  paused(); light(); save(); draw();
};
$('end').onclick = () => { speakNow('end'); over(); };

// ---- The dark screen: saves the battery, and a pocket cannot press anything ----
function light() { $('dark').hidden = true; dimAt = Date.now() + 25_000; }
let holding;
const letGo = () => { clearTimeout(holding); $('dark').classList.remove('held'); };
$('dark').onpointerdown = () => { $('dark').classList.add('held'); holding = setTimeout(() => { letGo(); light(); draw(true); }, 900); };
for (const e of ['pointerup', 'pointercancel', 'pointerleave']) $('dark').addEventListener(e, letGo);
$('dark').oncontextmenu = (e) => e.preventDefault();
$('dark').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); light(); draw(true); } };
$('dim').onclick = () => { $('dark').hidden = false; };
$('road').addEventListener('pointerdown', (e) => { if (!e.target.closest('#dark')) dimAt = Date.now() + 25_000; });
document.addEventListener('visibilitychange', () => { if (!o) return; save(); if (!document.hidden) { if (!o.paused) listen(); stayOn(); draw(true); } });
addEventListener('pagehide', save);

// ---- The end ----
function stop() { if (watch !== null) navigator.geolocation.clearWatch(watch); watch = null; removeEventListener('devicemotion', shake); clearInterval(timer); lock?.release().catch(() => {}); lock = null; $('road').hidden = true; }
function over() {
  stop();
  const rec = finish(o), route = o.route, enough = worth(rec);
  if (enough) { keepOuting(rec); keepShape(rec.id, route); trial(rec); }
  o = null;
  localStorage.removeItem(GOING);
  if (enough) history.replaceState(null, '', `#${rec.id}`); else history.replaceState(null, '', location.pathname);
  if (enough) return show(rec.id);
  setup();
  $('status').textContent = 'That was too short to keep. It needs at least 50 metres.';
}
$('open').onclick = (e) => {
  const what = e.target.closest('[data-do]')?.dataset.do, old = unfinished();
  if (!what || !old) return;
  if (what === 'on') { carryOn(old, Date.now()); return void begin(old, 'on'); }
  o = old;
  over();
};
// For testing at home: sent to the computer now, or the next time the page is opened on the home Wi-Fi.
async function trial(rec) {
  if (!KEEPS) return;
  if (rec) localStorage.setItem('trial', JSON.stringify({ kind: 'outing', rec, raw }));
  const text = localStorage.getItem('trial');
  if (text && (await fetch('/save-points', { method: 'POST', body: text }).catch(() => null))?.ok) localStorage.removeItem('trial');
}

let sure = false;
function show(id) {
  const rec = loadPlan(dayKey())?.outings[id], shape = shapes()[id];
  if (!rec) { history.replaceState(null, '', location.pathname); return setup(); }
  view = id;
  $('setup').hidden = $('road').hidden = true;
  $('result').hidden = false;
  document.title = `${kmText(rec.metres)} km: No Excuses`;
  const kinds = [...new Set(rec.parts.map(([k]) => k))], one = kinds.length === 1 ? kinds[0] : '', [pace, unit] = paceText(one || 'walk', rec.metres, rec.seconds * 1000), marks = markText(rec, load()), slow = Math.max(...rec.splits, 1);
  $('result').innerHTML = `<header><h1>${kmText(rec.metres)} <small>km</small></h1><a class="link" href="/train">Close</a></header>
    <p class="sum"><span>${clockText(rec.seconds * 1000)} moving</span>${one && pace ? `<span>${pace} ${unit}</span>` : ''}<span class="quiet">${dayText(rec)}</span></p>
    <div>${shape ? `<div class="drawn">${routeSvg(shape, rec.metres)}</div>` : '<p class="quiet">The drawing of this route is on the phone you took along.</p>'}
    ${rec.gaps ? `<p style="margin-top:.8rem">GPS was gone ${rec.gaps[0] === 1 ? 'once' : `${rec.gaps[0]} times`}, for ${clockText(rec.gaps[1] * 1000)} in all. Nothing was added for that, so you may have gone further.</p>` : ''}</div>
    <div><h2 style="margin-top:1.6rem">${rec.parts.length > 1 ? `${rec.parts.length} parts` : 'What it was'}</h2><ul class="partly">${rec.parts.map(([k, m, s], i) => `<li><p>${sample(k)}<span><b>${KINDS[k]}</b> ${kmText(m)} km in ${clockText(s * 1000)}</span></p><div class="pick" role="group" aria-label="Part ${i + 1} was">${Object.entries(KINDS).map(([kind, name]) => `<button type="button" data-part="${i}" data-kind="${kind}" aria-pressed="${kind === k}">${name}</button>`).join('')}</div></li>`).join('')}</ul>
    ${rec.splits.length > 1 ? `<h2 style="margin-top:1.4rem">Each kilometre</h2><dl class="each">${rec.splits.map((s, i) => `<dt>${i + 1}</dt><dd><i style="width:${Math.round((s / slow) * 100)}%"></i></dd><dd>${clockText(s * 1000)}</dd>`).join('')}</dl>` : ''}
    <div class="after">${marks.length ? `<p><b>Marked in your habits.</b> ${marks.join('. ')}.</p>` : ''}<a class="btn" href="/train">Finish</a><button type="button" class="link" data-drop>${sure ? 'Tap again to throw it away' : 'Throw it away'}</button></div></div><section id="then" hidden></section>`;
  if (rec.day === dayKey()) import('/then.js').then((m) => { const box = $('then'); if (box) m.showNext(box, 'exercise'); }).catch(console.error);
}
$('result').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.kind) { sure = false; setPart(view, +b.dataset.part, b.dataset.kind); return show(view); }
  if (!sure) { sure = true; return show(view); }
  dropOuting(view);
  sure = false;
  history.replaceState(null, '', location.pathname);
  setup();
  scrollTo(0, 0);
};

// #run, #walk:20m, #cycle:10km from the coach; #o123 is one from before
function open() {
  if (o) return;
  const said = decodeURIComponent(location.hash.slice(1)), [, m, n, unit] = /^(walk|run|cycle|mix)(?::(\d{1,3})(m|km))?$/.exec(said) ?? [];
  sure = false;
  if (/^o\d+$/.test(said)) { show(said); return scrollTo(0, 0); }
  if (m) mode = m;
  setup(+n > 0 ? { [unit === 'km' ? 'km' : 'minutes']: +n } : null);
}
addEventListener('hashchange', open);
open();
trial();
