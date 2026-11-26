/**
 * TonyGists Lightweight Progressive Web App (PWA) Service Worker
 * Clean Network-First strategy for pages to guarantee fresh content
 * Stale-While-Revalidate only for static media assets (images, fonts)
 * Never caches JS/CSS entry bundles or stale HTML shells
 */

const CACHE_NAME = 'tonygists-cache-v7';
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

  // 2. Skip sensitive API, auth, payment endpoints, and versioned JS/CSS bundles
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/assets/') ||
    url.pathname === '/sw.js' ||
    url.hostname.includes('identitytoolkit') ||
    url.hostname.includes('securetoken') ||
    url.hostname.includes('firestore.googleapis.com')
  ) {
    return;
  }

  // 3. Stale-While-Revalidate for Static Media (Images, fonts)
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

  // 4. Network-First with cache: 'no-store' for HTML Navigation - Never serve a stale shell
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-store' }).catch(() => {
        return caches.match('/index.html') || caches.match('/');
      })
    );
  }
});
