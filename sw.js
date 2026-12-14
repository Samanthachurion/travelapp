// Trip Itinerary service worker: keeps the app shell so the saved trip opens offline.
// Only files from this site are cached. Google Maps/Places, Photon, Nominatim, Wikipedia/Wikidata, Supabase and /api/
// are never touched (Google's terms, and those answers must be fresh): the worker doesn't even answer those requests.
const CACHE = "itinerary-shell-v2";            // bump on every release that changes a shell file
const SHELL = [
  "/", "/index.html", "/style.css", "/pages.css", "/manifest.webmanifest",
  "/config.js", "/store.js", "/i18n.js", "/planner.js", "/budget.js", "/photos.js", "/ideas.js", "/hours.js",
  "/todo.js", "/share.js", "/auth.js", "/sync.js", "/app.js",
  "/icons/icon-192.png", "/icons/icon-512.png", "/icons/apple-touch-icon.png",
  "/how-it-works.html", "/resources.html",
];

self.addEventListener("install", (event) => {
  // One missing file must not block the install: add each on its own.
  event.waitUntil(
    caches.open(CACHE).then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function put(key, response) {
  if (response && response.ok && response.type === "basic") (await caches.open(CACHE)).put(key, response.clone());
  return response;
}

// Network first (new deploys show right away); the cached copy only when the network fails.
// Pages are stored under their address without the query: a sign-in return (?code=...) or ?trip=<id> must never
// end up as a Cache Storage key, and the page itself is the same file either way.
async function networkFirst(request, fallbackUrl) {
  const key = request.mode === "navigate" ? new URL(request.url).origin + new URL(request.url).pathname : request;
  try { return await put(key, await fetch(request)); }
  catch (e) {
    return (await caches.match(key, { ignoreSearch: request.mode === "navigate" }))
      || (fallbackUrl && await caches.match(fallbackUrl)) || Response.error();
  }
}

// Cached copy now, refreshed in the background for next time.
async function staleWhileRevalidate(request) {
  const hit = await caches.match(request);
  const fresh = fetch(request).then((r) => put(request, r)).catch(() => null);
  return hit || (await fresh) || Response.error();
}

self.addEventListener("fetch", (event) => {
  const req = event.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;   // outside services: not ours
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/.netlify/")) return;
  if (req.mode === "navigate") return event.respondWith(networkFirst(req, "/index.html"));
  if (/\.(js|html|webmanifest|json)$/.test(url.pathname)) return event.respondWith(networkFirst(req));
  event.respondWith(staleWhileRevalidate(req));   // css, icons, flags, fonts
});
