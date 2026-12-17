// Guarda la app en el teléfono para que abra sin señal. Los datos los maneja Firebase (también sin señal).
const CACHE = 'lamorita-v11';  // súbele el número cuando cambies archivos, para que todos reciban la versión nueva
const BASICO = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './icons/icon-192.png',
  './vendor/firebase.js',
  './vendor/leaflet.js',
  './vendor/leaflet.css',
  './js/app.js',
  './js/backend-firebase.js',
  './js/config.js',
  './js/icons.js',
  './js/main.js',
  './js/store.js',
  './js/ticket.js',
  './js/ui.js',
  './js/util.js',
  './js/views/clientes.js',
  './js/views/cocina.js',
  './js/views/impresora.js',
  './js/views/guia.js',
  './js/views/historias.js',
  './js/logo.js',
  './js/mascota.js',
  './js/animaciones.js',
  './js/views/mapa.js',
  './js/views/mas.js',
  './js/views/panel.js',
  './js/views/pedido.js',
  './js/views/ventas.js',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASICO)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const fuentes = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== self.location.origin && !fuentes) return; // Firebase y mapas van directo a internet
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const red = fetch(req).then(res => { if (res.ok || res.type === 'opaque') cache.put(req, res.clone()); return res; });
    red.catch(() => {});
    const copia = await cache.match(req, { ignoreSearch: true });
    if (!copia) {
      try { return await red; } catch { return (req.mode === 'navigate' && (await cache.match('./index.html'))) || Response.error(); }
    }
    // Con señal usa lo más nuevo; si tarda más de 3 segundos o no hay señal, abre la copia guardada.
    return Promise.race([red, new Promise(r => setTimeout(() => r(copia), 3000))]).catch(() => copia);
  })());
});
