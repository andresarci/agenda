// Service Worker: interfaz disponible sin conexión.
// Estrategia "red primero": con internet siempre ves la versión más reciente; sin él, la copia guardada.
const CACHE = 'vida-v2';
const FILES = [
  './', 'index.html', 'manifest.json', 'css/styles.css', 'vendor/chart.umd.js', 'assets/bg.jpg',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  'js/app.js', 'js/utils.js', 'js/store.js', 'js/sync.js', 'js/integrations.js', 'js/weather.js',
  'js/outfit.js', 'js/charts.js', 'js/background.js',
  'js/views/common.js', 'js/views/inicio.js', 'js/views/agenda.js', 'js/views/personal.js',
  'js/views/habitos.js', 'js/views/ajustes.js', 'js/views/salud.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('vida-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  // El clima y Google Apps Script nunca se cachean.
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const network = fetch(request).then((res) => {
      if (res.ok) cache.put(request, res.clone());
      return res;
    });
    const cached = () => cache.match(request, { ignoreSearch: true });
    try {
      // Con mala señal no esperamos más de 3 s si ya hay copia local.
      const slow = new Promise((resolve) => setTimeout(async () => resolve(await cached()), 3000));
      return (await Promise.race([network, slow])) || (await network);
    } catch {
      return (await cached()) || (request.mode === 'navigate' ? cache.match('index.html') : Response.error());
    }
  })());
});
