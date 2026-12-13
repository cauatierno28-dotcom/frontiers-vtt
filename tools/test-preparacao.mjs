// Testes da Frente 6 (preparação do mestre), sem navegador:
// lógica pura, servidor real com segundo usuário simulado,
// biblioteca entre mesas, cadeado com senha e sigilo da preparação.
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let failures = 0, total = 0;
function check(name, ok, extra = '') {
  total++;
  console.log(`${ok ? 'PASSOU' : 'FALHOU'}  ${name}${extra ? ' — ' + extra : ''}`);
  if (!ok) failures++;
}

/* 1. Lógica pura do módulo 23 */
const code = await readFile(path.join(root, 'src/preparacao/23-preparacao-do-mestre.js'), 'utf8');
const pure = code.slice(code.indexOf('/*PURE-BEGIN*/'), code.indexOf('/*PURE-END*/'));
const ctx = vm.createContext({ console });
vm.runInContext(pure, ctx);
const atlas = [
  { id: 'imperio', name: 'Império', parentId: null },
  { id: 'cidade', name: 'Cidade', parentId: 'imperio' },
  { id: 'taverna', name: 'Taverna', parentId: 'cidade' },
  { id: 'masmorra', name: 'Masmorra', parentId: 'cidade' },
];
check('atlas aninhado navega império → cidade → taverna',
  ctx.prepAtlasPath(atlas, 'taverna').map((n) => n.name).join('>') === 'Império>Cidade>Taverna');
check('atlas lista filhos e descendentes',
  ctx.prepAtlasChildren(atlas, 'cidade').length === 2 &&
  ctx.prepAtlasDescendants(atlas, 'imperio').length === 3);
const positions = ctx.prepSpawnPositions(4, 8, 6, [{ x: 4, y: 3 }], { x: 4, y: 3 });
check('spawn em lote evita casa ocupada e não repete',
  positions.length === 4 && !positions.some((p) => p.x === 4 && p.y === 3) &&
  new Set(positions.map((p) => p.x + ',' + p.y)).size === 4);
const seq = [0, 0.1, 0.9, 0.5];
let seqI = 0;
const rng = () => seq[seqI++ % seq.length];
check('gerador de nomes funciona', ctx.prepGenerateName('pessoa', rng).length >= 3);
check('tabela aleatória sorteia item', ctx.PREP_TABLES.rumor.includes(ctx.prepPick(ctx.PREP_TABLES.rumor, () => 0)));
const tarot = ctx.prepDrawTarot(() => 0, []);
check('tarô saca carta com leitura', tarot.name === 'O Louco' && tarot.reading.includes('começo'));
const note = { segments: [
  { id: 'a', text: 'privado', audience: 'privado' },
  { id: 'b', text: 'todos', audience: 'todos' },
  { id: 'c', text: 'lia', audience: 'user-lia' },
] };
check('caderno por trecho filtra por pessoa',
  ctx.prepVisibleSegments(note, { playerId: 'user-lia' }).length === 2 &&
  ctx.prepVisibleSegments(note, { playerId: 'outro' }).length === 1 &&
  ctx.prepVisibleSegments(note, { isGm: true }).length === 3);
const segs = ctx.prepScenarioSegments({ cols: 10, rows: 8, walls: { '0,0:E': true }, doors: { '1,0:S': 'fechada' } });
check('paredes/portas do editor viram segmentos da imersão',
  segs.length === 2 && segs[0].type === 'parede' && segs[1].type === 'porta' && segs[1].open === false);
const uvtt = ctx.prepParseUvtt({
  resolution: { map_origin: { x: 0, y: 0 }, map_size: { x: 10, y: 8 }, pixels_per_grid: 70 },
  line_of_sight: [[{ x: 0, y: 0 }, { x: 10, y: 0 }], [{ x: 0, y: 0 }, { x: 0, y: 8 }]],
  portals: [{ position: { x: 5, y: 0 }, bounds: [{ x: 4.5, y: 0 }, { x: 5.5, y: 0 }], closed: true }],
  lights: [{ position: { x: 5, y: 4 }, range: 4, intensity: 1 }],
  image: 'a'.repeat(80),
});
check('Universal VTT importa paredes, porta, luz, grade e imagem',
  uvtt.cols === 10 && uvtt.rows === 8 && uvtt.segments.length === 3 &&
  uvtt.segments[2].type === 'porta' && uvtt.objects.length === 1 && uvtt.image.startsWith('data:image/png;base64,'));
