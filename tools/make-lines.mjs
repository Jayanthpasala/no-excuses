// The emergency line is written once and translated once (Sarvam Translate), so no AI model makes it up in the moment.
// Run: node tools/make-lines.mjs   Then have a person who speaks each language read it.
import { writeFileSync, existsSync } from 'node:fs';

for (const p of ['.env', '../.env']) if (!process.env.SARVAM_API_KEY && existsSync(p)) process.loadEnvFile(p);
const LINES = { danger: 'Stop now and sit down. This can be serious. Call 112 or ask someone near you for help. No exercise today.' };
const codes = ['te-IN', 'hi-IN', 'ta-IN', 'kn-IN', 'ml-IN', 'mr-IN', 'gu-IN', 'bn-IN', 'pa-IN', 'od-IN'];
const out = {};
for (const [key, input] of Object.entries(LINES)) {
  out[key] = { 'en-IN': input };
  await Promise.all(codes.map(async (target_language_code) => {
    const res = await fetch('https://api.sarvam.ai/translate', { method: 'POST', headers: { 'content-type': 'application/json', 'api-subscription-key': process.env.SARVAM_API_KEY }, body: JSON.stringify({ input, source_language_code: 'en-IN', target_language_code, model: 'sarvam-translate:v1' }) });
    if (!res.ok) throw new Error(`${target_language_code} ${res.status}`);
    const text = (await res.json()).translated_text;
    if (!text.includes('112')) throw new Error(`${target_language_code}: the number 112 is missing: ${text}`);
    out[key][target_language_code] = text;
  }));
}
writeFileSync('api/_lines.js', `// Made by tools/make-lines.mjs. Do not edit by hand.\nexport default ${JSON.stringify(out, null, 2)};\n`);
