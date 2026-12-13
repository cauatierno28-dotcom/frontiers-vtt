// Frente 12 — servidor/sigilo: sessão multi-cliente real via HTTP/SSE.
// Mestre, autor, terceiro e espectador; rolagens pública/reservada/
// cega conferidas no envio, no estado geral, após salvar a bandeja
// do mestre, recarregar e reconectar (reiniciar o servidor);
// chat de 6 jogadores que o mestre recebe e não apaga ao salvar
// cópia velha; link /sala/CODIGO e assets absolutos; papel no
// estado; erro de gravação recuperável sem caminho interno.
// Sem build: usa o dist/ existente. Porta única 5412,
// DATA_DIR=/tmp/f12-server (apagado no início).
import { spawn } from 'node:child_process';
import { mkdir, readFile, rename, rm, rmdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 5412;
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = '/tmp/f12-server';
let failures = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASSOU' : 'FALHOU'} — ${name}${extra ? ' · ' + extra : ''}`);
  if (!ok) failures++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

// cliente SSE de verdade: guarda tudo que recebeu p/ conferir sigilo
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
  client.waitFor = async (pred, label, timeout = 6000) => {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      if (pred(client)) return true;
      await sleep(50);
    }
    console.log(`  (timeout esperando ${label})`);
    return false;
  };
  return client;
}

