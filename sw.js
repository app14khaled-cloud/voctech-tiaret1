const CACHE_NAME = 'voctech-v81-pro-cache';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './v81-control-room.css',
  './v81-control-room.js',
  './laws_sources.json'
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS)));
});
self.addEventListener('fetch', (e) => {
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});
