// Runs before every page of the app is drawn: first log in, then say yes to the rules. What costs money is guarded again on the server (api/_who.js).
(() => {
  const only = document.currentScript.dataset.only;
  let me = null;
  try { me = JSON.parse(localStorage.getItem('account')); } catch { /* same as not logged in */ }
  const to = !me?.uid ? '/welcome.html' : !only && !/^1 /.test(localStorage.getItem('agreed') ?? '') ? '/start.html' : '';
  if (!to) return;
  document.documentElement.style.display = 'none';
  location.replace(to);
})();
