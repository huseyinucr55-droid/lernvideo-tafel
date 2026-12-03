// Offline-Speicher der Lernvideo-Tafel.
// Eigene Dateien: erst Netz (damit Updates sofort ankommen), sonst Zwischenspeicher.
// pdf.js von cdnjs: einmal geladen, dann aus dem Zwischenspeicher.
const VERSION = 'tafel-v2';
const NEU = new URL('./neu/', self.location).pathname; // Vorschau der neuen App: eigener Offline-Speicher, hier nicht anfassen
const LIB = 'tafel-lib';
const CORE = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== LIB).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin && url.pathname.startsWith(NEU)) return;
  if (url.origin === self.location.origin) {
    e.respondWith(
      Promise.race([fetch(req), timeout(4000)])
        .then(res => {
          if (res && res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true })
          .then(m => m || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
    );
    return;
  }
  if (url.hostname === 'cdnjs.cloudflare.com') {
    e.respondWith(caches.open(LIB).then(c => c.match(req).then(m => m || fetch(req).then(res => {
      if (res && res.ok) c.put(req, res.clone());
      return res;
    }))));
  }
});
