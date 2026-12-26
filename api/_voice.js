// The coach in a voice the person recorded (Sarvam's instant voice cloning, from Content Studio).
// The recording stays on the person's phone. It comes along with each request and is never stored here or saved as a voice at Sarvam.
// Nobody's voice is copied without a yes: the yes is spoken in the recording itself, and only a recording that passed that check gets a pass.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { sarvam } from './_sarvam.js';

export const MAX_VOICE = 500_000; // about 15 seconds of 16 kHz speech
export const YES = {
  'en-IN': 'I am over eighteen, and this is my own voice. I say yes, this app may use my voice as the voice of the coach. Come on, one more! No excuses today.',
  'hi-IN': 'मेरी उम्र अठारह साल से ज़्यादा है और यह मेरी अपनी आवाज़ है। मेरी तरफ़ से हाँ है, यह ऐप मेरी आवाज़ को कोच की आवाज़ बना सकता है। चलो, एक और! आज कोई बहाना नहीं।',
  'te-IN': 'నా వయసు పద్దెనిమిది దాటింది, ఇది నా సొంత గొంతు. నేను ఒప్పుకుంటున్నాను, ఈ యాప్ నా గొంతుని కోచ్ గొంతుగా వాడుకోవచ్చు. రండి, ఇంకొకటి! ఈ రోజు సాకులు వద్దు.',
};

// ---- Did the recording really say yes? ----
const letters = (s) => [...s.toLowerCase().normalize('NFC').replace(/18/g, '').replace(/[^\p{L}\p{M}]/gu, '')];
// How much of the wanted words was said, in the right order: 0 to 1. Extra talk counts against it.
export function alike(said, wanted) {
  const a = letters(said).slice(0, 600), b = letters(wanted);
  let row = new Array(b.length + 1).fill(0);
  for (const x of a) { const next = [0]; for (let j = 0; j < b.length; j++) next.push(x === b[j] ? row[j] + 1 : Math.max(row[j + 1], next[j])); row = next; }
  return row[b.length] / Math.max(a.length, b.length, 1);
}
export const saidYes = (said, lang) => alike(said, YES[lang]) >= 0.72;

// ---- The pass: our signature under this recording, for this person only ----
const secret = () => { const { METER_KEY, VERCEL } = process.env; if (!METER_KEY && VERCEL) throw new Error('METER_KEY is not set'); return METER_KEY || 'only on your own computer'; };
export const passFor = (bytes, id) => createHmac('sha256', secret()).update(`voice ${id} ${createHash('sha256').update(bytes).digest('hex')}`).digest('base64url');
export function passes(bytes, id, pass) {
  const good = Buffer.from(passFor(bytes, id)), given = Buffer.from(String(pass ?? ''));
  return good.length === given.length && timingSafeEqual(good, given);
}

// A plain 16 kHz recording. Returns its seconds, or 0 when it is something else.
export function seconds(b) {
  if (b.length < 44 || b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 16) !== 'WAVEfmt ' || b.readUInt16LE(20) !== 1 || b.readUInt16LE(22) !== 1 || b.readUInt32LE(24) !== 16000 || b.readUInt16LE(34) !== 16) return 0;
  return (b.length - 44) / 32000;
}
// The recording and its pass, from a request. Null when there is none; false when it is not allowed.
export async function voiceOf(file, pass, id) {
  if (!file?.size && !file?.length) return null;
  if ((file.size ?? file.length) > MAX_VOICE) return false;
  const bytes = Buffer.isBuffer(file) ? file : Buffer.from(await file.arrayBuffer());
  return seconds(bytes) && passes(bytes, id, pass) ? bytes : false;
}

const copied = (voice, words, lang, more) => {
  const form = new FormData();
  form.append('ref_audio', new Blob([voice], { type: 'audio/wav' }), 'voice.wav');
  form.append('text', words.slice(0, 1000));
  form.append('language_code', lang);
  for (const [key, value] of Object.entries(more)) form.append(key, value);
  return sarvam('/voices/clone', form, { wait: 25_000 }).then((v) => v.audio_b64 ?? v.audio);
};
// A whole answer, for Speak and My report.
export const speakAs = (voice, words, lang) => copied(voice, words, lang, { output_audio_codec: 'mp3', speech_sample_rate: '24000', pace: '1.05' }).then((a) => a || null, () => null);

