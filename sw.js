const CACHE_NAME = 'star-system-v15.4';
const ASSETS = [
  'index.html',
  'sun_core.html',
  'planet_shield.html',
  'planet_gamma.html',
  'gamma_moon_ai.html',
  'star_ledger.html',
  'planet_beta.html',
  'planet_delta.html', 'stellar_lab.html', 'nasa_mission_lab.html', 'play_scout.html',
  'quantum_designer.html',
  'evolution_lab.html', 'binary_explorer.html', 'aegis_omega_soc.html', 'evolution_lab_stellar_app.py',
  'eye_guard.js?v=15.4',
  'gamma_real_offers.js',
  'rnfc_user_staged.js',
  'gamma_data.js',
  'gamma_shield.html',
  'solar_registry.js',
  'solar_security_core.js',
  'manifest.json',
  'icon-192.png',
  'icon-512.png'
];
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS)).catch(() => {}));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  e.respondWith(fetch(e.request, { cache: 'no-store' }).catch(() => caches.match(e.request)));
});
