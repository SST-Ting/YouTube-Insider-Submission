const config = __CONFIG__;
const cacheName = config.prefix + config.version;
const staticURLs = new Set(config.urls.map(path => new URL(path, self.location.origin).href));
self.addEventListener('install', event => {
    event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(config.urls)));
});
self.addEventListener('message', event => {
    if (event.data?.type === 'SKIP_WAITING')
        self.skipWaiting();
});
self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        const names = await caches.keys();
        await Promise.all(names.filter(name => name.startsWith(config.prefix) && name !== cacheName).map(name => caches.delete(name)));
        await self.clients.claim();
    })());
});
self.addEventListener('fetch', event => {
    const request = event.request, url = new URL(request.url);
    if (request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(config.base))
        return;
    if (request.mode === 'navigate') {
        event.respondWith(fetch(request).catch(async () => (await caches.open(cacheName)).match(config.offline)));
        return;
    }
    if (staticURLs.has(url.href))
        event.respondWith(caches.open(cacheName).then(async (cache) => (await cache.match(request)) ?? fetch(request)));
});
