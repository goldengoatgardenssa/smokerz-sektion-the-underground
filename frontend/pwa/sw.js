const SHELL = 'sz-shell-v1';
const CORE = ['./', './css/style.css', './js/game.js', './assets/mark.svg', './manifest.webmanifest'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(SHELL).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.includes('/api/')) return;
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
    if (res.ok && url.origin.includes('github.io')) { const c = res.clone(); caches.open(SHELL).then((k) => k.put(e.request, c)); }
    return res;
  }).catch(() => caches.match('./'))));
});
