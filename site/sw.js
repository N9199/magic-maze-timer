const CACHE = "magic-maze-timer-v5";
const files = ["./", "./index.html", "./style.css?v=5", "./app.mjs?v=5", "./timer.mjs?v=5", "./alarm.mjs?v=5", "./alarm.mp3?v=5",
  "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(files.map(path => new Request(new URL(path, self.registration.scope), {cache: "reload"})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key =>
    key.startsWith("magic-maze-timer-") && key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET" || !files.some(path =>
    new URL(path, self.registration.scope).href === event.request.url)) return;
  // Safari may request a byte range when playing audio, even a very small
  // file. Serve it from the full offline copy rather than caching partial data.
  const range = event.request.headers.get("Range");
  if (range && new URL(event.request.url).pathname.endsWith("/alarm.mp3")) {
    event.respondWith(caches.match(event.request.url).then(async cached => {
      if (!cached) return fetch(event.request);
      const bytes = await cached.arrayBuffer();
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match || (!match[1] && !match[2])) return new Response(null, {
        status: 416, headers: {"Content-Range": "bytes */" + bytes.byteLength}
      });
      const start = match[1] ? Number(match[1]) : Math.max(0, bytes.byteLength - Number(match[2]));
      const end = match[1] && match[2] ? Math.min(Number(match[2]), bytes.byteLength - 1) : bytes.byteLength - 1;
      if (start > end || start >= bytes.byteLength) return new Response(null, {
        status: 416, headers: {"Content-Range": "bytes */" + bytes.byteLength}
      });
      return new Response(bytes.slice(start, end + 1), {status: 206, headers: {
        "Content-Type": "audio/mpeg", "Accept-Ranges": "bytes",
        "Content-Range": `bytes ${start}-${end}/${bytes.byteLength}`,
        "Content-Length": String(end - start + 1)
      }});
    }));
    return;
  }
  // Keep the app usable without a connection, while updating when online.
  event.respondWith(fetch(event.request, {cache: "no-cache"}).then(response => {
    if (response.ok && response.status !== 206) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then(cache => cache.put(event.request, copy)));
    }
    return response;
  }).catch(() => caches.match(event.request).then(response =>
    response || (event.request.mode === "navigate" ? caches.match("./index.html") : Response.error()))));
});
