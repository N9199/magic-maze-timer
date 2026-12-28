const CACHE = "magic-maze-timer-v1";
const files = ["./", "./index.html", "./style.css", "./app.mjs", "./timer.mjs",
  "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(files)));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key =>
    key.startsWith("magic-maze-timer-") && key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET" || !files.some(path =>
    new URL(path, self.registration.scope).href === event.request.url)) return;
  // Keep the app usable without a connection, while updating when online.
  event.respondWith(fetch(event.request).then(response => {
    if (response.ok) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then(cache => cache.put(event.request, copy)));
    }
    return response;
  }).catch(() => caches.match(event.request).then(response =>
    response || (event.request.mode === "navigate" ? caches.match("./index.html") : Response.error()))));
});
