// Testes da Frente 9 (mesas livres sem sistema + mesas públicas):
// criação livre como padrão no bundle, ficha em branco com +,
// modelos livres genéricos, lista pública, entrar como jogador e
// espectador, limite de vagas, sigilo para quem entra pelo público,
// rolagem oficial, expulsão com bloqueio de retorno e fechamento
// da mesa tirando quem entrou pela lista.
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 5339;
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
  return { status: r.status, data };
}

const bundle = await readFile(path.join(root, 'dist/js/frontiers-plus.js'), 'utf8');
check('mesa livre sem sistema é o padrão na criação',
  bundle.includes('Mesa livre, sem sistema') &&
  bundle.includes('<option value="livre" selected>Mesa livre (sem sistema)</option>') &&
  bundle.includes('Usar um sistema (opcional)'));
check('sistema não é mais o padrão nem cobrado',
  !bundle.includes('<option value="genesis">RPG de Gênesis 0.2</option><option value="livre">') &&
  !bundle.includes('nomes oficiais serem passados') &&
  bundle.includes("system:'livre'"));
check('ficha nasce em branco com + e modelos livres genéricos',
  bundle.includes('Ficha vazia, mapa limpo') &&
  bundle.includes('Personagem simples (livre)') &&
  bundle.includes('Criatura simples (livre)') &&
  bundle.includes('Mesa vazia') &&
  bundle.indexOf("'ficha-livre','Ficha livre (em branco)'") <
    bundle.indexOf("'ficha','Ficha de sistema (opcional)'"));
check('lista pública e controles do mestre no cliente',
  bundle.includes('Mesas públicas abertas') &&
  bundle.includes('Entrar como jogador') &&
  bundle.includes('Abrir para o público') &&
  bundle.includes('Fechar para o público') &&
  bundle.includes('Expulsar'));

