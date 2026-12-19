/* Λειτουργία χωρίς σήμα: κρατά αντίγραφο της σελίδας στη συσκευή. Οι κάρτες μένουν στο IndexedDB της συσκευής. */
const CACHE = "kartes-v1.0";
const FILES = ["./", "./index.html", "./apkg.js", "./manifest.webmanifest", "./apple-touch-icon.png", "./icon-192.png", "./icon-512.png",
  "./lib/fsrs.js", "./lib/fflate.js", "./lib/fzstd.js", "./lib/sql-wasm.js", "./lib/sql-wasm.wasm"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("kartes-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  /* Πρώτα δίκτυο (για να έρχονται οι ενημερώσεις), αλλιώς το αποθηκευμένο αντίγραφο. */
  e.respondWith(
    fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match("./index.html")))
  );
});
