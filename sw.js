/* VOCTECH TIARET OS V145 — Clean Minimal Service Worker */
const CACHE_NAME = "tiaret-os-v178-omega-suite";
const ASSETS = [
  "./",
  "./index.html",
  "./omega-codex-v2.css",
  "./omega-v2.html",
  "./manifest.json",
  "./version.json", "./laws-library.json", "./laws-module.js", "./correspondence-pro.js", "./command-ai-hub.js", "./progres-erp-module.js", "./omega-guard.js", "./omega-vector-rag.js", "./algorithms-engine.js",
  "./data/tiaret_offers_feb2027.js",
  "./data/laws_db.json",
  "./login-bg.jpg",
  "./icon-192.png",
  "./icon-512.png",
  "./maskable-512.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((c) => c || caches.match("./index.html")))
  );
});
