// Student app offline support: always try the network first (the schedule
// changes), fall back to the last copy saved on the phone.
const CACHE = 'etude-student-2'; // a new number drops the saved copies (the first ones had students' names in them)

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.delete('etude-student').then(() => self.clients.claim())));

// Pages and data are checked with the server every time (not taken from the browser's own
// cache), so Refresh shows what is new. A page request cannot be copied with options, so it is
// asked for by its address. Fallback: anything odd (a redirect, an error) and it is asked for
// exactly as the browser asked, as before this change.
function fresh(req) {
  const asked = req.mode === 'navigate' ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin', redirect: 'manual' })
    : req.url.includes('/data/') ? fetch(req.url, { cache: 'no-cache' }) : null;
  if (!asked) return fetch(req);
  return asked.then((res) => (res.ok ? res : fetch(req))).catch(() => fetch(req));
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fresh(req)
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
