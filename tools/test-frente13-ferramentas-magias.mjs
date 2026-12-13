// Frente 13 — ferramentas + magias/habilidades.
// 1. Parte pura das magias: modelo em branco, exemplos genéricos
//    editáveis, pode-usar (sem saldo não gasta nem rola), cartão do
//    chat cabendo em 500 caracteres e cega sem total/fórmula.
// 2. Bundle inteiro em VM com stubs de DOM: geradores de cenário,
//    painéis da ficha (+), plugins liga/desliga, contadores sem
//    duplicar, Ambiente por plugin, Outliner sem botão morto,
//    Imersão só 2D com portas/portais p/ jogador, biblioteca.
// 3. Servidor de verdade (HTTP/SSE): sigilo de magias/trackers por
//    destinatário, contador do grupo na nuvem, cartão no chat,
//    rolagem cega, relay social (reação/sussurro/desconforto/
//    sugestão/nota) e cortina.
// Porta 5413, DATA_DIR=/tmp/f13-ferramentas-magias (apagado no início).
import { spawn } from 'node:child_process';
import { readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 5413;
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = '/tmp/f13-ferramentas-magias';
let failures = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASSOU' : 'FALHOU'} — ${name}${extra ? ' · ' + extra : ''}`);
  if (!ok) failures++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- 1. parte pura das magias ---------- */
const srcMagias = await readFile(path.join(root, 'src/magias/32-magias-e-habilidades.js'), 'utf8');
const pure = srcMagias.split('/*PURE-BEGIN*/')[1].split('/*PURE-END*/')[0];
const pctx = {};
vm.createContext(pctx);
vm.runInContext(pure + '\nthis.fxSpellNormalize=fxSpellNormalize;this.fxSpellBlank=fxSpellBlank;' +
  'this.fxSpellExamples=fxSpellExamples;this.fxSpellCanCast=fxSpellCanCast;' +
  'this.fxSpellCardText=fxSpellCardText;this.fxSpellParseCard=fxSpellParseCard;' +
  'this.fxSpellAreaShape=fxSpellAreaShape;', pctx);

const dono = { playerId: 'autor-1', name: 'Autor' };
const blank = pctx.fxSpellBlank(dono, { id: 'tok-1', name: 'Lia' });
check('modelo em branco: sem custo, sem rolagem, privada, do personagem',
  blank.costAmount === 0 && blank.formula === '' && blank.visibility === 'privada' &&
  blank.characterName === 'Lia' && blank.ownerId === 'autor-1');
const exemplos = pctx.fxSpellExamples(dono, { id: 'tok-1', name: 'Lia' });
check('exemplos genéricos editáveis (marcados, sem catálogo oficial)',
  exemplos.length >= 3 && exemplos.every((s) => s.example && /exemplo/i.test(s.name + s.description)));
check('exemplo sem rolagem existe (só cartão + custo)',
  exemplos.some((s) => !s.formula));
const norm = pctx.fxSpellNormalize({ name: 'X', kind: 'inventado', audience: 'todos', visibility: 'publica', color: 'red' }, dono);
check('normalização fecha valores desconhecidos (falha fechada)',
  norm.kind === 'magia' && norm.audience === 'publica' && norm.visibility === 'privada' && norm.color.startsWith('#'));

const magia = pctx.fxSpellNormalize({
  name: 'Rajada', characterName: 'Lia', costAmount: 2, costLabel: 'de mana',
  resourceTrackerId: 'trk-mana', range: '18 m', area: 'cone de 4 casas',
  description: 'Um disparo direto.', formula: '1d8+3', audience: 'publica',
}, dono);
const mana = { id: 'trk-mana', title: 'Mana', value: 5, max: 5 };
check('pode usar com saldo', pctx.fxSpellCanCast(magia, mana, { isOwner: true }).ok === true);
const semSaldo = pctx.fxSpellCanCast(magia, { ...mana, value: 1 }, { isOwner: true });
check('sem saldo: não usa (nada gasto nem rolado)', semSaldo.ok === false && /Sem saldo/.test(semSaldo.error));
check('recurso sumido: não usa, pede religar',
  pctx.fxSpellCanCast(magia, null, { isOwner: true }).ok === false);
check('espectador não usa', pctx.fxSpellCanCast(magia, mana, { isOwner: true, spectator: true }).ok === false);
check('outra pessoa não usa a minha; mestre pode',
  pctx.fxSpellCanCast(magia, mana, {}).ok === false &&
  pctx.fxSpellCanCast(magia, mana, { isHost: true }).ok === true);
check('sem usos restantes: não usa',
  pctx.fxSpellCanCast({ ...magia, usesMax: 2, usesLeft: 0 }, mana, { isOwner: true }).ok === false);

const card = pctx.fxSpellCardText(magia,
  { id: '#042', formula: '1d8+3', total: 11, detail: 'd8 [8] +3' },
  { title: 'Mana', from: 5, to: 3 });
check('cartão público: nome, personagem, custo gasto, alcance/área e registro',
  card.includes('✦ MAGIA · Rajada') && card.includes('Lia') && card.includes('Mana 5 → 3') &&
  card.includes('18 m') && card.includes('cone') && card.includes('1d8+3 = 11') && card.includes('#042'));
const parsed = pctx.fxSpellParseCard('Autor só mestre ' + card);
check('cartão é reconhecido p/ enfeitar no chat',
  parsed && parsed.name === 'Rajada' && /1d8\+3 = 11/.test(parsed.roll));
const cega = { ...magia, audience: 'cega' };
const cardCega = pctx.fxSpellCardText(cega,
  { id: '#043', formula: '1d8+3', total: 11, detail: 'd8 [8] +3', receiptOnly: true },
  { title: 'Mana', from: 5, to: 3 });
check('cartão cego: sem total, sem fórmula, sem faces — só o recibo',
  !cardCega.includes('11') && !cardCega.includes('1d8') && cardCega.includes('#043') &&
  /só para o mestre/.test(cardCega));
const longa = { ...magia, description: 'palavra '.repeat(300) };
const cardLonga = pctx.fxSpellCardText(longa, { id: '#044', formula: '1d8+3', total: 7 }, { title: 'Mana', from: 5, to: 3 });
check('cartão cabe nos 500 caracteres do servidor, sem cortar custo/registro',
  cardLonga.length <= 500 && cardLonga.includes('Mana 5 → 3') && cardLonga.includes('#044'));
check('forma da área pelo texto livre',
  pctx.fxSpellAreaShape('cone de 4 casas') === 'cone' &&
  pctx.fxSpellAreaShape('linha de 6 casas') === 'linha' &&
  pctx.fxSpellAreaShape('círculo de 3 casas') === 'circulo');

/* ---------- 2. bundle em VM (ferramenta a ferramenta) ---------- */
const buildSrc = await readFile(path.join(root, 'tools/build.mjs'), 'utf8');
const parts = [...buildSrc.matchAll(/'(src\/[^']+\.js)'/g)].map((m) => m[1])
  .filter((p) => !p.includes('modal') && !p.includes('sw.js'));
check('módulo de magias entra no build antes do fechamento',
  parts.includes('src/magias/32-magias-e-habilidades.js') &&
  parts.indexOf('src/magias/32-magias-e-habilidades.js') < parts.indexOf('src/nucleo/28-integracao.js'));
check('CSS de ferramentas/magias entra no build',
  buildSrc.includes('21-ferramentas-magias.css'));

let bundle = '';
for (const p of parts) bundle += await readFile(path.join(root, p), 'utf8');
bundle = bundle.replace('(function(){', '').replace(/\}\)\(\);\s*$/, '');
const store = {};
const elStub = () => ({
  style: {}, dataset: {}, hidden: false, textContent: '', innerHTML: '',
  classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
  setAttribute() {}, getAttribute: () => null, appendChild() {}, insertAdjacentHTML() {},
  remove() {}, querySelector: () => null, querySelectorAll: () => [], addEventListener() {},
  closest: () => null, focus() {}, click() {}, scrollIntoView() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 500 }),
  getContext: () => new Proxy({}, {
    get: (t, k) => k === 'measureText' ? () => ({ width: 10 })
      : (k === 'createLinearGradient' || k === 'createRadialGradient') ? () => ({ addColorStop() {} })
      : () => {},
  }),
  clientWidth: 800, clientHeight: 500, width: 800, height: 500,
  play: () => Promise.resolve(), pause() {},
});
const ctx = {
  console, Math, JSON, Date, Object, Array, String, Number, Boolean, Promise, Set, Map,
  Uint32Array, RegExp, Error, innerWidth: 1200, innerHeight: 800, devicePixelRatio: 1,
  document: {
    getElementById: () => null, createElementNS: elStub, querySelector: () => null,
    querySelectorAll: () => [], createElement: elStub,
    body: Object.assign(elStub(), { appendChild() {} }), addEventListener() {},
    documentElement: Object.assign(elStub(), { style: { setProperty() {} } }),
    readyState: 'complete', hidden: false, activeElement: null,
  },
  localStorage: {
    getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; },
    removeItem: (k) => { delete store[k]; },
  },
  location: { search: '', protocol: 'http:', pathname: '/', origin: 'http://x' },
  navigator: {}, crypto: globalThis.crypto, Image: class { constructor() { this.complete = false; } },
  Blob: class {}, URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
  setTimeout, clearTimeout, setInterval: () => 0, clearInterval,
  requestAnimationFrame: () => 0, FileReader: class {}, Event: class {},
  CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } },
  MutationObserver: class { observe() {} disconnect() {} },
  EventSource: class { addEventListener() {} close() {} },
  fetch: () => Promise.reject(new Error('sem rede no harness')),
  btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
  atob: (s) => Buffer.from(s, 'base64').toString('binary'),
  prompt: () => null, alert() {}, AudioContext: class {}, webkitAudioContext: class {},
};
ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
ctx.window.addEventListener = () => {}; ctx.addEventListener = () => {}; ctx.dispatchEvent = () => true;
vm.createContext(ctx);
let bundleOk = true;
try { vm.runInContext(bundle, ctx, { filename: 'bundle.js' }); } catch (e) { bundleOk = false; console.log(e.message); }
check('bundle inteiro carrega com o módulo de magias', bundleOk);
const run = (code) => vm.runInContext(code, ctx);
const probe = (name, code) => {
  try { run(code); check(name, ctx.__r === true, ctx.__extra || ''); }
  catch (e) { check(name, false, e.message); }
  ctx.__r = false; ctx.__extra = '';
};

