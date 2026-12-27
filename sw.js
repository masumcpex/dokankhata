// Service worker: app shell works fast and survives a flaky connection.
// Database calls (Supabase) are never cached — money data is always live.
const VER = 'dk-v22';
const CDN = /^(cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)$/;
const wait = (ms) => new Promise((_, rej) => setTimeout(rej, ms));
self.addEventListener('install', (e) => { self.skipWaiting(); });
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
  const networkFirst = req.mode === 'navigate' || /config\.js$/.test(url.pathname);
  e.respondWith((async () => {
    const cache = await caches.open(VER);
    const hit = await cache.match(req);
    const net = fetch(req).then((r) => { if (r.ok) cache.put(req, r.clone()); return r; });
    if (networkFirst) {
      if (!hit) return net;
      try { return await Promise.race([net, wait(3500)]); } catch (err) { net.catch(() => { }); return hit; }
    }
    if (hit) { net.catch(() => { }); return hit; }
    return net;
  })());
});
