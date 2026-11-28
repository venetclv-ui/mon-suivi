// Service worker : permet à l'app de s'ouvrir sans réseau.
// Stratégie « réseau d'abord » : en ligne, tu reçois toujours la dernière version ;
// hors ligne, la copie en cache prend le relais.
const CACHE = 'mon-suivi-v2';
const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './firebase-config.js',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  // Seuls les fichiers de l'app passent par le cache ; la synchro Firebase va directement au réseau.
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(req, { ignoreSearch: true }).then(r => r || (req.mode === 'navigate' ? caches.match('./index.html') : undefined))
      )
  );
});