probe('geradores de cenário: masmorra/taverna/floresta/vila/caverna sem quebrar', `
  __r=['masmorra','taverna','floresta','vila','caverna'].every(function(theme){
    var sc=newScenario('x');generateScenario(sc,theme);
    return Object.keys(sc.cells).length>50;
  });`);
probe('ferramentas do editor: terreno/carimbo/parede/porta/rótulo/balde/borracha', `
  var sc=activeScenario();
  ['terreno','carimbo','parede','porta','rotulo','balde'].forEach(function(tool){
    BOARD.tool=tool;BOARD.labelText='Porto';
    applyTool(sc,{x:3,y:3,fx:3.1,fy:3.1},{});
  });
  __r=Object.keys(sc.walls).length>0&&!!sc.doors['3,3:W'];`);
probe('todos os painéis da ficha (+) renderizam, inclusive magias', `
  __r=PANEL_TYPES.every(function(p){
    var panel=addPanel(p[0]);
    return widgetHtml(panel).length>80;
  })&&PANEL_TYPES.some(function(p){return p[0]==='magias'});`);
probe('conjunto de linhas tem −/+ por linha', `
  var p=addPanel('linhas');
  __r=widgetHtml(p).includes('data-act="trk-line"');`);
probe('todos os plugins ligam e desligam', `
  var falhas=[];
  PLUGINS.forEach(function(p){
    try{
      setPlugin(p[0],true);var on=pluginOn(p[0]);
      setPlugin(p[0],false);
      /* resumo é ação: exporta e desliga sozinho */
      if(p[0]!=='resumo'&&(!on||pluginOn(p[0])))falhas.push(p[0]);
    }catch(e){falhas.push(p[0]+': '+e.message)}
  });
  __extra=falhas.join(', ');
  __r=falhas.length===0;`);
