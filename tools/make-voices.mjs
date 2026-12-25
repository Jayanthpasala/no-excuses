// Records the coach's short lines once with Bulbul, so they play the instant they are needed.
// Run: node tools/make-voices.mjs [language ...]   Needs the key in .env and ffmpeg. Skips lines already recorded.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

for (const path of ['.env', '../.env']) if (!process.env.SARVAM_API_KEY && existsSync(path)) process.loadEnvFile(path);
const all = JSON.parse(readFileSync('public/voice/lines.json', 'utf8'));
const langs = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(all);

const jobs = langs.flatMap((lang) => Object.entries(all[lang]).flatMap(([key, lines]) => lines.map((text, i) => ({ lang, text, file: `public/voice/${lang}/${key}-${i}.mp3` })))).filter((j) => !existsSync(j.file));
langs.forEach((lang) => mkdirSync(`public/voice/${lang}`, { recursive: true }));
let letters = 0, failed = 0;

async function record({ lang, text, file }) {
  for (let go = 0; ; go++) {
    const res = await fetch('https://api.sarvam.ai/text-to-speech', {
      method: 'POST', signal: AbortSignal.timeout(20_000),
      headers: { 'api-subscription-key': process.env.SARVAM_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ text, target_language_code: lang, model: 'bulbul:v4-flash' }),
    });
    if (res.status === 429 && go < 5) { await new Promise((r) => setTimeout(r, 2000 * (go + 1))); continue; }
    if (!res.ok) throw new Error(`${file}: ${res.status} ${(await res.text()).slice(0, 200)}`);
    const wav = join(tmpdir(), file.replaceAll('/', '_') + '.wav');
    writeFileSync(wav, Buffer.from((await res.json()).audios[0], 'base64'));
    // cut the silence at both ends, so a count lands on the beat
    const trim = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,loudnorm=I=-15:TP=-1.5';
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', wav, '-af', trim, '-ac', '1', '-ar', '24000', '-b:a', '48k', file]);
    rmSync(wav);
    letters += text.length;
    return;
  }
}

await Promise.all(Array.from({ length: 4 }, async () => {
  for (let job; (job = jobs.shift());) await record(job).catch((e) => { failed++; console.error(e.message); });
}));
console.log('letters spoken:', letters, 'failed:', failed);
process.exitCode = failed ? 1 : 0;
