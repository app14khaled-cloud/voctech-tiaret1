const CACHE_NAME = 'voctech-tiaret-v81-6';
const ASSETS = ['./', './index.html', './manifest.json', './v81-control-room.css', './v81-control-room.js', './icon-192.png', './icon-512.png', './maskable-512.png'];
self.addEventListener('install', (e) => {
  // إضافة كل ملف على حدة حتى لا يفشل التخزين كله بسبب ملف واحد
  e.waitUntil(caches.open(CACHE_NAME).then((c) => Promise.allSettled(ASSETS.map((a) => c.add(a)))));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // لا نعترض Webhook ولا الطلبات الخارجية
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('./index.html', { ignoreSearch: true })));
    return;
  }
  // stale-while-revalidate: سريع دون أن تبقى النسخة قديمة
  e.respondWith(caches.open(CACHE_NAME).then(async (c) => {
    const hit = await c.match(req);
    const net = fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
