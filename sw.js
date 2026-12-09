// ARAH service worker: makes ARAH installable and keeps a copy of the app files for slow or no signal.
// Only same-origin files are handled. Supabase and CDN requests go straight to the network,
// so financial data is never cached here.
const CACHE_NAME = 'arah-shell-v1';

self.addEventListener('install', () => {
    self.skipWaiting();
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches
            .keys()
            .then(keys =>
                Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))
            )
            .then(() => self.clients.claim())
    );
});

// Keep only the newest ?v= copy of each file.
async function saveToCache(request, response) {
    const cache = await caches.open(CACHE_NAME);
    const url = new URL(request.url);
    const keys = await cache.keys();

    await Promise.all(
        keys
            .filter(key => {
                const keyUrl = new URL(key.url);
                return keyUrl.pathname === url.pathname && keyUrl.search !== url.search;
            })
            .map(key => cache.delete(key))
    );

    await cache.put(request, response);
}

// Network first: always the latest version when online, the saved copy when offline.
self.addEventListener('fetch', event => {
    const { request } = event;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    event.respondWith(
        fetch(request)
            .then(response => {
                if (response.ok && response.type === 'basic') {
                    const copy = response.clone();
                    event.waitUntil(saveToCache(request, copy));
                }
                return response;
            })
            .catch(async () => {
                const cached = await caches.match(request, {
                    ignoreSearch: request.mode === 'navigate',
                });
                if (cached) return cached;
                if (request.mode === 'navigate') {
                    const shell = await caches.match('./', { ignoreSearch: true });
                    if (shell) return shell;
                }
                return Response.error();
            })
    );
});
