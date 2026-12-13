// Frontiers VTT — servidor das Frentes 2 a 9 (nuvem, imersão, contas, facilidade, preparação, núcleo, página inicial, mesas livres e públicas).
// Node >= 18, ZERO dependências: HTTP + Server-Sent Events.
// Autoridade da sala no servidor: rolagem oficial única gerada e
// registrada aqui, permissões por papel, sigilo por destinatário
// (incluindo o tabuleiro inteiro oculto) e campanha salva no
// servidor com recuperação após reiniciar.
//
// Variáveis de ambiente:
//   PORT      porta (a hospedagem define; padrão 5173)
//   DATA_DIR  pasta dos dados (padrão ./data) — em hospedagem
//             gratuita sem disco persistente, aponte para um
//             volume/disco se houver; sem ele, os dados vivem
//             enquanto o serviço não reiniciar (ver guia).
//   HOST      padrão 0.0.0.0
import http from 'node:http';
import { createHash, randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, open, readFile, rename, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { brotliCompressSync, constants as zlibConstants, gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(root, 'dist');
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(root, 'data');
const DB_FILE = path.join(DATA_DIR, 'frontiers-db.json');
const PORT = Number(process.env.PORT || 5173);
const HOST = process.env.HOST || '0.0.0.0';
const MAX_BODY = 12 * 1024 * 1024; // fotos de mapa/token em base64 cabem

/* ---------------- banco simples em arquivo (atômico) ----------------
   Frente 12: DATA_DIR validado na subida (falha cedo e visível em
   vez de perder dados em silêncio), escrita atômica com fsync,
   log de revisão+duração sem caminho interno, e erro de gravação
   recuperável (503 retryable) sem vazar caminho na resposta. */
let db = { rooms: {}, users: {}, authSessions: {}, invites: {}, libraries: {} };
let saveTimer = null;
let writeInFlight = null; // Promise da escrita atual (Frente 11)
let writeQueued = false;  // mutação chegou durante a escrita
let persistRevision = 0;  // nº de gravações confirmadas neste processo
let lastPersistOkAt = 0;
let lastPersistErrorAt = 0;
class PersistError extends Error {
  constructor(cause) {
    super('Não consegui gravar no servidor agora. Tente de novo em instantes.');
    this.code = 'persist_failed';
    this.retryable = true;
    this.causeCode = (cause && cause.code) || 'unknown';
  }
}
async function loadDb() {
  try {
    await mkdir(DATA_DIR, { recursive: true });
    const st = await stat(DATA_DIR);
    if (!st.isDirectory()) throw Object.assign(new Error('DATA_DIR não é uma pasta'), { code: 'ENOTDIR' });
    // prova de escrita: volume somente-leitura aparece na subida,
    // não no meio da sessão (erro 500 da porta na avaliação).
    const probe = path.join(DATA_DIR, '.frontiers-write-probe');
    const fh = await open(probe, 'w');
    await fh.close();
    await unlink(probe).catch(() => {});
  } catch (err) {
    console.error(`[persist] DATA_DIR inválido ou sem escrita (code=${(err && err.code) || 'unknown'}). Corrija o volume e reinicie.`);
    process.exit(1);
  }
  let raw;
  try {
    raw = await readFile(DB_FILE, 'utf8');
  } catch (err) {
    if (err && err.code === 'ENOENT') return; // primeira vez
    console.error(`[persist] não consegui ler o banco (code=${(err && err.code) || 'unknown'}).`);
    process.exit(1);
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.rooms) throw new Error('formato inesperado');
    db = { rooms:{}, users:{}, authSessions:{}, invites:{}, libraries:{}, ...parsed };
  } catch {
    // Nunca sobrescrever um banco ilegível em silêncio: guarda cópia
    // para recuperação manual e começa vazio avisando no log.
    const backup = DB_FILE + '.corrompido-' + Date.now();
    await rename(DB_FILE, backup).catch(() => {});
    console.error('[persist] banco ilegível foi preservado como cópia .corrompido-* e um banco novo foi iniciado.');
  }
}
let writeCounter = 0;
async function writeDbOnce() {
  const started = Date.now();
  const payload = JSON.stringify(db);
  const tmp = `${DB_FILE}.tmp-${process.pid}-${++writeCounter}`;
  let fh = null;
  try {
    fh = await open(tmp, 'w');
    await fh.writeFile(payload, 'utf8');
    await fh.sync(); // bytes no disco antes de trocar o arquivo
    await fh.close(); fh = null;
    await rename(tmp, DB_FILE); // troca atômica: nunca meio arquivo
    // fsync da pasta (best effort): a troca sobrevive a queda de energia
    try {
      const dh = await open(DATA_DIR, 'r');
      await dh.sync().catch(() => {});
      await dh.close();
    } catch { /* alguns sistemas não permitem */ }
  } catch (err) {
    if (fh) await fh.close().catch(() => {});
    await unlink(tmp).catch(() => {});
    lastPersistErrorAt = Date.now();
    console.error(`[persist] FALHA rev=${persistRevision + 1} durMs=${Date.now() - started} code=${(err && err.code) || 'unknown'}`);
    throw new PersistError(err);
  }
  persistRevision += 1;
  lastPersistOkAt = Date.now();
  console.log(`[persist] ok rev=${persistRevision} durMs=${Date.now() - started} bytes=${Buffer.byteLength(payload)}`);
}
// Escritas serializadas e coalescidas: se já há uma em andamento,
// marca que outra é necessária e espera por ela — rajada de ações
// (arrastar token, salvar em sequência) não vira N escritas do
// banco inteiro, e ninguém resolve antes da própria mutação estar
// no disco (mesma durabilidade de antes). Se uma escrita falha mas
// outra mutação chegou durante ela, tenta de novo com o estado
// mais novo; quem esperava recebe o erro recuperável.
function persistNow() {
  clearTimeout(saveTimer); saveTimer = null;
  if (writeInFlight) {
    writeQueued = true;
    return writeInFlight.then(() => (writeQueued ? persistNow() : undefined));
  }
  writeInFlight = (async () => {
    try {
      for (;;) {
        writeQueued = false;
        try { await writeDbOnce(); }
        catch (err) { if (writeQueued) continue; throw err; }
        if (!writeQueued) break;
      }
    } finally { writeInFlight = null; }
  })();
  return writeInFlight;
}
const persistStatus = () => ({ revision: persistRevision, lastOkAt: lastPersistOkAt || null,
  lastErrorAt: lastPersistErrorAt || null, healthy: !lastPersistErrorAt || lastPersistOkAt >= lastPersistErrorAt });
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { saveTimer = null; persistNow().catch(() => {}); }, 120);
}

/* ---------------- utilidades ---------------- */
const sha = (s) => createHash('sha256').update(String(s)).digest('hex');
const token = () => randomBytes(24).toString('base64url');
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function newCode() {
  let code;
  do { code = Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join(''); }
  while (db.rooms[code]);
  return code;
}
const cleanCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
function send(req, res, status, obj, headers = {}) {
  const body = JSON.stringify(obj);
  const out = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Accept-Encoding', ...headers };
  // Frente 11: visão da mesa pode passar de MB (mapa em base64);
  // gzip corta a latência sem mudar o conteúdo.
  if (body.length > 1024 && /\bgzip\b/.test((req && req.headers['accept-encoding']) || '')) {
    out['Content-Encoding'] = 'gzip';
    res.writeHead(status, out);
    return res.end(gzipSync(body));
  }
  out['Content-Length'] = Buffer.byteLength(body);
  res.writeHead(status, out);
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { reject(new Error('corpo grande demais')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(new Error('JSON inválido')); }
    });
    req.on('error', reject);
  });
}

/* ---------------- dados: mesma regra do cliente ---------------- */
const DICE_SIDES = [4, 6, 8, 10, 12, 20, 100];
function secureFace(sides) {
  // uniforme de verdade: rejeição para não ter viés de módulo
  const limit = Math.floor(4294967296 / sides) * sides;
  let x;
  do { x = randomBytes(4).readUInt32BE(0); } while (x >= limit);
  return (x % sides) + 1;
}
function parseFormula(str) {
  const src = String(str || '').trim().toLowerCase().replace(/\s+/g, '');
  if (!src) throw new Error('Escreva uma fórmula, por exemplo 1d12!+3.');
  const terms = []; let modifier = 0; let rest = src; let guard = 0;
  while (rest.length && guard++ < 24) {
    const m = rest.match(/^([+-]?)(\d*)d(\d+)(!)?(kh|kl)?(\d+)?/);
    if (m) {
      const count = m[2] ? parseInt(m[2], 10) : 1;
      const sides = parseInt(m[3], 10);
      if (!DICE_SIDES.includes(sides)) throw new Error(`Dado d${sides} não existe na bandeja.`);
      if (count < 1 || count > 32) throw new Error('Quantidade de dados fora do limite (1 a 32 por termo).');
      terms.push({ count, sides, explode: !!m[4], keep: m[5] || null, keepN: m[6] ? parseInt(m[6], 10) : null, sign: m[1] === '-' ? -1 : 1 });
      rest = rest.slice(m[0].length); continue;
    }
    const m2 = rest.match(/^([+-])(\d+)/);
    if (m2) { modifier += (m2[1] === '-' ? -1 : 1) * parseInt(m2[2], 10); rest = rest.slice(m2[0].length); continue; }
    throw new Error(`Não entendi a fórmula perto de “${rest.slice(0, 10)}”.`);
  }
  if (!terms.length) throw new Error('A fórmula precisa de pelo menos um dado.');
  if (terms.reduce((a, t) => a + t.count, 0) > 32) throw new Error('Máximo de 32 dados por rolagem oficial.');
  for (const t of terms) if (t.keep && (!t.keepN || t.keepN < 1 || t.keepN > t.count)) throw new Error('Manter (kh/kl) precisa ser entre 1 e a quantidade de dados.');
  return { terms, modifier, src };
}
function d100Pair(v) {
  const tens = v === 100 ? 0 : Math.floor(v / 10) * 10;
  const units = v % 10;
  return { tens, units, tensLabel: String(tens).padStart(2, '0'), unitsLabel: String(units) };
}
function resolveRoll(parsed) {
  const faces = []; let total = parsed.modifier;
  parsed.terms.forEach((term, ti) => {
    const termFaces = [];
    for (let i = 0; i < term.count; i++) {
      const chain = []; let value = secureFace(term.sides); let explosions = 0;
      chain.push(value);
      while (term.explode && value === term.sides && explosions < 20) { value = secureFace(term.sides); chain.push(value); explosions++; }
      const entry = { term: ti, sides: term.sides, chain, sum: chain.reduce((a, b) => a + b, 0), discarded: false, sign: term.sign };
      if (term.sides === 100) { const pr = d100Pair(chain[0]); entry.tens = pr.tens; entry.units = pr.units; entry.display = pr.tensLabel + ' + ' + pr.unitsLabel; }
      else if (term.sides === 10) entry.display = String(chain[0] % 10) + (chain[0] === 10 ? ' (=10)' : '');
      else entry.display = chain.join(' → ');
      termFaces.push(entry); faces.push(entry);
    }
    if (term.keep) {
      const sorted = termFaces.slice().sort((a, b) => term.keep === 'kh' ? b.sum - a.sum : a.sum - b.sum);
      sorted.forEach((f, i) => { if (i >= term.keepN) f.discarded = true; });
    }
    termFaces.forEach((f) => { if (!f.discarded) total += term.sign * f.sum; });
  });
  return { faces, total };
}
function formulaText(p) {
  return p.terms.map((t, i) => (i && t.sign > 0 ? '+' : '') + (t.sign < 0 ? '−' : '') + t.count + 'd' + t.sides + (t.explode ? '!' : '') + (t.keep ? t.keep + t.keepN : '')).join(' ')
    + (p.modifier ? (p.modifier > 0 ? ' + ' + p.modifier : ' − ' + Math.abs(p.modifier)) : '');
}


