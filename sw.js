
const VER = 'dk-v27';
const CDN = /^(cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)$/;
const CODE = /\.(js|css|html|webmanifest)$/;

const timeout = (ms) =>
  new Promise((resolve) => setTimeout(() => resolve(null), ms));

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();

    for (const key of keys) {
      if (key.startsWith('dk-') && key !== VER) {
        await caches.delete(key);
      }
    }

    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  if (req.method !== 'GET') return;

  if (url.origin !== self.location.origin) {
    if (!CDN.test(url.hostname)) return;

    event.respondWith((async () => {
      const cache = await caches.open(VER);
      const hit = await cache.match(req);

      const net = fetch(req).then(async (response) => {
        if (response.ok || response.type === 'opaque') {
          await cache.put(req, response.clone());
        }
        return response;
      });

      if (hit) {
        net.catch(() => {});
        return hit;
      }

      return net;
    })());

    return;
  }

  const code =
    req.mode === 'navigate' ||
    CODE.test(url.pathname) ||
    url.pathname.endsWith('/');

  event.respondWith((async () => {
    const cache = await caches.open(VER);
    const hit = await cache.match(req);

    const net = fetch(
      req,
      code ? { cache: 'no-cache' } : undefined
    ).then(async (response) => {
      if (response.ok) {
        await cache.put(req, response.clone());
      }
      return response;
    });

    if (code) {
      if (!hit) return net;

      const response = await Promise.race([
        net.catch(() => null),
        timeout(3500)
      ]);

      if (response) return response;

      net.catch(() => {});
      return hit;
    }

    if (hit) {
      net.catch(() => {});
      return hit;
    }

    return net;
  })());
});
