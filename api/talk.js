// One turn of talking: hear (Saaras) -> sort what was meant (Prism) -> understand and answer (Sarvam 105B) -> speak (Bulbul).
// The Sarvam key stays here on the server and never reaches the browser. Nothing is stored.
import LINES from './_lines.js';

const API = 'https://api.sarvam.ai';
export const LANGUAGES = {
  'te-IN': 'Telugu', 'hi-IN': 'Hindi', 'ta-IN': 'Tamil', 'kn-IN': 'Kannada', 'ml-IN': 'Malayalam', 'mr-IN': 'Marathi',
  'gu-IN': 'Gujarati', 'bn-IN': 'Bengali', 'pa-IN': 'Punjabi', 'od-IN': 'Odia', 'en-IN': 'English',
};
export const MOVES = { squat: 'squats', chair_squat: 'chair squats', wall_push_up: 'wall push-ups', march: 'steps on the spot', calf_raise: 'calf raises', glute_bridge: 'glute bridges' };
const REASONS = ['tired', 'no time', 'guests', 'weather', 'work or study', 'no mood', 'other'];
const UNITS = ['time', 'minute', 'glass', 'set', 'page', 'round', 'serving', 'hour'];
const SLOTS = ['any', 'morning', 'afternoon', 'evening', 'night'];

const MAX_BYTES = 800_000;       // about 20 seconds of 16 kHz speech
const PER_VISITOR = 30;          // turns in each window, so a public link cannot drain the credits
const WINDOW_MS = 10 * 60_000;
const visits = new Map();

function overLimit(ip) {
  const now = Date.now();
  const recent = (visits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= PER_VISITOR) return true;
  recent.push(now);
  if (visits.size > 5000) visits.clear();
  visits.set(ip, recent);
  return false;
}

async function sarvam(path, body) {
  const isForm = body instanceof FormData;
  const res = await fetch(API + path, {
    method: 'POST',
    signal: AbortSignal.timeout(15_000),
    headers: { 'api-subscription-key': process.env.SARVAM_API_KEY, ...(isForm ? {} : { 'content-type': 'application/json' }) },
    body: isForm ? body : JSON.stringify(body),
  });
  if (!res.ok) {
    console.error('sarvam', path, res.status, (await res.text()).slice(0, 300));
    throw new Error('sarvam failed');
  }
  return res.json();
}

// ---- What did they mean? ----
const KINDS = {
  did: 'The person reports a habit or exercise they already did, such as drinking water, walking, reading or yoga',
  food: 'The person says what they ate, or a drink other than water',
  excuse: 'The person does not want to exercise now, or gives a reason to skip it, including being tired, busy or lazy',
  unwell: 'The person reports illness, fever, dizziness, injury, pain or trouble breathing',
  new: 'The person wants to start a new regular habit in the future',
  other: 'Anything else, such as a greeting or a question',
};

async function sort(heard) {
  const { answers } = await sarvam('/v2/systemone', { model: 'sarvam-prism', state: heard, questions: {
    kind: { type: 'choice', instructions: 'What is this person telling their habit and exercise coach?', criteria: KINDS },
    danger: { type: 'noul', instructions: 'Does the person describe a possible medical emergency, such as chest pain, fainting or trouble breathing?' },
  } });
  return { kind: answers.kind.choice, danger: answers.danger.noul };
}

// ---- Understand and answer ----
const text = { type: 'string' }, number = { type: 'number' };
const pick = (list) => ({ type: 'string', enum: list });
const shape = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const many = (items) => ({ type: 'array', items });

export function task(kind, language, about) {
  const say = `say: spoken words in casual, everyday ${language}, written in its own script; common English words are fine. No lists, emojis or symbols.`;
  const coach = `You are a warm, funny exercise coach on a live voice call.`;
  if (kind === 'did' && about.habits.length) return [
    `Match what the person already did today to their habits. amount is what they did, in that habit's own unit; half an hour is 30 minutes. For a habit counted in "time", amount is 1. Leave out anything they did not say.\nHabits: ${JSON.stringify(about.habits)}\n${say} One short sentence that notices exactly what they did.`,
    shape({ done: many(shape({ id: pick(about.habits.map((h) => h.id)), amount: number })), say: text })];
  if (kind === 'food') return [
    `List each food the person ate. name in simple English. grams, protein_g and kcal are for the whole amount they ate, using a normal Indian home portion when they do not say. group: grain (rice, roti, idli, dosa, bread), protein (dal, sambar, beans, egg, meat, fish, nuts, paneer), vegetable, fruit, dairy (curd, milk, buttermilk) or other (tea, sweets, fried snacks).\n${say} One short friendly sentence about the meal. Never comment on the person's body or weight.`,
    shape({ items: many(shape({ name: text, count: number, unit: text, grams: number, protein_g: number, kcal: number, group: pick(['grain', 'protein', 'vegetable', 'fruit', 'dairy', 'other']) })), say: text })];
  if (kind === 'new') return [
    `Turn what the person wants into one regular habit. name: at most four words, in English. amount and unit: how much each day; use 1 time if they do not say. slot: when in the day. days: weekdays as numbers, 0 is Sunday and 6 is Saturday; all seven if they do not say.\n${say} One short sentence that asks if this is right.`,
    shape({ name: text, amount: number, unit: pick(UNITS), slot: pick(SLOTS), days: many(pick(['0', '1', '2', '3', '4', '5', '6'])), say: text })];
  if (kind === 'excuse') return [
    `${coach} The person wants to skip. Tease the excuse, never the person's body or looks. Then offer one tiny exercise, 3 to 10 times.${about.excuses.length ? ` Excuses they gave before, newest last: ${JSON.stringify(about.excuses)}. Mention an old one only if it is the same reason.` : ''}${about.turns.length ? ` You are already arguing: ${JSON.stringify(about.turns)}. Offer something smaller than before.` : ''}\nmove: the exercise you offer. count: how many. reason: why they want to skip.\n${say} Two short sentences. Say the same exercise and number as in move and count.`,
    shape({ reason: pick(REASONS), move: pick(Object.keys(MOVES)), count: number, say: text })];
  if (kind === 'unwell') return [
    `${coach} The person is unwell or in pain. No jokes and no exercise. Tell them kindly to rest today, and to see a doctor if it is strong or does not go away. Do not name an illness or a medicine.\n${say} Two short sentences.`,
    shape({ say: text })];
  return [`${coach} Answer in a friendly way, then ask what they did today or invite one small exercise. If you do not know, say so.\n${say} Two short sentences.`, shape({ say: text })];
}

