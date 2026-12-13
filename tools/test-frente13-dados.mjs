// Frente 13 — dados 3D: geometria face-de-cima=resultado em TODAS as
// faces (incl. d100 1..100 e o quatérnio de pouso da física), física
// pura simulada (pouso, paredes, colisão dado–dado, custo por passo),
// vantagem/desvantagem/modificador, e servidor real: sigilo
// público/reservado/cego, idempotência por requestId, espectador.
// Sem build: extrai os trechos puros de src/dados/ e sobe o servidor
// numa porta própria (5413, DATA_DIR=/tmp/f13-server).
import { spawn } from 'node:child_process';
import { readFile, rm } from 'node:fs/promises';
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- extrai o núcleo puro de dados ---------- */
const geo = await read('src/dados/02-geometria-dos-solidos.js');
const bandeja = await read('src/dados/05-bandeja-de-dados.js');
const rede = await read('src/rede/03-autoridade-da-sala.js');
const slice = (src, from, to) => {
  const a = src.indexOf(from), b = src.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error(`trecho não encontrado: ${from} .. ${to}`);
  return src.slice(a, b);
};
const ctx = { console, Math, JSON };
vm.createContext(ctx);
vm.runInContext([
  slice(geo, 'var V={', 'function secureFace'),
  slice(rede, 'function resolveRoll', 'function audienceText'),
  slice(bandeja, 'function expandPieces', '/* Three.js só ao abrir'),
  slice(bandeja, 'function restingFace', '/* ============================================================\n   FÍSICA PURA'),
  slice(bandeja, '/*F13-PHYSICS-BEGIN*/', '/*F13-PHYSICS-END*/'),
  'var TRAY={counts:{20:1},modifier:0,explode:false,mode:null};',
  slice(bandeja, 'function trayModeActive', 'var AUDIENCE_META'),
].join('\n'), ctx);
const D = ctx;

/* ---------- 1. geometria: face de cima = resultado, sempre ---------- */
{
  const v = D.verifyDiceFaces();
  check('verifyDiceFaces: todas as faces + d100 1..100 + quatérnio de pouso',
    v.failures.length === 0 && v.checks >= 160, `${v.checks} conferências ${v.failures.slice(0, 3).join('; ')}`);
  for (const sides of [6, 8, 12, 20]) {
    const def = D.solid(sides);
    const ok = def.faces.every((f) => {
      const opp = def.faces.reduce((best, g) =>
        D.V.dot(g.normal, f.normal) < D.V.dot(best.normal, f.normal) ? g : best, def.faces[0]);
      return f.value + opp.value === sides + 1;
    });
    check(`d${sides}: faces opostas somam ${sides + 1}`, ok);
  }
  const d10 = D.solid(10);
  check('d10: faces opostas somam 9 (0..9)',
    d10.faces.every((f) => {
      const opp = d10.faces.reduce((best, g) =>
        D.V.dot(g.normal, f.normal) < D.V.dot(best.normal, f.normal) ? g : best, d10.faces[0]);
      return f.value + opp.value === 9;
    }));
  // regressão nomeada: o bug "6 em cima, total 12" — para cada valor do
  // d12/d20, a normal girada pelo quatérnio de pouso aponta p/ cima e
  // NENHUMA outra face aponta mais para cima que ela.
  let worst = 0;
  for (const sides of [4, 6, 8, 10, 12, 20]) {
    const def = D.solid(sides);
    const values = sides === 10 ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
      : Array.from({ length: sides }, (_, i) => i + 1);
    for (const value of values) {
      const q = D.quatFromBasis(D.targetBasis(def, { sides, value }));
      const ups = def.faces.map((f) => D.quatRotate(q, f.normal)[1]);
      const topIdx = ups.indexOf(Math.max(...ups));
      if (sides === 4) {
        const apex = D.quatRotate(q, def.vertices[value - 1]);
        worst = Math.max(worst, Math.abs(apex[1] - 1));
        if (def.faces[topIdx].value === value) worst = 9; // face oposta é a de baixo
      } else {
        if (def.faces[topIdx].value !== value) worst = 9;
        worst = Math.max(worst, Math.abs(ups[topIdx] - 1));
      }
    }
  }
  check('regressão 6≠12: face mais para cima é exatamente o resultado', worst < 1e-6, `desvio=${worst}`);
}

