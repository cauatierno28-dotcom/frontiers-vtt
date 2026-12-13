// Frontiers VTT — service worker (Frente 14).
// A casca é versionada por hash de conteúdo no build: CSS/JS novos
// têm URL nova (?v=hash), então cache velho nunca segura a tela
// antiga (foi assim que o trilho antigo sobreviveu no celular).
// Instalação busca a casca ignorando o cache HTTP (cache:'reload'),
// ativa na hora (skipWaiting), apaga caches antigos e assume as
// abas (clients.claim); a página recarrega uma vez ao trocar de
// controlador. API nunca é guardada: mesa, sigilo e rolagem são
// sempre ao vivo no servidor.
const CACHE = 'frontiers-v14-__BUILD_HASH__';
const SHELL = [
  './',
  'index.html',
  'css/frontiers.css?v=__CSS_HASH__',
  'js/modal-e-rascunhos.js?v=__MODAL_HASH__',
  'js/frontiers-plus.js?v=__JS_HASH__',
  'assets/manifest.json',
  'assets/icon-192.png',
  'assets/icon-512.png',
];
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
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
  // Navegação e casca sem versão: rede primeiro, revalidando —
  // nunca servir HTML/JS velho do cache HTTP.
  const versioned = url.searchParams.has('v');
  const network = versioned
    ? fetch(e.request)
    : fetch(e.request, { cache: 'no-cache' });
  e.respondWith(
    network
      .then((res) => {
        if (res.ok && url.origin === location.origin) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })
        .then((hit) => hit || caches.match('index.html')))
  );
});
