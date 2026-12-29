// Links a big screen (public/tv.js) with the phone or laptop whose camera watches (public/screen.js).
// They swap one greeting each through here and then talk directly. Only when that is not possible do the count and the coach's words go through here. No picture and no body points ever do.
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { LIFE, make, read, remove, sweep, write } from './_rooms.js';
import { fail, guard, jot } from './_sarvam.js';

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', CODE = new RegExp(`^[${LETTERS}]{6}$`); // without 0, 1, I, L and O, which look alike
const GONE = 'That screen is closed. Get a new code on it.', spare = randomBytes(32).toString('hex');
const sign = (who, code, at) => createHmac('sha256', process.env.METER_KEY || spare).update(`screen ${who} ${code} ${at}`).digest('base64url').slice(0, 24);
export const passFor = (who, code, at) => `${who}.${at}.${sign(who, code, at)}`;
// Whose pass this is: 'tv', 'phone', or nothing.
export function whose(pass, code, now = Date.now()) {
  const [, who, at, mark] = /^(tv|phone)\.(\d{13})\.([\w-]{24})$/.exec(pass) ?? [];
  if (!who || now - at > LIFE || at - now > 60_000) return null;
  return timingSafeEqual(Buffer.from(mark), Buffer.from(sign(who, code, at))) ? { who, at: Number(at) } : null;
}

// Its own limits: a screen asks often, but never costs Sarvam credits. Codes cannot be guessed at ten tries in ten minutes.
const MOST = { open: 15, join: 10, other: 1800 }, DAY = 24_000, seen = new Map();
let day = '', all = 0;
function tooMuch(request, kind) {
  const now = Date.now(), date = new Date(now).toISOString().slice(0, 10), name = `${kind} ${request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local'}`;
  if (date !== day) { day = date; all = 0; }
  let count = seen.get(name);
  if (!count || now - count.from > 600_000) { seen.delete(name); seen.set(name, (count = { from: now, n: 0 })); if (seen.size > 5000) seen.delete(seen.keys().next().value); }
  return ++count.n > MOST[kind] || ++all > DAY;
}
const note = (x, most) => typeof x === 'string' && x.length <= most, greeting = (x) => note(x, 7000) && x.startsWith('v=0'), number = (x) => Number.isSafeInteger(x) && x >= 0;

export async function POST(request) {
  const no = guard(request, 12_000, 0);
  if (no) return no;
  let ask;
  try { const words = await request.text(); if (words.length > 12_000) return fail(413, 'That is too big to send.'); ask = JSON.parse(words); } catch { /* handled below */ }
  if (!ask || typeof ask !== 'object') return fail(400, 'That did not arrive in one piece.');
  const kind = ['open', 'join'].includes(ask.do) ? ask.do : 'other';
  if (tooMuch(request, kind)) return fail(429, 'That is a lot of screens for now. Try again in 10 minutes.');
  try {
    if (kind === 'open') {
      sweep(Date.now() - LIFE).catch((error) => jot(error, 'sweep'));
      for (let go = 0; go < 4; go++) {
        const code = Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join(''), at = Date.now();
        if (await make(code, { at, joined: 0 })) return Response.json({ code, pass: passFor('tv', code, at) });
      }
      throw new Error('no free code');
    }
    const code = String(ask.code ?? '').toUpperCase();
    if (!CODE.test(code)) return fail(400, 'The code has 6 letters and numbers.');
    if (kind === 'join') {
      const room = await read(code);
      if (!room || Date.now() - room.at > LIFE) return fail(404, 'No screen shows that code. Check it and try again.');
      if (room.joined) return fail(409, 'Another device is already the camera for that screen. Get a new code on the screen.');
      await write(code, { joined: 1 });
      return Response.json({ code, pass: passFor('phone', code, room.at), until: room.at + LIFE });
    }
    const me = whose(String(ask.pass ?? ''), code);
    if (!me) return fail(401, GONE);
    if (me.who === 'tv' && ask.do === 'shut') { await remove(code); return Response.json({}); }
    let room;
    if (ask.do === 'look') room = await read(code);
    else if (me.who === 'tv' && ask.do === 'answer' && greeting(ask.answer) && number(ask.n)) room = await write(code, { answer: ask.answer, answered: ask.n });
    else if (me.who === 'phone' && ask.do === 'offer' && greeting(ask.offer) && number(ask.n)) room = await write(code, { offer: ask.offer, offered: ask.n });
    else if (me.who === 'phone' && ask.do === 'tell' && note(ask.state, 4000) && number(ask.n)) room = await write(code, { state: ask.state, told: ask.n });
    else return fail(400, 'That did not arrive in one piece.');
    if (!room || room.at !== me.at) return fail(410, GONE);
    return Response.json(me.who === 'phone' ? { answer: room.answer, answered: room.answered } : { joined: room.joined, offer: room.offer, offered: room.offered, state: room.state, told: room.told });
  } catch (error) {
    jot(error, 'tv');
    return fail(503, 'The big screen is not free just now. Try again in a minute.');
  }
}
