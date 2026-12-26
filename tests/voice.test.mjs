import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alike, match, passFor, saidYes, seconds, tidyClip, voiceOf, YES } from '../api/_voice.js';
import { LINES, NUMBERS, POST } from '../api/voice.js';
import fs from 'node:fs';

const wav = (secs, rate = 16_000) => { const b = Buffer.alloc(44 + secs * rate * 2); b.write('RIFF', 0); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(b.length - 44, 40); return b; };
const heard = (...words) => words.map((text, i) => ({ text, start: i * 0.4, end: i * 0.4 + 0.3 }));

test('a voice needs the spoken yes', () => {
  for (const [lang, text] of Object.entries(YES)) { assert.ok(saidYes(text, lang)); assert.ok(!saidYes('hello, this is somebody talking about cricket and the weather in Delhi', lang)); assert.ok(!saidYes('', lang)); }
  assert.ok(saidYes(YES['en-IN'].replace('eighteen', '18').toLowerCase(), 'en-IN'), 'numbers may be heard as figures');
  assert.ok(alike('abc', 'xyz') < 0.1);
});
test('the page shows the very words the server checks', () => { const page = fs.readFileSync('public/voice.js', 'utf8'); for (const text of Object.values(YES)) assert.ok(page.includes(text)); });
test('the pass belongs to one recording and one person', async () => {
  const bytes = wav(8), pass = passFor(bytes, 'me'), other = wav(9);
  assert.ok(Buffer.isBuffer(await voiceOf(new Blob([bytes]), pass, 'me')));
  assert.equal(await voiceOf(new Blob([bytes]), pass, 'you'), false);
  assert.equal(await voiceOf(new Blob([other]), pass, 'me'), false);
  assert.equal(await voiceOf(new Blob([bytes]), '', 'me'), false);
  assert.ok(!(await voiceOf(null, null, 'me')));
});
test('only a plain recording is accepted', () => { assert.equal(seconds(wav(8)), 8); assert.ok(!seconds(wav(8, 44_100))); assert.ok(!seconds(Buffer.from('not a sound'))); });
test('words after the line are cut off', () => {
  assert.equal(match(heard('Bend', 'your', 'elbows', 'more.', 'Kick', 'in', 'totitoni.'), 'Bend your elbows more!').upto, 3);
  assert.equal(match(heard('7', 'Mod', 'Oskur'), 'Seven!', NUMBERS['en-IN']).upto, 0);
  assert.equal(match(heard('7'), 'Seven!', NUMBERS['en-IN']).like, 1);
  assert.ok(match(heard('Bench.'), 'Bench press!').like < 0.85);
  assert.equal(match([], 'Seven!').upto, -1);
  const s = new Float32Array(24_000 * 2).map((_, i) => ((i > 4_800 && i < 14_400) || i > 24_000 ? Math.sin(i / 10) * 0.3 : 0)), cut = tidyClip(s, 0.6, 1);
  assert.ok(cut.length > 9_000 && cut.length < 12_000, String(cut.length));
  assert.ok(Math.max(...cut) <= 1);
  assert.equal(tidyClip(new Float32Array(24_000), 0.5), null);
});
test('every language knows its numbers and every line', () => {
  for (const lang of Object.keys(YES)) { assert.equal(new Set(Object.values(NUMBERS[lang])).size, 20); assert.equal(Object.keys(NUMBERS[lang]).length, 20); assert.deepEqual(Object.keys(LINES[lang]), Object.keys(LINES['en-IN'])); }
});
test('the service refuses strangers, wrong passes and other words', async () => {
  const ask = async (more) => { const form = new FormData(); for (const [k, v] of Object.entries(more)) form.append(k, v); const r = await POST(new Request('http://localhost/api/voice', { method: 'POST', body: form, headers: { 'content-length': '300000', origin: 'http://localhost', host: 'localhost' } })); return r.status; };
  const voice = new Blob([wav(8)]);
  assert.equal(await ask({ voice, pass: 'x', lang: 'en-IN', keys: '["1:0"]' }), 403);
  assert.equal(await ask({ step: 'yes', voice: new Blob([wav(3)]), lang: 'en-IN' }), 400);
  assert.equal(await ask({ step: 'yes', voice: new Blob([wav(16)]), lang: 'en-IN' }), 400);
  assert.equal(await ask({ step: 'yes', voice, lang: 'toString' }), 400);
});
