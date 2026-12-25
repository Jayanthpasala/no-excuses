// The sheet that offers other exercises. choose(id) runs when one is tapped.
import { inWords, WORKS } from '/muscles.js';
import { drawStills, stillHtml } from '/still.js';
const $ = (id) => document.getElementById(id);
export function offer(title, ids, by, choose) {
  $('swapname').textContent = title;
  $('options').innerHTML = ids.length ? ids.map((id, i) => `<button type="button" class="opt" data-id="${id}">${stillHtml(id, i)}<span><b>${by[id].name}</b><span class="quiet">${inWords(WORKS[id].main)}</span></span></button>`).join('') : '<p style="padding:1.5rem 1.15rem">Nothing else fits what you have. Add an item in My week to get more.</p>';
  $('options').onclick = (e) => { const b = e.target.closest('.opt'); if (b) { $('swap').close(); choose(b.dataset.id); } };
  $('swap').showModal();
  $('swap').scrollTop = 0;
  drawStills($('options'));
}
$('shut').onclick = () => $('swap').close();
$('swap').onclick = (e) => { if (e.target === $('swap')) $('swap').close(); };
