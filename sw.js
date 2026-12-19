// Ex-Rec service worker: fast repeat loads with offline fallback.
const VERSION = 'exrec-v31-recovery-fix';
const LOCAL = [
  './',
  'index.html',
  'app.html',
  'admin.html',
  'agent.html',
  'demo.html',
  'css/styles.css',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'js/admin.js',
  'js/adminplus.js',
  'js/agent.js',
  'js/alerts.js',
  'js/app.js',
  'js/auth.js',
  'js/background.js',
  'js/biz.js',
  'js/boot.js',
  'js/cloud.js',
  'js/extras.js',
  'js/leaderboard.js',
  'js/more.js',
  'js/pitch.js',
  'js/pwa.js',
  'js/qrcode.js',
  'js/updates.js'
];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    // Cache only same-origin app files. Do not delay worker activation on third-party CDNs.
    await cache.addAll(LOCAL);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key !== VERSION).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !/^https?:/.test(request.url)) return;
  const url = new URL(request.url);
  if (url.hostname.endsWith('supabase.co')) return;

  // Serve saved pages immediately; refresh them in the background.
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cached = await caches.match(request, { ignoreSearch: true });
      const refresh = fetch(request).then(async response => {
        if (response && response.ok) {
          const cache = await caches.open(VERSION);
          const key = url.pathname.split('/').pop() || 'index.html';
          await cache.put(request, response.clone());
        }
        return response;
      });
      if (cached) {
        event.waitUntil(refresh.catch(() => {}));
        return cached;
      }
      try { return await refresh; }
      catch (error) {
        return (await caches.match('index.html')) || Response.error();
      }
    })());
    return;
  }

  // App assets are cache-first, with a quiet background refresh.
  event.respondWith((async () => {
    const cached = await caches.match(request, { ignoreSearch: true });
    const refresh = fetch(request).then(async response => {
      if (response && (response.ok || response.type === 'opaque')) {
        const cache = await caches.open(VERSION);
        await cache.put(request, response.clone());
      }
      return response;
    });
    if (cached) {
      event.waitUntil(refresh.catch(() => {}));
      return cached;
    }
    try { return await refresh; }
    catch (error) { return Response.error(); }
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(clients.matchAll({ type: 'window' }).then(list =>
    list[0] ? list[0].focus() : clients.openWindow('index.html')
  ));
});
