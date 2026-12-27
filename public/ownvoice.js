// The coach in a voice this person recorded. The recording and every line made from it stay on this phone, in the browser's own storage.
import { post } from '/bits.js';

const HOME = 'coachvoice', FLAG = 'ownvoice', MOST = 10, EVERY = 10_500; // Sarvam makes 60 lines a minute for the whole app, so ten at a time
export const TONGUES = [['te-IN', 'తెలుగు', 'Telugu'], ['hi-IN', 'हिन्दी', 'Hindi'], ['en-IN', 'English', 'English']];

// ---- What is kept ----
async function shelf(mode, work) {
  const db = await new Promise((ok, no) => { const r = indexedDB.open(HOME, 1); r.onupgradeneeded = () => r.result.createObjectStore('kept'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  try {
    const t = db.transaction('kept', mode), asked = work(t.objectStore('kept'));
    await new Promise((ok, no) => { t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); });
    return asked?.result;
  } finally { db.close(); }
}
const under = (lang) => IDBKeyRange.bound(`${lang}/`, `${lang}/\uffff`);
export const own = () => { try { return JSON.parse(localStorage.getItem(FLAG)); } catch { return null; } }; // { on, name, ready: ['te-IN'] }
// The words of the link to the voice page: who is speaking now.
export const whose = (off = 'Use a voice you know') => { const mine = own(); return !mine?.on ? off : mine.name ? `In ${mine.name}’s voice` : 'In the voice you recorded'; };
export const change = (more) => localStorage.setItem(FLAG, JSON.stringify({ on: false, name: '', ready: [], ...own(), ...more }));
export const recording = () => shelf('readonly', (s) => s.get('voice')); // { wav, pass }
export async function keep(wav, pass) {
  await shelf('readwrite', (s) => { s.clear(); s.put({ wav: new Uint8Array(wav), pass }, 'voice'); });
  localStorage.setItem(FLAG, JSON.stringify({ on: false, name: '', ready: [] }));
}
export async function remove() {
  localStorage.removeItem(FLAG);
  await shelf('readwrite', (s) => s.clear());
}

// ---- Using it ----
// Every line this phone has in that voice, or nothing when it is off. A line that is missing is spoken by the usual coach.
export async function ownSounds(lang) {
  const mine = own(), found = new Map();
  if (!mine?.on || !mine.ready.includes(lang)) return found;
  try {
    for (const part of [lang, 'names']) {
      const [keys, sounds] = await Promise.all([shelf('readonly', (s) => s.getAllKeys(under(part))), shelf('readonly', (s) => s.getAll(under(part)))]);
      keys.forEach((key, i) => found.set(key.slice(part.length + 1), sounds[i].buffer.slice(0)));
    }
  } catch (error) { console.error(error); }
  return found;
}
// For answers the coach thinks up on the spot: the recording goes along, so the answer comes back in that voice.
export async function ownVoice() {
  if (!own()?.on) return null;
  const kept = await recording().catch(() => null);
  return kept ? { file: new Blob([kept.wav], { type: 'audio/wav' }), pass: kept.pass } : null;
}

// ---- Learning the lines ----
const load = async (path) => (await fetch(path)).json(), keysOf = (book) => Object.entries(book).flatMap(([key, texts]) => texts.map((_, i) => `${key}:${i}`));
// What still has to be learned, the most needed first: exercise, the names in this week's plan, outside, all other names.
export async function toLearn(lang, soon = []) {
  const [inside, outside, { moves }] = await Promise.all(['/voice/lines.json', '/voice/out.json', '/moves.json'].map(load)), names = moves.map((m) => m.id);
  const parts = [[lang, keysOf(inside[lang])], ['names', names.filter((id) => soon.includes(id)).map((id) => `name_${id}:0`)], [lang, keysOf(outside[lang])], ['names', names.filter((id) => !soon.includes(id)).map((id) => `name_${id}:0`)]];
  const have = new Set((await Promise.all([lang, 'names'].map((part) => shelf('readonly', (s) => s.getAllKeys(under(part)))))).flat());
  return parts.map(([part, keys]) => ({ part, all: keys.length, left: keys.filter((key) => !have.has(`${part}/${key}`)) }));
}
const breath = (ms, signal) => new Promise((ok) => { const t = setTimeout(ok, ms); signal?.addEventListener('abort', () => { clearTimeout(t); ok(); }, { once: true }); });
const bytesOf = (base64) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
export async function learn(lang, { soon, signal, tell = () => {} } = {}) {
  const kept = await recording(), parts = await toLearn(lang, soon), all = parts.reduce((n, p) => n + p.all, 0);
  if (!kept) throw new Error('Please record the voice again.');
  let have = all - parts.reduce((n, p) => n + p.left.length, 0), began = 0;
  const ready = () => { if (!own().ready.includes(lang)) change({ on: true, ready: [...own().ready, lang] }); };
  tell({ have, all, ready: !parts[0].left.length });
  for (const [at, { part, left }] of parts.entries()) {
    for (let go = 0, todo = left; go < 2 && todo.length; go++) { // what did not work the first time is tried once more
      const groups = Math.ceil(todo.length / MOST), missed = [];
      for (let g = 0; g < groups; g++) {
        await breath(Math.max(0, began + EVERY - Date.now()), signal); // a browser takes a very negative wait for a very long one
        if (signal?.aborted) return false;
        began = Date.now();
        const keys = todo.filter((_, i) => i % groups === g), form = new FormData(); // spread out, so numbers are not next to each other
        form.append('lang', part);
        form.append('keys', JSON.stringify(keys));
        form.append('pass', kept.pass);
        form.append('voice', new Blob([kept.wav], { type: 'audio/wav' }), 'voice.wav');
        const { clips } = await post('/api/voice', form);
        if (signal?.aborted) return false; // thrown away or recorded anew meanwhile
        await shelf('readwrite', (s) => { for (const [key, sound] of Object.entries(clips)) s.put(bytesOf(sound), `${part}/${key}`); });
        have += Object.keys(clips).length;
        missed.push(...keys.filter((key) => !clips[key]));
        tell({ have, all, ready: at > 0 });
      }
      todo = missed;
    }
    if (at === 0) { ready(); tell({ have, all, ready: true }); }
  }
  return true;
}
export const sample = async (lang, key) => (await shelf('readonly', (s) => s.get(`${lang}/${key}`)))?.buffer.slice(0) ?? null;
