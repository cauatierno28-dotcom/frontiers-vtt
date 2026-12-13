// Testes da Frente 7 (núcleo próprio):
// 1. Parte pura: migração de campanhas antigas, formatos de
//    importação, filtro de sigilo e demonstração.
// 2. Servidor de verdade: mestre salva o núcleo, jogador recebe só
//    a cena ao vivo sem segredos, reivindica e move a própria peça,
//    não move a dos outros, cortina esconde tudo, reiniciar recupera.
// 3. Bundle antigo fora do carregamento e da abertura.
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let failures = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASSOU' : 'FALHOU'} — ${name}${extra ? ' · ' + extra : ''}`);
  if (!ok) failures++;
};

/* --- parte pura --- */
const src24 = await readFile(path.join(root, 'src/nucleo/24-estado-e-migracao.js'), 'utf8');
const pure = src24.split('/*PURE-BEGIN*/')[1].split('/*PURE-END*/')[0];
const ctx = {};
vm.createContext(ctx);
vm.runInContext(pure + '\nthis.coreCampaign=coreCampaign;this.coreMigrateImport=coreMigrateImport;' +
  'this.coreFilterForGuest=coreFilterForGuest;this.coreDemoCampaign=coreDemoCampaign;this.coreState=coreState;', ctx);

const antiga = {
  id: 'mesa-antiga', name: 'Campanha antiga', code: 'ABC123',
  state: {
    name: 'Campanha antiga', system: 'genesis', campoDesconhecido: 'preservar',
    activeSceneId: 'cena-1',
    scenes: [
      { id: 'cena-1', name: 'Porto', mapUrl: 'assets/art/map-porto.webp', cols: 16, rows: 10,
        tokens: [
          { id: 'heroi-1', name: 'Guerreiro', kind: 'heroi', x: 2, y: 6, hp: 30, maxHp: 46, ownerId: '', claimable: true, sheet: { className: 'Guerreiro', attrs: { for: 14 } } },
          { id: 'vigia-1', name: 'Vigia oculto', kind: 'npc', x: 4, y: 2, hp: 30, maxHp: 30, hidden: true, notes: 'SEGREDO-VIGIA' },
        ] },
      { id: 'cena-secreta', name: 'Sala do chefe', secret: true, cols: 8, rows: 5, tokens: [] },
    ],
    frontiers: { liveSceneId: 'cena-1', gmNotes: 'SEGREDO-MESTRE',
      clues: [{ id: 'pista-1', title: 'Roda travada', revealed: false, text: 'SEGREDO-PISTA', secretNote: 'x' }],
      articles: [{ id: 'art-1', title: 'Segredo', secret: true, body: 'SEGREDO-ARTIGO' }] },
    log: [
      { id: 'm1', author: 'Mesa', text: 'Bem-vindos', visibility: 'publica' },
      { id: 'm2', author: 'Lia', authorId: 'outro-1', text: 'SEGREDO-CHAT', visibility: 'mestre' },
    ],
    boardCards: [
      { id: 'c1', title: 'Objetivo', text: 'Resgatar', revealed: true },
      { id: 'c2', title: 'Reviravolta', text: 'SEGREDO-CARTAO', revealed: false },
    ],
  },
};
const migrada = ctx.coreCampaign(JSON.parse(JSON.stringify(antiga)));
check('campanha antiga abre e preserva campos desconhecidos',
  migrada.state.campoDesconhecido === 'preservar' && migrada.state.scenes.length === 2);
check('migração completa ficha e atributos sem apagar os salvos',
  migrada.state.scenes[0].tokens[0].sheet.attrs.for === 14 &&
  migrada.state.scenes[0].tokens[0].sheet.attrs.des === 10);

const filtrada = ctx.coreFilterForGuest(migrada.state, 'lia-1');
const filtradaJson = JSON.stringify(filtrada);
check('filtro do jogador: só cena ao vivo, sem segredos',
  filtrada.scenes.length === 1 && !filtradaJson.includes('SEGREDO') &&
  !filtradaJson.includes('Sala do chefe') && !filtradaJson.includes('Vigia oculto'));
check('filtro mantém o que é público',
  filtradaJson.includes('Guerreiro') && filtradaJson.includes('Resgatar') && filtradaJson.includes('Bem-vindos'));

const impActors = ctx.coreMigrateImport({ name: 'Velha', actors: [{ name: 'Ana', hp: 10, maxHp: 12 }] });
check('importa formato antigo (actors)', !!impActors && impActors.state.scenes[0].tokens[0].name === 'Ana');
const impAmigos = ctx.coreMigrateImport({ campaign: 'Dos amigos', tokens: [{ name: 'Beto', x: 1, y: 1 }] });
check('importa formato anterior dos amigos', !!impAmigos && impAmigos.name === 'Dos amigos');
check('importação inválida é recusada', ctx.coreMigrateImport({ foo: 1 }) === null);

const demo = ctx.coreDemoCampaign();
check('demonstração Casa das Bombas com duas cenas e heróis',
  demo.state.scenes.length === 2 &&
  demo.state.scenes[0].tokens.some((t) => t.name === 'Guerreiro') &&
  demo.state.scenes[1].tokens.some((t) => t.name === 'Operária'));