/* ---------------- contas de usuário (Frente 4) ----------------
   Senha nunca em texto puro: scrypt com salt por usuário.
   Sessão: token aleatório, só o hash fica no banco, com expiração.
   Recuperação: código de 6 dígitos com expiração guardado como hash;
   ele sai do servidor pelo webhook de e-mail configurado
   (RESET_WEBHOOK_URL) ou pela mão do dono da mesa (rota de membro).
   No cadastro também nasce um código de recuperação pessoal,
   mostrado uma única vez, para quem não tem e-mail configurado. */
const SESSION_TTL = Number(process.env.SESSION_TTL_MS || 30 * 24 * 3600 * 1000);
const LOGIN_MAX = Number(process.env.LOGIN_MAX_ATTEMPTS || 8);
const loginAttempts = new Map(); // email|ip -> {count, until}
const ROLES = ['mestre', 'jogador', 'espectador'];
const cleanEmail = (e) => String(e || '').trim().toLowerCase().slice(0, 160);
const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(String(password), salt, 64).toString('hex');
  return { salt, hash, algo: 'scrypt' };
}
function verifyPassword(password, rec) {
  if (!rec || !rec.salt || !rec.hash) return false;
  const hash = scryptSync(String(password), rec.salt, 64);
  const stored = Buffer.from(rec.hash, 'hex');
  return hash.length === stored.length && timingSafeEqual(hash, stored);
}
const userByEmail = (email) => Object.values(db.users).find((u) => u.email === email) || null;
function publicUser(u) {
  return u ? { id: u.id, name: u.name, email: u.email, avatar: u.avatar || '', createdAt: u.createdAt } : null;
}
function newAuthSession(user, req, requestedTtlMs) {
  let ttl = SESSION_TTL;
  const wanted = Number(requestedTtlMs || 0);
  if (wanted > 0) ttl = Math.max(1000, Math.min(ttl, wanted)); // cliente só pode encurtar
  const tok = randomBytes(32).toString('base64url');
  db.authSessions[sha(tok)] = { userId: user.id, createdAt: Date.now(), expiresAt: Date.now() + ttl };
  const secure = String(req.headers['x-forwarded-proto'] || '').includes('https');
  const cookie = `frontiers_session=${tok}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${Math.floor(ttl / 1000)}${secure ? '; Secure' : ''}`;
  return { token: tok, expiresAt: Date.now() + ttl, cookie };
}
function accountTokenOf(req, body) {
  const header = req.headers['x-account-token'] || '';
  const cookie = String(req.headers.cookie || '').match(/frontiers_session=([^;]+)/);
  return String(header || (body && body.accountToken) || (cookie && decodeURIComponent(cookie[1])) || '');
}
function accountOf(req, body) {
  const tok = accountTokenOf(req, body);
  if (!tok) return null;
  const sess = db.authSessions[sha(tok)];
  if (!sess) return null;
  if (sess.expiresAt <= Date.now()) { delete db.authSessions[sha(tok)]; persist(); return null; }
  return db.users[sess.userId] || null;
}
function newRecoveryCode(user) {
  const code = randomBytes(9).toString('base64url').toUpperCase();
  user.recoveryHash = sha(code);
  return code;
}
function issueResetCode(user) {
  const code = String(randomInt(0, 1000000)).padStart(6, '0');
  user.reset = { hash: sha(code), expiresAt: Date.now() + 30 * 60 * 1000, attempts: 0 };
  return code;
}
async function deliverResetCode(user, code) {
  const hook = process.env.RESET_WEBHOOK_URL;
  if (!hook) return false;
  try {
    await fetch(hook, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to: user.email, name: user.name, code, expiresInMinutes: 30 }) });
    return true;
  } catch { return false; }
}
function memberRole(room, user) {
  if (!room || !user) return null;
  if (room.ownerId === user.id) return 'mestre';
  const m = room.members && room.members[user.id];
  return m ? m.role : null;
}
function publicEntrants(room) {
  const ids = new Set();
  for (const s of Object.values(room.sessions || {})) if (s.public) ids.add(s.playerId);
  return ids.size;
}
function publicInfo(room) {
  const maxPlayers = Math.max(1, Math.min(50, Number(room.publicMax || 6)));
  const entrants = publicEntrants(room);
  return { open: !!room.publicOpen, maxPlayers, description: room.publicDescription || '',
    people: presenceOf(room).length, entrants, vagas: Math.max(0, maxPlayers - entrants) };
}
function roomSummary(room, user) {
  return { code: room.code, name: room.name, role: memberRole(room, user),
    owner: room.ownerId === (user && user.id), link: `/sala/${room.code}`,
    curtainHidden: !!room.curtain.hidden, stateRevision: room.stateRevision,
    stateAt: room.stateAt, createdAt: room.createdAt,
    members: Object.keys(room.members || {}).length, public: publicInfo(room) };
}

