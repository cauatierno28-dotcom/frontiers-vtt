// Frente 14 — rolagem como no vídeo do Owlbear (69s, celular):
// coluna de ícones à esquerda, pílula ROLAR no centro, ↻/total/× no
// topo da bandeja, dado grafite grande que atravessa a bandeja alta,
// quica nas paredes e pousa onde parar (face de cima = registro,
// giro vertical livre). Sem navegador: física pura simulada com o
// arremesso novo + contratos de estrutura do render/CSS.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFile(path.join(root, rel), 'utf8');
let failures = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASSOU' : 'FALHOU'} — ${name}${extra ? ' · ' + extra : ''}`);
  if (!ok) failures++;
};

const geo = await read('src/dados/02-geometria-dos-solidos.js');
const bandeja = await read('src/dados/05-bandeja-de-dados.js');
const css = await read('src/styles/03-bandeja.css');
const slice = (src, from, to) => {
  const a = src.indexOf(from), b = src.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error(`trecho não encontrado: ${from} .. ${to}`);
  return src.slice(a, b);
};
const ctx = { console, Math, JSON };
vm.createContext(ctx);
vm.runInContext([
  slice(geo, 'var V={', 'function secureFace'),
  slice(bandeja, 'function expandPieces', '/* Three.js só ao abrir'),
  slice(bandeja, 'function restingFace', '/* ============================================================\n   FÍSICA PURA'),
  slice(bandeja, '/*F13-PHYSICS-BEGIN*/', '/*F13-PHYSICS-END*/'),
].join('\n'), ctx);
const D = ctx;
const seeded = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };

/* ---------- 1. giro vertical livre não muda a face de cima ---------- */
{
  let worst = 0;
  for (const sides of [4, 6, 8, 10, 12, 20]) {
    const def = D.solid(sides);
    const values = sides === 10 ? [0, 3, 9] : [1, Math.ceil(sides / 2), sides];
    for (const value of values) for (const yaw of [0, 0.7, 2.4, 5.9]) {
      const q = D.quatYaw(D.quatFromBasis(D.targetBasis(def, { sides, value })), yaw);
      if (sides === 4) {
        worst = Math.max(worst, Math.abs(D.quatRotate(q, def.vertices[value - 1])[1] - 1));
      } else {
        const ups = def.faces.map((f) => D.quatRotate(q, f.normal)[1]);
        if (def.faces[ups.indexOf(Math.max(...ups))].value !== value) worst = 9;
        worst = Math.max(worst, Math.abs(Math.max(...ups) - 1));
      }
    }
  }
  check('yaw livre: face de cima continua sendo o resultado (6≠12)', worst < 1e-6, `desvio=${worst}`);
}

