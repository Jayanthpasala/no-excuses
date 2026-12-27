import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { codeOf, pay } from '../api/_meter.js';
import { jot } from '../api/_sarvam.js';
import { firstPages, MAX_PAGES } from '../api/report.js';
test('only the first pages of a long PDF go on', async () => {
  const long = await PDFDocument.create(); for (let i = 0; i < 40; i++) long.addPage([200, 200]);
  const { pages, bytes } = await firstPages(await long.save());
  assert.equal(pages, MAX_PAGES); assert.equal((await PDFDocument.load(bytes)).getPageCount(), MAX_PAGES);
  await assert.rejects(firstPages(new Uint8Array(900).fill(65)));
});
test('a person is counted under a code that changes every day, never their account id', () => {
  const code = codeOf('person1', '2026-12-26', 'k');
  assert.match(code, /^[0-9a-f]{20}$/); assert.notEqual(code, codeOf('person1', '2026-12-27', 'k')); assert.notEqual(code, codeOf('person2', '2026-12-26', 'k'));
});
test('on the web, nothing is spent when the daily limit is not set up', async () => {
  const { VERCEL, METER_KEY } = process.env, log = console.error; delete process.env.METER_KEY; delete process.env.VERCEL; console.error = () => {};
  assert.equal(await pay('person1', 10), undefined);
  process.env.VERCEL = '1'; assert.equal((await pay('person1', 10)).status, 503);
  console.error = log; delete process.env.VERCEL; if (VERCEL) process.env.VERCEL = VERCEL; if (METER_KEY) process.env.METER_KEY = METER_KEY;
});
test('someone over their own share adds nothing to the count for everyone', async () => {
  const keep = { ...process.env }, real = globalThis.fetch, count = {};
  Object.assign(process.env, { METER_KEY: 'k', FIREBASE_PROJECT: 'p', DAILY_RUPEES: '10' });
  globalThis.fetch = async (_, { body }) => Response.json({ writeResults: JSON.parse(body).writes.map(({ transform: { document, fieldTransforms: [f] } }) => { const k = document.split('/').pop(); return { transformResults: [{ integerValue: String(count[k] = (count[k] ?? 0) + Number(f.increment.integerValue)) }] }; }) });
  try {
    const answers = []; for (let i = 0; i < 30; i++) answers.push((await pay('greedy', 100))?.status);
    assert.deepEqual(answers.slice(0, 4), [undefined, undefined, undefined, 429]); assert.ok(answers.slice(3).every((s) => s === 429));
    assert.equal(count[Object.keys(count).find((k) => k.length === 10)], 300); // rupees 3 of 10: the others can go on
    assert.equal(await pay('someone else', 100), undefined);
  } finally { globalThis.fetch = real; process.env = keep; }
});
test('our own log never quotes what a person said or sent', () => {
  const real = console.error, lines = []; console.error = (...a) => lines.push(a.join(' '));
  try { JSON.parse('my private words'); } catch (error) { jot(error); } console.error = real;
  assert.equal(lines.length, 1); assert.doesNotMatch(lines[0], /private/);
});
test('no page links to an address that ends in .html', () => {
  for (const f of fs.readdirSync('public').filter((x) => /\.(html|js)$/.test(x) && !x.startsWith('test.'))) assert.doesNotMatch(fs.readFileSync(`public/${f}`, 'utf8'), /["'`(]\/[a-z]*\.html/, f);
});
