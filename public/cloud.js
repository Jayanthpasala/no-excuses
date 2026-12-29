// Google login, and the same notebooks on every phone. The app always works from the copy on the phone;
// this only carries changes to the person's account and back. Loaded only for people who log in.
import { BOOKS, mergeText } from '/merge.js';

const FIREBASE = 'https://www.gstatic.com/firebasejs/12.7.0', PREFS = ['lang', 'coachlang', 'agreed'];
const get = (k) => localStorage.getItem(k), put = (k, v) => (v === null || v === undefined ? localStorage.removeItem(k) : localStorage.setItem(k, v));
export const account = () => { try { return JSON.parse(get('account')); } catch { return null; } };

export const guest = () => account()?.uid === 'tour'; // looking around without a login (tour.js)

// ---- The copy on this phone ----
const read = (name) => (name !== 'prefs' ? get(name) : PREFS.some((k) => get(k)) ? JSON.stringify(Object.fromEntries(PREFS.filter((k) => get(k)).map((k) => [k, get(k)]))) : null);
function write(name, text) { if (name !== 'prefs') return put(name, text); const p = JSON.parse(text); for (const k of PREFS) if (typeof p[k] === 'string') put(k, p[k]); }
const changed = () => BOOKS.filter((n) => read(n) !== null && read(n) !== get(`sync.${n}`));
export function clear() { for (const k of [...BOOKS, ...PREFS, 'sync.at', 'account', 'coach', 'coach.broken', 'routes', 'going', 'trial', 'ownvoice', 'called', 'nextweek', 'screen', ...BOOKS.flatMap((n) => [`sync.${n}`, `${n}.broken`])]) localStorage.removeItem(k); indexedDB.deleteDatabase('coachvoice'); }

// ---- Firebase, fetched when it is first needed ----
let opened;
export const open = () => (opened ??= start().catch((error) => { opened = undefined; throw error; }));
async function start() {
  const res = await fetch('/api/login');
  if (res.status !== 200) throw Object.assign(new Error('Login is not set up on this copy of the app.'), { off: true });
  const config = await res.json();
  const [{ initializeApp }, A, F] = await Promise.all(['app', 'auth', 'firestore-lite'].map((x) => import(`${FIREBASE}/firebase-${x}.js`)));
  const app = initializeApp(config), auth = A.initializeAuth(app, { persistence: [A.indexedDBLocalPersistence, A.browserLocalPersistence] }), db = F.getFirestore(app);
  if (config.emulator) { A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); F.connectFirestoreEmulator(db, '127.0.0.1', 8085); }
  await auth.authStateReady();
  return { A, F, auth, db, test: !!config.emulator };
}

// The pass that shows our own services who is asking. Firebase renews it every hour.
export async function pass() {
  if (guest() || account()?.uid === 'local') return null; // the second is a copy without login, on your own computer
  let cloud;
  try { cloud = await open(); } catch { throw new Error('No connection. Check your internet and try again.'); }
  if (!cloud.auth.currentUser) throw new Error('Please log in again. Open your account from Home.');
  return cloud.auth.currentUser.getIdToken().catch(() => { throw new Error('No connection. Check your internet and try again.'); });
}

