/* Frontiers VTT — service worker com atualização forçada.
   Regra (lição do cache velho): versão nova assume na hora (skipWaiting +
   clients.claim), caches antigos são apagados, /api/ NUNCA é guardado e
   navegação/HTML é rede-primeiro. Cache só como reserva offline do shell. */
var VERSION = 'fvtt-v122-experiencia';
var SHELL = [
  '/css/frontiers-v122.css?v=122',
  '/art/galaxy-v122.svg',
  '/js/interface-som.js?v=122',
  '/js/estudio-cena.mjs?v=122',
  '/js/estudio-render.mjs?v=122',
  '/js/estudio-punho.js?v=122',
  '/js/atlas-notes.js?v=121',
  '/css/atlas-notes.css?v=121',
  '/js/plugins-presets.mjs?v=1',
  '/js/plugins-presets-ui.mjs?v=121',
  '/css/plugins-presets.css?v=121',
  '/js/mesa-demo.js?v=110',
  '/js/primeiros-passos.js?v=115',
  '/css/primeiros-passos.css?v=112',
  '/css/mesa-mobile-110.css?v=121',
  '/css/mesa-organizada.css?v=121',
  '/css/toque-dicas.css?v=113',
  '/js/toque-dicas.js?v=113',
  '/js/mais-essencial.js?v=121',
  '/css/mais-essencial.css?v=115',
  '/css/mesa-fluxo.css?v=109',
  '/js/mesa-fluxo.js?v=121',
  '/',
  '/css/backup-portatil.css?v=109',
  '/js/backup-portatil.js?v=121',
  '/css/documentos-pdf.css?v=111',
  '/js/documentos-pdf.js?v=115',
  '/css/app.css?v=121',
  '/css/atalhos.css?v=1',
  '/css/fog-tools.css?v=122',
  '/css/mapas-importar.css?v=977',
  '/css/scrawl-painel.css?v=977',
  '/js/scrawl-painel.js?v=106',
  '/js/mapas-ui.mjs?v=121',
  '/js/mapas-formato.mjs?v=121',
  '/js/grade-visual.mjs?v=121',
  '/js/grade-visual-worker.mjs?v=121',
  '/css/vfx-moldes.css?v=3',
  '/css/ficha.css?v=121',
  '/css/dados.css?v=121',
  '/css/trilha.css?v=121',
  '/js/app.js?v=121',
  '/js/sala-wizard.js?v=109',
  '/js/sala-acesso.js?v=121',
  '/js/mesa-mestria.js?v=109',
  '/css/mesa-mestria.css?v=109',
  '/css/sala-acesso.css?v=109',
  '/css/sala-wizard.css?v=109',
  '/css/mesa-preparo.css?v=109',
  '/js/mesa-preparo.js?v=111',
  '/js/assets.js?v=3',
  '/js/qr.js?v=1',
  '/js/efeitos-visuais.js?v=3',
  '/js/vfx-moldes.js?v=2',
  '/js/mesa.js?v=122',
  '/js/poderes-vfx-dirigidos.js?v=1',
  '/js/poderes-invocacoes.js?v=1',
  '/js/poderes-materiais.js?v=1',
  '/js/poderes-motor.js?v=3',
  '/js/poderes-som.js?v=1',
  '/js/poderes.js?v=122',
  '/js/estudio-vtt.mjs?v=122',
  '/css/poderes.css?v=4',
  '/css/estudio-vtt.css?v=122',
  '/css/perfil.css?v=981',
  '/css/mobile.css?v=121',
  '/css/horizonte.css?v=100',
  '/css/horizonte-luz.css?v=101',
  '/css/mesa-astral.css?v=102',
  '/css/mesa-constelacao.css?v=103',
  '/css/mesa-vinhetas.css?v=104',
  '/js/horizonte-luz.js?v=121',
  '/art/carta-horizonte.svg',
  '/art/frontiers-preview.webp',
  '/art/observatorio-eclipse.webp',
  '/art/token-arquivista.webp',
  '/art/token-constructo.webp',
  '/art/token-familiar.webp',
  '/art/token-cavaleiro.webp',
  '/css/frontiers-105.css?v=106',
  '/js/idioma.js?v=122',
  '/art/selo-frontiers.svg',
  '/js/perfil.js?v=109',
  '/js/ficha.js?v=121',
  '/js/dados-classicos.js?v=1',
  '/js/dados-especiais.js?v=1',
  '/js/dados-materiais.js?v=2',
  '/vendor/cannon.js?v=0.6.2',
  '/js/dados3d.js?v=8',
  '/js/dados-fisica.js?v=11',
  '/js/dados-fisica-worker.js?v=10',
  '/js/dados.js?v=121',
  '/js/trilha.js?v=121',
  '/js/medir-dados.js?v=106',
  '/js/comunidade.js?v=121',
  '/css/comunidade.css?v=106',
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
        if (res.ok && url.pathname === '/') {
          var copy = res.clone();
          caches.open(VERSION).then(function (c) { return c.put('/', copy); }).catch(function () {});
        }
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
