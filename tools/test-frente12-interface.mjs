// Testes da Frente 12 (interface/cliente): cortina opaca, papel
// único, livro na camada de cima, barra do celular, login único,
// tutorial sem rolar o dobro e salvamento aparelho ≠ servidor.
// Estrutura/CSS/contratos + função pura de papel executada de
// verdade. Não finge smoke visual: navegador real é outra etapa.
// Não precisa de build: lê src/ direto.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { PLUS_PARTS } from './build.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFile(path.join(root, rel), 'utf8');
let failures = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASSOU' : 'FALHOU'} — ${name}${extra ? ' · ' + extra : ''}`);
  if (!ok) failures++;
};

const mesa = await read('src/mesa/01-cortina-do-tabuleiro.js');
const nucleo24 = await read('src/nucleo/24-estado-e-migracao.js');
const nucleo28 = await read('src/nucleo/28-integracao.js');
const inicial = await read('src/inicial/29-pagina-inicial.js');
const bandeja = await read('src/dados/05-bandeja-de-dados.js');
const css19 = await read('src/styles/19-elevacao.css');
const css01 = await read('src/styles/01-frontiers-plus.css');
const conta = await read('src/conta/21-contas-de-usuario.js');
const facilidade = await read('src/facilidade/22-facilidade-cobalto.js');
const indexHtml = await read('src/index.html');

/* ---------- bundle inteiro compila (sintaxe, sem executar) ---------- */
{
  const parts = [];
  for (const rel of PLUS_PARTS) parts.push(await read(rel));
  let ok = true, err = '';
  try { new vm.Script(parts.join('')); } catch (e) { ok = false; err = e.message; }
  check('bundle concatenado compila sem erro de sintaxe', ok, err);
  const open = (css19.match(/\{/g) || []).length;
  const close = (css19.match(/\}/g) || []).length;
  check('CSS da camada 19 com chaves balanceadas', open === close, `${open}/${close}`);
}

/* ---------- 2. papel único: sessionRole executada ---------- */
{
  const start = mesa.indexOf('function sessionRole()');
  const end = mesa.indexOf('window.__frontiersSessionRole');
  check('sessionRole existe na mesa', start >= 0 && end > start);
  const fnSrc = mesa.slice(start, end);
  const run = (stubs) => {
    const ctx = { window: {}, console };
    vm.createContext(ctx);
    vm.runInContext(
      `var CLOUD=${JSON.stringify(stubs.CLOUD ?? null)};
       var CORE=${JSON.stringify(stubs.CORE ?? null)};
       var S=${JSON.stringify(stubs.S ?? { roleMode: 'auto' })};
       var CAMP=${JSON.stringify(stubs.CAMP ?? { hostCode: '', guestCode: '' })};
       var coreIsGm=function(){return ${stubs.gm ? 'true' : 'false'}};
       ${fnSrc}
       this.__role=sessionRole(); this.__host=isHost();`, ctx);
    return ctx;
  };
  // o bug da avaliação: estado do mestre sobrescreveu roleMode do jogador
  let r = run({ CLOUD: { on: true, role: 'jogador' }, CORE: { campaign: {}, guest: true }, S: { roleMode: 'mestre' } });
  check('nuvem jogador + roleMode contaminado = jogador, sem controles de mestre',
    r.__role === 'jogador' && r.__host === false);
  r = run({ CLOUD: { on: true, role: 'espectador' }, CORE: { campaign: {}, guest: true }, S: { roleMode: 'mestre' } });
  check('nuvem espectador = espectador (leitura)', r.__role === 'espectador' && r.__host === false);
  r = run({ CLOUD: { on: true, role: 'mestre' }, CORE: { campaign: {}, guest: false }, S: { roleMode: 'jogador' } });
  check('nuvem mestre confirmado = mestre', r.__role === 'mestre' && r.__host === true);
  r = run({ CORE: { campaign: {}, guest: true }, S: { roleMode: 'mestre' } });
  check('convidado local (aparelho do mestre) nunca é mestre', r.__role === 'jogador' && r.__host === false);
  r = run({ CORE: { campaign: { id: 'x' }, guest: false }, gm: true, S: { roleMode: 'auto' } });
  check('modo local aparelho-do-mestre preservado', r.__role === 'mestre' && r.__host === true);
  check('UI esconde controle de mestre p/ jogador/espectador (CSS)',
    css19.includes('body.fx-role-jogador #fx-dock [data-act="curtain-toggle"]') &&
    css19.includes('body.fx-role-espectador [data-core-board="save"]'));
  check('espectador bloqueado de rolar/mexer na interface',
    mesa.includes('isSpectator()') && mesa.includes('[data-act="roll"]'));
}

/* ---------- 1. cortina opaca ---------- */
check('cortina cobre sem fade de entrada (mapa antigo não aparece)',
  /#fx-curtain\.show\{transition:none\}/.test(css19) &&
  css19.includes('background-color:#050d09'));
check('cena principal invisível e inerte sob a cortina',
  css19.includes('body.fx-curtain-on .core-viewport') &&
  mesa.includes("stage.setAttribute('inert','')"));
check('quem entra depois vê espera, não grade provisória',
  mesa.includes('CORE.guest&&CORE.waiting') && mesa.includes('Entrando na mesa…'));
