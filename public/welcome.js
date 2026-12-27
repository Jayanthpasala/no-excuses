// The front page: argue with the coach first, log in after. The answers here were written and spoken by the same coach as in the app, and saved.
import { esc, LANGS, tally, thali } from '/bits.js';
import { account, logIn, open, sync } from '/cloud.js';
import { showDrawing } from '/drawing.js';
import { G, words } from '/google.js';

if (account()) location.replace('/');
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
$('film').onerror = () => $('film').classList.add('gone'); // the film is not on GitHub
$('film').onplay = () => sound?.pause();
$('plate').innerHTML = thali({ grain: 1, protein: .35, vegetable: 0, dairy: .8, fruit: 0 });
$('marks').innerHTML = tally(10, 7);
$('langs').innerHTML = LANGS.map(([k, name]) => `<span lang="${k.slice(0, 2)}">${esc(name)}</span>`).join(' ');

// ---- Log in ----
const buttons = [...document.querySelectorAll('[data-in]')], oops = (text) => { for (const p of document.querySelectorAll('.oops')) p.textContent = text; };
const ready = (label) => { for (const b of buttons) { b.innerHTML = label; b.disabled = false; } };
let off = false;
ready(`${G}Continue with Google`);
// Get ready before the tap, or the browser may stop the Google window.
open().catch((error) => { if (error.off) { off = true; ready('Use it on this computer'); } });
for (const b of buttons) b.onclick = async () => {
  sound?.pause();
  oops('');
  for (const x of buttons) x.disabled = true;
  try {
    if (off) localStorage.setItem('account', JSON.stringify({ uid: 'local', name: '', email: '' }));
    else {
      await logIn();
      oops('Opening your notes.');
      await Promise.race([sync().catch(() => {}), new Promise((r) => setTimeout(r, 8000))]); // brings the yes to the rules from another phone
    }
    location.href = '/';
  } catch (error) { oops(words(error)); for (const x of buttons) x.disabled = false; }
};
