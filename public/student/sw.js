// Student app offline support: always try the network first (the schedule
// changes), fall back to the last copy saved on the phone.
const CACHE = 'etude-student';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    // Pages and data are checked with the server every time (not taken from the browser's own cache), so Refresh shows what is new.
    // (A page request cannot be copied with options, so it is asked for by its address.)
    (req.mode === 'navigate' ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin', redirect: 'manual' })
      : req.url.includes('/data/') ? fetch(req.url, { cache: 'no-cache' }) : fetch(req))
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || Response.error()))
  );
});