/* ---------- 2. arremesso atravessa a bandeja e pousa livre ---------- */
function simulate(pieces, seed, maxSeconds = 4.5) {
  const rng = seeded(seed);
  const bounds = D.diceTrayBounds();
  const dieScale = D.dieScaleFor(pieces.length);
  const bodies = pieces.map((p, i) => {
    const def = D.solid(p.sides);
    const th = D.diceThrow(rng, bounds, i, pieces.length, null);
    const q = [rng() - 0.5, rng() - 0.5, rng() - 0.5, rng() - 0.5];
    const qn = Math.hypot(...q);
    return {
      p: th.p, v: th.v, w: th.w, q: q.map((x) => x / qn),
      restY: D.restingFace(def, p).support * dieScale,
      tx: 0, tz: 0, // grade não existe mais: tx/tz nascem neutros
      targetQ: D.quatYaw(D.quatFromBasis(D.targetBasis(def, p)), rng() * Math.PI * 2),
      radius: dieScale, settled: false, settleT: 0, delay: th.delay, piece: p, def,
      minZ: 99, maxZ: -99, wallHits: 0,
    };
  });
  const dt = 1 / 90;
  let t = 0, out = false, nan = false;
  while (t < maxSeconds && !bodies.every((b) => b.settled)) {
    if (t > 2.6) { // mesmo assentamento guiado do animate3d
      for (const b of bodies) {
        if (b.settled) continue; b.delay = 0;
        if (!b._guided) { b._guided = true; b.tx = Math.max(-bounds.x, Math.min(bounds.x, b.p[0])); b.tz = Math.max(-bounds.z, Math.min(bounds.z, b.p[2])); }
        const k = 1 - Math.pow(0.00001, dt);
        D.quatSlerpInPlace(b.q, b.targetQ, k);
        b.p[0] += (b.tx - b.p[0]) * k; b.p[2] += (b.tz - b.p[2]) * k; b.p[1] += (b.restY - b.p[1]) * k;
        if (D.quatAngleTo(b.q, b.targetQ) < 0.02 && Math.hypot(b.tx - b.p[0], b.tz - b.p[2]) < 0.06) {
          b.settled = true; b.q = b.targetQ.slice(); b.p = [b.tx, b.restY, b.tz];
        }
      }
    } else {
      const before = bodies.map((b) => Math.sign(b.v[2]));
      D.stepDicePhysics(bodies, dt, { bounds, rng, allowUnsettle: t < 2.0 });
      bodies.forEach((b, i) => { if (before[i] && Math.sign(b.v[2]) && before[i] !== Math.sign(b.v[2]) && Math.abs(b.p[2]) > bounds.z - 0.3) b.wallHits++; });
    }
    t += dt;
    for (const b of bodies) {
      if (b.delay <= 0) { b.minZ = Math.min(b.minZ, b.p[2]); b.maxZ = Math.max(b.maxZ, b.p[2]); }
      if (Math.abs(b.p[0]) > bounds.x + 0.6 || Math.abs(b.p[2]) > bounds.z + 0.6 || b.p[1] < b.restY - 0.01) out = true;
      if (![...b.p, ...b.v, ...b.q].every(Number.isFinite)) nan = true;
    }
  }
  return { bodies, t, out, nan, bounds };
}
{
  const cases = [
    ['1d20', [{ sides: 20, value: 17 }]],
    ['vantagem 2d20', [{ sides: 20, value: 18 }, { sides: 20, value: 7, discarded: true }]],
    ['1d6', [{ sides: 6, value: 4 }]],
    ['d100 (par de d10)', D.expandPieces({ faces: [{ sides: 100, chain: [73], discarded: false }] })],
    ['8 dados mistos', [4, 6, 8, 10, 12, 20, 20, 6].map((s, i) => ({ sides: s, value: (i * 3) % s + 1 }))],
    ['32 dados (teto)', Array.from({ length: 32 }, (_, i) => ({ sides: 6, value: i % 6 + 1 }))],
  ];
  for (const [name, pieces] of cases) {
    let ok = true, detail = '', worstT = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const r = simulate(pieces, seed * 104729);
      worstT = Math.max(worstT, r.t);
      if (!r.bodies.every((b) => b.settled)) { ok = false; detail = `seed ${seed} não pousou`; }
      if (r.out || r.nan) { ok = false; detail = `seed ${seed} fora da bandeja/NaN`; }
      for (const b of r.bodies) {
        if (D.quatAngleTo(b.q, b.targetQ) > 0.03) { ok = false; detail = 'fora da orientação do registro'; }
        if (Math.abs(b.p[0]) > r.bounds.x + 0.01 || Math.abs(b.p[2]) > r.bounds.z + 0.01) { ok = false; detail = 'pousou fora das paredes'; }
        if (b.piece.sides !== 4 && D.quatRotate(b.q, D.topFace(b.def, b.piece).normal)[1] < 0.999) { ok = false; detail = 'face de cima ≠ resultado'; }
      }
    }
    check(`pouso livre na face do registro: ${name}`, ok, detail || `pior tempo ${worstT.toFixed(2)}s (8 sementes)`);
  }
  // viagem: 1 dado atravessa a bandeja alta (fundo -> volta), como no vídeo
  let travelOk = 0, wallOk = 0, settleSpread = new Set();
  for (let seed = 1; seed <= 12; seed++) {
    const r = simulate([{ sides: 20, value: 9 }], seed * 31337);
    const b = r.bodies[0];
    if (b.maxZ - b.minZ > 7) travelOk++;           // bandeja tem 12,4 de fundo
    if (b.minZ < -4.5) wallOk++;                    // chegou perto da parede do fundo
    settleSpread.add(`${b.p[0].toFixed(1)},${b.p[2].toFixed(1)}`);
  }
  check('arremesso atravessa a bandeja (percurso > 7 de 12,4)', travelOk >= 10, `${travelOk}/12`);
  check('dado chega à parede do fundo e volta', wallOk >= 9, `${wallOk}/12`);
  check('pouso não é grade: posições finais variam', settleSpread.size >= 9, `${settleSpread.size} posições distintas em 12`);
  // tamanho do dado em relação à bandeja (vídeo: ~1/4 da largura)
  check('dado grande: diâmetro ≈ 39% da largura útil p/ 1 dado, menor com muitos',
    D.dieScaleFor(1) * 2 / (D.diceTrayBounds().x * 2) > 0.35 && D.dieScaleFor(32) < D.dieScaleFor(1) * 0.6,
    `escala 1 dado=${D.dieScaleFor(1)} 32=${D.dieScaleFor(32)}`);
}

