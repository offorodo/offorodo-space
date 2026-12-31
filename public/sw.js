/*
 * Offline-first navigation for the Android WebView and installed PWA.
 * Cache successful authenticated pages, never login redirects or API responses.
 */
const CACHE_PREFIX = "offorodo-shell-";
const CACHE_NAME = `${CACHE_PREFIX}v4`;
const OFFLINE_PAGE = "/offline.html";
const STATIC_PREFIXES = ["/_next/static/", "/fonts/"];
const STATIC_EXACT = new Set(["/manifest.webmanifest", OFFLINE_PAGE]);

function cacheKey(request) {
  const url = new URL(request.url);
  return new Request(new URL(url.pathname, self.location.origin).href);
}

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
    const previous = keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME);
    const current = await caches.open(CACHE_NAME);
    // Preserve the last working dashboard and its JS/CSS while the new version warms.
    for (const key of previous) {
      const old = await caches.open(key);
      for (const request of await old.keys()) {
        if (!(await current.match(request, { ignoreVary: true }))) {
          const response = await old.match(request, { ignoreVary: true });
          if (response) await current.put(request, response);
        }
      }
    }
    await Promise.all(previous.map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function cacheResponse(request, cache, response) {
  if (!response || !response.ok || response.type !== "basic" || response.redirected) return response;
  const finalUrl = new URL(response.url);
  if (finalUrl.origin !== self.location.origin || finalUrl.pathname === "/login") return response;
  const key = request.mode === "navigate" ? cacheKey(request) : request;
  try { await cache.put(key, response.clone()); } catch { /* A cache quota/storage issue must not break online navigation. */ }
  return response;
}

async function offlineFallback(cache) {
  const dashboard = await cache.match(
    new Request(new URL("/dashboard", self.location.origin).href),
    { ignoreVary: true }
  );
  if (dashboard) return dashboard;
  return (await cache.match(OFFLINE_PAGE)) || Response.error();
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  // API responses and authentication endpoints are always online-only.
  if (url.pathname.startsWith("/api/")) return;

  const navigation = request.mode === "navigate";
  const staticAsset = STATIC_EXACT.has(url.pathname) ||
    STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
  if (!navigation && !staticAsset) return;

  const cachePromise = caches.open(CACHE_NAME);
  const key = navigation ? cacheKey(request) : request;
  const cachedPromise = cachePromise.then((cache) =>
    cache.match(key, navigation ? { ignoreVary: true } : undefined)
  );
  const networkPromise = cachePromise.then(async (cache) => {
    const response = await fetch(request);
    return cacheResponse(request, cache, response);
  }).catch(() => null);

  // Extend the event lifetime synchronously; cached navigations remain instant.
  event.waitUntil(networkPromise.then(() => undefined));
  event.respondWith((async () => {
    const cached = await cachedPromise;
    if (cached) return cached;
    const fresh = await networkPromise;
    if (fresh) return fresh;
    if (navigation) return offlineFallback(await cachePromise);
    return Response.error();
  })());
});