const dataDir = await mkdtemp(path.join(tmpdir(), 'frontiers-mesas-'));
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

  const created = await api('POST', '/api/rooms', { name: 'Mesa livre de sexta' });
  const code = created.data.code;
  const gm = await api('POST', `/api/rooms/${code}/join`,
    { name: 'Mestra', playerId: 'gm-1', gmKey: created.data.gmKey });
  check('mesa nasce privada por padrão', gm.data.view.public.open === false);
  let list = await api('GET', '/api/public-rooms');
  check('mesa privada não aparece na lista pública',
    list.data.rooms.length === 0);

  // estado com segredo: preparação e cena secreta não podem vazar
  const secretState = {
    core: { name: 'Mesa livre de sexta', system: 'livre',
      scenes: [
        { id: 'cena-viva', name: 'Praça', cols: 10, rows: 8, tokens: [
          { id: 't1', name: 'Herói', kind: 'heroi', x: 1, y: 1, hp: 10, maxHp: 10 },
          { id: 't2', name: 'Oculto', kind: 'npc', x: 2, y: 2, hidden: true, notes: 'SEGREDO-TOKEN' }] },
        { id: 'cena-secreta', name: 'SEGREDO-CENA', secret: true, cols: 8, rows: 8, tokens: [] }],
      activeSceneId: 'cena-viva', log: [], boardCards: [], handouts: [], notes: [{ text: 'SEGREDO-NOTA' }],
      frontiers: { liveSceneId: 'cena-viva', gmNotes: 'SEGREDO-MESTRE', places: [], articles: [],
        clues: [], journal: [], pendingActions: [], encounters: [], memberRoles: {} } },
    plus: { prep: { atlas: [{ name: 'SEGREDO-PREP' }], encounters: [], notebook: [], libraryObjects: [] },
      immersion: { segments: [], objects: [], documents: [
        { id: 'd1', title: 'SEGREDO-DOC', delivered: false, audience: 'todos' }], portals: [] } },
  };
  const saved = await api('PUT', `/api/rooms/${code}/state`, { state: secretState }, gm.data.token);
  check('mestre salva mesa livre', saved.status === 200);

  const early = await api('POST', `/api/rooms/${code}/join`,
    { name: 'Cedo', playerId: 'cedo-1', public: true, role: 'jogador' });
  check('entrar pelo público com mesa fechada é recusado', early.status === 403);

  const opened = await api('PUT', `/api/rooms/${code}/public`,
    { open: true, maxPlayers: 1, description: 'Mesa livre, iniciantes bem-vindos' }, gm.data.token);
  check('mestre abre a mesa com 1 vaga', opened.status === 200 && opened.data.public.open === true
    && opened.data.public.maxPlayers === 1);
  list = await api('GET', '/api/public-rooms');
  const listed = list.data.rooms[0] || {};
  check('lista pública mostra nome, descrição, pessoas e vagas sem segredo',
    list.data.rooms.length === 1 && listed.name === 'Mesa livre de sexta'
    && listed.description.includes('iniciantes') && listed.vagas === 1
    && !JSON.stringify(list.data).includes('SEGREDO'));

  const guest = await api('POST', `/api/rooms/${code}/join`,
    { name: 'Visitante', playerId: 'vis-1', public: true, role: 'jogador' });
  check('segundo usuário entra pela lista pública como jogador',
    guest.status === 200 && guest.data.role === 'jogador');
  const guestView = JSON.stringify(guest.data.view);
  check('quem entra pelo público não recebe preparação nem segredo',
    !guestView.includes('SEGREDO') && guest.data.view.state.core.scenes.length === 1);

  const roll = await api('POST', `/api/rooms/${code}/roll`,
    { requestId: 'req-mesa-livre-1', formula: '1d20', character: 'Visitante' }, guest.data.token);
  check('jogador público rola dado oficial livre',
    roll.status === 201 && roll.data.record.rule === 'Mesa livre'
    && roll.data.record.total >= 1 && roll.data.record.total <= 20);

  const full = await api('POST', `/api/rooms/${code}/join`,
    { name: 'Terceiro', playerId: 'ter-1', public: true, role: 'espectador' });
  check('limite de vagas barra entrada pública', full.status === 403
    && /lotada/.test(full.data.error));

  // cortina vale igual para o público
  await api('POST', `/api/rooms/${code}/curtain`, { hidden: true }, gm.data.token);
  const hiddenView = await api('GET', `/api/rooms/${code}/state`, null, guest.data.token);
  check('cortina fechada esconde o tabuleiro do público',
    hiddenView.data.state === null && hiddenView.data.curtain.hidden === true);
  await api('POST', `/api/rooms/${code}/curtain`, { hidden: false }, gm.data.token);

  const kick = await api('POST', `/api/rooms/${code}/kick`,
    { playerId: 'vis-1' }, gm.data.token);
  check('mestre expulsa quem entrou pelo público', kick.status === 200);
  const afterKick = await api('GET', `/api/rooms/${code}/state`, null, guest.data.token);
  check('sessão do expulso deixa de valer', afterKick.status === 401);
  const rejoin = await api('POST', `/api/rooms/${code}/join`,
    { name: 'Visitante', playerId: 'vis-1', public: true, role: 'jogador' });
  check('expulso não volta pela lista pública', rejoin.status === 403);

  const watcher = await api('POST', `/api/rooms/${code}/join`,
    { name: 'Plateia', playerId: 'pla-1', public: true, role: 'espectador' });
  check('espectador entra pela lista pública na vaga livre',
    watcher.status === 200 && watcher.data.role === 'espectador');
  const watcherRoll = await api('POST', `/api/rooms/${code}/roll`,
    { requestId: 'req-espectador', formula: '1d20' }, watcher.data.token);
  check('espectador público não rola', watcherRoll.status === 403);

  const closed = await api('PUT', `/api/rooms/${code}/public`,
    { open: false }, gm.data.token);
  check('mestre fecha a mesa para o público',
    closed.status === 200 && closed.data.public.open === false);
  const afterClose = await api('GET', `/api/rooms/${code}/state`, null, watcher.data.token);
  check('fechar tira quem entrou pela lista pública', afterClose.status === 401);
  list = await api('GET', '/api/public-rooms');
  check('mesa fechada some da lista pública', list.data.rooms.length === 0);

  const byCode = await api('POST', `/api/rooms/${code}/join`,
    { name: 'Amigo', playerId: 'ami-1' });
  check('mesa privada continua entrando por código', byCode.status === 200
    && byCode.data.role === 'jogador');
} finally {
  proc.kill();
  await rm(dataDir, { recursive: true, force: true });
}

console.log(failures ? `\n${failures} teste(s) falharam.` : '\nTodos os testes de mesas livres e públicas passaram.');
process.exit(failures ? 1 : 0);
