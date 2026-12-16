// Only the public fallback is stored. The app always starts with a fresh
// session check. Never intercept API calls, downloads, photos or writes.
const prefix = "kinly-offline-";
const version = prefix + "1";
const fallback = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(version).then((cache) =>
      cache.add(
        new Request(new URL(fallback, self.location.origin), {
          credentials: "omit",
          cache: "reload",
        }),
      ),
    ),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(prefix) && key !== version)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

function isAppPage(request) {
  if (request.method !== "GET" || request.mode !== "navigate") return false;
  const url = new URL(request.url);
  return (
    url.origin === self.location.origin &&
    /^\/(?:kalender|aufgaben|familie|einstellungen|pip|kinder|$)(?:\/|$)/.test(
      url.pathname,
    )
  );
}
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (!isAppPage(request)) return;
  event.respondWith(
    fetch(request).catch(async () => {
      const cache = await caches.open(version);
      return (await cache.match(fallback)) ?? Response.error();
    }),
  );
});
