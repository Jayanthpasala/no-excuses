// What every service here shares: the call to Sarvam, the voice, and the limits. The key stays on the server.
const API = 'https://api.sarvam.ai';
export const LANGUAGES = {
  'te-IN': 'Telugu', 'hi-IN': 'Hindi', 'ta-IN': 'Tamil', 'kn-IN': 'Kannada', 'ml-IN': 'Malayalam', 'mr-IN': 'Marathi',
  'gu-IN': 'Gujarati', 'bn-IN': 'Bengali', 'pa-IN': 'Punjabi', 'od-IN': 'Odia', 'en-IN': 'English',
};
const PER_VISITOR = 40;          // calls in each window, so a public link cannot drain the credits
const FOR_ALL = 600;             // calls in each window for all visitors of one server together
const WINDOW_MS = 10 * 60_000;
const visits = new Map();
let everyone = [];

function overLimit(ip, cost) {
  const now = Date.now(), recent = (visits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  everyone = everyone.filter((t) => now - t < WINDOW_MS);
  if (recent.length + cost > PER_VISITOR || everyone.length + cost > FOR_ALL) return true;
  for (let i = 0; i < cost; i++) { recent.push(now); everyone.push(now); }
  visits.delete(ip);
  visits.set(ip, recent);
  if (visits.size > 5000) visits.delete(visits.keys().next().value); // only the visitor seen longest ago is forgotten
  return false;
}

export const fail = (status, error) => Response.json({ error }, { status });
// For our own log. A reading error can quote the text it was reading, so then only its name is written.
export const jot = (error, where = '') => console.error(where, error.name, error instanceof SyntaxError ? '' : error.message);

// Only our own page, not too big, not too often. Returns the refusal, or nothing.
export function guard(request, maxBytes, cost = 1) {
  const origin = request.headers.get('origin');
  let host;
  try { host = new URL(origin).host; } catch { /* no page sent this */ }
  if (!host || host !== request.headers.get('host')) return fail(403, 'Please use the app page.');
  if (Number(request.headers.get('content-length')) > maxBytes) return fail(413, 'That is too big to send.');
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';
  if (overLimit(ip, cost)) return fail(429, 'That is a lot for now. Take a break and try again in 10 minutes.');
}

export async function sarvam(path, body, { wait = 15_000 } = {}, again = 3) {
  const isForm = body instanceof FormData;
  let res;
  try { res = await fetch(API + path, {
    method: body ? 'POST' : 'GET',
    signal: AbortSignal.timeout(wait),
    headers: { 'api-subscription-key': process.env.SARVAM_API_KEY, ...(body && !isForm ? { 'content-type': 'application/json' } : {}) },
    body: !body || isForm ? body : JSON.stringify(body),
  }); } catch (error) { // the line dropped before an answer came: once more, then give up
    console.error('sarvam', path.replace(/job\/[^/]+/, 'job'), error.name, error.cause?.code ?? '');
    if (!(error instanceof TypeError) || again < 3) throw error;
    return sarvam(path, body, { wait }, again - 1);
  }
  if (res.status === 429 && again) { // Sarvam is busy: a breath, longer each time
    await new Promise((done) => setTimeout(done, 600 * 2 ** (3 - again) + Math.random() * 600));
    return sarvam(path, body, { wait }, again - 1);
  }
  if (!res.ok) {
    console.error('sarvam', path.replace(/job\/[^/]+/, 'job'), res.status, /"code"\s*:\s*"([\w-]{1,60})"/.exec(await res.text())?.[1] ?? ''); // never what the person said or sent
    throw new Error('sarvam failed');
  }
  return res.json();
}

// ---- Answers in a fixed shape ----
export const text = { type: 'string' }, number = { type: 'number' };
export const pick = (list) => ({ type: 'string', enum: list });
export const shape = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
export const many = (items, most = 12) => ({ type: 'array', items, maxItems: most });
export const clamp = (n, low, high) => Math.min(high, Math.max(low, Number(n) || 0));

// Now and then the model says everything and then runs on with blank lines instead of closing the answer. Only the end is added; an answer with a part missing is not used.
export function closed(answer, schema) {
  const words = answer.replace(/^\s*```(?:json)?|```\s*$/g, '').trim();
  for (const end of ['', '}', ']}', '}]}']) {
    try {
      const found = JSON.parse(words + end);
      if (schema.required.every((key) => key in found)) return found;
    } catch { /* try the next end */ }
  }
  throw new SyntaxError('unfinished answer');
}
export async function ask(system, content, schema, { model = 'sarvam-105b-conversations', temperature = 0.1, tokens = 900, wait, list } = {}) {
  const once = async (heat) => {
    const chat = await sarvam('/v2/chat/completions', {
      model, max_tokens: tokens, temperature: heat,
      messages: [{ role: 'system', content: system }, { role: 'user', content }],
      stop: ['\n  \n  \n  \n'],
      response_format: { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema } },
    }, { wait });
    return closed(chat.choices[0].message.content, schema);
  };
  // An unfinished answer is asked again, a little differently each time, because the same question tends to break in the same place.
  for (let go = 0; ; go++) {
    try {
      const found = await once(temperature + go * 0.2);
      if (list && !found[list]?.length && go < 2) continue; // it was surely said, so an empty list is worth asking again
      return found;
    } catch (error) { if (go === 3 || !(error instanceof SyntaxError)) throw error; }
  }
}

// The coach's voice, the same one in every language. The recorded lines use it too (tools/make-voices.mjs).
export const VOICE = 'sravani_te_companion', WOMAN = ' You are a woman: where the language shows it, speak about yourself the way a woman does.';
// The words still show if the voice or the translation fails.
export const speak = (words, lang) => sarvam('/text-to-speech', {
  text: words, target_language_code: lang, model: 'bulbul:v4-flash', pace: 1.1,
  speaker: VOICE,
}).then((v) => v.audios?.[0] ?? null, () => null);
export const inEnglish = (words, lang) => (lang === 'en-IN' ? null : sarvam('/translate', { input: words.slice(0, 900), source_language_code: lang, target_language_code: 'en-IN', model: 'sarvam-translate:v1' }).then((t) => t.translated_text ?? null, () => null));
