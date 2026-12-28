// "Plan my next week" on the report. A planner agent reads four weeks of counts and corrects the week like a teacher with a pen:
// the old day struck out in red, the new one written in blue. Nothing changes until the person says so, and it can be taken back.
import { esc, post } from '/bits.js';
import { guest } from '/cloud.js';
import { dayKey } from '/habits.js';
import { factsOf, saysOf } from '/next.js';
import { DAYS, changePlan, useWeek } from '/plan.js';

const KEY = 'nextweek', LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], SHORT = { upper: 'Upper', whole: 'Whole' };
const word = (k) => SHORT[k] ?? DAYS[k].name;
// What is kept: { ticket, facts, at } while the planner thinks, { plan, facts } when it is ready, { days, before } once it is used. So the page can be left.
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const save = (x) => (x ? localStorage.setItem(KEY, JSON.stringify(x)) : localStorage.removeItem(KEY));
const often = (n) => ['', 'once', 'twice', 'three times', 'four times'][n] ?? `${n} times`;
let timer, asking = false, wrong = '';

const strip = (was, days) => `<ol class="mend">${days.map((k, i) => `<li${k === was[i] ? '' : ' class="new"'}><span aria-hidden="true">${LONG[i].slice(0, 3)}</span>${k === was[i] ? '' : `<s aria-hidden="true">${word(was[i])}</s>`}<b aria-hidden="true">${word(k)}</b><span class="hide">${LONG[i]}: ${DAYS[k].name}${k === was[i] ? '' : `, was ${DAYS[was[i]].name}`}</span></li>`).join('')}</ol>`;

export function plannerHtml(all, better) {
  const facts = factsOf(all), kept = load(), now = facts?.week.join();
  if (kept && !kept.days && kept.facts.week.join() !== now) { save(null); return plannerHtml(all, better); } // the week was changed by hand meanwhile, so this plan is about an older one
  if (kept?.days && kept.days.join() !== now) { save(null); return plannerHtml(all, better); }
  const swap = better && better.rest !== null ? `<button type="button" class="link" id="swap" data-a="${better.hard}" data-b="${better.rest}">Or just move ${LONG[better.hard]} to ${LONG[better.rest]}</button>` : '';
  if (kept?.ticket) return `<div class="next" id="planner"><p class="big" role="status">The planner is reading your four weeks.</p>${strip(kept.facts.week, kept.facts.week).replace('class="mend"', 'class="mend reading"')}<p>It takes about half a minute. You can leave this page; the plan will be here.</p></div>`;
  if (kept?.plan) {
    const { days, why, try: tip } = kept.plan, was = kept.facts.week, same = days.join() === was.join();
    return `<div class="next" id="planner"><p class="big" role="status">${same ? 'Your week works. Keep it.' : esc(saysOf(was, days))}</p>${strip(was, days)}${same ? '' : `<dl class="because">${days.map((k, i) => { const reason = why.find((w) => w.day === i)?.reason ?? (kept.facts.marks[i].missed ? `Missed ${often(kept.facts.marks[i].missed)} in four weeks.` : ''); return k === was[i] || !reason ? '' : `<dt>${LONG[i]}</dt><dd>${esc(reason)}</dd>`; }).join('')}</dl>`}${tip ? `<p class="tip"><b>Try this:</b> ${esc(tip)}</p>` : ''}${same ? '<button type="button" class="link" data-plan="drop">Close</button>' : '<div class="two"><button type="button" class="btn" data-plan="use">Use this week</button><button type="button" class="link" data-plan="drop">Keep my week as it is</button></div>'}</div>`;
  }
  if (kept?.days) return `<div class="next" id="planner"><p class="big" role="status">Done. Your week is changed.</p>${strip(kept.days, kept.days)}<div class="two"><a class="btn" href="/myweek">See my week plan</a><button type="button" class="link" data-plan="undo">Undo</button></div></div>`;
  if (!facts) return `<h2 class="more">Plan my next week</h2><p class="lead">${all.plan.set ? 'This opens after three of your exercise days have passed, kept or missed. Then a planner can read them and suggest a better week.' : 'First <a href="/myweek">set your week</a>. After three exercise days a planner can read them and suggest a better one.'}</p>`;
  const lead = better ? `${LONG[better.hard]} was missed ${often(better.times)} in four weeks.` : 'What should next week look like?';
  return `<div class="next" id="planner"><p class="big">${lead}</p><p>The planner reads your last four weeks: the days you kept, the days you missed, your excuses, sleep and food. Then it suggests a week. You decide.</p>${wrong ? `<p class="wrong" role="alert">${esc(wrong)}</p>` : ''}<div class="two">${guest() ? '<a class="btn" href="/welcome#in">Log in to plan my week</a>' : `<button type="button" class="btn" data-plan="ask" ${asking ? 'disabled' : ''}>${asking ? 'Asking the planner…' : 'Plan my next week'}</button>`}${swap}</div></div>`;
}

// Buttons, and the looking back for the answer. draw: draws the page again.
export function wirePlanner(all, draw) {
  document.getElementById('planner')?.addEventListener('click', async (e) => {
    const what = e.target.dataset.plan, kept = load();
    if (what === 'ask' && !asking) {
      const facts = factsOf(all);
      asking = true; wrong = ''; draw();
      try { const { ticket } = await post('/api/plan', { facts }); save({ ticket, facts, at: Date.now() }); } catch (error) { wrong = error.message; }
      asking = false; draw(); there();
    }
    if (what === 'use') { const before = changePlan((p) => useWeek(p, kept.plan.days), dayKey()); save({ days: kept.plan.days, before }); draw(); there(); }
    if (what === 'undo') { changePlan((p) => { Object.assign(p, kept.before); }, dayKey()); save(null); draw(); there(); }
    if (what === 'drop') { save(null); draw(); there(); }
  });
  clearTimeout(timer);
  const kept = load();
  if (kept?.ticket) timer = setTimeout(() => look(draw), Math.max(kept.seen ? 5000 : 0, kept.at + 14_000 - Date.now()));
}
// After a button the page is drawn again, so the keyboard goes back to where it was.
const there = () => { const box = document.getElementById('planner'); if (box) { box.tabIndex = -1; box.focus({ preventScroll: true }); box.scrollIntoView({ block: 'nearest' }); } };

async function look(draw) {
  const kept = load();
  if (!kept?.ticket) return;
  try {
    const { wait, ticket, plan } = await post('/api/plan', { ticket: kept.ticket, facts: kept.facts });
    if (load()?.ticket !== kept.ticket) return draw(); // another page was faster
    if (wait) { save({ ...kept, ticket: ticket ?? kept.ticket, seen: true }); return wirePlannerAgain(draw); }
    save({ plan, facts: kept.facts });
  } catch (error) {
    if (!error.status && Date.now() - kept.at < 600_000) { save({ ...kept, seen: true }); return wirePlannerAgain(draw); } // no internet for a moment: the plan is still there
    wrong = error.message; save(null);
  }
  draw();
}
function wirePlannerAgain(draw) { clearTimeout(timer); timer = setTimeout(() => look(draw), 5000); }
