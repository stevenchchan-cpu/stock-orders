// Bumping CACHE_NAME (e.g. to v3, v4...) forces phones to fetch a fresh copy
// next time they have internet, otherwise they keep using the saved copy.
const CACHE_NAME = 'stock-orders-v101'
const FILES_TO_CACHE = ['./', './index.html', './manifest.json', './icon-192b.png', './icon-512.png'];

// Firebase's code (only used when Cloud sync is on) is kept in its own cache so
// app updates don't throw it away — cloud mode then still opens with no signal.
// Must match FB_VERSION in index.html.
const FB_CACHE = 'firebase-sdk-12.11.0';
const FB_FILES = ['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js']
  .map((f) => 'https://www.gstatic.com/firebasejs/12.11.0/' + f);

self.addEventListener('install', (event) => {
  event.waitUntil(
    // cache: 'reload' skips the browser's own copy, so a new version really is new.
    caches.open(CACHE_NAME).then((cache) => cache.addAll(FILES_TO_CACHE.map((u) => new Request(u, { cache: 'reload' }))))
  );
  // Best effort, never blocks the install (e.g. if offline).
  caches.open(FB_CACHE).then((c) => c.addAll(FB_FILES)).catch(() => {});
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME && k !== FB_CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return; // cloud saves etc. go straight to the network
  const url = new URL(req.url);
  // Firebase sign-in and database traffic: never cache, never touch.
  if (url.hostname.endsWith('googleapis.com') && !url.hostname.startsWith('fonts.')) return;

  // Firebase code: saved copy first, otherwise download and save it.
  if (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/')) {
    event.respondWith(
      caches.open(FB_CACHE).then((cache) =>
        cache.match(req).then((hit) => hit || fetch(req).then((res) => {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        }))
      )
    );
    return;
  }

  // Cache-first: always serve the saved copy instantly. If a file isn't saved yet
  // (e.g. a Google Font), fall back to the network, and don't fail if offline.
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).catch(() => cached);
    })
  );
});