/* ---------- 3. contratos de fluxo/estrutura (vídeo) ---------- */
{
  check('coluna à esquerda antes do palco, ícones com número e selo',
    bandeja.indexOf('fx13-rail') < bandeja.indexOf('fx14-stagewrap') &&
    bandeja.includes('fx14-die-num') && bandeja.includes('fx14-badge'));
  check('pílula ROLAR flutuante é o botão de rolar',
    bandeja.includes('fx14-rollpill') && bandeja.includes('data-act="roll"'));
  check('↻ e × dentro da bandeja (topo), limpar em 1 toque',
    bandeja.includes('fx14-stagehead') && bandeja.includes('fx14-clear') && bandeja.includes("act==='fx14-clear'"));
  check('sem barra de rolagem embaixo nem fileira de chips',
    !bandeja.includes('fx-rollbar') && !bandeja.includes('fx-tray-actions'));
  check('modificador/vantagem/desvantagem no popup do +/−',
    bandeja.includes('fx14-pluspop') && bandeja.includes('fx13-adv') && bandeja.includes('fx13-dis'));
  check('olho de sigilo continua na coluna (pública/reservada/cega)',
    bandeja.includes('fx13-eye') && bandeja.includes('AUDIENCE_META'));
  check('total anterior fica esmaecido durante o arremesso (vídeo)',
    bandeja.includes('fx14-rolling') && !bandeja.includes("overlay.classList.remove('show')"));
  check('seleção nova limpa total/dado pousado e mostra prévia',
    bandeja.includes('_selectionChanged') && bandeja.includes('restingDiceHtml'));
  check('dado padrão grafite com número branco (escolha explícita respeitada)',
    bandeja.includes("'#262a31'") && bandeja.includes('function diceColor'));
  check('CSS: feltro quase preto, pílula roxa, total branco simples',
    css.includes('.fx14-rollpill') && css.includes('#b39df2') && css.includes('.fx14-stagehead'));
  check('perf mantida: DPR 1,5 no celular, sombra 512, Three.js sob demanda',
    bandeja.includes('mobile?1.5:1.75') && bandeja.includes('mobile?512:1024') &&
    bandeja.includes('function ensureThree'));
  check('registro oficial único: animação só representa o registro',
    bandeja.includes('requestOfficialRoll') && bandeja.includes('queueAnimation'));
}

