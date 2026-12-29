const BUILD = "__BUILD__";
const CACHE = "magic-maze-timer-" + BUILD;
const assets = /*__ASSETS__*/[];
const url = path => new URL(path, self.registration.scope).href;
const index = url("./index.html");
const isCurrent = async response => response.ok && (await response.clone().text()).includes('data-build="' + BUILD + '"');
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const page = await fetch(index + "?build=" + BUILD, {cache: "reload"});
    if (!await isCurrent(page)) throw Error("Mismatched HTML build");
    await cache.put(index, page);
    await cache.addAll(assets.map(path => new Request(url(path), {cache: "reload"})));
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key =>
    key.startsWith("magic-maze-timer-") && key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});
async function rangeResponse(cached, range) {
  const bytes = await cached.arrayBuffer();
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  const invalid = () => new Response(null, {status:416,headers:{"Content-Range":"bytes */"+bytes.byteLength}});
  if (!match || (!match[1] && !match[2])) return invalid();
  const start = match[1] ? Number(match[1]) : Math.max(0, bytes.byteLength - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), bytes.byteLength-1) : bytes.byteLength-1;
  if (start > end || start >= bytes.byteLength) return invalid();
  return new Response(bytes.slice(start,end+1), {status:206,headers:{
    "Content-Type":"audio/mpeg","Accept-Ranges":"bytes",
    "Content-Range":`bytes ${start}-${end}/${bytes.byteLength}`,
    "Content-Length":String(end-start+1)
  }});
}
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const path = new URL(request.url);
  if (request.mode === "navigate" && [new URL(index).pathname,new URL(self.registration.scope).pathname].includes(path.pathname) && path.origin === new URL(index).origin) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const response = await fetch(request,{cache:"no-cache"});
        if (await isCurrent(response)) await cache.put(index,response.clone());
        if (response.ok) return response;
        return await cache.match(index) || response;
      } catch { return await cache.match(index) || Response.error(); }
    })());
    return;
  }
  if (!assets.some(asset => url(asset) === request.url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request.url);
    const range = request.headers.get("Range");
    if (cached && range && path.pathname.endsWith(".mp3")) return rangeResponse(cached,range);
    if (cached) return cached;
    return fetch(request);
  })());
});
