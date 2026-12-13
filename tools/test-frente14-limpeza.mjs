// Testes da Frente 14 (limpeza), sem navegador:
// 1. Regressão do print do Cauã: Preparação do Mestre, editor de
//    cenário, atlas, gerar pronto, biblioteca/cadeado e o trilho
//    antigo de ~13 botões NÃO existem no build servido (dist).
// 2. Navegação única Mapa·Ficha·Dados·Chat·Mais (renderDock real).
// 3. Cache: index/sw/js sem versão revalidam; ?v=<hash> é imutável;
//    SW novo com skipWaiting/clients.claim/limpeza de caches velhos.
// 4. Campanha antiga com dados de preparação não quebra: servidor
//    descarta essas chaves ao salvar e nunca entrega a jogador,
//    preservando mapa/tokens/notas. Endpoints mortos dão 404.
// Substitui tools/test-preparacao.mjs (Frente 6), removido junto
// com a funcionalidade que ele testava.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 5414;
const BASE = `http://127.0.0.1:${PORT}`;
let failures = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASSOU' : 'FALHOU'} — ${name}${extra ? ' · ' + extra : ''}`);
  if (!ok) failures++;
};
async function api(method, p, body, token) {
  const r = await fetch(BASE + p, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null; try { data = await r.json(); } catch { /* sem json */ }
  return { status: r.status, data, headers: r.headers };
}

/* ---------- 1. build servido sem a área removida ---------- */
const bundle = await readFile(path.join(root, 'dist/js/frontiers-plus.js'), 'utf8');
const css = await readFile(path.join(root, 'dist/css/frontiers.css'), 'utf8');
const index = await readFile(path.join(root, 'dist/index.html'), 'utf8');
const sw = await readFile(path.join(root, 'dist/sw.js'), 'utf8');
const served = bundle + '\n' + css + '\n' + index;

const REMOVED = [
  'Preparação do mestre', 'PREPARAÇÃO DO MESTRE', 'Criar o cenário',
  'Gerar pronto', 'Novo cenário', 'Atlas (império', 'Editor de mapas',
  'data-tab="preparacao"', 'tabPreparacao', 'tabCenario', 'generateScenario',
  'prepParseUvtt', 'Universal VTT', 'Guardar na biblioteca da conta',
  '/api/me/library', 'Ferramentas da cena', 'fx-prep-', 'fx-stamp-',
  'fx-gen-btn', 'fx-stage-live', 'data-act="scenario-', 'data-act="gen-scenario"',
  'data-act="card-publish"', 'Caderno do mestre', 'Tarô revelado',
];
for (const needle of REMOVED)
  check(`dist sem "${needle}"`, !served.includes(needle));
check('arquivos da preparação fora do dist e do src',
  !existsSync(path.join(root, 'dist/css/14-preparacao.css')) &&
  !existsSync(path.join(root, 'src/preparacao')) &&
  !existsSync(path.join(root, 'src/styles/14-preparacao.css')));
const distCss = await readdir(path.join(root, 'dist/css'));
check('nenhum CSS de preparação no dist', !distCss.some((f) => f.includes('preparacao')));

/* o que fica continua no build */
for (const [name, needle] of [
  ['mapa importado + grids', 'Mapa e grids'],
  ['ocultar/mostrar tabuleiro', 'Ocultar tabuleiro'],
  ['ficha livre com +', 'Ficha vazia, mapa limpo'],
  ['chat', 'Mensagem para a mesa'],
  ['magias', 'Magias e habilidades'],
  ['gerador de token corpo inteiro', 'corpo inteiro'],
  ['cortina', 'O mestre está preparando a próxima cena'],
  ['mesas públicas', 'Mesas públicas abertas'],
]) check(`fica: ${name}`, bundle.includes(needle));

/* ---------- 2. navegação única (renderDock executado) ---------- */
{
  const trilho = await readFile(path.join(root, 'src/ui/18-trilho-e-paineis.js'), 'utf8');
  const seg = trilho.slice(trilho.indexOf('var RAIL_ICONS'),
    trilho.indexOf('function reactPanelNav'));
  const dock = { innerHTML: '', classList: { remove() {} }, setAttribute() {} };
  const ctx = {
    console, dock, $: () => dock,
    esc: (s) => String(s),
    myOpportunities: () => [], S: { lastReceipt: null },
    isHost: () => true, curtainActive: () => false, syncRail: () => {},
  };
  vm.createContext(ctx);
  vm.runInContext(seg + 'renderDock(); this.__dock=dock.innerHTML;', ctx);
  /* Frente 14 ícones: sem texto ao lado — o nome mora no
     tooltip (data-fx-tip) e no aria-label */
  const labels = [...ctx.__dock.matchAll(/data-fx-tip="([^"]+)"/g)].map((m) => m[1]);
  check('trilho único com exatamente Mapa·Ficha·Dados·Chat·Mais (só símbolos)',
    labels.join(',') === 'Mapa,Ficha,Dados,Chat,Mais', labels.join(' · '));
  check('trilho sem rótulo visível e com aria-label em todos',
    !ctx.__dock.includes('fx-rail-label') &&
    (ctx.__dock.match(/aria-label="/g) || []).length === 5 &&
    (ctx.__dock.match(/<svg/g) || []).length >= 5);
  check('trilho antigo (~13 botões) fora: sem Minha mesa/Imersão/Tokens/Grids/Ocultar/Preparar/Combate/Fichas/Cenas/Caderno/Plugins',
    !/Minha mesa|Imersão|Tokens|Grids|Ocultar|Preparar|Combate|Fichas|Cenas|Caderno|Plugins/
      .test(ctx.__dock));
  check('aba antiga cai em destino vivo (sem tela vazia)',
    bundle.includes("tab==='preparacao')tab='mapa'"));
}

/* ---------- 3. cache busting + SW ---------- */
check('index aponta css/js versionados por hash',
  /\/css\/frontiers\.css\?v=[a-f0-9]{10}/.test(index) &&
  /\/js\/frontiers-plus\.js\?v=[a-f0-9]{10}/.test(index) &&
  /\/js\/modal-e-rascunhos\.js\?v=[a-f0-9]{10}/.test(index));
check('SW v14 com hash, skipWaiting, clients.claim e limpeza de caches velhos',
  /frontiers-v14-[a-f0-9]{10}/.test(sw) && sw.includes('skipWaiting') &&
  sw.includes('clients.claim') && sw.includes('caches.delete') &&
  sw.includes("cache: 'reload'") && sw.includes("cache: 'no-cache'"));
check('cliente força atualização do SW e recarrega uma vez ao trocar',
  bundle.includes("serviceWorker.register('/sw.js')") &&
  bundle.includes('reg.update()') && bundle.includes('controllerchange'));

/* ---------- 4. servidor: campanha antiga + headers ---------- */
const dataDir = await mkdtemp(path.join(tmpdir(), 'frontiers-f14-'));
const proc = spawn(process.execPath, [path.join(root, 'server/server.mjs')], {
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: dataDir },
  stdio: ['ignore', 'pipe', 'pipe'],
});
try {
  let up = false;
  for (let i = 0; i < 50 && !up; i++) {
    try { up = (await fetch(BASE + '/api/health')).ok; } catch { /* sobe já */ }
    if (!up) await new Promise((r) => setTimeout(r, 100));
  }
  check('servidor sobe', up);

  const created = await api('POST', '/api/rooms', { name: 'Mesa antiga' });
  const code = created.data.code;
  const gm = await api('POST', `/api/rooms/${code}/join`,
    { name: 'Mestra', playerId: 'gm-14', gmKey: created.data.gmKey });
  const lia = await api('POST', `/api/rooms/${code}/join`,
    { name: 'Lia', playerId: 'lia-14' });

  // estado como um cliente antigo salvaria: preparação + o que fica
  const legacy = { plus: {
    prep: { atlas: [{ name: 'SEGREDO-ATLAS' }], encounters: [{ name: 'Emboscada' }] },
    sceneToolsPublic: { rumors: [{ text: 'SEGREDO-RUMOR' }] },
    sharedNotebook: [{ audience: 'todos', text: 'SEGREDO-TRECHO' }],
    scenarios: [{ id: 'sc1', name: 'Cenário velho', published: true }],
    activeScenarioId: 'sc1',
    narrative: { cards: [{ title: 'SEGREDO-NARRATIVA' }], stage: null },
    library: [{ name: 'SEGREDO-BIBLIOTECA' }],
    map: { name: 'mapa-da-mestra.png', image: 'data:image/png;base64,AAA', grids: [] },
    tokens: [{ id: 'tk1', name: 'Lyra', released: true }],
    notes: [{ id: 'n1', title: 'Nota da mesa', audience: 'grupo' }],
  } };
  const saved = await api('PUT', `/api/rooms/${code}/state`, { state: legacy }, gm.data.token);
  check('mestre salva estado antigo sem quebrar', saved.status === 200);

  const gmView = await api('GET', `/api/rooms/${code}/state`, null, gm.data.token);
  const gmJson = JSON.stringify(gmView.data);
  check('migração no servidor descarta preparação/editor/narrativa/biblioteca',
    !/SEGREDO-(ATLAS|RUMOR|TRECHO|NARRATIVA|BIBLIOTECA)|Cenário velho|Emboscada/.test(gmJson));
  check('o que fica sobrevive à migração (mapa, token, nota)',
    gmJson.includes('mapa-da-mestra.png') && gmJson.includes('Lyra') &&
    gmJson.includes('Nota da mesa'));

  const liaView = await api('GET', `/api/rooms/${code}/state`, null, lia.data.token);
  const liaJson = JSON.stringify(liaView.data);
  check('jogador nunca recebe dado da área removida',
    !/SEGREDO-|Cenário velho/.test(liaJson));

  const lib = await api('GET', '/api/me/library');
  const locks = await api('GET', `/api/rooms/${code}/locks`, null, gm.data.token);
  check('endpoints mortos respondem 404 (biblioteca e cadeado)',
    lib.status === 404 && locks.status === 404, `${lib.status}/${locks.status}`);

  const idx = await fetch(BASE + '/');
  check('index revalida sempre (no-cache)',
    (idx.headers.get('cache-control') || '').includes('no-cache'));
  const jsPlain = await fetch(BASE + '/js/frontiers-plus.js');
  check('JS sem versão revalida (nunca 24h preso no cache)',
    (jsPlain.headers.get('cache-control') || '').includes('no-cache'),
    jsPlain.headers.get('cache-control'));
  const jsVersioned = await fetch(BASE + '/js/frontiers-plus.js?v=0123456789');
  check('JS versionado por hash é imutável',
    (jsVersioned.headers.get('cache-control') || '').includes('immutable'),
    jsVersioned.headers.get('cache-control'));
  const swRes = await fetch(BASE + '/sw.js');
  check('sw.js revalida sempre', (swRes.headers.get('cache-control') || '').includes('no-cache'));
} finally {
  proc.kill('SIGTERM');
  await rm(dataDir, { recursive: true, force: true });
}

console.log(failures ? `\n${failures} falha(s)` : '\nTudo passou');
process.exit(failures ? 1 : 0);
