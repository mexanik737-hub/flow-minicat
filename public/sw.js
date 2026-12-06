/* eslint-disable no-restricted-globals */
/**
 * Локальный кеш посетителя: фото, шрифты и статика отдаются из CacheStorage,
 * страница — network-first (свежий каталог), с фолбэком на кеш при офлайне.
 *
 * __BUILD_VERSION__ заменяется на SHA коммита при сборке (scripts/finalize-sw.mjs):
 * после каждого деплоя кеш обновляется, старые версии удаляются.
 */
const VERSION = "__BUILD_VERSION__";
const PHOTO_CACHE = `photos-${VERSION}`;
const ASSET_CACHE = `assets-${VERSION}`;
const PAGE_CACHE = `pages-${VERSION}`;
const PHOTO_MAX = 600;
const ASSET_MAX = 200;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([PHOTO_CACHE, ASSET_CACHE, PAGE_CACHE]);
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => !keep.has(key)).map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.headers.has("range")) return;

  if (url.pathname.includes("/photos/")) {
    event.respondWith(cacheFirst(request, PHOTO_CACHE, PHOTO_MAX));
    return;
  }
  if (url.pathname.includes("/_assets/") || url.pathname.includes("/fonts/")) {
    event.respondWith(cacheFirst(request, ASSET_CACHE, ASSET_MAX));
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, PAGE_CACHE));
  }
});

async function trim(cache, max) {
  const keys = await cache.keys();
  if (keys.length <= max) return;
  await Promise.all(keys.slice(0, keys.length - max).map((key) => cache.delete(key)));
}

async function cacheFirst(request, cacheName, max) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response.ok) {
      await cache.put(request, response.clone());
      await trim(cache, max);
    }
    return response;
  } catch (error) {
    const fallback = await cache.match(request);
    return fallback || Response.error();
  }
}

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(request);
    if (cached) return cached;
    return (await cache.match("/")) || Response.error();
  }
}
