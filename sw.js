const CACHE_NAME = 'star-system-v21.0-infinity';
const ASSETS = [
  'index.html',
  'cloud_nexus.html',
  'mfa_enroll.html',
  'nova_os.html',
  'sun_core.html',
  'planet_shield.html',
  'planet_gamma.html',
  'gamma_moon_ai.html',
  'star_ledger.html',
  'planet_beta.html',
  'planet_delta.html', 'stellar_lab.html', 'nasa_mission_lab.html', 'play_scout.html', 'cosmos_command.html', 'quantum_neural_forge.html', 'hyper_engine_3d.html', 'webgl_singularity.html', 'cloud-sync-engine.js', 'eye_guard.js', 'solar_3d_core.js', 'raytracer_studio.html', 'neuro_voice_os.html', 'future_matrix.html', 'delta_3010.html', 'live_hub_3010.html', 'synth_lab_3010.html', 'master_portal_3010.html', 'omega_ai_matrix.html', 'singularity_os_3099.html', 'physics_sandbox_3099.html', 'apex_command_3099.html', 'genesis_ai_3099.html', 'beta_3010.html', 'gamma_3010.html',
  'quantum_designer.html',
  'evolution_lab.html', 'binary_explorer.html', 'aegis_omega_soc.html', 'evolution_lab_stellar_app.py',
  'eye_guard.js?v=17.0',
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
