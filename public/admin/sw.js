// Only generic, signed-out assets. Never store responses to administrative requests.
const CACHE_NAME = "revant-super-admin-shell-v5";
const OFFLINE_URL = "/admin/offline.html";
const SHELL = [
  OFFLINE_URL, "/admin/offline-store.js", "/admin/offline-view.js", "/admin/offline.css",
  "/admin/manifest.webmanifest", "/images/revant-box-mark-192.png",
  "/images/revant-box-mark-512.png", "/fonts/dm-sans-latin.woff2",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME)
    .then((cache) => cache.addAll(SHELL.map(path =>
      new Request(path, { credentials: "omit", cache: "reload", redirect: "error" }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys
    .filter((key) => key.startsWith("revant-super-admin-shell-") && key !== CACHE_NAME)
    .map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/admin/api/")) return;
  if (SHELL.includes(url.pathname) && !url.search) {
    event.respondWith(caches.match(request).then((cached) => cached || fetch(request)));
    return;
  }
  const isAdminPage = url.pathname === "/admin" || url.pathname.startsWith("/admin/");
  if (request.mode === "navigate" && isAdminPage) {
    event.respondWith(fetch(request).catch(async () => (await caches.match(OFFLINE_URL)) || Response.error()));
  }
});
