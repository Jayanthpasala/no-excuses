// Runs before every page of the app is drawn: first log in, then say yes to the rules. What costs money is guarded again on the server (api/_who.js).
// Someone looking around without a login (uid "tour", see tour.js) sees every page but their account. data-open: this page also works for someone who has just arrived.
(() => {
  const { only, open } = document.currentScript.dataset;
  let me = null;
  try { me = JSON.parse(localStorage.getItem('account')); } catch { /* same as not logged in */ }
  const agreed = /^1 /.test(localStorage.getItem('agreed') ?? '');
  const to = !me?.uid ? (open === undefined ? '/welcome' : '') : me.uid === 'tour' ? (only ? '/welcome#own' : '') : !only && !agreed ? '/start' : '';
  if (!to) return;
  document.documentElement.style.display = 'none';
  location.replace(to);
})();
