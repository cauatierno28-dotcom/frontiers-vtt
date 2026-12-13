// Testes da Frente 13 (interface/organização): navegação
// principal mínima Mapa/Ficha/Dados/Chat/Mais no PC e no
// celular, resto agrupado e nomeado em Mais, gavetas sem
// empilhar, ajuda curta e nada de 3D fora da bandeja.
// Executa renderDock/tabMaisHub de verdade com stubs e confere
// os contratos no código. Não finge smoke visual: navegador
// real e toque físico são outra etapa. Não precisa de build.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { PLUS_PARTS, CSS_PARTS } from './build.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFile(path.join(root, rel), 'utf8');
let failures = 0, total = 0;
const check = (name, ok, extra = '') => {
  total++;
  console.log(`${ok ? 'PASSOU' : 'FALHOU'} — ${name}${extra ? ' · ' + extra : ''}`);
  if (!ok) failures++;
};

const trilho = await read('src/ui/18-trilho-e-paineis.js');
const folha = await read('src/ui/11-folha-lateral.js');
const nucleo26 = await read('src/nucleo/26-tabuleiro.js');
const nucleo27 = await read('src/nucleo/27-paineis.js');
const facilidade = await read('src/facilidade/22-facilidade-cobalto.js');
const css20 = await read('src/styles/20-organizacao.css');
const css23 = await read('src/styles/23-icones.css');
const indexHtml = await read('src/index.html');

/* ---------- bundle compila ---------- */
{
  const parts = [];
  for (const rel of PLUS_PARTS) parts.push(await read(rel));
  let ok = true, err = '';
  try { new vm.Script(parts.join('')); } catch (e) { ok = false; err = e.message; }
  check('bundle concatenado compila sem erro de sintaxe', ok, err);
  const open = (css20.match(/\{/g) || []).length;
  const close = (css20.match(/\}/g) || []).length;
  check('CSS da camada 20 com chaves balanceadas', open === close, `${open}/${close}`);
  check('camada 20 vem após elevação e antes das camadas 21/22 da Frente 13', CSS_PARTS.indexOf('20-organizacao.css') > CSS_PARTS.indexOf('19-elevacao.css') && CSS_PARTS.indexOf('20-organizacao.css') < CSS_PARTS.indexOf('21-ferramentas-magias.css'));
}