probe('contadores compartilhados não duplicam ao religar', `
  var antes=S.panels.filter(function(p){return p.type==='contador'}).length;
  setPlugin('contadores',true);setPlugin('contadores',false);setPlugin('contadores',true);
  __r=S.panels.filter(function(p){return p.type==='contador'}).length===Math.max(antes,1);`);
probe('Ambiente respeita cada plugin (só reações ligado)', `
  S.plugins={reacoes:true};
  var h=ambienteCardHtml();
  __r=!h.includes('weather-set')&&!h.includes('sound-toggle')&&h.includes('data-act="emote"');`);
probe('Outliner sem categoria morta e sem grid clicável p/ jogador', `
  S.roleMode='jogador';
  var p=addPanel('outliner');var h=outlinerHtml(p);
  __r=!h.includes('Desenhos')&&!h.includes('grid-apply-preset')&&h.includes('Magias e habilidades');
  S.roleMode='mestre';`);
probe('Imersão só 2D: câmera forçada de cima, sem aérea/isométrica', `
  S.immersion.camera='isometrica';
  var im=ensureImmersion();
  var h=tabImersao();
  __r=im.camera==='cima'&&!h.includes('imm-camera')&&!h.includes('Isométrica');`);
probe('Imersão do jogador: controles desligados + porta/portal usáveis', `
  S.roleMode='jogador';
  var im=ensureImmersion();
  im.segments=[{id:'porta-1',type:'porta',open:false,a:{x:0,y:0},b:{x:1,y:0}}];
  im.portals=[{id:'portal-1',name:'Passagem',destName:'Outro lado',x:.5,y:.5,to:{x:2,y:2},secret:false}];
  var h=tabImersao();
  __r=h.includes('imm-door')&&h.includes('imm-portal-use')&&h.includes('disabled');
  S.roleMode='mestre';`);
