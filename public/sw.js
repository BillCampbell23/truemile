// TrueMile service worker — minimal app-shell cache so the Load Check
// screen keeps working (and the economics cache / save queue it relies on
// keep loading) with no network. Deliberately hand-rolled and small:
// nothing here should surprise a reader.
//
// BUMP RULE: any deploy that changes what this file caches or how it
// answers requests MUST bump CACHE (tm-v1 -> tm-v2 -> ...). The
// versioned name is what lets `activate` below delete the previous
// version's cache — without a bump, stale responses can linger
// indefinitely for installed clients.
const CACHE = 'tm-v1';
const PRECACHE_URLS = ['/', '/check', '/login'];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      // Best-effort: an auth redirect (e.g. '/' -> '/login' while logged
      // out) can make one of these fail to cache cleanly. That's fine —
      // navigations self-heal at fetch time below — so precaching must
      // not reject the whole install over one bad URL.
      Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(url)))
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await self.clients.claim();
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)));
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Only ever handle GET. POSTs are Next.js Server Actions — intercepting
  // them would break form submissions/mutations. Cross-origin requests
  // (Supabase) must also pass through untouched; this worker owns app-shell
  // caching only, never third-party data.
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigate(request));
    return;
  }

  const url = new URL(request.url);
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  // Everything else same-origin GET: passthrough, no caching. Keeps the
  // worker conservative — API routes / RSC payloads aren't given stale
  // data by us.
});

// Navigations: network-first so a driver with signal always sees the
// latest shell, but self-healing when offline — fall back to whatever we
// have cached for this exact URL, then '/check' (the offline-critical
// screen), then '/'.
async function handleNavigate(request) {
  try {
    const response = await fetch(request);
    const cache = await caches.open(CACHE);
    cache.put(request, response.clone());
    return response;
  } catch {
    const cache = await caches.open(CACHE);
    return (
      (await cache.match(request)) ||
      (await cache.match('/check')) ||
      (await cache.match('/')) ||
      Response.error()
    );
  }
}

// Static assets / icons: serve from cache immediately if present, refresh
// the cache in the background. Safe for hashed/versioned Next.js static
// assets and rarely-changing icon files.
async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      cache.put(request, response.clone());
      return response;
    })
    .catch(() => undefined);
  return cached || (await network) || Response.error();
}
