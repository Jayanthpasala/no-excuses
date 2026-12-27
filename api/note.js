// "Write a note": up to 28 seconds of free talking comes back as clean text to check before the coach gets it (Sarvam Dictate).
// It leaves out the ums and keeps the corrected version: "two idlis, no, three" becomes "3 idlis". Nothing is stored here.
import { pay, PRICE } from './_meter.js';
import { fail, guard, LANGUAGES, sarvam } from './_sarvam.js';
import { person } from './_who.js';

const MAX_BYTES = 940_000, MOST = 800; // 29 seconds of 16 kHz speech; letters of text the coach takes at once
// The names of this person's own habits, so they are written the way the app knows them.
export function readWords(json) {
  let list;
  try { list = JSON.parse(json); } catch { return []; }
  if (!Array.isArray(list)) return [];
  return [...new Set(list.filter((w) => typeof w === 'string').map((w) => w.replace(/[^\p{L}\p{M}\p{N} '-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40)).filter(Boolean))].slice(0, 20).map((word) => ({ word }));
}

export async function POST(request) {
  const no = guard(request, MAX_BYTES + 10_000);
  if (no) return no;
  const who = await person(request);
  if (who.no) return who.no;
  let form;
  try { form = await request.formData(); } catch { return fail(400, 'I did not hear anything. Try again.'); }
  const lang = form.get('lang'), said = form.get('audio'), words = readWords(form.get('words'));
  if (!Object.hasOwn(LANGUAGES, lang)) return fail(400, 'Please pick a language.');
  if (!(said?.size > 4_000)) return fail(400, 'I did not hear anything. Try again.');
  if (said.size > MAX_BYTES) return fail(413, 'That was too long. Say it in two parts.');
  const spent = await pay(who.id, (said.size / 32_000) * PRICE.note);
  if (spent) return spent;
  try {
    const speech = new FormData();
    speech.append('file', new Blob([await said.arrayBuffer()], { type: 'audio/wav' }), 'note.wav');
    speech.append('language_code', lang === 'od-IN' ? 'or-IN' : lang); // Dictate has its own code for Odia
    if (words.length) speech.append('vocabulary', JSON.stringify(words));
    const { text } = await sarvam('/v2/dictate', speech);
    if (!text?.trim()) return fail(400, 'I did not catch that. Try again a little louder.');
    return Response.json({ text: text.trim().slice(0, MOST) });
  } catch (error) {
    console.error(error.name, error.message);
    return fail(502, 'The connection was lost. Try again.');
  }
}