probe('biblioteca: aba, painel e exemplos renderizam', `
  S.spells=fxSpellExamples({playerId:ME.playerId,name:ME.name},{id:'',name:'Lia'});
  var aba=tabMagias();
  var painel=magiasPanelHtml(addPanel('magias'));
  __r=aba.includes('Rajada simples')&&aba.includes('Nova em branco')&&
      painel.includes('data-act="spell-use"')&&
      TABS.some(function(t){return t[0]==='magias'});`);
probe('calendário avança e nomes/tabelas geram', `
  ensureCalendar();advanceCalendar(30);
  __r=S.calendar.day>=1&&generateName('pessoa').length>2&&generateName('taverna').length>2;`);

/* contratos estáticos dos consertos de nuvem */
const srcNuvem = await readFile(path.join(root, 'src/rede/19-nuvem.js'), 'utf8');
check('sync do jogador preserva plugins/pdfs/ajustes/magias pessoais',
  /keepMine=\{[^}]*plugins:S\.plugins/.test(srcNuvem) &&
  srcNuvem.includes('spells:S.spells') && srcNuvem.includes('cloudMergeSpells') &&
  srcNuvem.includes('cloudMergeTrackers') && srcNuvem.includes("addEventListener('relay'"));
const srcPlugins = await readFile(path.join(root, 'src/plugins/14-extensoes.js'), 'utf8');
check('Modo TV tem botão de sair', srcPlugins.includes('fx-tv-exit') && srcPlugins.includes('Sair da TV'));
const cssMagias = await readFile(path.join(root, 'src/styles/21-ferramentas-magias.css'), 'utf8');
check('CSS do cartão de magia e da saída da TV', cssMagias.includes('.fx-spell-card') && cssMagias.includes('.fx-tv-exit'));
const cssImersao = await readFile(path.join(root, 'src/styles/11-imersao.css'), 'utf8');
check('CSS sem inclinação de câmera (só 2D)',
  !cssImersao.includes('rotateX') && !cssImersao.includes('rotateZ'));

