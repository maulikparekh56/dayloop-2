const CACHE_PREFIX = "daily-planner-runtime";
const buildId = new URL(self.location.href).searchParams.get("build") || "development";
const CACHE_NAME = `${CACHE_PREFIX}-${buildId.replace(/[^a-zA-Z0-9_-]/g, "-").slice(-80)}`;
const APP_SHELL = ["/", "/manifest.json", "/favicon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("daily-planner-") && key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const request = event.request;
  // Account and team data must never be stored in the shared cache or served to the next person on this device.
  if (new URL(request.url).pathname.startsWith("/api/")) return;
  const isNavigation = request.mode === "navigate";
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (isNavigation) return (await caches.match("/")) || Response.error();
        return Response.error();
      }),
  );
});