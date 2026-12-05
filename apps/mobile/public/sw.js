const STATIC_CACHE = 'campus-fuel-static-v2';
const PAGE_CACHE = 'campus-fuel-pages-v2';
const MAX_STATIC_ENTRIES = 60;

const PRECACHE_URLS = [
  '/offline.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
];

// Sensitive or live-state endpoints must NEVER be served from stale cache or persisted in CacheStorage.
const SENSITIVE_API_PREFIXES = [
  '/api/auth',
  '/api/orders',
  '/api/payments',
  '/api/admin',
  '/api/notifications',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  const allowed = new Set([STATIC_CACHE, PAGE_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => !allowed.has(k)).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > maxEntries) {
    await Promise.all(keys.slice(0, keys.length - maxEntries).map((k) => cache.delete(k)));
  }
}

function isSensitiveRequest(request, url) {
  if (request.headers.has('Authorization')) return true;
  return SENSITIVE_API_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
}

function isStaticAsset(request, url) {
  if (url.pathname.startsWith('/_expo/static/')) return true;
  if (url.pathname.startsWith('/icons/')) return true;
  if (url.pathname.startsWith('/assets/')) return true;
  return ['style', 'script', 'font', 'image'].includes(request.destination);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // 1. Sensitive / live order / payment / auth APIs: strictly network-only (no caching).
  if (isSensitiveRequest(request, url)) {
    event.respondWith(
      fetch(request).catch(
        () =>
          new Response(JSON.stringify({ error: 'Network unavailable. Live data requires a connection.' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
          })
      )
    );
    return;
  }

  // 2. Public config / release endpoints: network-first, only use fallback when offline.
  if (url.pathname.startsWith('/api/public/')) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok && !url.pathname.startsWith('/api/public/qr/')) {
            const copy = res.clone();
            caches.open(PAGE_CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // 3. HTML page navigations: network-first with offline.html fallback.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(PAGE_CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          return caches.match('/offline.html');
        })
    );
    return;
  }

  // 4. Static assets (bundles, fonts, icons): cache-first with background trim.
  if (isStaticAsset(request, url)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches
              .open(STATIC_CACHE)
              .then((cache) => cache.put(request, copy).then(() => trimCache(STATIC_CACHE, MAX_STATIC_ENTRIES)))
              .catch(() => {});
          }
          return res;
        });
      })
    );
    return;
  }

  // 5. Default: network-first.
  event.respondWith(fetch(request).catch(() => caches.match(request)));
});

// Web Push Notification Delivery
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Petro',
    body: 'Your order status has been updated.',
    url: '/orders',
    tag: 'campusfuel-order',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  const options = {
    body: payload.body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: payload.tag || (payload.orderId ? `campusfuel-order-${payload.orderId}` : 'campusfuel-order'),
    renotify: true,
    data: {
      url: payload.url || '/orders',
      orderId: payload.orderId || null,
      orderCode: payload.orderCode || null,
      status: payload.status || null,
    },
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

// Notification Click Handling: focus existing window or open target order URL
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetPath = event.notification?.data?.url || '/orders';
  const targetUrl = new URL(targetPath, self.location.origin).toString();

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          return client.focus().then(() => {
            if ('navigate' in client) {
              return client.navigate(targetUrl);
            }
            return client;
          });
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
