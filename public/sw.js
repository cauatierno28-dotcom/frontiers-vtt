/* Frontiers VTT — service worker com atualização forçada.
   Regra (lição do cache velho): versão nova assume na hora (skipWaiting +
   clients.claim), caches antigos são apagados, /api/ NUNCA é guardado e
   navegação/HTML é rede-primeiro. Cache só como reserva offline do shell. */
var VERSION = 'fvtt-v88';
var SHELL = [
  '/',
  '/css/app.css?v=80',
  '/css/atalhos.css?v=1',
  '/css/fog-tools.css?v=3',
  '/css/vfx-moldes.css?v=3',
  '/css/ficha.css?v=2',
  '/css/dados.css?v=7',
  '/css/trilha.css?v=1',
  '/js/app.js?v=88',
  '/js/assets.js?v=3',
  '/js/qr.js?v=1',
  '/js/efeitos-visuais.js?v=3',
  '/js/vfx-moldes.js?v=2',
  '/js/mesa.js?v=88',
  '/js/poderes-vfx-dirigidos.js?v=1',
  '/data/poderes-fichas-v1.json?v=88',
  '/js/poderes-invocacoes.js?v=1',
  '/js/poderes-materiais.js?v=1',
  '/data/poderes-arte-v1.json?v=1',
  '/js/poderes-motor.js?v=3',
  '/js/poderes-som.js?v=1',
  '/js/poderes.js?v=88',
  '/css/poderes.css?v=4',
  '/css/estudio-vtt.css?v=2',
  '/css/perfil.css?v=4',
  '/js/perfil.js?v=4',
  '/data/poderes-v1.json?v=1',
  '/js/ficha.js?v=5',
  '/js/dados-classicos.js?v=1',
  '/js/dados-especiais.js?v=1',
  '/js/dados-materiais.js?v=2',
  '/vendor/cannon.js?v=0.6.2',
  '/js/dados3d.js?v=8',
  '/js/dados-fisica.js?v=11',
  '/js/dados-fisica-worker.js?v=10',
  '/js/dados.js?v=18',
  '/js/trilha.js?v=1',
  '/manifest.webmanifest'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(VERSION)
      .then(function (cache) { return cache.addAll(SHELL).catch(function () { /* shell parcial ok */ }); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.filter(function (k) { return k !== VERSION; })
          .map(function (k) { return caches.delete(k); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;      // externo: direto
  if (url.pathname.indexOf('/api/') === 0) return;        // API/SSE: nunca cache

  // Navegação (/, /sala/CODE): rede primeiro p/ nunca servir HTML velho.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(VERSION).then(function (c) { c.put('/', copy); });
        return res;
      }).catch(function () {
        return caches.match('/', { ignoreSearch: true });
      })
    );
    return;
  }

  // Assets versionados (?v=): rede primeiro, cache como reserva.
  event.respondWith(
    fetch(req).then(function (res) {
      if (res.ok) {
        var copy = res.clone();
        caches.open(VERSION).then(function (c) { c.put(req, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: false })
        .then(function (hit) { return hit || caches.match(req, { ignoreSearch: true }); });
    })
  );
});