/* ---------- 4. render da bandeja (DOM mínimo) ---------- */
{
  const ctx2 = { console, Math, JSON };
  vm.createContext(ctx2);
  vm.runInContext([
    slice(geo, 'var V={', 'function secureFace'),
    `var esc=(x)=>String(x==null?'':x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
     var S={tray:{dock:'bottom',size:520},dice:{color:'#9a5a28',ink:'#f2ead8',font:'Cinzel',material:'brilhante',opacity:1,volume:.5,use2d:false,reduced:false},
       opportunities:[],lastReceipt:null,rolls:[],simRolls:[]};
     var NET={status:'conectado',conns:{},pending:{}};
     var ME={playerId:'p1',name:'Teste'};
     function isHost(){return true}
     function receiptHtml(){return ''}
     function rollHistoryHtml(){return ''}
     function bindStage(){}
     var __el={querySelector:()=>null,className:'',style:{},dataset:{},addEventListener(){},appendChild(){},innerHTML:''};
     var document={createElement:()=>({className:'',style:{},setAttribute(){},hidden:true})};
     var $=(sel)=>sel==='#fx-tray'?__el:null;
     var $$=()=>[];`,
    slice(bandeja, 'var TRAY=', 'function rerollLast'),
  ].join('\n'), ctx2);
  const render = () => { ctx2.renderTray(); return ctx2.__el.innerHTML; };
  let html = render();
  check('render inicial: coluna, prévia do d20 e pílula ROLAR',
    html.includes('fx13-rail') && html.includes('fx-rest-die') && html.includes('fx14-rollpill') &&
    html.indexOf('fx13-rail') < html.indexOf('fx-stage'));
  check('render inicial: sem ↻ antes da primeira rolagem', !html.includes('fx13-reroll'));
  ctx2.TRAY.lastRequest = { formula: '1d20' }; ctx2.TRAY.showRollPill = false;
  html = render();
  check('depois de rolar: ↻ no topo, pílula some', html.includes('fx13-reroll') && !html.includes('fx14-rollpill'));
  ctx2.TRAY.counts = {}; ctx2.TRAY.lastRequest = null; ctx2.TRAY._formulaSeen = null;
  html = render();
  check('bandeja limpa (×): sem pílula, sem prévia, sem ↻',
    !html.includes('fx14-rollpill') && !html.includes('fx-rest-die') && !html.includes('fx13-reroll'));
  ctx2.TRAY.counts = { 20: 1 };
  html = render();
  check('limpar e tocar no d20: pílula ROLAR volta', html.includes('fx14-rollpill'));
  ctx2.TRAY.mode = 'vantagem'; ctx2.TRAY.showPlus = true; ctx2.TRAY._formulaSeen = null;
  html = render();
  check('vantagem: prévia com 2 dados + popup +/− aberto',
    (html.match(/fx-rest-die/g) || []).length === 2 && html.includes('fx14-pluspop') && html.includes('2d20kh1'));
  ctx2.TRAY.mode = null; ctx2.TRAY.counts = { 6: 3 }; ctx2.TRAY.modifier = 2; ctx2.TRAY._formulaSeen = null;
  html = render();
  check('só símbolos: olho sem texto, nomes em data-tip + aria-label',
    html.includes('data-tip="Adicionar d6"') && html.includes('data-tip="Histórico de rolagens"') &&
    html.includes('aria-label="Adicionar d6') && !html.includes('>Pública</span>'));
  check('popup +/−: DIS/ADV e símbolos com nome no tooltip',
    html.includes('>DIS</button>') && html.includes('>ADV</button>') &&
    bandeja.includes('bindTrayTips') && bandeja.includes('suppressUntil'));
  check('3d6+2: selo de contagem 3 e fórmula na legenda',
    html.includes('fx14-badge') && html.includes('>3</button>') && html.includes('3d6+2'));
}

console.log(failures ? `\n${failures} FALHA(S)` : '\nTUDO PASSOU');
process.exit(failures ? 1 : 0);
