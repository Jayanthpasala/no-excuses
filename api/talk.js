// One turn of conversation: hear (Saaras) -> think (Sarvam 105B) -> speak (Bulbul).
// The Sarvam key stays here on the server and never reaches the browser.
const API = 'https://api.sarvam.ai';

const LANGUAGES = {
  'te-IN': 'Telugu', 'hi-IN': 'Hindi', 'ta-IN': 'Tamil', 'kn-IN': 'Kannada', 'ml-IN': 'Malayalam', 'mr-IN': 'Marathi',
  'gu-IN': 'Gujarati', 'bn-IN': 'Bengali', 'pa-IN': 'Punjabi', 'od-IN': 'Odia', 'en-IN': 'English',
};

const MAX_AUDIO_BYTES = 700_000; // about 20 seconds of 16 kHz speech
const PER_VISITOR = 20;          // turns in each window, so a public link cannot drain the credits
const WINDOW_MS = 10 * 60_000;
const visits = new Map();

function overLimit(ip) {
  const now = Date.now();
  const recent = (visits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length < PER_VISITOR) recent.push(now);
  else return true;
  if (visits.size > 5000) visits.clear();
  visits.set(ip, recent);
  return false;
}

const coach = (language) => `You are a warm, funny exercise coach on a live voice call. Speak only casual, everyday ${language}, in its own script; common English words are fine.
The user tells you how they feel, where they are, or gives an excuse to skip exercise.
Tease the excuse, never the person's body or looks. Then offer one tiny exercise that fits what they said, such as 10 squats.
If they mention pain, fever, dizziness, injury, pregnancy or feeling very low: no jokes and no exercise. Tell them kindly to rest and see a doctor.
For chest pain, fainting or trouble breathing: tell them to stop and call 112 now.
Reply in two short spoken sentences. No lists, no emojis, no symbols.`;

async function sarvam(path, body) {
  const isForm = body instanceof FormData;
  const res = await fetch(API + path, {
    method: 'POST',
    signal: AbortSignal.timeout(20_000),
    headers: { 'api-subscription-key': process.env.SARVAM_API_KEY, ...(isForm ? {} : { 'content-type': 'application/json' }) },
    body: isForm ? body : JSON.stringify(body),
  });
  if (!res.ok) {
    console.error('sarvam', path, res.status, (await res.text()).slice(0, 300));
    throw new Error('sarvam failed');
  }
  return res.json();
}

const fail = (status, error) => Response.json({ error }, { status });

export async function POST(request) {
  const origin = request.headers.get('origin');
  if (!origin || new URL(origin).host !== request.headers.get('host')) return fail(403, 'Please use the app page.');

  const lang = new URL(request.url).searchParams.get('lang');
  if (!Object.hasOwn(LANGUAGES, lang)) return fail(400, 'Please pick a language.');

  if (Number(request.headers.get('content-length')) > MAX_AUDIO_BYTES) return fail(413, 'That was too long. Keep it under 20 seconds.');
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';
  if (overLimit(ip)) return fail(429, 'You have talked a lot! Take a break and try again in 10 minutes.');

  const audio = await request.arrayBuffer();
  if (audio.byteLength > MAX_AUDIO_BYTES) return fail(413, 'That was too long. Keep it under 20 seconds.');
  if (audio.byteLength < 4_000) return fail(400, 'I did not hear anything. Try again.');

  try {
    const form = new FormData();
    form.append('file', new Blob([audio], { type: 'audio/wav' }), 'speech.wav');
    form.append('model', 'saaras:v4');
    form.append('language_code', lang);
    const heard = (await sarvam('/speech-to-text', form)).transcript?.trim();
    if (!heard) return fail(400, 'I did not catch that. Try again a little louder.');

    const chat = await sarvam('/v2/chat/completions', {
      model: 'sarvam-105b-conversations',
      max_tokens: 300,
      messages: [{ role: 'system', content: coach(LANGUAGES[lang]) }, { role: 'user', content: heard }],
    });
    const reply = chat.choices?.[0]?.message?.content?.trim().slice(0, 600);
    if (!reply) throw new Error('empty reply');

    const speech = await sarvam('/text-to-speech', { text: reply, target_language_code: lang, model: 'bulbul:v4-flash' });
    return Response.json({ heard, reply, audio: speech.audios[0] });
  } catch (error) {
    console.error(error.name, error.message);
    return fail(502, 'The coach lost the connection. Try again.');
  }
}
