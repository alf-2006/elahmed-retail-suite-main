// ============================================================
// ElAhmed Retail Suite - Service Worker
// For offline support and caching
// ============================================================
const CACHE_VERSION = 'v4';
const STATIC_CACHE = `elahmed-static-${CACHE_VERSION}`;
const DYNAMIC_CACHE = `elahmed-dynamic-${CACHE_VERSION}`;
const KNOWN_CACHES = [STATIC_CACHE, DYNAMIC_CACHE];

// تُستبدَل هذه القائمة عند البناء (scripts/generate-sw-precache.mjs) بكل ملفات dist/assets،
// حتى تعمل كل صفحات التطبيق أوفلاين من أول زيارة.
// __PRECACHE_MANIFEST__
const PRECACHE_MANIFEST = [];

// Static assets to cache immediately
const STATIC_ASSETS = [
    '/',
    '/index.html',
    '/favicon.ico',
    '/manifest.json',
];

/**
 * يزيل الترويسات التي تُفسد المطابقة من الكاش أوفلاين:
 * Vary: Origin يجعل طلبات cors (الوحدات والأنماط) لا تجد النسخة المخزنة،
 * وcontent-encoding يصف ضغطًا لم يعد قائمًا بعد فك الضغط.
 */
async function sanitizeResponse(response) {
    if (!response) return response;
    const headers = new Headers(response.headers);
    ['vary', 'content-encoding', 'content-length', 'etag', 'last-modified',
        'connection', 'keep-alive', 'transfer-encoding', 'cache-control', 'date']
        .forEach((name) => headers.delete(name));
    try {
        const body = await response.blob();
        return new Response(body, { status: response.status, statusText: response.statusText, headers });
    } catch {
        return response;
    }
}

async function putInCache(cache, request, response) {
    const clean = await sanitizeResponse(response);
    await cache.put(request, clean);
}

/**
 * يستخرج روابط الـJS/CSS من صفحة index.html حتى تُخزَّن مع أول تثبيت،
 * وبذلك يعمل التطبيق أوفلاين من أول زيارة دون انتظار تصفح كل الصفحات.
 */
async function cacheShellAssets() {
    const response = await fetch('/index.html', { cache: 'no-cache' });
    if (!response || response.status !== 200) return;
    const html = await response.clone().text();
    const cache = await caches.open(STATIC_CACHE);
    await putInCache(cache, '/index.html', response.clone());
    const assets = Array.from(html.matchAll(/(?:src|href)="(\/?assets\/[^"]+)"/g), (m) => m[1]);
    await Promise.all(assets.map(async (asset) => {
        try {
            const assetResponse = await fetch(asset);
            if (assetResponse && assetResponse.status === 200) {
                await putInCache(cache, asset, assetResponse);
            }
        } catch {
            /* أصل غير متاح الآن - سيُخزَّن عند أول طلب */
        }
    }));
}

// Install event - cache static assets + the app shell bundles
self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(STATIC_CACHE);
        await Promise.all(STATIC_ASSETS.map(async (asset) => {
            try {
                await cache.add(asset);
            } catch {
                /* تجاهل الأصل غير المتاح */
            }
        }));
        try {
            await cacheShellAssets();
        } catch {
            /* بدون شبكة أثناء التثبيت */
        }
        await Promise.all(PRECACHE_MANIFEST.map(async (asset) => {
            try {
                const existing = await cache.match(asset);
                if (existing) return;
                const assetResponse = await fetch(asset);
                if (assetResponse && assetResponse.status === 200) {
                    await putInCache(cache, asset, assetResponse);
                }
            } catch {
                /* سيُخزَّن عند أول طلب */
            }
        }));
        await self.skipWaiting();
    })());
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(
            keys
                .filter((key) => !KNOWN_CACHES.includes(key))
                .map((key) => caches.delete(key)),
        );
        await self.clients.claim();
    })());
});

async function cacheResponse(request, response) {
    if (!response || response.status !== 200 || response.type === 'opaque') return;
    const cache = await caches.open(DYNAMIC_CACHE);
    await putInCache(cache, request, response.clone());
}

// Fetch event - serve from cache, fallback to network
self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);

    // Skip non-GET requests and cross-origin requests (fonts, CDNs)
    if (request.method !== 'GET' || url.origin !== self.location.origin) {
        return;
    }

    // Skip API requests (let them go to network)
    if (url.pathname.startsWith('/api/')) {
        return;
    }
    // Never cache the Vite dev server modules: cache-first there pins stale
    // code in the browser and even creates a second copy of React.
    if (
        url.pathname.startsWith('/src/') ||
        url.pathname.startsWith('/@') ||
        url.pathname.startsWith('/node_modules/')
    ) {
        return;
    }

    // For HTML pages - Network First with cached fallback
    if (request.headers.get('accept')?.includes('text/html')) {
        event.respondWith((async () => {
            try {
                const response = await fetch(request);
                await cacheResponse(request, response.clone());
                return response;
            } catch {
                const cached = await caches.match(request);
                return cached || (await caches.match('/index.html')) || (await caches.match('/'));
            }
        })());
        return;
    }

    // Only real static assets use Cache First; everything else goes to the
    // network so a fresh deployment is never masked by an old entry.
    const isStaticAsset = /\.(js|mjs|css|png|jpe?g|gif|svg|webp|ico|woff2?|ttf|otf|json|txt)$/i.test(url.pathname);
    if (!isStaticAsset) {
        return;
    }
    // For static assets - Cache First, then network
    event.respondWith((async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        try {
            const response = await fetch(request);
            await cacheResponse(request, response.clone());
            return response;
        } catch {
            return Response.error();
        }
    })());
});

// Background sync for offline actions
self.addEventListener('sync', (event) => {
    if (event.tag === 'sync-sales') {
        event.waitUntil(syncSales());
    }
});

async function syncSales() {
    // Get pending sales from IndexedDB and sync
}

// Push notifications
self.addEventListener('push', (event) => {
    const data = event.data?.json() || {};
    const options = {
        body: data.body || 'New notification',
        icon: '/logo.png',
        badge: '/favicon.ico',
        vibrate: [100, 50, 100],
        data: {
            url: data.url || '/',
        },
    };
    event.waitUntil(
        self.registration.showNotification(data.title || 'ElAhmed Retail', options),
    );
});

// Notification click
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    event.waitUntil(clients.openWindow(event.notification.data.url));
});
