// FieldPulse AI - Progressive Web App Service Worker
// Version 2.9.0 - Firebase Anonymous Auth Guest Mode & Seamless Credential Linking

const CACHE_NAME = 'fieldpulse-pwa-v2.9.0';
const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/app.css',
  '/app.js',
  '/manifest.json',
  '/icon.svg',
  '/icon-192.png',
  '/icon-512.png'
];

// Install: Cache core application assets & skip waiting immediately
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[Service Worker] Precaching v2.2.0 assets');
      return cache.addAll(PRECACHE_ASSETS);
    })
  );
});

// Activate: Immediately purge all old caches & claim clients
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((name) => {
          if (name !== CACHE_NAME) {
            console.log('[Service Worker] Deleting outdated cache:', name);
            return caches.delete(name);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch: Network-First for app shell, offline fallback for disaster resilience
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Non-GET requests bypass cache
  if (req.method !== 'GET') {
    return;
  }

  // API calls & Auth Callback: Network only, with offline JSON fallback for API
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/')) {
    event.respondWith(
      fetch(req).catch(() => {
        return new Response(JSON.stringify({
          offline: true,
          error: 'Operating in severed grid mode (Offline). Telemetry queued locally.'
        }), {
          headers: { 'Content-Type': 'application/json; charset=utf-8' }
        });
      })
    );
    return;
  }

  // Network-First strategy for core app shell (HTML, CSS, JS)
  // When online, always delivers the latest code from the server.
  // If connection is severed (offline triage), falls back to cached assets.
  event.respondWith(
    fetch(req).then((networkResponse) => {
      if (networkResponse && networkResponse.status === 200) {
        const responseToCache = networkResponse.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(req, responseToCache);
        });
      }
      return networkResponse;
    }).catch(() => {
      return caches.match(req).then((cachedResponse) => {
        if (cachedResponse) {
          return cachedResponse;
        }
        if (req.mode === 'navigate') {
          return caches.match('/index.html');
        }
      });
    })
  );
});
