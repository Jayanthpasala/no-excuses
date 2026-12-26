import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { guard } from '../api/_sarvam.js';
const ask = (ip, origin = 'https://app.test', size = '10') => guard(new Request('https://app.test/api/talk', { method: 'POST', headers: { ...(origin && { origin }), host: 'app.test', 'content-length': size, 'x-forwarded-for': ip } }), 1000)?.status;
test('the services answer only our own page, and nothing too big', () => {
  assert.equal(ask('1.1.1.1'), undefined); assert.equal(ask('1.1.1.1', 'https://evil.test'), 403); assert.equal(ask('1.1.1.1', ''), 403); assert.equal(ask('1.1.1.1', 'null'), 403); assert.equal(ask('1.1.1.1', undefined, '2000'), 413);
});
test('one visitor is stopped after 40 calls, all together after 600, and flooding does not reset it', () => {
  const answers = Array.from({ length: 45 }, () => ask('2.2.2.2')); assert.equal(answers.filter((a) => a === undefined).length, 40);
  let let_in = 0; for (let i = 0; i < 6000; i++) if (ask(`9.${i >> 8}.${i & 255}.1`) === undefined) let_in++;
  assert.ok(let_in <= 560, String(let_in)); assert.equal(ask('2.2.2.2'), 429);
});
test('every page gets the browser safety rules, and no page runs script written inside it', () => {
  const h = Object.fromEntries(JSON.parse(fs.readFileSync('vercel.json')).headers[0].headers.map((x) => [x.key, x.value])), csp = h['Content-Security-Policy'];
  assert.match(csp, /frame-ancestors 'none'/); assert.match(csp, /base-uri 'none'/); assert.doesNotMatch(/script-src[^;]*/.exec(csp)[0], /unsafe-inline|'unsafe-eval'|\*/);
  for (const f of fs.readdirSync('public').filter((x) => x.endsWith('.html'))) { const t = fs.readFileSync(`public/${f}`, 'utf8'); assert.doesNotMatch(t, /<script(?![^>]*\bsrc=)/, f); assert.doesNotMatch(t, /\son\w+=/, f); }
});
