// Service worker: offline support.
// Network first, so updates appear immediately when online; the cache is used when offline.
// Requests bypass the browser's HTTP cache (GitHub Pages lets browsers keep files for
// 10 minutes), so a new version is picked up on the next launch, not 10 minutes later.
// Bump CACHE when the file list changes.
const CACHE = 'shootout-v24';
const FILES = [
  './', 'index.html', 'config.js', 'manifest.webmanifest',
  'js/translations.js', 'js/changelog.js', 'js/core.js', 'js/audio.js', 'js/match.js', 'js/tournament.js',
  'js/live.js', 'js/ui.js', 'js/main.js',
  'vendor/firebase-app-compat.js', 'vendor/firebase-database-compat.js', 'vendor/qrcode.js',
  'fonts/barlow-latin-400-normal.woff2', 'fonts/barlow-latin-600-normal.woff2',
  'fonts/barlow-condensed-latin-600-normal.woff2', 'fonts/barlow-condensed-latin-800-normal.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
  self.skipWaiting();
});

// Remove caches from older versions.
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  // Only handle our own files; Firebase traffic goes straight to the network.
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }) // revalidate with the server every time
      .then(r => {
        const copy = r.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
  );
});
