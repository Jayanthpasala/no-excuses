// "Hear my week": the app sends only the week's counts, the coach says them kindly out loud.
import { ask, clamp, fail, guard, jot, LANGUAGES, shape, speak, text, WOMAN } from './_sarvam.js';
import { pay, PRICE } from './_meter.js';
import { MAX_VOICE, speakAs, voiceOf } from './_voice.js';
import { person } from './_who.js';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], WHY = ['tired', 'no time', 'guests', 'weather', 'work or study', 'no mood', 'other'];
export function readWeek(a) {
  const n = (x, high) => (Number.isFinite(x) ? clamp(Math.round(x), 0, high) : undefined);
  const km = (x) => (x >= 0.05 ? Math.round(clamp(x, 0, 2000) * 10) / 10 : undefined);
  return JSON.parse(JSON.stringify({
    exercise_days_done: n(a?.done, 7), exercise_days_planned: n(a?.planned, 7), last_week_exercise_days: n(a?.before, 7),
    habit_marks_kept: n(a?.kept, 500), habit_marks_planned: n(a?.marks, 500), hardest_day: DAYS[a?.hard],
    main_excuse: WHY.includes(a?.why) ? a.why : undefined, excuse_count: n(a?.times, 99), walked_km: km(a?.km?.walk), ran_km: km(a?.km?.run), cycled_km: km(a?.km?.cycle), average_protein_g: n(a?.protein, 400), protein_goal_g: n(a?.need, 400),
  }));
}
export async function POST(request) {
  const no = guard(request, 4_000 + MAX_VOICE * 1.4);
  if (no) return no;
  const who = await person(request);
  if (who.no) return who.no;
  const body = await request.json().catch(() => null), lang = body?.lang;
  if (!Object.hasOwn(LANGUAGES, lang)) return fail(400, 'Please pick a language.');
  const own = typeof body.voice === 'string' && body.voice.length < MAX_VOICE * 1.4 ? await voiceOf(Buffer.from(body.voice, 'base64'), body.pass, who.id) : null; // the coach's voice this person recorded
  const spent = await pay(who.id, PRICE.think);
  if (spent) return spent;
  try {
    const { say } = await ask(`You are a warm, funny exercise coach. Tell the person about their week from these counts only; do not invent anything and do not do new sums. Praise one true thing, tease the main excuse if there is one (never mention their body), then give one small plan for next week.\nsay: spoken words in casual, everyday ${LANGUAGES[lang]}, written in its own script; common English words are fine. Four short sentences with at most two numbers in all. No lists or symbols.${own ? '' : WOMAN}`, JSON.stringify(readWeek(body)), shape({ say: text }), { temperature: 0.6 });
    const words = String(say ?? '').trim().slice(0, 800);
    if (!words) throw new Error('empty reply');
    const [audio] = await Promise.all([own ? speakAs(own, words, lang).then((a) => a ?? speak(words, lang)) : speak(words, lang), pay(who.id, words.length * PRICE.letter)]);
    return Response.json({ say: words, audio });
  } catch (error) {
    jot(error);
    return fail(502, 'The coach lost the connection. Try again.');
  }
}