// ---- One short line, ready to land on the beat ----
// The copy often babbles on after a short line. So every line is listened to (Saaras tells when each word was said) and cut after its last real word.
const RATE = 24000, STEP = RATE / 100; // looked at in hundredths of a second
const plain = (s, numbers) => s.toLowerCase().normalize('NFC').split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean).map((w) => numbers[w] ?? w).join('');
const near = (a, b) => { let row = new Array(b.length + 1).fill(0); for (const x of a) { const next = [0]; for (let j = 0; j < b.length; j++) next.push(x === b[j] ? row[j] + 1 : Math.max(row[j + 1], next[j])); row = next; } return (2 * row[b.length]) / Math.max(a.length + b.length, 1); };
// Which of the words heard are the line, and how close they come to it: { upto, like }.
export function match(heard, words, numbers = {}) {
  const want = plain(words, numbers);
  let best = { upto: -1, like: 0 }, sofar = '';
  heard.forEach((w, i) => { sofar += ` ${w.text}`; const like = near(plain(sofar, numbers), want); if (like > best.like + 0.001) best = { upto: i, like }; });
  return best;
}
// Cuts from the first sound to the quiet moment after "end" (seconds), never into the next word, and brings every line to the same loudness.
export function tidyClip(samples, end, next = Infinity) {
  const level = [];
  for (let i = 0; i + STEP <= samples.length; i += STEP) { let sum = 0; for (let k = i; k < i + STEP; k++) sum += samples[k] ** 2; level.push(Math.sqrt(sum / STEP)); }
  const top = Math.max(0, ...level), on = level.map((v) => v > Math.max(top * 0.05, 0.002)), from = on.indexOf(true);
  if (from < 0) return null;
  const last = Math.min(level.length, Math.round(next * 100));
  let to = Math.min(last, Math.max(from + 1, Math.round(end * 100) - 6));
  while (to < last && (on[to] || on[to + 1] || on[to + 2])) to++;
  const cut = samples.slice(Math.max(0, from - 1) * STEP, Math.min(samples.length, Math.min(last, to + 3) * STEP));
  let sum = 0, n = 0;
  for (const s of cut) if (Math.abs(s) > top * 0.05) { sum += s * s; n++; }
  const gain = Math.min(8, 0.2 / (Math.sqrt(sum / Math.max(n, 1)) || 1));
  return cut.map((s, i) => Math.tanh(s * gain * 1.1) * 0.95 * Math.min(1, i / (STEP / 2), (cut.length - i) / (STEP * 2)));
}

const read = (base64) => { const b = Buffer.from(base64, 'base64'), at = b.indexOf('data', 12, 'latin1'), start = at < 0 ? 44 : at + 8; return Float32Array.from({ length: (b.length - start) >> 1 }, (_, i) => b.readInt16LE(start + i * 2) / 32768); };
function wav(samples) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((s, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), 44 + i * 2));
  return b.toString('base64');
}
// Several lines are listened to in one go, with a pause between them, because Sarvam allows only so many requests a minute.
async function listenTo(sounds, lang) {
  const gap = RATE * 0.7, all = new Float32Array(sounds.reduce((n, s) => n + s.length + gap, 0)), from = [];
  let at = 0;
  for (const s of sounds) { from.push(at / RATE); all.set(s, at); at += s.length + gap; }
  const form = new FormData();
  form.append('file', new Blob([Buffer.from(wav(all), 'base64')], { type: 'audio/wav' }), 'lines.wav');
  form.append('model', 'saaras:v4');
  form.append('language_code', lang);
  form.append('timestamp_granularity', 'word');
  const { words = [] } = await sarvam('/speech-to-text', form);
  return sounds.map((s, i) => words.filter((w) => { const middle = (w.start + w.end) / 2 - from[i]; return middle >= -0.2 && middle < s.length / RATE + 0.35; }).map((w) => ({ text: w.text, start: w.start - from[i], end: w.end - from[i] })));
}
const LONGEST = 28; // seconds in one go: Saaras takes up to 30
// Says all the lines ([{ key, words }]) and returns { clips, spent }: spent counts the letters and the times it listened.
export async function sayLines(voice, lines, lang, numbers = {}, tries = 2) {
  const best = Object.fromEntries(lines.map((l) => [l.key, { like: 0.6, clip: null }])), spent = { letters: 0, seconds: 0 };
  let left = lines;
  for (let go = 0; go < tries && left.length; go++) {
    const said = (await Promise.all(left.map(async (l) => { spent.letters += l.words.length; try { return { ...l, sound: read(await copied(voice, l.words, lang, { output_audio_codec: 'wav', speech_sample_rate: String(RATE), pace: '1.1', remove_background_noise: 'true' })) }; } catch { return null; } }))).filter((l) => l?.sound.length && l.sound.length < RATE * 9);
    const groups = [[]];
    let long = 0;
    for (const l of said) { const s = l.sound.length / RATE + 0.7; if (long + s > LONGEST) { groups.push([]); long = 0; } long += s; spent.seconds += s; groups.at(-1).push(l); }
    await Promise.all(groups.filter((g) => g.length).map(async (group) => {
      const heard = await listenTo(group.map((l) => l.sound), lang).catch(() => []);
      group.forEach((l, i) => {
        const { upto, like } = match(heard[i] ?? [], l.words, numbers), clip = like > best[l.key].like && tidyClip(l.sound, heard[i][upto].end, heard[i][upto + 1]?.start);
        if (clip) best[l.key] = { like, clip: wav(clip) };
      });
    }));
    left = left.filter((l) => !best[l.key].clip || best[l.key].like < 0.85);
  }
  return { clips: Object.fromEntries(Object.entries(best).filter(([, b]) => b.clip).map(([key, b]) => [key, b.clip])), spent };
}
