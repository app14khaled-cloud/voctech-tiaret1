const CACHE_NAME = 'voctech-tiaret-pwa-v133';
const ASSETS = [
  './',
  './index.html',
  './omega-security.js',
  './omega-forge-lab.css',
  './omega-forge-lab.js',
  './omega-v2.html',
  './app-v132.html',
  './omega-codex-v2.css',
  './app-v133.html',
  './omega-v2-bridge.css',
  './omega-v2-bridge.js',
  './omega-security.css',
  './version.json',
  './login-bg.jpg',
  './manifest.json',
  './laws_sources.json',
  './gamma-v109-living-mind.js',
  './data/laws_db.json',
  './data/tiaret_offers_feb2027.js',
  './data/rnfc_takwin_catalog.json',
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
  './gamma-v99-3-command-upgrade.js',
  './v99-4-ops-suite.js',
  './gamma-v100-time-machine.js',
  './gamma-v101-data-doctor.js',
  './gamma-v102-autopilot.js',
  './gamma-v106-sector-memory.js',
  './gamma-v131-core.js',
  './gamma-v124-command-center.js',
  './gamma-v121-version-guard.js',
  './gamma-v116-human-voice.js',
  './nexus-core.js',
  './gamma-v118-fab-dock.css',
  './gamma-v103-miracle-orchestrator.js',
  './gamma-v104-rnfc-cloud-fusion.js',
  './v107-voice-knowledge.js',
  './vendor/xlsx.full.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        ASSETS.map((url) =>
          fetch(url, { cache: 'reload' }).then((res) => (res && res.ok ? cache.put(url, res) : null)).catch(() => null)
        )
      )
    ).then(() => self.skipWaiting())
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
  if (url.includes('/version.json')) return; // دائماً من الشبكة: هو مرجع صدق التحديث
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
    event.respondWith(
      fetch(event.request).then((res) => {
        if (res && res.ok && url.startsWith(self.location.origin)) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
        }
        return res;
      }).catch(() => caches.match(event.request, { ignoreSearch: true }).then((c) => c || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then((cached) => {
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