check('preparação normaliza estado antigo', ctx.prepNormalize(null).section === 'editor');

/* 2. Interface ligada */
const html = await readFile(path.join(root, 'dist/index.html'), 'utf8');
check('CSS da preparação ligado (pacote único)', html.includes('css/frontiers.css') && existsSync(path.join(root, 'dist/css/14-preparacao.css')));
const trilho13 = await readFile(path.join(root, 'src/ui/18-trilho-e-paineis.js'), 'utf8');
check('preparação alcançável em Mais (Frente 13, sem botão no trilho)',
  trilho13.includes('data-tab="preparacao"') && !code.includes('_renderDockPrep'));
for (const [name, needle] of [
  ['editor reaproveita tabCenario', 'html+=tabCenario()'],
  ['pincel de floresta/água/caminho', 'brush-forest'],
  ['salvar mapa jogável com paredes', 'prepPublishPlayableMap'],
  ['importação Universal VTT', 'prepImportUvttFile'],
  ['atlas com imagem e mapa ligado', 'atlas-link-map'],
  ['biblioteca da conta', '/api/me/library'],
  ['encontro com iniciativa oficial', "rollFromApp(placedNow.length+'d20'"],
  ['ficha ligada à criatura', 'trackerId:tracker.id'],
  ['fases até o boss', 'boss-next'],
  ['cadeado pelo servidor', '/locks'],
  ['tarô, rumores e relógios', 'tarot-draw'],
  ['nomes e tabelas', 'name-generate'],
  ['caderno por trecho', 'prepShareSegment'],
]) check(name, code.includes(needle));

/* 3. Servidor real: sigilo, biblioteca entre mesas e cadeado */
const PORT = 5326;
const BASE = `http://127.0.0.1:${PORT}`;
async function api(method, p, body, opts = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (opts.account) headers['X-Account-Token'] = opts.account;
  if (opts.room) headers.Authorization = 'Bearer ' + opts.room;
  const r = await fetch(BASE + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let data = null; try { data = await r.json(); } catch { /* sem json */ }
  return { status: r.status, data };
}
function startServer(dataDir) {
  const proc = spawn(process.execPath, [path.join(root, 'server/server.mjs')], {
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: dataDir },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('servidor não subiu')), 8000);
    proc.stdout.on('data', (d) => { if (String(d).includes('no ar')) { clearTimeout(timer); resolve(proc); } });
    proc.stderr.on('data', (d) => process.stderr.write(d));
    proc.on('exit', (c) => { clearTimeout(timer); reject(new Error('servidor saiu com código ' + c)); });
  });
}
const stop = (proc) => new Promise((resolve) => { proc.once('exit', resolve); proc.kill('SIGTERM'); setTimeout(resolve, 2000); });

