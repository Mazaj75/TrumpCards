// Makes the game installable and playable offline.
// Pages and code come from the network when it is fast enough, so updates show up on their own.
// Pictures, fonts and sounds come from the cache at once and are checked for a newer version in the background.
// Publishing replaces v1 with the commit, so every push refreshes them too.
importScripts("files.js");
const CACHE = "trumpcards-v1";
const checked = new Set(); // pictures already checked since the worker started

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(self.FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith("trumpcards-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  const media = /\.(webp|png|woff2|wav)$/.test(url.pathname);
  e.respondWith(media ? cacheThenRefresh(e) : networkFirst(e.request));
});

async function cacheThenRefresh(event) {
  const cached = await caches.match(event.request, { ignoreSearch: true });
  if (!cached) return fetchAndStore(event.request, true);
  if (!checked.has(event.request.url)) {
    checked.add(event.request.url);
    event.waitUntil(fetchAndStore(event.request, true).catch(() => checked.delete(event.request.url)));
  }
  return cached;
}

async function networkFirst(request) {
  const cached = await caches.match(request, { ignoreSearch: true });
  if (!cached) return fetchAndStore(request, true);
  const timeout = new Promise((resolve) => setTimeout(resolve, 2500, cached));
  return Promise.race([fetchAndStore(request, true).catch(() => cached), timeout]);
}

// GitHub Pages lets browsers keep files for 10 minutes. "fresh" asks the server anyway.
async function fetchAndStore(request, fresh = false) {
  const response = await (fresh ? fetch(request.url, { cache: "no-cache" }) : fetch(request));
  if (response.ok) (await caches.open(CACHE)).put(request, response.clone());
  return response;
}