/* ---------------- salas, papéis e sigilo ---------------- */
// room: { code, name, gmKeyHash, createdAt, curtain:{hidden,at,revision},
//         state, stateRevision, stateAt, rolls:[], seq, sessions:{tokenHash:{playerId,name,role,at}} }
const listeners = new Map(); // code -> Set<{res, session}>
function roomOf(code) { return db.rooms[cleanCode(code)] || null; }
function sessionOf(room, tok) {
  if (!room || !tok) return null;
  return room.sessions[sha(tok)] || null;
}
function canSeeRoll(room, rec, session) {
  if (!session) return false;
  if (session.role === 'mestre') return true;
  if (rec.audience === 'publica') return true;
  if (session.role === 'espectador') return false;
  if (rec.audience === 'reservada') return rec.authorId === session.playerId;
  return false; // cega: só o mestre
}
function receiptOf(rec) {
  // recibo sem total, faces, fórmula nem modificador
  return { id: rec.id, requestId: rec.requestId, blind: true, authorId: rec.authorId,
    authorName: rec.authorName, character: rec.character, reason: rec.reason, at: rec.at,
    audience: 'cega', receiptOnly: true };
}
function rollFor(room, rec, session) {
  if (canSeeRoll(room, rec, session)) return rec;
  if (rec.audience === 'cega' && session && rec.authorId === session.playerId) return receiptOf(rec);
  return null;
}
// Frente 12 (sigilo): o estado salvo pelo mestre carrega a bandeja
// dele (plus.rolls, plus.lastReceipt, plus.autoLog com "Rolagem #003:
// 1d20 = 7"). Antes, stateFor entregava isso intacto ao jogador e o
// total reservado/cego vazava na sincronização, mesmo com o envio
// inicial correto. Agora histórico, total recente e recibos são
// gerados POR PESSOA a partir dos registros oficiais (room.rolls):
// pública todos veem; reservada só autor+mestre; cega só o mestre
// (autor recebe recibo). Vale para qualquer cópia de rolagem dentro
// do estado (plus, core, completo), não só a lista oficial.
function rollRecordFor(session, rec) {
  if (!rec || typeof rec !== 'object') return null;
  if (session.role === 'mestre') return rec;
  const audience = rec.audience || 'publica';
  if (audience === 'publica') return rec.receiptOnly ? null : rec;
  if (session.role === 'espectador') return null;
  if (audience === 'reservada') return rec.authorId === session.playerId ? rec : null;
  if (audience === 'cega') return rec.authorId === session.playerId ? receiptOf(rec) : null;
  return null; // audiência desconhecida: falha fechada
}
function visibleRollsFor(room, session) {
  return (room.rolls || []).map((r) => rollFor(room, r, session)).filter(Boolean);
}
const ROLE_LOCAL_KEYS = new Set(['roleMode', 'isHost', 'gmKey', 'gmKeyHash']);
function scrubRollsDeep(session, node, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 24) return;
  if (Array.isArray(node)) { for (const item of node) scrubRollsDeep(session, item, depth + 1); return; }
  for (const key of Object.keys(node)) {
    // papel local do aparelho do mestre nunca viaja no estado
    // compartilhado: quem manda é a sessão confirmada pelo servidor.
    if (ROLE_LOCAL_KEYS.has(key)) { delete node[key]; continue; }
    const value = node[key];
    if ((key === 'rolls' || key === 'rollHistory') && Array.isArray(value)) {
      node[key] = value.map((r) => rollRecordFor(session, r)).filter(Boolean);
    } else if ((key === 'lastReceipt' || key === 'lastRoll' || key === 'recentRoll') && value && typeof value === 'object') {
      node[key] = rollRecordFor(session, value);
    } else if (key === 'simRolls' && session.role !== 'mestre') {
      node[key] = []; // simulação local do mestre não é da mesa
    } else {
      scrubRollsDeep(session, value, depth + 1);
    }
  }
}
function scrubAutoLog(room, session, plus) {
  if (!plus || !Array.isArray(plus.autoLog) || session.role === 'mestre') return;
  const visibleIds = new Set(visibleRollsFor(room, session)
    .filter((r) => !r.receiptOnly).map((r) => r.id));
  plus.autoLog = plus.autoLog.filter((entry) => {
    const text = String((entry && entry.text) || '');
    const m = text.match(/Rolagem\s+(#\d+)/);
    if (!m) return true;
    return visibleIds.has(m[1]); // linha com total só p/ quem vê a rolagem
  });
}
// Frentes 3 e 6: sigilo por destinatário dentro do estado salvo.
// Documento não entregue, passagem secreta, preparação do mestre,
// atlas, biblioteca local, encontros, caderno privado, narrativa e
// estado completo da campanha NUNCA viajam para jogador/espectador.
function stateFor(room, session, state) {
  if (!state) return state;
  const clone = JSON.parse(JSON.stringify(state));
  // Sigilo de rolagem + papel local: vale também p/ o mestre (a
  // cópia entregue é sempre filtrada p/ a pessoa; o mestre vê tudo
  // que é dele por direito, sem roleMode local no estado).
  scrubRollsDeep(session, clone);
  if (clone.plus && typeof clone.plus === 'object') {
    // histórico e total recente oficiais, por pessoa — substituem a
    // bandeja que o mestre salvou dentro do estado.
    const mine = visibleRollsFor(room, session);
    clone.plus.rolls = mine;
    clone.plus.lastReceipt = mine.length ? mine[mine.length - 1] : null;
    if (session.role !== 'mestre') {
      clone.plus.seq = mine.reduce((a, r) => Math.max(a, r.seq || 0), 0);
    }
    scrubAutoLog(room, session, clone.plus);
  }
  if (session.role === 'mestre') return clone;
  // O estado completo do app contém cenas em preparação e segredos.
  delete clone.completo;
  // Frente 7: núcleo próprio — jogador/espectador só recebem a cena
  // ao vivo, peças visíveis e o que foi revelado. O resto nem viaja.
  if (clone.core && typeof clone.core === 'object') {
    const core = clone.core;
    const fr = core.frontiers || {};
    const liveId = fr.liveSceneId;
    core.scenes = (Array.isArray(core.scenes) ? core.scenes : [])
      .filter((sc) => sc && sc.id === liveId && !sc.secret)
      .map((sc) => {
        sc.tokens = (sc.tokens || []).filter((t) => t && !t.hidden).map((t) => {
          if (t.ownerId !== session.playerId) {
            const c = { ...t }; delete c.notes;
            if (c.sheet && t.kind !== 'heroi') c.sheet = null;
            return c;
          }
          return t;
        });
        return sc;
      });
    core.activeSceneId = liveId;
    core.log = (core.log || []).filter((m) => m &&
      (m.visibility !== 'mestre' || m.authorId === session.playerId)).slice(-120);
    core.boardCards = (core.boardCards || []).filter((c) => c && c.revealed !== false);
    core.handouts = (core.handouts || []).filter((h) => h &&
      (h.revealed || h.audience === 'todos' || h.audience === session.playerId));
    core.notes = [];
    fr.gmNotes = ''; fr.pendingAction = null; fr.pendingActions = [];
    fr.encounters = []; fr.memberRoles = {};
    fr.places = (fr.places || []).filter((p) => p && !p.secret);
    fr.articles = (fr.articles || []).filter((a) => a && !a.secret);
    fr.clues = (fr.clues || []).filter((c) => c && c.revealed)
      .map((c) => { const x = { ...c }; delete x.secretNote; return x; });
    fr.journal = (fr.journal || []).filter((j) => j && j.public !== false);
    core.frontiers = fr;
  }
  const plus = clone.plus;
  if (plus && typeof plus === 'object') {
    delete plus.prep;
    delete plus.library;
    // Só cenário já publicado pode acompanhar o estado público.
    if (Array.isArray(plus.scenarios)) {
      plus.scenarios = plus.scenarios.filter((sc) => sc && sc.published)
        .map((sc) => { const c = { ...sc }; delete c.atlasPath; delete c.gmNotes; return c; });
    }
    if (plus.narrative && typeof plus.narrative === 'object') {
      plus.narrative = { stage: plus.narrative.stage || null, liveId: plus.narrative.liveId || null };
    }
    if (Array.isArray(plus.notes)) {
      plus.notes = plus.notes.filter((n) => n && (n.audience === 'recebida' || n.audience === 'grupo' ||
        n.sharedWith === session.playerId || n.toId === session.playerId ||
        (Array.isArray(n.sharedWith) && n.sharedWith.includes(session.playerId))));
    }
    if (Array.isArray(plus.tokens)) {
      plus.tokens = plus.tokens.filter((t) => t && t.released !== false && !t.hidden && !t.secret);
    }
    if (Array.isArray(plus.whispers)) {
      plus.whispers = plus.whispers.filter((w) => w && w.toId === session.playerId);
    }
    if (Array.isArray(plus.opportunities)) {
      plus.opportunities = plus.opportunities.filter((o) => o && o.toId === session.playerId && !o.usedAt);
    }
    if (Array.isArray(plus.pdfs)) {
      plus.pdfs = plus.pdfs.filter((pdf) => pdf && (pdf.shared === true || pdf.audience === 'todos' || pdf.audience === session.playerId));
    }
    const im = plus.immersion;
    if (im) {
      im.segments = (im.segments || []).filter((seg) => seg.type !== 'secreta' || seg.revealed);
      im.objects = (im.objects || []).filter((o) => !o.secret);
      im.portals = (im.portals || []).filter((o) => !o.secret);
      im.documents = (im.documents || []).filter((d) =>
        d.delivered && (d.audience === 'todos' || d.audience === session.playerId));
    }
    // Compartilhamento seletivo do caderno do mestre: só o trecho
    // explicitamente liberado para esta pessoa ou para toda a mesa.
    const shared = plus.sharedNotebook;
    if (Array.isArray(shared)) {
      plus.sharedNotebook = shared.filter((x) => x && (x.audience === 'todos' || x.audience === session.playerId));
    }
    // Frente 13 (ferramentas+magias): a biblioteca de magias é por
    // personagem/pessoa. Privada não viaja; "mestre" só dono+mestre;
    // "grupo" a mesa lê (usar continua sendo do dono, ou do mestre).
    if (Array.isArray(plus.spells)) {
      plus.spells = plus.spells.filter((sp) => sp && (
        sp.ownerId === session.playerId ||
        (sp.visibility === 'grupo' && session.role !== 'espectador') ||
        (sp.visibility === 'grupo' && session.role === 'espectador')));
    }
    // Trackers: privado alheio não viaja; "mestre" só dono+mestre;
    // grupo-resumo viaja sem o número (só o estado resumido, como
    // sharedFor faz no aparelho do mestre); grupo-numero viaja
    // inteiro. plus.shared é recalculado por destinatário a partir
    // dos trackers salvos — é o que a ficha do jogador lê.
    if (Array.isArray(plus.trackers)) {
      const summaryOf = (t) => {
        const ratio = t.max > t.min ? (t.value - t.min) / (t.max - t.min) : 0;
        if (t.value <= t.min) return 'Caído';
        if (ratio <= 0.25) return 'Grave';
        if (ratio <= 0.5) return 'Ferido';
        if (ratio < 1) return 'Arranhado';
        return 'Íntegro';
      };
      const sharedOut = {};
      plus.trackers = plus.trackers.filter((t) => {
        if (!t || !t.id) return false;
        if (t.ownerId === session.playerId) return true;
        if (!t.visibility || t.visibility === 'privado' || t.visibility === 'mestre') return false;
        if (t.visibility === 'grupo-resumo') {
          sharedOut[t.id] = { tracker: { id: t.id, title: t.title, icon: t.icon, color: t.color,
            format: t.format, summary: summaryOf(t), ownerId: t.ownerId, ownerName: t.ownerName,
            visibility: t.visibility }, summaryOnly: true };
          return false;
        }
        sharedOut[t.id] = { tracker: t, summaryOnly: false };
        return true;
      });
      plus.shared = sharedOut;
    }
    // Painéis, layouts, plugins, PDFs pessoais e ajustes são de cada
    // aparelho: o cliente preserva os dele ao receber o estado; aqui
    // eles nem viajam, p/ não vazar a tela do mestre p/ a mesa.
    delete plus.panels;
    delete plus.layouts;
    delete plus.plugins;
    delete plus.settings;
    if (Array.isArray(plus.pdfs)) {
      plus.pdfs = plus.pdfs.filter((pdf) => pdf && (pdf.shared === true || pdf.audience === 'todos' || pdf.audience === session.playerId));
    }
  }
  return clone;
}
function immersionFor(room, session) {
  const st = stateFor(room, session, room.state);
  return st && st.plus ? (st.plus.immersion || null) : null;
}
function presenceOf(room) {
  const set = listeners.get(room.code) || new Set();
  const seen = new Map();
  for (const l of set) seen.set(l.session.playerId, { playerId: l.session.playerId, name: l.session.name, role: l.session.role });
  return [...seen.values()];
}
// Visão por destinatário: com a cortina fechada, jogador NÃO recebe
// estado da campanha (mapa, tokens, próxima sala) — só o aviso.
function viewFor(room, session) {
  const hidden = !!room.curtain.hidden;
  const isGm = session.role === 'mestre';
  return {
    code: room.code, name: room.name, role: session.role, ownerId: room.ownerId || null,
    // papel confirmado pelo servidor (autoridade): a interface deve
    // usar isto, nunca um papel guardado no estado/aparelho.
    me: { playerId: session.playerId, name: session.name, role: session.role },
    public: publicInfo(room),
    curtain: { hidden, at: room.curtain.at, revision: room.curtain.revision },
    presence: presenceOf(room),
    stateRevision: room.stateRevision, stateAt: room.stateAt,
    // contrato de salvamento p/ a UI distinguir cópia local de
    // versão confirmada no servidor (Frente 12).
    confirmedRevision: room.stateRevision,
    rollsRevision: room.seq || 0,
    save: { confirmedRevision: room.stateRevision, stateAt: room.stateAt, persist: persistStatus() },
    state: (isGm || !hidden) ? stateFor(room, session, room.state) : null,
    rolls: visibleRollsFor(room, session),
  };
}
function emit(room, makeEvent) {
  const set = listeners.get(room.code);
  if (!set) return;
  // Frente 11: a visão só depende de pessoa+papel (sigilo por
  // destinatário); abas da mesma pessoa reaproveitam o quadro já
  // filtrado e serializado em vez de clonar o estado de novo.
  const frames = new Map();
  for (const l of [...set]) {
    const key = l.session.role + '|' + l.session.playerId;
    if (!frames.has(key)) {
      const ev = makeEvent(l.session);
      frames.set(key, ev ? `event: ${ev.type}\ndata: ${JSON.stringify(ev.data)}\n\n` : null);
    }
    const frame = frames.get(key);
    if (!frame) continue;
    try { l.res.write(frame); } catch { /* cliente caiu */ }
  }
}
const emitPresence = (room) => {
  const presence = presenceOf(room);
  emit(room, () => ({ type: 'presence', data: { presence } }));
};


/* ---------------- biblioteca reutilizável (Frente 6) ----------------
   Fica na conta do mestre, fora de qualquer sala: o mesmo mapa,
   token, documento, encontro, objeto, atlas ou caderno pode ser
   reaproveitado em outra mesa. Só o dono lê, altera ou aplica. */
const LIBRARY_KINDS = ['mapa', 'token', 'documento', 'encontro', 'objeto', 'atlas', 'caderno'];
function libraryOf(user) {
  if (!db.libraries || typeof db.libraries !== 'object') db.libraries = {};
  if (!Array.isArray(db.libraries[user.id])) db.libraries[user.id] = [];
  return db.libraries[user.id];
}
function publicLibraryItem(item) {
  return { id: item.id, kind: item.kind, name: item.name, data: item.data,
    createdAt: item.createdAt, updatedAt: item.updatedAt };
}
function validateLibraryInput(body) {
  const kind = String(body.kind || '');
  const name = String(body.name || '').trim().slice(0, 90);
  if (!LIBRARY_KINDS.includes(kind)) throw new Error('Tipo de item da biblioteca inválido.');
  if (!name) throw new Error('Dê um nome ao item da biblioteca.');
  if (!body.data || typeof body.data !== 'object' || Array.isArray(body.data)) {
    throw new Error('O item da biblioteca precisa de dados.');
  }
  if (JSON.stringify(body.data).length > 3 * 1024 * 1024) {
    throw new Error('Item grande demais para a biblioteca (máx. 3 MB).');
  }
  return { kind, name, data: JSON.parse(JSON.stringify(body.data)) };
}
function ensureRoomPlus(room) {
  if (!room.state || typeof room.state !== 'object') room.state = {};
  if (!room.state.plus || typeof room.state.plus !== 'object') room.state.plus = {};
  const plus = room.state.plus;
  if (!Array.isArray(plus.scenarios)) plus.scenarios = [];
  if (!Array.isArray(plus.tokens)) plus.tokens = [];
  if (!plus.immersion || typeof plus.immersion !== 'object') {
    plus.immersion = { timeOfDay: 'tarde', weather: 'nenhum', camera: 'cima', vision: true,
      segments: [], objects: [], documents: [], portals: [], roofAuto: true, revision: 0 };
  }
  for (const k of ['segments', 'objects', 'documents', 'portals']) {
    if (!Array.isArray(plus.immersion[k])) plus.immersion[k] = [];
  }
  if (!plus.prep || typeof plus.prep !== 'object') plus.prep = {};
  for (const k of ['atlas', 'encounters', 'notebook', 'libraryObjects']) {
    if (!Array.isArray(plus.prep[k])) plus.prep[k] = [];
  }
  return plus;
}
function remapAtlas(nodes) {
  const map = new Map();
  const list = Array.isArray(nodes) ? nodes : [];
  for (const n of list) map.set(n.id, 'atlas-' + randomBytes(6).toString('hex'));
  return list.map((n) => ({ ...JSON.parse(JSON.stringify(n)), id: map.get(n.id),
    parentId: n.parentId ? (map.get(n.parentId) || null) : null }));
}
function applyLibraryItem(room, item) {
  const plus = ensureRoomPlus(room);
  const data = JSON.parse(JSON.stringify(item.data || {}));
  if (item.kind === 'mapa') {
    if (data.scenario && typeof data.scenario === 'object') {
      const sc = data.scenario;
      const i = plus.scenarios.findIndex((x) => x && x.id === sc.id);
      if (i >= 0) plus.scenarios[i] = sc; else plus.scenarios.push(sc);
      plus.activeScenarioId = sc.id;
    }
    if (data.map) plus.map = data.map;
    if (data.immersion) plus.immersion = data.immersion;
    if (data.board) plus.board = data.board;
  } else if (item.kind === 'token') {
    const tk = data.token || data;
    tk.id = 'token-' + randomBytes(6).toString('hex');
    plus.tokens.push(tk);
  } else if (item.kind === 'documento') {
    const doc = data.document || data;
    doc.id = 'doc-' + randomBytes(6).toString('hex');
    doc.delivered = false; // reaproveitar nunca entrega sozinho
    plus.immersion.documents.push(doc);
  } else if (item.kind === 'encontro') {
    const enc = data.encounter || data;
    enc.id = 'encontro-' + randomBytes(6).toString('hex');
    plus.prep.encounters.push(enc);
  } else if (item.kind === 'objeto') {
    const obj = data.object || data;
    obj.id = 'objeto-' + randomBytes(6).toString('hex');
    plus.prep.libraryObjects.push(obj);
    if (obj.immersionObject) {
      const io = { ...obj.immersionObject, id: 'objeto-' + randomBytes(6).toString('hex') };
      plus.immersion.objects.push(io);
    }
  } else if (item.kind === 'atlas') {
    plus.prep.atlas.push(...remapAtlas(data.atlas || data.nodes || []));
  } else if (item.kind === 'caderno') {
    const notes = Array.isArray(data.notebook) ? data.notebook : [data.note || data];
    for (const n of notes) {
      if (n && typeof n === 'object') plus.prep.notebook.push({ ...n, id: 'nota-' + randomBytes(6).toString('hex') });
    }
  }
  room.stateRevision += 1;
  room.stateAt = Date.now();
}

/* cadeado com senha da cena: a senha nunca fica no estado público;
   o servidor guarda só scrypt+salt e valida a tentativa. */
const lockAttempts = new Map();
function publicLock(room, lock, session) {
  const unlocked = session.role === 'mestre' || (lock.unlockedBy || []).includes(session.playerId);
  return { id: lock.id, name: lock.name, hint: lock.hint || '', unlocked,
    reward: unlocked ? (lock.reward || '') : '', createdAt: lock.createdAt };
}

/* ---------------- salvamento sem apagar o grupo (Frente 12) ----------------
   O chat vive dentro do estado do mapa (core.log) e só o mestre
   salva o estado inteiro. Se a cópia dele é antiga (ele não aplicou
   os eventos confirmados), salvar apagava as mensagens dos
   jogadores. Correção em duas camadas: o cliente do mestre aplica
   os eventos (src/rede) E o servidor funde, numa gravação com
   revisão antiga, o que já foi confirmado: mensagens do log,
   peças dos jogadores e portas — rolagem oficial nem mora no
   estado (room.rolls), então salvar nunca a apaga. */
function sanitizeIncomingState(state) {
  if (!state || typeof state !== 'object') return state;
  const clone = JSON.parse(JSON.stringify(state));
  // a bandeja do mestre não é gravada no estado compartilhado:
  // histórico/recibo oficiais moram em room.rolls, por pessoa.
  const fakeGm = { role: 'mestre', playerId: '' };
  scrubRollsDeep(fakeGm, clone); // tira roleMode/gmKey em qualquer nível
  if (clone.plus && typeof clone.plus === 'object') {
    delete clone.plus.rolls;
    delete clone.plus.lastReceipt;
    delete clone.plus.simRolls;
    if (Array.isArray(clone.plus.autoLog)) {
      clone.plus.autoLog = clone.plus.autoLog.filter(
        (e) => !/Rolagem\s+#\d+/.test(String((e && e.text) || '')));
    }
  }
  return clone;
}
function mergeConfirmedInto(room, incoming) {
  // só funde quando a base do mestre está atrás do servidor (ou é
  // cliente antigo sem baseRevision): com base atual, a cópia do
  // mestre manda, inclusive apagar mensagem de propósito.
  const preserved = { messages: [], tokens: 0, doors: 0 };
  const current = room.state;
  if (!current || !incoming || typeof incoming !== 'object') return preserved;
  const curCore = current.core;
  const incCore = incoming.core;
  if (curCore && !incCore) {
    incoming.core = curCore; // cópia sem núcleo não apaga o núcleo confirmado
    preserved.messages = Array.isArray(curCore.log) ? curCore.log.slice() : [];
  } else if (curCore && incCore) {
    const curLog = Array.isArray(curCore.log) ? curCore.log : [];
    const incLog = Array.isArray(incCore.log) ? incCore.log : [];
    const incIds = new Set(incLog.map((m) => m && m.id));
    preserved.messages = curLog.filter((m) => m && m.id && !incIds.has(m.id));
    if (preserved.messages.length) {
      incCore.log = incLog.concat(preserved.messages)
        .sort((a, b) => (a.at || 0) - (b.at || 0)).slice(-400);
    }
    // peças dos jogadores: posição/PV/ficha confirmados vencem a cópia velha
    const incScenes = new Map((incCore.scenes || []).filter(Boolean).map((s) => [s.id, s]));
    for (const sc of curCore.scenes || []) {
      const target = sc && incScenes.get(sc.id);
      if (!target) continue;
      const incTokens = new Map((target.tokens || []).filter(Boolean).map((t) => [t.id, t]));
      for (const t of sc.tokens || []) {
        if (!t || !t.ownerId) continue;
        const mine = incTokens.get(t.id);
        if (!mine) continue;
        for (const k of ['x', 'y', 'hp', 'maxHp', 'ownerId', 'sheet', 'name']) {
          if (JSON.stringify(mine[k]) !== JSON.stringify(t[k])) { mine[k] = t[k]; preserved.tokens += 1; }
        }
      }
    }
  }
  // portas: abrir/fechar confirmado não volta atrás por cópia velha
  const curIm = current.plus && current.plus.immersion;
  const incIm = incoming.plus && incoming.plus.immersion;
  if (curIm && incIm && Array.isArray(curIm.segments) && Array.isArray(incIm.segments)) {
    const incSegs = new Map(incIm.segments.filter(Boolean).map((s) => [s.id, s]));
    for (const seg of curIm.segments) {
      const target = seg && incSegs.get(seg.id);
      if (target && target.open !== seg.open) { target.open = seg.open; preserved.doors += 1; }
    }
  }
  return preserved;
}
function stateEventData(room, session, origin, actorId) {
  return {
    type: 'state',
    data: {
      origin: origin || 'state', actorId: actorId || null, role: session.role,
      stateRevision: room.stateRevision, stateAt: room.stateAt,
      confirmedRevision: room.stateRevision, rollsRevision: room.seq || 0,
      state: (session.role === 'mestre' || !room.curtain.hidden)
        ? stateFor(room, session, room.state) : null,
    },
  };
}

/* ---------------- arquivos estáticos (dist/) ---------------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.pdf': 'application/pdf' };
// Frente 11: estáticos em cache de memória com gzip/brotli prontos.
// Antes cada pedido relia o arquivo e comprimia 636 KB de JS de
// novo. A entrada é validada por mtime+tamanho a cada pedido, então
// um build novo aparece sem reiniciar; ETag permite 304.
const staticCache = new Map(); // file -> {mtimeMs,size,type,data,gzip,brotli,etag}
const STATIC_CACHE_MAX = 48 * 1024 * 1024;
let staticCacheBytes = 0;
async function staticEntry(file) {
  const st = await stat(file);
  const hit = staticCache.get(file);
  if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) return hit;
  const data = await readFile(file);
  const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const compressible = /^(text\/|application\/json)/.test(type) && data.length > 1024;
  const entry = {
    mtimeMs: st.mtimeMs, size: st.size, type, data,
    gzip: compressible ? gzipSync(data, { level: 9 }) : null,
    brotli: compressible ? brotliCompressSync(data, { params: {
      [zlibConstants.BROTLI_PARAM_QUALITY]: 5,
      [zlibConstants.BROTLI_PARAM_SIZE_HINT]: data.length,
    } }) : null,
    etag: '"' + st.size.toString(16) + '-' + Math.floor(st.mtimeMs).toString(16) + '"',
  };
  if (hit) staticCacheBytes -= hit.data.length;
  staticCache.set(file, entry);
  staticCacheBytes += data.length;
  while (staticCacheBytes > STATIC_CACHE_MAX && staticCache.size > 1) {
    const oldest = staticCache.keys().next().value;
    staticCacheBytes -= staticCache.get(oldest).data.length;
    staticCache.delete(oldest);
  }
  return entry;
}
// Frente 12: HTML só em rota de página. Antes, qualquer caminho
// desconhecido devolvia o index.html — inclusive /sala/js/*.js,
// resolvido a partir do link /sala/CODIGO — e o navegador recebia
// HTML no lugar do JavaScript, travando em "Abrindo a mesa…".
// Asset inexistente agora é 404 de verdade (nunca HTML).
const PAGE_ROUTE = /^\/(?:index\.html)?$|^\/sala\/[A-Za-z0-9]{4,12}\/?$/;
function absoluteAssetPaths(html) {
  // defesa em profundidade: mesmo um dist antigo, com caminhos
  // relativos, é servido com caminhos a partir da raiz.
  return html.replace(/(\b(?:src|href)\s*=\s*")(?!(?:\/|https?:|data:|#|mailto:))([^"]+)"/g, '$1/$2"');
}
async function serveIndex(req, res) {
  try {
    const entry = await staticEntry(path.join(DIST, 'index.html'));
    const body = Buffer.from(absoluteAssetPaths(entry.data.toString('utf8')), 'utf8');
    const etag = entry.etag.replace(/"$/, '-abs"');
    const headers = { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache',
      ETag: etag, 'Content-Length': body.length };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
    res.writeHead(200, headers);
    return res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('dist/ não encontrado — rode npm run build');
  }
}
async function serveStatic(req, res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); }
  catch { res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('caminho inválido'); }
  if (PAGE_ROUTE.test(rel)) return serveIndex(req, res);
  const file = path.normalize(path.join(DIST, rel));
  if (!file.startsWith(DIST + path.sep)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('não encontrado');
  }
  let entry;
  try {
    const st = await stat(file);
    if (!st.isFile()) throw Object.assign(new Error('não é arquivo'), { code: 'ENOENT' });
    entry = await staticEntry(file);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end('não encontrado');
  }
  if (rel === '/sw.js') {
    res.writeHead(200, { 'Content-Type': entry.type, 'Cache-Control': 'no-cache',
      'Content-Length': entry.data.length });
    return res.end(req.method === 'HEAD' ? undefined : entry.data);
  }
  const headers = {
    'Content-Type': entry.type,
    'Cache-Control': 'public, max-age=86400',
    ETag: entry.etag, Vary: 'Accept-Encoding',
  };
  if (req.headers['if-none-match'] === entry.etag) {
    res.writeHead(304, headers);
    return res.end();
  }
  const accept = req.headers['accept-encoding'] || '';
  let body = entry.data;
  if (entry.brotli && /\bbr\b/.test(accept)) {
    headers['Content-Encoding'] = 'br'; body = entry.brotli;
  } else if (entry.gzip && /\bgzip\b/.test(accept)) {
    headers['Content-Encoding'] = 'gzip'; body = entry.gzip;
  }
  headers['Content-Length'] = body.length;
  res.writeHead(200, headers);
  return res.end(req.method === 'HEAD' ? undefined : body);
}

/* ---------------- API ---------------- */
async function api(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean); // api, rooms, CODE, acao
  if (url.pathname === '/api/health') return send(req, res, 200, { ok: true, service: 'frontiers-vtt', rooms: Object.keys(db.rooms).length, persist: persistStatus() });


  /* ----- contas (Frente 4) ----- */
  if (req.method === 'POST' && url.pathname === '/api/auth/register') {
    const body = await readBody(req);
    const email = cleanEmail(body.email);
    const name = String(body.name || '').trim().slice(0, 60);
    const password = String(body.password || '');
    if (!validEmail(email)) return send(req, res, 400, { error: 'Escreva um e-mail válido.' });
    if (!name) return send(req, res, 400, { error: 'Escreva seu nome.' });
    if (password.length < 8) return send(req, res, 400, { error: 'A senha precisa de pelo menos 8 caracteres.' });
    if (userByEmail(email)) return send(req, res, 409, { error: 'Já existe conta com esse e-mail. Faça login.' });
    const user = { id: 'u-' + randomBytes(8).toString('hex'), name, email,
      avatar: String(body.avatar || '').slice(0, 400000),
      password: hashPassword(password), createdAt: Date.now(), reset: null };
    const recoveryCode = newRecoveryCode(user);
    db.users[user.id] = user;
    const sess = newAuthSession(user, req, body.sessionTtlMs);
    await persistNow();
    return send(req, res, 201, { user: publicUser(user), token: sess.token, expiresAt: sess.expiresAt,
      recoveryCode, recoveryNote: 'Guarde este código de recuperação. Ele só aparece agora e serve para trocar a senha sem e-mail.' },
      { 'Set-Cookie': sess.cookie });
  }
  if (req.method === 'POST' && url.pathname === '/api/auth/login') {
    const body = await readBody(req);
    const email = cleanEmail(body.email);
    const key = email + '|' + (req.socket.remoteAddress || '');
    const att = loginAttempts.get(key);
    if (att && att.until > Date.now() && att.count >= LOGIN_MAX) {
      return send(req, res, 429, { error: 'Muitas tentativas. Espere alguns minutos e tente de novo.' });
    }
    const user = userByEmail(email);
    if (!user || !verifyPassword(body.password || '', user.password)) {
      const now = Date.now();
      const rec = att && att.until > now ? att : { count: 0, until: now + 10 * 60 * 1000 };
      rec.count += 1; rec.until = now + 10 * 60 * 1000;
      loginAttempts.set(key, rec);
      return send(req, res, 401, { error: 'E-mail ou senha incorretos.' });
    }
    loginAttempts.delete(key);
    const sess = newAuthSession(user, req, body.sessionTtlMs);
    await persistNow();
    return send(req, res, 200, { user: publicUser(user), token: sess.token, expiresAt: sess.expiresAt },
      { 'Set-Cookie': sess.cookie });
  }
  if (req.method === 'POST' && url.pathname === '/api/auth/logout') {
    const body = await readBody(req).catch(() => ({}));
    const tok = accountTokenOf(req, body);
    if (tok) delete db.authSessions[sha(tok)];
    await persistNow();
    return send(req, res, 200, { ok: true },
      { 'Set-Cookie': 'frontiers_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0' });
  }
  if (req.method === 'GET' && url.pathname === '/api/auth/me') {
    const user = accountOf(req);
    if (!user) return send(req, res, 401, { error: 'Sessão expirada. Faça login de novo.' });
    return send(req, res, 200, { user: publicUser(user) });
  }
  if (req.method === 'PUT' && url.pathname === '/api/auth/profile') {
    const body = await readBody(req);
    const user = accountOf(req, body);
    if (!user) return send(req, res, 401, { error: 'Sessão expirada. Faça login de novo.' });
    if (body.name !== undefined) {
      const name = String(body.name).trim().slice(0, 60);
      if (!name) return send(req, res, 400, { error: 'O nome não pode ficar vazio.' });
      user.name = name;
    }
    if (body.avatar !== undefined) user.avatar = String(body.avatar || '').slice(0, 400000);
    // nome/foto novos aparecem nas mesas em que a pessoa é membro
    for (const room of Object.values(db.rooms)) {
      const m = room.members && room.members[user.id];
      if (m) { m.name = user.name; m.avatar = user.avatar; }
    }
    await persistNow();
    return send(req, res, 200, { user: publicUser(user) });
  }
  if (req.method === 'POST' && url.pathname === '/api/auth/forgot') {
    const body = await readBody(req);
    const user = userByEmail(cleanEmail(body.email));
    // resposta igual exista ou não a conta, para não revelar e-mails
    const out = { ok: true, message: 'Se esse e-mail tiver conta, um código de recuperação foi gerado. Ele vale por 30 minutos.' };
    if (user) {
      const code = issueResetCode(user);
      await persistNow();
      out.delivered = await deliverResetCode(user, code);
      if (!out.delivered) out.message += ' Sem e-mail configurado no servidor, peça o código ao dono da sua mesa ou use seu código de recuperação pessoal.';
      if (process.env.EXPOSE_RESET_CODE === '1') out.devCode = code; // só ambiente de teste/local
    }
    return send(req, res, 200, out);
  }
  if (req.method === 'POST' && url.pathname === '/api/auth/reset') {
    const body = await readBody(req);
    const user = userByEmail(cleanEmail(body.email));
    const code = String(body.code || '').trim().toUpperCase();
    const password = String(body.password || '');
    if (!user || !code) return send(req, res, 400, { error: 'Código inválido ou expirado.' });
    if (password.length < 8) return send(req, res, 400, { error: 'A nova senha precisa de pelo menos 8 caracteres.' });
    let ok = false;
    if (user.reset && user.reset.expiresAt > Date.now() && user.reset.attempts < 5) {
      ok = sha(code) === user.reset.hash;
      if (!ok) { user.reset.attempts += 1; persist(); }
    }
    if (!ok && user.recoveryHash) ok = sha(code) === user.recoveryHash;
    if (!ok) return send(req, res, 400, { error: 'Código inválido ou expirado.' });
    user.password = hashPassword(password);
    user.reset = null;
    const recoveryCode = newRecoveryCode(user);
    for (const [h, sess] of Object.entries(db.authSessions)) {
      if (sess.userId === user.id) delete db.authSessions[h];
    }
    const sess = newAuthSession(user, req);
    await persistNow();
    return send(req, res, 200, { user: publicUser(user), token: sess.token, expiresAt: sess.expiresAt,
      recoveryCode, recoveryNote: 'Novo código de recuperação. Guarde: ele só aparece agora.' },
      { 'Set-Cookie': sess.cookie });
  }
  if (req.method === 'GET' && url.pathname === '/api/me/rooms') {
    const user = accountOf(req);
    if (!user) return send(req, res, 401, { error: 'Sessão expirada. Faça login de novo.' });
    const mine = Object.values(db.rooms)
      .filter((room) => memberRole(room, user))
      .map((room) => roomSummary(room, user))
      .sort((a, b) => (b.stateAt || b.createdAt) - (a.stateAt || a.createdAt));
    return send(req, res, 200, { rooms: mine });
  }

  if (url.pathname === '/api/me/library' && (req.method === 'GET' || req.method === 'POST')) {
    const user = accountOf(req);
    if (!user) return send(req, res, 401, { error: 'Faça login para usar sua biblioteca.' });
    if (req.method === 'GET') return send(req, res, 200, { items: libraryOf(user).map(publicLibraryItem) });
    const body = await readBody(req);
    let input;
    try { input = validateLibraryInput(body); } catch (e) { return send(req, res, 400, { error: e.message }); }
    const item = { id: 'bib-' + randomBytes(8).toString('hex'), ...input,
      createdAt: Date.now(), updatedAt: Date.now() };
    libraryOf(user).push(item);
    await persistNow();
    return send(req, res, 201, { item: publicLibraryItem(item) });
  }
  if (parts[0] === 'api' && parts[1] === 'me' && parts[2] === 'library' && parts[3] &&
      (req.method === 'PUT' || req.method === 'DELETE')) {
    const body = req.method === 'PUT' ? await readBody(req) : {};
    const user = accountOf(req, body);
    if (!user) return send(req, res, 401, { error: 'Faça login para usar sua biblioteca.' });
    const list = libraryOf(user);
    const idx = list.findIndex((x) => x.id === parts[3]);
    if (idx < 0) return send(req, res, 404, { error: 'Item da biblioteca não encontrado.' });
    if (req.method === 'DELETE') {
      list.splice(idx, 1);
      await persistNow();
      return send(req, res, 200, { ok: true });
    }
    let input;
    try { input = validateLibraryInput({ ...list[idx], ...body }); } catch (e) { return send(req, res, 400, { error: e.message }); }
    list[idx] = { ...list[idx], ...input, updatedAt: Date.now() };
    await persistNow();
    return send(req, res, 200, { item: publicLibraryItem(list[idx]) });
  }

  if (parts[0] === 'api' && parts[1] === 'invites' && parts[2]) {
    const invite = db.invites[sha(parts[2])];
    if (!invite || invite.expiresAt <= Date.now() || invite.uses >= invite.maxUses) {
      return send(req, res, 404, { error: 'Convite inválido, expirado ou já usado.' });
    }
    const room = db.rooms[invite.roomCode];
    if (!room) return send(req, res, 404, { error: 'A mesa desse convite não existe mais.' });
    if (req.method === 'GET' && !parts[3]) {
      return send(req, res, 200, { roomCode: room.code, roomName: room.name, role: invite.role, expiresAt: invite.expiresAt });
    }
    if (req.method === 'POST' && parts[3] === 'accept') {
      const body = await readBody(req);
      const user = accountOf(req, body);
      if (!user) return send(req, res, 401, { error: 'Faça login para aceitar o convite.' });
      room.members = room.members || {};
      if (room.ownerId !== user.id) {
        room.members[user.id] = { role: invite.role, name: user.name, email: user.email,
          avatar: user.avatar || '', joinedAt: Date.now() };
      }
      invite.uses += 1;
      await persistNow();
      return send(req, res, 200, { room: roomSummary(room, user), role: memberRole(room, user) });
    }
    return send(req, res, 404, { error: 'ação não encontrada' });
  }

  // Frente 9: lista pública de mesas abertas. Só nome, descrição,
  // quantas pessoas e vagas — estado, segredo e preparação nunca saem.
  if (req.method === 'GET' && url.pathname === '/api/public-rooms') {
    const rooms = Object.values(db.rooms)
      .filter((room) => room.publicOpen)
      .map((room) => ({ code: room.code, name: room.name, link: `/sala/${room.code}`,
        ...publicInfo(room), curtainHidden: !!room.curtain.hidden, createdAt: room.createdAt }))
      .sort((a, b) => b.createdAt - a.createdAt);
    return send(req, res, 200, { rooms });
  }

  if (req.method === 'POST' && url.pathname === '/api/rooms') {
    const body = await readBody(req);
    const wanted = cleanCode(body.code);
    if (wanted && db.rooms[wanted]) return send(req, res, 409, { error: 'Esse código já existe. Escolha outro ou entre na sala.' });
    const code = wanted || newCode();
    const gmKey = token();
    const owner = accountOf(req, body);
    const room = {
      code, name: String(body.name || 'Mesa Frontiers').slice(0, 80),
      gmKeyHash: sha(gmKey), createdAt: Date.now(),
      ownerId: owner ? owner.id : null,
      members: owner ? { [owner.id]: { role: 'mestre', name: owner.name, email: owner.email, avatar: owner.avatar || '', joinedAt: Date.now() } } : {},
      // privada por padrão: só entra quem tem código/convite, até o
      // mestre abrir para o público (Frente 9)
      publicOpen: body.publicOpen === true,
      publicMax: Math.max(1, Math.min(50, Number(body.publicMax || 6))),
      publicDescription: String(body.publicDescription || '').slice(0, 240),
      bannedIds: [],
      curtain: { hidden: false, at: 0, revision: 0 },
      state: null, stateRevision: 0, stateAt: 0, rolls: [], seq: 0, sessions: {},
    };
    db.rooms[code] = room;
    await persistNow();
    return send(req, res, 201, { code, name: room.name, gmKey, link: `/sala/${code}`, owner: owner ? publicUser(owner) : null });
  }

  if (parts[0] !== 'api' || parts[1] !== 'rooms' || !parts[2]) return send(req, res, 404, { error: 'rota não encontrada' });
  const room = roomOf(parts[2]);
  if (!room) return send(req, res, 404, { error: 'Sala não encontrada. Confira o código.' });
  const action = parts[3] || '';


  if (req.method === 'POST' && action === 'library' && parts[4] && parts[5] === 'apply') {
    const body = await readBody(req).catch(() => ({}));
    const account = accountOf(req, body);
    if (!account) return send(req, res, 401, { error: 'Faça login para reaproveitar sua biblioteca.' });
    if (memberRole(room, account) !== 'mestre') {
      return send(req, res, 403, { error: 'Só o mestre aplica itens da biblioteca nesta mesa.' });
    }
    const item = libraryOf(account).find((x) => x.id === parts[4]);
    if (!item) return send(req, res, 404, { error: 'Item da biblioteca não encontrado.' });
    applyLibraryItem(room, item);
    await persistNow();
    emit(room, (s) => stateEventData(room, s, 'library', null));
    return send(req, res, 200, { ok: true, item: { id: item.id, kind: item.kind, name: item.name },
      stateRevision: room.stateRevision, confirmedRevision: room.stateRevision });
  }

  if (req.method === 'POST' && action === 'join') {
    const body = await readBody(req);
    const account = accountOf(req, body);
    const name = String((account && account.name) || body.name || 'Jogador').slice(0, 40);
    const playerId = account ? 'user-' + account.id
      : String(body.playerId || ('jogador-' + randomBytes(6).toString('hex'))).slice(0, 80);
    const keyGm = !!body.gmKey && sha(body.gmKey) === room.gmKeyHash;
    if (body.gmKey && !keyGm) return send(req, res, 403, { error: 'Chave do mestre incorreta.' });
    const member = memberRole(room, account);
    const banned = (room.bannedIds || []).includes(playerId)
      || (account && (room.bannedIds || []).includes('user-' + account.id));
    if (banned && !keyGm && member !== 'mestre') {
      return send(req, res, 403, { error: 'Você foi removido desta mesa pelo mestre.' });
    }
    // papel: chave antiga ou conta dona/membro manda; código puro continua
    // entrando como jogador (migração suave das salas da Frente 2).
    // Pela lista pública (Frente 9), quem não é membro entra como
    // jogador ou espectador, se a mesa estiver aberta e houver vaga.
    let role = keyGm ? 'mestre' : (member || 'jogador');
    let viaPublic = false;
    if (body.public && !keyGm && !member) {
      if (!room.publicOpen) return send(req, res, 403, { error: 'Esta mesa não está aberta ao público.' });
      role = body.role === 'espectador' ? 'espectador' : 'jogador';
      const already = Object.values(room.sessions).some((s) => s.public && s.playerId === playerId);
      if (!already && publicEntrants(room) >= publicInfo(room).maxPlayers) {
        return send(req, res, 403, { error: 'Mesa pública lotada. Tente outra ou espere uma vaga.' });
      }
      viaPublic = true;
    }
    // reconectar substitui a sessão anterior da mesma pessoa
    for (const [h, s] of Object.entries(room.sessions)) {
      if (s.playerId === playerId && s.role !== 'mestre') delete room.sessions[h];
    }
    const tok = token();
    room.sessions[sha(tok)] = { playerId, name, role, userId: account ? account.id : null, public: viaPublic, at: Date.now() };
    persist();
    return send(req, res, 200, { token: tok, role, view: viewFor(room, room.sessions[sha(tok)]) });
  }


  /* ----- gestão da mesa: vincular, convidar, membros (Frente 4) ----- */
  const roomTokEarly = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const earlySession = sessionOf(room, roomTokEarly);
  const isRoomGm = (account) => memberRole(room, account) === 'mestre'
    || (earlySession && earlySession.role === 'mestre');

  if (req.method === 'POST' && action === 'claim') {
    // sala antiga (código + chave) passa a ser da conta, sem perder nada
    const body = await readBody(req);
    const account = accountOf(req, body);
    if (!account) return send(req, res, 401, { error: 'Faça login para vincular a mesa à sua conta.' });
    if (!body.gmKey || sha(body.gmKey) !== room.gmKeyHash) {
      return send(req, res, 403, { error: 'Chave do mestre incorreta.' });
    }
    if (room.ownerId && room.ownerId !== account.id) {
      return send(req, res, 403, { error: 'Essa mesa já está vinculada a outra conta.' });
    }
    room.ownerId = account.id;
    room.members = room.members || {};
    room.members[account.id] = { role: 'mestre', name: account.name, email: account.email,
      avatar: account.avatar || '', joinedAt: Date.now() };
    await persistNow();
    return send(req, res, 200, { room: roomSummary(room, account) });
  }

  if (action === 'invites' && req.method === 'POST' && !parts[4]) {
    const body = await readBody(req);
    const account = accountOf(req, body);
    if (!isRoomGm(account)) return send(req, res, 403, { error: 'Só o mestre convida para a mesa.' });
    const role = ROLES.includes(body.role) ? body.role : 'jogador';
    const days = Math.max(1, Math.min(90, Number(body.expiresDays || 14)));
    const inviteToken = randomBytes(24).toString('base64url');
    db.invites[sha(inviteToken)] = { roomCode: room.code, role,
      createdBy: account ? account.id : null, createdAt: Date.now(),
      expiresAt: Date.now() + days * 24 * 3600 * 1000,
      maxUses: Math.max(1, Math.min(50, Number(body.maxUses || 1))), uses: 0 };
    await persistNow();
    return send(req, res, 201, { inviteToken, role, roomCode: room.code,
      link: `/sala/${room.code}?convite=${inviteToken}`,
      expiresAt: db.invites[sha(inviteToken)].expiresAt });
  }
  if (action === 'invites' && req.method === 'GET') {
    const account = accountOf(req);
    if (!isRoomGm(account)) return send(req, res, 403, { error: 'Só o mestre vê os convites.' });
    const list = Object.entries(db.invites)
      .filter(([, inv]) => inv.roomCode === room.code)
      .map(([hash, inv]) => ({ id: hash.slice(0, 12), role: inv.role, uses: inv.uses,
        maxUses: inv.maxUses, expiresAt: inv.expiresAt, expired: inv.expiresAt <= Date.now() }));
    return send(req, res, 200, { invites: list });
  }
  if (action === 'invites' && req.method === 'DELETE' && parts[4]) {
    const account = accountOf(req);
    if (!isRoomGm(account)) return send(req, res, 403, { error: 'Só o mestre revoga convites.' });
    const hash = Object.keys(db.invites).find((h) => h.startsWith(parts[4])
      && db.invites[h].roomCode === room.code);
    if (!hash) return send(req, res, 404, { error: 'Convite não encontrado.' });
    delete db.invites[hash];
    await persistNow();
    return send(req, res, 200, { ok: true });
  }

  if (action === 'members' && req.method === 'GET' && !parts[4]) {
    const account = accountOf(req);
    if (!isRoomGm(account)) return send(req, res, 403, { error: 'Só o mestre vê os membros.' });
    const members = Object.entries(room.members || {}).map(([userId, m]) => ({
      userId, role: m.role, name: m.name, email: m.email, avatar: m.avatar || '',
      joinedAt: m.joinedAt, owner: room.ownerId === userId }));
    return send(req, res, 200, { members, ownerId: room.ownerId || null });
  }
  if (action === 'members' && parts[4] && (req.method === 'PUT' || req.method === 'DELETE')) {
    const body = req.method === 'PUT' ? await readBody(req) : {};
    const account = accountOf(req, body);
    if (!isRoomGm(account)) return send(req, res, 403, { error: 'Só o mestre gerencia membros.' });
    const targetId = parts[4];
    if (room.ownerId === targetId) return send(req, res, 403, { error: 'O dono da mesa não pode ser removido nem rebaixado.' });
    if (!room.members || !room.members[targetId]) return send(req, res, 404, { error: 'Membro não encontrado.' });
    if (req.method === 'DELETE') {
      delete room.members[targetId];
      for (const [h, sess] of Object.entries(room.sessions)) {
        if (sess.userId === targetId) delete room.sessions[h];
      }
      await persistNow();
      return send(req, res, 200, { ok: true });
    }
    if (!ROLES.includes(body.role)) return send(req, res, 400, { error: 'Papel inválido.' });
    room.members[targetId].role = body.role;
    for (const sess of Object.values(room.sessions)) {
      if (sess.userId === targetId) sess.role = body.role;
    }
    await persistNow();
    return send(req, res, 200, { ok: true, role: body.role });
  }
  if (action === 'members' && parts[4] && parts[5] === 'reset-code' && req.method === 'POST') {
    // alternativa sem e-mail: o dono da mesa gera o código e entrega
    // pessoalmente ao amigo (vale 30 minutos, uso único)
    const body = await readBody(req).catch(() => ({}));
    const account = accountOf(req, body);
    if (!isRoomGm(account)) return send(req, res, 403, { error: 'Só o mestre gera código de recuperação.' });
    const target = db.users[parts[4]];
    if (!target || !room.members || !room.members[target.id]) {
      return send(req, res, 404, { error: 'Membro não encontrado.' });
    }
    const code = issueResetCode(target);
    await persistNow();
    return send(req, res, 200, { code, expiresInMinutes: 30,
      note: 'Entregue este código pessoalmente. Ele vale 30 minutos e só pode ser usado uma vez.' });
  }

  /* ----- mesas públicas: abrir/fechar e expulsar (Frente 9) ----- */
  if (action === 'public' && req.method === 'PUT') {
    const body = await readBody(req);
    const account = accountOf(req, body);
    const keyGm = !!body.gmKey && sha(body.gmKey) === room.gmKeyHash;
    if (!isRoomGm(account) && !keyGm) return send(req, res, 403, { error: 'Só o mestre abre ou fecha a mesa para o público.' });
    if (body.maxPlayers !== undefined) {
      room.publicMax = Math.max(1, Math.min(50, Number(body.maxPlayers) || 6));
    }
    if (body.description !== undefined) {
      room.publicDescription = String(body.description || '').slice(0, 240);
    }
    const wasOpen = !!room.publicOpen;
    room.publicOpen = !!body.open;
    if (wasOpen && !room.publicOpen) {
      // fechar tira quem entrou pelo público (membros e código ficam)
      const kicked = new Set();
      for (const [h, s] of Object.entries(room.sessions)) {
        if (s.public) { kicked.add(s.playerId); delete room.sessions[h]; }
      }
      const set = listeners.get(room.code) || new Set();
      for (const l of [...set]) {
        if (kicked.has(l.session.playerId)) {
          try { l.res.write(`event: kicked\ndata: ${JSON.stringify({ reason: 'O mestre fechou a mesa para o público.' })}\n\n`); } catch { /* caiu */ }
        }
      }
    }
    await persistNow();
    emitPresence(room);
    return send(req, res, 200, { public: publicInfo(room) });
  }
  if (action === 'kick' && req.method === 'POST') {
    const body = await readBody(req);
    const account = accountOf(req, body);
    const keyGm = !!body.gmKey && sha(body.gmKey) === room.gmKeyHash;
    if (!isRoomGm(account) && !keyGm) return send(req, res, 403, { error: 'Só o mestre expulsa da mesa.' });
    const targetId = String(body.playerId || '');
    if (!targetId) return send(req, res, 400, { error: 'Quem deve sair da mesa?' });
    const targets = Object.entries(room.sessions).filter(([, s]) => s.playerId === targetId);
    if (targets.some(([, s]) => s.role === 'mestre')) {
      return send(req, res, 403, { error: 'O mestre não pode ser expulso da própria mesa.' });
    }
    if (account && targetId === 'user-' + account.id) {
      return send(req, res, 403, { error: 'Você não pode se expulsar da mesa.' });
    }
    room.bannedIds = room.bannedIds || [];
    if (!room.bannedIds.includes(targetId)) room.bannedIds.push(targetId);
    for (const [h] of targets) delete room.sessions[h];
    const set = listeners.get(room.code) || new Set();
    for (const l of [...set]) {
      if (l.session.playerId === targetId) {
        try { l.res.write(`event: kicked\ndata: ${JSON.stringify({ reason: 'O mestre removeu você desta mesa.' })}\n\n`); } catch { /* caiu */ }
      }
    }
    await persistNow();
    emitPresence(room);
    return send(req, res, 200, { ok: true, kicked: targetId });
  }

  const tok = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || url.searchParams.get('token') || '';
  const session = sessionOf(room, tok);
  if (!session) return send(req, res, 401, { error: 'Sessão inválida. Entre na sala de novo.' });


  if (action === 'locks' && req.method === 'GET' && !parts[4]) {
    const locks = Object.values(room.locks || {}).map((lock) => publicLock(room, lock, session));
    return send(req, res, 200, { locks });
  }
  if (action === 'locks' && req.method === 'POST' && !parts[4]) {
    if (session.role !== 'mestre') return send(req, res, 403, { error: 'Só o mestre cria cadeado na cena.' });
    const body = await readBody(req);
    const name = String(body.name || 'Cadeado').trim().slice(0, 70);
    const password = String(body.password || '');
    if (password.length < 3) return send(req, res, 400, { error: 'A senha do cadeado precisa de pelo menos 3 caracteres.' });
    room.locks = room.locks || {};
    const lock = { id: 'cadeado-' + randomBytes(6).toString('hex'), name,
      hint: String(body.hint || '').slice(0, 160), reward: String(body.reward || '').slice(0, 1000),
      password: hashPassword(password), unlockedBy: [], createdAt: Date.now() };
    room.locks[lock.id] = lock;
    await persistNow();
    return send(req, res, 201, { lock: publicLock(room, lock, session) });
  }
  if (action === 'locks' && parts[4] && parts[5] === 'attempt' && req.method === 'POST') {
    if (session.role === 'espectador') return send(req, res, 403, { error: 'Espectador assiste, mas não tenta o cadeado.' });
    if (room.curtain.hidden && session.role !== 'mestre') return send(req, res, 403, { error: 'O tabuleiro está oculto.' });
    const lock = room.locks && room.locks[parts[4]];
    if (!lock) return send(req, res, 404, { error: 'Cadeado não encontrado.' });
    const key = room.code + '|' + lock.id + '|' + session.playerId;
    const att = lockAttempts.get(key);
    if (att && att.until > Date.now() && att.count >= 8) {
      return send(req, res, 429, { error: 'Muitas tentativas neste cadeado. Espere alguns minutos.' });
    }
    const body = await readBody(req);
    if (!verifyPassword(String(body.password || ''), lock.password)) {
      const now = Date.now();
      const rec = att && att.until > now ? att : { count: 0, until: now + 10 * 60 * 1000 };
      rec.count += 1; rec.until = now + 10 * 60 * 1000;
      lockAttempts.set(key, rec);
      return send(req, res, 403, { error: 'Senha errada. O cadeado continua fechado.', attemptsLeft: Math.max(0, 8 - rec.count) });
    }
    lockAttempts.delete(key);
    lock.unlockedBy = lock.unlockedBy || [];
    if (!lock.unlockedBy.includes(session.playerId)) lock.unlockedBy.push(session.playerId);
    await persistNow();
    return send(req, res, 200, { ok: true, lock: publicLock(room, lock, session) });
  }
  if (action === 'locks' && parts[4] && req.method === 'DELETE') {
    if (session.role !== 'mestre') return send(req, res, 403, { error: 'Só o mestre remove o cadeado.' });
    if (!room.locks || !room.locks[parts[4]]) return send(req, res, 404, { error: 'Cadeado não encontrado.' });
    delete room.locks[parts[4]];
    await persistNow();
    return send(req, res, 200, { ok: true });
  }

  // Frente 7: ações do jogador no núcleo, validadas no servidor
  // (mover/reivindicar a própria peça, PV, ficha, chat, ping).
  if (req.method === 'POST' && action === 'core-action') {
    if (session.role === 'espectador') return send(req, res, 403, { error: 'Espectador assiste, mas não mexe na mesa.' });
    const body = await readBody(req);
    const act = body.action || {};
    // reação e desconforto não mostram a cena: funcionam até com a
    // cortina fechada, enquanto o mestre prepara a próxima sala.
    const curtainOk = act.type === 'relay' && (act.kind === 'emote' || act.kind === 'discomfort');
    if (room.curtain.hidden && session.role !== 'mestre' && !curtainOk) return send(req, res, 403, { error: 'O tabuleiro está oculto.' });
    const core = room.state && room.state.core;
    if (!core && act.type !== 'relay') return send(req, res, 409, { error: 'A mesa ainda não foi salva pelo mestre.' });
    const fr = (core && core.frontiers) || {};
    const sc = core ? ((core.scenes || []).find((x) => x && x.id === fr.liveSceneId) || (core.scenes || [])[0]) : null;
    if (!sc && act.type !== 'relay') return send(req, res, 409, { error: 'Sem cena ao vivo.' });
    const t = (sc && act.tokenId) ? (sc.tokens || []).find((x) => x && x.id === act.tokenId) : null;
    let ok = false;
    if (act.type === 'ping') ok = true;
    else if (act.type === 'chat' && act.message) {
      core.log = Array.isArray(core.log) ? core.log : [];
      // idempotente: repetir o envio (ex.: após erro de gravação)
      // não duplica a mensagem; o id do cliente é a chave.
      const msgId = String(act.message.id || '').slice(0, 80)
        || ('msg-' + randomBytes(6).toString('hex'));
      if (!core.log.some((m) => m && m.id === msgId)) {
        core.log.push({ id: msgId, kind: 'chat',
          author: session.name, authorId: session.playerId, at: Date.now(),
          text: String(act.message.text || '').slice(0, 500),
          visibility: act.message.visibility === 'mestre' ? 'mestre' : 'publica' });
        core.log = core.log.slice(-400);
      }
      ok = true;
    } else if (t && !t.hidden && act.type === 'claim' && t.claimable && !t.ownerId) {
      t.ownerId = session.playerId; ok = true;
    } else if (t && !t.hidden && t.ownerId === session.playerId) {
      if (act.type === 'move') {
        t.x = Math.max(0, Math.min((sc.cols || 16) - (t.size || 1), Number(act.x) || t.x));
        t.y = Math.max(0, Math.min((sc.rows || 10) - (t.size || 1), Number(act.y) || t.y));
        ok = true;
      } else if (act.type === 'hp') {
        t.hp = Math.max(0, Math.min(t.maxHp || 999, Number(act.hp) || 0)); ok = true;
      } else if (act.type === 'sheet') {
        if (act.name) t.name = String(act.name).slice(0, 60);
        if (act.sheet && typeof act.sheet === 'object') t.sheet = act.sheet;
        if (typeof act.hp === 'number') t.hp = Math.max(0, act.hp);
        if (typeof act.maxHp === 'number') t.maxHp = Math.max(0, act.maxHp);
        ok = true;
      }
    }
    else if (act.type === 'place' && act.token && typeof act.token === 'object') {
      // Frente 12: jogador coloca a própria foto na cena ao vivo.
      // Mesma regra do cliente (fxSanitizePlacedPiece): dono é a
      // sessão, nunca oculto, posição na grade, imagem limitada,
      // id de peça oculta ou de outro dono é recusado.
      const tk = act.token;
      const id = String(tk.id || '').slice(0, 80);
      const img = String(tk.img || tk.image || '');
      const imgOk = (img.startsWith('data:image/') && img.length <= 2_500_000)
        || /^\/?assets\/[\w./-]+$/.test(img);
      sc.tokens = Array.isArray(sc.tokens) ? sc.tokens : [];
      const existing = id ? sc.tokens.find((x) => x && x.id === id) : null;
      if (id && imgOk && (!existing || (existing.ownerId === session.playerId && !existing.hidden))) {
        const size = Math.max(1, Math.min(4, Number(tk.size) || 1));
        const piece = {
          id, name: String(tk.name || session.name || 'Personagem').slice(0, 60),
          img, image: img, ownerId: session.playerId, hidden: false,
          x: Math.max(0, Math.min((sc.cols || 16) - size, Number(tk.x) || 0)),
          y: Math.max(0, Math.min((sc.rows || 10) - size, Number(tk.y) || 0)),
          size,
          hp: Math.max(0, Number(tk.hp) || 0),
          maxHp: Math.max(0, Math.min(9999, Number(tk.maxHp) || 0)),
          kind: ['heroi', 'npc', 'objeto'].includes(tk.kind) ? tk.kind : 'npc',
          color: String(tk.color || '#c47b3a').slice(0, 32), icon: 'user',
          locked: false, conditions: [], notes: '', sheet: null,
          claimable: false, characterId: '',
        };
        if (existing) Object.assign(existing, piece); else sc.tokens.push(piece);
        ok = true;
      }
    }
    else if (act.type === 'tracker' && act.tracker && act.tracker.id) {
      // Frente 13: contador/recurso compartilhado na nuvem. Só o
      // dono ou quem pode editar pelo grupo mexe; valor preso entre
      // min/max (salvo allowOverflow) e registro de quem alterou.
      const plus = room.state.plus || (room.state.plus = {});
      plus.trackers = Array.isArray(plus.trackers) ? plus.trackers : [];
      const incoming = act.tracker;
      const existing = plus.trackers.find((x) => x && x.id === incoming.id);
      if (existing) {
        if (existing.ownerId === session.playerId || existing.editableBy === 'grupo' || session.role === 'mestre') {
          const from = existing.value;
          const keepOwner = { ownerId: existing.ownerId, ownerName: existing.ownerName };
          Object.assign(existing, incoming, keepOwner);
          let v = Number(existing.value);
          if (!Number.isFinite(v)) v = from;
          const min = Number(existing.min) || 0;
          const max = Number(existing.max);
          if (!existing.allowOverflow && Number.isFinite(max)) v = Math.min(max, v);
          existing.value = Math.max(min, v);
          existing.log = (Array.isArray(existing.log) ? existing.log : [])
            .concat([{ who: session.name, from, to: existing.value, at: Date.now() }]).slice(-30);
          ok = true;
        }
      } else if (incoming.visibility && incoming.visibility !== 'privado') {
        // primeira publicação de um tracker compartilhado do jogador
        const t2 = { ...incoming, ownerId: session.playerId, ownerName: session.name };
        plus.trackers.push(t2);
        ok = true;
      }
    }
    else if (act.type === 'relay' && act.kind) {
      // Frente 13: ferramentas sociais que só andavam no aparelho do
      // mestre (PeerJS) ganham caminho na nuvem, com destinatário
      // validado aqui: reação p/ a mesa, sussurro p/ a pessoa (o
      // mestre lê, declarado na tela), desconforto/reroll só p/ o
      // mestre, sugestão só do mestre p/ a mesa, trecho de nota p/
      // quem foi indicado (ou grupo).
      const kind = String(act.kind);
      const payload = (act.payload && typeof act.payload === 'object') ? act.payload : {};
      const EMOTES_OK = ['✦', '♥', '⚔', '☠', '?', '!', '♪', '☾'];
      let deliver = null; // (sessão) => bool
      let clean = {};
      if (kind === 'emote' && EMOTES_OK.includes(String(payload.symbol || ''))) {
        clean = { symbol: String(payload.symbol), label: String(payload.label || '').slice(0, 40) };
        deliver = (s2) => s2.playerId !== session.playerId;
      } else if (kind === 'whisper' && payload.toId && String(payload.text || '').trim()) {
        clean = { id: String(payload.id || '').slice(0, 80) || ('sussurro-' + randomBytes(6).toString('hex')),
          toId: String(payload.toId).slice(0, 80), text: String(payload.text).slice(0, 500) };
        deliver = (s2) => s2.playerId === clean.toId || s2.role === 'mestre';
      } else if (kind === 'discomfort' && session.role !== 'mestre') {
        deliver = (s2) => s2.role === 'mestre';
      } else if (kind === 'reroll-ask' && session.role !== 'mestre') {
        clean = { recordId: String(payload.recordId || '').slice(0, 20), reason: String(payload.reason || '').slice(0, 200) };
        deliver = (s2) => s2.role === 'mestre';
      } else if (kind === 'suggest' && session.role === 'mestre' && payload.type) {
        clean = { type: String(payload.type).slice(0, 40), title: String(payload.title || 'Painel sugerido').slice(0, 80) };
        deliver = (s2) => s2.playerId !== session.playerId && s2.role !== 'espectador';
      } else if (kind === 'note-share' && payload.share && typeof payload.share === 'object') {
        const sh = payload.share;
        clean = { share: { id: String(sh.id || '').slice(0, 80) || ('nota-' + randomBytes(6).toString('hex')),
          title: String(sh.title || 'Nota compartilhada').slice(0, 120),
          text: String(sh.text || '').slice(0, 8000),
          toName: String(sh.toName || '').slice(0, 60), fromName: session.name } };
        deliver = (s2) => !clean.share.toName ||
          s2.name.toLowerCase() === clean.share.toName.toLowerCase() || s2.role === 'mestre';
      }
      if (!deliver) return send(req, res, 403, { error: 'Ferramenta não permitida para o seu papel.' });
      emit(room, (s2) => deliver(s2)
        ? { type: 'relay', data: { kind, fromId: session.playerId, fromName: session.name, payload: clean } }
        : null);
      return send(req, res, 200, { ok: true });
    }
    if (!ok) return send(req, res, 403, { error: 'Ação não permitida para a sua peça.' });
    room.stateRevision += 1;
    room.stateAt = Date.now();
    await persistNow();
    // o mestre também recebe (origin core-action): o cliente dele
    // aplica chat/peças confirmados em vez de salvar cópia velha.
    emit(room, (s2) => stateEventData(room, s2, 'core-action', session.playerId));
    return send(req, res, 200, { ok: true, stateRevision: room.stateRevision,
      confirmedRevision: room.stateRevision });
  }

  if (req.method === 'GET' && action === 'state') return send(req, res, 200, viewFor(room, session));

  if (req.method === 'PUT' && action === 'state') {
    if (session.role !== 'mestre') return send(req, res, 403, { error: 'Só o mestre salva a campanha na nuvem.' });
    const body = await readBody(req);
    if (body.state === undefined) return send(req, res, 400, { error: 'state ausente' });
    const incoming = sanitizeIncomingState(body.state);
    const baseRevision = Number(body.baseRevision);
    const stale = !Number.isFinite(baseRevision) || baseRevision < room.stateRevision;
    // gravação com revisão antiga não apaga o que o grupo já
    // confirmou (chat, peças, portas): funde e devolve o que foi
    // preservado p/ o mestre aplicar na tela dele.
    const preserved = stale ? mergeConfirmedInto(room, incoming)
      : { messages: [], tokens: 0, doors: 0 };
    room.state = incoming;
    room.stateRevision += 1;
    room.stateAt = Date.now();
    await persistNow();
    // com a cortina fechada, jogador só sabe que algo mudou — sem o conteúdo
    emit(room, (s) => stateEventData(room, s, 'state', session.playerId));
    return send(req, res, 200, { ok: true, stateRevision: room.stateRevision,
      confirmedRevision: room.stateRevision, stateAt: room.stateAt,
      baseRevision: Number.isFinite(baseRevision) ? baseRevision : null,
      merged: preserved.messages.length > 0 || preserved.tokens > 0 || preserved.doors > 0,
      preservedMessages: preserved.messages,
      preservedTokens: preserved.tokens, preservedDoors: preserved.doors,
      save: { confirmedRevision: room.stateRevision, persist: persistStatus() } });
  }

  if (req.method === 'POST' && action === 'curtain') {
    if (session.role !== 'mestre') return send(req, res, 403, { error: 'Quem oculta e mostra o tabuleiro é o mestre.' });
    const body = await readBody(req);
    room.curtain = { hidden: !!body.hidden, at: Date.now(), revision: (room.curtain.revision || 0) + 1 };
    await persistNow();
    emit(room, (s) => ({ type: 'curtain', data: { hidden: room.curtain.hidden, at: room.curtain.at, revision: room.curtain.revision, role: s.role,
      state: (!room.curtain.hidden || s.role === 'mestre') ? stateFor(room, s, room.state) : null, stateRevision: room.stateRevision, confirmedRevision: room.stateRevision } }));
    return send(req, res, 200, { curtain: room.curtain });
  }

  if (req.method === 'POST' && action === 'immersion') {
    // /api/rooms/CODE/immersion/action — porta e portal validados aqui
    if (parts[4] !== 'action') return send(req, res, 404, { error: 'ação não encontrada' });
    if (session.role === 'espectador') return send(req, res, 403, { error: 'Espectador assiste, mas não mexe na mesa.' });
    if (room.curtain.hidden && session.role !== 'mestre') return send(req, res, 403, { error: 'O tabuleiro está oculto.' });
    const body = await readBody(req);
    const im = room.state && room.state.plus && room.state.plus.immersion;
    if (!im) return send(req, res, 409, { error: 'A imersão ainda não foi salva pelo mestre.' });
    let message = '';
    if (body.type === 'door-toggle') {
      const seg = (im.segments || []).find((x) => x.id === body.id);
      if (!seg || (seg.type !== 'porta' && !(seg.type === 'secreta' && seg.revealed))) {
        return send(req, res, 404, { error: 'Porta não encontrada.' });
      }
      seg.open = !seg.open;
      message = seg.open ? 'Porta aberta.' : 'Porta fechada.';
    } else if (body.type === 'portal-use') {
      const portal = (im.portals || []).find((x) => x.id === body.id);
      if (!portal || (portal.secret && session.role !== 'mestre')) {
        return send(req, res, 404, { error: 'Portal não encontrado.' });
      }
      const placed = room.state.plus.board && room.state.plus.board.placed;
      const mine = Array.isArray(placed) && placed.find((pl) => pl.ownerId === session.playerId);
      if (mine && portal.to) { mine.x = portal.to.x; mine.y = portal.to.y; }
      message = 'Portal: ' + (portal.name || 'passagem');
    } else {
      return send(req, res, 400, { error: 'Ação de imersão desconhecida.' });
    }
    im.revision = (im.revision || 0) + 1;
    room.stateRevision += 1;
    room.stateAt = Date.now();
    await persistNow();
    // inclusive o mestre: lista dele mostra a porta como ficou
    emit(room, (s) => stateEventData(room, s, 'immersion', session.playerId));
    return send(req, res, 200, { message, immersion: immersionFor(room, session),
      stateRevision: room.stateRevision, confirmedRevision: room.stateRevision });
  }

  if (req.method === 'POST' && action === 'roll') {
    if (session.role === 'espectador') return send(req, res, 403, { error: 'Espectador assiste, mas não rola dados.' });
    const body = await readBody(req);
    if (!body.requestId) return send(req, res, 400, { error: 'Pedido sem identificador.' });
    const existing = room.rolls.find((r) => r.requestId === body.requestId);
    if (existing) {
      const mine = rollFor(room, existing, session);
      return send(req, res, 200, mine
        ? { record: mine, rollsRevision: room.seq || 0, confirmedRevision: room.stateRevision }
        : { error: 'Essa rolagem não é visível para você.' });
    }
    let parsed;
    try { parsed = parseFormula(body.formula); } catch (e) { return send(req, res, 400, { error: e.message }); }
    const resolved = resolveRoll(parsed);
    room.seq += 1;
    const rec = {
      id: '#' + String(room.seq).padStart(3, '0'), requestId: String(body.requestId), seq: room.seq, at: Date.now(),
      authorId: session.playerId, authorName: session.name,
      character: String(body.character || '').slice(0, 60), reason: String(body.reason || '').slice(0, 120),
      origin: String(body.origin || 'bandeja').slice(0, 40),
      formula: formulaText(parsed), formulaSrc: parsed.src, modifier: parsed.modifier,
      faces: resolved.faces, total: resolved.total,
      audience: ['publica', 'reservada', 'cega'].includes(body.audience) ? body.audience : 'publica',
      rule: String(body.rule || 'Mesa livre').slice(0, 60), free: true, held: false, annulled: false,
    };
    room.rolls.push(rec);
    room.rolls = room.rolls.slice(-300);
    await persistNow();
    emit(room, (s) => { const r = rollFor(room, rec, s);
      return r ? { type: 'roll', data: { record: r, role: s.role, rollsRevision: room.seq } } : null; });
    const mine = rollFor(room, rec, session);
    return send(req, res, 201, { record: mine, rollsRevision: room.seq,
      confirmedRevision: room.stateRevision });
  }

  if (req.method === 'GET' && action === 'events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write(`event: hello\ndata: ${JSON.stringify(viewFor(room, session))}\n\n`);
    const entry = { res, session };
    if (!listeners.has(room.code)) listeners.set(room.code, new Set());
    listeners.get(room.code).add(entry);
    emitPresence(room);
    const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch { /* caiu */ } }, 25000);
    req.on('close', () => {
      clearInterval(ping);
      listeners.get(room.code)?.delete(entry);
      emitPresence(room);
    });
    return;
  }

  return send(req, res, 404, { error: 'ação não encontrada' });
}

await loadDb();
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    return await serveStatic(req, res, url.pathname);
  } catch (err) {
    // erro recuperável sem caminho interno na resposta; detalhe só no log
    if (err && err.code === 'persist_failed') {
      if (!res.headersSent) send(req, res, 503, { error: err.message, code: err.code, retryable: true });
    } else if (err && (err.message === 'JSON inválido' || err.message === 'corpo grande demais')) {
      if (!res.headersSent) send(req, res, 400, { error: err.message });
    } else {
      console.error(`[http] erro interno code=${(err && err.code) || 'unknown'}: ${(err && err.message) || err}`);
      if (!res.headersSent) send(req, res, 500, { error: 'Erro interno do servidor. Tente de novo em instantes.', retryable: true });
    }
  }
});
server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;
server.listen(PORT, HOST, () => {
  console.log(`Frontiers VTT no ar em http://${HOST}:${PORT} (dados em ${DATA_DIR})`);
});
