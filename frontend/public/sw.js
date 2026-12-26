const CACHE_NAME = "everyday-tamil-v3";
const APP_SHELL = ["/", "/learn", "/favicon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {}),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  const isSameOrigin = url.origin === self.location.origin;
  const isApiSubdomain = url.hostname === `api.${self.location.hostname}`;
  if (!isSameOrigin && !isApiSubdomain) return;

  // Immutable hashed assets & audio MP3s: cache-first forever.
  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/audio/") || (isSameOrigin && url.pathname === "/favicon.svg")) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const fresh = await fetch(request);
        if (fresh.ok && fresh.status === 200) {
          cache.put(request, fresh.clone());
        }
        return fresh;
      }),
    );
    return;
  }

  // Navigation routes: network-first so new deployments appear immediately, falling back to cache offline.
  if (request.mode === "navigate") {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const fresh = await fetch(request);
          if (fresh.ok && fresh.status === 200) {
            cache.put(request, fresh.clone());
          }
          return fresh;
        } catch {
          return (await cache.match(request)) || (await cache.match("/")) || Response.error();
        }
      }),
    );
    return;
  }

  // API JSON: stale-while-revalidate for instant low-latency loads.
  if (url.pathname.startsWith("/api/v1/")) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        const network = fetch(request)
          .then((res) => {
            if (res.ok && res.status === 200) {
              cache.put(request, res.clone());
            }
            return res;
          })
          .catch(() => cached || Response.error());
        return cached || network;
      }),
    );
  }
});
