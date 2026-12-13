// Frontiers VTT — service worker da Frente 5.
// Guarda a casca do site para abrir rápido e instalar como app.
// Nunca guarda respostas da API: mesa, sigilo e rolagem são sempre
// ao vivo no servidor.
const CACHE = 'frontiers-v10';
const SHELL = [
  './',
  'index.html',
  'css/01-frontiers-plus.css',
  'css/15-nucleo.css',
  'css/13-facilidade.css',
  'css/16-pagina-inicial.css',
  'css/17-mesas-publicas.css',
  'css/18-acabamento.css',
  'js/frontiers-plus.js',
  'assets/manifest.json',
  'assets/icon-192.png',
  'assets/icon-512.png',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.startsWith('/api/')) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok && url.origin === location.origin) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request).then((hit) => hit || caches.match('index.html')))
  );
});
