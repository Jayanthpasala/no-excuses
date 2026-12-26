import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import { codeOf, pay } from '../api/_meter.js';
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
