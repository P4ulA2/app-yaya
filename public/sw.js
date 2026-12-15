/* ==========================================================
   App Yaya - Service worker
   Guarda la app en el móvil para que se pueda instalar y
   para que la calculadora funcione sin internet.
   Cuando cambies archivos, sube el número de VERSION.
   ========================================================== */
const VERSION = 'app-yaya-v1';

const ARCHIVOS = [
  './',
  'index.html',
  'styles.css',
  'calculadora.js',
  'app.js',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png'
];

self.addEventListener('install', (evento) => {
  evento.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(ARCHIVOS)));
  self.skipWaiting();
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys().then((claves) =>
      Promise.all(claves.filter((c) => c !== VERSION).map((c) => caches.delete(c)))
    )
  );
  self.clients.claim();
});

// Primero responde con lo guardado (rápido) y lo actualiza por detrás.
// Las preguntas a la IA (/api/) siempre van a internet.
self.addEventListener('fetch', (evento) => {
  const peticion = evento.request;
  const url = new URL(peticion.url);
  if (peticion.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;

  evento.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const guardada = await cache.match(peticion, { ignoreSearch: true });
      const deRed = fetch(peticion)
        .then((respuesta) => {
          if (respuesta.ok) cache.put(peticion, respuesta.clone());
          return respuesta;
        })
        .catch(() => guardada);
      return guardada || deRed;
    })
  );
});
