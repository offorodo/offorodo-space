/*
 * Offline-first cache for the Android WebView and installed PWA.
 * Navigations return the last successful page immediately while refreshing
 * it from Vercel in the background. API requests are never cached.
 */
const CACHE_PREFIX = "offorodo-shell-";
const CACHE_NAME = `${CACHE_PREFIX}v3`;
const STATIC_PREFIXES = ["/_next/static/", "/fonts/"];
const STATIC_EXACT = new Set(["/manifest.webmanifest"]);

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    await caches.open(CACHE_NAME);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function fetchAndCache(request, cache) {
  const response = await fetch(request);
  if (response.ok && response.type === "basic") {
    await cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  // Keep API responses, authentication endpoints, and mutations online-only.
  if (url.pathname.startsWith("/api/")) return;

  const navigation = request.mode === "navigate";
  const staticAsset = STATIC_EXACT.has(url.pathname) ||
    STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
  if (!navigation && !staticAsset) return;

  const cachePromise = caches.open(CACHE_NAME);
  const cachedPromise = cachePromise.then((cache) => cache.match(request));
  const refreshPromise = cachePromise
    .then((cache) => fetchAndCache(request, cache))
    .catch(() => undefined);

  // Extend the fetch event now, not after an asynchronous cache lookup.
  event.waitUntil(refreshPromise);
  event.respondWith((async () => {
    const cached = await cachedPromise;
    if (cached) return cached;
    const fresh = await refreshPromise;
    if (fresh) return fresh;

    if (navigation) {
      const cache = await cachePromise;
      const fallback = await cache.match("/dashboard") || await cache.match("/login");
      if (fallback) return fallback;
    }
    return Response.error();
  })());
});