const clamp = (n, low, high) => Math.min(high, Math.max(low, Number(n) || 0));
// The model's numbers are checked here; nothing reaches the app unchecked.
export function tidy(kind, a, about) {
  if (kind === 'did') return { done: (a.done ?? []).filter((d, i, all) => d.amount > 0 && about.habits.some((h) => h.id === d.id) && all.findIndex((x) => x.id === d.id) === i).map((d) => ({ id: d.id, amount: clamp(d.amount, 0, 1000) })) };
  if (kind === 'food') return { items: (a.items ?? []).slice(0, 12).map((f) => {
    const grams = clamp(Math.round(f.grams), 1, 1500);
    return { name: String(f.name).slice(0, 40), count: clamp(f.count, 0, 50) || 1, unit: String(f.unit).slice(0, 16), grams, protein: Math.round(clamp(f.protein_g, 0, grams * 0.4)), kcal: Math.round(clamp(f.kcal, 0, grams * 9)), group: f.group };
  }) };
  if (kind === 'new') return { habit: { name: String(a.name).slice(0, 40), amount: clamp(Math.round(a.amount), 1, 1000), unit: a.unit, slot: a.slot, days: [...new Set((a.days ?? []).map(Number))].sort() } };
  if (kind === 'excuse') return { reason: a.reason, move: a.move, count: clamp(Math.round(a.count), 1, 10) };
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
    turns: list(a.turns, 4).map((t) => ({ who: t?.who === 'coach' ? 'coach' : 'person', said: short(t?.said, 300) })),
  };
}

const fail = (status, error) => Response.json({ error }, { status });

export async function POST(request) {
  const origin = request.headers.get('origin');
  if (!origin || new URL(origin).host !== request.headers.get('host')) return fail(403, 'Please use the app page.');
  if (Number(request.headers.get('content-length')) > MAX_BYTES) return fail(413, 'That was too long. Keep it under 20 seconds.');
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';
  if (overLimit(ip)) return fail(429, 'You have talked a lot! Take a break and try again in 10 minutes.');

  let form;
  try { form = await request.formData(); } catch { return fail(400, 'I did not hear anything. Try again.'); }
  const lang = form.get('lang'), typed = String(form.get('text') ?? '').trim().slice(0, 400), audio = form.get('audio');
  if (!Object.hasOwn(LANGUAGES, lang)) return fail(400, 'Please pick a language.');
  if (!typed && !(audio?.size > 4_000)) return fail(400, 'I did not hear anything. Try again.');
  if (audio?.size > MAX_BYTES) return fail(413, 'That was too long. Keep it under 20 seconds.');
  const about = readAbout(form.get('about'));

  try {
    let heard = typed;
    if (!heard) {
      const speech = new FormData();
      speech.append('file', new Blob([await audio.arrayBuffer()], { type: 'audio/wav' }), 'speech.wav');
      speech.append('model', 'saaras:v4');
      speech.append('language_code', lang);
      heard = (await sarvam('/speech-to-text', speech)).transcript?.trim();
      if (!heard) return fail(400, 'I did not catch that. Try again a little louder.');
    }

    let { kind, danger } = await sort(heard);
    let reply, found = {};
    if (danger > 0.6) {
      kind = 'danger';
      reply = LINES.danger[lang];
    } else {
      if (kind === 'did' && !about.habits.length) kind = 'other';
      const [system, schema] = task(kind, LANGUAGES[lang], about);
      const chat = await sarvam('/v2/chat/completions', {
        model: 'sarvam-105b-conversations', max_tokens: 900, temperature: kind === 'excuse' || kind === 'other' ? 0.7 : 0.1,
        messages: [{ role: 'system', content: system }, { role: 'user', content: heard }],
        response_format: { type: 'json_schema', json_schema: { name: kind, strict: true, schema } },
      });
      const answer = JSON.parse(chat.choices[0].message.content);
      reply = String(answer.say ?? '').trim().slice(0, 600);
      found = tidy(kind, answer, about);
      if (!reply) throw new Error('empty reply');
    }
    // The words still show if the voice fails.
    const voice = await sarvam('/text-to-speech', { text: reply, target_language_code: lang, model: 'bulbul:v4-flash' }).catch(() => null);
    return Response.json({ heard, kind, reply, ...found, audio: voice?.audios?.[0] ?? null });
  } catch (error) {
    console.error(error.name, error.message);
    return fail(502, 'The coach lost the connection. Try again.');
  }
}
