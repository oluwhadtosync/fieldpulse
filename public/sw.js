// FieldPulse AI - Progressive Web App Service Worker
// Version 3.0.0 - Firebase AI Logic Hybrid On-Device + Cloud Architecture (#BuildHybridAI)

const CACHE_NAME = 'fieldpulse-pwa-v3.0.0';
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
      console.log('[Service Worker] Precaching v3.0.0 assets');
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

// Fetch: Network-First for core application shell, offline fallback for disaster resilience
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Non-GET requests bypass cache
  if (req.method !== 'GET') {
    return;
  }

  // Firebase remote APIs (firestore, identitytoolkit, generativelanguage, etc.): Network only
  if (
    url.hostname.includes('firebase') ||
    url.hostname.includes('googleapis.com') ||
    url.hostname.includes('gstatic.com') ||
    url.pathname.startsWith('/api/')
  ) {
    return;
  }

  // Network-First strategy for core app shell (HTML, CSS, JS)
  // When online, always delivers the latest code from the server.
  // If connection is severed (offline triage / severed grid), falls back to cached assets.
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
