const VER = 'dk-v27';
const CDN = /^(cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)$/;
const CODE = /\.(js|css|html|webmanifest)$/;
const timeout = (ms) => new Promise((res) => setTimeout(() => res(null), ms));

self.addEventListener('install', () => { self.skipWaiting(); });

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== VER) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;

  if (url.origin !== location.origin) {
    if (!CDN.test(url.host)) return;
    e.respondWith((async () => {
      const cache = await caches.open(VER);
      const hit = await cache.match(req);
      const net = fetch(req).then((r) => { if (r.ok || r.type === 'opaque') cache.put(req, r.clone()); return r; });
      if (hit) { net.catch(() => { }); return hit; }
      return net;
    })());
    return;
  }

  const code = req.mode === 'navigate' || CODE.test(url.pathname) || url.pathname.endsWith('/');
  e.respondWith((async () => {
    const cache = await caches.open(VER);
    const hit = await cache.match(req);
    const net = fetch(req, code ? { cache: 'no-cache' } : undefined).then((r) => { if (r.ok) cache.put(req, r.clone()); return r; });
    if (code) {
      if (!hit) return net;
      const r = await Promise.race([net.catch(() => null), timeout(3500)]);
      if (r) return r;
      net.catch(() => { });
      return hit;
    }
    if (hit) { net.catch(() => { }); return hit; }
    return net;
  })());
});
