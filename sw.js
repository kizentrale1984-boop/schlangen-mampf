// Offline-Cache: erst Netz (damit Updates sofort ankommen), sonst Cache.
const CACHE = 'mampf-v8';
const FILES = ['./', 'index.html', 'game.js', 'three.min.js', 'manifest.webmanifest', 'logo.webp', 'boden.webp', 'boden-n.webp', 'rauschen.png', 'icon3-192.png', 'icon3-512.png', 'icon3-voll-192.png', 'icon3-voll-512.png', 'vernichtet.wav', 'musik.mp3'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy));
      return res;
    }).catch(() => caches.match(req).then(r => r || caches.match('./')))
  );
});
