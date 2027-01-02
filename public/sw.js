/*
 * Offline-first navigation for the Android WebView and installed PWA.
 * Cache successful authenticated pages, never login redirects or API responses.
 */
const CACHE_PREFIX = "offorodo-shell-";
const CACHE_NAME = `${CACHE_PREFIX}v6`;
/* Private data is never kept: API replies, stored files and link previews. */
const PRIVATE = /^\/(api|blob|link-preview)(\/|$)/;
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
        if (!PRIVATE.test(new URL(request.url).pathname) && !(await current.match(request, { ignoreVary: true }))) {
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

const buildOf = (html) => html.match(/<meta name="build" content="([^"]+)"/)?.[1];

/* Scripts and styles a page needs. Tags give full paths; the page data lists more without "/_next/". */
async function saveAssets(cache, html) {
  // Folders like (app) are part of the path.
  for (const asset of new Set(Array.from(html.matchAll(/static\/(?:chunks|css|media)\/[^"'\\\s<>]+?\.(?:js|css|woff2)/g), (m) => m[0]))) {
    const assetUrl = new URL(`/_next/${asset}`, self.location.origin).href;
    if (!(await cache.match(assetUrl, { ignoreVary: true }))) await cache.add(assetUrl).catch(() => {});
  }
}

/* A page opened from its saved copy asks whether a newer deploy is out. Save it whole, then say so. */
async function check(path, build, client) {
  try {
    const url = new URL(path, self.location.origin);
    if (url.origin !== self.location.origin || PRIVATE.test(url.pathname)) return;
    const response = await fetch(url.href, { credentials: "same-origin", cache: "no-cache", headers: { Accept: "text/html" } });
    if (!response.ok || response.redirected || response.type !== "basic") return;
    const html = await response.clone().text();
    const latest = buildOf(html);
    if (!latest || latest === build) return;
    const cache = await caches.open(CACHE_NAME);
    await saveAssets(cache, html);
    await cache.put(new Request(url.href), response);
    client?.postMessage({ type: "updated", build: latest });
  } catch { /* offline or storage full: the saved copy stays */ }
}

/* Pages that must open offline. In-app navigation never requests their HTML, so fetch it here. */
const WARM = ["/dashboard", "/notes", "/projects", "/bookmarks", "/collections", "/reading", "/library", "/admin", "/themes", "/infrastructure", "/settings", "/trash"];

async function warm(extra = []) {
  const cache = await caches.open(CACHE_NAME);
  for (const path of [...WARM, ...extra]) {
    try {
      const url = new URL(path, self.location.origin).href;
      // Article pages are stored once; the main pages are refreshed each time.
      if (extra.includes(path) && (await cache.match(url, { ignoreVary: true }))) continue;
      const response = await fetch(url, { credentials: "same-origin" });
      if (!response.ok || response.redirected || response.type !== "basic") continue;
      const html = await response.clone().text();
      await cache.put(new Request(url), response);
      await saveAssets(cache, html);
    } catch { /* offline or storage full: try again next time */ }
  }
}

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "warm") event.waitUntil(warm(event.data.paths));
  if (event.data && event.data.type === "check") event.waitUntil(check(event.data.path, event.data.build, event.source));
});

/* Slow internet: a tab change waits this long, then the saved page opens instead. */
const SLOW_MS = 2000;

async function switchPage(request, path) {
  const cache = await caches.open(CACHE_NAME);
  const saved = await cache.match(new Request(new URL(path, self.location.origin).href), { ignoreVary: true });
  // Nothing saved to fall back on, so keep waiting for the network.
  if (!saved) return fetch(request);
  let timer;
  const slow = new Promise((resolve) => { timer = setTimeout(() => resolve(Response.error()), SLOW_MS); });
  // A failed reply makes the app load the page itself, which is answered from the saved copy
  // and refreshed in the background.
  try { return await Promise.race([fetch(request), slow]); }
  catch { return Response.error(); }
  finally { clearTimeout(timer); }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  // API responses, authentication endpoints and private files are always online-only.
  if (PRIVATE.test(url.pathname)) return;

  // Moving between tabs asks for page data, not a whole page. Loading ahead is left alone.
  if (request.headers.get("RSC") === "1" && !request.headers.get("Next-Router-Prefetch")) {
    event.respondWith(switchPage(request, url.pathname));
    return;
  }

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
    // Build files carry a hash in their name and never change, so a saved copy needs no second download.
    if (url.pathname.startsWith("/_next/static/")) {
      const saved = await cachedPromise;
      if (saved) return saved;
    }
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
