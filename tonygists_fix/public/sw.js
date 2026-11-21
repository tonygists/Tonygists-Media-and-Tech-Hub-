/**
 * TonyGists Lightweight Progressive Web App (PWA) Service Worker
 * Clean Network-First strategy for pages to guarantee fresh content
 * Stale-While-Revalidate only for immutable static assets (images, fonts)
 * Never caches stale loading spinners or auth credentials
 */

const CACHE_NAME = 'tonygists-cache-v6';
const ASSETS_TO_CACHE = [
  '/favicon.ico',
  '/favicon.png',
  '/favicon.jpg',
  '/manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE).catch((err) => {
        console.warn('[TonyGists SW] Asset pre-cache warning:', err);
      });
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((name) => {
          if (name !== CACHE_NAME) {
            console.log('[TonyGists SW] Purging obsolete cache:', name);
            return caches.delete(name);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // 1. Skip non-GET requests and non-http protocols
  if (request.method !== 'GET' || !url.protocol.startsWith('http')) {
    return;
  }

  // 2. Skip sensitive API, auth, and payment endpoints - always go network only
  if (
    url.pathname.startsWith('/api/') ||
    url.hostname.includes('identitytoolkit') ||
    url.hostname.includes('securetoken') ||
    url.hostname.includes('firestore.googleapis.com')
  ) {
    return;
  }

  // 3. Stale-While-Revalidate for Static Assets (Images, fonts, CSS)
  const isStaticMedia = 
    url.pathname.match(/\.(png|jpg|jpeg|svg|webp|woff|woff2|ico)$/i) ||
    url.hostname.includes('fonts.googleapis.com') ||
    url.hostname.includes('fonts.gstatic.com');

  if (isStaticMedia) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cachedResponse = await cache.match(request);
        const fetchPromise = fetch(request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            cache.put(request, networkResponse.clone()).catch(() => {});
          }
          return networkResponse;
        }).catch(() => cachedResponse);

        return cachedResponse || fetchPromise;
      })
    );
    return;
  }

  // 4. Network-First for HTML Navigation - Never freeze on a stale offline loading screen
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => {
        // Only if completely offline, fallback to cached index
        return caches.match('/index.html') || caches.match('/');
      })
    );
  }
});
