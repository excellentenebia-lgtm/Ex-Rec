// Ex-Rec service worker: makes the site work offline.
// BUMP "VERSION" every time you change any file, so phones download the new files.
const VERSION = 'exrec-v28-lite';
const LOCAL = [
 "./",
 "admin.html",
 "agent.html",
 "app.html",
 "css/styles.css?v=16",
 "demo.html",
 "icon-192.png",
 "icon-512.png",
 "index.html",
 "js/admin.js?v=14",
 "js/adminplus.js?v=2",
 "js/agent.js?v=8",
 "js/alerts.js?v=11",
 "js/alerts.js?v=12",
 "js/alerts.js?v=9",
 "js/app.js?v=11",
 "js/app.js?v=12",
 "js/app.js?v=19",
 "js/auth.js?v=8",
 "js/background.js?v=7",
 "js/cloud.js?v=1",
 "js/biz.js?v=7",
 "js/biz.js?v=8",
 "js/boot.js?v=8",
 "js/extras.js?v=7",
 "js/extras.js?v=8",
 "js/leaderboard.js?v=1",
 "js/more.js?v=19",
 "js/pitch.js?v=1",
 "js/pwa.js",
 "js/qrcode.js?v=1",
 "js/updates.js?v=8",
 "manifest.webmanifest"
];
const CDN = [
 "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css",
 "https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js",
 "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js",
 "https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.5.31/jspdf.plugin.autotable.min.js",
 "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js",
 "https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap"
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(async c => {
    await c.addAll(LOCAL);                                   // must all succeed
    await Promise.allSettled(CDN.map(u => c.add(u)));        // nice to have
  }).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || !/^https?:/.test(req.url)) return;
  const url = new URL(req.url);
  if (url.hostname.endsWith('supabase.co')) return;   // live data is never served from the saved copy

  // Opening a page: try the network, fall back to the saved copy (ignores ?ref=CODE etc.)
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put(url.pathname.split('/').pop() || 'index.html', copy)); return r; })
      .catch(() => caches.match(url.pathname.split('/').pop() || 'index.html', { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
    return;
  }

  // Everything else (scripts, styles, fonts, icons): saved copy first, refresh it in the background
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});

self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(clients.matchAll({ type: 'window' }).then(l => l[0] ? l[0].focus() : clients.openWindow('index.html'))); });