/* ---------- 2. vantagem / desvantagem / modificador (cliente) ---------- */
{
  const setTray = (counts, modifier, mode, explode = false) => {
    D.TRAY.counts = counts; D.TRAY.modifier = modifier; D.TRAY.mode = mode; D.TRAY.explode = explode;
  };
  setTray({ 20: 1 }, 5, 'vantagem');
  check('vantagem vira 2d20kh1+5', D.trayFormula() === '2d20kh1+5', D.trayFormula());
  setTray({ 20: 1 }, -2, 'desvantagem');
  check('desvantagem vira 2d20kl1-2', D.trayFormula() === '2d20kl1-2', D.trayFormula());
  setTray({ 20: 1, 6: 2 }, 0, 'vantagem');
  check('modo não se aplica fora de 1d20', D.trayFormula() === '2d6+1d20' || D.trayFormula() === '1d20+2d6', D.trayFormula());
  setTray({ 6: 2 }, 3, null);
  check('modificador comum', D.trayFormula() === '2d6+3', D.trayFormula());

  const seq = [7, 18];
  const adv = D.resolveRoll(D.parseFormula('2d20kh1+5'), () => seq.shift());
  check('resolveRoll vantagem: fica o maior, outro descartado',
    adv.total === 23 && adv.faces[0].discarded === true && adv.faces[1].discarded === false);
  const seq2 = [7, 18];
  const dis = D.resolveRoll(D.parseFormula('2d20kl1-2'), () => seq2.shift());
  check('resolveRoll desvantagem: fica o menor', dis.total === 5 && dis.faces[1].discarded === true);
  const pieces = D.expandPieces({ faces: adv.faces });
  check('peça descartada marcada p/ pousar esmaecida',
    pieces.length === 2 && pieces[0].discarded === true && pieces[1].discarded === false);
  const crit = D.expandPieces({ faces: [{ sides: 20, chain: [20], discarded: false }] });
  check('crítico marcado', crit[0].crit === true);
}

