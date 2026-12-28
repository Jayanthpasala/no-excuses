// Trying the app without a login: the example week is whole, never mixes with a real one, and spends only its own small part of the money.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { pay } from '../api/_meter.js';
import { SAMPLE } from '../api/report.js';
import { person, placeOf } from '../api/_who.js';
import { todays } from '../public/agent.js';
import { addDays, load } from '../public/habits.js';
import { eaten, excuses, food, health, latest, onDay } from '../public/keep.js';
import { nextThing, weekOf } from '../public/next.js';
import { leftOn, loadPlan, weekdayOf } from '../public/plan.js';
import { fill } from '../public/tour.js';
const { moves } = JSON.parse(fs.readFileSync('public/moves.json'));
const phone = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m }; };

test('on every day of the week and at every hour the example has something to do and something done', () => {
  for (let n = 0; n < 7; n++) for (const hour of [0, 6, 9, 15, 21]) {
    const today = addDays('2026-12-28', n), s = phone(); fill({ today, hour, moves }, s);
    const plan = loadPlan(today, s), all = { today, hour, book: load(s), plan, moves, food: food.load(s), health: health.load(s), need: 48, excuses: excuses.load(s) };
    assert.ok(leftOn(plan, today, moves).length > 2, today);
    assert.equal(onDay(all.health, 'sleep', today), 7); assert.equal(latest(all.health, 'weight').value, 58);
    assert.ok(eaten(all.food, today).protein > 0); assert.equal(todays(today, s).length, 1); assert.ok(todays(today, s)[0].rows.length >= 3);
    if (hour > 4 && hour < 22) assert.equal(nextThing(all).type, 'exercise');
    const w = weekOf(all, addDays(today, -7 - weekdayOf(today))); assert.ok(w.done >= 2 && w.kept > 10, `${today} ${w.done} ${w.kept}`);
    assert.ok([...s.m.keys()].every((k) => !k.endsWith('.broken')));
  }
});
const ask = (headers, more) => person(new Request('https://app.test/api/talk', { method: 'POST', headers }), more);
test('a guest is let in under their address, but not to a recorded voice, and an old login never becomes a guest', async () => {
  const keep = { ...process.env }; Object.assign(process.env, { FIREBASE_PROJECT: 'p', VERCEL: '1' });
  try {
    assert.deepEqual(await ask({ 'x-guest': '1', 'x-forwarded-for': '1.2.3.4' }), { id: 'guest 1.2.3.4', guest: true });
    assert.equal((await ask({ 'x-guest': '1', 'x-forwarded-for': '1.2.3.4' }, { members: true })).no.status, 401);
    assert.equal((await ask({ 'x-guest': '1' })).no.status, 401);
    assert.equal((await ask({ 'x-forwarded-for': '1.2.3.4' })).no.status, 401);
    assert.equal((await ask({ 'x-guest': '1', 'x-forwarded-for': '1.2.3.4', authorization: 'Bearer a.b.c' })).no.status, 401);
  } finally { process.env = keep; }
});
test('changing the end of an IPv6 address does not make a new guest', () => {
  assert.equal(placeOf('2409:4072:1:2:aaaa::1'), placeOf('2409:4072:1:2:bbbb:1:2:3')); assert.equal(placeOf('2409:4072::1'), '2409:4072:0:0'); assert.equal(placeOf('::ffff:1.2.3.4'), '1.2.3.4');
  assert.notEqual(placeOf('2409:4072:1:2::1'), placeOf('2409:4072:1:3::1')); assert.equal(placeOf(''), null);
});
test('guests get a small part each and 40% together; the rest stays for people with a login', async () => {
  const keep = { ...process.env }, real = globalThis.fetch, count = {}; Object.assign(process.env, { METER_KEY: 'k2', FIREBASE_PROJECT: 'p', DAILY_RUPEES: '100' });
  globalThis.fetch = async (_, { body }) => Response.json({ writeResults: JSON.parse(body).writes.map(({ transform: { document, fieldTransforms: [f] } }) => { const k = document.split('/').pop(); return { transformResults: [{ integerValue: String(count[k] = (count[k] ?? 0) + Number(f.increment.integerValue)) }] }; }) });
  try {
    assert.equal(await pay('guest a', 826), undefined); assert.equal(await pay('guest a', 300), undefined); // one call and a few answers
    const no = await pay('guest a', 300); assert.equal(no.status, 429); assert.match((await no.json()).error, /Log in/);
    let let_in = 0; for (let i = 0; i < 20; i++) if (!(await pay(`guest n${i}`, 1000))) let_in++;
    assert.equal(let_in, 2); // 1126 + 2 x 1000 is under 4000, the next one is over
    assert.equal(await pay('person1', 1000), undefined);
    assert.ok(count[Object.keys(count).find((k) => k.length === 10)] <= 4000 + 1000);
  } finally { globalThis.fetch = real; process.env = keep; }
});
test('the only lab report read without a login is the made-up one', () => {
  assert.equal(createHash('sha256').update(fs.readFileSync('public/sample-report.png')).digest('hex'), SAMPLE);
  const t = fs.readFileSync('api/report.js', 'utf8'), at = (x) => t.indexOf(x, t.indexOf('async function POST')); assert.ok(at('who.guest') > 0 && at('who.guest') < at('pay(who.id'));
});
test('the example never reaches the database, and a login empties it', () => {
  const t = fs.readFileSync('public/cloud.js', 'utf8');
  assert.match(t, /async function sync\(\) \{\s+if \(!account\(\) \|\| guest\(\)/); assert.match(t, /before\.uid !== user\.uid\) clear\(\)/);
});
