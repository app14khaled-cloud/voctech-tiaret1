const CACHE_NAME = 'star-system-v42-glass-3d';
const PRECACHE = ["cloud_nexus.html", "devourer.html", "gamma_moon_ai.html", "index.html", "mfa_enroll.html", "planet_beta.html", "planet_delta.html", "planet_gamma.html", "star_ledger.html", "sun_core.html", "year_2027_celebration.html", "manifest.json", "icon-192.png", "icon-512.png"];
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(PRECACHE)));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});
