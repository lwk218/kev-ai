self.addEventListener("install", (e) => {
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(self.clients.claim());
});

// (opcional) cache básico
self.addEventListener("fetch", (e) => {
  // lo dejamos simple para evitar bugs
});