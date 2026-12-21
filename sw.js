const CACHE_NAME = 'voctech-tiaret-v81-7';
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
  // الشبكة أولاً (لتجنب خلط ملفات قديمة بجديدة) ثم الكاش عند انقطاع الاتصال
  e.respondWith(fetch(req).then((r) => { if (r.ok) { const cp = r.clone(); caches.open(CACHE_NAME).then((c) => c.put(req, cp)); } return r; }).catch(() => caches.match(req)));
});