const dataDir = await mkdtemp(path.join(tmpdir(), 'frontiers-prep-'));
let server = await startServer(dataDir);
try {
  const gm = await api('POST', '/api/auth/register', { name: 'Mestra Ana', email: 'ana6@exemplo.com', password: 'senha-forte-6' });
  const lia = await api('POST', '/api/auth/register', { name: 'Lia', email: 'lia6@exemplo.com', password: 'senha-da-lia6' });
  const spec = await api('POST', '/api/auth/register', { name: 'TV', email: 'tv6@exemplo.com', password: 'senha-da-tv6' });
  const gmAccount = gm.data.token, liaAccount = lia.data.token, specAccount = spec.data.token;
  const room = await api('POST', '/api/rooms', { name: 'Mesa preparação' }, { account: gmAccount });
  const codeRoom = room.data.code;
  for (const [account, role] of [[liaAccount, 'jogador'], [specAccount, 'espectador']]) {
    const invite = await api('POST', `/api/rooms/${codeRoom}/invites`, { role }, { account: gmAccount });
    await api('POST', `/api/invites/${invite.data.inviteToken}/accept`, {}, { account });
  }
  const gmJoin = await api('POST', `/api/rooms/${codeRoom}/join`, { accountToken: gmAccount });
  const liaJoin = await api('POST', `/api/rooms/${codeRoom}/join`, { accountToken: liaAccount });
  const specJoin = await api('POST', `/api/rooms/${codeRoom}/join`, { accountToken: specAccount });
  const liaPlayerId = 'user-' + lia.data.user.id;

  const secretState = {
    completo: { segredoCompleto: 'CENA-SECRETA-COMPLETA' },
    plus: {
      prep: {
        atlas: [{ id: 'a1', name: 'Masmorra Secreta', parentId: null, notes: 'SEGREDO-ATLAS' }],
        encounters: [{ id: 'e1', name: 'Emboscada Secreta', creatures: [] }],
        notebook: [{ id: 'n1', title: 'Plano', segments: [{ id: 's1', text: 'SEGREDO-CADERNO', audience: 'privado' }] }],
        sceneTools: { boss: { name: 'Boss', notes: 'SEGREDO-BOSS' } },
      },
      scenarios: [
        { id: 'sc-secret', name: 'Mapa Secreto', published: false, atlasPath: 'SEGREDO-CAMINHO' },
        { id: 'sc-public', name: 'Mapa Público', published: true, atlasPath: 'SEGREDO-CAMINHO' },
      ],
      narrative: { cards: [{ title: 'SEGREDO-NARRATIVA' }], stage: null },
      notes: [{ title: 'Nota privada', text: 'SEGREDO-NOTA', audience: 'privada' }],
      tokens: [
        { id: 'tk-secret', name: 'Vilão Secreto', released: false },
        { id: 'tk-public', name: 'Heroína', released: true },
      ],
      sceneToolsPublic: {
        boss: { name: 'Guardião', phase: 2, total: 3 },
        clocks: [{ id: 'c1', label: 'Pressão', value: 2, max: 6 }],
        rumors: [{ id: 'r1', text: 'Rumor ouvido' }],
        tarot: [{ id: 't1', name: 'A Torre', reading: 'queda' }],
      },
      sharedNotebook: [
        { id: 'sh-lia', title: 'Para Lia', text: 'TRECHO-DA-LIA', audience: liaPlayerId },
        { id: 'sh-todos', title: 'Para todos', text: 'TRECHO-DE-TODOS', audience: 'todos' },
        { id: 'sh-outro', title: 'Para outro', text: 'TRECHO-ALHEIO', audience: 'user-outro' },
      ],
      immersion: {
        segments: [{ id: 'seg-secret', type: 'secreta', revealed: false, a: { x: 0, y: 0 }, b: { x: 1, y: 0 } }],
        objects: [], portals: [],
        documents: [{ id: 'doc-secret', title: 'Diário Secreto', delivered: false, audience: 'todos', pages: ['SEGREDO-DOC'] }],
      },
    },
  };
  const saved = await api('PUT', `/api/rooms/${codeRoom}/state`, { state: secretState }, { room: gmJoin.data.token });
  check('mestre salva preparação no servidor', saved.status === 200);

  const liaView = await api('GET', `/api/rooms/${codeRoom}/state`, null, { room: liaJoin.data.token });
  const liaJson = JSON.stringify(liaView.data);
  check('jogador não recebe preparação, atlas, encontro nem caderno secreto',
    !liaJson.includes('SEGREDO-ATLAS') && !liaJson.includes('Emboscada Secreta') &&
    !liaJson.includes('SEGREDO-CADERNO') && !liaJson.includes('SEGREDO-BOSS'));
  check('jogador não recebe mapa secreto, narrativa, nota, token oculto nem estado completo',
    !liaJson.includes('Mapa Secreto') && !liaJson.includes('SEGREDO-NARRATIVA') &&
    !liaJson.includes('SEGREDO-NOTA') && !liaJson.includes('Vilão Secreto') &&
    !liaJson.includes('CENA-SECRETA-COMPLETA') && !liaJson.includes('SEGREDO-CAMINHO'));
  check('jogador não recebe documento nem passagem secreta',
    !liaJson.includes('SEGREDO-DOC') && !liaJson.includes('seg-secret'));
  check('jogador recebe só o revelado: boss, relógio, rumor, tarô e trechos dele/todos',
    liaJson.includes('Guardião') && liaJson.includes('Pressão') && liaJson.includes('Rumor ouvido') &&
    liaJson.includes('A Torre') && liaJson.includes('TRECHO-DA-LIA') && liaJson.includes('TRECHO-DE-TODOS') &&
    !liaJson.includes('TRECHO-ALHEIO'));
  const specView = await api('GET', `/api/rooms/${codeRoom}/state`, null, { room: specJoin.data.token });
  const specJson = JSON.stringify(specView.data);
  check('espectador também não recebe segredos nem trecho alheio',
    !specJson.includes('SEGREDO-ATLAS') && !specJson.includes('TRECHO-DA-LIA') && specJson.includes('TRECHO-DE-TODOS'));

  await api('POST', `/api/rooms/${codeRoom}/curtain`, { hidden: true }, { room: gmJoin.data.token });
  const curtainView = await api('GET', `/api/rooms/${codeRoom}/state`, null, { room: liaJoin.data.token });
  check('cortina fechada continua sem vazar preparação',
    curtainView.data.state === null && !JSON.stringify(curtainView.data).includes('SEGREDO'));
  await api('POST', `/api/rooms/${codeRoom}/curtain`, { hidden: false }, { room: gmJoin.data.token });

  /* biblioteca: guardar todos os tipos e reaproveitar em outra mesa */
  const libraryInputs = [
    ['mapa', 'Mapa da taverna', { scenario: { id: 'sc-lib', name: 'Mapa da taverna', cols: 12, rows: 9, cells: {}, walls: {}, doors: {}, grid: {} },
      map: { image: 'data:image/jpeg;base64,AAA', name: 'Mapa da taverna', grids: [] },
      immersion: { segments: [], objects: [], documents: [], portals: [] } }],
    ['token', 'Vigia', { token: { id: 'tk-lib', name: 'Vigia', kind: 'npc', hp: 18, maxHp: 18, image: 'assets/art/retrato-goblin.webp' } }],
    ['documento', 'Diário', { document: { id: 'doc-lib', title: 'Diário', kind: 'livro', audience: 'todos', pages: ['página'], delivered: true } }],
    ['encontro', 'Emboscada', { encounter: { id: 'enc-lib', name: 'Emboscada', creatures: [{ id: 'cr1', name: 'Vigia', qty: 3, hp: 18 }] } }],
    ['objeto', 'Fogueira', { object: { name: 'Fogueira', immersionObject: { id: 'obj-lib', kind: 'fogueira', name: 'Fogueira', x: 0.5, y: 0.5, light: 3 } } }],
    ['atlas', 'Atlas', { atlas: [
      { id: 'at-1', name: 'Império', parentId: null },
      { id: 'at-2', name: 'Cidade', parentId: 'at-1' },
    ] }],
    ['caderno', 'Caderno', { notebook: [{ id: 'nb-1', title: 'Plano', segments: [{ id: 'sg-1', text: 'segredo', audience: 'privado' }] }] }],
  ];
  const savedItems = [];
  for (const [kind, name, data] of libraryInputs) {
    const out = await api('POST', '/api/me/library', { kind, name, data }, { account: gmAccount });
    savedItems.push(out.data.item);
  }
  check('biblioteca guarda mapa, token, documento, encontro, objeto, atlas e caderno',
    savedItems.every((i) => i && i.id) && savedItems.length === 7);
  const liaLibrary = await api('GET', '/api/me/library', null, { account: liaAccount });
  check('biblioteca é só do dono', liaLibrary.data.items.length === 0);
  const liaApply = await api('POST', `/api/rooms/${codeRoom}/library/${savedItems[0].id}/apply`, {}, { account: liaAccount });
  check('jogador não aplica item da biblioteca do mestre', liaApply.status === 403);
  const badKind = await api('POST', '/api/me/library', { kind: 'banana', name: 'X', data: {} }, { account: gmAccount });
  check('tipo inválido da biblioteca é recusado', badKind.status === 400);

  const room2 = await api('POST', '/api/rooms', { name: 'Outra mesa' }, { account: gmAccount });
  const code2 = room2.data.code;
  for (const item of savedItems) {
    const applied = await api('POST', `/api/rooms/${code2}/library/${item.id}/apply`, {}, { account: gmAccount });
    if (applied.status !== 200) check('aplicar ' + item.kind + ' em outra mesa', false, JSON.stringify(applied.data));
  }
  const gm2Join = await api('POST', `/api/rooms/${code2}/join`, { accountToken: gmAccount });
  const plus2 = gm2Join.data.view.state.plus;
  check('mapa reaproveitado em outra mesa', plus2.scenarios.some((s) => s.name === 'Mapa da taverna') && plus2.map.name === 'Mapa da taverna');
  check('token reaproveitado com id novo', plus2.tokens.some((t) => t.name === 'Vigia' && t.id !== 'tk-lib'));
  check('documento reaproveitado nasce guardado, sem entregar sozinho',
    plus2.immersion.documents.some((d) => d.title === 'Diário' && d.delivered === false));
  check('encontro reaproveitado', plus2.prep.encounters.some((e) => e.name === 'Emboscada'));
  check('objeto reaproveitado', plus2.prep.libraryObjects.length === 1 && plus2.immersion.objects.length === 1);
  check('atlas reaproveitado com pai remapeado',
    plus2.prep.atlas.length === 2 && plus2.prep.atlas[1].parentId === plus2.prep.atlas[0].id &&
    plus2.prep.atlas[0].id !== 'at-1');
  check('caderno reaproveitado', plus2.prep.notebook.some((n) => n.title === 'Plano'));

  /* iniciativa oficial do encontro */
  const roll = await api('POST', `/api/rooms/${codeRoom}/roll`,
    { requestId: 'prep-init-1', formula: '3d20', reason: 'Iniciativa · Emboscada', origin: 'encontro', audience: 'publica' },
    { room: gmJoin.data.token });
  check('iniciativa do encontro rola pela autoridade oficial',
    roll.status === 201 && roll.data.record.faces.length === 3 && roll.data.record.origin === 'encontro');

  /* cadeado com senha */
  const lock = await api('POST', `/api/rooms/${codeRoom}/locks`,
    { name: 'Cofre do vigia', password: '1892', hint: 'ano da fundação', reward: 'Dentro há uma chave de cobre.' },
    { room: gmJoin.data.token });
  check('mestre cria cadeado', lock.status === 201 && !!lock.data.lock.id);
  const lockId = lock.data.lock.id;
  const liaLocks = await api('GET', `/api/rooms/${codeRoom}/locks`, null, { room: liaJoin.data.token });
  const liaLocksJson = JSON.stringify(liaLocks.data);
  check('jogador vê cadeado e dica, sem senha, hash nem conteúdo',
    liaLocksJson.includes('Cofre do vigia') && liaLocksJson.includes('ano da fundação') &&
    !liaLocksJson.includes('1892') && !liaLocksJson.includes('chave de cobre') && !liaLocksJson.includes('scrypt'));
  const wrong = await api('POST', `/api/rooms/${codeRoom}/locks/${lockId}/attempt`,
    { password: '0000' }, { room: liaJoin.data.token });
  check('senha errada não abre', wrong.status === 403);
  const specTry = await api('POST', `/api/rooms/${codeRoom}/locks/${lockId}/attempt`,
    { password: '1892' }, { room: specJoin.data.token });
  check('espectador não tenta o cadeado', specTry.status === 403);
  const right = await api('POST', `/api/rooms/${codeRoom}/locks/${lockId}/attempt`,
    { password: '1892' }, { room: liaJoin.data.token });
  check('senha certa abre e revela só para quem abriu',
    right.status === 200 && right.data.lock.unlocked && right.data.lock.reward.includes('chave de cobre'));
  const specLocks = await api('GET', `/api/rooms/${codeRoom}/locks`, null, { room: specJoin.data.token });
  check('conteúdo do cadeado não vaza para espectador',
    !JSON.stringify(specLocks.data).includes('chave de cobre'));

  /* reinicia: biblioteca, outra mesa e cadeado persistem */
  await stop(server);
  server = await startServer(dataDir);
  const relogin = await api('POST', '/api/auth/login', { email: 'ana6@exemplo.com', password: 'senha-forte-6' });
  const libraryAfter = await api('GET', '/api/me/library', null, { account: relogin.data.token });
  check('biblioteca persiste após reiniciar', libraryAfter.data.items.length === 7);
  const join2After = await api('POST', `/api/rooms/${code2}/join`, { accountToken: relogin.data.token });
  check('preparação reaproveitada persiste após reiniciar',
    join2After.data.view.state.plus.prep.encounters.some((e) => e.name === 'Emboscada'));
  const liaRelogin = await api('POST', '/api/auth/login', { email: 'lia6@exemplo.com', password: 'senha-da-lia6' });
  const liaJoinAfter = await api('POST', `/api/rooms/${codeRoom}/join`, { accountToken: liaRelogin.data.token });
  const locksAfter = await api('GET', `/api/rooms/${codeRoom}/locks`, null, { room: liaJoinAfter.data.token });
  check('cadeado aberto persiste após reiniciar',
    locksAfter.data.locks.some((l) => l.id === lockId && l.unlocked));
  const rawDb = await readFile(path.join(dataDir, 'frontiers-db.json'), 'utf8');
  check('senha do cadeado não fica em texto puro', !rawDb.includes('"1892"') && rawDb.includes('scrypt'));
} finally {
  await stop(server);
  await rm(dataDir, { recursive: true, force: true });
}

console.log(failures ? `\n${failures}/${total} teste(s) falharam.` : `\nTodos os ${total} testes da Frente 6 passaram.`);
process.exit(failures ? 1 : 0);