/* ---------- 3. física pura: pouso, paredes, colisão, custo ---------- */
function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
function makeBodies(pieces, rng) {
  const bounds = { x: 6.1, z: 4.1 };
  const cols = Math.ceil(Math.sqrt(pieces.length * 1.35));
  const rows = Math.ceil(pieces.length / cols);
  const spacing = Math.min(2.7, cols > 1 ? 10.6 / (cols - 1) : 2.7, rows > 1 ? 6.9 / (rows - 1) : 2.7);
  const dieScale = Math.max(0.5, Math.min(1, spacing / 2.55));
  return pieces.map((p, i) => {
    const def = D.solid(p.sides);
    const tx = (i % cols - (cols - 1) / 2) * spacing;
    const tz = (Math.floor(i / cols) - (rows - 1) / 2) * spacing;
    const startX = Math.max(-bounds.x, Math.min(bounds.x, tx * 0.55 + (rng() - 0.5) * 1.6));
    const q = [rng() - 0.5, rng() - 0.5, rng() - 0.5, rng() - 0.5];
    const qn = Math.hypot(...q);
    return {
      p: [startX, 2.6 + rng() * 1.4, bounds.z - 0.4],
      v: [(tx - startX) * 0.55 + (rng() - 0.5) * 1.6, 2.4 + rng() * 1.2, -4.6 - rng() * 1.4],
      q: q.map((x) => x / qn),
      w: [(rng() - 0.5) * 16, (rng() - 0.5) * 10, (rng() - 0.5) * 16],
      restY: D.restingFace(def, p).support * dieScale, tx, tz,
      targetQ: D.quatFromBasis(D.targetBasis(def, p)),
      radius: dieScale, settled: false, settleT: 0, delay: i * 0.045, piece: p, def,
    };
  });
}
function simulate(pieces, seed, maxSeconds = 4.5) {
  const rng = seeded(seed);
  const bodies = makeBodies(pieces, rng);
  const bounds = { x: 6.1, z: 4.1 };
  const dt = 1 / 90;
  let t = 0, maxSpeed = 0, outOfBounds = false, nan = false;
  while (t < maxSeconds && !bodies.every((b) => b.settled)) {
    // mesmo assentamento guiado final do animate3d depois de 2,6 s
    if (t > 2.6) {
      for (const b of bodies) {
        if (b.settled) continue; b.delay = 0;
        const k = 1 - Math.pow(0.00001, dt);
        D.quatSlerpInPlace(b.q, b.targetQ, k);
        b.p[0] += (b.tx - b.p[0]) * k; b.p[2] += (b.tz - b.p[2]) * k; b.p[1] += (b.restY - b.p[1]) * k;
        if (D.quatAngleTo(b.q, b.targetQ) < 0.02 && Math.hypot(b.tx - b.p[0], b.tz - b.p[2]) < 0.06) {
          b.settled = true; b.q = b.targetQ.slice(); b.p = [b.tx, b.restY, b.tz];
        }
      }
    } else {
      D.stepDicePhysics(bodies, dt, { bounds, rng, allowUnsettle: t < 2.0 });
    }
    t += dt;
    for (const b of bodies) {
      maxSpeed = Math.max(maxSpeed, Math.hypot(...b.v));
      if (Math.abs(b.p[0]) > bounds.x + 0.6 || Math.abs(b.p[2]) > bounds.z + 0.6 || b.p[1] < b.restY - 0.01) outOfBounds = true;
      if (![...b.p, ...b.v, ...b.q].every(Number.isFinite)) nan = true;
    }
  }
  return { bodies, t, maxSpeed, outOfBounds, nan };
}
{
  const cases = [
    ['1d20', [{ sides: 20, value: 17 }]],
    ['vantagem 2d20', [{ sides: 20, value: 18 }, { sides: 20, value: 7, discarded: true }]],
    ['d100 (par de d10)', D.expandPieces({ faces: [{ sides: 100, chain: [73], discarded: false }] })],
    ['8 dados mistos', [4, 6, 8, 10, 12, 20, 20, 6].map((s, i) => ({ sides: s, value: (i * 3) % s + 1 }))],
    ['32 dados (teto)', Array.from({ length: 32 }, (_, i) => ({ sides: 6, value: i % 6 + 1 }))],
  ];
  for (const [name, pieces] of cases) {
    let allOk = true, worstT = 0, detail = '';
    for (let seed = 1; seed <= 6; seed++) {
      const r = simulate(pieces, seed * 7919);
      worstT = Math.max(worstT, r.t);
      if (!r.bodies.every((b) => b.settled)) { allOk = false; detail = `seed ${seed} não pousou em ${r.t.toFixed(2)}s`; }
      if (r.outOfBounds || r.nan) { allOk = false; detail = `seed ${seed} fora da bandeja/NaN`; }
      for (const b of r.bodies) {
        if (D.quatAngleTo(b.q, b.targetQ) > 0.03) { allOk = false; detail = 'pousou fora da orientação do registro'; }
        if (b.piece.sides !== 4) {
          const face = D.topFace(b.def, b.piece);
          const up = D.quatRotate(b.q, face.normal)[1];
          if (up < 0.999) { allOk = false; detail = `face de cima não é o resultado (up=${up.toFixed(3)})`; }
        }
      }
    }
    check(`física pousa na face do registro: ${name}`, allOk, detail || `pior tempo ${worstT.toFixed(2)}s (6 sementes)`);
  }
  // colisão frontal: separa sem explodir energia
  const rng = seeded(42);
  const a = makeBodies([{ sides: 20, value: 5 }], rng)[0];
  const b = makeBodies([{ sides: 20, value: 9 }], rng)[0];
  a.p = [-2, a.restY, 0]; a.v = [6, 0, 0]; a.delay = 0;
  b.p = [2, b.restY, 0]; b.v = [-6, 0, 0]; b.delay = 0;
  let peak = 0;
  for (let i = 0; i < 90 * 3; i++) {
    D.stepDicePhysics([a, b], 1 / 90, { bounds: { x: 6.1, z: 4.1 }, rng, allowUnsettle: true });
    peak = Math.max(peak, Math.hypot(...a.v), Math.hypot(...b.v));
  }
  check('colisão dado–dado sem ganho de energia', peak <= 6.5, `pico=${peak.toFixed(2)} (entrada 6)`);
  // custo por passo com 32 dados (medição, teto generoso p/ CI lento)
  const bodies = makeBodies(Array.from({ length: 32 }, (_, i) => ({ sides: 20, value: i % 20 + 1 })), seeded(7));
  const t0 = performance.now();
  const STEPS = 90 * 20;
  for (let i = 0; i < STEPS; i++) {
    for (const bd of bodies) { bd.settled = false; bd.delay = 0; }
    D.stepDicePhysics(bodies, 1 / 90, { bounds: { x: 6.1, z: 4.1 }, rng, allowUnsettle: true });
  }
  const msPerStep = (performance.now() - t0) / STEPS;
  check('custo da física (32 dados) por passo de 1/90s', msPerStep < 1.5,
    `${msPerStep.toFixed(3)} ms/passo = ${(msPerStep * 90).toFixed(1)} ms por segundo de animação`);
}

