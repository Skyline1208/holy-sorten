/* Service Worker: App offline verfügbar machen.
 * - App-Dateien: aus dem Speicher, im Hintergrund aktualisiert
 * - Produktfotos aus dem Shop: einmal geladen, dann auch offline da
 * - Shopdaten (products.json): immer frisch aus dem Netz (die App hat
 *   die letzte Liste selbst gespeichert)
 * Bei Änderungen an den App-Dateien VERSION hochzählen.
 */
const VERSION = "holy-app-2";
const BILDER = "holy-bilder-1";
const APP_DATEIEN = [
  "./", "index.html", "app.css", "app.js", "manifest.webmanifest",
  "bilder/holy-logo.png", "bilder/apple-touch-icon.png", "bilder/icon-192.png",
  "bilder/icon-512.png", "schriften/Archivo.woff2", "schriften/Instrument-Sans.woff2",
];

self.addEventListener("install", (e) => {
  // cache: "reload" = am Browser-Zwischenspeicher vorbei, damit ein Update wirklich die neuen Dateien holt
  e.waitUntil(caches.open(VERSION)
    .then((c) => c.addAll(APP_DATEIEN.map((u) => new Request(u, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((namen) => Promise.all(namen.filter((n) => n !== VERSION && n !== BILDER).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;

  if (url.pathname.endsWith("/products.json")) return; // immer Netz

  if (url.hostname === "cdn.shopify.com" || (url.hostname.endsWith("holy.com") && url.pathname.includes("/cdn/"))) {
    e.respondWith(
      caches.open(BILDER).then(async (c) => {
        const treffer = await c.match(e.request);
        if (treffer) return treffer;
        const antwort = await fetch(e.request);
        if (antwort.ok || antwort.type === "opaque") c.put(e.request, antwort.clone());
        return antwort;
      })
    );
    return;
  }

  if (url.origin === location.origin) {
    e.respondWith(
      caches.open(VERSION).then(async (c) => {
        const treffer = await c.match(e.request, { ignoreSearch: true });
        const netz = fetch(e.request).then((a) => { if (a.ok) c.put(e.request, a.clone()); return a; }).catch(() => treffer);
        return treffer || netz;
      })
    );
  }
});
