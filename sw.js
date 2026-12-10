// Service worker — funcionamento offline.
// Estratégia: cada versão é instalada de uma vez (todos os ficheiros descarregados de novo, sem
// cache HTTP) e servida a partir da cache. Assim nunca se misturam ficheiros de versões diferentes.
// Aumentar a versão sempre que os ficheiros mudarem.
const CACHE = 'coach-timer-v6';
const ASSETS = [
  './',
  './index.html',
  './css/app.css',
  './js/app.js',
  './js/core.js',
  './js/store.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const scopePath = new URL(self.registration.scope).pathname;
    const isAppShell = req.mode === 'navigate' && (url.pathname === scopePath || url.pathname === scopePath + 'index.html');
    const cached = await cache.match(isAppShell ? './index.html' : req, { ignoreSearch: true });
    if (cached) return cached;
    try {
      return await fetch(req);
    } catch {
      return new Response('Offline', { status: 503, statusText: 'Offline' });
    }
  })());
});
