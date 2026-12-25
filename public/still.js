// Small still pictures of exercises: put stillHtml() in the page, then call drawStills().
import { loadDrawing, paint } from '/drawing.js';
export const stillHtml = (id, i = 0) => `<canvas class="still" width="240" height="240" data-d="${i % 2 ? 'woman' : 'man'}_${id}_a" aria-hidden="true"></canvas>`;
export async function drawStills(root = document) {
  for (const c of root.querySelectorAll('.still:not([data-on])')) {
    c.dataset.on = '';
    try { const d = await loadDrawing(c.dataset.d); if (c.isConnected) paint(c.getContext('2d'), d, Math.floor(d.op) * 0.6); } catch (error) { console.error(error); } // the name beside it still says which it is
  }
}
