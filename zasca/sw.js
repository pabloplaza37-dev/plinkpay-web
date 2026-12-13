/**
 * Service worker de ZASCA
 * - Guarda en caché la "carcasa" de la web para que abra al instante.
 * - Las noticias NO se cachean aquí (siempre se piden frescas).
 * - Gestiona el clic en las notificaciones de última hora.
 */
const VERSION = 'zasca-v2';
const SHELL = [
  './', 'index.html', 'css/styles.css',
  'js/app.js', 'js/config.js', 'js/news.js', 'js/widgets.js', 'js/chat.js', 'js/utils.js',
  'js/data/countries.js', 'js/data/fallback.js', 'js/data/feeds.js',
  'img/favicon.svg', 'img/world.svg', 'img/icon-192.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Archivos propios: se sirven de caché y se actualizan en segundo plano.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const cached = await cache.match(e.request);
      const network = fetch(e.request)
        .then((res) => { if (res.ok) cache.put(e.request, res.clone()); return res; })
        .catch(() => cached);
      return cached || network;
    }),
  );
});

// Al tocar una notificación, abrimos la noticia.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data?.url || './';
  e.waitUntil(self.clients.openWindow(url));
});

// Preparado para push real desde un servidor (ver README).
self.addEventListener('push', (e) => {
  const d = e.data ? e.data.json() : {};
  e.waitUntil(self.registration.showNotification(d.title || '⚡ ZASCA · Última hora', {
    body: d.body || '', icon: 'img/icon-192.png', badge: 'img/icon-192.png', data: { url: d.url }, tag: 'zasca-breaking',
  }));
});
