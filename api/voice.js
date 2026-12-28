// "Your coach's voice". Two steps: hear the spoken yes, then say the coach's own lines in that voice.
// It only ever speaks lines written in this app, never words somebody sends in, so a voice cannot be made to say anything else here.
import { readFileSync } from 'node:fs';
import { pay, PRICE } from './_meter.js';
import { fail, guard, jot, sarvam } from './_sarvam.js';
import { MAX_VOICE, passFor, saidYes, sayLines, seconds, voiceOf, YES } from './_voice.js';
import { person } from './_who.js';

const file = (path) => JSON.parse(readFileSync(new URL(`../public/${path}`, import.meta.url), 'utf8'));
const inside = file('voice/lines.json'), outside = file('voice/out.json'), names = Object.fromEntries(file('moves.json').moves.map((m) => [`name_${m.id}`, [`${m.name}!`]]));
export const LINES = { ...Object.fromEntries(Object.keys(YES).map((lang) => [lang, { ...inside[lang], ...outside[lang] }])), names }; // exercise names are said in English in every language
// Numbers may be heard as figures: "five" is the same as "5".
export const NUMBERS = Object.fromEntries(Object.keys(YES).map((lang) => [lang, Object.fromEntries(Array.from({ length: 20 }, (_, i) => [inside[lang][i + 1][0].toLowerCase().replace(/[^\p{L}\p{M}]/gu, ''), String(i + 1)]))]));
const MOST = 10; // lines in one go

export async function POST(request) {
  const no = guard(request, MAX_VOICE + 5_000);
  if (no) return no;
  const who = await person(request, { members: true }); // a recorded voice belongs to someone we know
  if (who.no) return who.no;
  let form;
  try { form = await request.formData(); } catch { return fail(400, 'The recording did not arrive. Try again.'); }
  const lang = form.get('lang'), said = form.get('voice');

  if (form.get('step') === 'yes') {
    if (!Object.hasOwn(YES, lang)) return fail(400, 'Please pick a language.');
    if (!(said?.size > 44) || said.size > MAX_VOICE) return fail(400, 'The recording did not arrive. Try again.');
    const bytes = Buffer.from(await said.arrayBuffer()), long = seconds(bytes);
    if (!long || long > 15) return fail(400, 'That recording cannot be used. Please record again.');
    if (long < 5) return fail(400, 'That was too short. Please read all the lines.');
    const spent = await pay(who.id, PRICE.hear);
    if (spent) return spent;
    try {
      const speech = new FormData();
      speech.append('file', new Blob([bytes], { type: 'audio/wav' }), 'speech.wav');
      speech.append('model', 'saaras:v4');
      speech.append('language_code', lang);
      if (!saidYes((await sarvam('/speech-to-text', speech)).transcript ?? '', lang)) return fail(422, 'I did not hear all the lines. Read them exactly as they are written, in a quiet place.');
      return Response.json({ pass: passFor(bytes, who.id) });
    } catch (error) { jot(error); return fail(502, 'The connection was lost. Try again.'); }
  }

  let voice, keys;
  try { voice = await voiceOf(said, form.get('pass'), who.id); keys = JSON.parse(form.get('keys')); } catch { return fail(400, 'The recording did not arrive. Try again.'); }
  if (!voice) return fail(403, 'Please record the voice again.');
  if (!Object.hasOwn(LINES, lang) || !Array.isArray(keys) || !keys.length || keys.length > MOST) return fail(400, 'Please pick a language.');
  const wanted = [...new Set(keys)].map((key) => { const [, name, i] = /^([a-z0-9_-]{1,60}):(\d)$/.exec(String(key)) ?? []; return { key, words: name && Object.hasOwn(LINES[lang], name) ? LINES[lang][name][i] : undefined }; });
  if (wanted.some((w) => !w.words)) return fail(400, 'The coach does not know that line.');
  const cost = ({ letters, seconds: heard }) => letters * PRICE.letter + heard;  // listening costs about one paisa a second
  const first = cost({ letters: wanted.reduce((n, w) => n + w.words.length, 0), seconds: wanted.length * 3 }), spent = await pay(who.id, first);
  if (spent) return spent;
  const { clips, spent: used } = await sayLines(voice, wanted, lang === 'names' ? 'en-IN' : lang, NUMBERS[lang]);
  if (cost(used) > first + 1) await pay(who.id, cost(used) - first); // the tries that were thrown away cost money too
  if (!Object.keys(clips).length) return fail(502, 'The connection was lost. Try again.');
  return Response.json({ clips });
}
