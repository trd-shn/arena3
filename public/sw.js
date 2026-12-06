const SHELL_CACHE = 'mesaj-shell-v3';
const ASSET_CACHE = 'mesaj-assets-v3';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    const root = new URL('./', self.registration.scope).href;
    await cache.addAll([root, `${root}manifest.webmanifest`, `${root}icons/icon-192.png`]);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keep = new Set([SHELL_CACHE, ASSET_CACHE]);
    for (const key of await caches.keys()) {
      if (!keep.has(key)) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;

  // Never cache audio/video blobs: avoids stale mixes and filling device storage.
  if (path.includes('/audio/') || path.includes('/videos/')) return;

  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        if (fresh.ok) {
          const cache = await caches.open(SHELL_CACHE);
          cache.put(new URL('./', self.registration.scope).href, fresh.clone());
        }
        return fresh;
      } catch {
        const cache = await caches.open(SHELL_CACHE);
        return (await cache.match(new URL('./', self.registration.scope).href)) || Response.error();
      }
    })());
    return;
  }

  const cacheable = /\/assets\/.+\.(js|css|woff2?|png|svg)$/.test(path) || path.includes('/icons/') || path.endsWith('manifest.webmanifest');
  if (!cacheable) return;

  event.respondWith((async () => {
    const cache = await caches.open(ASSET_CACHE);
    const hit = await cache.match(req);
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  })());
});
