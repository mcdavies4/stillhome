// Nolgic service worker: caches only static build assets and icons.
// Pages, API calls and wallet data always go to the network, so balances are never stale.
const CACHE = "nolgic-static-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  const isStatic = url.pathname.startsWith("/_next/static/") || /\.(png|svg|ico|webmanifest)$/.test(url.pathname);
  if (!isStatic) return;
  event.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(event.request).then((hit) =>
        hit || fetch(event.request).then((res) => {
          if (res.ok) cache.put(event.request, res.clone());
          return res;
        })
      )
    )
  );
});
