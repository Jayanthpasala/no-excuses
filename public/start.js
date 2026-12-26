// After the first login: two questions, then the app.
import { esc, tick } from '/bits.js';
import { account, forget, open, sync } from '/cloud.js';
import { dayKey } from '/habits.js';

const main = document.getElementById('main'), RULES = '1'; // a new number asks everyone again
const agreed = () => (localStorage.getItem('agreed') ?? '').startsWith(`${RULES} `), read = (page) => sessionStorage.getItem(`read/${page}.html`), local = account()?.uid === 'local';
if (agreed()) location.replace('/');
let step = sessionStorage.getItem('adult') ? 'rules' : 'age', wrong = '';

function draw() {
  const name = esc((account()?.name ?? '').split(' ')[0]);
  if (step === 'age') main.innerHTML = `<div class="ask1"><p>${name ? `Hello, ${name}. ` : ''}First of two questions.</p><h1>Are you 18 or older?</h1></div><div class="picks2"><button type="button" data-go="adult">Yes, I am</button><button type="button" data-go="young">No, not yet</button></div>`;
  if (step === 'young') main.innerHTML = `<div class="ask1"><h1>Come back when you are 18.</h1><p class="lead">No Excuses is made for adults, so we cannot let you in yet. We will remove your login and keep nothing.</p></div><div class="do"><p role="alert">${esc(wrong)}</p><button type="button" class="btn" data-go="leave">Remove my login</button><button type="button" class="link" data-go="age">I tapped the wrong one</button></div>`;
  if (step === 'rules') {
    const both = read('privacy') && read('terms'), row = (page, title, what) => `<a href="/${page}.html"><span><b>${title}</b>${what}</span>${read(page) ? tick('Opened') : '<u>Read</u>'}</a>`;
    main.innerHTML = `<div class="ask1"><p>Second and last question.</p><h1>Do you agree to these two pages?</h1></div><div class="picks2 two">${row('privacy', 'Privacy', 'What we keep, and what goes to Sarvam')}${row('terms', 'Terms', 'A coach, not a doctor. Know the risks')}</div><div class="do"><p role="status">${both ? '' : 'Open both, then come back here.'}</p><button type="button" class="btn" data-go="agree" ${both ? '' : 'disabled'}>I have read them and I agree</button><button type="button" class="link" data-go="leave">No, remove my login</button><p role="alert">${esc(wrong)}</p></div>`;
  }
}
main.onclick = async (e) => {
  const b = e.target.closest('[data-go]');
  if (!b) return;
  const go = b.dataset.go;
  wrong = '';
  if (go === 'adult') { sessionStorage.setItem('adult', '1'); step = 'rules'; }
  if (go === 'young' || go === 'age') { sessionStorage.removeItem('adult'); step = go; }
  if (go === 'agree') {
    localStorage.setItem('agreed', `${RULES} ${dayKey()}`);
    b.disabled = true;
    await Promise.race([sync().catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
    location.href = '/';
    return;
  }
  if (go === 'leave') {
    b.disabled = true;
    try { if (local) localStorage.removeItem('account'); else await forget(); sessionStorage.clear(); location.href = '/welcome.html'; return; } catch { wrong = 'That did not work. Check your connection and try again.'; }
  }
  draw();
  scrollTo(0, 0);
};
addEventListener('pageshow', () => { if (agreed()) location.replace('/'); else draw(); }); // back from reading a page
if (!local) open().catch(() => {});
