// The front page: argue with the coach first, log in after. The answers here were written and spoken by the same coach as in the app, and saved.
import { esc, LANGS, tally, thali } from '/bits.js';
import { account, clear, guest, logIn, open, sync } from '/cloud.js';
import { CHECKED } from '/checked.js';
import { showDrawing } from '/drawing.js';
import { G, words } from '/google.js';

if (account() && !guest()) location.replace('/');
const $ = (id) => document.getElementById(id), { lines, order } = await (await fetch('/voice/front/lines.json')).json();
const TONGUES = [['en', 'English'], ['hi', 'हिन्दी'], ['te', 'తెలుగు']];
let excuse = null, tongue = 'en', sound = null, figure = null, turn = 0;

function draw() {
  $('excuses').innerHTML = order.map(([k, said]) => `<li><button type="button" data-k="${k}" aria-pressed="${k === excuse}">${said}</button></li>`).join('');
  $('tongues').innerHTML = excuse ? TONGUES.map(([k, name]) => `<button type="button" data-t="${k}" lang="${k}" aria-pressed="${k === tongue}">${name}</button>`).join('') : '';
  if (!excuse) return;
  const line = lines[excuse][tongue];
  $('reply').lang = tongue; $('reply').className = `reply ${tongue === 'en' ? '' : 'in'}`; $('reply').textContent = line.say;
  $('also').textContent = line.english ?? '';
  // Five of what the coach just asked for, if the camera can count it; squats otherwise.
  const move = CHECKED.has(line.move) ? line.move : 'squat';
  $('doit').hidden = false;
  $('doit').innerHTML = `<a class="btn" href="/live#${move}:5">${move === line.move ? 'Fine. Count me' : 'Make it 5 squats. Count me'}</a><small>With your camera, no login. The picture stays on this device.</small>`;
  sessionStorage.setItem('tongue', { en: 'en-IN', hi: 'hi-IN', te: 'te-IN' }[tongue]);
}
async function show(move) {
  const mine = ++turn, next = await showDrawing($('fig'), `man_${move}_a`, move === 'march', () => mine === turn).catch(() => null);
  if (mine === turn) figure = next; else next?.destroy();
}
function answer() {
  draw();
  sound?.pause();
  sound = new Audio(`/voice/front/${excuse}-${tongue}.mp3`);
  sound.play().catch(() => {}); // the words are on the page too
  figure?.destroy();
  show(lines[excuse][tongue].move);
}
$('excuses').onclick = (e) => { const b = e.target.closest('[data-k]'); if (!b) return; excuse = b.dataset.k; answer(); $('excuses').querySelector(`[data-k="${excuse}"]`).focus({ preventScroll: true }); };
$('tongues').onclick = (e) => { const b = e.target.closest('[data-t]'); if (!b) return; tongue = b.dataset.t; answer(); $('tongues').querySelector(`[data-t="${tongue}"]`).focus({ preventScroll: true }); };

draw();
show('lat_pulldown'); // one from the gym, and below one for home: both calm drawings
showDrawing($('squat'), 'woman_push_up_a', false).catch(console.error);
$('tvhost').textContent = `${location.host}/tv`;
// The small TV counts each whole squat the model does.
showDrawing($('tvfig'), 'man_squat_a', false).then((model) => setInterval(() => { const n = Math.floor(model.turns() ?? 0) % 10 + 1; if ($('tvcount').textContent !== `${n}`) $('tvcount').textContent = n; }, 200)).catch(console.error);
$('film').onerror = () => $('film').classList.add('gone'); // the film is not on GitHub
$('film').onplay = () => sound?.pause();
// The same film with the coach's Telugu voice. It goes on from where you were.
$('dub').onclick = () => {
  const film = $('film'), at = film.currentTime, other = film.dataset.te, telugu = $('dub').lang === 'te';
  film.dataset.te = film.getAttribute('src');
  film.src = other;
  film.onloadedmetadata = () => { film.currentTime = at; };
  film.play().catch(() => {}); // the person can press play
  $('dub').lang = telugu ? 'en' : 'te';
  $('dub').textContent = telugu ? 'Watch in English' : 'తెలుగులో చూడండి';
};
$('plate').innerHTML = thali({ grain: 1, protein: .35, vegetable: 0, dairy: .8, fruit: 0 });
$('marks').innerHTML = tally(10, 7);
$('langs').innerHTML = LANGS.map(([k, name]) => `<span lang="${k.slice(0, 2)}">${esc(name)}</span>`).join(' ');

// ---- Log in ----
const buttons = [...document.querySelectorAll('[data-in]')], oops = (text) => { for (const p of document.querySelectorAll('.oops')) p.textContent = text; };
const ready = (label) => { for (const b of buttons) { b.innerHTML = label; b.disabled = false; } };
let off = false;
const why = { '#in': 'Log in, and your own notes start today.', '#own': 'That part is yours alone, so it needs a login.' }[location.hash];
if (why) oops(why);
ready(`${G}Continue with Google`);
// Get ready before the tap, or the browser may stop the Google window.
open().catch((error) => { if (error.off) { off = true; ready('Use it on this computer'); } });
for (const b of buttons) b.onclick = async () => {
  sound?.pause();
  oops('');
  for (const x of buttons) x.disabled = true;
  try {
    if (off) { if (guest()) clear(); localStorage.setItem('account', JSON.stringify({ uid: 'local', name: '', email: '' })); }
    else {
      await logIn();
      oops('Opening your notes.');
      await Promise.race([sync().catch(() => {}), new Promise((r) => setTimeout(r, 8000))]); // brings the yes to the rules from another phone
    }
    location.href = '/';
  } catch (error) { oops(words(error)); for (const x of buttons) x.disabled = false; }
};