// ---- Carrying changes both ways ----
const say = (state) => dispatchEvent(new CustomEvent('cloud', { detail: state }));
async function carry({ F, auth, db }) {
  const uid = auth.currentUser?.uid, still = () => uid && account()?.uid === uid;
  if (!still()) return false;
  const shelf = F.collection(db, 'people', uid, 'books'), at = JSON.parse(get('sync.at') ?? 'null');
  let news = false;
  // Fetch what other phones wrote since the last time, with ten seconds to spare.
  const snap = await F.getDocs(at ? F.query(shelf, F.where('at', '>', new F.Timestamp(at[0] - 10, 0))) : shelf);
  if (!still()) return false;
  let newest = at;
  for (const d of snap.docs) {
    const name = d.id, { text: theirs, at: t } = d.data(), base = get(`sync.${name}`), mine = read(name);
    if (!BOOKS.includes(name)) continue;
    if (!newest || t.seconds > newest[0]) newest = [t.seconds];
    if (theirs === base) continue;
    const text = mine === null ? theirs : mergeText(name, base, mine, theirs);
    if (text !== mine) { write(name, text); news = true; }
    put(`sync.${name}`, theirs);
  }
  if (newest) put('sync.at', JSON.stringify(newest));
  // Send what changed here. If another phone is quicker, its copy is joined first.
  await Promise.all(changed().map(async (name) => {
    const mine = read(name), base = get(`sync.${name}`), ref = F.doc(shelf, name);
    const text = await F.runTransaction(db, async (tx) => {
      const there = await tx.get(ref), theirs = there.exists() ? there.data().text : null, out = theirs === null ? mine : mergeText(name, base, mine, theirs);
      if (out !== theirs) tx.set(ref, { text: out, at: F.serverTimestamp() });
      return out;
    });
    if (!still()) return;
    const now = read(name), next = now === mine ? text : mergeText(name, mine, now, text); // something may have been written meanwhile
    if (next !== now) { write(name, next); news = true; }
    put(`sync.${name}`, text);
  }));
  if (news) dispatchEvent(new Event('storage')); // every page already draws again on this
  return true;
}
let failed = 0;
export async function sync() {
  if (!account() || guest() || account().uid === 'local') return false;
  say('saving');
  try {
    const cloud = await open(), done = await navigator.locks.request('sync', () => carry(cloud));
    failed = 0;
    say(done ? 'saved' : 'out');
    return done;
  } catch (error) { failed = Date.now(); console.error('sync', error); say('offline'); throw error; }
}

// Runs on every page: soon after a change, when the page is opened again, and every half minute while it is open.
export function follow() {
  let last = 0, busy = false;
  const go = async () => { if (busy) return; busy = true; last = Date.now(); await sync().catch(() => {}); busy = false; };
  go();
  setInterval(() => { if (account() && !document.hidden && Date.now() - failed > 15000 && (changed().length || Date.now() - last > 30000)) go(); }, 1500);
  document.addEventListener('visibilitychange', () => { if (account() && (!document.hidden || changed().length)) go(); });
  addEventListener('online', go);
}

// ---- Logging in and out ----
export async function logIn() {
  const { A, auth, test } = await open(), google = new A.GoogleAuthProvider();
  google.setCustomParameters({ prompt: 'select_account' });
  const { user } = test ? await A.signInWithCredential(auth, A.GoogleAuthProvider.credential(sessionStorage.getItem('fake'))) : await A.signInWithPopup(auth, google, A.browserPopupRedirectResolver);
  const before = account();
  if (before && before.uid !== user.uid) clear(); // someone else's phone copy never goes into this account
  put('account', JSON.stringify({ uid: user.uid, name: user.displayName ?? '', email: user.email ?? '' }));
  return user;
}
// Someone who should not be here: the new login is removed, and so is everything on this phone.
export async function forget() {
  const { A, auth } = await open(), user = auth.currentUser;
  await navigator.locks.request('sync', async () => {
    if (user) await A.deleteUser(user).catch(() => A.signOut(auth));
    clear();
  });
}
// Everything is saved to the account first; only then is this phone emptied.
export async function logOut() {
  if (!(await sync())) throw new Error('Log in again first, so nothing is lost.');
  const { A, auth } = await open();
  await navigator.locks.request('sync', async () => {
    if (changed().length) throw new Error('Something is not saved yet. Try again.');
    clear();
    await A.signOut(auth);
  });
}
export async function deleteAll() {
  const { A, F, auth, db, test } = await open(), user = auth.currentUser;
  if (!user) throw new Error('Log in again first.');
  if (!test) await A.reauthenticateWithPopup(user, new A.GoogleAuthProvider(), A.browserPopupRedirectResolver);
  await navigator.locks.request('sync', async () => {
    await Promise.all(BOOKS.map((name) => F.deleteDoc(F.doc(db, 'people', user.uid, 'books', name))));
    await A.deleteUser(user);
    clear();
  });
}