/* ---------- renderDock/tabMaisHub executados ---------- */
function navContext({ host = true, curtain = false, playerCurtain = false } = {}) {
  const dock = {
    innerHTML: '', attrs: {},
    classList: { remove() {}, toggle() {}, contains: () => false },
    setAttribute(k, v) { this.attrs[k] = v; },
  };
  const seg1 = trilho.slice(trilho.indexOf('var RAIL_ICONS'),
    trilho.indexOf('function reactPanelNav'));
  const seg2 = trilho.slice(trilho.indexOf('function fxHubBtn'),
    trilho.indexOf('/* ---------- ajuda curta'));
  const ctx = {
    console, dock,
    $: () => dock,
    esc: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
    myOpportunities: () => [],
    S: { lastReceipt: null },
    isHost: () => host,
    curtainActive: () => curtain,
    playerSeesCurtain: () => playerCurtain,
    syncRail: () => {},
  };
  vm.createContext(ctx);
  vm.runInContext(seg1 + seg2 +
    'renderDock(); this.__dock=dock.innerHTML; this.__hub=tabMaisHub();', ctx);
  return ctx;
}
{
  const gm = navContext({ host: true });
  /* Frente 14 ícones: nome no tooltip/aria, não ao lado */
  const labels = [...gm.__dock.matchAll(/data-fx-tip="([^"]+)"/g)].map((m) => m[1]);
  check('trilho tem exatamente 5 destinos', (gm.__dock.match(/<button/g) || []).length === 5,
    labels.join(' · '));
  check('ordem Mapa/Ficha/Dados/Chat/Mais',
    labels.join(',') === 'Mapa,Ficha,Dados,Chat,Mais');
  check('sem botão morto/duplicado no trilho (imersão/tokens/grids/combate/caderno/plugins/recolher fora)',
    !/data-fx-tip="(Imersão|Tokens|Grids|Combate|Caderno|Plugins|Recolher|Minha mesa)"/.test(gm.__dock) &&
    !gm.__dock.includes('fx-rail-label'));
  check('Ficha continua sendo a ficha livre com + (data-tab minha-mesa)',
    gm.__dock.includes('data-tab="minha-mesa"') && gm.__dock.includes('barrinhas, símbolos e o +'));
  check('Chat continua um toque (proxy do painel do núcleo)',
    gm.__dock.includes('data-proxy="Chat"'));
  const gmCurtain = navContext({ host: true, curtain: true });
  check('cortina ligada aparece no Mais do mestre (selo olho cortado + tooltip)',
    gmCurtain.__dock.includes('fx-rail-badge-ico') &&
    gmCurtain.__dock.includes('Tabuleiro oculto dos jogadores'));
  const player = navContext({ host: false });
  check('jogador sem selo de cortina e com os mesmos 5',
    !player.__dock.includes('fx-rail-badge-ico') &&
    (player.__dock.match(/<button/g) || []).length === 5);

  const hub = gm.__hub;
  for (const group of ['Mestre', 'Mesa', 'Meu personagem', 'Configurações', 'Avançado'])
    check(`hub de Mais tem o grupo ${group}`, hub.includes(`<h3>${group}</h3>`));
  for (const [name, needle] of [
    ['ocultar/mostrar tabuleiro (cortina) primeiro no hub do mestre', 'data-act="curtain-toggle"'],
    ['cenas', 'data-proxy="Cenas"'],
    ['mapa e grids', 'data-tab="mapa"'],
    ['combate', 'data-proxy="Combate"'],
    ['fichas das peças', 'data-proxy="Fichas"'],
    ['quadro/missões/campanha', 'data-proxy="Mais"'],
    ['sessão e presença', 'data-tab="sessao"'],
    ['tokens', 'data-tab="tokens"'],
    ['caderno', 'data-tab="caderno"'],
    ['macros', 'data-tab="macros"'],
    ['imersão', 'data-tab="imersao"'],
    ['plugins', 'data-tab="plugins"'],
    ['aparência', 'data-tab="aparencia"'],
    ['conta', 'data-act="nav-conta"'],
    ['ajuda ?', 'data-act="fx-help"'],
    ['testes só no avançado', 'data-tab="testes"'],
  ]) check(`hub alcança: ${name}`, hub.includes(needle));
  check('hub do mestre nomeia a cortina sem ambiguidade',
    hub.includes('Ocultar tabuleiro') && hub.includes('sem spoiler'));
  check('hub só com símbolos: sem título/descrição visíveis, nome no tooltip+aria',
    !hub.includes('<strong>') && hub.includes('data-fx-tip="Ocultar tabuleiro"') &&
    (hub.match(/aria-label="/g) || []).length >= 12 &&
    (hub.match(/<svg/g) || []).length >= 12);

  const hubPlayer = player.__hub;
  check('hub do jogador sem controle de mestre',
    !hubPlayer.includes('curtain-toggle') && !hubPlayer.includes('Preparação do mestre'));
  check('hub sem preparação/editor (Frente 14) para mestre e jogador',
    !hub.includes('preparacao') && !hubPlayer.includes('preparacao') &&
    !hub.includes('Preparação') && !hubPlayer.includes('Ferramentas da cena'));

  const hubCurtain = navContext({ host: false, playerCurtain: true }).__hub;
  check('sob a cortina o jogador só vê Ficha/Dados/Caderno/Ajuda (sigilo)',
    hubCurtain.includes('data-tab="minha-mesa"') &&
    hubCurtain.includes('data-act="open-tray"') &&
    hubCurtain.includes('data-tab="caderno"') &&
    !hubCurtain.includes('data-tab="mapa"') &&
    !hubCurtain.includes('data-proxy="Cenas"') &&
    !hubCurtain.includes('data-proxy="Combate"'));
}

/* ---------- gaveta sem barra de abas, com volta ---------- */
check('gaveta não renderiza mais a barra de 11 abas',
  !folha.includes('class="fx-tabs"') && !folha.includes('data-act="sheet-tab"'));
check('gaveta secundária volta para Mais com símbolo nomeado (aria/tooltip)',
  folha.includes('data-act="nav-mais"') && folha.includes('aria-label="Voltar para Mais"') &&
  !folha.includes('← Mais'));
check('hub ligado na gaveta (tab mais) e título no dicionário',
  folha.includes("SHEET.tab==='mais')html=tabMaisHub()") && folha.includes("['mais','Mais']"));
check('preparação fora do bundle (Frente 14)',
  !trilho.includes('data-tab="preparacao"') && !folha.includes('tabCenario'));
check('estado ativo: secundário acende Mais, ficha acende Ficha',
  trilho.includes('FX_NAV_MAIS_TABS') && trilho.includes("ficha:sheetTab==='minha-mesa'"));

/* ---------- uma gaveta por vez ---------- */
check('Dados fecha a folha e tocar de novo fecha a bandeja',
  trilho.includes("if(TRAY.open){closeTray()}") && trilho.includes('closeSheet();closeReactPanel();openTray()'));
check('Ficha/Mais fecham bandeja e painel do núcleo',
  trilho.includes("case 'nav-mais':closeReactPanel();if(TRAY.open)closeTray();openSheet('mais')"));
check('painel do núcleo fecha folha e bandeja ao abrir',
  nucleo26.includes('uma gaveta por vez') && nucleo26.includes('closeSheet()') &&
  nucleo26.includes('closeTray()'));
check('folha fecha bandeja e painel (wrapper da facilidade preservado)',
  facilidade.includes('closeTray()') && facilidade.includes('closeReactPanel()'));

/* ---------- duplicados fora, essenciais preservados ---------- */
check('Salvar/Sair duplicados saíram do painel do núcleo (ficam no topo)',
  !nucleo27.includes('Salvar agora') && !nucleo27.includes('Voltar à tela inicial') &&
  nucleo26.includes('data-core-board="save"') && nucleo26.includes('Sair da mesa'));
check('convite continua um toque no topo para o mestre',
  nucleo26.includes('Copiar link de convite') && nucleo26.includes('copy-code'));
check('painel do núcleo renomeado sem fingir ser o hub',
  nucleo27.includes('<h2>Quadro, missões e campanha</h2>'));
check('conta não flutua sobre o mapa na mesa (mora em Mais)',
  css20.includes('body:not(.fx-landing) .fx-conta-btn{display:none!important}'));

/* ---------- ajuda curta ---------- */
check('? no topo da mesa e no hub, com diálogo curto e Esc',
  nucleo26.includes('data-act="fx-help"') && trilho.includes('fxNavHelpOpen') &&
  trilho.includes('Onde fica cada coisa') && trilho.includes('fxNavHelpClose();return'));

/* ---------- celular: mesmos 5, sem rolar de lado ---------- */
{
  const mobile = css20.slice(css20.indexOf('@media(max-width:767px)'));
  check('barra do celular: 5 destinos em ordem, sem overflow-x',
    mobile.includes('[data-nav="mapa"]{order:1}') &&
    mobile.includes('[data-nav="ficha"]{order:2}') &&
    mobile.includes('[data-nav="dados"]{order:3}') &&
    mobile.includes('[data-nav="chat"]{order:4}') &&
    mobile.includes('[data-nav="mais"]{order:5}') &&
    mobile.includes('overflow:visible'));
  /* Frente 14: hub virou grade de símbolos (flex), não coluna de texto */
  check('hub de símbolos em grade flexível (camada 23, última)',
    css23.includes('.fx-hub-grid{') && css23.includes('flex-wrap:wrap') &&
    CSS_PARTS[CSS_PARTS.length - 1] === '23-icones.css');
}

/* ---------- leveza: 3D só na bandeja ---------- */
check('Three.js fora do HTML inicial', !indexHtml.includes('three.min.js'));
{
  const parts = [];
  for (const rel of PLUS_PARTS) parts.push([rel, await read(rel)]);
  const loaders = parts.filter(([, src]) => src.includes('three.min.js')).map(([rel]) => rel);
  const bandeja = (parts.find(([rel]) => rel === 'src/dados/05-bandeja-de-dados.js') || ['', ''])[1];
  check('Three.js só carrega pela bandeja (abrir/rolar), nenhum outro módulo',
    loaders.every((rel) => rel === 'src/facilidade/22-facilidade-cobalto.js' ||
      rel === 'src/dados/05-bandeja-de-dados.js') &&
    facilidade.includes("loadScript('/assets/three.min.js'") &&
    (bandeja.match(/ensureThree\(\)/g) || []).length <= 2,
    loaders.join(','));
  check('sem preload de Three.js em idle',
    !/idle\(function\(\)\{\s*if\(typeof THREE/.test(facilidade));
}

console.log(failures ? `\n${failures}/${total} verificação(ões) falharam.`
  : `\nTodas as ${total} verificações da Frente 13 passaram.`);
process.exit(failures ? 1 : 0);
