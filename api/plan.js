// "Plan my next week": a planner agent at Sarvam (Managed Agents, the part of Cowork an app can call) reads the last four weeks and suggests a week.
// It needs about half a minute, so this has two steps. The first sends the facts and hands the page a ticket; the second trades the ticket for the plan.
// Only kinds of days and counts are sent, never a name. The session at Sarvam is deleted as soon as the plan is read.
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { cowork } from './_cowork.js';
import { pay, PRICE } from './_meter.js';
import { clamp, fail, guard, jot } from './_sarvam.js';
import { person } from './_who.js';

const NAME = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], WHY = ['tired', 'no time', 'guests', 'weather', 'work or study', 'no mood', 'other'];
export const KINDS = ['push', 'pull', 'legs', 'upper', 'whole', 'core', 'cardio', 'stretch', 'rest'];
const LONGEST = 3 * 60_000, OLD = 3600_000, ID = /^[\w-]{8,80}$/;

const seven = (list, good) => Array.isArray(list) && list.length === 7 && list.every(good);
// What the page sends, checked and put into plain words. Nothing in it is free text. Null when it does not fit.
export function readFacts(a) {
  if (!seven(a?.week, (k) => KINDS.includes(k)) || !Number.isInteger(a.today) || a.today < 0 || a.today > 6 || !seven(a.marks, (m) => m && typeof m === 'object') || !seven(a.sleep, (h) => h === null || (h >= 0 && h <= 24)) || !Array.isArray(a.why)) return null;
  const n = (x, high) => clamp(Math.round(Number(x) || 0), 0, high), excuses = {};
  for (const x of a.why.slice(0, 49)) if (Array.isArray(x) && WHY.includes(x[0]) && NAME[x[1]] && n(x[2], 99)) (excuses[x[0]] ??= {})[NAME[x[1]]] = n(x[2], 99);
  const works = (i) => a.week[i] !== 'rest' && ((a.keep === true && i === a.today) || !n(a.marks[i].missed, 5));
  return {
    today: NAME[a.today], week: Object.fromEntries(a.week.map((k, i) => [NAME[i], k])),
    days_that_work: NAME.filter((_, i) => works(i)), days_that_fail: NAME.filter((_, i) => a.week[i] !== 'rest' && !works(i)), free_days: NAME.filter((_, i) => a.week[i] === 'rest'),
    last_28_days: Object.fromEntries(a.marks.map((m, i) => [NAME[i], Object.fromEntries(['done', 'some', 'missed'].map((k) => [k, n(m[k], 5)]).filter(([, x]) => x))]).filter(([, m]) => Object.keys(m).length)),
    excuses, sleep_hours: a.sleep.map((h) => (h === null ? null : Math.round(h * 10) / 10)),
    ...(n(a.protein, 400) && n(a.need, 400) ? { average_protein_g: n(a.protein, 400), protein_goal_g: n(a.need, 400) } : {}),
  };
}

const twoLegs = (days) => days.some((k, i) => k === 'legs' && days[(i + 1) % 7] === 'legs');
// Every number in a reason must be one of the person's own, and a weekday may be called missed only if it was. Else the reason was made up.
const COUNT = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export function isTrue(reason, facts) {
  const own = new Set(JSON.stringify([facts.last_28_days, facts.excuses, facts.sleep_hours]).match(/\d+(\.\d+)?/g)), said = reason.toLowerCase().replace(/[a-z]+/g, (w) => (COUNT.includes(w) && w !== 'one' ? COUNT.indexOf(w) : w)).match(/\d+(\.\d+)?/g) ?? [];
  return said.every((x) => own.has(x)) && !(/\bmiss|\bskip/i.test(reason) && NAME.some((d) => new RegExp(`${d} (was|is|were|got|has been) (often |always )?(missed|skipped)`, 'i').test(reason) && !facts.last_28_days[d]?.missed));
}
const line = (s, most) => { const t = String(s ?? '').replace(/\s*[–—]\s*/g, ', ').replace(/\s+/g, ' ').trim().slice(0, most); return t && t[0].toUpperCase() + t.slice(1).replace(/[^.?!]$/, '$&.'); };
// The agent suggests; the rules decide. Returns { plan }, or { wrong } with the broken rule in words the agent can act on.
export function readPlan(answer, facts) {
  let a = answer;
  if (typeof a === 'string') try { a = JSON.parse(a.slice(a.indexOf('{'), a.lastIndexOf('}') + 1)); } catch { a = null; }
  const was = NAME.map((d) => facts.week[d]), work = (days) => days.filter((k) => k !== 'rest').length;
  if (!seven(a?.days, (k) => KINDS.includes(k))) return { wrong: 'days must have seven kinds, Monday first.' };
  const { days } = a, changed = days.flatMap((k, i) => (k === was[i] ? [] : [i])), kept = changed.filter((i) => facts.days_that_work.includes(NAME[i])); // what works stays
  if (kept.length) return { wrong: `${kept.map((i) => `${NAME[i]} works and must stay ${was[i]}`).join('. ')}.` };
  if (work(was) && (changed.length > 4 || work(days) > work(was))) return { wrong: 'That changes too much. Move one failing day, or two at most, and add no extra days of exercise.' };
  if (!work(days) || !days.includes('rest')) return { wrong: 'Keep at least one rest day and one day of exercise.' };
  if (twoLegs(days) && !twoLegs(was)) return { wrong: 'Two legs days are next to each other.' };
  const why = (Array.isArray(a.why) ? a.why : []).filter((w, i, all) => changed.includes(w?.day) && line(w.reason) && isTrue(line(w.reason), facts) && all.findIndex((x) => x?.day === w.day) === i).map((w) => ({ day: w.day, reason: line(w.reason, 160) }));
  if (changed.length && !why.length) return { wrong: 'why needs a reason for each changed weekday, and every number in it must be in the facts.' };
  const tip = line(a.try, 160); // a tip that names a weekday tends to mix the days up
  return { plan: { days, why, try: isTrue(tip, facts) && !NAME.some((d) => tip.includes(d)) ? tip : '' } };
}

