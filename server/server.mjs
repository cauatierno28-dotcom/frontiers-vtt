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
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(root, 'dist');
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(root, 'data');
const DB_FILE = path.join(DATA_DIR, 'frontiers-db.json');
const PORT = Number(process.env.PORT || 5173);
const HOST = process.env.HOST || '0.0.0.0';
const MAX_BODY = 12 * 1024 * 1024; // fotos de mapa/token em base64 cabem

/* ---------------- banco simples em arquivo (atômico) ---------------- */
let db = { rooms: {}, users: {}, authSessions: {}, invites: {}, libraries: {} };
let saveTimer = null;
async function loadDb() {
  await mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await readFile(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.rooms) db = { rooms:{}, users:{}, authSessions:{}, invites:{}, libraries:{}, ...parsed };
  } catch { /* primeira vez */ }
}
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const tmp = DB_FILE + '.tmp';
    await writeFile(tmp, JSON.stringify(db), 'utf8');
    await rename(tmp, DB_FILE);
  }, 120);
}
async function persistNow() {
  clearTimeout(saveTimer);
  const tmp = DB_FILE + '.tmp';
  await writeFile(tmp, JSON.stringify(db), 'utf8');
  await rename(tmp, DB_FILE);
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
function send(res, status, obj, headers = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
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
function rollFor(room, rec, session) {
  if (canSeeRoll(room, rec, session)) return rec;
  if (rec.audience === 'cega' && session && rec.authorId === session.playerId) {
    return { id: rec.id, requestId: rec.requestId, blind: true, authorId: rec.authorId, authorName: rec.authorName, character: rec.character, reason: rec.reason, at: rec.at, audience: 'cega', receiptOnly: true };
  }
  return null;
}
// Frentes 3 e 6: sigilo por destinatário dentro do estado salvo.
// Documento não entregue, passagem secreta, preparação do mestre,
// atlas, biblioteca local, encontros, caderno privado, narrativa e
// estado completo da campanha NUNCA viajam para jogador/espectador.
function stateFor(room, session, state) {
  if (!state || session.role === 'mestre') return state;
  const clone = JSON.parse(JSON.stringify(state));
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
    public: publicInfo(room),
    curtain: { hidden, at: room.curtain.at, revision: room.curtain.revision },
    presence: presenceOf(room),
    stateRevision: room.stateRevision, stateAt: room.stateAt,
    state: (isGm || !hidden) ? stateFor(room, session, room.state) : null,
    rolls: room.rolls.map((r) => rollFor(room, r, session)).filter(Boolean),
  };
}
function emit(room, makeEvent) {
  const set = listeners.get(room.code);
  if (!set) return;
  for (const l of [...set]) {
    const ev = makeEvent(l.session);
    if (!ev) continue;
    try { l.res.write(`event: ${ev.type}\ndata: ${JSON.stringify(ev.data)}\n\n`); } catch { /* cliente caiu */ }
  }
}
const emitPresence = (room) => emit(room, () => ({ type: 'presence', data: { presence: presenceOf(room) } }));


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

/* ---------------- arquivos estáticos (dist/) ---------------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.pdf': 'application/pdf' };
async function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const file = path.normalize(path.join(DIST, rel));
  if (!file.startsWith(DIST)) { res.writeHead(403); return res.end('proibido'); }
  try {
    const data = await readFile(file);
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const headers = { 'Content-Type': type, 'Cache-Control': rel === '/index.html' || rel === '/sw.js' ? 'no-cache' : 'public, max-age=86400' };
    const compressible = /^(text\/|application\/json)/.test(type);
    if (compressible && data.length > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      headers['Content-Encoding'] = 'gzip';
      headers.Vary = 'Accept-Encoding';
      res.writeHead(200, headers);
      return res.end(gzipSync(data));
    }
    res.writeHead(200, headers);
    res.end(data);
  } catch {
    // rota da mesa (link permanente /sala/CODIGO) cai no app
    try {
      const data = await readFile(path.join(DIST, 'index.html'));
      res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache' });
      res.end(data);
    } catch { res.writeHead(404); res.end('dist/ não encontrado — rode npm run build'); }
  }
}

/* ---------------- API ---------------- */
async function api(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean); // api, rooms, CODE, acao
  if (url.pathname === '/api/health') return send(res, 200, { ok: true, service: 'frontiers-vtt', rooms: Object.keys(db.rooms).length });


  /* ----- contas (Frente 4) ----- */
  if (req.method === 'POST' && url.pathname === '/api/auth/register') {
    const body = await readBody(req);
    const email = cleanEmail(body.email);
    const name = String(body.name || '').trim().slice(0, 60);
    const password = String(body.password || '');
    if (!validEmail(email)) return send(res, 400, { error: 'Escreva um e-mail válido.' });
    if (!name) return send(res, 400, { error: 'Escreva seu nome.' });
    if (password.length < 8) return send(res, 400, { error: 'A senha precisa de pelo menos 8 caracteres.' });
    if (userByEmail(email)) return send(res, 409, { error: 'Já existe conta com esse e-mail. Faça login.' });
    const user = { id: 'u-' + randomBytes(8).toString('hex'), name, email,
      avatar: String(body.avatar || '').slice(0, 400000),
      password: hashPassword(password), createdAt: Date.now(), reset: null };
    const recoveryCode = newRecoveryCode(user);
    db.users[user.id] = user;
    const sess = newAuthSession(user, req, body.sessionTtlMs);
    await persistNow();
    return send(res, 201, { user: publicUser(user), token: sess.token, expiresAt: sess.expiresAt,
      recoveryCode, recoveryNote: 'Guarde este código de recuperação. Ele só aparece agora e serve para trocar a senha sem e-mail.' },
      { 'Set-Cookie': sess.cookie });
  }
  if (req.method === 'POST' && url.pathname === '/api/auth/login') {
    const body = await readBody(req);
    const email = cleanEmail(body.email);
    const key = email + '|' + (req.socket.remoteAddress || '');
    const att = loginAttempts.get(key);
    if (att && att.until > Date.now() && att.count >= LOGIN_MAX) {
      return send(res, 429, { error: 'Muitas tentativas. Espere alguns minutos e tente de novo.' });
    }
    const user = userByEmail(email);
    if (!user || !verifyPassword(body.password || '', user.password)) {
      const now = Date.now();
      const rec = att && att.until > now ? att : { count: 0, until: now + 10 * 60 * 1000 };
      rec.count += 1; rec.until = now + 10 * 60 * 1000;
      loginAttempts.set(key, rec);
      return send(res, 401, { error: 'E-mail ou senha incorretos.' });
    }
    loginAttempts.delete(key);
    const sess = newAuthSession(user, req, body.sessionTtlMs);
    await persistNow();
    return send(res, 200, { user: publicUser(user), token: sess.token, expiresAt: sess.expiresAt },
      { 'Set-Cookie': sess.cookie });
  }
  if (req.method === 'POST' && url.pathname === '/api/auth/logout') {
    const body = await readBody(req).catch(() => ({}));
    const tok = accountTokenOf(req, body);
    if (tok) delete db.authSessions[sha(tok)];
    await persistNow();
    return send(res, 200, { ok: true },
      { 'Set-Cookie': 'frontiers_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0' });
  }
  if (req.method === 'GET' && url.pathname === '/api/auth/me') {
    const user = accountOf(req);
    if (!user) return send(res, 401, { error: 'Sessão expirada. Faça login de novo.' });
    return send(res, 200, { user: publicUser(user) });
  }
  if (req.method === 'PUT' && url.pathname === '/api/auth/profile') {
    const body = await readBody(req);
    const user = accountOf(req, body);
    if (!user) return send(res, 401, { error: 'Sessão expirada. Faça login de novo.' });
    if (body.name !== undefined) {
      const name = String(body.name).trim().slice(0, 60);
      if (!name) return send(res, 400, { error: 'O nome não pode ficar vazio.' });
      user.name = name;
    }
    if (body.avatar !== undefined) user.avatar = String(body.avatar || '').slice(0, 400000);
    // nome/foto novos aparecem nas mesas em que a pessoa é membro
    for (const room of Object.values(db.rooms)) {
      const m = room.members && room.members[user.id];
      if (m) { m.name = user.name; m.avatar = user.avatar; }
    }
    await persistNow();
    return send(res, 200, { user: publicUser(user) });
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
    return send(res, 200, out);
  }
  if (req.method === 'POST' && url.pathname === '/api/auth/reset') {
    const body = await readBody(req);
    const user = userByEmail(cleanEmail(body.email));
    const code = String(body.code || '').trim().toUpperCase();
    const password = String(body.password || '');
    if (!user || !code) return send(res, 400, { error: 'Código inválido ou expirado.' });
    if (password.length < 8) return send(res, 400, { error: 'A nova senha precisa de pelo menos 8 caracteres.' });
    let ok = false;
    if (user.reset && user.reset.expiresAt > Date.now() && user.reset.attempts < 5) {
      ok = sha(code) === user.reset.hash;
      if (!ok) { user.reset.attempts += 1; persist(); }
    }
    if (!ok && user.recoveryHash) ok = sha(code) === user.recoveryHash;
    if (!ok) return send(res, 400, { error: 'Código inválido ou expirado.' });
    user.password = hashPassword(password);
    user.reset = null;
    const recoveryCode = newRecoveryCode(user);
    for (const [h, sess] of Object.entries(db.authSessions)) {
      if (sess.userId === user.id) delete db.authSessions[h];
    }
    const sess = newAuthSession(user, req);
    await persistNow();
    return send(res, 200, { user: publicUser(user), token: sess.token, expiresAt: sess.expiresAt,
      recoveryCode, recoveryNote: 'Novo código de recuperação. Guarde: ele só aparece agora.' },
      { 'Set-Cookie': sess.cookie });
  }
  if (req.method === 'GET' && url.pathname === '/api/me/rooms') {
    const user = accountOf(req);
    if (!user) return send(res, 401, { error: 'Sessão expirada. Faça login de novo.' });
    const mine = Object.values(db.rooms)
      .filter((room) => memberRole(room, user))
      .map((room) => roomSummary(room, user))
      .sort((a, b) => (b.stateAt || b.createdAt) - (a.stateAt || a.createdAt));
    return send(res, 200, { rooms: mine });
  }

  if (url.pathname === '/api/me/library' && (req.method === 'GET' || req.method === 'POST')) {
    const user = accountOf(req);
    if (!user) return send(res, 401, { error: 'Faça login para usar sua biblioteca.' });
    if (req.method === 'GET') return send(res, 200, { items: libraryOf(user).map(publicLibraryItem) });
    const body = await readBody(req);
    let input;
    try { input = validateLibraryInput(body); } catch (e) { return send(res, 400, { error: e.message }); }
    const item = { id: 'bib-' + randomBytes(8).toString('hex'), ...input,
      createdAt: Date.now(), updatedAt: Date.now() };
    libraryOf(user).push(item);
    await persistNow();
    return send(res, 201, { item: publicLibraryItem(item) });
  }
  if (parts[0] === 'api' && parts[1] === 'me' && parts[2] === 'library' && parts[3] &&
      (req.method === 'PUT' || req.method === 'DELETE')) {
    const body = req.method === 'PUT' ? await readBody(req) : {};
    const user = accountOf(req, body);
    if (!user) return send(res, 401, { error: 'Faça login para usar sua biblioteca.' });
    const list = libraryOf(user);
    const idx = list.findIndex((x) => x.id === parts[3]);
    if (idx < 0) return send(res, 404, { error: 'Item da biblioteca não encontrado.' });
    if (req.method === 'DELETE') {
      list.splice(idx, 1);
      await persistNow();
      return send(res, 200, { ok: true });
    }
    let input;
    try { input = validateLibraryInput({ ...list[idx], ...body }); } catch (e) { return send(res, 400, { error: e.message }); }
    list[idx] = { ...list[idx], ...input, updatedAt: Date.now() };
    await persistNow();
    return send(res, 200, { item: publicLibraryItem(list[idx]) });
  }

  if (parts[0] === 'api' && parts[1] === 'invites' && parts[2]) {
    const invite = db.invites[sha(parts[2])];
    if (!invite || invite.expiresAt <= Date.now() || invite.uses >= invite.maxUses) {
      return send(res, 404, { error: 'Convite inválido, expirado ou já usado.' });
    }
    const room = db.rooms[invite.roomCode];
    if (!room) return send(res, 404, { error: 'A mesa desse convite não existe mais.' });
    if (req.method === 'GET' && !parts[3]) {
      return send(res, 200, { roomCode: room.code, roomName: room.name, role: invite.role, expiresAt: invite.expiresAt });
    }
    if (req.method === 'POST' && parts[3] === 'accept') {
      const body = await readBody(req);
      const user = accountOf(req, body);
      if (!user) return send(res, 401, { error: 'Faça login para aceitar o convite.' });
      room.members = room.members || {};
      if (room.ownerId !== user.id) {
        room.members[user.id] = { role: invite.role, name: user.name, email: user.email,
          avatar: user.avatar || '', joinedAt: Date.now() };
      }
      invite.uses += 1;
      await persistNow();
      return send(res, 200, { room: roomSummary(room, user), role: memberRole(room, user) });
    }
    return send(res, 404, { error: 'ação não encontrada' });
  }

  // Frente 9: lista pública de mesas abertas. Só nome, descrição,
  // quantas pessoas e vagas — estado, segredo e preparação nunca saem.
  if (req.method === 'GET' && url.pathname === '/api/public-rooms') {
    const rooms = Object.values(db.rooms)
      .filter((room) => room.publicOpen)
      .map((room) => ({ code: room.code, name: room.name, link: `/sala/${room.code}`,
        ...publicInfo(room), curtainHidden: !!room.curtain.hidden, createdAt: room.createdAt }))
      .sort((a, b) => b.createdAt - a.createdAt);
    return send(res, 200, { rooms });
  }

  if (req.method === 'POST' && url.pathname === '/api/rooms') {
    const body = await readBody(req);
    const wanted = cleanCode(body.code);
    if (wanted && db.rooms[wanted]) return send(res, 409, { error: 'Esse código já existe. Escolha outro ou entre na sala.' });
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
    return send(res, 201, { code, name: room.name, gmKey, link: `/sala/${code}`, owner: owner ? publicUser(owner) : null });
  }

  if (parts[0] !== 'api' || parts[1] !== 'rooms' || !parts[2]) return send(res, 404, { error: 'rota não encontrada' });
  const room = roomOf(parts[2]);
  if (!room) return send(res, 404, { error: 'Sala não encontrada. Confira o código.' });
  const action = parts[3] || '';


  if (req.method === 'POST' && action === 'library' && parts[4] && parts[5] === 'apply') {
    const body = await readBody(req).catch(() => ({}));
    const account = accountOf(req, body);
    if (!account) return send(res, 401, { error: 'Faça login para reaproveitar sua biblioteca.' });
    if (memberRole(room, account) !== 'mestre') {
      return send(res, 403, { error: 'Só o mestre aplica itens da biblioteca nesta mesa.' });
    }
    const item = libraryOf(account).find((x) => x.id === parts[4]);
    if (!item) return send(res, 404, { error: 'Item da biblioteca não encontrado.' });
    applyLibraryItem(room, item);
    await persistNow();
    emit(room, (s) => ({ type: 'state', data: {
      stateRevision: room.stateRevision, stateAt: room.stateAt,
      state: (s.role === 'mestre' || !room.curtain.hidden) ? stateFor(room, s, room.state) : null,
    } }));
    return send(res, 200, { ok: true, item: { id: item.id, kind: item.kind, name: item.name },
      stateRevision: room.stateRevision });
  }

  if (req.method === 'POST' && action === 'join') {
    const body = await readBody(req);
    const account = accountOf(req, body);
    const name = String((account && account.name) || body.name || 'Jogador').slice(0, 40);
    const playerId = account ? 'user-' + account.id
      : String(body.playerId || ('jogador-' + randomBytes(6).toString('hex'))).slice(0, 80);
    const keyGm = !!body.gmKey && sha(body.gmKey) === room.gmKeyHash;
    if (body.gmKey && !keyGm) return send(res, 403, { error: 'Chave do mestre incorreta.' });
    const member = memberRole(room, account);
    const banned = (room.bannedIds || []).includes(playerId)
      || (account && (room.bannedIds || []).includes('user-' + account.id));
    if (banned && !keyGm && member !== 'mestre') {
      return send(res, 403, { error: 'Você foi removido desta mesa pelo mestre.' });
    }
    // papel: chave antiga ou conta dona/membro manda; código puro continua
    // entrando como jogador (migração suave das salas da Frente 2).
    // Pela lista pública (Frente 9), quem não é membro entra como
    // jogador ou espectador, se a mesa estiver aberta e houver vaga.
    let role = keyGm ? 'mestre' : (member || 'jogador');
    let viaPublic = false;
    if (body.public && !keyGm && !member) {
      if (!room.publicOpen) return send(res, 403, { error: 'Esta mesa não está aberta ao público.' });
      role = body.role === 'espectador' ? 'espectador' : 'jogador';
      const already = Object.values(room.sessions).some((s) => s.public && s.playerId === playerId);
      if (!already && publicEntrants(room) >= publicInfo(room).maxPlayers) {
        return send(res, 403, { error: 'Mesa pública lotada. Tente outra ou espere uma vaga.' });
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
    return send(res, 200, { token: tok, role, view: viewFor(room, room.sessions[sha(tok)]) });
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
    if (!account) return send(res, 401, { error: 'Faça login para vincular a mesa à sua conta.' });
    if (!body.gmKey || sha(body.gmKey) !== room.gmKeyHash) {
      return send(res, 403, { error: 'Chave do mestre incorreta.' });
    }
    if (room.ownerId && room.ownerId !== account.id) {
      return send(res, 403, { error: 'Essa mesa já está vinculada a outra conta.' });
    }
    room.ownerId = account.id;
    room.members = room.members || {};
    room.members[account.id] = { role: 'mestre', name: account.name, email: account.email,
      avatar: account.avatar || '', joinedAt: Date.now() };
    await persistNow();
    return send(res, 200, { room: roomSummary(room, account) });
  }

  if (action === 'invites' && req.method === 'POST' && !parts[4]) {
    const body = await readBody(req);
    const account = accountOf(req, body);
    if (!isRoomGm(account)) return send(res, 403, { error: 'Só o mestre convida para a mesa.' });
    const role = ROLES.includes(body.role) ? body.role : 'jogador';
    const days = Math.max(1, Math.min(90, Number(body.expiresDays || 14)));
    const inviteToken = randomBytes(24).toString('base64url');
    db.invites[sha(inviteToken)] = { roomCode: room.code, role,
      createdBy: account ? account.id : null, createdAt: Date.now(),
      expiresAt: Date.now() + days * 24 * 3600 * 1000,
      maxUses: Math.max(1, Math.min(50, Number(body.maxUses || 1))), uses: 0 };
    await persistNow();
    return send(res, 201, { inviteToken, role, roomCode: room.code,
      link: `/sala/${room.code}?convite=${inviteToken}`,
      expiresAt: db.invites[sha(inviteToken)].expiresAt });
  }
  if (action === 'invites' && req.method === 'GET') {
    const account = accountOf(req);
    if (!isRoomGm(account)) return send(res, 403, { error: 'Só o mestre vê os convites.' });
    const list = Object.entries(db.invites)
      .filter(([, inv]) => inv.roomCode === room.code)
      .map(([hash, inv]) => ({ id: hash.slice(0, 12), role: inv.role, uses: inv.uses,
        maxUses: inv.maxUses, expiresAt: inv.expiresAt, expired: inv.expiresAt <= Date.now() }));
    return send(res, 200, { invites: list });
  }
  if (action === 'invites' && req.method === 'DELETE' && parts[4]) {
    const account = accountOf(req);
    if (!isRoomGm(account)) return send(res, 403, { error: 'Só o mestre revoga convites.' });
    const hash = Object.keys(db.invites).find((h) => h.startsWith(parts[4])
      && db.invites[h].roomCode === room.code);
    if (!hash) return send(res, 404, { error: 'Convite não encontrado.' });
    delete db.invites[hash];
    await persistNow();
    return send(res, 200, { ok: true });
  }

  if (action === 'members' && req.method === 'GET' && !parts[4]) {
    const account = accountOf(req);
    if (!isRoomGm(account)) return send(res, 403, { error: 'Só o mestre vê os membros.' });
    const members = Object.entries(room.members || {}).map(([userId, m]) => ({
      userId, role: m.role, name: m.name, email: m.email, avatar: m.avatar || '',
      joinedAt: m.joinedAt, owner: room.ownerId === userId }));
    return send(res, 200, { members, ownerId: room.ownerId || null });
  }
  if (action === 'members' && parts[4] && (req.method === 'PUT' || req.method === 'DELETE')) {
    const body = req.method === 'PUT' ? await readBody(req) : {};
    const account = accountOf(req, body);
    if (!isRoomGm(account)) return send(res, 403, { error: 'Só o mestre gerencia membros.' });
    const targetId = parts[4];
    if (room.ownerId === targetId) return send(res, 403, { error: 'O dono da mesa não pode ser removido nem rebaixado.' });
    if (!room.members || !room.members[targetId]) return send(res, 404, { error: 'Membro não encontrado.' });
    if (req.method === 'DELETE') {
      delete room.members[targetId];
      for (const [h, sess] of Object.entries(room.sessions)) {
        if (sess.userId === targetId) delete room.sessions[h];
      }
      await persistNow();
      return send(res, 200, { ok: true });
    }
    if (!ROLES.includes(body.role)) return send(res, 400, { error: 'Papel inválido.' });
    room.members[targetId].role = body.role;
    for (const sess of Object.values(room.sessions)) {
      if (sess.userId === targetId) sess.role = body.role;
    }
    await persistNow();
    return send(res, 200, { ok: true, role: body.role });
  }
  if (action === 'members' && parts[4] && parts[5] === 'reset-code' && req.method === 'POST') {
    // alternativa sem e-mail: o dono da mesa gera o código e entrega
    // pessoalmente ao amigo (vale 30 minutos, uso único)
    const body = await readBody(req).catch(() => ({}));
    const account = accountOf(req, body);
    if (!isRoomGm(account)) return send(res, 403, { error: 'Só o mestre gera código de recuperação.' });
    const target = db.users[parts[4]];
    if (!target || !room.members || !room.members[target.id]) {
      return send(res, 404, { error: 'Membro não encontrado.' });
    }
    const code = issueResetCode(target);
    await persistNow();
    return send(res, 200, { code, expiresInMinutes: 30,
      note: 'Entregue este código pessoalmente. Ele vale 30 minutos e só pode ser usado uma vez.' });
  }

  /* ----- mesas públicas: abrir/fechar e expulsar (Frente 9) ----- */
  if (action === 'public' && req.method === 'PUT') {
    const body = await readBody(req);
    const account = accountOf(req, body);
    const keyGm = !!body.gmKey && sha(body.gmKey) === room.gmKeyHash;
    if (!isRoomGm(account) && !keyGm) return send(res, 403, { error: 'Só o mestre abre ou fecha a mesa para o público.' });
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
    return send(res, 200, { public: publicInfo(room) });
  }
  if (action === 'kick' && req.method === 'POST') {
    const body = await readBody(req);
    const account = accountOf(req, body);
    const keyGm = !!body.gmKey && sha(body.gmKey) === room.gmKeyHash;
    if (!isRoomGm(account) && !keyGm) return send(res, 403, { error: 'Só o mestre expulsa da mesa.' });
    const targetId = String(body.playerId || '');
    if (!targetId) return send(res, 400, { error: 'Quem deve sair da mesa?' });
    const targets = Object.entries(room.sessions).filter(([, s]) => s.playerId === targetId);
    if (targets.some(([, s]) => s.role === 'mestre')) {
      return send(res, 403, { error: 'O mestre não pode ser expulso da própria mesa.' });
    }
    if (account && targetId === 'user-' + account.id) {
      return send(res, 403, { error: 'Você não pode se expulsar da mesa.' });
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
    return send(res, 200, { ok: true, kicked: targetId });
  }

  const tok = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || url.searchParams.get('token') || '';
  const session = sessionOf(room, tok);
  if (!session) return send(res, 401, { error: 'Sessão inválida. Entre na sala de novo.' });


  if (action === 'locks' && req.method === 'GET' && !parts[4]) {
    const locks = Object.values(room.locks || {}).map((lock) => publicLock(room, lock, session));
    return send(res, 200, { locks });
  }
  if (action === 'locks' && req.method === 'POST' && !parts[4]) {
    if (session.role !== 'mestre') return send(res, 403, { error: 'Só o mestre cria cadeado na cena.' });
    const body = await readBody(req);
    const name = String(body.name || 'Cadeado').trim().slice(0, 70);
    const password = String(body.password || '');
    if (password.length < 3) return send(res, 400, { error: 'A senha do cadeado precisa de pelo menos 3 caracteres.' });
    room.locks = room.locks || {};
    const lock = { id: 'cadeado-' + randomBytes(6).toString('hex'), name,
      hint: String(body.hint || '').slice(0, 160), reward: String(body.reward || '').slice(0, 1000),
      password: hashPassword(password), unlockedBy: [], createdAt: Date.now() };
    room.locks[lock.id] = lock;
    await persistNow();
    return send(res, 201, { lock: publicLock(room, lock, session) });
  }
  if (action === 'locks' && parts[4] && parts[5] === 'attempt' && req.method === 'POST') {
    if (session.role === 'espectador') return send(res, 403, { error: 'Espectador assiste, mas não tenta o cadeado.' });
    if (room.curtain.hidden && session.role !== 'mestre') return send(res, 403, { error: 'O tabuleiro está oculto.' });
    const lock = room.locks && room.locks[parts[4]];
    if (!lock) return send(res, 404, { error: 'Cadeado não encontrado.' });
    const key = room.code + '|' + lock.id + '|' + session.playerId;
    const att = lockAttempts.get(key);
    if (att && att.until > Date.now() && att.count >= 8) {
      return send(res, 429, { error: 'Muitas tentativas neste cadeado. Espere alguns minutos.' });
    }
    const body = await readBody(req);
    if (!verifyPassword(String(body.password || ''), lock.password)) {
      const now = Date.now();
      const rec = att && att.until > now ? att : { count: 0, until: now + 10 * 60 * 1000 };
      rec.count += 1; rec.until = now + 10 * 60 * 1000;
      lockAttempts.set(key, rec);
      return send(res, 403, { error: 'Senha errada. O cadeado continua fechado.', attemptsLeft: Math.max(0, 8 - rec.count) });
    }
    lockAttempts.delete(key);
    lock.unlockedBy = lock.unlockedBy || [];
    if (!lock.unlockedBy.includes(session.playerId)) lock.unlockedBy.push(session.playerId);
    await persistNow();
    return send(res, 200, { ok: true, lock: publicLock(room, lock, session) });
  }
  if (action === 'locks' && parts[4] && req.method === 'DELETE') {
    if (session.role !== 'mestre') return send(res, 403, { error: 'Só o mestre remove o cadeado.' });
    if (!room.locks || !room.locks[parts[4]]) return send(res, 404, { error: 'Cadeado não encontrado.' });
    delete room.locks[parts[4]];
    await persistNow();
    return send(res, 200, { ok: true });
  }

  // Frente 7: ações do jogador no núcleo, validadas no servidor
  // (mover/reivindicar a própria peça, PV, ficha, chat, ping).
  if (req.method === 'POST' && action === 'core-action') {
    if (session.role === 'espectador') return send(res, 403, { error: 'Espectador assiste, mas não mexe na mesa.' });
    if (room.curtain.hidden && session.role !== 'mestre') return send(res, 403, { error: 'O tabuleiro está oculto.' });
    const body = await readBody(req);
    const act = body.action || {};
    const core = room.state && room.state.core;
    if (!core) return send(res, 409, { error: 'A mesa ainda não foi salva pelo mestre.' });
    const fr = core.frontiers || {};
    const sc = (core.scenes || []).find((x) => x && x.id === fr.liveSceneId) || (core.scenes || [])[0];
    if (!sc) return send(res, 409, { error: 'Sem cena ao vivo.' });
    const t = act.tokenId ? (sc.tokens || []).find((x) => x && x.id === act.tokenId) : null;
    let ok = false;
    if (act.type === 'ping') ok = true;
    else if (act.type === 'chat' && act.message) {
      core.log = Array.isArray(core.log) ? core.log : [];
      core.log.push({ id: 'msg-' + randomBytes(6).toString('hex'), kind: 'chat',
        author: session.name, authorId: session.playerId, at: Date.now(),
        text: String(act.message.text || '').slice(0, 500),
        visibility: act.message.visibility === 'mestre' ? 'mestre' : 'publica' });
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
    if (!ok) return send(res, 403, { error: 'Ação não permitida para a sua peça.' });
    room.stateRevision += 1;
    room.stateAt = Date.now();
    await persistNow();
    emit(room, (s2) => ({ type: 'state', data: {
      stateRevision: room.stateRevision, stateAt: room.stateAt,
      state: (s2.role === 'mestre' || !room.curtain.hidden) ? stateFor(room, s2, room.state) : null,
    } }));
    return send(res, 200, { ok: true, stateRevision: room.stateRevision });
  }

  if (req.method === 'GET' && action === 'state') return send(res, 200, viewFor(room, session));

  if (req.method === 'PUT' && action === 'state') {
    if (session.role !== 'mestre') return send(res, 403, { error: 'Só o mestre salva a campanha na nuvem.' });
    const body = await readBody(req);
    if (body.state === undefined) return send(res, 400, { error: 'state ausente' });
    room.state = body.state;
    room.stateRevision += 1;
    room.stateAt = Date.now();
    await persistNow();
    // com a cortina fechada, jogador só sabe que algo mudou — sem o conteúdo
    emit(room, (s) => ({ type: 'state', data: (s.role === 'mestre' || !room.curtain.hidden)
      ? { stateRevision: room.stateRevision, stateAt: room.stateAt, state: stateFor(room, s, room.state) }
      : { stateRevision: room.stateRevision, stateAt: room.stateAt, state: null } }));
    return send(res, 200, { stateRevision: room.stateRevision, stateAt: room.stateAt });
  }

  if (req.method === 'POST' && action === 'curtain') {
    if (session.role !== 'mestre') return send(res, 403, { error: 'Quem oculta e mostra o tabuleiro é o mestre.' });
    const body = await readBody(req);
    room.curtain = { hidden: !!body.hidden, at: Date.now(), revision: (room.curtain.revision || 0) + 1 };
    await persistNow();
    emit(room, (s) => ({ type: 'curtain', data: { hidden: room.curtain.hidden, at: room.curtain.at, revision: room.curtain.revision,
      state: (!room.curtain.hidden || s.role === 'mestre') ? stateFor(room, s, room.state) : null, stateRevision: room.stateRevision } }));
    return send(res, 200, { curtain: room.curtain });
  }

  if (req.method === 'POST' && action === 'immersion') {
    // /api/rooms/CODE/immersion/action — porta e portal validados aqui
    if (parts[4] !== 'action') return send(res, 404, { error: 'ação não encontrada' });
    if (session.role === 'espectador') return send(res, 403, { error: 'Espectador assiste, mas não mexe na mesa.' });
    if (room.curtain.hidden && session.role !== 'mestre') return send(res, 403, { error: 'O tabuleiro está oculto.' });
    const body = await readBody(req);
    const im = room.state && room.state.plus && room.state.plus.immersion;
    if (!im) return send(res, 409, { error: 'A imersão ainda não foi salva pelo mestre.' });
    let message = '';
    if (body.type === 'door-toggle') {
      const seg = (im.segments || []).find((x) => x.id === body.id);
      if (!seg || (seg.type !== 'porta' && !(seg.type === 'secreta' && seg.revealed))) {
        return send(res, 404, { error: 'Porta não encontrada.' });
      }
      seg.open = !seg.open;
      message = seg.open ? 'Porta aberta.' : 'Porta fechada.';
    } else if (body.type === 'portal-use') {
      const portal = (im.portals || []).find((x) => x.id === body.id);
      if (!portal || (portal.secret && session.role !== 'mestre')) {
        return send(res, 404, { error: 'Portal não encontrado.' });
      }
      const placed = room.state.plus.board && room.state.plus.board.placed;
      const mine = Array.isArray(placed) && placed.find((pl) => pl.ownerId === session.playerId);
      if (mine && portal.to) { mine.x = portal.to.x; mine.y = portal.to.y; }
      message = 'Portal: ' + (portal.name || 'passagem');
    } else {
      return send(res, 400, { error: 'Ação de imersão desconhecida.' });
    }
    im.revision = (im.revision || 0) + 1;
    room.stateRevision += 1;
    room.stateAt = Date.now();
    await persistNow();
    emit(room, (s) => ({ type: 'state', data: {
      stateRevision: room.stateRevision, stateAt: room.stateAt,
      state: (s.role === 'mestre' || !room.curtain.hidden) ? stateFor(room, s, room.state) : null,
    } }));
    return send(res, 200, { message, immersion: immersionFor(room, session), stateRevision: room.stateRevision });
  }

  if (req.method === 'POST' && action === 'roll') {
    if (session.role === 'espectador') return send(res, 403, { error: 'Espectador assiste, mas não rola dados.' });
    const body = await readBody(req);
    if (!body.requestId) return send(res, 400, { error: 'Pedido sem identificador.' });
    const existing = room.rolls.find((r) => r.requestId === body.requestId);
    if (existing) {
      const mine = rollFor(room, existing, session);
      return send(res, 200, mine ? { record: mine } : { error: 'Essa rolagem não é visível para você.' });
    }
    let parsed;
    try { parsed = parseFormula(body.formula); } catch (e) { return send(res, 400, { error: e.message }); }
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
    emit(room, (s) => { const r = rollFor(room, rec, s); return r ? { type: 'roll', data: { record: r } } : null; });
    const mine = rollFor(room, rec, session);
    return send(res, 201, mine ? { record: mine } : { record: null });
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

  return send(res, 404, { error: 'ação não encontrada' });
}

await loadDb();
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    return await serveStatic(req, res, url.pathname);
  } catch (err) {
    if (!res.headersSent) send(res, 500, { error: String(err && err.message || err) });
  }
});
server.listen(PORT, HOST, () => {
  console.log(`Frontiers VTT no ar em http://${HOST}:${PORT} (dados em ${DATA_DIR})`);
});
