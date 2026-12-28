// "Call the coach": hands the page one private link for one live call (Sarvam Voice Agents). The key stays here; the link works once and ends after two minutes.
// The talking goes straight between the person's phone and Sarvam. Who the person is, is never sent.
import { pay, PRICE } from './_meter.js';
import { fail, guard, jot, LANGUAGES } from './_sarvam.js';
import { person } from './_who.js';

const HOME = 'https://apps.sarvam.ai/api/app-runtime';
export const MINUTES = 2; // the coach's own settings at Sarvam end every call here too

// VOICE_AGENT is organisation/workspace/agent. The link must lead to Sarvam and nowhere else.
export const linkOf = (agent) => { const [org, workspace, app] = String(agent ?? '').split('/'); return org && workspace && app ? `${HOME}/orgs/${org}/workspaces/${workspace}/apps/${app}/url?interaction_type=call` : null; };
export function lineOf(url) {
  const line = new URL(url);
  if (line.protocol !== 'wss:' || line.host !== 'apps.sarvam.ai') throw new Error('not a Sarvam line');
  for (const [k, v] of Object.entries({ user_identifier: 'caller', user_identifier_type: 'custom', input_sample_rate: 16000, output_sample_rate: 16000, interaction_type: 'call' })) line.searchParams.set(k, v);
  return line.href;
}

export async function POST(request) {
  const no = guard(request, 1_000, 4);
  if (no) return no;
  const who = await person(request);
  if (who.no) return who.no;
  const body = await request.json().catch(() => null);
  if (!Object.hasOwn(LANGUAGES, body?.lang)) return fail(400, 'Please pick a language.');
  const ask = linkOf(process.env.VOICE_AGENT);
  if (!ask || !process.env.VOICE_AGENTS_KEY) return fail(503, 'Calls are not switched on here. Tap the microphone and talk instead.');
  const spent = await pay(who.id, PRICE.call * MINUTES);
  if (spent) return spent;
  try {
    const res = await fetch(ask, { headers: { 'x-api-key': process.env.VOICE_AGENTS_KEY }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`voice agents ${res.status}`);
    return Response.json({ line: lineOf((await res.json()).url), language: LANGUAGES[body.lang], seconds: MINUTES * 60 });
  } catch (error) {
    jot(error, 'call');
    return fail(502, 'The coach did not pick up. Try again in a minute.');
  }
}
