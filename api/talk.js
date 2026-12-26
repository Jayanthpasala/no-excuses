// One turn of talking: hear (Saaras) -> sort what was meant (Prism) -> understand and answer (Sarvam 105B) -> speak (Bulbul).
// The Sarvam key stays here on the server and never reaches the browser. Nothing is stored.
import LINES from './_lines.js';
import { typical } from './_foods.js';
import { ask, clamp, fail, guard, inEnglish, LANGUAGES, many, number, pick, sarvam, shape, speak, text } from './_sarvam.js';

export { LANGUAGES };
export const MOVES = { squat: 'squats', chair_squat: 'chair squats', wall_push_up: 'wall push-ups', march: 'steps on the spot', calf_raise: 'calf raises', glute_bridge: 'glute bridges' };
const REASONS = ['tired', 'no time', 'guests', 'weather', 'work or study', 'no mood', 'other'];
const UNITS = ['time', 'minute', 'glass', 'set', 'page', 'round', 'serving', 'hour'];
const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SLOTS = ['any', 'morning', 'afternoon', 'evening', 'night'];

const MAX_BYTES = 800_000;       // about 20 seconds of 16 kHz speech

// ---- What did they mean? ----
const KINDS = {
  did: 'The person reports a habit or exercise they already did, such as drinking water, walking, reading or yoga',
  food: 'The person says what they ate, or a drink other than water',
  excuse: 'The person does not want to exercise now, or gives a reason to skip it, including being tired, busy or lazy, or argues or bargains with the coach for less',
  unwell: 'The person reports illness, fever, dizziness, injury, pain or trouble breathing',
  new: 'The person wants to start a new regular habit in the future',
  other: 'Anything else, such as a greeting or a question',
};

async function sort(heard, turns) {
  const last = turns.findLast((t) => t.who === 'coach')?.said;
  const { answers } = await sarvam('/v2/systemone', { model: 'sarvam-prism', state: last ? `The coach said: "${last}"\nThe person answers: "${heard}"` : heard, questions: {
    kind: { type: 'choice', instructions: 'What is this person telling their habit and exercise coach?', criteria: KINDS },
    danger: { type: 'noul', instructions: 'Does the person describe a possible medical emergency, such as chest pain, fainting or trouble breathing?' },
  } });
  return { kind: answers.kind.choice, danger: answers.danger.noul };
}

// ---- Understand and answer ----
// "say" comes first: with a list last, the model now and then never closes the answer.
export function task(kind, language, about) {
  const say = `say: spoken words in casual, everyday ${language}, written in its own script; common English words are fine. You are the coach talking TO the person: call them "you", never repeat their sentence as if you did it. No lists, emojis or symbols.${language === 'English' ? '' : ' say_english: the same words in natural English.'}`;
  const words = language === 'English' ? { say: text } : { say: text, say_english: text };
  const coach = `You are a warm, funny exercise coach on a live voice call.`;
  if (kind === 'did' && about.habits.length) return [
    `Match what the person already did today to their habits. amount is what they did, in that habit's own unit; half an hour is 30 minutes. For a habit counted in "time", amount is 1. Leave out anything they did not say.\nHabits: ${JSON.stringify(about.habits)}\n${say} One short sentence of praise that names exactly what they did.`,
    shape({ ...words, done: many(shape({ id: pick(about.habits.map((h) => h.id)), amount: number })) })];
  if (kind === 'food') return [
    `List each food the person ate. name in simple English. count and unit: pieces, bowls, plates, cups or glasses; one normal portion when they do not say. grams, protein_g and kcal are for the whole amount they ate, using a normal Indian home portion. group: grain (rice, roti, idli, dosa, bread), protein (dal, sambar, beans, egg, meat, fish, nuts, paneer), vegetable, fruit, dairy (curd, milk, buttermilk) or other (tea, sweets, fried snacks).\n${say} One short, lively reaction FROM THE COACH, in the spirit of "Good, dal gives you strength" or "That will keep you going till evening". Never start with "I ate", never list the foods again. Never comment on the person's body or weight.`,
    shape({ ...words, items: many(shape({ name: text, count: number, unit: text, grams: number, protein_g: number, kcal: number, group: pick(['grain', 'protein', 'vegetable', 'fruit', 'dairy', 'other']) })) })];
  if (kind === 'new') return [
    `Turn what the person wants into one regular habit. name: at most three words, in English, without the amount or the word habit, such as Walk, Read or Drink water. amount and unit: how much each day, such as 20 minute, 10 page or 8 glass; 1 time only if they do not say. slot: when in the day. days: the weekdays; "every day", "every morning", "every night" or no day said means all seven.\n${say} One short question to the person: do they want this added, yes or no?`,
    shape({ ...words, name: text, amount: number, unit: pick(UNITS), slot: pick(SLOTS), days: many(pick(WEEK)) })];
  if (kind === 'excuse') return [
    `${coach} The person wants to skip. Tease the excuse, never the person's body or looks. Then offer one tiny exercise, 3 to 10 times.${about.excuses.length ? ` Excuses they gave before, newest last: ${JSON.stringify(about.excuses)}. Mention an old one only if it is the same reason.` : ''}${about.turns.length ? ` You are already arguing: ${JSON.stringify(about.turns)}. Offer something smaller than before.` : ''}\n${say} Two short sentences. Offer only one of these: ${Object.values(MOVES).join(', ')}.\nreason: why they want to skip. move and count: exactly the exercise and the number you just offered in say.`,
    shape({ ...words, reason: pick(REASONS), move: pick(Object.keys(MOVES)), count: number })];
  if (kind === 'unwell') return [
    `${coach} The person is unwell or in pain. No jokes and no exercise. Tell them kindly to rest today, and to see a doctor if it is strong or does not go away. Do not name an illness or a medicine.\n${say} Two short sentences.`,
    shape(words)];
  return [`${coach} Answer in a friendly way, then ask what they did today or invite one small exercise. If you do not know, say so. Never name an illness or a medicine for them.${about.now ? ` What is true today, use it only when it helps to answer: ${about.now}` : ''}\n${say} Two short sentences.`, shape(words)];
}

