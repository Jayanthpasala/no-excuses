import assert from 'node:assert/strict';
import { test } from 'node:test';
import { POST, readWords } from '../api/note.js';

test('only clean habit names go along', () => {
  assert.deepEqual(readWords('["Water","Water","Read <b>10</b> pages","  ",5,null,"నీళ్ళు"]'), [{ word: 'Water' }, { word: 'Read b 10 b pages' }, { word: 'నీళ్ళు' }]);
  assert.deepEqual(readWords('not json'), []);
  assert.deepEqual(readWords('{"a":1}'), []);
  assert.deepEqual(readWords(null), []);
  assert.equal(readWords(JSON.stringify(Array.from({ length: 90 }, (_, i) => `habit ${i} ${'x'.repeat(90)}`))).length, 20);
});
test('a note needs a page, a language and a sound that fits', async () => {
  const ask = async (more, headers = { origin: 'http://localhost', host: 'localhost' }) => { const form = new FormData(); for (const [k, v] of Object.entries(more)) form.append(k, v); return (await POST(new Request('http://localhost/api/note', { method: 'POST', body: form, headers }))).status; };
  const audio = new Blob([new Uint8Array(50_000)]);
  assert.equal(await ask({ lang: 'en-IN', audio }, {}), 403);
  assert.equal(await ask({ lang: 'xx', audio }), 400);
  assert.equal(await ask({ lang: 'toString', audio }), 400);
  assert.equal(await ask({ lang: 'en-IN' }), 400);
  assert.equal(await ask({ lang: 'en-IN', audio: 'text' }), 400);
  assert.equal(await ask({ lang: 'en-IN', audio: new Blob([new Uint8Array(945_000)]) }), 413);
});
