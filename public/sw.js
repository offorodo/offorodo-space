/*
 * Offline-first navigation for the Android WebView and installed PWA.
 * A successfully authenticated dashboard is cached for local Notes access.
 * Redirects to /login and API responses are never cached.
 */
const CACHE_PREFIX = "offorodo-shell-";
const CACHE_NAME = `${CACHE_PREFIX}v4`;
const OFFLINE_PAGE = "/offline.html";
const STATIC_PREFIXES = ["/_next/static/", "/fonts/"];
const STATIC_EXACT = new Set(["/manifest.webmanifest", OFFLINE_PAGE]);

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.add(OFFLINE_PAGE);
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

async function cacheResponse(request, cache, response) {
  if (!response || !response.ok || response.type !== "basic" || response.redirected) return response;
  const finalUrl = new URL(response.url);
  if (finalUrl.origin !== self.location.origin || finalUrl.pathname === "/login") return response;

  // Store navigations by pathname so query strings do not prevent offline hits.
  const key = request.mode === "navigate"
    ? new Request(new URL(new URL(request.url).pathname, self.location.origin).href)
    : request;
  await cache.put(key, response.clone());
  return response;
}

async function offlineFallback(cache) {
  const dashboard = await cache.match(new Request(new URL("/dashboard", self.location.origin).href));
  if (dashboard) return dashboard;
  return (await cache.match(OFFLINE_PAGE)) || Response.error();
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  // API/authentication requests must always reach the server and are never cached.
  if (url.pathname.startsWith("/api/")) return;

  const navigation = request.mode === "navigate";
  const staticAsset = STATIC_EXACT.has(url.pathname) ||
    STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
  if (!navigation && !staticAsset) return;

  const cachePromise = caches.open(CACHE_NAME);
  const key = navigation
    ? new Request(new URL(url.pathname, self.location.origin).href)
    : request;
  const cachedPromise = cachePromise.then((cache) => cache.match(key));

  if (navigation) {
    event.respondWith((async () => {
      const cache = await cachePromise;
      const cached = await cache.match(key);
      if (cached) {
        // Refresh in the background; never replace a good page with a login redirect.
        event.waitUntil(fetch(request)
          .then((response) => cacheResponse(request, cache, response))
          .catch(() => undefined));
        return cached;
      }
      try {
        const response = await fetch(request);
        await cacheResponse(request, cache, response);
        return response;
      } catch {
        return offlineFallback(cache);
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await cachedPromise;
    if (cached) {
      event.waitUntil(fetch(request)
        .then((response) => cacheResponse(request, awaitCache(), response))
        .catch(() => undefined));
      return cached;
    }
    try {
      const response = await fetch(request);
      const cache = await cachePromise;
      return await cacheResponse(request, cache, response);
    } catch {
      return Response.error();
    }
  })());
});

function awaitCache() {
  return caches.open(CACHE_NAME);
}
