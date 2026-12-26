// Records the coach's short lines once with Bulbul, so they play the instant they are needed.
// Run: node tools/make-voices.mjs [language ...] [--again]   Needs the key in .env and ffmpeg.
// Skips lines already recorded; --again records them all anew, after a change of voice.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

for (const path of ['.env', '../.env']) if (!process.env.SARVAM_API_KEY && existsSync(path)) process.loadEnvFile(path);
const [indoor, outdoor] = ['lines', 'out'].map((f) => JSON.parse(readFileSync(`public/voice/${f}.json`, 'utf8'))), all = Object.fromEntries(Object.keys(indoor).map((lang) => [lang, { ...indoor[lang], ...outdoor[lang] }]));
const again = process.argv.includes('--again'), wanted = process.argv.slice(2).filter((a) => a !== '--again');
const langs = wanted.length ? wanted : Object.keys(all);
// A gym coach must sound awake: lively voices, a little faster than normal.
const VOICE = { 'te-IN': 'ratan_hi_sports', 'hi-IN': 'ratan_hi_sports', 'en-IN': 'simran_hi_social_energetic' }, PACE = 1.15;

// Every exercise is also called by its name. People say these names in English, in every language.
const names = Object.fromEntries(JSON.parse(readFileSync('public/moves.json', 'utf8')).moves.map((m) => [`name_${m.id}`, [`${m.name}!`]]));
const jobs = langs.flatMap((lang) => Object.entries({ ...all[lang], ...names }).flatMap(([key, lines]) => lines.map((text, i) => ({ lang, text, file: `public/voice/${lang}/${key}-${i}.mp3` })))).filter((j) => again || !existsSync(j.file));
langs.forEach((lang) => mkdirSync(`public/voice/${lang}`, { recursive: true }));
let letters = 0, failed = 0;

async function record({ lang, text, file }) {
  for (let go = 0; ; go++) {
    const res = await fetch('https://api.sarvam.ai/text-to-speech', {
      method: 'POST', signal: AbortSignal.timeout(20_000),
      headers: { 'api-subscription-key': process.env.SARVAM_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ text, target_language_code: lang, model: 'bulbul:v4-flash', speaker: VOICE[lang], pace: PACE }),
    });
    if (res.status === 429 && go < 9) { await new Promise((r) => setTimeout(r, 2000 * (go + 1))); continue; }
    if (!res.ok) throw new Error(`${file}: ${res.status} ${(await res.text()).slice(0, 200)}`);
    const wav = join(tmpdir(), file.replaceAll('/', '_') + '.wav');
    writeFileSync(wav, Buffer.from((await res.json()).audios[0], 'base64'));
    // cut the silence at both ends, so a count lands on the beat
    const trim = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,loudnorm=I=-13:TP=-1';
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', wav, '-af', trim, '-ac', '1', '-ar', '24000', '-b:a', '48k', file]);
    rmSync(wav);
    // now and then a line comes out empty or rambles on: then ask again
    const long = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]), most = 0.9 + text.length * 0.095;
    if ((long < 0.35 || long > most) && go < 5) continue;
    if (long < 0.35 || long > most) console.log('listen to', file, long.toFixed(1), 'seconds');
    letters += text.length;
    return;
  }
}

await Promise.all(Array.from({ length: 3 }, async () => {
  for (let job; (job = jobs.shift());) await record(job).catch((e) => { failed++; console.error(e.message); });
}));
console.log('letters spoken:', letters, 'failed:', failed);
process.exitCode = failed ? 1 : 0;
