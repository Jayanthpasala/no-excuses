// The big screen: the pairing service, the passes, and the code that is scanned.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
delete process.env.METER_KEY; delete process.env.VERCEL;
const { passFor, POST, whose } = await import('../api/tv.js');
const { LIFE, make, read, remove, sweep, write } = await import('../api/_rooms.js');
const { qr } = await import('../public/qr.js');
const ask = async (body, ip = '1.1.1.1', origin = 'https://app.test') => { const text = typeof body === 'string' ? body : JSON.stringify(body), res = await POST(new Request('https://app.test/api/tv', { method: 'POST', headers: { origin, host: 'app.test', 'content-length': String(text.length), 'x-forwarded-for': ip }, body: text })); return { status: res.status, ...(await res.json()) }; };

test('a screen and one phone find each other, and each hears only the other', async () => {
  const tv = await ask({ do: 'open' }), t = { code: tv.code, pass: tv.pass };
  assert.match(tv.code, /^[A-HJKMNP-Z2-9]{6}$/);
  assert.equal((await ask({ ...t, do: 'look' })).joined, 0);
  const p = await ask({ do: 'join', code: tv.code.toLowerCase() }), phone = { code: p.code, pass: p.pass };
  assert.equal((await ask({ ...t, do: 'look' })).joined, 1);
  assert.equal((await ask({ ...phone, do: 'offer', offer: 'v=0 hello', n: 5 })).status, 200);
  const seen = await ask({ ...t, do: 'look' }); assert.deepEqual([seen.offer, seen.offered], ['v=0 hello', 5]);
  await ask({ ...t, do: 'answer', answer: 'v=0 back', n: 5 });
  const back = await ask({ ...phone, do: 'look' }); assert.deepEqual([back.answer, back.answered, back.offer, back.state], ['v=0 back', 5, undefined, undefined]);
  await ask({ ...phone, do: 'tell', state: '{"mode":"watch"}', n: 6 }); assert.equal((await ask({ ...t, do: 'look' })).state, '{"mode":"watch"}');
  assert.equal((await ask({ ...t, do: 'shut' })).status, 200); assert.equal((await ask({ ...phone, do: 'look' })).status, 410);
});
test('a second device, a wrong code, a foreign page and a made-up pass are refused', async () => {
  const tv = await ask({ do: 'open' }), t = { code: tv.code, pass: tv.pass }, phone = await ask({ do: 'join', code: tv.code });
  assert.equal((await ask({ do: 'join', code: tv.code })).status, 409);
  assert.equal((await ask({ do: 'join', code: 'ZZZZZZ' })).status, 404); assert.equal((await ask({ do: 'join', code: '../x' })).status, 400);
  assert.equal((await ask({ do: 'open' }, '1.1.1.1', 'https://evil.test')).status, 403);
  assert.equal((await ask({ ...t, pass: `${t.pass.slice(0, -1)}${t.pass.endsWith('A') ? 'B' : 'A'}`, do: 'look' })).status, 401);
  assert.equal((await ask({ ...t, pass: t.pass.replace('tv.', 'phone.'), do: 'look' })).status, 401);
  for (const body of [{ ...t, do: 'offer', offer: 'v=0', n: 1 }, { ...t, do: 'tell', state: '{}', n: 1 }, { ...phone, do: 'answer', answer: 'v=0', n: 1 }, { ...phone, do: 'shut' }, { ...phone, do: 'offer', offer: 'x', n: 1 }, { ...phone, do: 'offer', offer: 'v=0', n: 'x' }, { ...phone, do: 'tell', state: 'x'.repeat(4001), n: 1 }, { ...phone, do: 'tell', state: { a: 1 }, n: 1 }]) assert.equal((await ask(body)).status, 400, JSON.stringify(body).slice(0, 90));
  assert.equal((await ask('x'.repeat(13_000))).status, 413); assert.equal((await ask('nothing')).status, 400); assert.equal((await ask('null')).status, 400);
});
test('a pass is good for its own screen, its own side and three hours', () => {
  const at = Date.now(), pass = passFor('tv', 'ABC234', at);
  assert.deepEqual(whose(pass, 'ABC234'), { who: 'tv', at }); assert.equal(whose(pass, 'ABC235'), null); assert.equal(whose(pass, 'ABC234', at + LIFE + 1), null); assert.equal(whose('', 'ABC234'), null);
});
test('codes cannot be guessed: ten tries, then a pause', async () => {
  const all = []; for (let i = 0; i < 12; i++) all.push((await ask({ do: 'join', code: 'QQQQQQ' }, '7.7.7.7')).status);
  assert.deepEqual(all, [...Array(10).fill(404), 429, 429]);
});
test('old rooms are swept up, and a used code is not given twice', async () => {
  await make('OLD222', { at: 5, joined: 0 }); assert.equal(await make('OLD222', { at: 6, joined: 0 }), false);
  await sweep(10); assert.equal(await read('OLD222'), null); assert.equal(await write('OLD222', { state: 'x' }), null); await remove('OLD222');
});
test('on the web the notes go only to the hidden address, and an error never shows it', async () => {
  const keep = { ...process.env }, real = globalThis.fetch, seen = []; Object.assign(process.env, { METER_KEY: 'secret-key', FIREBASE_PROJECT: 'p' });
  globalThis.fetch = async (url, { method, body }) => { seen.push([method, url.replace(/^.*documents\//, ''), body && JSON.parse(body)]); return Response.json({ fields: { at: { integerValue: '7' }, state: { stringValue: 'hi' } } }); };
  try {
    assert.equal(await make('ABC234', { at: 7, joined: 0 }), true); assert.deepEqual(await write('ABC234', { state: 'hi', told: 1 }), { at: 7, state: 'hi' });
    assert.deepEqual(seen.map((x) => x.slice(0, 2)), [['POST', 'screens/secret-key/rooms?documentId=ABC234'], ['PATCH', 'screens/secret-key/rooms/ABC234?currentDocument.exists=true&updateMask.fieldPaths=state&updateMask.fieldPaths=told']]);
    globalThis.fetch = async () => new Response('', { status: 403 }); await assert.rejects(read('ABC234'), (e) => e.message === 'rooms 403');
    globalThis.fetch = async () => new Response('', { status: 404 }); assert.equal(await write('ABC234', { told: 1 }), null);
  } finally { globalThis.fetch = real; process.env = keep; }
});
test('the code to scan has the right size, corners and quiet lines', () => {
  const g = qr('https://no-excuses-green.vercel.app/pair#ABC234'); assert.equal(g.length, 33); assert.ok(g.every((r) => r.length === 33));
  for (const [r, c] of [[0, 0], [0, 26], [26, 0]]) { assert.ok(g[r][c] && g[r + 3][c + 3] && g[r + 6][c + 6]); assert.ok(!g[r + 1][c + 1]); }
  assert.equal(qr('x'.repeat(84)).length, 37); assert.throws(() => qr('x'.repeat(85)));
});
test('following along: the count comes from the figure, then rest, then the next one, and nothing is judged', async () => {
  const { about, follow, SETS } = await import('../public/solo.js'), { moves } = JSON.parse(fs.readFileSync('public/moves.json')), by = Object.fromEntries(moves.map((m) => [m.id, m]));
  for (const { ids } of SETS) for (const id of ids) { assert.ok(by[id], id); assert.deepEqual([by[id].gear, by[id].anyGear], [[], []], id); assert.ok(fs.existsSync(`public/moves/man_${id}_a.mv`)); for (const l of ['te-IN', 'hi-IN', 'en-IN']) assert.ok(fs.existsSync(`public/voice/${l}/name_${id}-0.mp3`), `${l} ${id}`); }
  assert.equal(about(['squat'], by), '10 times'); assert.match(about(SETS[0].ids, by), /^5 exercises, about \d minutes$/);
  let now = 0, shown = null, turn = 0, runs = false; const said = [];
  const figure = { run: (on) => { runs = on; }, restart: (on) => { turn = 0; runs = on; }, turns: () => turn };
  const f = follow({ ids: ['squat', 'plank'], by, lang: 'en-IN', clock: () => now, figure: () => figure, words: (k) => ({ start: 'Ready! Let’s go!' })[k] ?? k, play: (l) => said.push(...l.map((x) => x.key)), tell: (s) => { shown = s; } });
  const go = (s) => { for (let i = 0; i < s * 10; i++) { now += 100; if (runs) turn += 0.1 / 3; f.step(); } };
  assert.equal(shown.text, 'Squat. Ready! Let’s go!'); go(3); assert.deepEqual([shown.n, runs], [0, false]);
  go(8); assert.equal(shown.n, 2); f.press('pause'); const kept = shown.n; go(20); assert.deepEqual([shown.n, shown.paused], [kept, true]); f.press('pause');
  go(26); assert.equal(shown.mode, 'rest'); assert.equal(shown.id, 'plank'); assert.ok(said.includes('10') && said.includes('done') && said.includes('rest')); assert.equal(said.filter((k) => k === 'start').length, 1);
  go(24); assert.equal(shown.mode, 'solo'); go(40); assert.equal(shown.mode, 'result'); assert.equal(shown.score, 'All done'); assert.deepEqual(shown.list, [['Squat', '10'], ['Plank', '30 seconds']]); assert.equal(said.at(-1), 'all_done');
  assert.ok(!said.some((k) => /lower|higher|nobody|step_back|chest|hips/.test(k)));
  const g = follow({ ids: ['squat', 'plank'], by, lang: 'en-IN', clock: () => now, figure: () => null, words: (k) => k, play() {}, tell: (s) => { shown = s; } }); g.press('skip'); assert.equal(shown.mode, 'rest'); g.press('skip'); assert.equal(shown.id, 'plank'); g.press('stop'); assert.equal(shown.score, 'Stopped');
});
test('the TV page keeps to what older TV browsers know', () => {
  const js = fs.readFileSync('public/tv.js', 'utf8'), css = fs.readFileSync('public/tv.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotThrow(() => new Function(js.replace(/^import .*$/gm, '')), 'no await outside a function'); assert.doesNotMatch(js, /\.at\(|hasOwn|structuredClone|findLast|replaceAll/); assert.doesNotMatch(css, /\binset:|aspect-ratio|dvh|:has\(/);
});
