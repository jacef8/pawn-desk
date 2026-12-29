/* keeps the desk working with no signal; always tries for the newest copy first */
const C = "pawndesk-202612291916-single-offer";
const CORE = [
  "./", "./index.html", "./phone.html", "./styles.css", "./scout-theme.css",
  "./js/market.js", "./js/app.js", "./js/ui.js", "./js/ui.js?v=1229.1916", "./js/api.js", "./js/search.js",
  "./js/pricing.js", "./js/storage.js", "./js/gold.js", "./js/catalog.js",
  "./metal-closes.json", "./js/metals.js", "./prices.json", "./prices-fallback.json",
  "./manifest.webmanifest", "./manifest-phone.webmanifest",
  "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png",
  "./icon-maskable-512.png", "./favicon.svg", "./favicon-32.png"
];
self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(C).then((c) => c.addAll(CORE)));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== C).map((x) => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: "no-store" }).then((r) => {
    const cp = r.clone();
    caches.open(C).then((c) => c.put(e.request, cp));
    return r;
  }).catch(() => caches.match(e.request).then((r) => {
    if (r) return r;
    if (e.request.mode === "navigate") return caches.match("./index.html");
    return Response.error();
  })));
});
