const CACHE_NAME = "eco-ferias-v4";
const APP_FILES = [
  "./",
  "./index.html",
  "./painel.html",
  "./style.css",
  "./login.js",
  "./painel.js",
  "./manifest.webmanifest",
  "./icon.svg",
  "./assets/banner-eco-park.jpeg",
  "./assets/banner-namorados.jpeg",
  "./assets/banner-contratando.jpeg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_FILES)));
});

self.addEventListener("fetch", (event) => {
  if (new URL(event.request.url).pathname.startsWith("/api/")) {
    event.respondWith(fetch(event.request));
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});