check('cena sob cortina fica retida e só entra ao liberar',
  nucleo28.includes('CORE_PENDING_SCENE') &&
  nucleo28.includes('state.frontiers.boardHidden=false') &&
  mesa.includes('__frontiersPendingScene.apply'));
check('saída visível a partir da cortina', mesa.includes('data-fx-curtain-leave'));

/* ---------- 3. livro atrás da gaveta ---------- */
{
  const zReader = Number((css19.match(/\.fx-doc-reader\{z-index:(\d+)/) || [])[1]);
  const zSheet = Number((css01.match(/\.fx-sheet\{position:fixed;z-index:(\d+)/) || [])[1]);
  check('leitor acima da gaveta', zReader > zSheet, `leitor ${zReader} > gaveta ${zSheet}`);
  check('barra dorme com o livro aberto (X alcançável em 360/390px)',
    css19.includes('body.fx-reader-open #fx-dock') &&
    css19.includes('body:has(#fx-doc-reader) #fx-dock'));
  check('foco preso no leitor e devolvido ao fechar',
    mesa.includes('_readerReturnFocus') && mesa.includes("e.key!=='Tab'") &&
    mesa.includes("e.key==='Escape'"));
  check('livro cabe na tela com safe-area e controles de 48px',
    css19.includes('env(safe-area-inset-bottom') &&
    /\.fx-doc-book \.fx-row \.fx-btn\{min-height:48px\}/.test(css19));
}

/* ---------- 4. barra do celular ---------- */
{
  const mobile = css19.slice(css19.indexOf('@media(max-width:767px)'));
  check('barra inferior fixa Mapa/Ficha/Dados/Chat/Mais nesta ordem',
    mobile.includes('[data-act="rail-map"]{order:1}') &&
    mobile.includes('[data-tab="minha-mesa"]{order:2}') &&
    mobile.includes('[data-act="open-tray"]{order:3}') &&
    mobile.includes('[data-proxy="Chat"]{order:4}') &&
    mobile.includes('[data-proxy="Mais"]{order:5}') &&
    mobile.includes('content:"Ficha"'));
  check('barra com safe-area e cena com espaço reservado (não cobre)',
    mobile.includes('bottom:calc(8px + env(safe-area-inset-bottom,0px))') &&
    mobile.includes('.core-table{padding:10px 10px calc(94px + env(safe-area-inset-bottom,0px))}'));
  check('gaveta/bandeja param acima da barra (fechar alcançável)',
    mobile.includes('height:calc(100dvh - 78px - env(safe-area-inset-bottom,0px))'));
}

/* ---------- 5. login único + marca ---------- */
check('página inicial sem entrada de conta duplicada',
  !inicial.includes('data-home="conta"') && !inicial.includes('Entrar ou criar conta'));
check('entrada única de conta continua existindo (módulo de contas)',
  conta.includes("b.id='fx-conta-btn'"));
check('marca em portal de arco, não bolinha genérica',
  css19.includes('.home-brand-mark{width:22px;height:27px') &&
  css19.includes('border-radius:999px 999px 5px 5px'));

/* ---------- 6. tutorial sem rolar o dobro ---------- */
check('guia manda tocar em Rolar 1d20 (não no d20)',
  inicial.includes('Toque em <b>Rolar 1d20</b>') &&
  !inicial.includes('toque no <b>d20</b>'));
check('botão da bandeja mostra a fórmula',
  // Frente 14 (vídeo): pílula ROLAR no centro + fórmula na legenda da bandeja
  bandeja.includes('fx14-rollpill') &&
  bandeja.includes('aria-label="Rolar \'+esc(formulaKey)') &&
  bandeja.includes('fx14-formula'));

/* ---------- 7. salvo: aparelho ≠ servidor ---------- */
check('três estados de salvamento separados',
  nucleo24.includes('Salvo neste aparelho') &&
  nucleo24.includes('Sincronizando…') &&
  nucleo24.includes('Confirmado no servidor'));
check('confirmação só pela revisão do servidor, com pendência e retry',
  nucleo24.includes('CLOUD.stateRevision') &&
  nucleo24.includes("phase='pendente'") &&
  nucleo24.includes('data-core-save-retry') &&
  nucleo24.includes('Tentar novamente'));
check('nenhum "Salvo às" ambíguo sobrou na mesa/núcleo',
  !mesa.includes("'Salvo às '") && !nucleo24.includes("'Salvo às '"));

/* ---------- 8. Three.js fora da abertura ---------- */
check('Three.js não está no HTML inicial', !indexHtml.includes('three.min.js'));
check('Three.js carrega ao abrir a bandeja',
  facilidade.includes("loadScript('/assets/three.min.js'"));
if (/idle\(function\(\)\{\s*if\(typeof THREE/.test(facilidade))
  console.log('AVISO — preload do Three.js em idle continua em src/facilidade/22-facilidade-cobalto.js (fora do escopo da Frente 12; remover o bloco idle p/ não baixar 227 kB na abertura).');

/* ---------- preservado ---------- */
check('mesa livre sem sistema, ficha com +, um sistema de dados, públicas',
  inicial.includes('Mesa livre, sem sistema') &&
  inicial.includes('ficha começa em branco com o +') &&
  bandeja.includes('window.__frontiersDice') &&
  inicial.includes('publicTablesHtml()'));

console.log(failures ? `\n${failures} verificação(ões) falharam.` : '\nTodas as verificações da Frente 12 passaram.');
process.exit(failures ? 1 : 0);
