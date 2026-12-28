// The week, told like a story: what went well, what stopped you, one change for next week.
import { by, everything, keepFresh } from '/all.js';
import { esc, lang, langName, post, tally } from '/bits.js';
import { addDays, dayKey } from '/habits.js';
import { REASON } from '/keep.js';
import { betterDay, namesOf, tipsOf, weekOf } from '/next.js';
import { kmText } from '/outing.js';
import { changePlan, DAYS, swapDays, weekdayOf } from '/plan.js';
import { ownVoice } from '/ownvoice.js';
import { hush, play, wake } from '/sound.js';

const main = document.getElementById('main'), NAME = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'], up = (s) => s.replace(/^./, (c) => c.toUpperCase());
const PLAY = '<i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg></i>';
// On a Monday or Tuesday with nothing in it yet, the week that has just ended says more.
const fresh = () => { const all = everything(), monday = addDays(all.today, -weekdayOf(all.today)); return weekdayOf(all.today) < 2 && !weekOf(all, monday).done && weekOf(all, addDays(monday, -7)).done > 0; };
let back = fresh() ? 1 : 0, told = {}, note = '';

function draw() {
  const all = everything(), monday = addDays(all.today, -weekdayOf(all.today) - back * 7), w = weekOf(all, monday), before = weekOf(all, addDays(monday, -7)), better = back ? null : betterDay(all), key = `${monday}${lang()}`;
  const empty = !w.done && !Object.keys(w.out).length && !w.kept && w.protein === null && !w.why.length;
  const lines = [];
  if (w.done) lines.push(`You exercised on ${WORD[w.done]} ${w.done === 1 ? 'day' : 'days'}${back ? '' : ' so far'}.${back || w.done >= before.done ? ` That is ${w.done === before.done ? 'the same as' : `${WORD[Math.abs(w.done - before.done)]} ${w.done > before.done ? 'more' : 'fewer'} than`} the week before.` : ''}`);
  else if (!empty) lines.push(back ? 'No exercise that week.' : 'No exercise yet this week. There is still time.');
  const went = [['walk', 'walked'], ['run', 'ran'], ['cycle', 'cycled']].filter(([k]) => w.out[k]?.[0] >= 50).map(([k, did]) => `${did} ${kmText(w.out[k][0])} km`);
  if (went.length) lines.push(`You ${went.join(', ').replace(/, (?=[^,]*$)/, ' and ')}.`);
  if (w.all) lines.push(`${w.kept} of ${w.all} habit marks kept.`);
  if (w.missed.length) lines.push(`${up(w.missed.map((k) => NAME[weekdayOf(k)]).slice(0, 2).join(' and '))} got away.`);
  if (empty) lines.push(back ? 'Nothing was noted that week.' : 'Your week starts now. Do one thing today, and it shows up here.');
  const day = (k) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${k}T00:00Z`));
  const tips = tipsOf(all.plan).filter((t) => by[t.id]).slice(0, 3);
  main.innerHTML = `<section class="story"><h1 class="hide">My report</h1><p>${day(monday)} to ${day(addDays(monday, 6))}</p><div class="gap">${lines.map((l) => `<p class="big">${l}</p>`).join('')}</div>${empty ? '<a class="btn sun gap" href="/">Go to today</a>' : `<button type="button" class="play" id="hear">${PLAY}<span>Hear my week<br>in ${esc(langName())}</span></button><a class="link" href="/talk#call">Talk it over: call the coach</a><p class="lead" id="said" lang="${lang().slice(0, 2)}" role="status">${esc(told[key]?.say ?? '')}</p>`}</section>
  <section class="pad">${w.why.length ? `<h2 class="gap">What stopped you</h2><dl class="why gap">${w.why.slice(0, 5).map(([k, n]) => `<dt>${REASON[k] ?? 'Something else'}</dt><dd>${tally(Math.min(n, 25), Math.min(n, 25), 1)}</dd>`).join('')}</dl>` : '<h2>Nothing stopped you</h2><p class="lead">When you argue with the coach, your excuses are counted here.</p>'}
    ${w.protein !== null ? `<p class="lead">About ${w.protein} g protein on the days you noted your food. You need about ${all.need} g.</p>` : ''}
    ${Object.keys(w.small).length ? `<h2 class="more">Small sets still count</h2><p class="lead">${up(namesOf(w.small, all.moves))}.</p>` : ''}
    ${!back && tips.length ? `<h2 class="more">What the camera saw</h2><ul class="rows gap">${tips.map((t) => `<li><span><b>${by[t.id].name}</b>${t.tip}</span><a class="link" href="/live#${t.id}">Try again</a></li>`).join('')}</ul>` : ''}
    ${note ? `<div class="next"><p class="big">${note}</p><a class="btn" href="/myweek">See my week plan</a></div>` : better ? `<div class="next"><p class="big">${NAME[better.hard]} was missed ${WORD[better.times]} times in four weeks.</p>${better.rest === null ? '<a class="btn" href="/myweek">Change my week</a>' : `<button type="button" class="btn" id="swap" data-a="${better.hard}" data-b="${better.rest}">Rest on ${NAME[better.hard]}, move it to ${NAME[better.rest]}</button>`}</div>` : ''}
    <div class="links"><button type="button" class="link" data-back="1">The week before</button>${back ? '<button type="button" class="link" data-back="-1">The week after</button>' : ''}</div></section>`;

  document.getElementById('hear')?.addEventListener('click', async (e) => {
    const b = e.currentTarget, span = b.querySelector('span');
    wake();
    if (!told[key]) {
      b.disabled = true;
      span.textContent = 'The coach is thinking…';
      try {
        const mine = await ownVoice(), voice = mine && { voice: btoa(Array.from(new Uint8Array(await mine.file.arrayBuffer()), (c) => String.fromCharCode(c)).join('')), pass: mine.pass };
        told[key] = await post('/api/week', { ...voice, lang: lang(), done: w.done, planned: w.planned, before: before.done, kept: w.kept, marks: w.all, hard: w.missed.length ? weekdayOf(w.missed[0]) : undefined, why: w.why[0]?.[0], times: w.why[0]?.[1], protein: w.protein ?? undefined, need: all.need, km: Object.fromEntries(Object.entries(w.out).map(([k, [m]]) => [k, m / 1000])) }); } catch (error) { span.textContent = error.message; b.disabled = false; return; }
      b.disabled = false;
      span.textContent = 'Hear it again';
      document.getElementById('said').textContent = told[key].say;
    }
    play(told[key].audio).catch(console.error);
  });
  document.getElementById('swap')?.addEventListener('click', (e) => { const { a, b } = e.currentTarget.dataset; changePlan((p) => swapDays(p, +a, +b), dayKey()); note = `Done. ${NAME[a]} is a rest day now, and ${NAME[b]} is ${DAYS[everything().plan.days[b]].name.toLowerCase()} day.`; draw(); });
  for (const b of main.querySelectorAll('[data-back]')) b.onclick = () => { hush(); back = Math.max(0, back + +b.dataset.back); note = ''; draw(); scrollTo(0, 0); };
}
draw();
keepFresh(draw);
