// Log in, see that everything is saved, log out, or delete it all.
import { esc } from '/bits.js';
import { account, deleteAll, logIn, logOut, open, sync } from '/cloud.js';
import { G, words } from '/google.js';

const $ = (id) => document.getElementById(id), main = $('main');
let state = 'saving', off = false, joined = false;

function draw(wrong = '') {
  const me = account(), out = me && state === 'out';
  main.innerHTML = me && !out ? `<div><h1>${joined ? 'You are in' : 'Your account'}</h1><p class="who"><b>${esc(me.name)}</b>${esc(me.email)}</p><p class="lead" role="status" id="state"></p></div>
    <div class="do"><p role="alert">${esc(wrong)}</p><a class="btn" href="/">${joined ? 'Start' : 'Back to Home'}</a><span class="two"><a class="link" href="/privacy">Privacy</a><a class="link" href="/terms">Terms</a><a class="link" href="/credits">Credits</a></span><button type="button" class="link" data-act="out">Log out</button><button type="button" class="link" data-act="delete">Delete my account and data</button></div>`
    : `<div><h1>${out ? 'Log in again' : 'One streak, every phone.'}</h1><p class="lead">${out ? 'Your account was closed on this phone. Log in and saving goes on.' : 'Log in and your habits, week, food and health notes come with you.'}</p></div>
    <div class="do"><p role="alert">${esc(wrong)}</p>${off ? '' : `<button type="button" class="btn google" data-act="in">${G}Continue with Google</button>`}<a class="link" href="/">Back to Home</a><p class="small">Your notes are kept in a Google database in Mumbai. Other users cannot open them. The camera picture from your exercise is never saved.</p></div>`;
  tell();
}
function tell() { if ($('state')) $('state').textContent = { saving: 'Saving to your account.', saved: 'Everything is saved. Log in on another phone and it is there too.', offline: 'No connection right now. It is safe on this phone and will be saved later.' }[state] ?? ''; }
addEventListener('cloud', (e) => { const before = state; state = e.detail; if (before !== state && 'out' === state) draw(); else tell(); });

function sheet(title, html) { $('sheetname').textContent = title; $('inside').innerHTML = html; $('sheet').showModal(); }
$('cancel').onclick = () => $('sheet').close();

main.onclick = async (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  if (b.dataset.act === 'in') {
    b.disabled = true;
    try { await logIn(); joined = true; state = 'saving'; draw(); await sync().catch(() => {}); } catch (error) { draw(words(error)); }
  }
  if (b.dataset.act === 'out') sheet('Log out of this phone?', '<p>Everything stays in your account. This phone is emptied, so the next person cannot see it.</p><p role="alert" id="bad" class="wrong"></p><button type="button" class="btn" data-go="out">Log out</button>');
  if (b.dataset.act === 'delete') sheet('Delete everything?', '<p>Your habits, week, food, health notes and lab results are deleted from your account and from this phone. Nobody can bring them back. Google asks who you are once more.</p><p role="alert" id="bad" class="wrong"></p><button type="button" class="btn" data-go="delete">Delete everything</button>');
};
$('inside').onclick = async (e) => {
  const b = e.target.closest('[data-go]');
  if (!b) return;
  b.disabled = true;
  try { await (b.dataset.go === 'out' ? logOut() : deleteAll()); location.href = '/'; } catch (error) { $('bad').textContent = error.code?.startsWith('auth/') || !error.code ? words(error) : 'No connection. Try again when you are online.'; b.disabled = false; }
};

draw();
// Get ready before the tap, or the browser may stop the Google window.
open().catch((error) => { if (error.off) { off = true; if (!account()) draw(error.message); } });
