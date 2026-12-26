// Everything kept on this device, read once for a page.
import { dayKey, load } from '/habits.js';
import { excuses, food, health, latest, proteinNeed } from '/keep.js';
import { freshPlan, loadPlan } from '/plan.js';
export const { moves } = await (await fetch('/moves.json')).json();
export const by = Object.fromEntries(moves.map((m) => [m.id, m]));
export function everything() {
  const today = dayKey(), body = health.load();
  return { today, hour: new Date().getHours(), minute: new Date().getMinutes(), book: load(), plan: loadPlan(today) ?? freshPlan(today), moves, food: food.load(), health: body, need: proteinNeed(latest(body, 'weight')?.value), excuses: excuses.load() };
}
// Draws again when the day changes, or when another page changed something.
export function keepFresh(draw) {
  let day = dayKey();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) draw(); });
  addEventListener('pageshow', (e) => { if (e.persisted) draw(); });
  addEventListener('storage', draw);
  setInterval(() => { if (dayKey() !== day) { day = dayKey(); draw(); } }, 30000);
}
