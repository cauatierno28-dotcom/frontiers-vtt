// Testes da Frente 14 (ícones/simplificação), sem navegador:
// navegação, hub Mais, cabeçalho e ferramentas da mesa só com
// símbolos; nome no tooltip próprio (mouse rápido, foco de
// teclado, toque normal age + nome junto, toque longo só nome)
// e no aria-label. Executa renderDock/tabMaisHub/coreBoardHtml
// e o motor do tooltip de verdade com stubs. Não finge toque
// físico nem olho em celular real — isso é outra etapa.
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { CSS_PARTS } from './build.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFile(path.join(root, rel), 'utf8');
let failures = 0, total = 0;
const check = (name, ok, extra = '') => {
  total++;
  console.log(`${ok ? 'PASSOU' : 'FALHOU'} — ${name}${extra ? ' · ' + extra : ''}`);
  if (!ok) failures++;
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const trilho = await read('src/ui/18-trilho-e-paineis.js');
const nucleo26 = await read('src/nucleo/26-tabuleiro.js');
const css23 = await read('src/styles/23-icones.css');
const iconSeg = trilho.slice(trilho.indexOf('var RAIL_ICONS'),
  trilho.indexOf('function reactPanelNav'));

/* ---------- trilho + hub executados: só símbolos ---------- */
function navContext({ host = true, curtain = false, playerCurtain = false } = {}) {
  const dock = {
    innerHTML: '', attrs: {},
    classList: { remove() {}, toggle() {}, contains: () => false },
    setAttribute(k, v) { this.attrs[k] = v; },
  };
  const hubSeg = trilho.slice(trilho.indexOf('function fxHubBtn'),
    trilho.indexOf('/* ---------- ajuda curta'));
  const ctx = {
    console, dock, esc, $: () => dock,
    myOpportunities: () => [{ id: 'op1' }],
    S: { lastReceipt: { id: 'r1', total: 17 } },
    isHost: () => host, curtainActive: () => curtain,
    playerSeesCurtain: () => playerCurtain, syncRail: () => {},
  };
  vm.createContext(ctx);
  vm.runInContext(iconSeg + hubSeg +
    'renderDock(); this.__dock=dock.innerHTML; this.__hub=tabMaisHub();', ctx);
  return ctx;
}
const visibleText = (html) => html
  .replace(/<svg[\s\S]*?<\/svg>/g, '')
  .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
{
  const gm = navContext();
  const tips = [...gm.__dock.matchAll(/data-fx-tip="([^"]+)"/g)].map((m) => m[1]);
  check('trilho: 5 símbolos na ordem Mapa·Ficha·Dados·Chat·Mais',
    tips.join(',') === 'Mapa,Ficha,Dados,Chat,Mais', tips.join(' · '));
  check('trilho: nenhum texto visível além do selo numérico dos dados',
    visibleText(gm.__dock) === '1', JSON.stringify(visibleText(gm.__dock)));
  check('trilho: aria-label + svg em todos, sem title nativo lento',
    (gm.__dock.match(/aria-label="/g) || []).length === 5 &&
    (gm.__dock.match(/<svg/g) || []).length === 5 &&
    !gm.__dock.includes('title='));
  check('ficha + preservada (data-tab minha-mesa) e chat a um toque',
    gm.__dock.includes('data-tab="minha-mesa"') &&
    gm.__dock.includes('data-proxy="Chat"'));

  const hub = gm.__hub;
  const hubTips = [...hub.matchAll(/data-fx-tip="([^"]+)"/g)].map((m) => m[1]);
  check('hub Mais: todos os destinos como símbolo com nome no tooltip',
    ['Ocultar tabuleiro', 'Cenas', 'Mapa e grids', 'Combate',
     'Fichas das peças', 'Quadro, missões e campanha', 'Sessão e presença',
     'Tokens', 'Caderno', 'Macros de dados', 'Imersão', 'Plugins',
     'Aparência', 'Conta e minhas mesas', 'Ajuda rápida',
     'Testes de aceitação'].every((n) => hubTips.includes(n)),
    hubTips.join(' · '));
  check('hub: botões sem texto visível (só títulos de grupo)',
    !/<button[^>]*>(?!<svg)/.test(hub) && !hub.includes('<strong>'));
  check('hub: cortina é o primeiro símbolo do mestre, maior',
    hub.indexOf('data-act="curtain-toggle"') < hub.indexOf('data-proxy="Cenas"') &&
    hub.includes('fx-hub-primary'));
  const curtainHub = navContext({ host: false, playerCurtain: true }).__hub;
  check('sob a cortina: só Ficha·Dados·Caderno·Ajuda (sigilo preservado)',
    [...curtainHub.matchAll(/data-fx-tip="([^"]+)"/g)].map((m) => m[1])
      .join(',') === 'Ficha,Dados,Caderno,Ajuda rápida');
  check('sem Preparação reintroduzida no hub/trilho',
    !/preparacao|Preparação/.test(gm.__dock + hub));
}

/* ---------- cabeçalho + ferramentas + peça selecionada ---------- */
{
  const boardSeg = nucleo26.slice(nucleo26.indexOf('function coreBoardHtml'),
    nucleo26.indexOf('function coreBindBoard'));
  const scene = {
    id: 's1', name: 'Sala da ponte', cols: 16, rows: 10, mapUrl: '',
    gridOpacity: 0.3, fogEnabled: true, fogShapes: [], drawings: [],
    tokens: [{ id: 't1', name: 'Lyra', kind: 'heroi', x: 3, y: 4, size: 1,
      hp: 12, maxHp: 20, hidden: false, claimable: false, ownerId: 'p1',
      conditions: [], color: '#b87333', image: '' }],
  };
  const ctx = {
    console, esc, scene,
    CORE: { campaign: { name: 'Mesa dos amigos', code: 'ABC123',
        state: { frontiers: { liveSceneId: 's1' }, scenes: [scene] } },
      guestCode: 'XYZ789', panel: '', cam: { x: 0, y: 0, z: 1 },
      selectedTokenId: 't1', waiting: false },
    ME: { playerId: 'p1', name: 'Cauã' },
    coreIsGm: () => true, coreSceneNow: () => scene,
    coreTokenImage: () => '', curtainActive: () => false,
  };
  vm.createContext(ctx);
  vm.runInContext(iconSeg + boardSeg + 'this.__html=coreBoardHtml();', ctx);
  const html = ctx.__html;
  const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
  const tools = html.slice(html.indexOf('core-tools'), html.indexOf('core-scene-note'));
  const selected = html.slice(html.indexOf('core-selected'));
  for (const [where, part, names] of [
    ['cabeçalho', header, ['Copiar link de convite', 'Salvar', 'Sair da mesa', 'Ajuda rápida']],
    ['ferramentas do mapa', tools, ['Aumentar zoom', 'Enquadrar', 'Diminuir zoom', 'Novo token', 'Névoa']],
    ['peça selecionada', selected, ['Tirar 1 PV', 'Curar 1 PV', 'Ocultar peça', 'Apagar token', 'Fechar']],
  ]) {
    check(`${where}: só símbolos com nome no tooltip`,
      names.every((n) => part.includes(`data-fx-tip="${n}"`)),
      names.filter((n) => !part.includes(`data-fx-tip="${n}"`)).join(','));
    check(`${where}: aria-label em todo botão-símbolo`,
      [...part.matchAll(/<button[^>]*data-fx-tip[^>]*>/g)]
        .every((m) => m[0].includes('aria-label="')));
  }
  check('cabeçalho sem texto de ação visível (nome/código ficam)',
    !/>Copiar link|>Salvar<|>Sair da mesa</.test(header) &&
    header.includes('Mesa dos amigos') && header.includes('ABC123'));
  check('ferramentas flutuam sobre o mapa (toolbar) e cena vira legenda',
    html.includes('role="toolbar"') && html.includes('core-scene-note') &&
    css23.includes('.core-tools{') && css23.includes('position:absolute'));
  check('convite/salvar/sair preservados (mesmos data-core-board)',
    ['copy-code', 'save', 'leave'].every((a) =>
      header.includes(`data-core-board="${a}"`)));
}

/* ---------- motor do tooltip executado ---------- */
{
  const tipSeg = trilho.slice(trilho.indexOf('var FX_TIP='),
    trilho.indexOf('/* ---------- Mais:'));
  const handlers = {};
  const fakeEl = () => ({
    className: '', innerHTML: '', hidden: true, isConnected: true,
    dataset: {}, style: {}, offsetWidth: 120, offsetHeight: 40,
    classList: { _s: new Set(),
      add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
      contains(c) { return this._s.has(c); } },
    setAttribute() {}, removeAttribute() {},
  });
  const btn = {
    dataset: { fxTip: 'Mapa', fxTipDesc: 'Voltar ao tabuleiro' },
    attrs: {},
    closest: (sel) => (sel === '#fx-dock' ? {} : btn),
    contains: () => false, matches: () => true,
    getBoundingClientRect: () => ({ left: 1100, right: 1150, top: 300,
      bottom: 348, width: 50, height: 48 }),
    setAttribute(k, v) { this.attrs[k] = v; },
    removeAttribute(k) { delete this.attrs[k]; },
  };
  const ctx = {
    console, esc, setTimeout, clearTimeout, Date,
    window: { innerWidth: 1200, innerHeight: 800 },
    document: {
      body: { appendChild() {} },
      createElement: fakeEl,
      addEventListener(type, fn) { (handlers[type] ||= []).push(fn); },
      activeElement: null,
    },
  };
  vm.createContext(ctx);
  vm.runInContext(tipSeg + 'this.__tip=FX_TIP;', ctx);
  const fire = (type, ev) => (handlers[type] || []).forEach((fn) => fn(ev));
  const evBtn = (extra = {}) => ({ target: btn, ...extra });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  fire('mouseover', evBtn());
  await sleep(140);
  check('mouse: tooltip aparece rápido, à esquerda do trilho, com nome+descrição',
    ctx.__tip.el && !ctx.__tip.el.hidden &&
    ctx.__tip.el.innerHTML.includes('<strong>Mapa</strong>') &&
    ctx.__tip.el.dataset.side === 'left' &&
    btn.attrs['aria-describedby'] === 'fx-tip');
  fire('mouseout', evBtn({ relatedTarget: null }));
  check('mouse sai: tooltip some e aria-describedby limpa',
    ctx.__tip.el.hidden && !btn.attrs['aria-describedby']);

  fire('focusin', evBtn());
  check('foco de teclado: tooltip aparece na hora', !ctx.__tip.el.hidden);
  fire('focusout', evBtn());
  check('foco sai: tooltip some', ctx.__tip.el.hidden);

  let prevented = false;
  fire('pointerdown', evBtn({ pointerType: 'touch' }));
  check('toque normal: nome aparece junto, sem esperar', !ctx.__tip.el.hidden);
  fire('pointerup', evBtn({ pointerType: 'touch' }));
  fire('click', evBtn({ detail: 1,
    preventDefault() { prevented = true; }, stopPropagation() {} }));
  check('toque normal: ação NÃO é segurada (um toque só)', !prevented);

  fire('pointerdown', evBtn({ pointerType: 'touch' }));
  await sleep(560);
  let longPrevented = false, longStopped = false;
  fire('pointerup', evBtn({ pointerType: 'touch' }));
  fire('click', evBtn({ detail: 1,
    preventDefault() { longPrevented = true; },
    stopPropagation() { longStopped = true; } }));
  check('toque longo: só mostra o nome, clique daquela vez é segurado',
    longPrevented && longStopped && !ctx.__tip.el.hidden);
}

/* ---------- ícones: estilo único e referências íntegras ---------- */
{
  const keys = [...iconSeg.matchAll(/^\s{2}(\w+):'</gm)].map((m) => m[1]);
  const srcFiles = [];
  for (const dir of ['src/ui', 'src/nucleo', 'src/grids', 'src/magias',
    'src/facilidade', 'src/mesa', 'src/ficha', 'src/tokens', 'src/caderno',
    'src/plugins', 'src/imersao', 'src/conta', 'src/inicial']) {
    for (const f of await readdir(path.join(root, dir)))
      if (f.endsWith('.js')) srcFiles.push(await read(`${dir}/${f}`));
  }
  const used = new Set([...srcFiles.join('\n')
    .matchAll(/fxIcon\('(\w+)'\)/g)].map((m) => m[1]));
  check('todo fxIcon usado existe no mapa de ícones',
    [...used].every((u) => keys.includes(u)),
    [...used].filter((u) => !keys.includes(u)).join(','));
  check('ícones em SVG currentColor, traço único 1.8, viewBox 24',
    trilho.includes('stroke="currentColor" stroke-width="1.8"') &&
    trilho.includes('viewBox="0 0 24 24"') && keys.length >= 30,
    `${keys.length} ícones`);
}

/* ---------- CSS: alvos, balão que não bloqueia, celular ---------- */
check('alvo de toque >= 44px no botão-símbolo, hub 56px, trilho 48/50px',
  css23.includes('min-width:44px;min-height:44px') &&
  css23.includes('width:56px;height:56px') &&
  css23.includes('min-height:48px') && css23.includes('min-height:50px'));
check('tooltip nunca recebe toque e respeita movimento reduzido',
  css23.includes('pointer-events:none') &&
  css23.includes('prefers-reduced-motion'));
check('camada 23 é a última da cascata',
  CSS_PARTS[CSS_PARTS.length - 1] === '23-icones.css');
check('toque longo sem menu do sistema nos símbolos',
  css23.includes('-webkit-touch-callout:none') &&
  trilho.includes("addEventListener('contextmenu'"));

/* ---------- dist servido ---------- */
const bundle = await read('dist/js/frontiers-plus.js');
const css = await read('dist/css/frontiers.css');
check('dist: tooltip e símbolos no bundle, sem rótulo do trilho',
  bundle.includes('data-fx-tip') && bundle.includes('fxTipShow') &&
  !bundle.includes('fx-rail-label'));
check('dist: CSS dos ícones no pacote único',
  css.includes('.fx-tip{') && css.includes('.fx-hub-btn{'));

console.log(failures ? `\n${failures}/${total} verificação(ões) falharam.`
  : `\nTodas as ${total} verificações de ícones da Frente 14 passaram.`);
process.exit(failures ? 1 : 0);
