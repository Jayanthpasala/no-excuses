// One daily limit for the whole app, in money. Every server adds to the same count, so many visitors on many servers cannot spend more.
// The count lives in our Firebase database at an address only the server knows (METER_KEY); firestore.rules holds just its fingerprint.
import { createHmac } from 'node:crypto';

export const PRICE = { hear: 24, note: 1, letter: 0.24, page: 118, photo: 36, think: 6, part: 2, call: 413, plan: 100 }; // paise with GST, from Sarvam's price list of December 2026, rounded up; note is for each second, call for each minute, plan for the longest one the planner is allowed
const FULL = 'The coach has talked enough for today. Talking, food photos and lab reports are back tomorrow. Everything else still works.';
const GUEST = 0.12, GUESTS = 0.4; // people without a login: each at most 12% of the day's money, all of them together 40%, so the rest is always left for people who logged in
let closed = '', shut = '', full = new Set(); // the day this server already knows is spent, the day the part for guests is spent, and the people who used their share that day, so it stops asking

const today = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10); // the day in India
// A person is kept as a code that changes every day, never as their account id.
export const codeOf = (id, day, key) => createHmac('sha256', key).update(`${day} ${id}`).digest('hex').slice(0, 20);

async function add(names, paise) {
  const { METER_KEY: key, FIREBASE_PROJECT: project, FIREBASE_EMULATOR: local } = process.env, root = `projects/${project}/databases/(default)/documents`;
  for (let go = 0; ; go++) {
    const res = await fetch(`${local ? 'http://127.0.0.1:8085' : 'https://firestore.googleapis.com'}/v1/${root}:commit`, {
      method: 'POST', signal: AbortSignal.timeout(4000), headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ writes: names.map((name) => ({ transform: { document: `${root}/meter/${key}/days/${name}`, fieldTransforms: [{ fieldPath: 'paise', increment: { integerValue: String(paise) } }] } })) }),
    });
    if (res.ok) return (await res.json()).writeResults.map((w) => Number(w.transformResults[0].integerValue));
    if (go === 3 || ![409, 429, 503].includes(res.status)) throw new Error(`meter ${res.status}`);
    await new Promise((r) => setTimeout(r, 80 * 2 ** go * (1 + Math.random()))); // two servers wrote at the same moment
  }
}

// Adds the cost to today's count. Returns a refusal when the day is spent, or nothing. If the count cannot be reached, nothing is spent.
export async function pay(id, cost) {
  const key = process.env.METER_KEY, day = today(), paise = Math.max(1, Math.ceil(cost));
  if (!key && !process.env.VERCEL) return; // on your own computer
  const no = (status, error) => Response.json({ error }, { status }), guest = id.startsWith('guest '), share = () => no(429, guest ? 'That was the free part for today. Log in with Google to go on.' : 'You have used your share for today. Talking, food photos and lab reports are back for you tomorrow.');
  if (closed === day) return no(429, FULL);
  if (guest && shut === day) return share();
  try {
    if (!key) throw new Error('METER_KEY is not set');
    const all = (Number(process.env.DAILY_RUPEES) || 100) * 100, each = all * (guest ? GUEST : 0.3);
    const mine = `${day}-${codeOf(id, day, key)}`;
    if (full.has(mine)) return share();
    // The person's own count first: what is refused here never reaches the count for everyone, so one person cannot use up the day for the others.
    const [own] = await add([mine], paise);
    if (own > each) { if (full.size > 5000) full.clear(); full.add(mine); return share(); }
    if (guest) { const [others] = await add([`${day}-guests`], paise); if (others > all * GUESTS) { shut = day; return share(); } }
    const [spent] = await add([day], paise);
    if (spent > all) { closed = day; return no(429, FULL); }
  } catch (error) {
    console.error(error.message);
    return no(503, 'The coach is not free just now. Try again in a minute.');
  }
}