/* ---------- 4. contratos de interface/performance (estrutura) ---------- */
{
  const css = await read('src/styles/03-bandeja.css');
  const facilidade = await read('src/facilidade/22-facilidade-cobalto.js');
  check('coluna lateral de dados + olho + rerrolar no render',
    bandeja.includes('fx13-rail') && bandeja.includes('fx13-eye') && bandeja.includes('fx13-reroll'));
  check('palco preservado entre renders (canvas não recria)',
    bandeja.includes('oldStage') && bandeja.includes('replaceWith(oldStage)'));
  check('Three.js só ao abrir a bandeja (sem preload)',
    facilidade.includes('sem preload em idle') && !bandeja.includes("loadScript('/assets/three"));
  check('DPR com teto no celular (1,5) e sombra 512',
    bandeja.includes('mobile?1.5:1.75') && bandeja.includes('mobile?512:1024'));
  check('textura menor no celular (célula 160 × 256)',
    bandeja.includes('window.innerWidth<760?160:256'));
  check('CSS da bandeja limpa presente', css.includes('.fx13-rail') && css.includes('.fx13-eye'));
  check('total grande fica até a próxima seleção (sem fade de 2,6s)',
    bandeja.includes('overlayFormula') && !bandeja.includes("ov.classList.remove('show')},2600)"));
}

