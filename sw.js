const CACHE_NAME = 'voctech-v90-ferrari-v2';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './v90-ferrari.css',
  './v90-ferrari.js',
  './laws_sources.json',
  './voice/dialect_lexicon.json',
  './voice/voice-engine.css',
  './voice/voice-engine.js',
  './icon-192.png',
  './icon-512.png'
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS)));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))));
});
self.addEventListener('fetch', (e) => {
  e.respondWith(caches.match(e.request).then((res) => res || fetch(e.request)));
});
