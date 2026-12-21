const CACHE_NAME = 'voctech-tiaret-pwa-v99-1';
const ASSETS = [
  './',
  './index.html',
  './login-bg.jpg',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './maskable-512.png',
  './v79-radar-addons.js',
  './gamma-v80-creative.js',
  './v81-portal-fix.js',
  './v82-voice-engine.js',
  './v83-contrast-fix.css',
  './v84-rnfc-takwin-hub.js',
  './v85-cloud-search.js',
  './v86-design-and-security.css',
  './v86-security-shield.js',
  './v88-temp-links.js',
  './gamma-v90-omega.js',
  './gamma-v91-organism.js',
  './gamma-v92-ecg-pulse.js',
  './gamma-v94-neural-audit.js',
  './gamma-v95-sovereign-brain.js',
  './gamma-v95-oracle.js',
  './gamma-v96-all-apps-hub.js',
  './gamma-v97-genetic-optimizer.js',
  './gamma-v98-observatory.js',
  './vendor/xlsx.full.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((c) => c.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = event.request.url || '';
  if (
    url.includes('firestore.googleapis.com') ||
    url.includes('firebase') ||
    url.includes('googleapis.com') ||
    url.includes('gstatic.com') ||
    url.includes('translate_tts') ||
    url.includes('?portal=')
  ) {
    event.respondWith(fetch(event.request));
    return;
  }

  const isCode = event.request.mode === 'navigate' || /\.(html|js|css|json)(\?.*)?$/i.test(url);
  if (isCode) {
    // Network-First so updates on GitHub Pages appear immediately on first load
    event.respondWith(
      fetch(event.request).then((res) => {
        if (res && res.ok && url.startsWith(self.location.origin)) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
        }
        return res;
      }).catch(() => caches.match(event.request).then((c) => c || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((res) => {
        if (res && res.ok && url.startsWith(self.location.origin)) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
        }
        return res;
      });
    })
  );
});
