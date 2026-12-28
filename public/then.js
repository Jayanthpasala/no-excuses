// The strip at the end of a page: what to do next, so no page is a dead end.
import { everything } from '/all.js';
import { esc } from '/bits.js';
import { eaten, helpWith, missing } from '/keep.js';
import { nextThing } from '/next.js';
import { halfOf, wentOut } from '/plan.js';

// not: what this page is about already (exercise, habit, food or week)
function pick(all, not) {
  const next = nextThing(all, not), plate = eaten(all.food, all.today), low = missing(plate, all.need), late = all.hour >= 22 || all.hour < 4;
  if (late) return null;
  if (not === 'exercise' && (all.plan.done[all.today] || all.plan.small[all.today] || wentOut(all.plan, all.today)) && plate.protein < all.need && low.length) return { title: `Now eat. ${plate.protein} of ${all.need} g protein so far.`, say: `Muscles are built from it. Have ${helpWith(low)}.`, href: '/talk#food', go: 'Say what you ate' };
  if (next.type === 'rest') return nextThing(all).type !== 'rest' ? null : { ...next, href: '/week', go: 'See my week' };
  return { ...next, ...{ plan: { href: '/myweek', go: 'Set my week' }, exercise: next.easy ? { href: `/live#${halfOf(next.ids, all.moves)}`, go: 'Start with half sets' } : { href: `/live#${next.ids?.join(',')}`, go: 'Start' }, habit: { href: next.go ?? '/today', go: next.goText ?? 'Open my habits' }, food: { href: '/talk#food', go: 'Say what you ate' } }[next.type] };
}
export function showNext(box, not = '') {
  const next = pick(everything(), not);
  box.className = 'then';
  box.hidden = !next;
  box.innerHTML = next ? `<div><h2>Next: ${esc(next.title.replace(/^./, (c) => c.toLowerCase()))}</h2><p>${esc(next.say)}</p></div><a class="btn" href="${esc(next.href)}">${esc(next.go)}</a>` : '';
}