// ---- The ticket: which session, which answer, since when, the first or second try, for whom. Signed, so nobody can open another person's plan. ----
const secret = () => { const { METER_KEY, VERCEL } = process.env; if (!METER_KEY && VERCEL) throw new Error('METER_KEY is not set'); return METER_KEY || 'only on your own computer'; };
const sign = (words, id) => createHmac('sha256', secret()).update(`plan ${id} ${words}`).digest('base64url');
export const ticketFor = (session, answer, id, { at = Date.now(), go = 1 } = {}) => { const words = `${session}.${answer}.${at}.${go}`; return `${words}.${sign(words, id)}`; };
export function openTicket(ticket, id) {
  const [session, answer, at, go, given, more] = String(ticket ?? '').slice(0, 400).split('.');
  if (more !== undefined || !ID.test(session) || !ID.test(answer ?? '') || !/^\d{13}$/.test(at ?? '') || !/^[12]$/.test(go ?? '')) return null;
  const good = Buffer.from(sign(`${session}.${answer}.${at}.${go}`, id)), mine = Buffer.from(given ?? '');
  return good.length === mine.length && timingSafeEqual(good, mine) ? { session, answer, at: Number(at), go: Number(go) } : null;
}

const drop = (session) => cowork(`/v1/conversations/${session}`, undefined, 'DELETE').catch(() => {});
// Someone who asked and never came back leaves a session behind. The next person's request clears it.
async function tidy(agent) {
  try {
    const { data = [] } = await cowork(`/v1/conversations?agentId=${agent}&limit=20`);
    await Promise.all(data.filter((s) => Date.now() - Date.parse(s.createdAt) > OLD).map((s) => drop(s.id)));
  } catch { /* the next request tries again */ }
}

const say = (session, agent, words) => cowork('/v1/responses', { id: session, agentId: agent, stream: false, message: { id: randomUUID(), role: 'user', parts: [{ type: 'text', text: words }] } }).then((r) => r.responseId);
async function start(facts, who, agent) {
  const [{ id: session }] = await Promise.all([cowork('/v1/conversations', { agentId: agent }), tidy(agent)]);
  try { return Response.json({ ticket: ticketFor(session, await say(session, agent, JSON.stringify(facts)), who.id) }); } catch (error) { await drop(session); throw error; }
}
async function finish({ session, answer, at, go }, facts, who, agent) {
  const path = `/v1/conversations/${session}/responses/${answer}`, { status } = await cowork(`${path}/status`), late = Date.now() - at > LONGEST;
  if (status === 'in_progress' && !late) return Response.json({ wait: true });
  let found = {};
  if (status === 'completed') {
    const { output = [], structuredOutput } = await cowork(path);
    found = readPlan(structuredOutput ?? output.filter((m) => m.role === 'assistant').flatMap((m) => m.parts ?? []).filter((p) => p.type === 'text').at(-1)?.text ?? '', facts);
    if (found.wrong && go === 1 && !late) return Response.json({ wait: true, ticket: ticketFor(session, await say(session, agent, `This plan breaks a rule: ${found.wrong} Give the whole answer again.`), who.id, { at, go: 2 }) }); // once more, in the same session
  }
  await drop(session);
  return found.plan ? Response.json({ plan: found.plan }) : fail(502, late ? 'The planner took too long. Ask once more.' : 'The planner had no good idea this time. Ask once more.');
}

export async function POST(request) {
  const no = guard(request, 4_000);
  if (no) return no;
  const who = await person(request, { members: true });
  if (who.no) return who.no;
  const body = await request.json().catch(() => null), agent = process.env.PLANNER_AGENT;
  if (!agent) return fail(503, 'The planner is not switched on here. You can still change your week by hand.');
  const facts = readFacts(body?.facts);
  if (!facts) return fail(400, 'Set your week first. Then the planner has something to work with.');
  try {
    if (body.ticket !== undefined) {
      const ticket = openTicket(body.ticket, who.id);
      return ticket ? await finish(ticket, facts, who, agent) : fail(400, 'This plan cannot be found any more. Ask once more.');
    }
    return (await pay(who.id, PRICE.plan)) ?? (await start(facts, who, agent));
  } catch (error) {
    jot(error, 'plan');
    return fail(502, 'The planner lost the connection. Try again in a minute.');
  }
}
