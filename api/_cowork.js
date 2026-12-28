// The call to Sarvam's Managed Agents, the part of Cowork that an app can use from its own code. The key stays on the server.
const HOME = 'https://chat.sarvamclaw.sarvam.ai';

export async function cowork(path, body, method = body ? 'POST' : 'GET') {
  const res = await fetch(HOME + path, {
    method, signal: AbortSignal.timeout(15_000),
    headers: { authorization: `Bearer ${process.env.SARVAM_API_KEY}`, 'x-panja-origin': 'managed_agents', ...(body && { 'content-type': 'application/json' }) },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) { // only the error's own name, never what was sent
    console.error('cowork', method, path.replace(/[\w-]{12,}/g, 'id'), res.status, /"code"\s*:\s*"([\w-]{1,60})"/.exec(text)?.[1] ?? '');
    throw Object.assign(new Error('cowork failed'), { status: res.status });
  }
  return text ? JSON.parse(text) : null;
}
