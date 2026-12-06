/* Ledgerly service worker — generated at build time. Makes the app work offline. */
const VERSION = "__VERSION__";
const PRECACHE = __PRECACHE__;
const CACHE = `ledgerly-${VERSION}`;

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Add files one by one so a single failure does not abort the whole install.
    await Promise.all(PRECACHE.map((url) => cache.add(new Request(url, { cache: "reload" })).catch(() => undefined)));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith("ledgerly-") && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    // Pages: try the network for updates, fall back to the cached app when offline.
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) (await caches.open(CACHE)).put("./index.html", response.clone());
        return response;
      } catch {
        return (await caches.match("./index.html", { ignoreSearch: true })) || (await caches.match(request)) || Response.error();
      }
    })());
    return;
  }

  // Files: cache first (they are versioned by the build), then network.
  event.respondWith((async () => {
    const cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok) (await caches.open(CACHE)).put(request, response.clone());
    return response;
  })());
});
