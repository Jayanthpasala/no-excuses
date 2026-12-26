// One turn of talking: hear (Saaras) -> sort what was meant (Prism) -> understand, act and answer (Sarvam 105B) -> speak (Bulbul).
// The answer holds a list of things to write down; the page writes them on the person's own device. Nothing is stored here.
// The Sarvam key stays on the server and never reaches the browser.
import LINES, { WRITTEN } from './_lines.js';
import { agreed, answering, answerTask, areasOf, excuseOf, jobs, questions, readAbout, tidy, wrote } from './_agent.js';
import { pay, PRICE } from './_meter.js';
import { MAX_VOICE, speakAs, voiceOf } from './_voice.js';
import { person } from './_who.js';
import { ask, fail, guard, inEnglish, LANGUAGES, sarvam, speak } from './_sarvam.js';

const MAX_BYTES = 800_000;       // about 20 seconds of 16 kHz speech

async function sort(heard, about) {
  const said = about.turns.findLast((t) => t.who === 'coach')?.said;
  const { answers } = await sarvam('/v2/systemone', { model: 'sarvam-prism', state: said ? `The coach said: "${said}"\nThe person answers: "${heard}"` : `The person says to their coach: "${heard}"`, questions });
  return { areas: answering(areasOf(answers, about), heard, said), past: answers.past?.noul > 0.5 };
}
const clean = (s) => String(s ?? '').replaceAll('_', ' ').trim().slice(0, 600);

export async function POST(request) {
  const no = guard(request, MAX_BYTES + MAX_VOICE);
  if (no) return no;
  const who = await person(request);
  if (who.no) return who.no;

  let form;
  try { form = await request.formData(); } catch { return fail(400, 'I did not hear anything. Try again.'); }
  const lang = form.get('lang'), typed = String(form.get('text') ?? '').trim().slice(0, 400), said = form.get('audio');
  if (!Object.hasOwn(LANGUAGES, lang)) return fail(400, 'Please pick a language.');
  if (!typed && !(said?.size > 4_000)) return fail(400, 'I did not hear anything. Try again.');
  if (said?.size > MAX_BYTES) return fail(413, 'That was too long. Keep it under 20 seconds.');
  const about = readAbout(form.get('about'));
  const own = await voiceOf(form.get('voice'), form.get('pass'), who.id).catch(() => false); // the coach's voice this person recorded, if they use it
  const spent = await pay(who.id, PRICE.think + (typed ? 0 : PRICE.hear));
  if (spent) return spent;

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

    const english = inEnglish(heard, lang), { areas, past } = await sort(heard, about), language = LANGUAGES[lang];
    let reply, replyEnglish = null, found = {}, asked = 0, kind = ['danger', 'unwell', 'excuse'].find((k) => areas.includes(k)) ?? 'fine';
    if (kind === 'danger') {
      reply = LINES.danger[lang];
      if (lang !== 'en-IN') replyEnglish = LINES.danger['en-IN'];
    } else {
      // first do the work, then speak: the coach is told what was really written down
      const work = jobs(areas, about), lost = [];
      const parts = (await Promise.all(work.map(({ system, schema, tokens, area, list }) => { asked++; return ask(system, heard, schema, { tokens, list }).catch((error) => { console.error(area, error.message); lost.push(area); }); }))).filter(Boolean);
      if (work.length && !parts.length) throw new Error('no part was understood');
      found = tidy(Object.assign({}, ...parts, ...parts.filter((x) => x.day === 'yesterday').map(() => ({ day: 'yesterday' }))), about, past);
      if (lost.length) found.lost = lost; // one part that failed does not take the others with it
      if (areas.includes('agree')) found.open = agreed(about, about.count);
      const { system, schema, count } = answerTask(areas, language, about, found);
      const talk = () => ask(system, heard, schema, { tokens: 500, temperature: kind === 'excuse' ? 0.8 : 0.4 });
      let answer = await talk().catch((error) => { // the notes are done; they are not lost when only the words fail
        if (kind === 'excuse' || !wrote(found, about)) throw error;
        console.error('reply', error.message);
        return { say: WRITTEN[lang], say_english: lang === 'en-IN' ? '' : WRITTEN['en-IN'] };
      });
      if (kind === 'excuse') {
        if (lang !== 'en-IN' && !answer.say.includes(String(count))) { asked++; answer = await talk(); } // the number it says must be the number on the button
        found.excuse = excuseOf(answer, count);
      }
      if (areas.includes('undo') && (about.last || !areas.some((k) => found[k]))) found.undo = true;
      delete found.same; delete found.gone;
      reply = clean(answer.say);
      replyEnglish = clean(answer.say_english) || null;
      if (!reply) throw new Error('empty reply');
    }
    const letters = reply.length + (lang === 'en-IN' ? 0 : Math.min(heard.length, 900));
    const [audio, heardEnglish] = await Promise.all([own ? speakAs(own, reply, lang).then((a) => a ?? speak(reply, lang)) : speak(reply, lang), english, pay(who.id, letters * PRICE.letter + asked * PRICE.part)]);
    return Response.json({ heard, heardEnglish, kind, reply, replyEnglish, found, audio });
  } catch (error) {
    console.error(error.name, error.message);
    return fail(502, 'The coach lost the connection. Try again.');
  }
}
