// Lets the app open without internet: always asks the network first, and uses the last good copy when that fails.
const STORE = 'pages-19';
const FIRST = ['/', '/gate.js', '/cloud.js', '/follow.js', '/merge.js', '/home.js', '/today', '/today.js', '/today.css', '/talk', '/talk.js', '/talk.css', '/call.js', '/ear.js', '/agent.js', '/food', '/food.js', '/food.css', '/sound.js', '/ownvoice.js', '/app.css', '/pages.css', '/shell.js', '/all.js', '/bits.js', '/keep.js', '/next.js', '/then.js', '/tour.js', '/habits.js', '/plan.js', '/outing.js', '/route.js', '/move', '/move.js', '/move.css', '/train', '/train.js', '/calendar.css', '/still.js', '/voice/out.json', '/voice/lines.json', '/checked.js', '/muscles.js', '/drawing.js', '/moves.json', '/fonts/anek-latin.woff2', '/app.webmanifest', '/icons/192.png'];

addEventListener('install', (e) => { skipWaiting(); e.waitUntil(caches.open(STORE).then((c) => c.addAll(FIRST))); });
addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const key of await caches.keys()) if (key !== STORE) await caches.delete(key);
  await clients.claim();
})()));
addEventListener('fetch', (e) => {
  const { pathname, origin } = new URL(e.request.url);
  // the camera model and its voice clips are big, and answers from the coach are never kept; the voice for outside is small and must work without internet
  if (e.request.method !== 'GET' || origin !== location.origin || (/^\/(api|pose|voice|v)\//.test(pathname) && !/^\/voice\/([^/]+\/(out_|halfway)|\w+\.json$)/.test(pathname))) return;
  e.respondWith((async () => {
    const store = await caches.open(STORE);
    try {
      const fresh = await fetch(e.request);
      if (fresh.status === 200) e.waitUntil(store.put(e.request, fresh.clone()));
      return fresh;
    } catch (error) {
      const kept = await store.match(e.request, { ignoreSearch: true });
      if (kept) return kept;
      throw error;
    }
  })());
});
