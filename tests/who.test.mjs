import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generateKeyPairSync, sign } from 'node:crypto';
import { check } from '../api/_who.js';
const ours = generateKeyPairSync('rsa', { modulusLength: 2048 }), theirs = generateKeyPairSync('rsa', { modulusLength: 2048 }), now = 1_800_000_000, P = 'our-app';
const good = { iss: `https://securetoken.google.com/${P}`, aud: P, sub: 'person1', iat: now - 60, auth_time: now - 60, exp: now + 3000, firebase: { sign_in_provider: 'google.com' } };
const b64 = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
const pass = (body = {}, { head = {}, key = ours.privateKey } = {}) => { const t = `${b64({ alg: 'RS256', kid: 'k1', ...head })}.${b64({ ...good, ...body })}`; return `${t}.${sign('RSA-SHA256', Buffer.from(t), key).toString('base64url')}`; };
const ask = (p, more) => check(p, P, { find: async (kid) => (kid === 'k1' ? ours.publicKey : null), now, ...more });
test('a real pass from Google is let in', async () => assert.equal(await ask(pass()), 'person1'));
test('false, old, borrowed and changed passes are refused', async () => {
  const [h, , s] = pass().split('.');
  const bad = { empty: '', junk: 'a.b.c', 'signed by someone else': pass({}, { key: theirs.privateKey }), 'no signature': `${b64({ alg: 'none' })}.${b64(good)}.`, 'changed inside': `${h}.${b64({ ...good, sub: 'person2' })}.${s}`, 'too old': pass({ exp: now - 1 }), 'for another app': pass({ aud: 'other' }), 'from someone else': pass({ iss: 'https://evil.test/our-app' }), 'from the future': pass({ iat: now + 9999 }), 'without a person': pass({ sub: '' }), 'not by Google login': pass({ firebase: { sign_in_provider: 'anonymous' } }), 'unknown key': pass({}, { head: { kid: 'k2' } }), 'other way of signing': pass({}, { head: { alg: 'HS256' } }) };
  for (const [name, p] of Object.entries(bad)) assert.equal(await ask(p), null, name);
});
test('every service that costs money asks who it is before it spends', () => {
  for (const f of ['talk', 'photo', 'report', 'week', 'call']) { const t = fs.readFileSync(`api/${f}.js`, 'utf8'), at = (x) => { const i = t.indexOf(x, t.indexOf('async function POST')); assert.ok(i > 0, `${f}: ${x}`); return i; }; assert.ok(at('guard(') < at('person(request)') && at('person(request)') < at('pay(who.id')); }
});
test('every page of the app has the gate, before anything else runs', () => {
  const open = ['welcome.html', 'tour.html', 'privacy.html', 'terms.html', 'credits.html', 'test.html', '404.html'];
  assert.ok(!fs.readFileSync('public/404.html', 'utf8').includes('<script'), 'the page for wrong addresses only shows words');
  for (const f of fs.readdirSync('public').filter((x) => x.endsWith('.html') && !open.includes(x))) { const t = fs.readFileSync(`public/${f}`, 'utf8'); assert.ok(t.indexOf('<script src="/gate.js"') > 0 && t.indexOf('/gate.js') < t.indexOf('type="module"'), f); }
});
