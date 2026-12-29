// The phone's (or laptop's) side of the big screen: remembers which screen it belongs to, and sends it the count, the coach's words and how far you are into the movement.
// Points go straight to the screen over the home network. When the two cannot reach each other, only the count and the words go, through api/tv.js.
const KEY = 'screen', WAIT = 1100; // the slower way sends at most one note in this time

export const paired = () => { try { const p = JSON.parse(localStorage.getItem(KEY)); return p?.until > Date.now() ? p : null; } catch { return null; } };
export const leave = () => localStorage.removeItem(KEY);
export const hasCamera = async () => { try { return (await navigator.mediaDevices.enumerateDevices()).some((d) => d.kind === 'videoinput'); } catch { return false; } }; // a TV's browser may not even have the question

export async function ask(body) {
  let res;
  try { res = await fetch('/api/tv', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); } catch { throw new Error('No connection. Check your internet and try again.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error ?? 'That did not work. Try again.'), { status: res.status });
  return data;
}
export async function join(code) {
  const { pass, until } = await ask({ do: 'join', code });
  localStorage.setItem(KEY, JSON.stringify({ code, pass, until }));
}
export const breath = (ms) => new Promise((ok) => setTimeout(ok, ms));
// The greeting is complete once the browser has listed the addresses it can be reached at. That takes a moment; a second and a half is enough at home.
export async function greeting(pc) {
  await Promise.race([new Promise((ok) => { const see = () => pc.iceGatheringState === 'complete' && ok(); pc.addEventListener('icegatheringstatechange', see); see(); }), breath(1500)]);
  return pc.localDescription.sdp;
}

// on.heard(bool): the screen speaks, so this device can be quiet. on.press('skip' | 'stop'): a button on the screen. on.lost(words): the screen was closed.
export function createScreen(on) {
  const me = paired();
  if (!me) return null;
  let pc, words, body, linking = false, state = '', sent = '', busy = false, last = 0, off = false;
  const direct = () => words?.readyState === 'open';
  const drop = (error) => { if (![401, 404, 410].includes(error.status) || off) return; off = true; leave(); pc?.close(); on.heard(false); on.lost(error.message); };

  // The slower way: always the newest state, never faster than one in WAIT.
  async function relay() {
    if (busy || off) return;
    busy = true;
    while (!off && !direct() && state !== sent) {
      await breath(Math.max(0, last + WAIT - Date.now()));
      if (direct() || off) break;
      const now = state;
      last = Date.now();
      try { await ask({ ...me, do: 'tell', state: now, n: last }); sent = now; } catch (error) { drop(error); await breath(3000); }
    }
    busy = false;
  }

  async function link() {
    if (off || linking || direct() || !window.RTCPeerConnection) return;
    linking = true;
    const mine = (pc = new RTCPeerConnection()), n = Date.now(); // no outside helper servers: at home none is needed
    try {
      words = mine.createDataChannel('words');
      body = mine.createDataChannel('body', { ordered: false, maxRetransmits: 0 });
      words.onopen = () => { sent = ''; if (state) words.send(state); };
      words.onmessage = ({ data }) => { if (data === 'heard' || data === 'quiet') on.heard(data === 'heard'); else if (data === 'skip' || data === 'stop') on.press(data); };
      words.onclose = () => { on.heard(false); if (pc === mine) { sent = ''; relay(); } };
      mine.onconnectionstatechange = () => { if (['failed', 'disconnected'].includes(mine.connectionState)) mine.close(), words.onclose(); };
      await mine.setLocalDescription(await mine.createOffer());
      await ask({ ...me, do: 'offer', offer: await greeting(mine), n });
      for (let i = 0; i < 14 && !off; i++) {
        await breath(700);
        const { answer, answered } = await ask({ ...me, do: 'look' });
        if (answered !== n) continue;
        await mine.setRemoteDescription({ type: 'answer', sdp: answer });
        await Promise.race([new Promise((ok) => { if (direct()) ok(); else words.addEventListener('open', ok); }), breath(7000)]);
        break;
      }
      if (!direct()) mine.close();
    } catch (error) { mine.close(); drop(error); console.warn('screen', error.message); }
    linking = false;
  }
  addEventListener('pagehide', () => { if (direct()) words.send('bye'); pc?.close(); });

  return {
    link,
    tell(now) { const next = JSON.stringify(now); if (next === state || off) return; state = next; if (direct()) words.send(state); else relay(); },
    // How far into the repetition: 0 at the start, 1 all the way in, nothing when the camera cannot tell. No body points leave this device.
    depth(part, backwards) { if (body?.readyState === 'open' && body.bufferedAmount < 2000) body.send(JSON.stringify({ d: typeof part === 'number' ? Math.round(part * 100) / 100 : null, b: backwards ? 1 : 0 })); },
    direct,
  };
}
