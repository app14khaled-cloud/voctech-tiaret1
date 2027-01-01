const CACHE_NAME = 'star-system-v44-glass-realism';
const PRECACHE = ["DELTA_PLAY_STUDIO_V33_MAX.html", "STAR_SYSTEM_V36_SINGULARITY_COMMAND.html", "STAR_SYSTEM_V37_WEBGL_NEXUS.html", "STAR_SYSTEM_V38_QUANTUM_BIO.html", "TRINITY_OS_V35_HYPER_CLOUD.html", "TRINITY_OS_V_INFINITY_SINGULARITY.html", "apex_command_3099.html", "cloud_nexus.html", "cosmos_command.html", "devourer.html", "future_matrix.html", "galaxy_sync_hub.html", "gamma_moon_ai.html", "genesis_ai_3099.html", "hyper_engine_3d.html", "index.html", "infinity_deck.html", "infinity_studio.html", "khaled_os_kernel.html", "live_hub_3010.html", "master_portal_3010.html", "mfa_enroll.html", "nasa_mission_lab.html", "neuro_voice_os.html", "nexus_core.html", "nova_os.html", "omega_ai_matrix.html", "physics_sandbox_3099.html", "planet_beta.html", "planet_delta.html", "planet_gamma.html", "planet_shield.html", "quantum_designer.html", "quantum_neural_forge.html", "raytracer_studio.html", "singularity_os_3099.html", "sovereign_command.html", "star_ledger.html", "stellar_ios.html", "stellar_lab.html", "sun_core.html", "synth_lab_3010.html", "trinity_orb.html", "trinity_universe.html", "webgl_singularity.html", "year_2027_celebration.html", "manifest.json", "icon-192.png", "icon-512.png"];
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