// The model's numbers are checked here; nothing reaches the app unchecked.
export function tidy(kind, a, about) {
  if (kind === 'did') return { done: (a.done ?? []).filter((d, i, all) => d.amount > 0 && about.habits.some((h) => h.id === d.id) && all.findIndex((x) => x.id === d.id) === i).map((d) => ({ id: d.id, amount: clamp(d.amount, 0, 1000) })) };
  if (kind === 'food') return { items: (a.items ?? []).slice(0, 12).map((f) => {
    const food = { name: String(f.name).slice(0, 40), count: clamp(f.count, 0, 50) || 1, unit: String(f.unit).slice(0, 16), grams: clamp(Math.round(f.grams), 1, 1500) };
    if (/^(g|gm|grams?|ml)$/i.test(food.unit)) Object.assign(food, { unit: 'g', count: food.grams });
    return { ...food, protein: Math.round(clamp(f.protein_g, 0, food.grams * 0.4)), kcal: Math.round(clamp(f.kcal, 0, food.grams * 9)), ...typical(food), group: f.group };
  }) };
  if (kind === 'new') return { habit: { name: String(a.name).slice(0, 40), amount: clamp(Math.round(a.amount), 1, 1000), unit: a.unit, slot: a.slot, days: [...new Set((a.days ?? []).map((d) => WEEK.indexOf(d)).filter((d) => d >= 0))].sort() } };
  if (kind === 'excuse') return { reason: a.reason, move: a.move, moveName: MOVES[a.move], count: clamp(Math.round(a.count), 1, 10) };
  return {};
}

// Only what the coach needs, cut to size.
export function readAbout(raw) {
  let a = {};
  try { a = JSON.parse(raw || '{}') ?? {}; } catch { /* treated as empty */ }
  const list = (x, n) => (Array.isArray(x) ? x.slice(-n) : []);
  const short = (x, n = 40) => String(x ?? '').slice(0, n);
  return {
    habits: list(a.habits, 40).map((h) => ({ id: short(h?.id, 8), name: short(h?.name), unit: short(h?.unit, 10), goal: clamp(h?.goal, 0, 1000) })),
    excuses: list(a.excuses, 5).map((e) => ({ day: short(e?.day, 12), said: short(e?.said, 120) })),
    now: short(a.now, 500),
    turns: list(a.turns, 4).map((t) => ({ who: t?.who === 'coach' ? 'coach' : 'person', said: short(t?.said, 300) })),
  };
}

export async function POST(request) {
  const no = guard(request, MAX_BYTES);
  if (no) return no;

  let form;
  try { form = await request.formData(); } catch { return fail(400, 'I did not hear anything. Try again.'); }
  const lang = form.get('lang'), typed = String(form.get('text') ?? '').trim().slice(0, 400), said = form.get('audio');
  if (!Object.hasOwn(LANGUAGES, lang)) return fail(400, 'Please pick a language.');
  if (!typed && !(said?.size > 4_000)) return fail(400, 'I did not hear anything. Try again.');
  if (said?.size > MAX_BYTES) return fail(413, 'That was too long. Keep it under 20 seconds.');
  const about = readAbout(form.get('about'));

  try {
    let heard = typed;
    if (!heard) {
      const speech = new FormData();
      speech.append('file', new Blob([await said.arrayBuffer()], { type: 'audio/wav' }), 'speech.wav');
      speech.append('model', 'saaras:v4');
      speech.append('language_code', lang);
      heard = (await sarvam('/speech-to-text', speech)).transcript?.trim();
      if (!heard) return fail(400, 'I did not catch that. Try again a little louder.');
    }

    let { kind, danger } = await sort(heard, about.turns);
    let reply, replyEnglish = null, found = {};
    const english = inEnglish(heard, lang);
    if (danger > 0.6) {
      kind = 'danger';
      reply = LINES.danger[lang];
      if (lang !== 'en-IN') replyEnglish = LINES.danger['en-IN'];
    } else {
      if (kind === 'did' && !about.habits.length) kind = 'new'; // nothing to mark yet, so offer to start it
      const [system, schema] = task(kind, LANGUAGES[lang], about);
      const answer = await ask(system, heard, schema, { tokens: kind === 'food' ? 900 : 450, temperature: kind === 'excuse' || kind === 'other' ? 0.7 : 0.1 });
      reply = String(answer.say ?? '').trim().slice(0, 600);
      replyEnglish = String(answer.say_english ?? '').trim().slice(0, 600) || null;
      found = tidy(kind, answer, about);
      if (!reply) throw new Error('empty reply');
    }
    const [audio, heardEnglish] = await Promise.all([speak(reply, lang), english]);
    return Response.json({ heard, heardEnglish, kind, reply, replyEnglish, ...found, audio });
  } catch (error) {
    console.error(error.name, error.message);
    return fail(502, 'The coach lost the connection. Try again.');
  }
}
