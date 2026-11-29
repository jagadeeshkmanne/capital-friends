// Capital Friends service worker: it makes the site installable as an app. It caches nothing and answers nothing itself,
// so every open loads the latest deploy and nothing can go stale.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', () => {})
