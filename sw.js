// Guarda la app en el teléfono para que abra al instante, con o sin señal. Los datos los maneja Firebase.
// Siempre se abre la copia guardada. Cuando hay una versión nueva se baja completa por detrás y se usa la siguiente vez
// que se abre (o al tocar "Actualizar"). Por eso, si cambias cualquier archivo, sube el número aquí y en js/version.js:
// si no, los teléfonos se quedan con la versión anterior.
const VERSION = 17;
const CACHE = `lamorita-v${VERSION}`;
const BASICO = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './icons/icon-192.png',
  './vendor/firebase.js',
  './vendor/leaflet.js',
  './vendor/leaflet.css',
  './vendor/rubik.woff2',
  './js/animaciones.js',
  './js/app.js',
  './js/backend-firebase.js',
  './js/config.js',
  './js/icons.js',
  './js/logo.js',
  './js/main.js',
  './js/mascota.js',
  './js/store.js',
  './js/ticket.js',
  './js/ui.js',
  './js/util.js',
  './js/version.js',
  './js/views/avisos.js',
  './js/views/clientes.js',
  './js/views/cocina.js',
  './js/views/guia.js',
  './js/views/historias.js',
  './js/views/impresora.js',
  './js/views/inicio.js',
  './js/views/mapa.js',
  './js/views/mas.js',
  './js/views/panel.js',
  './js/views/pedido.js',
  './js/views/ventas.js',
];

self.addEventListener('install', e => {
  // "reload": directo del servidor, no de la memoria del navegador, para no guardar un archivo viejo con número nuevo.
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASICO.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return; // Firebase y mapas van directo a internet
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const copia = await cache.match(req.mode === 'navigate' ? './index.html' : req, { ignoreSearch: true });
    if (copia) return copia;
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone()).catch(() => {});
    return res;
  })());
});
