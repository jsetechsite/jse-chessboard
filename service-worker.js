const CACHE_NAME = 'galathea-galilee-chess-v3';
const CORE_ASSETS = ['./', './index.html', './meow.mp3'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(CORE_ASSETS.map(async (asset) => {
      try { await cache.add(asset); } catch (_) { /* Keep install resilient on subpath hosts. */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith('galathea-galilee-chess-') && name !== CACHE_NAME).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const isCatImage = url.hostname === 'cataas.com';
  const isImage = request.destination === 'image' || isCatImage;
  const isSameOrigin = url.origin === self.location.origin;
  if (!isSameOrigin && !isImage) return;

  if (isCatImage) {
    // Cataas returns a random cat. Refresh from network when online, but keep the
    // most recently fetched cat available when offline (ignore transient query params).
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cacheKey = new Request('https://cataas.com/cat?width=720&height=720&fit=cover');
      try {
        const response = await fetch(request);
        if (response && (response.ok || response.type === 'opaque')) {
          await cache.put(cacheKey, response.clone());
        }
        return response;
      } catch (_) {
        return (await cache.match(cacheKey)) || new Response('', { status: 503, statusText: 'Cat image unavailable offline' });
      }
    })());
    return;
  }

  if (isSameOrigin) {
    // App shell and local assets: cache-first for reliable offline startup.
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response && response.ok) await cache.put(request, response.clone());
        return response;
      } catch (_) {
        if (request.mode === 'navigate') return (await cache.match('./index.html')) || Response.error();
        return Response.error();
      }
    })());
    return;
  }

  // Other remote image assets used by the app: cache each successfully loaded image.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response && (response.ok || response.type === 'opaque')) await cache.put(request, response.clone());
      return response;
    } catch (_) {
      return Response.error();
    }
  })());
});
