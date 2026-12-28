import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { lineOf, linkOf, MINUTES, POST } from '../api/call.js';
import { PRICE } from '../api/_meter.js';
// the page's own part, with the three things it takes from the browser left out
const code = fs.readFileSync('public/call.js', 'utf8').replace(/^import .*$/gm, '').replace('const plain', "const amount = (n, unit) => `${n} ${unit}`;\nconst plain");
const { addWords, agreedIn, notesFor, toldIn } = await import(`data:text/javascript,${encodeURIComponent(code)}`);
const talk = (...said) => said.reduce((lines, [who, text, answered]) => addWords(lines, who, text, answered), []);

test('a sentence that grows takes the place of its shorter self and of the answer that was cut off', () => {
  assert.deepEqual(talk(['person', 'I had 2 idlis.'], ['coach', 'Nice!'], ['person', 'I had 2 idlis and I drank.'], ['person', 'I had 2 idlis and I drank 3 glasses of water.'], ['coach', 'Good.']), [{ who: 'person', said: 'I had 2 idlis and I drank 3 glasses of water.' }, { who: 'coach', said: 'Good.' }]);
  assert.equal(talk(['person', 'I had had 2 idlis.'], ['person', 'I had 2 idlis and I drank 3 glasses of water.']).length, 1);
  assert.equal(talk(['person', 'నేను 2 ఇడ్లీలు తిన్నాను.'], ['person', 'నేను 2 ఇడ్లీలు తిన్నాను, 3 గ్లాసుల నీళ్ళు తాగాను.']).length, 1);
});
test('a new sentence after a real answer never swallows the one before', () => {
  assert.equal(toldIn(talk(['person', 'I ate two idlis.'], ['coach', 'Nice, two idlis.'], ['person', 'I ate two dosas', true])), 'I ate two idlis. I ate two dosas.');
  assert.deepEqual(talk(['person', '  '], ['coach', '']), []);
});
test('what goes on to be written down fits, and ends at a whole sentence', () => {
  const long = Array.from({ length: 60 }, (_, i) => ({ who: 'person', said: `I did thing number ${i}` })), told = toldIn(long);
  assert.ok(told.length <= 800 && told.endsWith('.'));
});
test('the coach gets facts, never who the person is', () => {
  const notes = notesFor({ now: 'It is morning.', habits: [{ id: 'h1', name: 'Water', amount: 8, unit: 'glass' }], meals: [{ meal: 'Lunch', foods: ['rice', 'dal'] }], excuses: [{ day: '2026-12-27', said: 'tired' }] });
  assert.match(notes, /Water \(8 glass\).*rice, dal for lunch.*tired.*Exercises you may offer/); assert.doesNotMatch(notes, /h1|undefined/);
});
test('the line leads to Sarvam only, and names nobody', () => {
  const line = new URL(lineOf('wss://apps.sarvam.ai/api/token/abc'));
  assert.equal(line.searchParams.get('user_identifier'), 'caller'); assert.equal(line.searchParams.get('interaction_type'), 'call');
  for (const bad of ['wss://evil.test/x', 'ws://apps.sarvam.ai/x', 'https://apps.sarvam.ai/x', 'wss://apps.sarvam.ai.evil.test/x', 'junk']) assert.throws(() => lineOf(bad));
  assert.equal(linkOf('a/b'), null); assert.equal(linkOf(), null); assert.match(linkOf('o/w/a'), /orgs\/o\/workspaces\/w\/apps\/a\/url/);
});
test('the key stays on the server, the whole call is counted before it starts, and the page may reach only that line', async () => {
  const keep = { ...process.env }, real = globalThis.fetch, seen = [];
  const ask = (body, headers = { origin: 'http://localhost', host: 'localhost' }) => POST(new Request('http://localhost/api/call', { method: 'POST', body: JSON.stringify(body), headers }));
  try {
    delete process.env.VOICE_AGENTS_KEY; delete process.env.FIREBASE_PROJECT; delete process.env.METER_KEY; delete process.env.VERCEL;
    assert.equal((await ask({ lang: 'en-IN' }, {})).status, 403); assert.equal((await ask({ lang: 'toString' })).status, 400); assert.equal((await ask({ lang: 'en-IN' })).status, 503);
    Object.assign(process.env, { VOICE_AGENT: 'o/w/a', VOICE_AGENTS_KEY: 'very-private' });
    globalThis.fetch = async (url, { headers }) => { seen.push(url, headers['x-api-key']); return Response.json({ url: 'wss://apps.sarvam.ai/t/1', reference_id: 'r' }); };
    const answer = await (await ask({ lang: 'te-IN' })).text();
    assert.doesNotMatch(answer, /very-private/); assert.match(answer, /"language":"Telugu","seconds":120/); assert.equal(seen[1], 'very-private');
  } finally { globalThis.fetch = real; process.env = keep; }
  assert.equal(MINUTES, 2); assert.ok(PRICE.call >= 413); assert.match(fs.readFileSync('api/call.js', 'utf8'), /PRICE\.call \* MINUTES/);
  assert.match(fs.readFileSync('vercel.json', 'utf8'), /connect-src 'self' wss:\/\/apps\.sarvam\.ai https/);
});
test('the exercise both agreed on is found, also in other letters', () => {
  const coach = (...said) => agreedIn(said.map((x) => ({ who: 'coach', said: x })));
  assert.deepEqual(coach('Ten squats? Or 8 chair squats?', 'Deal: 5 chair squats. Go!'), { id: 'chair_squat', count: 5 });
  assert.deepEqual(coach('बस 10 स्क्वाट्स। चलो!'), { id: 'squat', count: 10 });
  assert.deepEqual(coach('ఒక నిమిషం మార్చ్ చేయి.'), { id: 'march', count: 0 });
  assert.deepEqual(coach('Do ten wall push-ups.', 'Well done, bye.'), { id: 'wall_push_up', count: 10 });
  assert.deepEqual(coach('दस स्क्वाट करो।', 'काफी अच्छा!'), { id: 'squat', count: 10 });
  assert.equal(coach('Sleep well.'), null);
});
