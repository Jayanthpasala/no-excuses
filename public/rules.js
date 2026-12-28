// Privacy and terms: remembers that this page was opened, and goes back to where the person came from.
try { sessionStorage.setItem(`read${location.pathname}`, '1'); } catch { /* only the tick is missing */ }
let me = null;
try { me = JSON.parse(localStorage.getItem('account')); } catch { /* not logged in */ }
const to = document.referrer === `${location.origin}/tour` ? '/tour' : !me?.uid ? '/welcome' : me.uid === 'tour' ? '/' : /^1 /.test(localStorage.getItem('agreed') ?? '') ? '/account' : '/start';
for (const a of document.querySelectorAll('[data-back]')) a.href = to;
