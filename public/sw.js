/*
 * Offline-first cache for the Android WebView and installed PWA.
 *
 * Navigations use stale-while-revalidate: show the last successful page
 * immediately, fetch the current Vercel page in the background, and use that
 * refreshed page on the next launch/navigation. API requests are never cached.
 */
const CACHE_PREFIX = "offorodo-shell-";
const CACHE_NAME = `${CACHE_PREFIX}v2`;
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

  // Never cache mutations, cross-origin content, or API/auth data requests.
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  const isNavigation = request.mode === "navigate";
  const isStatic = STATIC_EXACT.has(url.pathname) ||
    STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));

  if (!isNavigation && !isStatic) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);

    if (isNavigation && cached) {
      // Return immediately; refresh the stored page without blocking startup.
      const refresh = fetchAndCache(request, cache).catch(() => undefined);
      event.waitUntil(refresh);
      return cached;
    }

    if (isStatic && cached) {
      // Hashed Next.js assets are immutable; refresh opportunistically.
      const refresh = fetchAndCache(request, cache).catch(() => undefined);
      event.waitUntil(refresh);
      return cached;
    }

    try {
      return await fetchAndCache(request, cache);
    } catch (error) {
      if (isNavigation) {
        const fallback = await cache.match("/dashboard") || await cache.match("/login");
        if (fallback) return fallback;
      }
      throw error;
    }
  })());
});
