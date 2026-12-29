// Where a big screen and a phone leave notes for each other until they are linked. A note is gone when the screen closes, and the next screen sweeps up what is older than three hours.
// It lives in our Firebase database at an address only the server knows (METER_KEY, see firestore.rules). On your own computer it is kept in memory.
export const LIFE = 3 * 3600_000;
const here = new Map(), web = () => process.env.METER_KEY || process.env.VERCEL;
const root = () => `projects/${process.env.FIREBASE_PROJECT}/databases/(default)/documents`, shelf = () => `screens/${process.env.METER_KEY}`;

async function base(method, path, body) {
  if (!process.env.METER_KEY) throw new Error('METER_KEY is not set');
  const res = await fetch(`${process.env.FIREBASE_EMULATOR ? 'http://127.0.0.1:8085' : 'https://firestore.googleapis.com'}/v1/${root()}/${path}`, { method, signal: AbortSignal.timeout(4000), headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  if (res.ok) return res.json();
  if ([404, 409].includes(res.status)) return null; // it is not there, or it is there already
  throw new Error(`rooms ${res.status}`); // never the address: it holds the key
}
const pack = (o) => ({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? { integerValue: String(v) } : { stringValue: v }])) });
const open = (doc) => doc && Object.fromEntries(Object.entries(doc.fields ?? {}).map(([k, v]) => [k, 'integerValue' in v ? Number(v.integerValue) : v.stringValue]));

// Makes the room. False when that code is in use.
export async function make(code, room) {
  if (!web()) { if (here.has(code)) return false; here.set(code, { ...room }); return true; }
  return !!(await base('POST', `${shelf()}/rooms?documentId=${code}`, pack(room)));
}
export const read = async (code) => (web() ? open(await base('GET', `${shelf()}/rooms/${code}`)) : here.get(code) ?? null);
// Changes some notes and gives back the whole room, or null when it is gone.
export async function write(code, notes) {
  if (!web()) { const room = here.get(code); return room ? Object.assign(room, notes) : null; }
  return open(await base('PATCH', `${shelf()}/rooms/${code}?currentDocument.exists=true&${Object.keys(notes).map((k) => `updateMask.fieldPaths=${k}`).join('&')}`, pack(notes)));
}
export async function remove(code) { if (web()) await base('DELETE', `${shelf()}/rooms/${code}`); else here.delete(code); }
export async function sweep(before) {
  if (!web()) { for (const [code, room] of here) if (room.at < before) here.delete(code); return; }
  const found = await base('POST', `${shelf()}:runQuery`, { structuredQuery: { from: [{ collectionId: 'rooms' }], where: { fieldFilter: { field: { fieldPath: 'at' }, op: 'LESS_THAN', value: { integerValue: String(before) } } }, limit: 5 } });
  await Promise.all((found ?? []).filter((x) => x.document).map((x) => remove(x.document.name.split('/').pop())));
}