/* ---------- 3. servidor de verdade ---------- */
async function api(method, p, body, tok) {
  const r = await fetch(BASE + p, {
    method,
    headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null; try { data = await r.json(); } catch { /* sem json */ }
  return { status: r.status, data };
}
function startServer(dataDir) {
  const proc = spawn(process.execPath, [path.join(root, 'server/server.mjs')], {
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: dataDir },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  proc.stderr.on('data', (d) => process.stderr.write('[servidor] ' + d));
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('servidor não subiu')), 8000);
    proc.stdout.on('data', (d) => { if (String(d).includes('no ar')) { clearTimeout(timer); resolve(proc); } });
    proc.on('exit', (c) => { clearTimeout(timer); reject(new Error('servidor saiu com código ' + c)); });
  });
}
const stop = (proc) => new Promise((resolve) => {
  if (!proc || proc.exitCode !== null) return resolve();
  proc.once('exit', resolve); proc.kill('SIGTERM'); setTimeout(resolve, 2000);
});
async function sseClient(code, tok) {
  const ctrl = new AbortController();
  const res = await fetch(`${BASE}/api/rooms/${code}/events?token=${encodeURIComponent(tok)}`,
    { signal: ctrl.signal });
  const client = { raw: '', events: [], close: () => ctrl.abort() };
  (async () => {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        client.raw += chunk; buffer += chunk;
        let idx;
        while ((idx = buffer.indexOf('\n\n')) >= 0) {
          const frame = buffer.slice(0, idx); buffer = buffer.slice(idx + 2);
          const type = (frame.match(/^event: (.+)$/m) || [])[1];
          const dataLine = (frame.match(/^data: (.+)$/m) || [])[1];
          if (type && dataLine) {
            try { client.events.push({ type, data: JSON.parse(dataLine) }); } catch { /* ping */ }
          }
        }
      }
    } catch { /* fechado pelo teste */ }
  })();
  client.waitFor = async (pred, timeout = 6000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      const hit = client.events.find(pred);
      if (hit) return hit;
      await sleep(60);
    }
    return null;
  };
  return client;
}