await rm(DATA_DIR, { recursive: true, force: true });
let server = await startServer(DATA_DIR);
const sseClients = [];
try {
  const health = await api('GET', '/api/health');
  check('health com status de gravação', health.status === 200 && health.data.persist
    && health.data.persist.healthy === true);

  /* ---------- link /sala/CODIGO e assets ---------- */
  const srcHtml = await readFile(path.join(root, 'src/index.html'), 'utf8');
  const srcRefs = [...srcHtml.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  check('src/index.html só com caminhos absolutos',
    srcRefs.length > 0 && srcRefs.every((r) => r.startsWith('/')),
    srcRefs.join(' '));
  const page = await fetch(`${BASE}/sala/ABC123`);
  const pageHtml = await page.text();
  check('GET /sala/CODIGO devolve a página do app',
    page.status === 200 && pageHtml.includes('<html'));
  const pageRefs = [...pageHtml.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  check('página servida em /sala/CODIGO referencia assets da raiz',
    pageRefs.length > 0 && pageRefs.every((r) => r.startsWith('/')),
    pageRefs.join(' '));
  for (const ref of pageRefs) {
    const r = await fetch(BASE + ref);
    const body = await r.text();
    check(`asset ${ref} carrega (não HTML)`,
      r.status === 200 && !body.trimStart().startsWith('<!doctype'),
      `status=${r.status} tipo=${r.headers.get('content-type')}`);
  }
  for (const bad of ['/sala/js/frontiers-plus.js', '/sala/css/frontiers.css',
    '/js/nao-existe.js', '/css/nao-existe.css', '/assets/nao-existe.png', '/rota-qualquer']) {
    const r = await fetch(BASE + bad);
    const body = await r.text();
    check(`asset/rota inexistente ${bad} é 404, nunca HTML`,
      r.status === 404 && !body.includes('<html'), `status=${r.status}`);
  }

  /* ---------- sala e papéis ---------- */
  const created = await api('POST', '/api/rooms',
    { name: 'Mesa Frente 12', publicOpen: true, publicMax: 10 });
  const code = created.data.code;
  const gmKey = created.data.gmKey;
  check('sala criada', created.status === 201 && !!code && !!gmKey, code);
  const join = async (name, playerId, extra = {}) =>
    api('POST', `/api/rooms/${code}/join`, { name, playerId, ...extra });
  const gm = await join('Mestra', 'gm-1', { gmKey });
  const autor = await join('Autor', 'autor-1');
  const terceiro = await join('Terceiro', 'terceiro-1');
  const espectador = await join('Espectador', 'esp-1', { public: true, role: 'espectador' });
  check('papéis confirmados pelo servidor',
    gm.data.role === 'mestre' && autor.data.role === 'jogador'
    && terceiro.data.role === 'jogador' && espectador.data.role === 'espectador');
  check('view.me traz o papel da sessão',
    terceiro.data.view.me.role === 'jogador' && espectador.data.view.me.role === 'espectador');

  const coreInicial = {
    scenes: [{ id: 'cena1', name: 'Porto', cols: 16, rows: 10, tokens: [
      { id: 'tok-autor', name: 'Herói', ownerId: 'autor-1', x: 1, y: 1, hp: 10, maxHp: 10, hidden: false },
    ] }],
    activeSceneId: 'cena1',
    frontiers: { liveSceneId: 'cena1', gmNotes: 'SEGREDO-DO-MESTRE', memberRoles: {} },
    log: [{ id: 'msg-inicial', kind: 'system', author: 'Mesa', at: 1, text: 'Bem-vindos', visibility: 'publica' }],
    boardCards: [], handouts: [], notes: [],
  };
  const plusInicial = {
    roleMode: 'mestre', rolls: [], lastReceipt: null, autoLog: [],
    immersion: { timeOfDay: 'tarde', weather: 'nenhum', revision: 1,
      segments: [{ id: 'porta-1', type: 'porta', open: false }],
      objects: [], documents: [], portals: [] },
    board: { placed: [] }, map: { name: 'Porto' },
  };
  const saved0 = await api('PUT', `/api/rooms/${code}/state`,
    { baseRevision: 0, state: { plus: plusInicial, core: coreInicial, at: 1 } }, gm.data.token);
  check('mestre salva estado inicial com revisão confirmada',
    saved0.status === 200 && saved0.data.confirmedRevision === 1);
  let revision = saved0.data.stateRevision;

  /* ---------- SSE dos quatro ---------- */
  const sseGm = await sseClient(code, gm.data.token);
  const sseAutor = await sseClient(code, autor.data.token);
  const sseTerceiro = await sseClient(code, terceiro.data.token);
  const sseEsp = await sseClient(code, espectador.data.token);
  sseClients.push(sseGm, sseAutor, sseTerceiro, sseEsp);
  for (const [nome, c] of [['mestre', sseGm], ['autor', sseAutor], ['terceiro', sseTerceiro], ['espectador', sseEsp]]) {
    check(`SSE hello p/ ${nome}`, await c.waitFor((x) => x.events.some((e) => e.type === 'hello'), 'hello'));
  }
  check('hello do terceiro sem roleMode de mestre', !sseTerceiro.raw.includes('roleMode'));

  /* ---------- rolagens: pública / reservada / cega ---------- */
  const roll = (audience, formula, requestId) =>
    api('POST', `/api/rooms/${code}/roll`, { requestId, formula, audience }, autor.data.token);
  const pub = await roll('publica', '1d6+20', 'f12-publica');
  const res = await roll('reservada', '1d6+40', 'f12-reservada');
  const cega = await roll('cega', '1d6+60', 'f12-cega');
  check('pública: autor vê total', typeof pub.data.record.total === 'number');
  check('reservada: autor vê total', typeof res.data.record.total === 'number');
  check('cega: autor recebe só recibo (sem total/faces)',
    cega.data.record.receiptOnly === true && cega.data.record.total === undefined
    && cega.data.record.faces === undefined);
  const totalPub = pub.data.record.total;
  const totalRes = res.data.record.total;
  const gmView1 = await api('GET', `/api/rooms/${code}/state`, null, gm.data.token);
  const blindRec = gmView1.data.rolls.find((r) => r.requestId === 'f12-cega');
  const totalCega = blindRec && blindRec.total;
  check('cega: mestre vê o total', typeof totalCega === 'number', `total=${totalCega}`);

  await sseGm.waitFor((x) => x.raw.includes('f12-cega'), 'cega no SSE do mestre');
  await sseTerceiro.waitFor((x) => x.raw.includes('f12-publica'), 'pública no SSE do terceiro');
  await sleep(400); // tempo p/ um vazamento chegar, se existisse
  check('SSE terceiro: só a pública (sem reservada/cega)',
    sseTerceiro.raw.includes(`"total":${totalPub}`)
    && !sseTerceiro.raw.includes('f12-reservada') && !sseTerceiro.raw.includes('f12-cega')
    && !sseTerceiro.raw.includes(`"total":${totalRes}`)
    && !sseTerceiro.raw.includes(`"total":${totalCega}`));
  check('SSE espectador: só a pública',
    sseEsp.raw.includes('f12-publica') && !sseEsp.raw.includes('f12-reservada')
    && !sseEsp.raw.includes('f12-cega'));
  check('SSE autor: pública+reservada+recibo, sem total da cega',
    sseAutor.raw.includes(`"total":${totalRes}`) && sseAutor.raw.includes('f12-cega')
    && !sseAutor.raw.includes(`"total":${totalCega}`));
  check('SSE mestre: os três totais',
    sseGm.raw.includes(`"total":${totalPub}`) && sseGm.raw.includes(`"total":${totalRes}`)
    && sseGm.raw.includes(`"total":${totalCega}`));

  /* mestre salva a bandeja dele dentro do estado (o vazamento
     original): rolls completas, lastReceipt da cega, autoLog com
     totais e roleMode=mestre — nada disso pode chegar a terceiro */
  const bandeja = gmView1.data.rolls;
  const savedTray = await api('PUT', `/api/rooms/${code}/state`, {
    baseRevision: revision,
    state: {
      plus: { ...plusInicial, rolls: bandeja, lastReceipt: blindRec,
        autoLog: bandeja.map((r) => ({ at: r.at, text: `Rolagem ${r.id}: ${r.formula} = ${r.total}` })) },
      core: coreInicial, at: 2,
    },
  }, gm.data.token);
  revision = savedTray.data.stateRevision;
  check('mestre salva estado com a bandeja (simula cliente antigo)', savedTray.status === 200);

  async function confereSigilo(rotulo, tokens) {
    const views = {};
    for (const [nome, tok] of Object.entries(tokens)) {
      views[nome] = (await api('GET', `/api/rooms/${code}/state`, null, tok)).data;
    }
    const txt = (v) => JSON.stringify(v);
    check(`${rotulo}: terceiro não vê reservada/cega em lugar nenhum`,
      !txt(views.terceiro).includes(`"total":${totalRes}`)
      && !txt(views.terceiro).includes(`"total":${totalCega}`)
      && !txt(views.terceiro).includes('f12-reservada')
      && !txt(views.terceiro).includes('f12-cega')
      && views.terceiro.rolls.length === 1
      && views.terceiro.state.plus.rolls.length === 1
      && views.terceiro.state.plus.lastReceipt.total === totalPub);
    check(`${rotulo}: espectador idem`,
      !txt(views.espectador).includes(`"total":${totalRes}`)
      && !txt(views.espectador).includes(`"total":${totalCega}`)
      && views.espectador.rolls.length === 1);
    const autorCega = views.autor.rolls.find((r) => r.requestId === 'f12-cega');
    check(`${rotulo}: autor vê reservada, cega só recibo`,
      txt(views.autor).includes(`"total":${totalRes}`)
      && autorCega && autorCega.receiptOnly === true && autorCega.total === undefined
      && !txt(views.autor).includes(`"total":${totalCega}`));
    check(`${rotulo}: mestre vê os três totais`,
      txt(views.gm).includes(`"total":${totalPub}`)
      && txt(views.gm).includes(`"total":${totalRes}`)
      && txt(views.gm).includes(`"total":${totalCega}`));
    check(`${rotulo}: estado do jogador sem roleMode/papel de mestre`,
      !txt(views.terceiro).includes('roleMode')
      && views.terceiro.role === 'jogador' && views.terceiro.me.role === 'jogador'
      && !txt(views.espectador).includes('roleMode'));
    check(`${rotulo}: revisão confirmada exposta`,
      typeof views.terceiro.confirmedRevision === 'number'
      && views.terceiro.save.confirmedRevision === views.terceiro.confirmedRevision);
    return views;
  }
  await confereSigilo('após salvar bandeja', {
    gm: gm.data.token, autor: autor.data.token,
    terceiro: terceiro.data.token, espectador: espectador.data.token,
  });

  /* ---------- chat: 6 jogadores, mestre recebe e não apaga ---------- */
  const jogadores = [
    { nome: 'Autor', id: 'autor-1', token: autor.data.token },
    { nome: 'Terceiro', id: 'terceiro-1', token: terceiro.data.token },
  ];
  for (let i = 3; i <= 6; i++) {
    const j = await join('Jogador' + i, 'jogador-' + i);
    jogadores.push({ nome: 'Jogador' + i, id: 'jogador-' + i, token: j.data.token });
  }
  const textos = jogadores.map((j, i) => `mensagem-f12-${i + 1}-de-${j.id}`);
  for (let i = 0; i < jogadores.length; i++) {
    const r = await api('POST', `/api/rooms/${code}/core-action`,
      { action: { type: 'chat', message: { id: 'msg-f12-' + (i + 1), text: textos[i], visibility: 'publica' } } },
      jogadores[i].token);
    check(`chat ${i + 1}/6 confirmado`, r.status === 200 && typeof r.data.confirmedRevision === 'number');
    revision = r.data.stateRevision;
  }
  check('mestre recebe as 6 mensagens via SSE',
    await sseGm.waitFor((x) => textos.every((t) => x.raw.includes(t)), '6 mensagens no mestre'));

  // mestre salva cópia velha (base antiga, log só com a inicial)
  const savedStale = await api('PUT', `/api/rooms/${code}/state`, {
    baseRevision: 1,
    state: { plus: { ...plusInicial, rolls: bandeja, lastReceipt: blindRec }, core: coreInicial, at: 3 },
  }, gm.data.token);
  revision = savedStale.data.stateRevision;
  check('salvar cópia velha funde e preserva as 6 mensagens',
    savedStale.status === 200 && savedStale.data.merged === true
    && savedStale.data.preservedMessages.length === 6,
    `preservadas=${savedStale.data.preservedMessages && savedStale.data.preservedMessages.length}`);

  const todos = [{ nome: 'Mestra', token: gm.data.token }, ...jogadores];
  for (const pessoa of todos) {
    const view = (await api('GET', `/api/rooms/${code}/state`, null, pessoa.token)).data;
    const logTexts = (view.state.core.log || []).map((m) => m.text);
    check(`6 mensagens visíveis p/ ${pessoa.nome} após salvar`,
      textos.every((t) => logTexts.includes(t)));
  }
  const espView = (await api('GET', `/api/rooms/${code}/state`, null, espectador.data.token)).data;
  check('6 mensagens visíveis p/ espectador',
    textos.every((t) => espView.state.core.log.some((m) => m.text === t)));

  /* ---------- porta confirmada não volta atrás ---------- */
  const door = await api('POST', `/api/rooms/${code}/immersion/action`,
    { type: 'door-toggle', id: 'porta-1' }, autor.data.token);
  check('jogador abre a porta', door.status === 200 && door.data.message === 'Porta aberta.');
  revision = door.data.stateRevision;
  check('mestre recebe a porta aberta via SSE (origin immersion)',
    await sseGm.waitFor((x) => x.events.some((e) => e.type === 'state'
      && e.data.origin === 'immersion'
      && JSON.stringify(e.data.state).includes('"open":true')), 'porta no mestre'));
  const savedDoorStale = await api('PUT', `/api/rooms/${code}/state`, {
    baseRevision: 1,
    state: { plus: plusInicial, core: coreInicial, at: 4 },
  }, gm.data.token);
  revision = savedDoorStale.data.stateRevision;
  const gmAfterDoor = (await api('GET', `/api/rooms/${code}/state`, null, gm.data.token)).data;
  check('salvar cópia velha não fecha a porta nem apaga o chat',
    gmAfterDoor.state.plus.immersion.segments[0].open === true
    && textos.every((t) => gmAfterDoor.state.core.log.some((m) => m.text === t)),
    `preservedDoors=${savedDoorStale.data.preservedDoors}`);

  /* ---------- papel: espectador/jogador não mandam ---------- */
  check('espectador não rola',
    (await api('POST', `/api/rooms/${code}/roll`,
      { requestId: 'f12-esp', formula: '1d6', audience: 'publica' }, espectador.data.token)).status === 403);
  check('espectador não escreve no chat',
    (await api('POST', `/api/rooms/${code}/core-action`,
      { action: { type: 'chat', message: { id: 'msg-esp', text: 'oi' } } }, espectador.data.token)).status === 403);
  check('jogador não salva estado por cima',
    (await api('PUT', `/api/rooms/${code}/state`, { state: { plus: {}, core: coreInicial } },
      terceiro.data.token)).status === 403);

  /* ---------- reiniciar servidor e reconectar ---------- */
  for (const c of sseClients) c.close();
  await sleep(200);
  await stop(server);
  server = await startServer(DATA_DIR);
  const gm2 = await join('Mestra', 'gm-1', { gmKey });
  const autor2 = await join('Autor', 'autor-1');
  const terceiro2 = await join('Terceiro', 'terceiro-1');
  const esp2 = await join('Espectador', 'esp-1', { public: true, role: 'espectador' });
  check('reconectar após reiniciar mantém papéis',
    gm2.data.role === 'mestre' && terceiro2.data.role === 'jogador' && esp2.data.role === 'espectador');
  const views2 = await confereSigilo('após reiniciar+reconectar', {
    gm: gm2.data.token, autor: autor2.data.token,
    terceiro: terceiro2.data.token, espectador: esp2.data.token,
  });
  check('chat de 6 persiste após reiniciar (mestre e terceiro)',
    textos.every((t) => views2.gm.state.core.log.some((m) => m.text === t))
    && textos.every((t) => views2.terceiro.state.core.log.some((m) => m.text === t)));
  check('porta continua aberta após reiniciar',
    views2.gm.state.plus.immersion.segments[0].open === true);

  /* ---------- erro de gravação recuperável ---------- */
  const dbFile = path.join(DATA_DIR, 'frontiers-db.json');
  await rename(dbFile, dbFile + '.bak');
  await mkdir(dbFile); // rename do tmp sobre pasta falha (mesmo como root)
  const failed = await api('PUT', `/api/rooms/${code}/state`, {
    baseRevision: revision,
    state: { plus: plusInicial, core: views2.gm.state.core, at: 5 },
  }, gm2.data.token);
  check('falha de gravação = 503 recuperável, sem caminho interno',
    failed.status === 503 && failed.data.retryable === true
    && !JSON.stringify(failed.data).includes('/tmp')
    && !JSON.stringify(failed.data).includes('frontiers-db'),
    `status=${failed.status} erro=${failed.data && failed.data.error}`);
  await rmdir(dbFile);
  const retry = await api('PUT', `/api/rooms/${code}/state`, {
    baseRevision: revision,
    state: { plus: plusInicial, core: views2.gm.state.core, at: 6 },
  }, gm2.data.token);
  check('tentar de novo grava e confirma revisão',
    retry.status === 200 && typeof retry.data.confirmedRevision === 'number');
  await rm(dbFile + '.bak', { force: true });
} finally {
  for (const c of sseClients) c.close();
  await stop(server);
}

/* ---------- DATA_DIR inválido falha cedo ---------- */
const arquivo = '/tmp/f12-server-arquivo';
await writeFile(arquivo, 'não é pasta');
const bad = spawn(process.execPath, [path.join(root, 'server/server.mjs')], {
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: arquivo },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let badLog = '';
bad.stderr.on('data', (d) => { badLog += d; });
const badExit = await Promise.race([
  new Promise((r) => bad.once('exit', r)),
  sleep(5000).then(() => { bad.kill('SIGKILL'); return 'timeout'; }),
]);
check('DATA_DIR inválido: servidor recusa subir com log claro',
  badExit !== 0 && badExit !== 'timeout' && badLog.includes('DATA_DIR'),
  `exit=${badExit}`);
await rm(arquivo, { force: true });
if (!failures) await rm(DATA_DIR, { recursive: true, force: true });
else console.log(`Dados mantidos p/ inspeção em ${DATA_DIR}`);

console.log(failures ? `\n${failures} verificação(ões) FALHARAM.` : '\nFrente 12 (servidor/sigilo): todas as verificações passaram.');
process.exit(failures ? 1 : 0);
