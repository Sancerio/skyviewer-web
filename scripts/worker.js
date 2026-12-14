// The build supplies entries and revision. Scope both storage and fetches to
// this app. Other GitHub Pages projects share the same Cache Storage origin.
const scope = self.registration.scope;
const prefix = "skyviewer:" + scope + ":";
const current = prefix + revision;
const absolute = (path) => new URL(path, scope).href;
const urls = new Set(entries.map(([path]) => absolute(path)));
const shell = absolute("index.html");

async function saveRelease() {
  const cache = await caches.open(current);
  // A mixed deployment or interrupted download must not replace a working map.
  await cache.addAll(
    entries.map(
      ([path, integrity]) =>
        new Request(absolute(path), {
          cache: "reload",
          integrity,
          credentials: "omit",
        }),
    ),
  );
}

// Let existing windows finish using their version before switching releases.
self.addEventListener("install", (event) => event.waitUntil(saveRelease()));
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(prefix) && key !== current)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  ),
);

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  url.hash = "";
  if (request.mode === "navigate") url.search = "";
  const key = url.href === scope ? shell : url.href;
  if (!urls.has(key)) return;
  event.respondWith(
    caches
      .match(key, { cacheName: current })
      .catch(() => undefined)
      .then((hit) => hit || fetch(request)),
  );
});

self.addEventListener("message", (event) => {
  if (event.data !== "check-offline" || !event.ports[0]) return;
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(current);
        const saved = new Set(
          (await cache.keys()).map((request) => request.url),
        );
        if (Array.from(urls).some((url) => !saved.has(url)))
          await saveRelease();
        event.ports[0].postMessage(true);
      } catch {
        event.ports[0].postMessage(false);
      }
    })(),
  );
});