/* ---------- 5. servidor real: sigilo, idempotência, vantagem ---------- */
const PORT = 5413, BASE = `http://127.0.0.1:${PORT}`, DATA_DIR = '/tmp/f13-server';
await rm(DATA_DIR, { recursive: true, force: true });
const server = spawn(process.execPath, [path.join(root, 'server/server.mjs')], {
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR },
  stdio: ['ignore', 'pipe', 'pipe'],
});
try {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('servidor não subiu')), 8000);
    server.stdout.on('data', (d) => { if (String(d).includes('no ar')) { clearTimeout(timer); resolve(); } });
    server.on('exit', (c) => { clearTimeout(timer); reject(new Error('servidor saiu ' + c)); });
  });
  const api = async (method, p, body, tok) => {
    const r = await fetch(BASE + p, {
      method,
      headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    let data = null; try { data = await r.json(); } catch { /* sem json */ }
    return { status: r.status, data };
  };
  const created = await api('POST', '/api/rooms', { name: 'Mesa Frente 13', publicOpen: true, publicMax: 10 });
  const code = created.data.code, gmKey = created.data.gmKey;
  const join = (name, playerId, extra = {}) => api('POST', `/api/rooms/${code}/join`, { name, playerId, ...extra });
  const gm = await join('Mestra', 'gm-1', { gmKey });
  const autor = await join('Autor', 'autor-1');
  const terceiro = await join('Terceiro', 'terceiro-1');
  const esp = await join('Espectador', 'esp-1', { public: true, role: 'espectador' });
  const rollAs = (tok, audience, formula, requestId) =>
    api('POST', `/api/rooms/${code}/roll`, { requestId, formula, audience }, tok);

  const adv = await rollAs(autor.data.token, 'publica', '2d20kh1+5', 'f13-adv');
  const kept = adv.data.record.faces.filter((f) => !f.discarded);
  const dropped = adv.data.record.faces.filter((f) => f.discarded);
  check('servidor: vantagem registra os dois, fica o maior + modificador',
    adv.status === 201 && kept.length === 1 && dropped.length === 1
    && kept[0].sum >= dropped[0].sum && adv.data.record.total === kept[0].sum + 5);
  const dis = await rollAs(autor.data.token, 'publica', '2d20kl1-2', 'f13-dis');
  const keptD = dis.data.record.faces.filter((f) => !f.discarded)[0];
  const dropD = dis.data.record.faces.filter((f) => f.discarded)[0];
  check('servidor: desvantagem fica o menor − 2',
    keptD.sum <= dropD.sum && dis.data.record.total === keptD.sum - 2);

  const again = await rollAs(autor.data.token, 'publica', '2d20kh1+5', 'f13-adv');
  check('idempotência: mesmo requestId devolve o mesmo registro',
    again.data.record.id === adv.data.record.id && again.data.record.total === adv.data.record.total);
  const next = await rollAs(autor.data.token, 'publica', '1d6', 'f13-next');
  check('idempotência: repetição não consumiu número de registro',
    Number(next.data.record.id.slice(1)) === Number(dis.data.record.id.slice(1)) + 1,
    `${dis.data.record.id} -> ${next.data.record.id}`);

  const res = await rollAs(autor.data.token, 'reservada', '1d6+40', 'f13-reservada');
  const cega = await rollAs(autor.data.token, 'cega', '1d6+60', 'f13-cega');
  check('cega: autor só recebe recibo', cega.data.record.receiptOnly === true
    && cega.data.record.total === undefined && cega.data.record.faces === undefined);
  const stateAs = async (tok) => (await api('GET', `/api/rooms/${code}/state`, null, tok)).data;
  const gmState = await stateAs(gm.data.token);
  const terceiroState = await stateAs(terceiro.data.token);
  const espState = await stateAs(esp.data.token);
  const find = (st, rid) => (st.rolls || []).find((r) => r.requestId === rid);
  check('sigilo: mestre vê reservada e cega com total',
    typeof find(gmState, 'f13-reservada')?.total === 'number'
    && typeof find(gmState, 'f13-cega')?.total === 'number');
  check('sigilo: terceiro não vê reservada nem cega (nem recibo)',
    !find(terceiroState, 'f13-reservada') && !find(terceiroState, 'f13-cega'));
  check('sigilo: terceiro vê a pública de vantagem',
    typeof find(terceiroState, 'f13-adv')?.total === 'number');
  check('sigilo: espectador só vê pública',
    typeof find(espState, 'f13-adv')?.total === 'number'
    && !find(espState, 'f13-reservada') && !find(espState, 'f13-cega'));
  check('reservada: autor vê o próprio total', typeof res.data.record.total === 'number');

  const espRoll = await rollAs(esp.data.token, 'publica', '1d20', 'f13-esp');
  check('espectador não rola (403)', espRoll.status === 403);
  const bad = await rollAs(autor.data.token, 'publica', '1d7', 'f13-bad');
  check('fórmula inválida recusada (400)', bad.status === 400);
  const reroll = await rollAs(autor.data.token, 'publica', '2d20kh1+5', 'f13-reroll');
  check('rerrolar = registro novo, anterior intacto no histórico',
    reroll.data.record.id !== adv.data.record.id
    && !!find(await stateAs(gm.data.token), 'f13-adv'));
} finally {
  server.kill('SIGTERM');
  await sleep(300);
}

console.log(failures ? `\n${failures} verificação(ões) FALHARAM.` : '\nTodas as verificações da Frente 13 (dados) passaram.');
process.exit(failures ? 1 : 0);
