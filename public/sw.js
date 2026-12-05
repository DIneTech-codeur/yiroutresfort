/* Only the public application shell and static assets belong in this cache.
   Private API responses, receipts and financial writes are NEVER intercepted. */
const CACHE = 'yirou-shell-v3';
const PUBLIC_FILES = ['/', '/logo.svg', '/icon-192.png', '/icon-512.png', '/manifest.webmanifest', '/fonts/manrope.woff2', '/images/gym-hero.jpg'];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(PUBLIC_FILES);
    const shell = await cache.match('/');
    const html = await shell.text();
    const urls = [...new Set((html.match(/(?:src|href)="([^"\s]+)"/g) || []).map(m => m.split('"')[1]).filter(u => u.startsWith('/_next/static/')))];
    await Promise.all(urls.map(url => cache.add(url)));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('yirou-shell-') && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/') || request.headers.get('RSC')) return;
  if (request.mode === 'navigate' && url.pathname === '/') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try { const response = await fetch(request); if (response.ok) await cache.put('/', response.clone()); return response; }
      catch { return (await cache.match('/')) || Response.error(); }
    })()); return;
  }
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/images/') || url.pathname.startsWith('/fonts/') || PUBLIC_FILES.includes(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const stored = await cache.match(request); if (stored) return stored;
      const response = await fetch(request); if (response.ok) await cache.put(request, response.clone()); return response;
    })());
  }
});
