// The parts that cost money answer people who logged in with Google, and for a small part of the day's money people who are only trying the app.
// The phone sends the short-lived pass Google's Firebase gave it. We check Google's signature, that it was made for this app, and that it is still good.
import { createPublicKey, verify } from 'node:crypto';
import { fail } from './_sarvam.js';

const KEYS = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let keys = {}, until = 0, asked = 0;
async function keyFor(kid) {
  // Google changes its keys now and then. An unknown one is looked up again, but not more than once a minute.
  if (Date.now() > until || (!Object.hasOwn(keys, kid) && Date.now() - asked > 60_000)) {
    asked = Date.now();
    const res = await fetch(KEYS, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`login keys ${res.status}`);
    keys = Object.fromEntries((await res.json()).keys.map((k) => [k.kid, createPublicKey({ key: k, format: 'jwk' })]));
    until = Date.now() + 1000 * Math.min(21_600, Number(/max-age=(\d+)/.exec(res.headers.get('cache-control'))?.[1]) || 3600);
  }
  return Object.hasOwn(keys, kid) ? keys[kid] : null;
}

const part = (s) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));
// Returns the person's id, or null when the pass is not good. "find" is swapped in the tests.
export async function check(pass, project, { find = keyFor, now = Date.now() / 1000, test = false } = {}) {
  const [head, body, sign, more] = String(pass).split('.');
  if (!head || !body || sign === undefined || more !== undefined || pass.length > 5000) return null;
  let h, b;
  try { [h, b] = [part(head), part(body)]; } catch { return null; }
  if (!h || !b) return null;
  if (!(test && h.alg === 'none')) { // the practice database on a developer's computer does not sign
    if (h.alg !== 'RS256' || typeof h.kid !== 'string') return null;
    const key = await find(h.kid);
    if (!key || !verify('RSA-SHA256', Buffer.from(`${head}.${body}`), key, Buffer.from(sign, 'base64url'))) return null;
  }
  const good = b.aud === project && b.iss === `https://securetoken.google.com/${project}` && b.exp > now && b.iat <= now + 300 && b.auth_time <= now + 300
    && b.firebase?.sign_in_provider === 'google.com' && typeof b.sub === 'string' && b.sub.length > 0 && b.sub.length <= 128;
  return good ? b.sub : null;
}

// Someone trying the app without a login is known only by their internet address, which our web host fills in, so the page cannot make one up.
// It is never kept: _meter.js turns it into a code that changes every day. A home's newer kind of address (IPv6) changes at the end, so only its first half counts.
export function placeOf(ip) {
  if (!ip) return null;
  if (!ip.includes(':') || /^::ffff:[\d.]+$/i.test(ip)) return ip.replace(/^.*:/, '');
  const [front, back] = ip.toLowerCase().split('::'), a = front ? front.split(':') : [], b = back ? back.split(':') : [];
  return [...a, ...(back === undefined ? [] : Array(Math.max(0, 8 - a.length - b.length)).fill('0')), ...b].slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':');
}
const LOGIN = 'This part needs a login. Continue with Google first.';

// Returns { id } for a logged-in person, { id, guest } for someone trying the app, or { no } with the refusal. members: only people with a login.
export async function person(request, { members = false } = {}) {
  const { FIREBASE_PROJECT: project, FIREBASE_EMULATOR: emulator, VERCEL: web } = process.env;
  if (!project) return web ? { no: fail(503, 'Login is not set up on this copy of the app.') } : { id: 'local' }; // your own computer, without Firebase
  if (request.headers.get('x-guest') === '1' && !request.headers.has('authorization')) {
    const place = placeOf(request.headers.get('x-forwarded-for')?.split(',')[0].trim());
    return members || !place ? { no: fail(401, LOGIN) } : { id: `guest ${place}`, guest: true };
  }
  try {
    const id = await check(/^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '')?.[1] ?? '', project, { test: !!emulator && !web });
    return id ? { id } : { no: fail(401, 'Please log in again. Open your account from Home.') };
  } catch (error) {
    console.error(error.message);
    return { no: fail(503, 'The coach is not free just now. Try again in a minute.') };
  }
}
