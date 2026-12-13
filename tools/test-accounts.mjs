// Teste de verdade das contas (Frente 4), sem navegador:
// cadastrar, logar, senha errada, limite de tentativas, mesa ligada
// à conta, convite com papel, espectador sem mexer, recuperação de
// senha, sessão expirada, sala antiga vinculada e recuperação após
// reiniciar o servidor.
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 5319;
const BASE = `http://127.0.0.1:${PORT}`;
let failures = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASSOU' : 'FALHOU'} — ${name}${extra ? ' · ' + extra : ''}`);
  if (!ok) failures++;
};
async function api(method, p, body, opts = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (opts.account) headers['X-Account-Token'] = opts.account;
  if (opts.room) headers.Authorization = 'Bearer ' + opts.room;
  const r = await fetch(BASE + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let data = null; try { data = await r.json(); } catch { /* sem json */ }
  return { status: r.status, data, headers: r.headers };
}
function startServer(dataDir) {
  const proc = spawn(process.execPath, [path.join(root, 'server/server.mjs')], {
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: dataDir, EXPOSE_RESET_CODE: '1' },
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const dataDir = await mkdtemp(path.join(tmpdir(), 'frontiers-contas-'));
let server = await startServer(dataDir);
try {
  // cadastro e login
  const gm = await api('POST', '/api/auth/register', { name: 'Mestra Ana', email: 'ana@exemplo.com', password: 'senha-forte-1' });
  check('cadastro cria conta e sessão', gm.status === 201 && !!gm.data.token && gm.data.user.email === 'ana@exemplo.com');
  check('cadastro entrega código de recuperação pessoal uma vez', !!gm.data.recoveryCode);
  check('cookie de sessão é HttpOnly', String(gm.headers.get('set-cookie') || '').includes('HttpOnly'));
  const dup = await api('POST', '/api/auth/register', { name: 'Outra Ana', email: 'ana@exemplo.com', password: 'senha-forte-2' });
  check('e-mail duplicado é recusado', dup.status === 409);
  const weak = await api('POST', '/api/auth/register', { name: 'Fraco', email: 'fraco@exemplo.com', password: '123' });
  check('senha curta é recusada', weak.status === 400);
  const wrong = await api('POST', '/api/auth/login', { email: 'ana@exemplo.com', password: 'errada-errada' });
  check('senha errada é recusada', wrong.status === 401);
  const login = await api('POST', '/api/auth/login', { email: 'ana@exemplo.com', password: 'senha-forte-1' });
  check('login com a senha certa entra', login.status === 200 && !!login.data.token);
  const gmToken = login.data.token;
  const me = await api('GET', '/api/auth/me', null, { account: gmToken });
  check('perfil da sessão responde', me.status === 200 && me.data.user.name === 'Mestra Ana');
  const profile = await api('PUT', '/api/auth/profile', { name: 'Ana Mestra', avatar: 'data:image/jpeg;base64,AAA' }, { account: gmToken });
  check('perfil edita nome e foto', profile.status === 200 && profile.data.user.name === 'Ana Mestra' && !!profile.data.user.avatar);

  // limite de tentativas numa conta descartável
  await api('POST', '/api/auth/register', { name: 'Alvo', email: 'alvo@exemplo.com', password: 'senha-do-alvo' });
  let limited = false;
  for (let i = 0; i < 10; i++) {
    const r = await api('POST', '/api/auth/login', { email: 'alvo@exemplo.com', password: 'chute-' + i });
    if (r.status === 429) limited = true;
  }
  check('limite de tentativas de login bloqueia', limited);

  // mesa ligada à conta
  const created = await api('POST', '/api/rooms', { name: 'Mesa da Ana' }, { account: gmToken });
  check('mesa criada logado nasce ligada à conta', created.status === 201 && created.data.owner.email === 'ana@exemplo.com');
  const code = created.data.code;
  const myRooms = await api('GET', '/api/me/rooms', null, { account: gmToken });
  check('minhas mesas lista a mesa como dono/mestre',
    myRooms.data.rooms.some((r) => r.code === code && r.role === 'mestre' && r.owner));
  const gmJoin = await api('POST', `/api/rooms/${code}/join`, { accountToken: gmToken });
  check('dono entra como mestre sem precisar da chave', gmJoin.status === 200 && gmJoin.data.role === 'mestre');

  // convites com papel: jogador e espectador
  const lia = await api('POST', '/api/auth/register', { name: 'Lia', email: 'lia@exemplo.com', password: 'senha-da-lia' });
  const invitePlayer = await api('POST', `/api/rooms/${code}/invites`, { role: 'jogador' }, { account: gmToken });
  check('mestre gera convite de jogador', invitePlayer.status === 201 && invitePlayer.data.link.includes('convite='));
  const preview = await api('GET', `/api/invites/${invitePlayer.data.inviteToken}`);
  check('convite mostra mesa e papel antes de aceitar', preview.data.roomCode === code && preview.data.role === 'jogador');
  const anonAccept = await api('POST', `/api/invites/${invitePlayer.data.inviteToken}/accept`, {});
  check('aceitar convite exige login', anonAccept.status === 401);
  const accepted = await api('POST', `/api/invites/${invitePlayer.data.inviteToken}/accept`, {}, { account: lia.data.token });
  check('segundo usuário aceita e vira jogador', accepted.status === 200 && accepted.data.role === 'jogador');
  const reuse = await api('POST', `/api/invites/${invitePlayer.data.inviteToken}/accept`, {}, { account: lia.data.token });
  check('convite de uso único não serve duas vezes', reuse.status === 404);
  const liaJoin = await api('POST', `/api/rooms/${code}/join`, { accountToken: lia.data.token });
  check('jogador convidado entra com o papel certo', liaJoin.data.role === 'jogador');
  const liaRooms = await api('GET', '/api/me/rooms', null, { account: lia.data.token });
  check('mesa aparece nas mesas do jogador', liaRooms.data.rooms.some((r) => r.code === code && r.role === 'jogador'));

  const spectator = await api('POST', '/api/auth/register', { name: 'Vitor TV', email: 'vitor@exemplo.com', password: 'senha-do-vitor' });
  const inviteSpec = await api('POST', `/api/rooms/${code}/invites`, { role: 'espectador' }, { account: gmToken });
  await api('POST', `/api/invites/${inviteSpec.data.inviteToken}/accept`, {}, { account: spectator.data.token });
  const specJoin = await api('POST', `/api/rooms/${code}/join`, { accountToken: spectator.data.token });
  check('espectador entra como espectador', specJoin.data.role === 'espectador');
  const specRoll = await api('POST', `/api/rooms/${code}/roll`,
    { requestId: 'spec-1', formula: '1d20', audience: 'publica' }, { room: specJoin.data.token });
  check('espectador não rola dados', specRoll.status === 403);
  const specSave = await api('PUT', `/api/rooms/${code}/state`, { state: { hack: true } }, { room: specJoin.data.token });
  check('espectador não salva a campanha', specSave.status === 403);

  // campanha + cortina com contas
  const saved = await api('PUT', `/api/rooms/${code}/state`,
    { state: { plus: { segredo: 'proxima-sala' } } }, { room: gmJoin.data.token });
  check('mestre da conta salva a campanha', saved.status === 200);
  await api('POST', `/api/rooms/${code}/curtain`, { hidden: true }, { room: gmJoin.data.token });
  const liaView = await api('GET', `/api/rooms/${code}/state`, null, { room: liaJoin.data.token });
  check('cortina fechada não vaza para jogador com conta',
    liaView.data.state === null && !JSON.stringify(liaView.data).includes('proxima-sala'));
  const specView = await api('GET', `/api/rooms/${code}/state`, null, { room: specJoin.data.token });
  check('cortina fechada não vaza para espectador', specView.data.state === null);
  await api('POST', `/api/rooms/${code}/curtain`, { hidden: false }, { room: gmJoin.data.token });

  // membros: listar, trocar papel, remover
  const members = await api('GET', `/api/rooms/${code}/members`, null, { account: gmToken });
  check('mestre lista os membros', members.data.members.length === 3);
  const promote = await api('PUT', `/api/rooms/${code}/members/${lia.data.user.id}`,
    { role: 'espectador' }, { account: gmToken });
  check('mestre troca o papel de um membro', promote.status === 200 && promote.data.role === 'espectador');
  await api('PUT', `/api/rooms/${code}/members/${lia.data.user.id}`, { role: 'jogador' }, { account: gmToken });
  const removeOwner = await api('DELETE', `/api/rooms/${code}/members/${gm.data.user.id}`, null, { account: gmToken });
  check('dono não pode ser removido', removeOwner.status === 403);
  const removed = await api('DELETE', `/api/rooms/${code}/members/${spectator.data.user.id}`, null, { account: gmToken });
  check('mestre remove acesso de um membro', removed.status === 200);
  const specAfter = await api('GET', '/api/me/rooms', null, { account: spectator.data.token });
  check('mesa some das mesas de quem foi removido', !specAfter.data.rooms.some((r) => r.code === code));

  // recuperação de senha: código do servidor e código pessoal
  const forgot = await api('POST', '/api/auth/forgot', { email: 'lia@exemplo.com' });
  check('esqueci a senha gera código com expiração', forgot.status === 200 && !!forgot.data.devCode);
  const badReset = await api('POST', '/api/auth/reset',
    { email: 'lia@exemplo.com', code: '000000-x', password: 'nova-senha-lia' });
  check('código errado não troca a senha', badReset.status === 400);
  const reset = await api('POST', '/api/auth/reset',
    { email: 'lia@exemplo.com', code: forgot.data.devCode, password: 'nova-senha-lia' });
  check('código certo troca a senha e entra', reset.status === 200 && !!reset.data.token);
  const oldSession = await api('GET', '/api/auth/me', null, { account: lia.data.token });
  check('trocar a senha derruba as sessões antigas', oldSession.status === 401);
  const liaNewLogin = await api('POST', '/api/auth/login', { email: 'lia@exemplo.com', password: 'nova-senha-lia' });
  check('login com a nova senha funciona', liaNewLogin.status === 200);
  const personal = await api('POST', '/api/auth/reset',
    { email: 'ana@exemplo.com', code: gm.data.recoveryCode, password: 'outra-senha-ana' });
  check('código de recuperação pessoal também troca a senha', personal.status === 200);
  const gmToken2 = personal.data.token;

  // código gerado pelo dono da mesa para um membro
  const ownerCode = await api('POST', `/api/rooms/${code}/members/${lia.data.user.id}/reset-code`, {}, { account: gmToken2 });
  check('dono da mesa gera código para o membro', ownerCode.status === 200 && !!ownerCode.data.code);
  const liaReset2 = await api('POST', '/api/auth/reset',
    { email: 'lia@exemplo.com', code: ownerCode.data.code, password: 'senha-final-lia' });
  check('código do dono da mesa funciona', liaReset2.status === 200);

  // sessão expirada
  const short = await api('POST', '/api/auth/login',
    { email: 'ana@exemplo.com', password: 'outra-senha-ana', sessionTtlMs: 1000 });
  check('sessão curta nasce válida', short.status === 200);
  await sleep(1200);
  const expired = await api('GET', '/api/auth/me', null, { account: short.data.token });
  check('sessão expirada é recusada', expired.status === 401);

  // sala antiga por código + chave continua e pode ser vinculada
  const legacy = await api('POST', '/api/rooms', { name: 'Mesa antiga' });
  const legacyJoin = await api('POST', `/api/rooms/${legacy.data.code}/join`,
    { name: 'Mestre Antigo', playerId: 'antigo-1', gmKey: legacy.data.gmKey });
  check('sala antiga entra com código + chave', legacyJoin.status === 200 && legacyJoin.data.role === 'mestre');
  const guestJoin = await api('POST', `/api/rooms/${legacy.data.code}/join`, { name: 'Convidado', playerId: 'g-1' });
  check('sala antiga aceita jogador só com código + nome', guestJoin.data.role === 'jogador');
  const badClaim = await api('POST', `/api/rooms/${legacy.data.code}/claim`, { gmKey: 'errada' }, { account: gmToken2 });
  check('vincular com chave errada é recusado', badClaim.status === 403);
  const claim = await api('POST', `/api/rooms/${legacy.data.code}/claim`, { gmKey: legacy.data.gmKey }, { account: gmToken2 });
  check('mestre vincula a sala antiga à conta', claim.status === 200 && claim.data.room.owner);

  // senha nunca em texto puro no banco
  const rawDb = await readFile(path.join(dataDir, 'frontiers-db.json'), 'utf8');
  check('senha não fica em texto puro no banco',
    !rawDb.includes('outra-senha-ana') && !rawDb.includes('senha-final-lia') && rawDb.includes('scrypt'));

  // reinicia e recupera conta, mesas e campanha
  await stop(server);
  server = await startServer(dataDir);
  const relogin = await api('POST', '/api/auth/login', { email: 'ana@exemplo.com', password: 'outra-senha-ana' });
  check('após reiniciar, a conta continua existindo', relogin.status === 200);
  const roomsAfter = await api('GET', '/api/me/rooms', null, { account: relogin.data.token });
  check('mesas da conta recuperadas após reiniciar',
    roomsAfter.data.rooms.some((r) => r.code === code) && roomsAfter.data.rooms.some((r) => r.code === legacy.data.code));
  const joinAfter = await api('POST', `/api/rooms/${code}/join`, { accountToken: relogin.data.token });
  check('campanha recuperada após reiniciar', joinAfter.data.view.state?.plus?.segredo === 'proxima-sala');
  const logout = await api('POST', '/api/auth/logout', {}, { account: relogin.data.token });
  const afterLogout = await api('GET', '/api/auth/me', null, { account: relogin.data.token });
  check('sair da conta encerra a sessão', logout.status === 200 && afterLogout.status === 401);
} finally {
  await stop(server);
  await rm(dataDir, { recursive: true, force: true });
}
console.log(failures ? `\n${failures} teste(s) falharam.` : '\nTodos os testes de contas passaram.');
process.exit(failures ? 1 : 0);