/* --- bundle fora da abertura --- */
const html = await readFile(path.join(root, 'dist/index.html'), 'utf8');
check('bundle antigo não carrega mais', !html.includes('app-bundle') && !existsSync(path.join(root, 'dist/js/app-bundle.js')));
// referencia/ não viaja no ZIP público (Frente 12): se existir, confere; ausente não falha.
check('bundle guardado como referência (quando presente)', !existsSync(path.join(root, 'referencia')) || existsSync(path.join(root, 'referencia/app-bundle-legado.js')));
check('Tailwind do bundle saiu da abertura', !html.includes('00-tailwind'));

/* --- servidor de verdade --- */
const PORT = 5327;
const BASE = `http://127.0.0.1:${PORT}`;
async function api(method, p, body, token) {
  const r = await fetch(BASE + p, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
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
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('servidor não subiu')), 8000);
    proc.stdout.on('data', (d) => { if (String(d).includes('no ar')) { clearTimeout(timer); resolve(proc); } });
    proc.stderr.on('data', (d) => process.stderr.write(d));
    proc.on('exit', (c) => { clearTimeout(timer); reject(new Error('servidor saiu ' + c)); });
  });
}
const stop = (proc) => new Promise((resolve) => { proc.once('exit', resolve); proc.kill('SIGTERM'); setTimeout(resolve, 2000); });

const dataDir = await mkdtemp(path.join(tmpdir(), 'frontiers-nucleo-'));
let server = await startServer(dataDir);
try {
  const created = await api('POST', '/api/rooms', { name: 'Mesa núcleo' });
  const code = created.data.code;
  const gm = await api('POST', `/api/rooms/${code}/join`, { name: 'Mestra', playerId: 'gm-1', gmKey: created.data.gmKey });
  const player = await api('POST', `/api/rooms/${code}/join`, { name: 'Lia', playerId: 'lia-1' });
  check('mestre e jogador entram', gm.data.role === 'mestre' && player.data.role === 'jogador');

  const saved = await api('PUT', `/api/rooms/${code}/state`,
    { state: { plus: {}, core: migrada.state, completo: { segredo: 'SEGREDO-COMPLETO' } } }, gm.data.token);
  check('mestre salva o núcleo na nuvem', saved.status === 200);

  const view = await api('GET', `/api/rooms/${code}/state`, null, player.data.token);
  const viewJson = JSON.stringify(view.data);
  check('jogador recebe cena ao vivo sem segredos nem completo',
    viewJson.includes('Guerreiro') && !viewJson.includes('SEGREDO') && !viewJson.includes('Sala do chefe'));

  const claim = await api('POST', `/api/rooms/${code}/core-action`,
    { action: { type: 'claim', tokenId: 'heroi-1' } }, player.data.token);
  check('jogador reivindica o herói livre', claim.status === 200);
  const move = await api('POST', `/api/rooms/${code}/core-action`,
    { action: { type: 'move', tokenId: 'heroi-1', x: 5, y: 5 } }, player.data.token);
  check('jogador move a própria peça', move.status === 200);
  const moveOther = await api('POST', `/api/rooms/${code}/core-action`,
    { action: { type: 'move', tokenId: 'vigia-1', x: 1, y: 1 } }, player.data.token);
  check('jogador NÃO move peça oculta/alheia', moveOther.status === 403);
  const chat = await api('POST', `/api/rooms/${code}/core-action`,
    { action: { type: 'chat', message: { text: 'Cheguei!', visibility: 'publica' } } }, player.data.token);
  check('jogador conversa no chat da mesa', chat.status === 200);

  const gmView = await api('GET', `/api/rooms/${code}/state`, null, gm.data.token);
  const hero = gmView.data.state.core.scenes[0].tokens.find((t) => t.id === 'heroi-1');
  check('mestre vê reivindicação, movimento e chat',
    hero.ownerId === 'lia-1' && hero.x === 5 &&
    JSON.stringify(gmView.data.state.core.log).includes('Cheguei!'));

  await api('POST', `/api/rooms/${code}/curtain`, { hidden: true }, gm.data.token);
  const hiddenView = await api('GET', `/api/rooms/${code}/state`, null, player.data.token);
  check('cortina fechada: jogador não recebe o tabuleiro', hiddenView.data.state === null);
  const hiddenAction = await api('POST', `/api/rooms/${code}/core-action`,
    { action: { type: 'move', tokenId: 'heroi-1', x: 6, y: 6 } }, player.data.token);
  check('cortina fechada: ação do jogador é recusada', hiddenAction.status === 403);
  await api('POST', `/api/rooms/${code}/curtain`, { hidden: false }, gm.data.token);

  await stop(server);
  server = await startServer(dataDir);
  const gm2 = await api('POST', `/api/rooms/${code}/join`, { name: 'Mestra', playerId: 'gm-1', gmKey: created.data.gmKey });
  const recovered = await api('GET', `/api/rooms/${code}/state`, null, gm2.data.token);
  check('reiniciar o servidor recupera o núcleo salvo',
    JSON.stringify(recovered.data.state.core).includes('Guerreiro') &&
    recovered.data.state.core.scenes.length === 2);
} finally {
  await stop(server);
  await rm(dataDir, { recursive: true, force: true });
}

console.log(failures === 0 ? '\nTodos os testes do núcleo passaram.' : `\n${failures} teste(s) falharam.`);
process.exit(failures === 0 ? 0 : 1);
