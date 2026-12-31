/* sw.js — V38.0 QUANTUM_BIO */
const CACHE_NAME = 'star-system-v38.0-quantum-bio';
const ASSETS = [
  "index.html",
  "nexus_core.html",
  "cloud_nexus.html",
  "mfa_enroll.html",
  "khaled_os_kernel.html",
  "stellar_ios.html",
  "sovereign_command.html",
  "galaxy_sync_hub.html",
  "infinity_studio.html",
  "infinity_deck.html",
  "year_2027_celebration.html",
  "nova_os.html",
  "sun_core.html",
  "planet_gamma.html",
  "planet_beta.html",
  "planet_delta.html",
  "planet_shield.html",
  "gamma_moon_ai.html",
  "star_ledger.html",
  "solar_3d_core.js",
  "solar_registry.js",
  "solar_security_core.js",
  "solar_route_guard.js",
  "solar_sync_bus.js",
  "nexus_db_engine.js",
  "nexus_p2p_sync.js",
  "nexus_ai_worker.js",
  "eye_guard.js",
  "STAR_SYSTEM_V36_SINGULARITY_COMMAND.html",
  "TRINITY_OS_V_INFINITY_SINGULARITY.html",
  "trinity_orb.html",
  "trinity_universe.html",
  "devourer.html",
  "STAR_SYSTEM_V37_WEBGL_NEXUS.html",
  "STAR_SYSTEM_V38_QUANTUM_BIO.html",
  "manifest.json"
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(event.request).then((resp) => {
      if (resp && resp.ok) {
        const clone = resp.clone();
        caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
      }
      return resp;
    }).catch(() => caches.match(event.request))
  );
});