await rm(DATA_DIR, { recursive: true, force: true });
const server = await startServer(DATA_DIR);
try {
  const created = await api('POST', '/api/rooms', { name: 'Mesa Frente 13', publicOpen: true, publicMax: 10 });
  const code = created.data.code;
  const gmKey = created.data.gmKey;
  check('sala criada', created.status === 201 && !!code && !!gmKey, code);
  const join = async (name, playerId, extra = {}) =>
    (await api('POST', `/api/rooms/${code}/join`, { name, playerId, ...extra })).data;
  const gm = await join('Mestra', 'gm-1', { gmKey });
  const autor = await join('Autor', 'autor-1');
  const terceiro = await join('Terceiro', 'terceiro-1');
  const espectador = await join('Espectador', 'esp-1', { public: true, role: 'espectador' });
  check('papéis: mestre/jogador/espectador',
    gm.role === 'mestre' && autor.role === 'jogador' && espectador.role === 'espectador');

  const state = {
    plus: {
      spells: [
        { id: 'sp-privada', ownerId: 'gm-1', ownerName: 'Mestra', name: 'SEGREDO-MAGIA', visibility: 'privada' },
        { id: 'sp-mestre', ownerId: 'gm-1', ownerName: 'Mestra', name: 'Só mestre', visibility: 'mestre' },
        { id: 'sp-grupo', ownerId: 'gm-1', ownerName: 'Mestra', name: 'Magia da mesa', visibility: 'grupo' },
      ],
      trackers: [
        { id: 'trk-privado', title: 'SEGREDO-TRACKER', value: 3, max: 10, min: 0, ownerId: 'gm-1', visibility: 'privado', editableBy: 'dono', format: 'barra' },
        { id: 'trk-grupo', title: 'Contador do grupo', value: 2, max: 5, min: 0, ownerId: 'gm-1', ownerName: 'Mestra', visibility: 'grupo-numero', editableBy: 'grupo', format: 'contador' },
        { id: 'trk-resumo', title: 'HP do chefe', value: 2, max: 10, min: 0, ownerId: 'gm-1', ownerName: 'Mestra', visibility: 'grupo-resumo', editableBy: 'dono', format: 'barra' },
        { id: 'trk-mestre', title: 'Recurso reservado', value: 4, max: 9, min: 0, ownerId: 'gm-1', visibility: 'mestre', editableBy: 'dono', format: 'barra' },
      ],
      panels: [{ id: 'painel-secreto', type: 'notas' }],
      layouts: { exploracao: {} },
      plugins: { tv: true },
      settings: { reducedMotion: true },
      pdfs: [{ id: 'pdf-1', name: 'segredo.pdf', dataUrl: 'data:application/pdf;base64,AAAA' }],
      board: { placed: [], paused: false, locked: false },
      ambience: { weather: 'chuva', light: 'noite' },
      music: { src: null, name: '', loop: true, playing: false, volume: 0.7 },
    },
    core: {
      scenes: [{ id: 'cena-1', name: 'Porto', cols: 16, rows: 10, tokens: [
        { id: 'heroi-1', name: 'Lia', kind: 'heroi', x: 2, y: 2, hp: 10, maxHp: 10, ownerId: 'autor-1' },
      ] }],
      activeSceneId: 'cena-1',
      frontiers: { liveSceneId: 'cena-1' },
      log: [],
    },
    at: Date.now(),
  };
  const put = await api('PUT', `/api/rooms/${code}/state`, { baseRevision: 0, state }, gm.token);
  check('mestre salva estado com magias/trackers', put.status === 200);

  const viewAutor = (await api('GET', `/api/rooms/${code}/state`, null, autor.token)).data;
  const plusAutor = viewAutor.state.plus;
  check('jogador só recebe magia de grupo (privada/mestre não viajam)',
    plusAutor.spells.length === 1 && plusAutor.spells[0].id === 'sp-grupo' &&
    !JSON.stringify(plusAutor).includes('SEGREDO-MAGIA'));
  const trackerIds = plusAutor.trackers.map((t) => t.id);
  check('trackers: grupo-numero viaja; privado/mestre/resumo não viajam inteiros',
    trackerIds.includes('trk-grupo') && !trackerIds.includes('trk-privado') &&
    !trackerIds.includes('trk-mestre') && !trackerIds.includes('trk-resumo') &&
    !JSON.stringify(plusAutor).includes('SEGREDO-TRACKER'));
  check('grupo-resumo chega só como estado resumido, sem o número',
    plusAutor.shared['trk-resumo'] && plusAutor.shared['trk-resumo'].summaryOnly === true &&
    plusAutor.shared['trk-resumo'].tracker.summary === 'Grave' &&
    plusAutor.shared['trk-resumo'].tracker.value === undefined);
  check('painéis/plugins/ajustes/PDF pessoal do mestre não viajam',
    plusAutor.panels === undefined && plusAutor.plugins === undefined &&
    plusAutor.settings === undefined && (plusAutor.pdfs || []).length === 0);

  const viewEsp = (await api('GET', `/api/rooms/${code}/state`, null, espectador.token)).data;
  check('espectador lê a biblioteca de grupo, sem segredos',
    viewEsp.state.plus.spells.length === 1 &&
    !JSON.stringify(viewEsp.state.plus).includes('SEGREDO'));

  /* contador do grupo na nuvem */
  const editGrupo = await api('POST', `/api/rooms/${code}/core-action`,
    { action: { type: 'tracker', tracker: { ...state.plus.trackers[1], value: 99 } } }, autor.token);
  check('jogador mexe no contador do grupo', editGrupo.status === 200);
  const viewTerceiro = (await api('GET', `/api/rooms/${code}/state`, null, terceiro.token)).data;
  const contador = viewTerceiro.state.plus.trackers.find((t) => t.id === 'trk-grupo');
  check('valor preso no máximo e visível p/ o grupo', contador && contador.value === 5);
  const editPrivado = await api('POST', `/api/rooms/${code}/core-action`,
    { action: { type: 'tracker', tracker: { ...state.plus.trackers[0], value: 9 } } }, autor.token);
  check('jogador não mexe em tracker privado alheio', editPrivado.status === 403);
  const novoTracker = await api('POST', `/api/rooms/${code}/core-action`,
    { action: { type: 'tracker', tracker: { id: 'trk-autor', title: 'Mana da Lia', value: 3, max: 5, min: 0, visibility: 'grupo-numero', editableBy: 'dono', format: 'barra' } } },
    autor.token);
  check('jogador publica o próprio recurso compartilhado', novoTracker.status === 200);

  /* cartão de magia no chat */
  const cardText = pctx.fxSpellCardText(magia,
    { id: '#001', formula: '1d8+3', total: 11 }, { title: 'Mana', from: 5, to: 3 });
  const chatPub = { type: 'chat', message: { id: 'cartao-1', text: cardText, visibility: 'publica' } };
  await api('POST', `/api/rooms/${code}/core-action`, { action: chatPub }, autor.token);
  await api('POST', `/api/rooms/${code}/core-action`, { action: chatPub }, autor.token);
  const cardReservada = { type: 'chat', message: { id: 'cartao-2', text: '✦ MAGIA · Segredo\n🎲 1d8+3 = 9 · registro #002', visibility: 'mestre' } };
  await api('POST', `/api/rooms/${code}/core-action`, { action: cardReservada }, autor.token);
  const logTerceiro = (await api('GET', `/api/rooms/${code}/state`, null, terceiro.token)).data.state.core.log;
  const logGm = (await api('GET', `/api/rooms/${code}/state`, null, gm.token)).data.state.core.log;
  check('cartão público chega ao grupo uma vez só (idempotente)',
    logTerceiro.filter((m) => m.id === 'cartao-1').length === 1);
  check('cartão reservado: terceiro não vê, mestre vê',
    !logTerceiro.some((m) => m.id === 'cartao-2') && logGm.some((m) => m.id === 'cartao-2'));

  /* rolagem cega associada */
  const rollCega = await api('POST', `/api/rooms/${code}/roll`,
    { requestId: 'magia-cega-1', formula: '1d8+3', character: 'Lia', reason: 'Rajada', origin: 'magia', audience: 'cega' },
    autor.token);
  check('rolagem cega: autor recebe recibo sem total',
    rollCega.status === 201 && rollCega.data.record.receiptOnly === true &&
    rollCega.data.record.total === undefined);
  const viewTerceiro2 = (await api('GET', `/api/rooms/${code}/state`, null, terceiro.token)).data;
  check('rolagem cega não aparece p/ terceiro',
    !(viewTerceiro2.rolls || []).some((r) => r.reason === 'Rajada'));
  const viewGm = (await api('GET', `/api/rooms/${code}/state`, null, gm.token)).data;
  check('mestre vê o total da rolagem cega',
    (viewGm.rolls || []).some((r) => r.reason === 'Rajada' && typeof r.total === 'number'));

  /* relay social */
  const sseAutor = await sseClient(code, autor.token);
  const sseTerceiro = await sseClient(code, terceiro.token);
  const sseGm = await sseClient(code, gm.token);
  await sleep(300);
  const relay = (tok, kind, payload) => api('POST', `/api/rooms/${code}/core-action`,
    { action: { type: 'relay', kind, payload } }, tok);

  const emote = await relay(autor.token, 'emote', { symbol: '✦', label: 'Bravo!' });
  const emoteChegou = await sseTerceiro.waitFor((e) => e.type === 'relay' && e.data.kind === 'emote');
  check('reação chega aos outros pela nuvem', emote.status === 200 && !!emoteChegou);
  check('autor não recebe a própria reação de volta',
    !sseAutor.events.some((e) => e.type === 'relay' && e.data.kind === 'emote'));
  const emoteEsp = await relay(espectador.token, 'emote', { symbol: '✦', label: 'Bravo!' });
  check('espectador não manda reação', emoteEsp.status === 403);
  const emoteInvalido = await relay(autor.token, 'emote', { symbol: '💣', label: 'x' });
  check('símbolo fora da lista é recusado', emoteInvalido.status === 403);

  await relay(autor.token, 'whisper', { id: 'suss-1', toId: 'terceiro-1', text: 'segredo entre nós' });
  const sussTerceiro = await sseTerceiro.waitFor((e) => e.type === 'relay' && e.data.kind === 'whisper');
  const sussGm = await sseGm.waitFor((e) => e.type === 'relay' && e.data.kind === 'whisper');
  check('sussurro chega ao destinatário e ao mestre (declarado)', !!sussTerceiro && !!sussGm);

  await relay(autor.token, 'discomfort', {});
  const desc = await sseGm.waitFor((e) => e.type === 'relay' && e.data.kind === 'discomfort');
  check('desconforto chega só ao mestre',
    !!desc && !sseTerceiro.events.some((e) => e.type === 'relay' && e.data.kind === 'discomfort'));

  const sugJogador = await relay(autor.token, 'suggest', { type: 'relogio', title: 'Relógio' });
  check('jogador não sugere painel pela mesa', sugJogador.status === 403);
  await relay(gm.token, 'suggest', { type: 'relogio', title: 'Relógio da cena' });
  const sug = await sseAutor.waitFor((e) => e.type === 'relay' && e.data.kind === 'suggest');
  check('sugestão do mestre chega ao jogador', !!sug);

  await relay(autor.token, 'note-share',
    { share: { id: 'nota-1', title: 'Pista', text: 'trecho escolhido', toName: 'Terceiro' } });
  const nota = await sseTerceiro.waitFor((e) => e.type === 'relay' && e.data.kind === 'note-share');
  check('trecho de nota chega a quem foi indicado',
    !!nota && nota.data.payload.share.text === 'trecho escolhido');

  await relay(autor.token, 'reroll-ask', { recordId: '#001', reason: '' });
  const reroll = await sseGm.waitFor((e) => e.type === 'relay' && e.data.kind === 'reroll-ask');
  check('pedido de nova rolagem chega ao mestre', !!reroll);

  /* cortina: reação e desconforto passam, o resto espera */
  await api('POST', `/api/rooms/${code}/curtain`, { hidden: true }, gm.token);
  const emoteCortina = await relay(autor.token, 'emote', { symbol: '♥', label: 'Amei' });
  const chatCortina = await api('POST', `/api/rooms/${code}/core-action`,
    { action: { type: 'chat', message: { id: 'cartao-3', text: 'oi', visibility: 'publica' } } }, autor.token);
  check('com cortina: reação passa, chat/magia esperam a cena',
    emoteCortina.status === 200 && chatCortina.status === 403);
  await api('POST', `/api/rooms/${code}/curtain`, { hidden: false }, gm.token);

  sseAutor.close(); sseTerceiro.close(); sseGm.close();
} finally {
  await stop(server);
  if (!failures) await rm(DATA_DIR, { recursive: true, force: true });
  else console.log(`Dados mantidos p/ inspeção em ${DATA_DIR}`);
}

console.log(failures ? `\n${failures} falha(s)` : '\nTudo passou');
process.exit(failures ? 1 : 0);
