import {cleanImagesIn} from './lib/image-upload.mjs';
import {missingPresetModules} from './public/js/plugins-presets.mjs';
import {ATLAS_PER_MAP,ATLAS_PER_ROOM,atlasPoint,atlasFields,normalizeAtlas,atlasNotes,atlasStore,atlasCopy,atlasTotal} from './lib/atlas-notes.mjs';
import {mergeSheetEdits} from './lib/sheet-edits.mjs';
import {lerUvtt,ajustarUvtt} from './public/js/mapas-formato.mjs';
import {atomicWrite,rasterStore,durableGroupCommit} from "./lib/durable-store.mjs";
import {createCheckpoints} from './lib/checkpoints-master.mjs';
import {createPortableBackup,PORTABLE_MAX} from './lib/backup-portatil.mjs';
import {accessOf,accessSummary,privateSeatRequired,isInvited,rotateInvite,newRequest,getRequest,cancelRequest,decideRequest,pendingRequests,discardRequests} from './lib/sala-acesso.mjs';
import {transferBusy,lockTransfer,unlockTransfer,readOffer,proposeTransfer,clearTransfer,restoreTransferAuthority} from './lib/mesa-mestria.mjs';
import {createRoomDocuments} from './lib/documentos-pdf.mjs';
import {createCommunity} from './lib/comunidade.mjs';
import {decodeCover,setupOf,setupSummary,SYSTEMS} from './lib/sala-criacao.mjs';
import {createOAuth,normalizarOAuth} from './lib/oauth.mjs';
import {tipoRaster,LIMITE_IMAGEM_DATA} from './public/js/mapas-formato.mjs';
import {createVfxLocally} from './lib/vfx-local.mjs';
import {normalizeCriticals,criticalFaces} from './lib/criticos.mjs';
import {loadSocial,useSocial} from './lib/social.mjs';
import {TABLE_KINDS,kindOf,normalizeProfile,profileName,normalizeSessionHistory} from './lib/perfil.mjs';
import {ROOM_VFX_MAX,PERSONAL_VFX_MAX,PROFILES_MAX,digest,guestProfile,ensureStudioGuest,appendCookie,sessionCookieName,cookieValue,normalizeVfxEntries,loadStudioProfiles} from './lib/vfx-biblioteca.mjs';
import {readScene,StudioId,fitCastToBoard} from './public/js/estudio-cena.mjs';
import {generateStudio,studioAvailability} from './lib/vfx-ia.mjs';
// Frontiers VTT — servidor (recomeço do zero, 13/12/2026)
// Node >= 18, ZERO dependências. HTTP + SSE, persistência em arquivo JSON.
//
// Regras que este arquivo garante (docs/LICOES.md):
//  1. Sigilo é do servidor: estado, SSE, chat e histórico são filtrados POR PESSOA.
//     Rolagem reservada = autor + mestre. Cega = só mestre (autor recebe recibo
//     sem total/dados). Terceiro e espectador não recebem nada da rolagem —
//     nem no estado, nem no SSE, nem depois de salvar/reiniciar.
//     Camada secreta de token e handout não revelado seguem a mesma regra.
//  2. Papel é do servidor: ação de mestre vinda de jogador = 403. Espectador só lê.
//  3. HTML só em rota de página (/ e /sala/CODIGO). Asset inexistente = 404 de
//     verdade, nunca HTML. Caminhos absolutos a partir de public/.
//  4. Um registro oficial único de rolagem, sorteado no servidor com crypto.
//  5. Salvar nunca apaga histórico: escrita atômica (tmp + rename + fsync),
//     fila de escrita, e a ação só responde depois de persistir.

import http from "node:http";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = process.env.PUBLIC_DIR
  ? path.resolve(process.env.PUBLIC_DIR)
  : path.join(ROOT, "public");
// Por compatibilidade, um banco legado já presente continua sendo aberto.
// Não mudar de diretório silenciosamente só porque um novo volume foi anexado.
const LOCAL_DATA_DIR = path.join(ROOT, "data");
const RAILWAY_MOUNT = process.env.RAILWAY_VOLUME_MOUNT_PATH &&
  path.isAbsolute(process.env.RAILWAY_VOLUME_MOUNT_PATH)
  ? path.resolve(process.env.RAILWAY_VOLUME_MOUNT_PATH) : null;
function arquivoDados(dir) { return path.join(dir, "frontiers-v2.json"); }
const OLD_MOUNT = "/data";
const legacyDir = [OLD_MOUNT, LOCAL_DATA_DIR].find((dir) => fs.existsSync(arquivoDados(dir)));
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR)
  : legacyDir ?? RAILWAY_MOUNT ?? (fs.existsSync(OLD_MOUNT) ? OLD_MOUNT : LOCAL_DATA_DIR);
const DATA_DIR_ORIGEM = process.env.DATA_DIR ? "env"
  : RAILWAY_MOUNT === DATA_DIR ? "volume Railway"
    : DATA_DIR === OLD_MOUNT ? "volume /data" : "local ./data";
function dentroDoVolume(dir, mount) {
  if (!mount) return false;
  const rel = path.relative(mount, dir);
  return rel === "" || (!path.isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + path.sep));
}
let loadError = null;
let storageBlocked = process.env.FRONTIERS_REQUIRE_PERSISTENT === "1" &&
  (!dentroDoVolume(DATA_DIR, RAILWAY_MOUNT) || !fs.existsSync(RAILWAY_MOUNT));
let roomsLoaded = 0;
let lastSavedAt = null;
const DATA_FILE = arquivoDados(DATA_DIR);
const diskRaster = rasterStore(DATA_DIR);
const roomDocuments = createRoomDocuments(DATA_DIR);
const portableBackups = createPortableBackup(DATA_DIR);
const checkpoints = createCheckpoints(DATA_DIR);
const community = createCommunity(DATA_DIR, { reviewers: process.env.FRONTIERS_COMMUNITY_REVIEWERS });
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
const VERSION = "1.0.0";
const RELEASE = "v121";
const PRE_UPGRADE_DB = path.join(DATA_DIR,`frontiers-v2.pre-${RELEASE}.json`);
let backupBeforeUpgrade = false;
async function protectUpgrade(){
  if(!RAILWAY_MOUNT||storageBlocked||!fs.existsSync(DATA_FILE))return;
  try{
    // Create the snapshot as a hard link to the existing, atomically replaced database.
    // The new process never edits an existing inode, and the old service used atomic writes too.
    try{await fsp.link(DATA_FILE,PRE_UPGRADE_DB);}
    catch(e){
      if(e.code!=="EEXIST"){
        // File systems that disallow hard links still get an exclusive copy.
        try{await fsp.copyFile(DATA_FILE,PRE_UPGRADE_DB,fs.constants.COPYFILE_EXCL);}
        catch(copy){if(copy.code!=="EEXIST")throw copy;}
      }
    }
    const fh=await fsp.open(PRE_UPGRADE_DB,"r");try{await fh.sync();}finally{await fh.close();}
    const dh=await fsp.open(DATA_DIR,"r");try{await dh.sync();}finally{await dh.close();}
    backupBeforeUpgrade=true;
  }catch(e){storageBlocked=true;loadError="pre_v116_backup_failed";console.error("[frontiers] backup antes da atualização indisponível; escrita bloqueada",e.code||"erro");}
}
const FORMAT = "frontiers-v2";

const MAX_BODY = 16 * 1024 * 1024; // mapa/handout podem vir como dataURL
const MAX_BACKUP = 72 * 1024 * 1024;
let lendoBackupGrande = false;
const MAX_CHAT = 1000;
const MAX_ROLLS = 1000;
const MAX_MEMBERS = 100;
const MAX_PROCESSED = 500; // clientIds lembrados por sala (idempotência)

// ---------------------------------------------------------------- utilidades

const now = () => new Date().toISOString();
const uid = () => crypto.randomUUID();
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

function str(v, max) {
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (!s || s.length > max) return null;
  return s;
}
function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
function intIn(v, min, max) {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}
const semAcento = (s) =>
  String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
// (a faixa acima é U+0300–U+036F, marcas combinantes de acento)

class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code || "erro";
  }
}
const bad = (msg) => new HttpError(400, msg, "invalido");
const forbidden = (msg) => new HttpError(403, msg || "Sem permissão para isso.", "sem_permissao");
const notFound = (msg) => new HttpError(404, msg || "Não encontrado.", "nao_encontrado");

// ------------------------------------------------------------------- estado

/** @type {Map<string, object>} code -> sala */
const rooms = new Map();
const pendingRoomCreates = new Map();
const pendingPortableRoomCodes = new Set();
/** @type {Map<string, Set<object>>} code -> conexões SSE {res, memberId} */
const sseClients = new Map();
/** Contas opcionais (biblioteca): nunca são barreira para entrar sem login. */
const studioPersonal = new Map();
let studioQueue = Promise.resolve();
const accounts = new Map(); // username -> conta
let perfilQueue = Promise.resolve();
let socialState = {links:[],inbox:[],awards:[]};
const socialLimits = new Map();
const localVfxBudget = new WeakMap();
const actionRolls = new WeakMap();
const sessoesConta = new Map(); // sha256(token) -> {accountId, expiresAt}
const tentativasConta = new Map(); // ip:username -> [timestamps] (anti-força-bruta)
const ultimoPing = new Map(); // anti-spam do pointer (efêmero, em memória)
const ultimaReacao = new Map(); // anti-spam das reações rápidas (idem)
const ultimoVfx = new Map(); // anti-spam de VFX efêmero
let dirty = false; // há mudança em memória ainda não persistida

function novaSala(name, pub) {
  let code;
  const alfabeto = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sem 0/O/1/I/L
  do {
    code = Array.from({ length: 6 }, () =>
      alfabeto[crypto.randomInt(alfabeto.length)]).join("");
  } while (rooms.has(code) || pendingPortableRoomCodes.has(code));
  return {
    code,
    name,
    hostKey: crypto.randomBytes(18).toString("base64url"),
    createdAt: now(),
    revision: 1,
    public: !!pub.on,
    description: pub.description || "",
    slots: pub.slots ?? null,
    curtain: false,
    curtainSinceRevision: null,
    map: null, // {image, grid:{size,offsetX,offsetY,visible}}
    preparedScenes: [], sceneReturn: null, activePreparedSceneId: null, boardEpoch: null,
    tokens: [], // {id, layer:"publica"|"secreta", ownerId, x, y, ...}
    walls: [], // {x1,y1,x2,y2}
    doors: [], // {id,x,y,open}
    handouts: [], // cartas de pista {id,kind,title,body,image,revealedTo:"todos"|[],revealedRevision}
    secrets: [], // segredos do mestre {id,title,body,revealed,revealedAt} — escondido só existe p/ mestre
    sheets: {}, // ownerId -> ficha (do personagem, não da cena)
    weather: null, // {kind}
    music: null, // {url,playing,loop,startedAt}
    trilha: null, // fila do YouTube por sala; separada de MP3 e ambiente
    ambience: null, // som de ambiente do mestre {url,name,playing,loop,startedAt}
    calendar: null, // calendário da campanha {day, minutes} — lua deriva do dia (ciclo de 28)
    journal: { summary: null, entries: [] }, // diário: resumo do mestre p/ mesa + notas pessoais privadas
    members: [], // {id,name,role,joinedAt,kicked}
    chat: [], // {id,kind,authorId,authorName,text,rollId?,spell?,createdAt,revision}
    rolls: [], // registro oficial único {id,authorId,mode,dice,modifier,total,...}
    initiative: { round: 1, turnId: null, entries: [], call: null,
      timer: { on: false, seconds: 60, endsAt: null, turnId: null } }, // timer opcional, desligado
    groupRoll: null, // rolagem em grupo {call:{id,label,dc,closed},entries:[]}
    fog: { on: false, cells: [] }, // névoa manual: casas exploradas [[x,y],...]
    clocks: [], // relógios de tensão {id,name,segments,filled}
    macros: [], // macros de ataque+dano {id,ownerId,name,attack,damage}
    macroUses: [], // usos aguardando confirmação do mestre
    shop: { items: [], sales: [] }, // loja simples: itens do mestre + vendas (só mestre vê)
    vfxPins: [], // marcadores visuais persistentes, sem efeito nas regras
    areas: [], // áreas de magia {id,ownerId,shape,x,y,x2,y2,layer,label}
    drawings: [], // desenho/texto no mapa {id,kind,ownerId,layer,color,points?|text,x,y}
    props: [], // objetos de cena {id,ownerId,kind,style,name,image,x,y,size,layer}
    plugins: {}, // plugins opcionais ligados pelo mestre {combat:true,...}; ausente = desligado
    bestiary: [], // plugin bestiário: monstros privados do mestre
    worldMap: null, // plugin mapa-múndi {image, regions:[{id,name,x,y,mapImage,handoutId}]}
    history: [], // histórico da sessão (eventos filtrados por pessoa na leitura)
    abilities: [], // plugin habilidades/magias custom do dono
    abilityUses: [], // usos aguardando confirmação quando afeta outro
    equipment: [], // plugin equipamento {id,ownerId,name,slot,target,bonus,equipped,weight}
    processed: {}, // "memberId:clientId" -> {revision,type,...ids} (idempotência)
  };
}

const membro = (room, id) => room.members.find((m) => m.id === id) || null;
const ehMestre = (m) => m && m.role === "mestre";

// -------------------------------------------------------------- persistência
// Fila de escrita: saves nunca se atropelam. Escrita atômica tmp+rename+fsync.
// Formato antigo/desconhecido no volume: ignora e começa limpo (sem migrar).

// Agrupa gravações concorrentes em até 25 ms de espera antes do snapshot.
// Resposta ao cliente só sai após todos os bytes do grupo estarem duráveis.
const groupStore = durableGroupCommit(async () => {
    if (storageBlocked) throw new Error("persistência protegida");
    const dados = await diskRaster.encode({
      format: FORMAT,
      version: 1,
      savedAt: now(),
      rooms: [...rooms.values()],
      accounts: [...accounts.values()],
      studioPersonal: [...studioPersonal],
      social: socialState,
      accountSessions: [...sessoesConta].filter(([,v])=>v.expiresAt>Date.now()),
    });
    await atomicWrite(DATA_FILE,dados);
  },{onDirty:value=>{dirty=value;},onSaved:time=>{lastSavedAt=time;}});
function persistir() { return groupStore.request(); }

async function garantirPersistido() {
  try {
    await persistir();
  } catch {
    dirty = true;
    // Erro recuperável, sem caminho interno na resposta.
    throw new HttpError(
      500,
      "Não foi possível salvar agora. Tente de novo em instantes.",
      "persist_failed",
    );
  }
}

function carregar() {
  let bruto;
  try {
    bruto = fs.readFileSync(DATA_FILE, "utf8");
  } catch (err) {
    if (err.code !== "ENOENT") {
      storageBlocked = true;
      loadError = "arquivo_inacessivel";
      console.error("[frontiers] armazenamento bloqueado: não conseguiu ler o banco.");
    }
    return;
  }
  try {
    const dados = diskRaster.decode(bruto);
    if (!isObj(dados) || dados.format !== FORMAT || !Array.isArray(dados.rooms)) {
      throw new Error("formato desconhecido");
    }
    const codigos = new Set();
    for (const entry of dados.rooms) {
      if (!isObj(entry) || !str(entry.code, 32) || !str(entry.hostKey, 128) ||
          !Array.isArray(entry.members) || codigos.has(entry.code))
        throw new Error("registro de sala inválido ou repetido");
      codigos.add(entry.code);
    }
    for (const conta of Array.isArray(dados.accounts) ? dados.accounts : []) {
      const normalizada = normalizarConta(conta);
      if (normalizada && !accounts.has(normalizada.username))
        accounts.set(normalizada.username, normalizada);
    }
    loadStudioProfiles(dados.studioPersonal,studioPersonal);
    const owners=new Set([...accounts.values()].map(x=>x.id));
    socialState=loadSocial(dados.social,id=>owners.has(id));
    for(const [hash,v] of (Array.isArray(dados.accountSessions)?dados.accountSessions:[]).filter(x=>Array.isArray(x)&&x.length===2).slice(0,10000)){
      if(/^[a-f0-9]{64}$/.test(hash)&&owners.has(v?.accountId)&&Number.isFinite(v.expiresAt)&&v.expiresAt>Date.now())
        sessoesConta.set(hash,{accountId:v.accountId,expiresAt:v.expiresAt});
    }
    for (const room of dados.rooms) {
      if (!isObj(room) || typeof room.code !== "string" ||
          typeof room.hostKey !== "string" || !Array.isArray(room.members)) continue;
      // Preenche campos que faltarem, sem inventar conteúdo.
      room.revision = Number.isInteger(room.revision) ? room.revision : 1;
      restoreTransferAuthority(room);
      room.tokens ||= []; room.walls ||= []; room.doors ||= [];
      for (const t of room.tokens) if (isObj(t)) {
        t.conditions = normalizarCondicoes(t.conditions);
        t.hp = normalizarVida(t.hp) ?? null;
        t.light = normalizarLuz(t.light) ?? null;
      }
      room.handouts ||= []; room.sheets ||= {}; room.chat ||= [];
      room.secrets = normalizarSegredos(room.secrets);
      room.rolls ||= []; room.processed ||= {}; room.areas ||= [];
      room.vfxPins = normalizarVfxPins(room.vfxPins, room.tokens);
      room.drawings = normalizarDesenhos(room.drawings);
      room.props = normalizarProps(room.props);
      if (!isObj(room.initiative) || !Array.isArray(room.initiative.entries))
        room.initiative = { round: 1, turnId: null, entries: [], call: null };
      room.initiative.call ??= null;
      normalizarTimerTurno(room);
      room.vfxPins = vfxPersistentesAtivos(room);
      if (!isObj(room.groupRoll) || !isObj(room.groupRoll.call) || !Array.isArray(room.groupRoll.entries)) room.groupRoll = null;
      room.fog = normalizarNevoa(room.fog);
      room.clocks = normalizarRelogios(room.clocks);
      room.macros = normalizarMacros(room.macros);
      room.macroUses = normalizarUsosMacro(room.macroUses);
      room.shop = normalizarLoja(room.shop);
      for (const t of room.tokens) if (isObj(t)) sincronizarVidaDoToken(room, t);
      room.map ??= null; room.weather ??= null; room.music ??= null; room.ambience ??= null;
      room.fogScene = nevoaCenaAtiva(room);
      room.atlasScopes = normalizeAtlas(room.atlasScopes);
      room.fogScenes = arquivoNevoa(room.fogScenes, room.fogScene);
      room.calendar = normalizarCalendario(room.calendar);
      room.journal = normalizarDiario(room.journal);
      room.plugins = normalizarPlugins(room.plugins);
      room.studioLibrary = normalizeVfxEntries(room.studioLibrary,ROOM_VFX_MAX);
      room.profileKind=kindOf(room.profileKind);
      if(room.tableSetup)room.tableSetup=setupOf(room.tableSetup);
      if(room.entryAccess){room.entryAccess=accessOf(room.entryAccess);if(room.entryAccess.digest)room.public=false;}
      room.profileSessions=normalizeSessionHistory(room.profileSessions);
      for(const m of room.members){if(!owners.has(m.profileOwnerId))delete m.profileOwnerId;
        m.powersSeatHashes=(Array.isArray(m.powersSeatHashes)?m.powersSeatHashes:[]).filter(x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x)).slice(0,8);
      }
      room.bestiary = normalizarBestiario(room.bestiary);
      room.worldMap = normalizarMapaMundi(room.worldMap);
      room.history = normalizarHistorico(room.history);
      room.abilities = normalizarHabilidades(room.abilities);
      room.abilityUses = normalizarUsosHabilidade(room.abilityUses);
      room.equipment = normalizarEquipamentos(room.equipment);
      room.curtain = !!room.curtain; room.public = !!room.public;
      rooms.set(room.code, room);
    }
    roomsLoaded = rooms.size;
  } catch (err) {
    // Não renomeia nem sobrescreve um banco não reconhecido. Nenhum POST
    // pode converter uma falha de leitura em um banco novo e vazio.
    accounts.clear();
    studioPersonal.clear();
    socialState={links:[],inbox:[],awards:[]};
    sessoesConta.clear();
    rooms.clear();
    storageBlocked = true;
    loadError = "arquivo_invalido";
    console.error("[frontiers] armazenamento bloqueado: " + (err?.message || "banco inválido"));
  }
}

// ------------------------------------------------------- conta e biblioteca
// Conta é OPCIONAL: serve só para guardar tokens/mapas/músicas/pistas/props
// e reusar entre mesas. Entrar numa sala continua sem login, só com nome.
// Senha nunca é guardada: só hash scrypt com sal próprio. Sessão é token
// aleatório; no servidor fica só o sha256 dele, com validade de 30 dias.
const MAX_BIBLIOTECA_ITENS = 200;
const MAX_BIBLIOTECA_BYTES = 24 * 1024 * 1024;
const MAX_ITEM_BIBLIOTECA = 8.5 * 1024 * 1024;
const SESSAO_CONTA_MS = 30 * 24 * 60 * 60 * 1000;
const oauth = createOAuth();

function usernameValido(v) {
  if (typeof v !== "string") return null;
  const username = v.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9._-]{2,23}$/.test(username) ? username : null;
}
function scryptAsync(senha, sal) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(senha, sal, 64, { N: 16384, r: 8, p: 1 },
      (err, chave) => (err ? reject(err) : resolve(chave)));
  });
}
async function hashSenha(senha) {
  const sal = crypto.randomBytes(16);
  const chave = await scryptAsync(senha, sal);
  return `scrypt$${sal.toString("base64url")}$${chave.toString("base64url")}`;
}
async function senhaConfere(senha, guardado) {
  const partes = typeof guardado === "string" ? guardado.split("$") : [];
  if (partes.length !== 3 || partes[0] !== "scrypt") return false;
  try {
    const sal = Buffer.from(partes[1], "base64url");
    const esperado = Buffer.from(partes[2], "base64url");
    if (sal.length < 8 || esperado.length !== 64) return false;
    const chave = await scryptAsync(senha, sal);
    return crypto.timingSafeEqual(chave, esperado);
  } catch { return false; }
}
const hashTokenSessao = (token) =>
  crypto.createHash("sha256").update(String(token)).digest("hex");
async function criarSessaoConta(conta) {
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt=Date.now()+SESSAO_CONTA_MS,hash=hashTokenSessao(token);
  const expired=[...sessoesConta].filter(([,v])=>v.expiresAt<=Date.now());
  for(const [id] of expired)sessoesConta.delete(id);
  const existing=[...sessoesConta].filter(([,v])=>v.accountId===conta.id);
  const prune=existing.slice(0,Math.max(0,existing.length-11));
  for(const [id] of prune)sessoesConta.delete(id);
  sessoesConta.set(hash,{accountId:conta.id,expiresAt});
  dirty=true;
  try{await garantirPersistido();}catch(e){sessoesConta.delete(hash);for(const row of prune)sessoesConta.set(...row);throw e;}
  return {token,expiresAt};
}
function tokenConta(req){
  const header=String(req.headers.authorization||"");
  return /^Bearer [a-zA-Z0-9_-]{43}$/.test(header)?header.slice(7):cookieValue(req,sessionCookieName);
}
function contaDaSessao(req){
  const token=tokenConta(req);
  if(!token)return null;
  const hash=hashTokenSessao(token),sessao=sessoesConta.get(hash);
  if(!sessao||sessao.expiresAt<=Date.now()){if(sessao)sessoesConta.delete(hash);return null;}
  for(const conta of accounts.values())if(conta.id===sessao.accountId)return conta;
  return null;
}
function contaOu401(req) {
  const conta = contaDaSessao(req);
  if (!conta) {
    throw new HttpError(401, "Entre na sua conta para usar a biblioteca.", "sem_conta");
  }
  return conta;
}
function limitarTentativasConta(req, username) {
  const ip = String(req.socket?.remoteAddress || "desconhecido");
  const chave = `${ip}:${username}`;
  const agora = Date.now();
  const recentes = (tentativasConta.get(chave) || [])
    .filter((quando) => agora - quando < 10 * 60 * 1000);
  if (recentes.length >= 10) {
    tentativasConta.set(chave, recentes);
    throw new HttpError(429, "Muitas tentativas. Espera um pouco e tenta de novo.",
      "muitas_tentativas");
  }
  recentes.push(agora);
  tentativasConta.set(chave, recentes);
}

const TIPOS_BIBLIOTECA = {
  token: "token", mapa: "map", map: "map", musica: "music", music: "music",
  pista: "handout", handout: "handout", prop: "prop",
};
function normalizarItemBiblioteca(bruto) {
  if (!isObj(bruto)) return null;
  const id = str(bruto.id, 80);
  const kind = TIPOS_BIBLIOTECA[semAcento(bruto.kind ?? bruto.tipo ?? "")];
  const dataBruta = isObj(bruto.data) ? bruto.data : null;
  if (!id || !kind || !dataBruta) return null;
  let data = null;
  if (kind === "token") {
    const image = dataBruta.image ?? null;
    if (image !== null && !imagemPropValida(image)) return null;
    const size = intIn(dataBruta.size ?? 64, 20, 600);
    if (size === null) return null;
    data = { name: str(dataBruta.name ?? dataBruta.nome, 60) || "Token", image, size };
  } else if (kind === "map") {
    const image = dataBruta.image ?? null;
    if (typeof image !== "string" || image.length > 8 * 1024 * 1024 ||
        !/^(data:image\/|https?:\/\/|\/)/.test(image)) return null;
    const g = isObj(dataBruta.grid) ? dataBruta.grid : {};
    const metros = num(g.metersPerCell ?? g.meters ?? 1.5);
    if (metros === null || metros < 0.1 || metros > 100) return null;
    data = { image, grid: {
      size: Math.max(8, Math.min(500, num(g.size) ?? 64)),
      offsetX: num(g.offsetX) ?? 0, offsetY: num(g.offsetY) ?? 0,
      visible: g.visible !== false, metersPerCell: metros,
       diagonal: g.diagonal === "one-cell" ? "one-cell" : "euclidean" } };
  } else if (kind === "music") {
    const url = dataBruta.url ?? dataBruta.src ?? null;
    const urlOk = typeof url === "string" &&
      ((url.length <= 4096 && /^(https?:\/\/|\/)/.test(url)) ||
       (url.length <= 8 * 1024 * 1024 && /^data:audio\/[\w.+-]+;base64,/.test(url)));
    if (!urlOk) return null;
    data = { url, name: str(dataBruta.name ?? dataBruta.nome, 60) || "Música" };
  } else if (kind === "handout") {
    const tipoPista = normalizarTipoPista(dataBruta.kind ?? dataBruta.tipo ?? "documento");
    const title = str(dataBruta.title ?? dataBruta.titulo, 200);
    const body = typeof (dataBruta.body ?? dataBruta.text) === "string"
      ? (dataBruta.body ?? dataBruta.text).slice(0, 20000) : "";
    const image = dataBruta.image ?? null;
    if (!tipoPista || !title) return null;
    if (image !== null && (typeof image !== "string" ||
        image.length > 6 * 1024 * 1024 ||
        !/^(data:image\/|https?:\/\/|\/)/.test(image))) return null;
    data = { kind: tipoPista, title, body, image };
  } else if (kind === "prop") {
    const prop = normalizarProp({ ...dataBruta, id: "biblioteca", ownerId: "biblioteca",
      x: 0, y: 0, layer: "publica" });
    if (!prop) return null;
    data = { kind: prop.kind, style: prop.style, name: prop.name,
      image: prop.image, size: prop.size };
  }
  if (!data || JSON.stringify(data).length > MAX_ITEM_BIBLIOTECA) return null;
  const nomePadrao = data.name || data.title ||
    { token: "Token", map: "Mapa", music: "Música", handout: "Pista", prop: "Prop" }[kind];
  return { id, kind,
    name: str(bruto.name ?? bruto.nome, 80) || nomePadrao,
    data,
    createdAt: typeof bruto.createdAt === "string" ? bruto.createdAt : now() };
}
function normalizarBiblioteca(lista) {
  if (!Array.isArray(lista)) return [];
  const vistos = new Set(); const out = []; let bytes = 0;
  for (const bruto of lista) {
    const item = normalizarItemBiblioteca(bruto);
    if (!item || vistos.has(item.id)) continue;
    bytes += JSON.stringify(item).length;
    if (bytes > MAX_BIBLIOTECA_BYTES) break;
    vistos.add(item.id); out.push(item);
    if (out.length >= MAX_BIBLIOTECA_ITENS) break;
  }
  return out;
}
function normalizarConta(bruto) {
  if (!isObj(bruto)) return null;
  const id = str(bruto.id, 80);
  const username = usernameValido(bruto.username);
  const external=normalizarOAuth(bruto.oauth);
  const passwordHash=typeof bruto.passwordHash==="string"&&bruto.passwordHash.startsWith("scrypt$")?bruto.passwordHash:null;
  if (!id || !username || (!passwordHash&&!Object.keys(external).length)) return null;
  return { id, username,
    displayName: str(bruto.displayName, 40) || username,
    passwordHash, oauth:external,
    createdAt: typeof bruto.createdAt === "string" ? bruto.createdAt : now(),
    library: normalizarBiblioteca(bruto.library), profile:normalizeProfile(bruto.profile),
    criticals:normalizeCriticals(bruto.criticals),
    favoriteRooms:[...new Set((Array.isArray(bruto.favoriteRooms)?bruto.favoriteRooms:[]).filter(x=>typeof x==="string"&&/^[A-Z0-9]{6}$/.test(x)))].slice(0,1000) };
}
function contaPublica(conta) {
  return { id: conta.id, username: conta.username,
    displayName: conta.displayName, createdAt: conta.createdAt,
    library: clone(normalizarBiblioteca(conta.library)), profile:normalizeProfile(conta.profile) };
}

function perfilSerial(work){
  const next=perfilQueue.then(work);perfilQueue=next.catch(()=>{});return next;
}
function profileSeat(room,owner){
  return owner?room.members.find(m=>m.profileOwnerId===owner.id&&!m.kicked):null;
}
function perfilPara(owner){
  const linked=[];
  for(const room of rooms.values()){
    const seat=profileSeat(room,owner);if(!seat)continue;
    const all=room.profileSessions||[];
    const mine=all.filter(x=>x.attendees.includes(seat.id));
    linked.push({code:room.code,name:room.name,kind:kindOf(room.profileKind),role:seat.role,inviteOnly:!!room.entryAccess?.digest,
      sessions:mine.length,roomSessions:all.length,lastSession:mine[0]?.at||null,joinedAt:seat.joinedAt,
      lastVisited:Number.isFinite(seat.profileLastVisited)?seat.profileLastVisited:Date.parse(seat.joinedAt)||0,
      favorite:(owner.favoriteRooms||[]).includes(room.code)});
  }
  linked.sort((a,b)=>b.lastVisited-a.lastVisited||b.code.localeCompare(a.code));
  const effects=studioPersonal.get("a:"+owner.id)||[];
  return {displayName:owner.displayName,username:owner.username,custom:normalizeProfile(owner.profile),
    signIn:{password:Boolean(owner.passwordHash),linked:Object.keys(owner.oauth||{})},
    criticals:normalizeCriticals(owner.criticals),
    rooms:linked,vfx:effects.map(x=>({id:x.id,name:x.recipe.name,material:x.recipe.material,createdAt:x.createdAt}))};
}
function socialOps(changes=new Map()){
  const byId=new Map([...accounts.values()].map(a=>[a.id,a]));
  return useSocial(socialState,{
    people:id=>byId.get(id),
    findUser:username=>accounts.get(username),
    snapshot:id=>perfilPara(byId.get(id)),
    personal:id=>changes.get("a:"+id)||studioPersonal.get("a:"+id)||[],
    putPersonal:(id,entries)=>{
      const key="a:"+id,added=[...changes.keys()].filter(k=>!studioPersonal.has(k)).length;
      if(!studioPersonal.has(key)&&!changes.has(key)&&studioPersonal.size+added>=PROFILES_MAX)throw new HttpError(409,"A biblioteca atingiu o limite de perfis.");
      changes.set(key,entries);
    },
    maxPersonal:PERSONAL_VFX_MAX,limits:socialLimits,
    room:code=>{const r=typeof code==="string"?rooms.get(code.toUpperCase()):null;
      if(!r)return null;
      return {code:r.code,title:r.name,canInvite:(from,to)=>!r.entryAccess?.digest&&ehMestre(profileSeat(r,byId.get(from)))&&!r.members.some(m=>m.profileOwnerId===to&&m.kicked)};
    }
  });
}

async function resumeProfileSeat(req,res,room,owner){
  const member=profileSeat(room,owner);
  if(!member)throw notFound("Esta mesa não está no seu perfil.");
  const old=[member.powersSeatHash,member.powersSeatHashes,member.profileLastVisited];
  const token=emitirSegredoPoder(member);member.profileLastVisited=Date.now();
  await studioPersist(()=>{[member.powersSeatHash,member.powersSeatHashes,member.profileLastVisited]=old;});
  cookiePoder(req,res,room,token);
  return {ok:true,code:room.code,memberId:member.id,name:member.name,role:member.role};
}

// ------------------------------------------------------- sigilo (lição nº 1)

function podeVerRolagem(member, roll) {
  if (roll.mode === "publica") return true;
  if (ehMestre(member)) return true;
  if (roll.mode === "reservada" && roll.authorId === member.id) return true;
  return false; // cega: nem o autor vê o total
}

/** Rolagem como esta pessoa pode ver: completa, recibo (autor da cega) ou null. */
function filtrarRolagem(member, roll) {
  if (podeVerRolagem(member, roll)) return clone(roll);
  if (roll.mode === "cega" && roll.authorId === member.id) {
    // Recibo: confirma que rolou, sem total, sem dados, sem modificador.
    return {
      id: roll.id, authorId: roll.authorId, authorName: roll.authorName,
      mode: "cega", label: roll.label || null, receipt: true,
      skinId: roll.skinId, displayMode: roll.displayMode,
      createdAt: roll.createdAt, revision: roll.revision,
    };
  }
  return null; // terceiro/espectador: nada, nem a existência
}

function filtrarMensagem(member, room, msg) {
  // Sussurro: só remetente e destinatário. Mestre fora da conversa não
  // espiona; terceiro/espectador nem sabe que existiu (state, SSE, histórico).
  if (msg.kind === "whisper" && member.id !== msg.authorId && member.id !== msg.toId) {
    return null;
  }
  if (msg.kind === "system-secret" && !ehMestre(member)) return null;
  const roll = msg.rollId ? room.rolls.find((r) => r.id === msg.rollId) : null;
  if (msg.kind === "roll") {
    if (!roll) return null;
    const visivel = filtrarRolagem(member, roll);
    if (!visivel) return null;
    const out = { ...clone(msg), roll: visivel };
    if (visivel.receipt) out.text = "Rolagem cega enviada ao mestre.";
    return out;
  }
  // Chat comum e cartão de magia são públicos; a rolagem anexada é filtrada.
  const out = clone(msg);
  if (out.spell && room.sheets[msg.authorId]?.private === true &&
      !podeVerFicha(member, room.sheets[msg.authorId], msg.authorId)) {
    delete out.spell.resourceBlockId; delete out.spell.remaining;
  }
  if (roll) {
    const visivel = filtrarRolagem(member, roll);
    if (visivel) out.roll = visivel;
    else delete out.rollId;
  }
  return out;
}

function tokenVisivel(member, room, token) {
  if (ehMestre(member)) return true;
  if (room.curtain) return false;
  return token.layer !== "secreta";
}
// Ficha rápida de NPC: a frase é anotação do mestre; jogador/espectador só
// recebe se o mestre marcar npcPhraseVisible. Nome e vida seguem no token.
function tokenPara(member, token) {
  const out = clone(token);
  if (!ehMestre(member) && !out.npcPhraseVisible) delete out.npcPhrase;
  if (out.hp?.visible === false && !ehMestre(member) &&
      token.ownerId !== member.id && token.sheetId !== member.id) delete out.hp;
  return out;
}

const podeVerFicha = (member, sheet, ownerId) =>
  sheet && (sheet.private !== true || ehMestre(member) || member.id === ownerId);
function fichasPara(member, sheets) {
  return Object.fromEntries(Object.entries(sheets || {}).filter(([ownerId, sheet]) =>
    podeVerFicha(member, sheet, ownerId)).map(([ownerId, sheet]) => [ownerId, clone(sheet)]));
}

const TIPOS_PISTA = new Set(["jornal", "carta", "documento", "cartaz", "celular"]);
function normalizarTipoPista(v) {
  const kind = semAcento(v || "documento");
  return TIPOS_PISTA.has(kind) ? kind : null;
}
function handoutPara(handout) {
  const out = clone(handout);
  out.kind = normalizarTipoPista(out.kind) || "documento";
  out.body = typeof out.body === "string" ? out.body : (typeof out.text === "string" ? out.text : "");
  out.text = out.body;
  return out;
}

function handoutVisivel(member, room, handout) {
  if (ehMestre(member)) return true;
  const revelado = handout.revealedTo === "todos" ||
    (Array.isArray(handout.revealedTo) && handout.revealedTo.includes(member.id));
  if (!revelado) return false;
  // Cortina retém handouts revelados depois que ela fechou.
  if (room.curtain && room.curtainSinceRevision !== null &&
      (handout.revealedRevision ?? 0) >= room.curtainSinceRevision) return false;
  return true;
}

// Segredo revelado (simples): o mestre guarda título/texto escondido e
// revela para a tela de todos quando quiser. Não revelado, só o mestre
// recebe — jogador/espectador nem sabe que existe (state, SSE, resposta).
// Revelar é ato explícito do mestre: aparece mesmo com a cortina fechada.
const MAX_SEGREDOS = 50;
function normalizarSegredos(bruto) {
  if (!Array.isArray(bruto)) return [];
  const out = [];
  for (const s of bruto) {
    if (!isObj(s) || typeof s.id !== "string" || !s.id) continue;
    const title = str(s.title, 200);
    if (!title) continue;
    out.push({
      id: s.id.slice(0, 80), title,
      body: typeof s.body === "string" ? s.body.slice(0, 20000) : "",
      revealed: !!s.revealed,
      revealedAt: s.revealed && typeof s.revealedAt === "string" ? s.revealedAt : null,
      createdAt: typeof s.createdAt === "string" ? s.createdAt : now(),
    });
    if (out.length >= MAX_SEGREDOS) break;
  }
  return out;
}
const segredoPara = (segredo) => clone(segredo);
function segredoVisivel(member, segredo) {
  return ehMestre(member) || !!segredo.revealed;
}
function segredosPara(member, room) {
  return normalizarSegredos(room.secrets)
    .filter((s) => segredoVisivel(member, s)).map(segredoPara);
}

// ------------------------------------------------------------- iniciativa
// Simples: lista ordenada pelo total oficial. Entrada de token secreto (ou
// sob cortina) não existe para jogador/espectador — nem nome, nem total.
function iniciativaOrdenada(room) {
  return [...room.initiative.entries].sort((a, b) =>
    b.total - a.total || b.modifier - a.modifier || a.createdAt - b.createdAt);
}
function iniciativaSigilo(room, entry) {
  if (entry.secret) return true;
  return !!(entry.tokenId && room.tokens.find((t) => t.id === entry.tokenId)?.layer === "secreta");
}
function iniciativaTurnos(room, dissolver = null) {
  const slots = [], byGroup = new Map();
  for (const e of iniciativaOrdenada(room)) {
    // Uma criatura que fica secreta durante a sessão não arrasta a iniciativa pública.
    const id = !dissolver?.has(e.groupId) ? str(e.groupId, 80) : null;
    const key = id ? id + ":" + iniciativaSigilo(room, e) : null;
    let slot = key && byGroup.get(key);
    if (!slot) {
      slot = []; slots.push(slot);
      if (key) byGroup.set(key, slot);
    }
    slot.push(e);
  }
  return slots;
}
function iniciativaAtivos(room) {
  return iniciativaTurnos(room).find((slot) => slot.some((e) => e.id === room.initiative.turnId)) || [];
}
// Registra quem já terminou a vez, em vez de deduzir por um índice que
// pode mudar ao sair um token, dissolver um grupo ou rolar depois do início.
function iniciativaJaAgiu(room, slots = iniciativaTurnos(room)) {
  const ini = room.initiative;
  if (Array.isArray(ini.actedEntryIds)) return new Set(ini.actedEntryIds);
  // Salas anteriores já em combate: preserva a posição de turno legada.
  const current = slots.findIndex((slot) => slot.some((e) => e.id === ini.turnId));
  return new Set(ini.advanced && current > 0
    ? slots.slice(0, current).flat().map((e) => e.id)
    : []);
}
function iniciativaNovoTurno(room, acted, { completeRound = true } = {}) {
  const ini = room.initiative;
  const slots = iniciativaTurnos(room);
  const next = slots.find((slot) => slot.some((e) => !acted.has(e.id)));
  ini.actedEntryIds = ini.entries.filter((e) => acted.has(e.id)).map((e) => e.id);
  if (next) {
    ini.turnId = next.find((e) => !acted.has(e.id)).id;
  } else if (slots.length && completeRound) {
    const pending = new Set(ini.pendingUngroup || []);
    for (const e of ini.entries) if (pending.has(e.groupId)) { delete e.groupId; delete e.groupName; }
    ini.pendingUngroup = [];
    ini.actedEntryIds = [];
    ini.round += 1;
    ini.turnId = iniciativaTurnos(room)[0][0].id;
  } else {
    ini.turnId = null;
    ini.actedEntryIds = [];
  }
  if (room.moveLimit) room.moveLimit.used = {};
  armarTimerTurno(room);
}
function removerDaIniciativa(room, remover) {
  const ini = room.initiative, slots = iniciativaTurnos(room);
  const antigo = iniciativaAtivos(room);
  if (!ini.entries.some(remover)) return;
  const acted = iniciativaJaAgiu(room, slots);
  ini.entries = ini.entries.filter((e) => !remover(e));
  ini.actedEntryIds = ini.entries.filter((e) => acted.has(e.id)).map((e) => e.id);
  if (ini.entries.some((e) => e.id === ini.turnId) || ini.turnId == null) return;
  const membro = antigo.find((e) => ini.entries.includes(e));
  if (membro) {
    ini.turnId = membro.id;
    if (ini.timer?.turnId) ini.timer.turnId = membro.id;
  } else {
    iniciativaNovoTurno(room, acted, { completeRound: ini.advanced === true });
  }
}
function entradaVisivel(member, room, entry) {
  if (ehMestre(member)) return true;
  if (entry.secret) return false;
  if (entry.tokenId) {
    const token = room.tokens.find((t) => t.id === entry.tokenId);
    if (token) return tokenVisivel(member, room, token);
  }
  return !room.curtain;
}
// Timer de turno opcional: mestre liga quando quer (padrão desligado).
// Só conta e avisa no cliente; NUNCA passa o turno sozinho.
function normalizarTimerTurno(room) {
  const ini = room.initiative;
  const bruto = isObj(ini.timer) ? ini.timer : {};
  const seconds = intIn(bruto.seconds, 10, 600) ?? 60;
  ini.timer = {
    on: !!bruto.on,
    seconds,
    endsAt: Number.isFinite(bruto.endsAt) ? bruto.endsAt : null,
    turnId: typeof bruto.turnId === "string" ? bruto.turnId : null,
  };
  if (!ini.timer.on) { ini.timer.endsAt = null; ini.timer.turnId = null; }
  return ini.timer;
}
function armarTimerTurno(room) {
  const timer = normalizarTimerTurno(room);
  if (timer.on && room.initiative.turnId) {
    timer.endsAt = Date.now() + timer.seconds * 1000;
    timer.turnId = room.initiative.turnId;
  } else {
    timer.endsAt = null;
    timer.turnId = null;
  }
  return timer;
}
function iniciativaPara(member, room) {
  const slots = iniciativaTurnos(room);
  const i = slots.findIndex((slot) => slot.some((e) => e.id === room.initiative.turnId));
  const visiveis = slots.map((slot) => slot.filter((e) => entradaVisivel(member,room,e)));
  const ativos = visiveis[i] || [];
  const turnoVisivel = ativos.length > 0;
  const turno = turnoVisivel ? ativos.find((e) => e.id === room.initiative.turnId)?.id || ativos[0].id : null;
  const call = room.initiative.call, timer = clone(normalizarTimerTurno(room));
  if (!turnoVisivel) { timer.endsAt = null; timer.turnId = null; }
  else if (timer.turnId) timer.turnId = turno;
  let seguintes = [], proximoNome = null;
  if (turnoVisivel) {
    const acted = iniciativaJaAgiu(room, slots);
    const jaFeitos = new Set([...acted, ...slots[i].map((e) => e.id)]);
    const next = slots.find((slot) => slot.some((e) => !jaFeitos.has(e.id)));
    const dissolver = new Set(room.initiative.pendingUngroup || []);
    const candidato = next || iniciativaTurnos(room, dissolver)[0] || [];
    const outroTurno = candidato.length !== slots[i].length || candidato.some((e) => !slots[i].includes(e));
    if (outroTurno) seguintes = candidato.filter((e) => entradaVisivel(member, room, e));
    if (seguintes.length > 1) proximoNome = str(seguintes[0].groupName, 48) || "Grupo";
  }
  const entries = [], groups = [], publicTurns = [];
  for (const vis of visiveis) {
    if (!vis.length) continue;
    const grouped = vis.length > 1 && vis[0].groupId;
    publicTurns.push({ ids:vis.map((e) => e.id), ...(grouped ? { name:str(vis[0].groupName, 48) || "Grupo" } : {}) });
    if (grouped) groups.push({ id:grouped, name:str(vis[0].groupName,48)||"Grupo", ids:vis.map((e)=>e.id) });
    for (const e of vis) {
      const view=clone(e);
      if (!grouped && !ehMestre(member)) { delete view.groupId; delete view.groupName; }
      entries.push(view);
    }
  }
  return {
    timer, round:room.initiative.round, turnId:turno, activeEntryIds:ativos.map((e)=>e.id),
    turns:publicTurns, groups, entries,
    nextTurn: seguintes.length ? { ids: seguintes.map((e) => e.id), ...(proximoNome ? { name: proximoNome } : {}) } : null,
    ...(ehMestre(member) ? { pendingUngroup:Array.isArray(room.initiative.pendingUngroup) ? room.initiative.pendingUngroup : [] } : {}),
    ...(turnoVisivel && member.role === "jogador" ? (() => {
      const owns=e=>e && (e.ownerId===member.id||e.memberId===member.id);
      return { myTurn:ativos.some(owns), myNextTurn:seguintes.some(owns) };
    })() : {}),
    // Chamado do mestre: quem ainda não rolou fica pendente, visível p/ todos.
    call: call ? {
      id: call.id,
      pending: room.members
        .filter((m) => !m.kicked && m.role === "jogador" &&
          !room.initiative.entries.some((e) => e.memberId === m.id && e.callId === call.id))
        .map((m) => ({ id: m.id, name: m.name })),
    } : null,
  };
}
function modificadorDaFicha(room, memberId, token) {
  const doToken = intIn(token?.initiativeModifier ?? token?.modificador, -99, 99);
  if (doToken !== null) return doToken;
  const sheet = room.sheets[memberId];
  const blocos = [...(sheet?.blocos || []), ...(sheet?.blocks || [])];
  const atributo = blocos.find((b) => isObj(b) &&
    semAcento(b.nome || b.name || "") === "iniciativa");
  const bonus = intIn(atributo?.bonus, -99, 99);
  return bonus ?? 0;
}
function criarEntradaIniciativa(room, autor, { token, name, ownerId, memberId, secret, sides, modifier }) {
  const ini = room.initiative;
  const roll = sortearRolagem(autor, {
    dice: [{ sides, count: 1 }], modifier,
    mode: secret ? "reservada" : "publica",
    label: `Iniciativa — ${name}`,
  });
  const msg = registrarRolagem(room, autor, roll);
  const entry = {
    id: uid(), tokenId: token ? token.id : null, name,
    ownerId: ownerId ?? null, memberId: memberId ?? null,
    callId: ini.call ? ini.call.id : null,
    sides, modifier, total: roll.total, rollId: roll.id,
    secret, createdAt: now(),
  };
  ini.entries.push(entry);
  // Num chamado coletivo, os resultados chegam sem iniciar o relógio.
  // Na entrada manual, mantém a prévia do primeiro turno da ordem.
  if (!ini.call && (!ini.turnId || !ini.advanced)) {
    const first = iniciativaTurnos(room)[0]?.[0]?.id;
    if (first && first !== ini.turnId) {
      ini.turnId = first;
      if (room.moveLimit) room.moveLimit.used = {};
      armarTimerTurno(room);
    }
  }
  return { entry, msg, roll };
}


// ------------------------------------------------------- rolagem em grupo
// Mesmo espírito da iniciativa: mestre chama, cada jogador rola D20 oficial,
// lista ordenada maior->menor, pendentes visíveis, passou/falhou com CD.
// Chat limpo: 1 chamado + 1 resumo ao encerrar (secreto só p/ mestre).
function grupoOrdenado(room) {
  return [...(room.groupRoll?.entries || [])].sort((a, b) =>
    b.total - a.total || b.modifier - a.modifier || a.createdAt - b.createdAt);
}
function grupoPara(member, room) {
  const gr = room.groupRoll;
  if (!gr) return null;
  const call = gr.call;
  return {
    call: {
      id: call.id, label: call.label, dc: call.dc ?? null,
      closed: !!call.closed, startedAt: call.startedAt,
      pending: call.closed ? [] : room.members
        .filter((m) => !m.kicked && m.role === "jogador" &&
          !gr.entries.some((e) => e.memberId === m.id && e.callId === call.id))
        .map((m) => ({ id: m.id, name: m.name })),
    },
    entries: grupoOrdenado(room)
      .filter((e) => entradaVisivel(member, room, e)).map(clone),
  };
}
function modificadorAtributo(room, memberId, label) {
  const sheet = room.sheets[memberId];
  const blocos = [...(sheet?.blocos || []), ...(sheet?.blocks || [])];
  const atributo = blocos.find((b) => isObj(b) &&
    semAcento(b.nome || b.name || "") === semAcento(label));
  const bonus = intIn(atributo?.bonus, -99, 99);
  return (bonus ?? 0) + bonusEquipamento(room, memberId, label);
}
function criarEntradaGrupo(room, autor, { token, name, ownerId, memberId, secret, modifier }) {
  const gr = room.groupRoll;
  const roll = sortearRolagem(autor, {
    dice: [{ sides: 20, count: 1 }], modifier,
    mode: secret ? "reservada" : "publica",
    label: `${gr.call.label} — ${name}`,
  });
  roll.revision = room.revision;
  gravarRolagemOficial(room,roll);
  const entry = {
    id: uid(), tokenId: token ? token.id : null, name,
    ownerId: ownerId ?? null, memberId: memberId ?? null,
    callId: gr.call.id, modifier, total: roll.total, rollId: roll.id,
    passed: gr.call.dc === null || gr.call.dc === undefined ? null : roll.total >= gr.call.dc,
    secret, createdAt: now(),
  };
  gr.entries.push(entry);
  return { entry, roll };
}
function resumoGrupo(room, secretas) {
  const gr = room.groupRoll;
  const lista = grupoOrdenado(room).filter((e) => !!e.secret === secretas);
  if (!lista.length) return null;
  const cd = gr.call.dc === null || gr.call.dc === undefined ? "" : ` (CD ${gr.call.dc})`;
  const partes = lista.map((e) =>
    `${e.name} ${e.total}${e.passed === null ? "" : e.passed ? " ✓" : " ✗"}`);
  return `${secretas ? "🔒 " : "🎲 "}${gr.call.label}${cd}: ${partes.join(" · ")}`;
}

function areaVisivel(member, room, area) {
  if (ehMestre(member)) return true;
  if (room.curtain) return false;
  return area.layer !== "secreta";
}
function areasPara(member, room) {
  return (room.areas || []).filter((a) => areaVisivel(member, room, a)).map(clone);
}

// ------------------------------------------------------- desenho e texto
// Traço (points) ou rótulo (text) no mapa. Guardado na sala com dono e
// camada: secreta/cortina filtram igual a token/área. Limites anti-spam:
// teto de itens por sala e por pessoa, pontos por traço e tamanho do texto.
const CORES_DESENHO = ["#a68bff", "#7fc97f", "#e6b07a", "#6ec3df", "#e0655a",
  "#f2d16b", "#e58fd0", "#ffffff"];
const MAX_DESENHOS = 300;
const MAX_DESENHOS_POR_PESSOA = 150;
const MAX_PONTOS_TRACO = 600;

function coordenadaMapa(v) {
  const n = num(v);
  return n !== null && n >= -20000 && n <= 40000 ? Math.round(n * 10) / 10 : null;
}

function normalizarDesenho(bruto) {
  if (!isObj(bruto)) return null;
  const id = str(bruto.id, 80);
  const ownerId = str(bruto.ownerId, 80);
  if (!id || !ownerId) return null;
  const layer = camadaDe(bruto);
  const corBruta = typeof bruto.color === "string" ? bruto.color.toLowerCase() : "";
  const color = CORES_DESENHO.includes(corBruta) ? corBruta : CORES_DESENHO[0];
  const base = { id, ownerId, layer, color,
    ownerName: typeof bruto.ownerName === "string" ? bruto.ownerName.slice(0, 40) : "",
    createdAt: typeof bruto.createdAt === "string" ? bruto.createdAt : now() };
  const kind = semAcento(bruto.kind || bruto.tipo || "");
  if (["text", "texto", "rotulo"].includes(kind)) {
    const text = str(bruto.text ?? bruto.texto, 80);
    const x = coordenadaMapa(bruto.x), y = coordenadaMapa(bruto.y);
    if (!text || x === null || y === null) return null;
    const size = intIn(bruto.size ?? bruto.tamanho ?? 30, 12, 96);
    if (size === null) return null;
    return { ...base, kind: "text", text, x, y, size };
  }
  if (["stroke", "traco", "desenho", "linha"].includes(kind)) {
    if (!Array.isArray(bruto.points) || bruto.points.length < 1 ||
        bruto.points.length > MAX_PONTOS_TRACO) return null;
    const points = [];
    for (const pt of bruto.points) {
      const px = coordenadaMapa(Array.isArray(pt) ? pt[0] : pt?.x);
      const py = coordenadaMapa(Array.isArray(pt) ? pt[1] : pt?.y);
      if (px === null || py === null) return null;
      points.push([px, py]);
    }
    const width = intIn(bruto.width ?? bruto.espessura ?? 6, 2, 24);
    if (width === null) return null;
    return { ...base, kind: "stroke", points, width };
  }
  return null;
}

function normalizarDesenhos(lista) {
  if (!Array.isArray(lista)) return [];
  const vistos = new Set();
  const out = [];
  for (const item of lista) {
    const d = normalizarDesenho(item);
    if (!d || vistos.has(d.id)) continue;
    vistos.add(d.id);
    out.push(d);
    if (out.length >= MAX_DESENHOS) break;
  }
  return out;
}

function desenhoVisivel(member, room, desenho) {
  if (ehMestre(member)) return true;
  if (room.curtain) return false;
  return desenho.layer !== "secreta";
}
function desenhosPara(member, room) {
  return (room.drawings || []).filter((d) => desenhoVisivel(member, room, d)).map(clone);
}

// ------------------------------------------------------- props de mapa
// Objeto de cena (baú, fogueira, mesa... ou imagem importada). Guardado na
// sala com dono e camada: secreta/cortina filtram igual a token/desenho.
const TIPOS_PROP = new Set(["bau", "fogueira", "mesa", "barril", "arvore",
  "pedra", "porta", "armadilha", "imagem"]);
const ESTILOS_PROP = new Set(["medieval", "cartoon", "propria"]);
const MAX_PROPS = 200;
const MAX_PROPS_POR_PESSOA = 100;

function imagemPropValida(v) {
  return typeof v === "string" && v.length <= 900000 &&
    /^(data:image\/(png|jpe?g|webp|svg\+xml)[;,]|https?:\/\/|\/)/.test(v);
}
function normalizarProp(bruto) {
  if (!isObj(bruto)) return null;
  const id = str(bruto.id, 80), ownerId = str(bruto.ownerId, 80);
  const kind = semAcento(bruto.kind ?? bruto.tipo ?? "");
  if (!id || !ownerId || !TIPOS_PROP.has(kind)) return null;
  let style = semAcento(bruto.style ?? bruto.estilo ?? "");
  if (kind === "imagem") style = "propria";
  else if (!ESTILOS_PROP.has(style) || style === "propria") return null;
  const image = bruto.image ?? bruto.img ?? null;
  if (kind === "imagem" && !imagemPropValida(image)) return null;
  if (kind !== "imagem" && image !== null && !imagemPropValida(image)) return null;
  const x = coordenadaMapa(bruto.x), y = coordenadaMapa(bruto.y);
  const size = intIn(bruto.size ?? bruto.tamanho ?? 96, 24, 600);
  if (x === null || y === null || size === null) return null;
  return { id, ownerId, kind, style,
    name: str(bruto.name ?? bruto.nome, 60) || kind,
    image: kind === "imagem" ? image : null,
    ownerName: typeof bruto.ownerName === "string" ? bruto.ownerName.slice(0, 40) : "",
    x, y, size, layer: camadaDe(bruto),
    createdAt: typeof bruto.createdAt === "string" ? bruto.createdAt : now() };
}
function normalizarProps(lista) {
  if (!Array.isArray(lista)) return [];
  const vistos = new Set(); const out = [];
  for (const item of lista) {
    const prop = normalizarProp(item);
    if (!prop || vistos.has(prop.id)) continue;
    vistos.add(prop.id); out.push(prop);
    if (out.length >= MAX_PROPS) break;
  }
  return out;
}
function propVisivel(member, room, prop) {
  if (ehMestre(member)) return true;
  if (room.curtain) return false;
  return prop.layer !== "secreta";
}
function propsPara(member, room) {
  return normalizarProps(room.props)
    .filter((prop) => propVisivel(member, room, prop)).map(clone);
}

const FOG_MAX_OPS = 1024;
const FOG_MAX_POINTS = 100000;
function normalizarTraçoNevoa(raw) {
  const id = raw?.id;
  if (typeof id !== "string" || !/^[a-zA-Z0-9_-]{8,80}$/.test(id) ||
      !["reveal", "hide"].includes(raw?.mode)) return null;
  const kind = raw.kind;
  if (!["brush", "rect", "circle", "polygon"].includes(kind) || !Array.isArray(raw.points)) return null;
  const min = kind === "brush" ? 1 : kind === "polygon" ? 3 : 2;
  const max = kind === "brush" ? 4096 : kind === "polygon" ? 256 : 2;
  if (raw.points.length < min || raw.points.length > max) return null;
  const points = [];
  for (const p of raw.points) {
    if (!Array.isArray(p) || p.length !== 2 || p.some((n) => typeof n !== "number")) return null;
    const x = coordenadaMapa(p[0]), y = coordenadaMapa(p[1]);
    if (x === null || y === null) return null;
    points.push([x, y]);
  }
  const radius = raw.radius;
  if (kind === "brush" && (typeof radius !== "number" || !Number.isFinite(radius) || radius < 2 || radius > 512)) return null;
  return { id, mode: raw.mode, kind, points,
    ...(kind === "brush" ? { radius: Math.round(radius * 10) / 10 } : {}) };
}

const FOG_MAX_REGIONS = 80;
const FOG_REGION_PREFIX = "fog-region-";
const FOG_SCENE_COUNT = 100;
const FOG_ARCHIVE_POINTS = 240000;
const chaveNevoaCena = (value) => typeof value === "string" &&
  /^(principal|map-[a-f0-9]{32}|reg-[a-zA-Z0-9_-]{8,80}|scene-[a-f0-9-]{36})$/.test(value) ? value : null;
function chaveNevoaImagem(image) {
  return typeof image === "string" && image
    ? "map-" + crypto.createHash("sha256").update(image).digest("hex").slice(0, 32)
    : "principal";
}
function nevoaCenaAtiva(room) {
  return chaveNevoaCena(room.fogScene) || chaveNevoaImagem(room.map?.image);
}
function atlasSnapshot(room) {
  const scope = nevoaCenaAtiva(room);
  return {scope, notes:clone(atlasNotes(room,scope))};
}
function pesoNevoa(fog) {
  return (fog.cells?.length || 0) + (fog.ops || []).reduce((n, o) => n + o.points.length, 0) +
    (fog.regions || []).reduce((n, r) => n + r.points.length, 0);
}
function arquivoNevoa(raw, active) {
  const archive = Object.create(null);
  let n = 0, weight = 0;
  if (isObj(raw)) for (const [key, mask] of Object.entries(raw)) {
    if (!chaveNevoaCena(key) || key === active) continue;
    const fog = normalizarNevoa(mask);
    if (n >= FOG_SCENE_COUNT || weight + pesoNevoa(fog) > FOG_ARCHIVE_POINTS) break;
    archive[key] = fog; weight += pesoNevoa(fog); n++;
  }
  return archive;
}
function trocarNevoaCena(room, key) {
  const current = nevoaCenaAtiva(room);
  if (current === key) return false;
  const currentMask = normalizarNevoa(room.fog);
  const next = { ...room.fogScenes };
  const target = next[key] || { on: currentMask.on, cells: [] };
  delete next[key];
  if (Object.keys(next).length >= FOG_SCENE_COUNT ||
      Object.values(next).reduce((n, item) => n + pesoNevoa(item), pesoNevoa(currentMask)) > FOG_ARCHIVE_POINTS)
    throw bad("Limite de cenas com névoa atingido. Limpe recortes antigos antes de trocar.");
  next[current] = currentMask;
  room.fog = target;
  room.fogScene = key;
  room.fogScenes = next;
  return true;
}
function nevoaCenaDelta(member, room) {
  return { fog: nevoaPara(member, room), powersScene: powersRoom(room).scene,
    powersServerTime: Date.now(),
    ...(ehMestre(member) ? { fogScene: nevoaCenaAtiva(room) } : {}) };
}
function validarCenaNevoa(room, payload) {
  if (payload.sceneKey != null && payload.sceneKey !== nevoaCenaAtiva(room))
    throw new HttpError(409, "A cena mudou. Reabra a cena anterior para concluir a edição.", "fog_scene_changed");
}
function normalizarRegiaoNevoa(value) {
  const name = str(value?.name, 60);
  if (!name || !["rect", "circle", "polygon"].includes(value.kind)) return null;
  const op = normalizarTraçoNevoa({ ...value, mode: "hide" });
  if (!op || op.id.length > 56 || op.id.startsWith(FOG_REGION_PREFIX) || op.id.startsWith("mask-")) return null;
  const distinct = new Set(op.points.map((p) => p.join(","))).size;
  if (distinct < (op.kind === "polygon" ? 3 : 2)) return null;
  if (op.kind === "rect" && (op.points[0][0] === op.points[1][0] || op.points[0][1] === op.points[1][1])) return null;
  if (op.kind === "polygon") {
    const [x0,y0] = op.points[0];
    const area = Math.abs(op.points.reduce((sum, [x,y], i) => {
      const [nextX,nextY] = op.points[(i + 1) % op.points.length];
      return sum + (x - x0) * (nextY - y0) - (y - y0) * (nextX - x0);
    }, 0));
    if (area < 1) return null;
  }
  return { id: op.id, name, kind: op.kind, points: op.points };
}

function nevoaPara(member, room) {
  const fog = normalizarNevoa(room.fog);
  if (!ehMestre(member)) {
    delete fog.regions;
    // A geometria é necessária para o recorte, mas o id que liga à região não é.
    if (fog.ops) fog.ops = fog.ops.map((op) => op.id.startsWith(FOG_REGION_PREFIX)
      ? { ...op, id: "mask-" + op.id } : op);
  }
  return fog;
}
function deltaNevoaRegiao(member, room, patch) {
  if (room.curtain && !ehMestre(member)) return pingCortina();
  if (ehMestre(member)) return { fogPatch: patch };
  if (!patch.add && !patch.remove) return null;
  return { fogPatch: {
    on: patch.on,
    ...(patch.remove ? { remove: patch.remove.map((id) => "mask-" + id) } : {}),
    ...(patch.add ? { add: patch.add.map((op) => ({ ...op, id: "mask-" + op.id })) } : {}),
  } };
}

function normalizarNevoa(bruto) {
  if (!isObj(bruto)) return { on: false, cells: [] };
  const vistas = new Set(); const cells = [];
  for (const c of Array.isArray(bruto.cells) ? bruto.cells : []) {
    const x = coordenadaMapa(Array.isArray(c) ? c[0] : c?.x);
    const y = coordenadaMapa(Array.isArray(c) ? c[1] : c?.y);
    if (x === null || y === null) continue;
    const chave = `${x},${y}`;
    if (vistas.has(chave)) continue;
    vistas.add(chave); cells.push([x, y]);
    if (cells.length >= 20000) break;
  }
  const ops = [], ids = new Set();
  let total = 0;
  for (const raw of Array.isArray(bruto.ops) ? bruto.ops : []) {
    const op = normalizarTraçoNevoa(raw);
    if (!op || ids.has(op.id)) continue;
    if (ops.length >= FOG_MAX_OPS || total + op.points.length > FOG_MAX_POINTS) break;
    ids.add(op.id); ops.push(op); total += op.points.length;
  }
  const regions = [], regionIds = new Set();
  for (const raw of Array.isArray(bruto.regions) ? bruto.regions : []) {
    const region = normalizarRegiaoNevoa(raw);
    if (!region || regionIds.has(region.id)) continue;
    regionIds.add(region.id); regions.push(region);
    if (regions.length >= FOG_MAX_REGIONS) break;
  }
  return { on: !!bruto.on, cells, ...(ops.length ? { ops } : {}), ...(regions.length ? { regions } : {}) };
}

// Diário duplo: resumo do mestre é da mesa; nota pessoal é só do autor —
// o servidor filtra em state/SSE/resposta, ninguém lê o diário alheio.
const MAX_DIARIO_POR_PESSOA = 200;
function normalizarDiario(j) {
  const out = { summary: null, entries: [] };
  if (!isObj(j)) return out;
  if (isObj(j.summary) && str(j.summary.text, 4000))
    out.summary = { text: j.summary.text, authorName: str(j.summary.authorName, 40) || "Mestre",
      updatedAt: typeof j.summary.updatedAt === "number" ? j.summary.updatedAt : null };
  if (Array.isArray(j.entries))
    for (const e of j.entries) {
      if (!isObj(e) || !str(e.id, 80) || !str(e.authorId, 80) || !str(e.text, 2000)) continue;
      out.entries.push({ id: e.id, authorId: e.authorId,
        authorName: str(e.authorName, 40) || "Alguém", text: e.text,
        createdAt: typeof e.createdAt === "number" ? e.createdAt : null });
      if (out.entries.length >= MAX_DIARIO_POR_PESSOA * 30) break;
    }
  return out;
}
function diarioPara(member, room) {
  const j = normalizarDiario(room.journal);
  return {
    summary: clone(j.summary),
    entries: j.entries.filter((e) => e.authorId === member.id).map((e) => clone(e)),
  };
}

function normalizarCalendario(cal) {
  if (!isObj(cal)) return null;
  const day = intIn(cal.day, 1, 99999), minutes = intIn(cal.minutes, 0, 1439);
  return day === null || minutes === null ? null : { day, minutes };
}

function normalizarRelogios(lista) {
  if (!Array.isArray(lista)) return [];
  const out = [];
  for (const c of lista) {
    if (!isObj(c)) continue;
    const id = str(c.id, 80), name = str(c.name ?? c.nome, 60);
    const segments = intIn(c.segments ?? c.pedacos, 2, 12);
    const filled = intIn(c.filled ?? c.cheios ?? 0, 0, 12);
    if (!id || !name || segments === null || filled === null) continue;
    out.push({ id, name, segments, filled: Math.min(filled, segments) });
    if (out.length >= 12) break;
  }
  return out;
}

// ------------------------------------------------------------- macros
// Macro = nome + fórmula de ataque + fórmula de dano ("1d20+5", "2d6+3").
// Usar rola os dois pelo registro oficial e NÃO aplica dano: fica pendente
// até o mestre confirmar (aplica na vida do alvo) ou recusar (nada muda).
function formulaMacro(bruto) {
  if (isObj(bruto)) {
    const count = intIn(bruto.count ?? bruto.quantidade ?? 1, 1, 20);
    const sides = intIn(bruto.sides ?? bruto.lados, 2, 1000);
    const modifier = bruto.modifier === undefined && bruto.modificador === undefined
      ? 0 : intIn(bruto.modifier ?? bruto.modificador, -1000, 1000);
    if (count === null || sides === null || modifier === null) return null;
    return { count, sides, modifier,
      text: `${count}d${sides}${modifier ? (modifier > 0 ? "+" : "") + modifier : ""}` };
  }
  if (typeof bruto !== "string") return null;
  const m = bruto.trim().toLowerCase().replace(/\s+/g, "")
    .match(/^(\d{1,2})?d(\d{1,4})([+-]\d{1,4})?$/);
  if (!m) return null;
  return formulaMacro({ count: m[1] ? Number(m[1]) : 1, sides: Number(m[2]),
    modifier: m[3] ? Number(m[3]) : 0 });
}
function normalizarMacro(bruto) {
  if (!isObj(bruto)) return null;
  const id = str(bruto.id, 80), ownerId = str(bruto.ownerId, 80);
  const name = str(bruto.name ?? bruto.nome, 60);
  const attack = formulaMacro(bruto.attack ?? bruto.ataque);
  const damage = formulaMacro(bruto.damage ?? bruto.dano);
  if (!id || !ownerId || !name || !attack || !damage) return null;
  const kindRaw = semAcento(bruto.kind ?? bruto.tipo ?? "dano");
  const kind = ["cura", "heal", "healing"].includes(kindRaw) ? "cura" : "dano";
  return { id, ownerId, name, attack, damage, kind,
    createdAt: typeof bruto.createdAt === "string" ? bruto.createdAt : now() };
}
function normalizarMacros(lista) {
  if (!Array.isArray(lista)) return [];
  const vistos = new Set(); const out = [];
  for (const item of lista) {
    const macro = normalizarMacro(item);
    if (!macro || vistos.has(macro.id)) continue;
    vistos.add(macro.id); out.push(macro);
    if (out.length >= 300) break;
  }
  return out;
}
function normalizarUsosMacro(lista) {
  if (!Array.isArray(lista)) return [];
  return lista.filter((u) => isObj(u) && str(u.id, 80) && str(u.authorId, 80) &&
    ["pending", "confirmed", "rejected"].includes(u.status)).slice(-50).map(clone);
}
// Macro é da pessoa: só ela vê as dela (mestre vê todas p/ acompanhar).
// Uso pendente: autor + mestre. Terceiro/espectador não recebe.
function macrosPara(member, room) {
  return normalizarMacros(room.macros)
    .filter((m) => ehMestre(member) || m.ownerId === member.id).map(clone);
}
function defesaDoToken(room, token) {
  const bonusDef = bonusEquipamento(room, token?.sheetId || token?.ownerId, "defesa");
  const direta = intIn(token?.defense ?? token?.defesa ?? token?.cd ?? token?.ca, -99, 999);
  if (direta !== null) return direta + bonusDef + bonusCobertura(room, token);
  const ownerId = token?.sheetId || token?.ownerId;
  const sheet = ownerId ? room.sheets[ownerId] : null;
  if (!isObj(sheet)) return bonusCobertura(room, token) || null;
  const blocos = [...(sheet.blocos || []), ...(sheet.blocks || [])];
  const bloco = blocos.find((b) => isObj(b) &&
    ["defesa", "defense", "cd", "ca", "armadura", "condition defense"]
      .includes(semAcento(b.nome || b.name || b.label || b.titulo || b.title || "")));
  const base = bloco ? intIn(bloco.valor ?? bloco.value ?? bloco.current ?? bloco.bonus, -99, 999) : null;
  return base === null ? (bonusDef + bonusCobertura(room, token) || null)
    : base + bonusDef + bonusCobertura(room, token);
}
function tokenNaArea(token, area) {
  const x = num(token?.x), y = num(token?.y);
  if (x === null || y === null || !isObj(area)) return false;
  if (area.shape === "circle" || area.shape === "cone") {
    return Math.hypot(x - area.x, y - area.y) <= Math.hypot(area.x2 - area.x, area.y2 - area.y);
  }
  return x >= Math.min(area.x, area.x2) && x <= Math.max(area.x, area.x2) &&
    y >= Math.min(area.y, area.y2) && y <= Math.max(area.y, area.y2);
}
function usoMacroPara(member, room, bruto) {
  const u = clone(bruto);
  if (ehMestre(member)) return u;
  const vidaVisivel = (tokenId) => {
    const t = room.tokens.find((token) => token.id === tokenId);
    return !!(t && tokenVisivel(member, room, t) && tokenPara(member, t).hp);
  };
  if (!vidaVisivel(u.targetTokenId)) delete u.hpAfter;
  (u.targets || []).forEach((alvo) => {
    const t = room.tokens.find((token) => token.id === alvo.tokenId);
    if (!vidaVisivel(alvo.tokenId)) { delete alvo.hpBefore; delete alvo.hpAfter; delete alvo.appliedAmount; }
    const owner = t?.sheetId || t?.ownerId;
    const sheet = owner && room.sheets[owner];
    if (sheet && !podeVerFicha(member, sheet, owner)) delete alvo.defense;
  });
  return u;
}
function usosMacroPara(member, room) {
  return normalizarUsosMacro(room.macroUses)
    .filter((u) => ehMestre(member) || u.authorId === member.id).map((u) => usoMacroPara(member, room, u));
}


// ------------------------------------------------------------- loja simples
// Mestre cadastra item+preço; comprar debita o bloco de dinheiro da ficha
// (Dinheiro/Ouro/Moedas...) e o item cai no bloco Inventário — tudo no
// servidor, numa ação só. Sem saldo, nada muda. Vendas: só o mestre vê.
function normalizarLoja(bruto) {
  const loja = isObj(bruto) ? bruto : {};
  const items = [];
  for (const item of Array.isArray(loja.items) ? loja.items : []) {
    if (!isObj(item)) continue;
    const id = str(item.id, 80), name = str(item.name ?? item.nome, 80);
    const price = intIn(item.price ?? item.preco, 0, 1000000);
    if (!id || !name || price === null) continue;
    const stock = item.stock === null || item.stock === undefined
      ? null : intIn(item.stock ?? item.estoque, 0, 100000);
    if (stock === null && item.stock !== null && item.stock !== undefined) continue;
    items.push({ id, name, price, stock,
      description: typeof (item.description ?? item.descricao) === "string"
        ? (item.description ?? item.descricao).trim().slice(0, 300) : "" });
    if (items.length >= 100) break;
  }
  const sales = (Array.isArray(loja.sales) ? loja.sales : [])
    .filter((v) => isObj(v) && str(v.id, 80) && str(v.buyerId, 80))
    .slice(-100).map(clone);
  return { items, sales };
}
function lojaPara(member, room) {
  const loja = normalizarLoja(room.shop);
  return { items: clone(loja.items),
    sales: ehMestre(member) ? clone(loja.sales) : [] };
}
const NOMES_DINHEIRO = ["dinheiro", "ouro", "moeda", "moedas", "gold", "coins", "grana", "reais"];
const NOMES_INVENTARIO = ["inventario", "mochila", "itens", "equipamentos", "bolsa"];
function nomeBloco(b) {
  return semAcento(b?.nome ?? b?.name ?? b?.titulo ?? b?.title ?? b?.label ?? "");
}
function blocosDaFicha(sheet) {
  // blocos (UI) e blocks (espelho do servidor) são a mesma ficha.
  if (!Array.isArray(sheet.blocos)) sheet.blocos = [];
  if (!Array.isArray(sheet.blocks)) sheet.blocks = [];
  return [sheet.blocos, sheet.blocks];
}
function acharBloco(sheet, nomes, tipos) {
  for (const lista of blocosDaFicha(sheet)) {
    const bloco = lista.find((b) => isObj(b) &&
      tipos.includes(semAcento(b.tipo ?? b.type ?? "")) &&
      nomes.some((n) => nomeBloco(b).includes(n)));
    if (bloco) return bloco;
  }
  return null;
}
function saldoDinheiro(sheet) {
  if (!isObj(sheet)) return bonusCobertura(room, token) || null;
  const bloco = acharBloco(sheet, NOMES_DINHEIRO, ["contador", "counter", "barra", "bar"]);
  if (!bloco) return null;
  const valor = num(bloco.valor ?? bloco.value ?? bloco.current);
  return valor === null ? null : { bloco, valor };
}
function debitarDinheiro(sheet, preco) {
  // Atualiza todas as representações do mesmo bloco (mesmo id).
  const saldo = saldoDinheiro(sheet);
  if (!saldo) return null;
  const restante = saldo.valor - preco;
  for (const lista of blocosDaFicha(sheet)) {
    for (const b of lista) {
      if (isObj(b) && b.id === saldo.bloco.id) { b.valor = restante; b.value = restante; }
    }
  }
  return restante;
}
function guardarNoInventario(sheet, itemNome) {
  let bloco = acharBloco(sheet, NOMES_INVENTARIO, ["texto", "text"]);
  const linha = `• ${itemNome}`;
  if (!bloco) {
    const id = uid();
    bloco = { id, tipo: "texto", titulo: "Inventário", texto: linha };
    sheet.blocos.push(bloco);
    sheet.blocks.push({ id, tipo: "texto", type: "text", titulo: "Inventário",
      title: "Inventário", texto: linha, text: linha });
    return bloco;
  }
  for (const lista of blocosDaFicha(sheet)) {
    for (const b of lista) {
      if (!isObj(b) || b.id !== bloco.id) continue;
      const atual = typeof (b.texto ?? b.text) === "string" ? (b.texto ?? b.text) : "";
      const novo = (atual ? `${atual.replace(/\s+$/, "")}\n` : "") + linha;
      b.texto = novo.slice(0, 4000); b.text = b.texto;
    }
  }
  return bloco;
}


// ------------------------------------------------------- plugins opcionais
// Recurso de plugin nasce desligado: não aparece p/ jogador e o servidor
// recusa a ação. Mestre liga/desliga por mesa; estado sincroniza por SSE.
const PLUGINS = {
  combat: "Combate semi-automático", effects: "Efeitos e dano flutuante",
  ambush: "Emboscada num clique", level: "Subir de nível",
  equipment: "Equipamento na ficha", bestiary: "Bestiário",
  worldmap: "Mapa-múndi", search: "Busca na mesa", history: "Histórico da sessão", export: "Exportar e importar campanha", abilities: "Habilidades e magias custom",
  vfx: "Motor de VFX", vfxstudio: "Estúdio VFX", skilltree: "Árvore de habilidades",
  quests: "Missões da campanha", qrinvite: "Convite com QR code",
  movelimit: "Movimento limitado por turno", reaction: "Reação e contra-ataque",
  terrain: "Cobertura e terreno difícil", crit: "Crítico com efeito",
  backpack: "Mochila com peso", survival: "Fome, sono e sanidade",
  factions: "Facções e reputação", npctalk: "NPC com retrato e balão",
  generator: "Gerador de nome e loot", poll: "Enquete rápida",
  presence: "Presença e digitando", livemode: "Modo espectador de live",
};
function normalizarPlugins(bruto) {
  const out = {};
  if (isObj(bruto)) for (const k of Object.keys(PLUGINS)) if (bruto[k] === true) out[k] = true;
  return out;
}
function pluginsPara(member, room) {
  const plugins = normalizarPlugins(room.plugins);
  if (ehMestre(member)) {
    const todos = {};
    for (const k of Object.keys(PLUGINS)) todos[k] = !!plugins[k];
    return todos;
  }
  return plugins; // jogador/espectador só recebe o que está ligado
}
function exigirPlugin(room, plugin) {
  if (!normalizarPlugins(room.plugins)[plugin]) {
    throw new HttpError(403, `Plugin "${PLUGINS[plugin]}" está desligado nesta mesa. O mestre liga em Mais > Preparar mesa > Plugins.`, "plugin_desligado");
  }
}

function normalizarSkillTree(bruto) {
  const nodes = [];
  const ids = new Set();
  for (const n of Array.isArray(bruto?.nodes) ? bruto.nodes : []) {
    if (!isObj(n)) continue;
    const id = str(n.id, 80), name = str(n.name ?? n.nome, 80);
    const cost = intIn(n.cost ?? n.custo ?? 1, 0, 99);
    if (!id || !name || cost === null || ids.has(id)) continue;
    ids.add(id);
    nodes.push({ id, name, icon: str(n.icon ?? n.icone, 8) || "🌿", cost,
      requires: (Array.isArray(n.requires) ? n.requires : [])
        .map((r) => str(r, 80)).filter((r) => r && r !== id).slice(0, 6),
      effect: str(n.effect ?? n.efeito, 300) || "" });
    if (nodes.length >= 120) break;
  }
  const validos = new Set(nodes.map((n) => n.id));
  for (const n of nodes) n.requires = n.requires.filter((r) => validos.has(r));
  const unlocked = {};
  if (isObj(bruto?.unlocked)) for (const [mid, lista] of Object.entries(bruto.unlocked)) {
    if (!Array.isArray(lista)) continue;
    unlocked[mid] = [...new Set(lista.map((x) => str(x, 80)).filter((x) => validos.has(x)))];
  }
  return { nodes, unlocked };
}
function skillTreePara(member, room) {
  if (!normalizarPlugins(room.plugins).skilltree) return null;
  const tree = normalizarSkillTree(room.skillTree);
  if (ehMestre(member)) return tree;
  return { nodes: tree.nodes, unlocked: { [member.id]: tree.unlocked[member.id] || [] } };
}
function pontosHabilidade(room, memberId) {
  const sheet = room.sheets?.[memberId];
  if (!isObj(sheet)) return { sheet: null, bloco: null, pontos: 0 };
  for (const lista of [sheet.blocos || [], sheet.blocks || []]) {
    const bloco = lista.find((b) => isObj(b) &&
      semAcento(b.nome || b.name || "") === "pontos de habilidade");
    if (bloco) return { sheet, bloco, pontos: Math.max(0, num(bloco.valor ?? bloco.value) ?? 0) };
  }
  return { sheet, bloco: null, pontos: 0 };
}


function normalizarQuests(lista) {
  const out = [];
  for (const q of Array.isArray(lista) ? lista : []) {
    if (!isObj(q)) continue;
    const id = str(q.id, 80), title = str(q.title ?? q.titulo, 120);
    if (!id || !title) continue;
    out.push({ id, title, desc: str(q.desc ?? q.descricao, 600) || "",
      rewardText: str(q.rewardText ?? q.recompensa, 200) || "",
      rewardGold: intIn(q.rewardGold ?? q.ouro ?? 0, 0, 999999) ?? 0,
      status: ["aberta", "concluida", "falhou"].includes(q.status) ? q.status : "aberta",
      secret: q.secret === true, createdAt: q.createdAt || now(),
      completedAt: q.completedAt || null });
    if (out.length >= 60) break;
  }
  return out;
}
function questsPara(member, room) {
  if (!normalizarPlugins(room.plugins).quests) return null;
  const quests = normalizarQuests(room.quests);
  return ehMestre(member) ? quests : quests.filter((q) => !q.secret);
}
function creditarOuro(room, memberId, valor) {
  if (!valor) return false;
  let sheet = room.sheets?.[memberId];
  if (!isObj(sheet)) { room.sheets = room.sheets || {}; sheet = room.sheets[memberId] = { blocos: [], blocks: [] }; }
  const saldo = saldoDinheiro(sheet);
  if (!saldo) {
    const id = uid();
    sheet.blocos.push({ id, tipo: "contador", nome: "Ouro", valor });
    sheet.blocks.push({ id, type: "counter", name: "Ouro", value: valor });
    return true;
  }
  for (const lista of blocosDaFicha(sheet)) for (const b of lista)
    if (isObj(b) && b.id === saldo.bloco.id) { b.valor = saldo.valor + valor; b.value = b.valor; }
  return true;
}


function normalizarMoveLimit(bruto) {
  const cells = num(bruto?.cells) ?? 6;
  const used = {};
  if (isObj(bruto?.used)) for (const [k, v] of Object.entries(bruto.used)) {
    const n = num(v); if (n !== null && n >= 0) used[k] = Math.min(n, 999);
  }
  return { cells: Math.max(1, Math.min(60, cells)), used };
}
function limiteDeMovimento(room, cells, ownerId) {
  if (!ownerId || !normalizarPlugins(room.plugins).backpack) return cells;
  const mochila = normalizarBackpack(room.backpack);
  const capacidade = mochila.capacities[ownerId] ?? mochila.capacity;
  return cargaMochila(room, ownerId) > capacidade ? Math.max(1, Math.floor(cells / 2)) : cells;
}
function casasDaGrade(grid, dx, dy) {
  const tamanho = num(grid?.size);
  const distancia = grid?.diagonal === "one-cell"
    ? Math.max(Math.abs(dx), Math.abs(dy)) : Math.hypot(dx, dy);
  return distancia / (tamanho > 0 ? tamanho : 64);
}
function moveLimitPara(member, room) {
  if (!normalizarPlugins(room.plugins).movelimit) return null;
  const limite = normalizarMoveLimit(room.moveLimit);
  for (const id of Object.keys(limite.used)) {
    if (!room.initiative?.entries?.some((e) => e.id === id && entradaVisivel(member, room, e)))
      delete limite.used[id];
  }
  const activeMembers = [];
  for (const atual of iniciativaAtivos(room)) {
    if (!entradaVisivel(member,room,atual)) continue;
    const token = atual.tokenId ? room.tokens.find((t) => t.id === atual.tokenId) : null;
    const ownerId = token?.ownerId ?? atual.ownerId ?? atual.memberId;
    if (!ehMestre(member) && ownerId !== member.id) continue;
    const budget = limiteDeMovimento(room,limite.cells,ownerId), used = limite.used[atual.id] || 0;
    activeMembers.push({ turnId:atual.id, name:atual.name, budget, used, remaining:Math.max(0,budget-used) });
  }
  return { ...limite, active:activeMembers[0] || null, activeMembers };
}


function normalizarReactions(lista) {
  const out = [];
  for (const r of Array.isArray(lista) ? lista : []) {
    if (!isObj(r) || !str(r.id, 80)) continue;
    out.push({ id: r.id, fromId: r.fromId || null, fromName: str(r.fromName, 80) || "",
      kind: ["contra-ataque", "esquiva", "bloqueio", "outra"].includes(r.kind) ? r.kind : "contra-ataque",
      targetTokenId: r.targetTokenId || null, targetName: str(r.targetName, 80) || "",
      attackMod: intIn(r.attackMod ?? 0, -99, 99) ?? 0,
      damageSides: [4, 6, 8, 10, 12, 20].includes(r.damageSides) ? r.damageSides : 6,
      damageCount: intIn(r.damageCount ?? 1, 1, 10) ?? 1,
      damageMod: intIn(r.damageMod ?? 0, -99, 99) ?? 0,
      text: str(r.text, 200) || "",
      status: ["pendente", "confirmada", "recusada"].includes(r.status) ? r.status : "pendente",
      result: isObj(r.result) ? r.result : null,
      createdAt: r.createdAt || now(), resolvedAt: r.resolvedAt || null });
    if (out.length >= 40) break;
  }
  return out;
}
function reactionsPara(member, room) {
  if (!normalizarPlugins(room.plugins).reaction) return null;
  const lista = normalizarReactions(room.reactions);
  if (ehMestre(member)) return lista;
  return lista.filter((r) => r.fromId === member.id || r.status !== "pendente");
}


function normalizarTerrain(lista) {
  const out = [];
  for (const z of Array.isArray(lista) ? lista : []) {
    if (!isObj(z) || !str(z.id, 80)) continue;
    const x = num(z.x), y = num(z.y), w = num(z.w), h = num(z.h);
    if (x === null || y === null || !w || !h || w <= 0 || h <= 0) continue;
    out.push({ id: z.id,
      kind: ["cobertura", "dificil", "perigoso"].includes(z.kind) ? z.kind : "cobertura",
      name: str(z.name, 80) || "", x, y, w: Math.min(w, 20000), h: Math.min(h, 20000),
      secret: z.secret === true });
    if (out.length >= 60) break;
  }
  return out;
}
function terrainPara(member, room) {
  if (!normalizarPlugins(room.plugins).terrain) return null;
  if (!ehMestre(member) && room.curtain) return [];
  const zonas = normalizarTerrain(room.terrain);
  return ehMestre(member) ? zonas : zonas.filter((z) => !z.secret);
}
function zonaDoToken(room, token, kind) {
  if (!token || !normalizarPlugins(room.plugins).terrain) return null;
  return normalizarTerrain(room.terrain).find((z) => z.kind === kind &&
    token.x >= z.x && token.x <= z.x + z.w && token.y >= z.y && token.y <= z.y + z.h) || null;
}
function bonusCobertura(room, token) {
  return zonaDoToken(room, token, "cobertura") ? 2 : 0;
}


function normalizarBackpack(bruto) {
  const capacities = {};
  if (isObj(bruto?.capacities)) for (const [k, v] of Object.entries(bruto.capacities)) {
    const n = num(v); if (n !== null && n > 0) capacities[k] = Math.min(n, 10000);
  }
  return { capacity: Math.max(1, Math.min(10000, num(bruto?.capacity) ?? 30)), capacities };
}
function cargaMochila(room, memberId) {
  return normalizarEquipamentos(room.equipment)
    .filter((e) => e.ownerId === memberId)
    .reduce((a, e) => a + (e.weight || 0), 0);
}
function backpackPara(member, room) {
  if (!normalizarPlugins(room.plugins).backpack) return null;
  const cfg = normalizarBackpack(room.backpack);
  const loads = {};
  for (const m of room.members.filter((x) => !x.kicked)) {
    const capacity = cfg.capacities[m.id] ?? cfg.capacity;
    const load = Math.round(cargaMochila(room, m.id) * 10) / 10;
    loads[m.id] = { load, capacity,
      status: load > capacity * 1.5 ? "sobrecarregado" : load > capacity ? "pesado" : "leve" };
  }
  return { capacity: cfg.capacity, capacities: cfg.capacities, loads };
}


const SURVIVAL_KINDS = ["fome", "sono", "sanidade"];
function normalizarSurvival(bruto) {
  const out = {};
  if (isObj(bruto)) for (const [mid, v] of Object.entries(bruto)) {
    if (!isObj(v)) continue;
    out[mid] = {};
    for (const k of SURVIVAL_KINDS)
      out[mid][k] = Math.max(0, Math.min(10, intIn(v[k] ?? 10, 0, 10) ?? 10));
  }
  return out;
}
function survivalPara(member, room) {
  if (!normalizarPlugins(room.plugins).survival) return null;
  const dados = normalizarSurvival(room.survival);
  const out = {};
  for (const m of room.members.filter((x) => !x.kicked))
    out[m.id] = dados[m.id] || { fome: 10, sono: 10, sanidade: 10 };
  return out;
}


function normalizarFactions(lista) {
  const out = [];
  for (const f of Array.isArray(lista) ? lista : []) {
    if (!isObj(f) || !str(f.id, 80) || !str(f.name, 80)) continue;
    out.push({ id: f.id, name: str(f.name, 80), icon: str(f.icon, 8) || "🏳",
      rep: Math.max(-10, Math.min(10, intIn(f.rep ?? 0, -10, 10) ?? 0)),
      note: str(f.note, 300) || "", secret: f.secret === true });
    if (out.length >= 40) break;
  }
  return out;
}
function factionsPara(member, room) {
  if (!normalizarPlugins(room.plugins).factions) return null;
  const lista = normalizarFactions(room.factions);
  return ehMestre(member) ? lista : lista.filter((f) => !f.secret);
}
function rotuloRep(rep) {
  return rep <= -7 ? "inimigos" : rep <= -3 ? "hostis" : rep < 3 ? "neutros"
    : rep < 7 ? "amigáveis" : "aliados";
}


/* Gerador próprio: listas escritas pra casa, sorteio oficial no servidor. */
const NOMES_INICIO = ["Ka", "Mi", "Tho", "Ra", "Lu", "Ze", "Ari", "Bel", "Cor", "Dra",
  "El", "Fen", "Gal", "Hel", "Ivo", "Jor", "Kel", "Lor", "Mor", "Nin", "Or", "Pel",
  "Quin", "Ryn", "Sel", "Tor", "Ul", "Val", "Wil", "Xan", "Yor", "Zar"];
const NOMES_MEIO = ["a", "e", "i", "o", "an", "en", "il", "or", "ur", "ae", "ia", "on"];
const NOMES_FIM = ["dor", "mir", "las", "nor", "ric", "son", "tha", "vik", "wen", "zor",
  "belle", "ford", "grim", "hart", "is", "ka", "lyn", "mar", "nis", "ra", "tus", "va"];
const SOBRENOMES = ["da Ponte", "do Vale", "Pedra Alta", "Rio Bravo", "da Névoa",
  "Sete Ventos", "do Farol", "Mão Leve", "Olho Vivo", "da Floresta", "Três Torres",
  "do Porto", "Coração Bravo", "da Estrada", "Lua Cheia", "do Mercado"];
const LOOT_COMUM = ["moedas antigas", "corda de 15m", "tocha que não apaga no vento",
  "chave enferrujada", "mapa rasgado", "frasco de óleo", "anzol de prata",
  "sino pequeno", "dado viciado", "lenço bordado", "pedra de amolar", "vela perfumada"];
const LOOT_RARO = ["anel que esquenta perto de magia", "botas silenciosas",
  "frasco de cura menor", "lente que revela tinta invisível", "capa remendada da sorte",
  "adaga de osso de dragão", "bússola que aponta pro perigo", "saco que nunca rasga"];
const LOOT_LENDARIO = ["espada que sussurra o nome do dono", "coroa partida do rei sem nome",
  "ovo morno de criatura desconhecida", "livro que escreve sozinho à meia-noite",
  "chave que abre uma porta que ainda não existe"];
function gerarNome() {
  const pick = (lista) => lista[crypto.randomInt(lista.length)];
  return pick(NOMES_INICIO) + pick(NOMES_MEIO) + pick(NOMES_FIM) +
    (crypto.randomInt(3) === 0 ? " " + pick(SOBRENOMES) : "");
}
function gerarLoot() {
  const roll = crypto.randomInt(100);
  const pick = (lista) => lista[crypto.randomInt(lista.length)];
  if (roll >= 95) return { rarity: "lendário", item: pick(LOOT_LENDARIO), gold: 100 + crypto.randomInt(400) };
  if (roll >= 70) return { rarity: "raro", item: pick(LOOT_RARO), gold: 20 + crypto.randomInt(80) };
  return { rarity: "comum", item: pick(LOOT_COMUM), gold: 1 + crypto.randomInt(20) };
}


function normalizarPoll(bruto) {
  if (!isObj(bruto) || !str(bruto.id, 80) || !str(bruto.question, 200)) return null;
  const options = (Array.isArray(bruto.options) ? bruto.options : [])
    .map((o) => str(o, 80)).filter(Boolean).slice(0, 6);
  if (options.length < 2) return null;
  const votes = {};
  if (isObj(bruto.votes)) for (const [mid, idx] of Object.entries(bruto.votes)) {
    const i = intIn(idx, 0, options.length - 1);
    if (i !== null) votes[mid] = i;
  }
  return { id: bruto.id, question: str(bruto.question, 200), options, votes,
    closed: bruto.closed === true, createdAt: bruto.createdAt || now() };
}
function pollPara(member, room) {
  if (!normalizarPlugins(room.plugins).poll) return null;
  const poll = normalizarPoll(room.poll);
  if (!poll) return null;
  const counts = poll.options.map((_, i) =>
    Object.values(poll.votes).filter((v) => v === i).length);
  return { ...poll, counts, myVote: poll.votes[member.id] ?? null,
    totalVotes: Object.keys(poll.votes).length };
}

function normalizarBestiario(lista) {
  if (!Array.isArray(lista)) return [];
  const out = [];
  for (const b of lista) {
    if (!isObj(b)) continue;
    const id = str(b.id, 80), name = str(b.name ?? b.nome, 80);
    const hpMax = intIn(b.hpMax ?? b.hp?.max ?? b.vida ?? 10, 1, 9999);
    if (!id || !name || hpMax === null) continue;
    const defense = b.defense === null || b.defense === undefined ? null : intIn(b.defense ?? b.defesa, -99, 999);
    if (defense === null && b.defense !== null && b.defense !== undefined) continue;
    out.push({ id, name, hpMax, defense,
      phrase: str(b.phrase ?? b.frase, 140) || null,
      image: typeof b.image === "string" && b.image.length <= 900000 &&
        /^(data:image\/(png|jpe?g|webp|svg\+xml)[;,]|https?:\/\/|\/)/.test(b.image) ? b.image : null,
      size: intIn(b.size ?? 96, 24, 600) ?? 96,
      createdAt: typeof b.createdAt === "string" ? b.createdAt : now() });
    if (out.length >= 200) break;
  }
  return out;
}
function normalizarMapaMundi(bruto) {
  if (!isObj(bruto)) return null;
  const image = typeof bruto.image === "string" && bruto.image.length <= 4000000 &&
    /^(data:image\/(png|jpe?g|webp|svg\+xml)[;,]|https?:\/\/|\/)/.test(bruto.image) ? bruto.image : null;
  const regions = [];
  for (const r of Array.isArray(bruto.regions) ? bruto.regions : []) {
    if (!isObj(r)) continue;
    const id = str(r.id, 80), name = str(r.name ?? r.nome, 80);
    const x = num(r.x), y = num(r.y);
    if (!id || !name || x === null || y === null || x < 0 || x > 100 || y < 0 || y > 100) continue;
    regions.push({ id, name, x, y,
      mapImage: typeof r.mapImage === "string" && r.mapImage.length <= 4000000 &&
        /^(data:image\/(png|jpe?g|webp|svg\+xml)[;,]|https?:\/\/|\/)/.test(r.mapImage) ? r.mapImage : null,
      handoutId: str(r.handoutId, 80) || null,
      note: str(r.note ?? r.nota, 300) || null });
    if (regions.length >= 100) break;
  }
  return image || regions.length ? { image, regions } : null;
}
function mapaMundiPara(member, room) {
  if (!normalizarPlugins(room.plugins).worldmap || (room.curtain && !ehMestre(member))) return null;
  const wm = normalizarMapaMundi(room.worldMap);
  if (!wm) return null;
  if (ehMestre(member)) return clone(wm);
  // Jogador vê o mundo e as regiões; o mapa interno é spoiler até o mestre abrir.
  return { image: wm.image, regions: wm.regions.map((r) => ({
    id: r.id, name: r.name, x: r.x, y: r.y, note: r.note,
    handoutId: r.handoutId, mapImage: null, hasMap: !!r.mapImage })) };
}
function normalizarHistorico(lista) {
  if (!Array.isArray(lista)) return [];
  return lista.filter((h) => isObj(h) && str(h.id, 80) && str(h.text, 500))
    .slice(-500).map(clone);
}
function registrarHistorico(room, kind, text, extra = {}) {
  room.history = normalizarHistorico(room.history);
  room.history.push({ id: uid(), kind, text: String(text).slice(0, 500),
    createdAt: now(), revision: room.revision, ...extra });
  if (room.history.length > 500) room.history.splice(0, room.history.length - 500);
}
function historicoPara(member, room) {
  if (!normalizarPlugins(room.plugins).history) return [];
  return normalizarHistorico(room.history).filter((h) => {
    if (h.secret && !ehMestre(member)) return false;
    if (Array.isArray(h.onlyIds) && !h.onlyIds.includes(member.id)) return false;
    return true;
  }).map(clone);
}


// ------------------------------------------------ habilidades/magias custom
// Construtor estilo Foundry: nome, ícone, dado, tabela por faixa, custo,
// alvo/área e VFX. Magia usa o mesmo construtor + escola/alcance/duração.
function normalizarFaixas(bruto) {
  if (!Array.isArray(bruto)) return null;
  const out = [];
  for (const f of bruto) {
    if (!isObj(f)) return null;
    const min = intIn(f.min ?? f.de, -1000, 1000);
    const max = intIn(f.max ?? f.ate ?? f.até, -1000, 1000);
    const label = str(f.label ?? f.texto ?? f.efeito, 160);
    const hpDelta = f.hpDelta === undefined || f.hpDelta === null || f.hpDelta === ""
      ? 0 : intIn(f.hpDelta, -9999, 9999);
    if (min === null || max === null || min > max || !label || hpDelta === null) return null;
    out.push({ min, max, label, hpDelta });
    if (out.length > 20) return null;
  }
  return out.length ? out.sort((a, b) => a.min - b.min) : null;
}
function normalizarHabilidade(bruto) {
  if (!isObj(bruto)) return null;
  const id = str(bruto.id, 80), ownerId = str(bruto.ownerId, 80);
  const name = str(bruto.name ?? bruto.nome, 80);
  const sides = intIn(bruto.sides ?? bruto.dado ?? 20, 2, 1000);
  const modifier = intIn(bruto.modifier ?? bruto.modificador ?? 0, -1000, 1000);
  const ranges = normalizarFaixas(bruto.ranges ?? bruto.faixas);
  const kindRaw = semAcento(bruto.kind ?? bruto.tipo ?? "habilidade");
  const kind = ["magia", "spell"].includes(kindRaw) ? "magia" : "habilidade";
  const targetRaw = semAcento(bruto.targetMode ?? bruto.alvo ?? "nenhum");
  const targetMode = { nenhum: "nenhum", none: "nenhum", eu: "eu", self: "eu",
    um: "um", one: "um", alvo: "um", area: "area" }[targetRaw];
  const cost = intIn(bruto.cost ?? bruto.custo ?? 0, 0, 100000);
  const vfxId = str(bruto.vfxId, 60);
  if (!id || !ownerId || !name || sides === null || modifier === null ||
      !ranges || !targetMode || cost === null) return null;
  if (vfxId && !/^[a-z]{3,20}-[1-6]$/.test(vfxId)) return null;
  const iconRaw = typeof bruto.icon === "string" ? bruto.icon.trim() : "";
  return { id, ownerId, name, kind, sides, modifier, ranges, targetMode, cost,
    icon: iconRaw && [...iconRaw].length <= 8 ? iconRaw : (kind === "magia" ? "🔮" : "✦"),
    resourceName: str(bruto.resourceName ?? bruto.recurso, 60) || null,
    school: str(bruto.school ?? bruto.escola ?? bruto.elemento, 60) || null,
    range: str(bruto.range ?? bruto.alcance, 60) || null,
    area: str(bruto.area, 60) || null,
    duration: str(bruto.duration ?? bruto.duracao, 60) || null,
    vfxId: vfxId || null,
    createdAt: typeof bruto.createdAt === "string" ? bruto.createdAt : now() };
}
function normalizarHabilidades(lista) {
  if (!Array.isArray(lista)) return [];
  const vistos = new Set(), out = [];
  for (const item of lista) {
    const h = normalizarHabilidade(item);
    if (!h || vistos.has(h.id)) continue;
    vistos.add(h.id); out.push(h);
    if (out.length >= 300) break;
  }
  return out;
}
function normalizarUsosHabilidade(lista) {
  if (!Array.isArray(lista)) return [];
  return lista.filter((u) => isObj(u) && str(u.id, 80) && str(u.authorId, 80) &&
    ["pending", "confirmed", "rejected", "done"].includes(u.status)).slice(-50).map(clone);
}
function habilidadesPara(member, room) {
  if (!normalizarPlugins(room.plugins).abilities) return [];
  return normalizarHabilidades(room.abilities)
    .filter((h) => ehMestre(member) || h.ownerId === member.id).map(clone);
}
function usosHabilidadePara(member, room) {
  if (!normalizarPlugins(room.plugins).abilities) return [];
  return normalizarUsosHabilidade(room.abilityUses)
    .filter((u) => ehMestre(member) || u.authorId === member.id).map(clone);
}
function blocoRecurso(sheet, nome) {
  if (!isObj(sheet) || !nome) return null;
  const alvo = semAcento(nome);
  for (const lista of blocosDaFicha(sheet)) {
    const bloco = lista.find((b) => isObj(b) && nomeBloco(b) === alvo &&
      num(b.valor ?? b.value ?? b.current) !== null);
    if (bloco) return bloco;
  }
  return null;
}
function mexerRecurso(sheet, nome, delta) {
  const bloco = blocoRecurso(sheet, nome);
  if (!bloco) return null;
  const atual = num(bloco.valor ?? bloco.value ?? bloco.current);
  const novo = atual + delta;
  for (const lista of blocosDaFicha(sheet)) for (const b of lista) {
    if (isObj(b) && b.id === bloco.id) { b.valor = novo; b.value = novo; }
  }
  return novo;
}


function normalizarEquipamentos(lista) {
  if (!Array.isArray(lista)) return [];
  const out = [], vistos = new Set();
  for (const e of lista) {
    if (!isObj(e)) continue;
    const id = str(e.id, 80), ownerId = str(e.ownerId, 80);
    const name = str(e.name ?? e.nome, 80);
    const bonus = intIn(e.bonus ?? 0, -1000, 1000);
    const weight = e.weight === undefined ? 0 : num(e.weight ?? e.peso);
    if (!id || !ownerId || !name || bonus === null || weight === null || weight < 0 || weight > 10000) continue;
    if (vistos.has(id)) continue;
    vistos.add(id);
    out.push({ id, ownerId, name, bonus, weight,
      slot: str(e.slot, 40) || "geral",
      target: str(e.target ?? e.alvo, 60) || "ataque",
      equipped: e.equipped === true,
      createdAt: typeof e.createdAt === "string" ? e.createdAt : now() });
    if (out.length >= 500) break;
  }
  return out;
}
function equipamentosPara(member, room) {
  if (!normalizarPlugins(room.plugins).equipment) return [];
  return normalizarEquipamentos(room.equipment)
    .filter((e) => ehMestre(member) || e.ownerId === member.id).map(clone);
}
function bonusEquipamento(room, ownerId, alvo) {
  if (!ownerId || !normalizarPlugins(room.plugins).equipment) return 0;
  const alvoNorm = semAcento(alvo || "");
  return normalizarEquipamentos(room.equipment)
    .filter((e) => e.ownerId === ownerId && e.equipped && semAcento(e.target) === alvoNorm)
    .reduce((soma, e) => soma + e.bonus, 0);
}

// VFX persistentes são apenas marcadores cênicos. A lista é filtrada antes de sair do servidor.
const MAX_VFX_PINS = 24;
const VFX_PIN_LIFETIMES = new Set([0, 15, 60, 180, 600]);
const VFX_PIN_LAYOUTS = new Set(["impacto", "aura", "onda"]);
const VFX_PIN_TINTS = new Set(["original", "rubra", "glacial", "esmeralda", "violeta", "dourada"]);
const coordenadaVfxPin = (value) => Number.isFinite(value) && value >= -20000 && value <= 40000;
function normalizarVidaVfx(bruto) {
  if (!isObj(bruto)) return null;
  if (bruto.kind === "turn") {
    const id = str(bruto.turnId, 80);
    const round = bruto.round;
    return id && Number.isSafeInteger(round) && round >= 1 ? { kind: "turn", turnId: id, round } : null;
  }
  if (bruto.kind === "condition") {
    const id = str(bruto.conditionId, 80);
    return id ? { kind: "condition", conditionId: id } : null;
  }
  return null;
}
function normalizarVfxPins(lista, tokens, agora = Date.now()) {
  const out = [], ids = new Set(), tokenIds = new Set(tokens.map((t) => t.id));
  for (const p of Array.isArray(lista) ? lista.slice(0, MAX_VFX_PINS * 2) : []) {
    if (!isObj(p) || !str(p.id, 80) || ids.has(p.id) ||
        typeof p.vfxId !== "string" || !/^[a-z]{3,20}-[1-6]$/.test(p.vfxId)) continue;
    if (!Number.isFinite(p.createdAt) || p.createdAt < 0 ||
        (p.expiresAt !== null && (!Number.isFinite(p.expiresAt) || p.expiresAt <= agora ||
           p.expiresAt <= p.createdAt || p.expiresAt - p.createdAt > 600000))) continue;
    const tokenId = str(p.tokenId, 80) || null;
    if (tokenId ? !tokenIds.has(tokenId) : (!coordenadaVfxPin(p.x) || !coordenadaVfxPin(p.y))) continue;
    const style = isObj(p.style) ? p.style : {};
    const lifetime = normalizarVidaVfx(p.lifetime);
    if (p.lifetime != null && (!lifetime || p.expiresAt !== null ||
       (lifetime.kind === "condition" && !tokenId))) continue;
    ids.add(p.id);
    out.push({ id: p.id, vfxId: p.vfxId, ...(tokenId ? { tokenId } : { x: p.x, y: p.y }),
      private: p.private === true, createdAt: p.createdAt, expiresAt: p.expiresAt,
      ...(lifetime ? { lifetime } : {}),
      style: { layout: VFX_PIN_LAYOUTS.has(style.layout) ? style.layout : "aura",
        tint: VFX_PIN_TINTS.has(style.tint) ? style.tint : "original",
        scale: Number.isFinite(style.scale) && style.scale >= .55 && style.scale <= 1.8 ? style.scale : 1 } });
    if (out.length >= MAX_VFX_PINS) break;
  }
  return out;
}
function vfxPinVisivel(member, room, pin) {
  if (ehMestre(member)) return true;
  if (pin.private || room.curtain) return false;
  if (!pin.tokenId) return true;
  const token = room.tokens.find((t) => t.id === pin.tokenId);
  return !!token && tokenVisivel(member, room, token);
}
function vfxPersistentesAtivos(room) {
  const ini = room.initiative;
  return normalizarVfxPins(room.vfxPins, room.tokens).filter((p) => {
    if (!p.lifetime) return true;
    if (p.lifetime.kind === "turn") return p.lifetime.turnId === ini?.turnId && p.lifetime.round === ini?.round &&
      ini.entries.some((e) => e.id === ini.turnId);
    const token = room.tokens.find((t) => t.id === p.tokenId);
    return token?.conditions?.some((c) => c.id === p.lifetime.conditionId) === true;
  });
}
function vfxPinsPara(member, room) {
  if (room.curtain && !ehMestre(member)) return [];
  return vfxPersistentesAtivos(room).filter((pin) => vfxPinVisivel(member, room, pin)).map((pin) => {
    const { lifetime, ...publico } = pin;
    if (!lifetime) return publico;
    if (lifetime.kind === "condition") {
      const nome = room.tokens.find((t) => t.id === pin.tokenId)?.conditions?.find((c) => c.id === lifetime.conditionId)?.nome;
      return { ...publico, lifetimeMode: "condition", ...(nome ? { conditionName: nome } : {}) };
    }
    return { ...publico, lifetimeMode: "turn" }; // identifica duração sem revelar o turno oculto do mestre
  });
}
function removerVfxDoMapa(room) {
  room.vfxPins = vfxPersistentesAtivos(room).filter((pin) => pin.tokenId);
}

// ------------------------------------------------- exportar/importar campanha
// Arquivo do mestre: conteúdo da campanha, NUNCA hostKey, sessão, senha,
// chat, sussurro, rolagem ou nota pessoal de diário.
function exportarCampanha(room) {
  return {
    format: "frontiers-campaign", version: 2, exportedAt: now(),
    name: room.name,
    members: room.members.filter((m) => !m.kicked)
      .map((m) => ({ id: m.id, name: m.name, role: m.role })),
    map: clone(room.map ?? null), tokens: clone(room.tokens || []),
    preparedScenes: clone(listaCenas(room)),
    activePreparedSceneId: room.activePreparedSceneId ?? null,
    sceneReturn: clone(room.sceneReturn ?? null),
    trilha: trilhaPausadaDaCena(room),
    vfxPins: vfxPersistentesAtivos(room),
    walls: clone(room.walls || []), doors: clone(room.doors || []),
    vision: typeof room.vision === "boolean" ? room.vision : null, visionShared: room.visionShared === true,
    handouts: clone(room.handouts || []), secrets: clone(normalizarSegredos(room.secrets)),
    sheets: clone(room.sheets || {}), weather: clone(room.weather ?? null),
    music: clone(room.music ?? null), ambience: clone(room.ambience ?? null),
    calendar: clone(normalizarCalendario(room.calendar)),
    journalSummary: clone(normalizarDiario(room.journal).summary),
    initiative: clone(room.initiative), fog: clone(normalizarNevoa(room.fog)),
    fogScene: nevoaCenaAtiva(room), fogScenes: arquivoNevoa(room.fogScenes, nevoaCenaAtiva(room)),
    clocks: clone(normalizarRelogios(room.clocks)),
    macros: clone(normalizarMacros(room.macros)),
    shop: clone(normalizarLoja(room.shop)), areas: clone(room.areas || []),
    drawings: clone(normalizarDesenhos(room.drawings)),
    props: clone(normalizarProps(room.props)),
    plugins: normalizarPlugins(room.plugins),
    bestiary: clone(normalizarBestiario(room.bestiary)),
    worldMap: clone(normalizarMapaMundi(room.worldMap)),
    skillTree: clone(normalizarSkillTree(room.skillTree)),
    quests: clone(normalizarQuests(room.quests)),
    moveLimit: clone(normalizarMoveLimit(room.moveLimit)),
    terrain: clone(normalizarTerrain(room.terrain)),
    abilities: clone(normalizarHabilidades(room.abilities)),
    equipment: clone(normalizarEquipamentos(room.equipment)),
  };
}
function importarCampanha(destino, member, bruto) {
  if (!isObj(bruto) || bruto.format !== "frontiers-campaign" || ![1, 2].includes(bruto.version))
    throw bad("Use um backup do Frontiers no formato v1 ou v2.");
  if (tamanhoCena(bruto) > MAX_BACKUP) throw bad("Campanha grande demais (máx. 72 MiB).");
  impedirTrocaEmCombate(destino);
  // Valida a cópia antes de substituir o tabuleiro. Não importa membros ou contas.
  const room = { ...destino };
  // Remapeia pessoas exportadas p/ quem está nesta mesa (nome+papel).
  const mapaIds = new Map();
  for (const antigo of Array.isArray(bruto.members) ? bruto.members : []) {
    if (!isObj(antigo) || !str(antigo.id, 80)) continue;
    const candidatos = room.members.filter((m) => !m.kicked && m.role === antigo.role &&
      (m.id === antigo.id || semAcento(m.name) === semAcento(antigo.name || "")));
    const atual = candidatos.find((m) => m.id === antigo.id) ||
      (candidatos.length === 1 ? candidatos[0] : antigo.role === "mestre" ? member : null);
    if (atual) mapaIds.set(antigo.id, atual.id);
  }
  const dono = (id) => (id && mapaIds.get(id)) || null;
  const lista = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
  function tokensDeBackup(items, cena = false) {
  // Nomes de donos ambíguos ou ausentes não ganham acesso por engano.
  const tokens = [], usados = new Set();
  for (const t of lista(items, cena ? 5000 : 500)) {
    const id = isObj(t) && str(t.id, 80);
    if (!id || usados.has(id)) {
      if (cena) throw bad("Token inválido ou duplicado numa cena do backup.");
      continue;
    }
    usados.add(id);
    const token = { ...clone(t), id };
    token.layer = camadaDe(token);
    token.ownerId = dono(token.ownerId);
    if (token.sheetId) token.sheetId = dono(token.sheetId);
    token.conditions = normalizarCondicoes(token.conditions);
    token.hp = normalizarVida(token.hp) ?? null;
    token.light = normalizarLuz(token.light) ?? null;
    if (!(typeof token.sightRangeM === "number" && token.sightRangeM >= 1.5 && token.sightRangeM <= 60)) delete token.sightRangeM;
    for (const campo of ["image", "img"]) {
      const v = token[campo];
      if (v != null && v !== "" && (typeof v !== "string" || v.length > 900000 ||
          !/^(data:image\/(png|jpe?g|webp|svg\+xml)[;,]|https?:\/\/|\/)/.test(v))) delete token[campo];
    }
    tokens.push(token);
  }
  if (cena && tokens.length !== items.length) throw bad("Cena do backup tem tokens demais.");
  return tokens;
  }
  function mapaDeBackup(v) {
    if (v === null || v === undefined) return null;
    if (!isObj(v)) throw bad("Mapa inválido no backup.");
    const image = v.image ?? null;
    if (image !== null && (typeof image !== "string" || image.length > 12 * 1024 * 1024 ||
        !/^(data:image\/|https?:\/\/|\/)/.test(image))) throw bad("Imagem de mapa inválida no backup.");
    const g = isObj(v.grid) ? v.grid : {};
    return { image, ...(image === null && v.blank === true ? { blank: true } : {}),
      grid: { size: num(g.size) ?? 50, offsetX: num(g.offsetX) ?? 0, offsetY: num(g.offsetY) ?? 0,
        visible: g.visible !== false, metersPerCell: Math.max(.1, Math.min(100, num(g.metersPerCell) ?? 1.5)),
        diagonal: g.diagonal === "one-cell" ? "one-cell" : "euclidean" } };
  }
  function tabuleiroDeBackup(v) {
    if (!isObj(v) || ![v.tokens, v.walls, v.doors, v.areas, v.drawings, v.props].every(Array.isArray))
      throw bad("Uma cena do backup está incompleta.");
    if (tamanhoCena(v) > CENA_BYTES) throw bad("Uma cena do backup excede o limite de 18 MiB.");
    const map = mapaDeBackup(v.map), tokens = tokensDeBackup(v.tokens, true);
    return { map, tokens, walls: paredesDeBackup(v.walls), doors: portasDeBackup(v.doors),
      fog: normalizarNevoa(v.fog), fogScene: chaveNevoaCena(v.fogScene) || chaveNevoaImagem(map?.image),
      vision: typeof v.vision === "boolean" ? v.vision : null, visionShared: v.visionShared === true,
      areas: areasDeBackup(v.areas), drawings: remapearDesenhos(v.drawings), props: remapearProps(v.props),
      terrain: normalizarTerrain(v.terrain), weather: isObj(v.weather) ? clone(v.weather) : null,
      vfxPins: normalizarVfxPins(v.vfxPins, tokens),
      ...(isObj(v.trilha) ? { trilha: normalizarTrilha({ ...v.trilha, startedAt: null }) } : {}) };
  }
  function paredesDeBackup(v) {
    return lista(v, 2000).filter((w) => isObj(w) &&
      ["x1","y1","x2","y2"].every((k) => typeof w[k] === "number" && Number.isFinite(w[k])))
      .map(({x1,y1,x2,y2}) => ({x1,y1,x2,y2}));
  }
  function portasDeBackup(v) {
    return lista(v, 500).flatMap((d) => {
      const id = isObj(d) && str(d.id, 80);
      if (!id) return [];
      const real = (x) => typeof x === "number" && Number.isFinite(x);
      const {x1,y1,x2,y2,x,y} = d, open = d.open === true;
      if ([x1,y1,x2,y2].every(real) && Math.hypot(x2-x1,y2-y1) >= 12)
        return [{id,x1,y1,x2,y2,x:(x1+x2)/2,y:(y1+y2)/2,open}];
      return [x,y].every(real) ? [{id,x,y,open}] : [];
    });
  }
  const areasDeBackup = (v) => lista(v, 300).filter(isObj)
    .map((a) => ({ ...clone(a), ownerId: dono(a.ownerId) || member.id }));
  const remapearDesenhos = (v) => normalizarDesenhos(lista(v, 1000)
    .map((d) => isObj(d) ? { ...d, ownerId: dono(d.ownerId) || member.id } : d));
  const remapearProps = (v) => normalizarProps(lista(v, 500)
    .map((d) => isObj(d) ? { ...d, ownerId: dono(d.ownerId) || member.id } : d));
  const tokens = tokensDeBackup(bruto.tokens);
  const sheets = {};
  if (isObj(bruto.sheets)) for (const [antigoId, sheet] of Object.entries(bruto.sheets)) {
    const novoId = dono(antigoId);
    if (novoId && isObj(sheet) && JSON.stringify(sheet).length <= 1024 * 1024)
      sheets[novoId] = clone(sheet);
  }
  const handouts = lista(bruto.handouts, 200).filter((h) => isObj(h) && str(h.id, 80) && str(h.title, 200))
    .map((h) => ({ ...clone(h),
      revealedTo: h.revealedTo === "todos" ? "todos"
        : (Array.isArray(h.revealedTo) ? h.revealedTo.map(dono).filter(Boolean) : []) }));
  const comDono = (itens, max) => lista(itens, max)
    .filter((i) => isObj(i) && dono(i.ownerId))
    .map((i) => ({ ...clone(i), ownerId: dono(i.ownerId) }));
  room.name = str(bruto.name, 80) || room.name;
  room.map = mapaDeBackup(bruto.map);
  room.tokens = tokens;
  room.vfxPins = normalizarVfxPins(bruto.vfxPins, tokens);
  room.walls = paredesDeBackup(bruto.walls);
  room.doors = portasDeBackup(bruto.doors);
  room.vision = typeof bruto.vision === "boolean" ? bruto.vision : null;
  room.visionShared = bruto.visionShared === true;
  room.handouts = handouts;
  room.secrets = normalizarSegredos(bruto.secrets);
  room.sheets = sheets;
  room.weather = isObj(bruto.weather) ? clone(bruto.weather) : null;
  room.music = isObj(bruto.music) ? clone(bruto.music) : null;
  room.ambience = isObj(bruto.ambience) ? clone(bruto.ambience) : null;
  room.calendar = normalizarCalendario(bruto.calendar);
  room.journal = { summary: isObj(bruto.journalSummary) ? clone(bruto.journalSummary) : null, entries: [] };
  room.fog = normalizarNevoa(bruto.fog);
  room.fogScene = chaveNevoaCena(bruto.fogScene) || chaveNevoaImagem(room.map?.image);
  room.fogScenes = arquivoNevoa(bruto.fogScenes, room.fogScene);
  room.clocks = normalizarRelogios(bruto.clocks);
  room.macros = normalizarMacros(comDono(bruto.macros, 300));
  room.macroUses = []; room.abilityUses = []; room.groupRoll = null;
  room.shop = normalizarLoja(bruto.shop);
  room.areas = areasDeBackup(bruto.areas);
  room.drawings = remapearDesenhos(bruto.drawings);
  room.props = remapearProps(bruto.props);
  room.plugins = { ...normalizarPlugins(bruto.plugins), export: true };
  room.bestiary = normalizarBestiario(bruto.bestiary);
  room.worldMap = normalizarMapaMundi(bruto.worldMap);
  // Esses módulos já fazem parte do backup v1. Não mantenha os dados
  // do destino ao restaurar uma cópia da campanha.
  room.skillTree = normalizarSkillTree(bruto.skillTree);
  room.skillTree.unlocked = Object.fromEntries(Object.entries(room.skillTree.unlocked)
    .filter(([id]) => dono(id)).map(([id, nodes]) => [dono(id), nodes]));
  room.quests = normalizarQuests(bruto.quests);
  room.moveLimit = normalizarMoveLimit(bruto.moveLimit);
  room.terrain = normalizarTerrain(bruto.terrain);
  room.abilities = normalizarHabilidades(comDono(bruto.abilities, 300));
  room.equipment = normalizarEquipamentos(comDono(bruto.equipment, 500));
  const ini = isObj(bruto.initiative) ? bruto.initiative : {};
  const entries = lista(ini.entries, 100).filter((e) => isObj(e) && str(e.id, 80) &&
      (!e.tokenId || tokens.some((t) => t.id === e.tokenId)))
      .map((e) => ({ ...clone(e), memberId: dono(e.memberId), ownerId: dono(e.ownerId),
        rollId: null, callId: null }));
  room.initiative = { round: intIn(ini.round ?? 1, 1, 9999) ?? 1,
    turnId: entries.some((e) => e.id === ini.turnId) ? ini.turnId : null, entries, advanced: ini.advanced === true || Number(ini.round) > 1,
    pendingUngroup: [...new Set(lista(ini.pendingUngroup, 60).filter((id)=>typeof id==="string" && entries.some((e)=>e.groupId===id)))],
    ...(Array.isArray(ini.actedEntryIds) ? { actedEntryIds: [...new Set(lista(ini.actedEntryIds, 60)
      .filter((id) => typeof id === "string" && entries.some((e) => e.id === id)))] } : {}),
    // A rodada é retomada, mas não relançamos um relógio antigo do backup.
    call: null, timer: { on: false, seconds: intIn(ini.timer?.seconds ?? 60, 10, 600) ?? 60,
      endsAt: null, turnId: null } };
  room.activePreparedSceneId = null;
  room.sceneReturn = null;
  if (bruto.version === 2) {
    if (!Array.isArray(bruto.preparedScenes) || bruto.preparedScenes.length > MAX_CENAS_PRONTAS)
      throw bad("Lista de cenas inválida no backup.");
    const ids = new Set();
    let bytes = 0;
    room.preparedScenes = bruto.preparedScenes.map((scene) => {
      const id = str(scene?.id, 36), name = str(scene?.name, 64);
      if (!id || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id) || ids.has(id) || !name)
        throw bad("Uma cena do backup está sem nome ou com identificador inválido.");
      ids.add(id);
      bytes += tamanhoCena(scene.board ?? null);
      if (bytes > CENAS_BYTES) throw bad("A biblioteca de cenas excede 32 MiB.");
      const savedAt = typeof scene.savedAt === "string" && Number.isFinite(Date.parse(scene.savedAt))
        ? new Date(scene.savedAt).toISOString() : now();
      return { id, name, savedAt, board: tabuleiroDeBackup(scene.board) };
    });
    room.activePreparedSceneId = ids.has(bruto.activePreparedSceneId) ? bruto.activePreparedSceneId : null;
    if (bruto.sceneReturn != null) {
      room.sceneReturn = { board: tabuleiroDeBackup(bruto.sceneReturn.board),
        activeId: ids.has(bruto.sceneReturn.activeId) ? bruto.sceneReturn.activeId : null };
    }
    room.trilha = normalizarTrilha({ ...bruto.trilha, startedAt: null, seq: normalizarTrilha(destino.trilha).seq + 1 });
  }
  room.boardEpoch = uid();
  room.vfxPins = vfxPersistentesAtivos(room);
  for (const t of room.tokens) sincronizarVidaDoToken(room, t);
  registrarHistorico(room, "campanha", "📦 Campanha importada pelo mestre.");
  Object.assign(destino, room);
}

/** Estado completo da sala, filtrado para esta pessoa. */
// Somente os campos públicos dos participantes. Não remonte o mapa para atualizar presença.
function membrosPublicos(room) {
  const online = new Set([...(sseClients.get(room.code) || [])].map((c) => c.memberId));
  return room.members.filter((m) => !m.kicked).map((m) => ({
    id: m.id, name: m.name, role: m.role, diceSkin: skinDado(m.diceSkin), diceMode: modoDado(m.diceMode), online: online.has(m.id),
  }));
}

function avisarPresenca(room) {
  const members = membrosPublicos(room);
  broadcast(room, "members", () => ({ members }));
}

// VFX de poderes: transporte efêmero. Nada entra em sala/campanha, chat ou histórico.
const POWERS_RULES_VERSION = 1;
const POWERS_STABLE_FORMS = new Set(["EU", "ZONA", "ELO", "MURO", "SER"]);
const POWERS_AUDIT_TTL = 20 * 60 * 1000;
const powersRooms = new WeakMap();
let powersCatalog;
// Identidades de exibição são públicas; autorização usa a capacidade aleatória
// vinculada ao lugar, nunca o memberId sozinho.
function emitirSegredoPoder(member) {
  const token = crypto.randomBytes(32).toString("base64url");
  const previous=member.powersSeatHash;
  if(member.profileOwnerId&&previous)member.powersSeatHashes=[previous,...(member.powersSeatHashes||[])].slice(0,7);
  member.powersSeatHash = crypto.createHash("sha256").update(token).digest("hex");
  return token;
}
function cookiePoder(req, res, room, token) {
  res.setHeader("Set-Cookie", `fvtt_powers=${token}; Path=/api/rooms/${room.code}; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000`);
  ensureStudioGuest(req,res);
}
function sessaoPoderConfirmada(req, member) {
  const digest = member?.powersSeatHash;
  if (typeof digest !== "string" || !/^[a-f0-9]{64}$/.test(digest)) return false;
  const token = String(req.headers.cookie || "").match(/(?:^|;[ \t]*)fvtt_powers=([a-zA-Z0-9_-]{43})(?:;|$)/)?.[1];
  if (!token) return false;
  const raw=crypto.createHash("sha256").update(token).digest();
  return [digest,...(member.profileOwnerId?member.powersSeatHashes||[]:[])].some(h=>typeof h==="string"&&/^[a-f0-9]{64}$/.test(h)&&crypto.timingSafeEqual(raw,Buffer.from(h,"hex")));
}
function newestSeatDigest(req,member){
  const token=cookieValue(req,"fvtt_powers");
  const expected=member?.powersSeatHash;
  if(typeof token!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(token)||typeof expected!=="string"||!/^[a-f0-9]{64}$/.test(expected))return null;
  const h=digest(token);
  return crypto.timingSafeEqual(Buffer.from(h,"hex"),Buffer.from(expected,"hex"))?h:null;
}
function seatStreamValid(member,client){
  const h=client.seatDigest;
  return Boolean(h && [member.powersSeatHash,...(member.profileOwnerId?member.powersSeatHashes||[]:[])].includes(h));
}
function authorityStreamValid(room,member,client){
  if(!seatStreamValid(member,client))return false;
  if(!room.gmAuthority||member.id!==room.gmAuthority.seat)return true;
  const session=client.studioSession?sessoesConta.get(client.studioSession):null;
  const claimedOwner=client.authorityOwner;
  return client.powersVerified&&session&&session.expiresAt>Date.now()&&
    session.accountId===room.gmAuthority.account&&claimedOwner===session.accountId;
}
function requireTransferAuthority(req,room,member){
  if(transferBusy(room))throw new HttpError(409,"O papel de mestre está sendo transferido.","gm_transfer_busy");
  if(room.gmAuthority&&ehMestre(member)&&(
    member.id!==room.gmAuthority.seat||member.profileOwnerId!==room.gmAuthority.account||
    contaDaSessao(req)?.id!==room.gmAuthority.account||!sessaoPoderConfirmada(req,member)))
    throw new HttpError(403,"Abra com a conta que recebeu a mestria pelo perfil.","gm_authority");
}
function exigirMestreBackup(req, member) {
  if (!ehMestre(member) || !sessaoPoderConfirmada(req, member) || ["cross-site","same-site"].includes(req.headers["sec-fetch-site"]))
    throw forbidden("Abra a mesa no navegador com a sessão original de mestre para usar o backup.");
}
function studioSessionHash(req) {
  const token=cookieValue(req,sessionCookieName);
  return token?digest(token):null;
}
function studioPrincipal(guest,hash){
  const session=hash?sessoesConta.get(hash):null;
  return session && session.expiresAt>Date.now() ? "a:"+session.accountId : guest;
}
function studioAttachAccount(req,res,token){
  const guest=guestProfile(req);
  const hash=token?digest(token):null;
  appendCookie(res,sessionCookieName,token||"",token?2592000:0);
  if(!guest)return;
  for(const clients of sseClients.values())for(const c of clients){
    if(c.powersVerified && c.studioGuest===guest)c.studioSession=hash;
  }
}
function studioSerial(run){
  const work=studioQueue.then(run);
  studioQueue=work.catch(()=>{});
  return work;
}
async function studioPersist(undo){
  dirty=true;
  try{await garantirPersistido();}catch(e){undo();throw e;}
}
async function studioSaveRoom(room,recipe){
  const old=room.studioLibrary||[];
  const clean=readScene(recipe);
  const signature=JSON.stringify(clean);
  const same=old.find(e=>JSON.stringify(e.recipe)===signature);
  if(same)return same;
  if(old.length>=ROOM_VFX_MAX)throw new HttpError(409,"Biblioteca da mesa cheia.");
  const entry={id:uid(),createdAt:Date.now(),recipe:clean,publishedAt:null};
  room.studioLibrary=[entry,...old];
  await studioPersist(()=>{room.studioLibrary=old;});
  broadcast(room,"studio-library",(_,c)=>c.powersVerified?{changed:true}:null);
  return entry;
}
async function studioLibraryAction(req,res,room,member,type,payload){
  const guest=ensureStudioGuest(req,res);
  const principal=studioPrincipal(guest,studioSessionHash(req));
  if(type==="studio.library.list")return {table:room.studioLibrary||[],personal:studioPersonal.get(principal)||[],account:principal.startsWith("a:")};
  return studioSerial(async()=>{
    if(member.kicked)throw forbidden("Sessão encerrada.");
    if(type==="studio.library.deleteMine"){
      const old=studioPersonal.get(principal)||[];
      const next=old.filter(x=>x.id!==payload.id);
      if(next.length===old.length)throw new HttpError(404,"Efeito não encontrado.");
      if(next.length)studioPersonal.set(principal,next);else studioPersonal.delete(principal);
      await studioPersist(()=>studioPersonal.set(principal,old));return {deleted:true};
    }
    if(room.curtain&&!ehMestre(member))throw forbidden("Biblioteca indisponível nesta cena.");
    if(type==="studio.library.save"){
      if(!ehMestre(member))throw forbidden("Só o mestre pode guardar receitas prontas na mesa.");
      try{return {entry:await studioSaveRoom(room,readScene(payload.recipe))};}
      catch(e){if(e.status)throw e;throw bad("Não consegui guardar esta receita.");}
    }
    if(!ehMestre(member))throw forbidden("Só o mestre pode publicar ou excluir da biblioteca da mesa.");
    const old=room.studioLibrary||[];
    const entry=old.find(x=>x.id===payload.id);
    if(!entry)throw new HttpError(404,"Efeito não encontrado na mesa.");
    if(type==="studio.library.deleteTable"){
      room.studioLibrary=old.filter(x=>x!==entry);
      await studioPersist(()=>{room.studioLibrary=old;});
      broadcast(room,"studio-library",(_,c)=>c.powersVerified?{changed:true}:null);
      return {deleted:true};
    }
    if(type!=="studio.library.publish")throw bad("Ação da biblioteca desconhecida.");
    if(entry.publishedAt)return {alreadyPublished:true,granted:0};
    const recipients=new Set();
    for(const c of sseClients.get(room.code)||[]){
      const present=membro(room,c.memberId);
      if(!c.powersVerified||c.res.destroyed||!present||present.kicked)continue;
      const dest=studioPrincipal(c.studioGuest,c.studioSession);
      if(dest)recipients.add(dest);
    }
    if(!recipients.size)throw new HttpError(409,"Ninguém está conectado à mesa agora.");
    const before=new Map(), moment=Date.now();
    const fresh=[...recipients].filter(id=>!studioPersonal.has(id)).length;
    if(studioPersonal.size+fresh>PROFILES_MAX)throw new HttpError(409,"A biblioteca atingiu o limite de perfis.");
    for(const id of recipients){
      const prior=studioPersonal.get(id)||[];
      if(prior.length>=PERSONAL_VFX_MAX&&!prior.some(x=>x.id===entry.id))before.set(id,null);
      else before.set(id,prior);
    }
    if([...before.values()].some(x=>x===null))throw new HttpError(409,"Uma biblioteca pessoal está cheia. Ninguém recebeu a cópia.");
    for(const [id,prior] of before){
      if(!prior.some(x=>x.id===entry.id))studioPersonal.set(id,[{id:entry.id,createdAt:moment,recipe:entry.recipe,publishedAt:moment},...prior]);
    }
    room.studioLibrary=old.map(x=>x===entry?{...x,publishedAt:moment}:x);
    await studioPersist(()=>{
      room.studioLibrary=old;
      for(const [id,prior] of before){if(prior.length)studioPersonal.set(id,prior);else studioPersonal.delete(id);}
    });
    for(const c of sseClients.get(room.code)||[]){
      const member=membro(room,c.memberId);
      if(member&&!member.kicked&&authorityStreamValid(room,member,c)&&recipients.has(studioPrincipal(c.studioGuest,c.studioSession)))enviarSse(c,"studio-library",{changed:true});
    }
    return {granted:recipients.size};
  });
}
function variacoesPoder() {
  if (powersCatalog) return powersCatalog;
  try {
    const file = path.join(PUBLIC_DIR, "data", "poderes-v1.json");
    if (fs.statSync(file).size > 8 * 1024 * 1024) throw Error("limite");
    const catalog = JSON.parse(fs.readFileSync(file, "utf8"));
    if (catalog.version !== POWERS_RULES_VERSION || !Array.isArray(catalog.powers) || !Array.isArray(catalog.forms))
      throw Error("versão");
    const forms = new Set(catalog.forms.map((f) => f.id));
    const crewFile = path.join(PUBLIC_DIR, "data", "poderes-fichas-v1.json");
    const crew = fs.existsSync(crewFile) ? JSON.parse(fs.readFileSync(crewFile, "utf8")) : {version:1,powers:[]};
    if (crew.version !== POWERS_RULES_VERSION || !Array.isArray(crew.powers) || crew.powers.length > 20) throw Error("variantes da mesa");
    const index = new Map();
    for (const p of [...catalog.powers, ...crew.powers]) for (const v of p.variations || []) {
      if (!/^P\d{3}\.\d{2}$/.test(v.id) || v.powerId !== p.id || !v.id.startsWith(p.id + ".") ||
          !forms.has(v.form) || !Array.isArray(v.times) || v.times.length !== 3 ||
          v.times.some((n) => !Number.isFinite(n) || n < 0 || n > 30000) || index.has(v.id))
        throw Error("variação");
      index.set(v.id, { powerId: p.id, form: v.form, times: v.times.slice(), authored: p.pack === "fichas", canHold: v.canHold === true });
    }
    if (!index.size || index.size > 4096) throw Error("catálogo");
    return powersCatalog = index;
  } catch {
    throw new HttpError(503, "Catálogo de poderes ainda indisponível.", "poderes_indisponiveis");
  }
}
function powersRoom(room) {
  let data = powersRooms.get(room);
  if (!data) {
    data = { sceneKey: nevoaCenaAtiva(room), scene: uid(), active: new Map(), seen: new Map(), last: new Map() };
    powersRooms.set(room, data);
  }
  return data;
}
function powersVisionRestricted(room) {
  // A visibilidade geométrica hoje é calculada no navegador; não conceder ao
  // transporte de efeitos acesso que o servidor não consegue provar.
  return !!(room.curtain || room.fog?.on || room.vision ||
    room.walls?.length || room.doors?.some((d) => !d.open));
}
function powersPublicToken(token) {
  return token && token.layer !== "secreta" && token.layer !== "secret";
}
function visivelPoder(member, room, record, time = Date.now()) {
  const e = record.event, master = ehMestre(member);
  if (e.studio && !normalizarPlugins(room.plugins).vfxstudio) return false;
  if (!member || member.kicked || time >= e.startedAt + e.duration || record.revoked.has(member.id)) return false;
  if (record.masterOnly && !master) return false;
  if (!master) {
    if (room.curtain) return false;
    if (record.publicRevoked && e.scope !== "gm") return false;
    if (powersVisionRestricted(room) && !(e.scope === "gm" && member.id === e.actorId && !e.targetId))
      return false;
  }
  return e.scope === "table" || e.actorId === member.id ||
    (e.scope === "gm" && master) ||
    (e.scope === "selected" && record.recipients.has(member.id));
}
function powersPayload(member, room, record) {
  if (!visivelPoder(member, room, record)) return null;
  record.delivered.add(member.id);
  return record.event;
}
function poderesAtivosPara(member, room) {
  if (!normalizarPlugins(room.plugins).vfx) return [];
  const data = powersRooms.get(room);
  if (!data || data.sceneKey !== nevoaCenaAtiva(room)) return [];
  return [...data.active.values()]
    .filter((record) => ![record.event.originId, record.event.targetId].some((id) => {
      if (!id) return false;
      const token = room.tokens.find((t) => t.id === id);
      return !token || (!ehMestre(member) && !powersPublicToken(token));
    }))
    .map((rec) => powersPayload(member, room, rec)).filter(Boolean);
}
function stopPoder(room, data, record, reason, who = null) {
  if (!who) {
    data.active.delete(record.event.id);
    clearTimeout(record.timer);
  }
  const e = record.event;
  const payload = { kind: "stop", version: POWERS_RULES_VERSION, room: room.code, scene: e.scene, id: e.id, reason };
  broadcast(room, "powers", (m, client) => client.powersVerified &&
    (who ? who.has(m.id) : record.delivered.has(m.id)) ? payload : null);
}
function reconciliarPoderes(room, action) {
  const data = powersRooms.get(room);
  if (!data) return;
  const key = nevoaCenaAtiva(room);
  const changed = key !== data.sceneKey || action === "campaign.import" || action === "scene.open" || action === "scene.return" || action === "scene.importMap.open";
  const plugin = normalizarPlugins(room.plugins).vfx;
  if (changed || !plugin || action === "room.delete") {
    for (const rec of data.active.values()) stopPoder(room, data, rec, changed ? "scene" : "disabled");
    if (changed) { data.sceneKey = key; data.scene = uid(); }
    return;
  }
  const restricted = powersVisionRestricted(room);
  for (const rec of data.active.values()) {
    const e = rec.event;
    if (e.studio && !normalizarPlugins(room.plugins).vfxstudio) { stopPoder(room, data, rec, "disabled"); continue; }
    if (Date.now() >= e.startedAt + e.duration) { stopPoder(room, data, rec, "expired"); continue; }
    const caster = membro(room, e.actorId);
    const origin = e.originId && room.tokens.find((t) => t.id === e.originId);
    const target = e.targetId && room.tokens.find((t) => t.id === e.targetId);
    if (!caster || caster.kicked || (e.originId && !origin) || (e.targetId && !target) ||
        (origin && !ehMestre(caster) && origin.ownerId !== caster.id) ||
        (!rec.masterOnly && (origin && !powersPublicToken(origin) || target && !powersPublicToken(target)))) {
      stopPoder(room, data, rec, "anchor"); continue;
    }
    if (restricted && e.scope !== "gm") rec.publicRevoked = true;
    const lost = new Set([...rec.delivered].filter((id) => !rec.revoked.has(id) && !visivelPoder(membro(room, id), room, rec)));
    if (lost.size) {
      for (const id of lost) rec.revoked.add(id);
      stopPoder(room, data, rec, "visibility", lost);
    }
  }
}
function parametroPoder(value, fallback, lo, hi) {
  if (value === undefined) return fallback;
  if (typeof value !== "number" || !Number.isFinite(value) || value < lo || value > hi)
    throw bad("Parâmetro visual fora do limite.");
  return value;
}
function pontoPoder(value) {
  if (!isObj(value) || typeof value.x !== "number" || typeof value.y !== "number")
    throw bad("Ponto de poder inválido.");
  const x = coordenadaMapa(value.x), y = coordenadaMapa(value.y);
  if (x === null || y === null) throw bad("Ponto de poder fora do mapa.");
  return { x, y };
}
function idInstanciaPoder(value) {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{12,90}$/.test(value) ? value : null;
}
function acaoPoder(room, member, type, payload) {
  if (member.role === "espectador") throw forbidden("Espectador só assiste.");
  const master = ehMestre(member);
  reconciliarPoderes(room);
  const data = powersRoom(room);
  if (type === "powers.stop") {
    const id = idInstanciaPoder(payload.id);
    if ((payload.id != null && !id) ||
        [!!id, payload.allOwn === true, payload.scene === true].filter(Boolean).length !== 1)
      throw bad("Escolha qual efeito quer encerrar.");
    if (payload.scene === true && !master) throw forbidden("Só o mestre limpa a cena.");
    const targets = [...data.active.values()].filter((rec) => {
      const e = rec.event;
      return (payload.scene === true && (payload.persistentOnly !== true || e.persistent)) || (payload.allOwn === true && e.actorId === member.id) ||
        (id === e.id && (master || e.actorId === member.id));
    });
    if (id && !targets.length) throw notFound("Esse efeito não está ativo.");
    for (const target of targets) stopPoder(room, data, target, "stopped");
    return { stopped: targets.length };
  }
  exigirPlugin(room, "vfx");
  if (payload.scene != null && payload.scene !== data.scene)
    throw new HttpError(409, "A cena mudou. Confirme o poder de novo.", "poderes_cena_alterada");
  const id = idInstanciaPoder(payload.id);
  if (!id) throw bad("Identificador do efeito inválido.");
  const time = Date.now();
  for (const [key, seen] of data.seen) if (time - seen.at >= POWERS_AUDIT_TTL) data.seen.delete(key);
  if (data.seen.has(id)) {
    if (data.seen.get(id).owner !== member.id) throw bad("Identificador do efeito indisponível.");
    return { id, duplicate: true };
  }
  const variationId = str(payload.variationId, 20);
  let variant, studio;
  if (variationId === StudioId) {
    exigirPlugin(room, "vfxstudio");
    try { studio = readScene(payload.studio); } catch (e) { throw bad(e.message || "Receita do Estúdio inválida."); }
    variant = {powerId:"ESTUDIO", form:studio.form, times:[0,studio.durationMs,0], authored:true, canHold:false};
  } else variant = variacoesPoder().get(variationId);
  if (!variant) throw bad("Variação de poder desconhecida.");
  if (variationId === "P905.04" && !master) throw forbidden("Só o mestre apresenta a aparição.");
  const scope = payload.scope;
  if (!["gm", "selected", "table"].includes(scope)) throw bad("Escolha quem pode ver o poder.");
  const recipients = new Set();
  if (scope === "selected") {
    if (!Array.isArray(payload.recipients) || !payload.recipients.length || payload.recipients.length > 64)
      throw bad("Selecione quem pode ver este poder.");
    for (const id of payload.recipients) {
      if (typeof id !== "string" || !id || id.length > 80 || !room.members.some((m) => m.id === id && !m.kicked))
        throw bad("Participante inválido.");
      recipients.add(id);
    }
  }
  const grounded = powersVisionRestricted(room);
  if (grounded && scope !== "gm")
    throw forbidden("A névoa, visão ou cortina da cena impede compartilhar esse poder. Use uma prévia local ou compartilhe só com o mestre.");
  if (!master && room.curtain) throw forbidden("A cortina está fechada.");
  const tokenFor = (key) => {
    if (payload[key] == null) return null;
    const t = typeof payload[key] === "string" && payload[key].length <= 80
      ? room.tokens.find((item) => item.id === payload[key]) : null;
    if (!t || !tokenVisivel(member, room, t)) throw forbidden("Âncora indisponível.");
    return t;
  };
  const originToken = tokenFor("originId");
  if (!master && (!originToken || originToken.ownerId !== member.id || !powersPublicToken(originToken)))
    throw forbidden("Escolha um token visível que você controla.");
  if (!master && grounded && payload.targetId != null)
    throw forbidden("Não é possível verificar a visibilidade do alvo. Use apenas um ponto escolhido por você.");
  const targetToken = tokenFor("targetId");
  const masterOnly = !!(originToken && !powersPublicToken(originToken) || targetToken && !powersPublicToken(targetToken));
  if (masterOnly && scope !== "gm") throw forbidden("Uma âncora secreta não pode ser compartilhada.");
  if (payload.points != null && (!Array.isArray(payload.points) || payload.points.length > 96))
    throw bad("Use até 96 pontos para o efeito.");
  const points = (payload.points || []).map(pontoPoder);
  if (!originToken && !points.length) throw bad("Escolha a origem do poder.");
  const origin = originToken ? pontoPoder(originToken) : points[0];
  const target = targetToken ? pontoPoder(targetToken) : null;
  const castTarget=target||(points.length>1?points.at(-1):null);
  if(studio&&studio.form==="TIRO"&&studio.tracks.some(t=>t.kind==="projectile")&&!castTarget)throw bad("Indique o alvo do disparo.");
  if(studio)studio=fitCastToBoard(studio,origin,castTarget,Number(room.map?.grid?.size)||64,room.map?.grid?.diagonal);
  const speed = parametroPoder(payload.speed, 1, .2, 4);
  const persistent = payload.persistent === true;
  if (payload.persistent !== undefined && typeof payload.persistent !== "boolean")
    throw bad("Persistência visual inválida.");
  if (persistent && !(variant.authored ? variant.canHold : POWERS_STABLE_FORMS.has(variant.form)))
    throw bad("Essa forma é momentânea e não pode ficar ativa.");
  const baseDuration = Math.max(100, Math.round(variant.times.reduce((a, b) => a + b, 0) / speed));
  const duration = studio ? studio.durationMs : Math.round(parametroPoder(payload.duration,
    persistent ? Math.max(300000, baseDuration) : Math.min(120000, baseDuration), persistent ? 1000 : 100, persistent ? 900000 : 120000));
  const colors = payload.colors;
  if (colors !== undefined && (!Array.isArray(colors) || colors.length !== 3 ||
      colors.some((c) => typeof c !== "string" || !/^#[a-f0-9]{6}$/i.test(c))))
    throw bad("A paleta precisa de três cores hexadecimais.");
  const e = { kind: "start", version: POWERS_RULES_VERSION, room: room.code, scene: data.scene,
    id, powerId: variant.powerId, variationId, ...(studio ? {studio} : {}),
    originId: originToken?.id || null, targetId: targetToken?.id || null,
    origin, target, points,
    radius: parametroPoder(payload.radius, 64, 2, 4096),
    angle: parametroPoder(payload.angle, 0, -3600, 3600), arc: parametroPoder(payload.arc, 1.05, 0, 360),
    colors: colors?.map((c) => c.toLowerCase()) || undefined,
    opacity: parametroPoder(payload.opacity, 1, 0, 1),
    intensity: parametroPoder(payload.intensity, 1, 0, 3),
    speed, scope, persistent, startedAt: time, duration, seed: crypto.randomBytes(4).readUInt32BE(), actorId: member.id };
  const recent = (data.last.get(member.id) || []).filter((t) => time - t < 1000);
  if (recent.length >= 6) throw new HttpError(429, "Aguarde antes de lançar outro poder.", "poderes_rapidos");
  if (data.active.size >= 48 || [...data.active.values()].filter((r) => r.event.actorId === member.id).length >= 12)
    throw new HttpError(429, "Muitos efeitos ativos. Encerre um antes.", "poderes_lotados");
  if (data.seen.size >= 8192)
    throw new HttpError(429, "A cena atingiu o limite de comandos de efeitos. Aguarde.", "poderes_lotados");
  data.last.set(member.id, recent.concat(time));
  data.seen.set(id, { at: time, owner: member.id });
  const record = { event: e, recipients, masterOnly, delivered: new Set(), revoked: new Set(), publicRevoked: false };
  record.timer = setTimeout(() => stopPoder(room, data, record, "expired"), duration);
  record.timer.unref();
  data.active.set(id, record);
  broadcast(room, "powers", (m, client) => client.powersVerified ? powersPayload(m, room, record) : null);
  return { id, duplicate: false };
}

function planoSessao(room) {
  const p=room.nextSession;
  if (!p || !Number.isSafeInteger(p.at) || p.at<=0 || p.at>4102444800000 ||
      !Number.isInteger(p.duration) || p.duration<15 || p.duration>720 || typeof p.title!=="string") return null;
  return {at:p.at,duration:p.duration,title:p.title.slice(0,100)};
}

function estadoPara(member, room, powersVerified = false) {
  const mestre = ehMestre(member);
  const cortina = room.curtain && !mestre;
  return {
    code: room.code,
    name: room.name,
    revision: room.revision,
    boardEpoch: room.boardEpoch ?? null,
    ...(room.tableSetup ? { tableSetup: setupSummary(room) } : {}),
    nextSession: planoSessao(room),
    ...(room.entryAccess ? { entry:accessSummary(room) } : {}),
    ...(mestre ? { preparedScenes: listaCenasProntas(room), demoReady: tabuleiroAceitaDemo(room) } : {}),
    ...(mestre && powersVerified ? { atlas:atlasSnapshot(room) } : {}),
    curtain: room.curtain,
    public: room.public,
    description: room.description || "",
    slots: room.slots ?? null,
    you: { memberId: member.id, name: member.name, role: member.role, diceSkin: skinDado(member.diceSkin), diceMode: modoDado(member.diceMode) },
    members: membrosPublicos(room),
    // Com cortina, jogador não recebe mapa/tokens/paredes/portas.
    map: cortina ? null : clone(room.map),
    tokens: room.tokens.filter((t) => tokenVisivel(member, room, t)).map((t) => tokenPara(member, t)),
    walls: cortina ? [] : clone(room.walls),
    doors: cortina ? [] : clone(room.doors),
    vision: typeof room.vision === "boolean" ? room.vision : null, visionShared: room.visionShared === true,
    handouts: room.handouts.filter((h) => handoutVisivel(member, room, h)).map(handoutPara),
    secrets: segredosPara(member, room),
    sheets: fichasPara(member, room.sheets),
    weather: clone(room.weather),
    music: clone(room.music),
    trilha: trilhaPara(room),
    ambience: clone(room.ambience ?? null),
    calendar: clone(normalizarCalendario(room.calendar)),
    journal: diarioPara(member, room),
    chat: room.chat.map((msg) => filtrarMensagem(member, room, msg)).filter(Boolean),
    rolls: room.rolls.map((r) => filtrarRolagem(member, r)).filter(Boolean),
    initiative: iniciativaPara(member, room),
    groupRoll: grupoPara(member, room),
    fog: cortina ? { on: false, cells: [] } : nevoaPara(member, room),
    ...(mestre ? { fogScene: nevoaCenaAtiva(room) } : {}),
    clocks: clone(normalizarRelogios(room.clocks)),
    macros: macrosPara(member, room),
    macroUses: usosMacroPara(member, room),
    shop: lojaPara(member, room),
    areas: areasPara(member, room),
    vfxPins: vfxPinsPara(member, room),
    powersScene: powersRoom(room).scene,
    powersServerTime: Date.now(),
    powersTransport: powersVerified,
    powersActive: powersVerified ? poderesAtivosPara(member, room) : [],
    drawings: desenhosPara(member, room),
    props: propsPara(member, room),
    plugins: pluginsPara(member, room),
    bestiary: mestre && normalizarPlugins(room.plugins).bestiary ? clone(normalizarBestiario(room.bestiary)) : [],
    worldMap: mapaMundiPara(member, room),
    skillTree: skillTreePara(member, room),
    quests: questsPara(member, room),
    moveLimit: moveLimitPara(member, room),
    reactions: reactionsPara(member, room),
    terrain: terrainPara(member, room),
    backpack: backpackPara(member, room),
    survival: survivalPara(member, room),
    factions: factionsPara(member, room),
    poll: pollPara(member, room),
    history: historicoPara(member, room),
    abilities: habilidadesPara(member, room),
    abilityUses: usosHabilidadePara(member, room),
    equipment: equipamentosPara(member, room),
  };
}

// ---------------------------------------------------------------------- SSE
// Cada evento é montado por destinatário; payload null = não envia nada
// (é assim que rolagem secreta nem aparece para terceiro/espectador).

function enviarSse(client, event, data) {
  try {
    client.res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  } catch { /* conexão morta; o close limpa */ }
}

function broadcast(room, event, montar) {
  const clients = sseClients.get(room.code);
  if (!clients || transferBusy(room)) return;
  for (const client of [...clients]) {
    const member = membro(room, client.memberId);
    if (!member || member.kicked) continue;
    if(!authorityStreamValid(room,member,client)){client.res.end();continue;}
    let payload = montar(member, client);
    if (payload === null || payload === undefined) continue;
    if (payload.sheet && payload.ownerId && !podeVerFicha(member, payload.sheet, payload.ownerId)) {
      // Um delta null retira a versão anteriormente pública da interface.
      payload = { ...payload, sheet: null };
    }
    if (payload.sheets) payload = { ...payload, sheets: fichasPara(member, payload.sheets) };
    enviarSse(client, event, { type: event, revision: room.revision, ...payload });
  }
}

const pingCortina = () => ({ curtain: true });

// ------------------------------------------------------------------- rolagens

function normalizarModo(v) {
  const m = semAcento(v || "publica");
  if (["publica", "publico", "aberta"].includes(m)) return "publica";
  if (["reservada", "reservado", "secreta"].includes(m)) return "reservada";
  if (["cega", "cego", "oculta"].includes(m)) return "cega";
  return null;
}

const DICE_SKINS = new Set(["galaxia","frontiers","ryn","branco","preto","vermelho",
  "verde","azul","dourado","transparente","gelo","lava","esmeralda","rosa-neon","cristal-arcano",
  "plastico-vermelho", "marinho-fosco", "esmeralda-translucida", "branco-perola", "preto-dourado", "madeira-rustica", "pedra-granito", "cobre-envelhecido", "ferro-forjado", "ambar-transparente", "eclipse-solar", "nebulosa-orion", "aurora", "coracao-dragao", "lagrima-sereia", "vidro-dicroico", "reliquia-celestial", "abismo-eldritch", "tempestade-raios", "sangue-fenix", "quartzo-rosa", "areia-tempo", "jardim-cerejeira", "ciberespaco", "gelo-abissal", "buraco-negro", "supernova", "gosma-anomala", "tinta-viva", "zap"]);
const skinDado = (v) => DICE_SKINS.has(v) ? v : "frontiers";
const modoDado = (v) => v === "mapa" ? "mapa" : "bandeja";
function sortearRolagem(member, payload) {
  const bruto = isObj(payload?.roll) ? payload.roll : payload;
  if (!isObj(bruto) || !Array.isArray(bruto.dice) || bruto.dice.length === 0 ||
      bruto.dice.length > 20) {
    throw bad("Rolagem precisa de dice: [{sides, count}].");
  }
  const mode = normalizarModo(bruto.mode);
  if (!mode) throw bad("mode deve ser publica, reservada ou cega.");
  const modifier = bruto.modifier === undefined ? 0 : intIn(bruto.modifier, -1000, 1000);
  if (modifier === null) throw bad("modifier inválido.");
  let vantagem = null;
  if (bruto.advantage !== undefined && bruto.advantage !== null && bruto.advantage !== "") {
    const a = semAcento(bruto.advantage);
    if (["vantagem", "advantage"].includes(a)) vantagem = "vantagem";
    else if (["desvantagem", "disadvantage"].includes(a)) vantagem = "desvantagem";
    else throw bad("advantage deve ser vantagem ou desvantagem.");
  }
  let totalDados = 0;
  const dice = bruto.dice.map((grupo) => {
    const sides = intIn(grupo?.sides, 2, 1000);
    const count = intIn(grupo?.count ?? 1, 1, 100);
    if (sides === null || count === null) throw bad("Dado inválido: sides 2–1000, count 1–100.");
    totalDados += count;
    const results = Array.from({ length: count }, () => crypto.randomInt(1, sides + 1));
    return { sides, count, results };
  });
  if (totalDados > 200) throw bad("Dados demais numa rolagem só (máx. 200).");
  // Vantagem/desvantagem escolhe o resultado BASE antes de explodir.
  // Quando há d20, o botão da mesa sempre se aplica ao primeiro d20, mesmo
  // que a expressão também tenha dados de bônus (p.ex. 1d20+1d4).
  // Chamadores antigos sem d20 continuam usando o primeiro grupo.
  let advantageGroupIndex = null, advantageRolls = null;
  if (vantagem) {
    advantageGroupIndex = dice.findIndex(g => g.sides === 20);
    if (advantageGroupIndex < 0) advantageGroupIndex = 0;
    const grupo = dice[advantageGroupIndex];
    const original = grupo.results[0];
    const extra = crypto.randomInt(1, grupo.sides + 1);
    grupo.results[0] = vantagem === "vantagem"
      ? Math.max(original, extra) : Math.min(original, extra);
    advantageRolls = [original, extra];
  }
  // Dados explosivos: máximo rola de novo e soma, com limite configurável.
  let exploding = 0;
  if (bruto.exploding) {
    exploding = bruto.exploding === true ? 5 : intIn(bruto.exploding, 1, 10);
    if (exploding === null) throw bad("exploding deve ser true ou limite 1–10.");
    for (const grupo of dice) {
      let extras = 0;
      let fila = grupo.results.filter((v) => v === grupo.sides).length;
      while (fila > 0 && extras < exploding * grupo.count) {
        fila -= 1; extras += 1;
        const novo = crypto.randomInt(1, grupo.sides + 1);
        grupo.results.push(novo);
        if (novo === grupo.sides) fila += 1;
      }
      grupo.baseCount = grupo.count;
      grupo.count = grupo.results.length;
    }
  }

  const roll = {
    id: uid(),
    authorId: member.id,
    authorName: member.name,
    skinId: skinDado(member.diceSkin),
    displayMode: modoDado(member.diceMode),
    label: typeof bruto.label === "string" ? bruto.label.trim().slice(0, 120) || null : null,
    mode,
    dice,
    modifier,
    advantage: vantagem,
    exploding: exploding || null,
    total: 0,
    createdAt: now(),
  };
  if (advantageRolls) {
    roll.advantageGroupIndex = advantageGroupIndex;
    roll.advantageRolls = advantageRolls;
  }
  // Total = soma das faces de cima + modificador = registro. Sempre.
  roll.total = dice.reduce((s, g) => s + g.results.reduce((a, b) => a + b, 0), 0) + modifier;
  return roll;
}

function gravarRolagemOficial(room,roll){
  room.rolls.push(roll);
  if(room.rolls.length>MAX_ROLLS)room.rolls.splice(0,room.rolls.length-MAX_ROLLS);
  actionRolls.get(room)?.push(roll);
}
function somarCriticos(owner,rolls,member){
  const counts=normalizeCriticals(owner.criticals),ids=new Set();
  for(const roll of rolls){
    if(roll.authorId!==member.id||ids.has(roll.id))continue;
    ids.add(roll.id);
    const scored=criticalFaces(roll);
    counts.critical+=scored.critical;counts.fumble+=scored.fumble;
  }
  owner.criticals=normalizeCriticals(counts);
}

function registrarRolagem(room, member, roll, textoChat) {
  roll.revision = room.revision;
  // Crítico com efeito (plugin): 20/1 natural no d20 ganha destaque.
  if (normalizarPlugins(room.plugins).crit) {
    const d20s = roll.dice.filter((g) => g.sides === 20).flatMap((g) => g.results.slice(0, g.baseCount ?? g.results.length));
    roll.crit = d20s.includes(20) ? "critico" : d20s.includes(1) ? "falha" : null;
  }
  gravarRolagemOficial(room,roll);
  const msg = {
    id: uid(), kind: "roll", authorId: member.id, authorName: member.name,
    text: textoChat || roll.label || "Rolagem", rollId: roll.id,
    createdAt: roll.createdAt, revision: room.revision,
  };
  room.chat.push(msg);
  if (room.chat.length > MAX_CHAT) room.chat.splice(0, room.chat.length - MAX_CHAT);
  const dadosTxt = roll.dice.map((g) => `${g.baseCount ?? g.count}d${g.sides}`).join(" + ");
  registrarHistorico(room, "rolagem",
    `🎲 ${member.name} rolou ${roll.label || dadosTxt}: ${roll.total}.`,
    roll.mode === "publica" ? {} : { onlyIds: [member.id], secret: true });
  if (roll.crit) {
    const textoCrit = roll.crit === "critico"
      ? `🌟 CRÍTICO! ${member.name} tirou 20 natural${roll.label ? ` em ${roll.label}` : ""}!`
      : `💀 FALHA CRÍTICA! ${member.name} tirou 1 natural${roll.label ? ` em ${roll.label}` : ""}.`;
    registrarHistorico(room, "critico", textoCrit,
      roll.mode === "publica" ? {} : { onlyIds: [member.id], secret: true });
    if (roll.mode === "publica") {
      room.chat.push({ id: uid(), kind: "system", authorId: member.id,
        authorName: member.name, text: textoCrit,
        createdAt: now(), revision: room.revision });
      if (room.chat.length > MAX_CHAT) room.chat.splice(0, room.chat.length - MAX_CHAT);
    }
  }
  return msg;
}

// -------------------------------------------------------------------- ações

const ACOES_MESTRE = new Set([
  "scene.demo", "scene.save", "scene.importMap", "scene.open", "scene.return", "scene.remove", "scene.duplicate", "scene.music",
  "atlas.note.save", "atlas.note.remove", "map.set", "curtain", "walls.set", "vision.set", "handout.add", "handout.reveal", "vfx.pin.add", "vfx.pin.remove", "vfx.pin.clear",
  "handout.remove", "secret.add", "secret.reveal", "secret.remove",
  "weather", "music", "ambience", "calendar", "journal.summary", "public", "kick",
  "initiative.next", "initiative.clear", "initiative.call", "initiative.rollNpcs", "initiative.timer", "initiative.group", "initiative.ungroup",
  "groupRoll.call", "groupRoll.rollNpcs", "groupRoll.close", "groupRoll.clear", "fog.set", "fog.paint", "fog.edit", "fog.undo", "fog.clear", "fog.region.add", "fog.region.toggle", "fog.region.remove", "fog.region.rename", "fog.region.reshape", "clock.add", "clock.set", "clock.remove",
  "macro.confirm", "macro.reject", "shop.add", "shop.remove", "plugin.set", "plugin.enableAll", "plugin.applyPreset", "ability.confirm", "ability.reject", "ambush.reveal", "bestiary.add", "bestiary.remove", "bestiary.spawn", "worldmap.set", "worldmap.region.add", "worldmap.region.remove", "worldmap.region.open", "campaign.export", "campaign.import",
]);

function camadaDe(token) {
  const l = semAcento(token?.layer || token?.camada || "");
  if (["secreta", "secret", "oculta"].includes(l) || token?.secret === true) return "secreta";
  return "publica";
}

// Condições no token: os 12 ícones do pacote + condição própria (nome+emoji).
// Guardadas no próprio token, então camada secreta/cortina já filtram tudo.
const ICONES_CONDICAO = new Set([
  "fogo", "gelo", "raio", "cura", "veneno", "sono",
  "invisivel", "caido", "escudo", "coracao", "estrela", "alvo",
]);
const MAX_CONDICOES = 12;

function normalizarCondicao(bruto) {
  if (!isObj(bruto)) return null;
  const nome = str(bruto.nome ?? bruto.name ?? bruto.label, 40);
  if (!nome) return null;
  const icone = semAcento(bruto.icone ?? bruto.icon ?? "");
  const emojiBruto = typeof bruto.emoji === "string" ? bruto.emoji.trim() : "";
  const emoji = emojiBruto && [...emojiBruto].length <= 8 &&
    /^[^\w\s<>&"']+$/u.test(emojiBruto) ? emojiBruto : null;
  if (!ICONES_CONDICAO.has(icone) && !emoji) return null;
  const idBruto = str(bruto.id, 60);
  const slug = semAcento(idBruto || nome).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (!slug) return null;
  return ICONES_CONDICAO.has(icone)
    ? { id: slug, nome, icone }
    : { id: slug, nome, emoji };
}

function normalizarCondicoes(lista) {
  if (!Array.isArray(lista)) return [];
  const vistas = new Set();
  const out = [];
  for (const item of lista) {
    const c = normalizarCondicao(item);
    if (!c || vistas.has(c.id)) continue;
    vistas.add(c.id);
    out.push(c);
    if (out.length >= MAX_CONDICOES) break;
  }
  return out;
}

// Barra de vida no token: {current, max, visible} ou null (sem barra).
// Se o token tem ficha ligada (sheetId/dono) com barra "Vida", os dois lados
// são o mesmo número: mexer no token grava na ficha e salvar a ficha
// atualiza o token. Guardada no token, então camada secreta/cortina filtram.
const MAX_VIDA = 9999;

function normalizarVida(bruto) {
  if (bruto === null || bruto === undefined) return null;
  if (!isObj(bruto)) return undefined; // inválido (diferente de "sem barra")
  const max = intIn(bruto.max ?? bruto.maximo ?? bruto.maximum, 1, MAX_VIDA);
  const atualBruto = bruto.current ?? bruto.valor ?? bruto.atual ?? bruto.value;
  const current = atualBruto === undefined ? max : intIn(atualBruto, 0, MAX_VIDA);
  if (max === null || current === null) return undefined;
  return {
    current: Math.min(current, max),
    max,
    visible: bruto.visible !== false && bruto.mostrar !== false,
  };
}

/** Barra "Vida" da ficha ligada ao token, se existir: {sheet, bloco, ownerId}. */
function vidaDaFicha(room, token) {
  const ownerId = token?.sheetId || token?.ownerId || null;
  const sheet = ownerId ? room.sheets[ownerId] : null;
  if (!isObj(sheet)) return bonusCobertura(room, token) || null;
  const blocos = [...(Array.isArray(sheet.blocos) ? sheet.blocos : []),
                  ...(Array.isArray(sheet.blocks) ? sheet.blocks : [])];
  const bloco = blocos.find((b) => isObj(b) &&
    (b.tipo === "barra" || b.type === "bar" || b.tipo === undefined) &&
    ["vida", "hp", "pv", "pontos de vida"].includes(
      semAcento(b.nome || b.name || b.label || "")) &&
    intIn(b.max ?? b.maximum, 1, MAX_VIDA) !== null);
  return bloco ? { sheet, bloco, ownerId } : null;
}

function vidaDoBloco(bloco) {
  const max = intIn(bloco.max ?? bloco.maximum, 1, MAX_VIDA);
  const atual = intIn(bloco.valor ?? bloco.value ?? bloco.current, 0, MAX_VIDA);
  return { current: Math.min(atual ?? max, max), max };
}

/** Token com ficha ligada herda a vida da ficha (mantendo mostrar/ocultar). */
function sincronizarVidaDoToken(room, token) {
  const ligada = vidaDaFicha(room, token);
  if (ligada) {
    token.hp = { ...vidaDoBloco(ligada.bloco), visible: token.hp?.visible !== false };
  } else {
    token.hp = normalizarVida(token.hp) ?? null;
  }
  return token.hp;
}

/** Grava a vida do token de volta na barra "Vida" da ficha ligada. */
function gravarVidaNaFicha(room, token) {
  const ligada = vidaDaFicha(room, token);
  if (!ligada || !token.hp) return false;
  // Atualiza blocos E o espelho blocks/value (mesmo id), p/ não divergirem.
  const { sheet, bloco } = ligada;
  const todos = [...(Array.isArray(sheet.blocos) ? sheet.blocos : []),
                 ...(Array.isArray(sheet.blocks) ? sheet.blocks : [])]
    .filter((b) => isObj(b) && (b === bloco || (bloco.id && b.id === bloco.id)));
  for (const b of todos) {
    if ("valor" in b || b.tipo === "barra") b.valor = token.hp.current;
    if ("value" in b || b.type === "bar") b.value = token.hp.current;
    if (!("valor" in b) && !("value" in b)) b.valor = token.hp.current;
    b.max = token.hp.max;
  }
  return true;
}

// Somente o último delta de combate, separado do histórico e do backup exportável.
const COMBAT_UNDO_ACTIONS = new Set(["token.hp","token.condition","macro.confirm","ability.use","ability.confirm","reaction.confirm"]);
const COMBAT_UNDO_LABELS = {"token.hp":"Alteração de PV","token.condition":"Condição","macro.confirm":"Ação de combate","ability.use":"Habilidade","ability.confirm":"Habilidade confirmada","reaction.confirm":"Reação confirmada"};
function quadroCombate(room, token) {
  const ligada = vidaDaFicha(room, token);
  const hp = ligada?.bloco ? { ...vidaDoBloco(ligada.bloco), visible: token.hp?.visible !== false } : normalizarVida(token.hp) ?? null;
  return { hp, conditions: normalizarCondicoes(token.conditions), link: ligada?.bloco ?
    [ligada.ownerId, ligada.bloco.id ?? null] : null };
}
function quadrosIguais(a,b) { return JSON.stringify(a) === JSON.stringify(b); }
function prepararUndoCombate(room, type) {
  return COMBAT_UNDO_ACTIONS.has(type) ? new Map(room.tokens.map((t) => [t.id, quadroCombate(room,t)])) : null;
}
function fimUndoCombate(room, member, type, before) {
  const old = room.combatUndo;
  if (old?.status === "ok" && !undoCombateConfere(room, old)) old.status = "stale";
  // Uma importação ou troca de cena jamais é um ponto de desfazer de combate.
  if (type === "campaign.import") { delete room.combatUndo; return; }
  if (!before) return;
  const changes = [];
  for (const t of room.tokens) {
    const a = before.get(t.id); if (!a) continue;
    const b = quadroCombate(room,t), hp = !quadrosIguais(a.hp,b.hp);
    const cond = !quadrosIguais(a.conditions,b.conditions);
    if (!hp && !cond) continue;
    changes.push({ tokenId:t.id, ...(hp ? { hp:[a.hp,b.hp], link:b.link } : {}),
      ...(cond ? { conditions:[a.conditions,b.conditions] } : {}) });
    if (changes.length > 24) { delete room.combatUndo; return; }
  }
  if (!changes.length) return;
  room.combatUndo = { id:uid(), status:"ok", boardEpoch:room.boardEpoch ?? null, actor:member.name,
    label:COMBAT_UNDO_LABELS[type], at:now(), changes };
}
function undoCombateConfere(room, receipt) {
  if (!receipt || receipt.status !== "ok" || (room.boardEpoch ?? null) !== receipt.boardEpoch ||
      !Array.isArray(receipt.changes) || receipt.changes.length < 1 || receipt.changes.length > 24) return false;
  return receipt.changes.every((d) => {
    const t = room.tokens.find((token) => token.id === d.tokenId);
    if (!t) return false;
    const atual = quadroCombate(room,t);
    return (!d.hp || (quadrosIguais(d.hp[1],atual.hp) && quadrosIguais(d.link,atual.link))) &&
      (!d.conditions || quadrosIguais(d.conditions[1],atual.conditions));
  });
}
function resumoUndoCombate(room) {
  const r = room.combatUndo;
  if (!r || !Array.isArray(r.changes)) return null;
  return { id:r.id, label:r.label, actor:r.actor, count:r.changes.length, status:r.status === "undone" ? "undone" :
    undoCombateConfere(room,r) ? "ok" : "stale" };
}
function aplicarUndoCombate(room, member, payload) {
  const r = room.combatUndo;
  if (!r || payload.id !== r.id || !undoCombateConfere(room,r))
    throw new HttpError(409,"A ação mudou ou já foi desfeita. Nenhum token foi alterado.","combate_desfazer_conflito");
  for (const d of r.changes) {
    const token = room.tokens.find((t) => t.id === d.tokenId);
    if (d.hp) { token.hp = clone(d.hp[0]); gravarVidaNaFicha(room,token); }
    if (d.conditions) token.conditions = clone(d.conditions[0]);
  }
  r.status = "undone";
  registrarHistorico(room,"combate",`↶ ${member.name} desfez ${r.label.toLowerCase()} (${r.changes.length} alvo(s)).`,{secret:true});
  return { resposta:{ undone:true }, evento:"state", montar:(m,client) => estadoPara(m,room,client?.powersVerified) };
}

// Luz da tocha no token: {on, radius} (raio em casas) ou null (sem luz).
// Guardada no token, então camada secreta/cortina já filtram tudo.
const RAIOS_LUZ = [2, 4, 6]; // pequeno / médio / grande

function validarAlcanceVisao(v) {
  if (v === null) return null;
  if (typeof v !== "number" || !Number.isFinite(v) || v < 1.5 || v > 60)
    throw bad("O alcance de visão deve ter entre 1,5 e 60 m.");
  return Math.round(v * 10) / 10;
}

function normalizarLuz(bruto) {
  if (bruto === null || bruto === undefined) return null;
  if (!isObj(bruto)) return undefined; // inválido (diferente de "sem luz")
  const raioBruto = bruto.radius ?? bruto.raio ?? bruto.cells ?? bruto.casas;
  const radius = raioBruto === undefined ? 4 : intIn(raioBruto, 1, 20);
  if (radius === null) return undefined;
  const rangeM = bruto.rangeM === undefined || bruto.rangeM === null ? null
    : (Number.isFinite(+bruto.rangeM) && +bruto.rangeM >= 1 && +bruto.rangeM <= 60
      ? Math.round(+bruto.rangeM * 10) / 10 : undefined);
  if (rangeM === undefined) return undefined;
  const angle = bruto.angle === undefined ? 360 : intIn(bruto.angle, 15, 360);
  if (angle === null) return undefined;
  let direction = bruto.direction === undefined ? 0 : Number(bruto.direction);
  if (!Number.isFinite(direction)) return undefined;
  direction = ((Math.round(direction) % 360) + 360) % 360;
  const edge = ["suave", "pontilhada"].includes(semAcento(bruto.edge || "suave"))
    ? semAcento(bruto.edge || "suave") : null;
  if (!edge) return undefined;
  const kind = ["tocha", "lanterna", "sol", "magica"].includes(semAcento(bruto.kind || "tocha"))
    ? semAcento(bruto.kind || "tocha") : null;
  if (!kind) return undefined;
  return { on: bruto.on !== false && bruto.ligada !== false, radius,
    rangeM, angle, direction, edge, kind };
}


const VIDEO_YT = /^[a-zA-Z0-9_-]{11}$/;
const TRILHA_MAX = 24 * 3600;
function normalizarTrilha(bruta) {
  const t = isObj(bruta) ? bruta : {};
  const queue = Array.isArray(t.queue) ? t.queue.filter(id => typeof id === "string" && VIDEO_YT.test(id)).slice(0,40) : [];
  const index = queue.length ? Math.max(0, Math.min(queue.length - 1, Number.isInteger(t.index) ? t.index : 0)) : -1;
  return { queue, index, loop: t.loop === true,
    position: Math.max(0, Math.min(TRILHA_MAX, Number(t.position) || 0)),
    startedAt: index >= 0 && Number.isFinite(t.startedAt) && t.startedAt > 0 ? t.startedAt : null,
    seq: Number.isSafeInteger(t.seq) && t.seq >= 0 ? t.seq : 0 };
}
function trilhaPara(room) {
  return { ...normalizarTrilha(room.trilha), serverNow: Date.now() };
}
function acaoTrilha(room, member, payload) {
  if (!ehMestre(member)) throw forbidden("Só o mestre controla a trilha da mesa.");
  const t = normalizarTrilha(room.trilha);
  if (payload.seq !== t.seq) throw new HttpError(409, "A fila mudou. Tente novamente.", "trilha_atualizada");
  const agora = Date.now(), cmd = payload.cmd;
  let position = Math.max(0, Math.min(TRILHA_MAX, t.position + (t.startedAt ? (agora - t.startedAt) / 1000 : 0)));
  const posReal = typeof payload.position === "number" && Number.isFinite(payload.position)
    ? Math.max(0, Math.min(TRILHA_MAX, payload.position)) : null;
  let playing = t.startedAt !== null;
  function temFaixa(){ if (t.index < 0) throw bad("Adicione uma faixa primeiro."); }
  function selecionar(i) {
    if (!Number.isInteger(i) || i < 0 || i >= t.queue.length) throw bad("Faixa inválida.");
    t.index = i; position = 0; playing = true;
  }
  if (cmd === "add") {
    if (typeof payload.id !== "string" || !VIDEO_YT.test(payload.id)) throw bad("Vídeo do YouTube inválido.");
    if (t.queue.length >= 40) throw bad("A fila já tem 40 faixas.");
    t.queue.push(payload.id);
    if (t.index < 0) selecionar(0);
  } else if (cmd === "remove") {
    const i = payload.index;
    if (!Number.isInteger(i) || i < 0 || i >= t.queue.length) throw bad("Faixa inválida.");
    t.queue.splice(i, 1);
    if (i < t.index) t.index--;
    else if (i === t.index) { t.index = Math.min(t.index, t.queue.length - 1); position = 0; playing = false; }
  } else if (cmd === "select") selecionar(payload.index);
  else if (cmd === "loop") { temFaixa(); t.loop = !t.loop; }
  else if (cmd === "pause") { temFaixa(); position = posReal ?? position; playing = false; }
  else if (cmd === "play") { temFaixa(); if (!playing) position = posReal ?? position; playing = true; }
  else if (cmd === "seek") {
    temFaixa();
    if (![10,-10].includes(payload.delta)) throw bad("Use um salto de 10 segundos.");
    const dur = typeof payload.duration === "number" && Number.isFinite(payload.duration) && payload.duration > 0
      ? Math.min(TRILHA_MAX, payload.duration) : TRILHA_MAX;
    position = Math.max(0, Math.min(dur, (posReal ?? position) + payload.delta));
  } else if (cmd === "ended") {
    temFaixa();
    if (!playing) throw bad("A trilha está pausada.");
    if (t.loop) selecionar(t.index);
    else if (t.index + 1 < t.queue.length) selecionar(t.index + 1);
    else { position = 0; playing = false; }
  } else throw bad("Comando de trilha inválido.");
  t.position = position; t.startedAt = playing ? agora : null; t.seq++;
  room.trilha = t;
  return { resposta: { trilha: trilhaPara(room) }, evento: "trilha", montar: () => ({ trilha: trilhaPara(room) }) };
}

// Cenas prontas são conteúdo privado da mesma mesa. Não carregam contas,
// membros, fichas, histórico, trilha compartilhada nem estado da iniciativa.
const MAX_CENAS_PRONTAS = 12;
const CENA_BYTES = 18 * 1024 * 1024;
const CENAS_BYTES = 32 * 1024 * 1024;
const snapshotLista = (v) => clone(Array.isArray(v) ? v : []);
const listaCenas = (room) => Array.isArray(room.preparedScenes) ? room.preparedScenes : [];
function listaCenasProntas(room) {
  return {
    activeId: room.activePreparedSceneId || null,
    canReturn: Boolean(room.sceneReturn?.board),
    scenes: listaCenas(room).map(({ id, name, savedAt, board }) =>
      ({ id, name, savedAt, tokens: board.tokens.length, hasMap: Boolean(board.map?.image), hasTrilha: Boolean(board.trilha) })),
  };
}
function tabuleiroDeMapaImportado(payload, room) {
  const img = payload.image;
  const match = typeof img === "string" && img.length <= LIMITE_IMAGEM_DATA &&
    img.match(/^data:(image\/(?:webp|png|jpeg));base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match || tipoRaster(Buffer.from(match[2].slice(0,16),"base64")) !== match[1])
    throw bad("O novo mapa precisa ser uma imagem PNG, WebP ou JPEG válida.");
  const g = payload.grid;
  if (!isObj(g) || !Number.isFinite(g.size) || g.size < 8 || g.size > 512 ||
      [g.offsetX,g.offsetY].some((n) => !Number.isFinite(n) || Math.abs(n)>512))
    throw bad("A grade precisa ter entre 8 e 512 pixels por casa.");
  function segs(list, limit, door=false) {
    if (!Array.isArray(list) || list.length > limit) throw bad("Há muitos trechos de parede ou portas.");
    return list.map((item) => {
      const {x1,y1,x2,y2}=item||{};
      if ([x1,y1,x2,y2].some((n)=>!Number.isFinite(n)||n< -128||n>3000) ||
          Math.hypot(x2-x1,y2-y1) < (door?12:.001)) throw bad("Parede ou porta fora do tamanho permitido.");
      return {x1,y1,x2,y2,...(door?{id:uid(),open:item.open===true,x:(x1+x2)/2,y:(y1+y2)/2}:{})};
    });
  }
  const existing = room.map?.grid;
  const meters = num(existing?.metersPerCell);
  return {map:{image:img,grid:{size:g.size,offsetX:g.offsetX,offsetY:g.offsetY,visible:g.visible!==false,
    metersPerCell:meters !== null && meters >= 0.1 && meters <= 100 ? meters : 1.5,
    diagonal:existing?.diagonal === "one-cell" ? "one-cell" : "euclidean"}},
    tokens:[], walls:segs(payload.walls,2000), doors:segs(payload.doors,500,true),
    vision:payload.vision===true, visionShared:false, fog:{on:payload.fog===true,cells:[]},fogScene:chaveNevoaImagem(img),
    props:[],drawings:[],areas:[],terrain:[],vfxPins:[],weather:null};
}
// Never seed demos from client content or into a board with any work in progress.
function tabuleiroAceitaDemo(room) {
  if (room.map || room.sceneReturn || room.activePreparedSceneId || room.boardEpoch ||
      room.curtain || room.vision === true || room.visionShared || room.weather) return false;
  if (["tokens","walls","doors","props","drawings","areas","terrain","vfxPins"]
      .some(key => Array.isArray(room[key]) && room[key].length)) return false;
  const fog = normalizarNevoa(room.fog);
  if (fog.on || pesoNevoa(fog)) return false;
  const ini = room.initiative;
  return !(ini?.entries?.length || ini?.turnId || ini?.call ||
    (room.groupRoll?.call && !room.groupRoll.call.closed) ||
    (room.macroUses || []).some(u => u.status === "pending") ||
    (room.abilityUses || []).some(u => u.status === "pending") ||
    (room.reactions || []).some(u => u.status === "pendente"));
}
let demoOficial;
function montarDemoOficial(room) {
  if (!demoOficial) {
    try {
      const source = JSON.parse(fs.readFileSync(path.join(ROOT,"public/art/observatorio-eclipse.uvtt"),"utf8"));
      const uv = lerUvtt(source);
      const geometry = ajustarUvtt(uv,1260,840);
      demoOficial = { image:uv.image, grid:{size:geometry.gridSize,offsetX:0,offsetY:0},
        walls:geometry.walls, doors:geometry.doors };
    } catch {
      throw new HttpError(503,"O material do Observatório não está disponível.","demo_unavailable");
    }
  }
  const board = tabuleiroDeMapaImportado(demoOficial,room);
  // Keep the official map embedded so saved scenes can still preview and travel
  // with their exports. Token portraits are versioned first-party assets.
  board.tokens = [
    ["Arquivista","arquivista",525,651,22,11],
    ["Cavaleiro do Eclipse","cavaleiro",609,651,32,14],
    ["Familiar","familiar",483,609,12,9],
    ["Constructo sentinela","constructo",609,273,34,13],
  ].map(([name, art, x, y, max, defense]) => ({
    id:uid(), name, image:"/art/token-"+art+".webp", x, y, size:42, ownerId:null,
    layer:"publica", hp:{current:max,max}, defense, conditions:[], light:null
  }));
  return board;
}
function capturarMesa(room, salvarTrilha = false) {
  return {
    map: clone(room.map ?? null),
    tokens: snapshotLista(room.tokens),
    walls: snapshotLista(room.walls), doors: snapshotLista(room.doors),
    vision: typeof room.vision === "boolean" ? room.vision : null, visionShared: room.visionShared === true,
    props: normalizarProps(room.props), drawings: normalizarDesenhos(room.drawings),
    areas: snapshotLista(room.areas), terrain: normalizarTerrain(room.terrain),
    fog: normalizarNevoa(room.fog), fogScene: nevoaCenaAtiva(room),
    // Timers de animação existentes continuam com o prazo original.
    vfxPins: normalizarVfxPins(room.vfxPins, room.tokens),
    weather: clone(room.weather ?? null),
    ...(salvarTrilha && room.trilha?.queue?.length ? { trilha: trilhaPausadaDaCena(room) } : {}),
  };
}
function trilhaPausadaDaCena(room) {
  const t = normalizarTrilha(room.trilha);
  const pos = t.position + (t.startedAt ? Math.max(0, Date.now() - t.startedAt) / 1000 : 0);
  return normalizarTrilha({ ...t, position: pos, startedAt: null });
}
const tamanhoCena = (s) => Buffer.byteLength(JSON.stringify(s), "utf8");
function impedirTrocaEmCombate(room) {
  const ini = room.initiative;
  if (ini?.turnId || ini?.call || ini?.entries?.length ||
      (room.groupRoll?.call && !room.groupRoll.call.closed) ||
      (room.macroUses || []).some((u) => u.status === "pending") ||
      (room.abilityUses || []).some((u) => u.status === "pending") ||
      (Array.isArray(room.reactions) && room.reactions.some((u) => u.status === "pendente")))
    throw new HttpError(409, "Finalize a iniciativa e resolva as ações pendentes antes de trocar de cena.", "cena_combate_ativo");
}
function abrirMesaPronta(room, alvo, idAtivo) {
  impedirTrocaEmCombate(room);
  const volta = capturarMesa(room, Boolean(alvo.trilha?.queue?.length && room.trilha?.queue?.length));
  if (tamanhoCena(volta) > CENA_BYTES)
    throw bad("Não dá para guardar uma cópia de retorno: a mesa atual é grande demais.");
  const nova = clone(alvo);
  const proximaChave = idAtivo ? "scene-" + idAtivo : nova.fogScene;
  // Calcula o arquivo em cópia antes de cuidar do tabuleiro real.
  const fogStage = { map: room.map, fog: room.fog, fogScene: room.fogScene, fogScenes: room.fogScenes };
  if (proximaChave !== nevoaCenaAtiva(fogStage)) trocarNevoaCena(fogStage, proximaChave);
  nova.fogScene = proximaChave;
  nova.fogScenes = fogStage.fogScenes || {};
  // PV de uma ficha viva prevalece sobre PV antigo capturado numa cena.
  for (const token of nova.tokens) sincronizarVidaDoToken(room, token);
  const saved = normalizarTrilha(nova.trilha);
  const live = normalizarTrilha(room.trilha);
  const faixa = saved.queue[saved.index];
  delete nova.trilha;
  // The scene chooses a track, never replaces the common queue or resumes a paused table.
  if (faixa && faixa !== live.queue[live.index] && idAtivo !== room.activePreparedSceneId) {
    let index = live.queue.indexOf(faixa);
    if (index < 0) {
      if (live.queue.length < 40) { index = live.queue.length; live.queue.push(faixa); }
      else throw bad("A fila da mesa está cheia e não inclui a faixa desta cena. Libere uma vaga na trilha antes de abrir.");
    }
    nova.trilha = { ...live, index, position: saved.position, seq: live.seq + 1,
      startedAt: live.startedAt ? Date.now() : null };
  }
  const next = { board: volta, activeId: room.activePreparedSceneId ?? null };
  Object.assign(room, nova, { sceneReturn: next, activePreparedSceneId: idAtivo, boardEpoch: uid() });
}
const ACAO_DE_TABULEIRO = /^(scene\.|atlas\.note\.|token\.|map\.|fog\.|walls\.|door\.|drawing\.|draw\.|area\.|prop\.|terrain\.|vision(?:\.|$)|vfx\.pin\.|worldmap\.region\.open$|campaign\.import$|(?:ability|macro)\.(?:use|confirm)$|initiative\.(?:add|rollMine|group|ungroup)$|bestiary\.spawnBatch$|powers\.play$|combat\.undo$)/;

function validarEpocaDoTabuleiro(room, body) {
  if ((body.boardEpoch ?? null) !== (room.boardEpoch ?? null))
    throw new HttpError(409, "A cena mudou. Aguarde a mesa atualizar antes de editar.", "cena_atualizada");
}

function aplicarAcao(room, member, type, payload) {
  // Retorna {resposta, evento, montar} — montar(member) filtra por pessoa.
  const mestre = ehMestre(member);
  const cortinaPara = (m) => room.curtain && !ehMestre(m);

  switch (type) {

    case "combat.undo": return aplicarUndoCombate(room, member, payload);

    case "plugin.applyPreset": {
      const current = normalizarPlugins(room.plugins);
      const missing = typeof payload.preset === "string" ? missingPresetModules(payload.preset, current) : null;
      if (!missing || missing.some((key) => !Object.hasOwn(PLUGINS, key))) throw bad("Conjunto de módulos desconhecido.");
      if (!Array.isArray(payload.expected) || payload.expected.length !== missing.length ||
          missing.some((key, i) => payload.expected[i] !== key)) {
        throw new HttpError(409, "Os módulos mudaram. Confira a prévia antes de aplicar.", "plugin_preset_changed");
      }
      for (const key of missing) current[key] = true;
      room.plugins = current;
      return { resposta: { plugins: pluginsPara(member, room) }, evento: "plugins",
        montar: (m) => ({ plugins: pluginsPara(m, room) }) };
    }
    case "plugin.enableAll": {
      room.plugins = Object.fromEntries(Object.keys(PLUGINS).filter((k) => k !== "vfxstudio" || room.plugins?.vfxstudio).map((k) => [k, true]));
      return { resposta: { plugins: pluginsPara(member, room) }, evento: "plugins",
        montar: (m) => ({ plugins: pluginsPara(m, room) }) };
    }
    case "plugin.set": { // só mestre (ACOES_MESTRE)
      const plugin = semAcento(payload.plugin ?? payload.id ?? "");
      if (!Object.hasOwn(PLUGINS, plugin)) throw bad("Plugin desconhecido.");
      room.plugins = normalizarPlugins(room.plugins);
      const on = payload.on === true;
      if (on) {room.plugins[plugin] = true;if(plugin==="vfxstudio")room.plugins.vfx=true;} else delete room.plugins[plugin];
      return { resposta: { plugins: pluginsPara(member, room), plugin, on },
        evento: "plugins",
        montar: (m) => ({ plugins: pluginsPara(m, room), plugin, on }) };
    }

    case "dice.skin.set": {
      const skinId = str(payload.skinId ?? payload.skin, 40);
      if (!DICE_SKINS.has(skinId)) throw bad("Skin de dado desconhecida.");
      member.diceSkin = skinId;
      return { resposta: { skinId, memberId: member.id },
        evento: "dice-skin",
        montar: () => ({ memberId: member.id, skinId }) };
    }

    case "dice.mode.set": {
      const mode = str(payload.mode ?? payload.modo, 20);
      if (mode !== "bandeja" && mode !== "mapa") throw bad("Modo de dado: bandeja ou mapa.");
      member.diceMode = mode;
      return { resposta: { mode, memberId: member.id },
        evento: "dice-skin",
        montar: () => ({ memberId: member.id, skinId: skinDado(member.diceSkin), mode }) };
    }

    case "chat": {
      const text = str(payload.text ?? payload.message, 2000);
      if (!text) throw bad("Mensagem vazia ou longa demais (máx. 2000).");
      // Sem destinatário = todos. Com toId = sussurro só p/ os dois.
      const toId = str(payload.toId ?? payload.recipientId ?? payload.whisperTo, 80);
      let msg;
      if (toId) {
        const destino = membro(room, toId);
        if (!destino || destino.kicked) throw bad("Essa pessoa não está mais na sala.");
        if (destino.id === member.id) throw bad("Sussurrar para você mesmo não precisa :)");
        if (destino.role === "espectador") {
          throw bad("Espectador só assiste e não recebe sussurro.");
        }
        msg = {
          id: uid(), kind: "whisper", authorId: member.id, authorName: member.name,
          toId: destino.id, toName: destino.name,
          text, createdAt: now(), revision: room.revision,
        };
      } else {
        msg = {
          id: uid(), kind: "chat", authorId: member.id, authorName: member.name,
          text, createdAt: now(), revision: room.revision,
        };
      }
      room.chat.push(msg);
      if (room.chat.length > MAX_CHAT) room.chat.splice(0, room.chat.length - MAX_CHAT);
      return {
        resposta: { message: clone(msg), messageId: msg.id },
        evento: "chat",
        // Filtrado por pessoa: sussurro alheio não gera evento nenhum.
        montar: (m) => {
          const visivel = filtrarMensagem(m, room, msg);
          return visivel ? { message: visivel } : null;
        },
      };
    }

    case "roll": {
      const roll = sortearRolagem(member, payload);
      const msg = registrarRolagem(room, member, roll);
      const tag = payload.clientId;
      const requestId = typeof tag === "string" && /^roll-[a-z0-9-]{1,80}$/.test(tag) ? tag : null;
      return {
        resposta: { roll: filtrarRolagem(member, roll), rollId: roll.id, messageId: msg.id },
        evento: "roll",
        montar: (m) => {
          const visivel = filtrarRolagem(m, roll);
          if (!visivel) return null; // terceiro/espectador: nenhum evento
          return { roll: visivel, message: filtrarMensagem(m, room, msg),
            ...(requestId && m.id === member.id ? { requestId } : {}) };
        },
      };
    }

    case "token.add":
    case "token.move":
    case "token.remove": {
      const bruto = isObj(payload.token) ? payload.token : payload;
      const id = str(bruto.id ?? payload.tokenId, 80) || (type === "token.add" ? uid() : null);
      if (!id) throw bad("Token precisa de id.");
      const existente = room.tokens.find((t) => t.id === id) || null;

      if (type === "token.add") {
        if (existente) throw new HttpError(409, "Já existe um token com esse id.", "conflito");
        const token = { ...clone(bruto), id, layer: camadaDe(bruto) };
        if (token.layer === "secreta" && !mestre) {
          throw forbidden("Só o mestre coloca token na camada secreta.");
        }
        if (!mestre && token.ownerId && token.ownerId !== member.id) {
          throw forbidden("Jogador só adiciona token dele ou sem dono.");
        }
        token.ownerId = mestre ? token.ownerId ?? null : member.id;
        if(!mestre&&token.sheetId!=null&&token.sheetId!==member.id)throw forbidden("Jogador só vincula a própria ficha.");
        token.npcPhrase = str(token.npcPhrase ?? token.frase, 140) || null; delete token.frase;
        token.npcPhraseVisible = !!token.npcPhraseVisible && !!token.npcPhrase;
        if (!mestre) { delete token.npcPhrase; token.npcPhraseVisible = false; }
        token.conditions = normalizarCondicoes(token.conditions);
        if (normalizarVida(token.hp) === undefined) {
          throw bad("Vida do token deve ser {current: 0–max, max: 1–9999}.");
        }
        if (normalizarLuz(token.light) === undefined) {
          throw bad("Luz do token deve ser {on: true/false, radius: 1–12 casas}.");
        }
        token.light = normalizarLuz(token.light) ?? null;
        if (!mestre) delete token.sightRangeM;
        else if (token.sightRangeM !== undefined) token.sightRangeM = validarAlcanceVisao(token.sightRangeM);
        if (token.defense !== undefined || token.defesa !== undefined) {
          const defesa = intIn(token.defense ?? token.defesa, -99, 999);
          if (defesa === null) throw bad("Defesa do token deve ser um número.");
          token.defense = defesa; delete token.defesa;
        }
        sincronizarVidaDoToken(room, token);
        // Imagem própria do usuário: só dataURL de imagem (ou URL) e com teto,
        // para um token não pesar a sala. Papel/camada já validados acima.
        for (const campo of ["image", "img"]) {
          const v = token[campo];
          if (v == null || v === "") continue;
          if (typeof v !== "string" || v.length > 900000 ||
              !/^(data:image\/(png|jpe?g|webp|svg\+xml)[;,]|https?:\/\/|\/)/.test(v)) {
            throw bad("Imagem do token deve ser PNG, JPG, WebP ou SVG de até ~900 KB.");
          }
        }
        if (JSON.stringify(token).length > 2 * 1024 * 1024) throw bad("Token grande demais.");
        room.tokens.push(token);
        return {
          resposta: { token: tokenPara(member, token), tokenId: id },
          evento: type,
          montar: (m) => (tokenVisivel(m, room, token)
            ? { token: tokenPara(m, token) }
            : cortinaPara(m) && token.layer !== "secreta" ? pingCortina() : null),
        };
      }

      if (!existente) throw notFound("Token não encontrado.");
      if (!mestre) {
        if (existente.layer === "secreta") throw forbidden("Token da camada secreta é só do mestre.");
        if (existente.ownerId !== member.id) {
          throw forbidden("Jogador só move/remove token dele.");
        }
      }
      if (type === "token.remove") {
        removerDaIniciativa(room, (e) => e.tokenId === id);
        room.tokens = room.tokens.filter((t) => t.id !== id);
        room.vfxPins = normalizarVfxPins(room.vfxPins, room.tokens);
        return {
          resposta: { tokenId: id },
          evento: type,
          montar: (m) => (tokenVisivel(m, room, existente)
            ? { tokenId: id, initiative: iniciativaPara(m, room), moveLimit: moveLimitPara(m, room), vfxPins: vfxPinsPara(m, room) }
            : cortinaPara(m) && existente.layer !== "secreta" ? pingCortina() : null),
        };
      }
      // token.move: mescla os campos enviados (x, y, nome, etc.)
      const { id: _ignora, ...campos } = clone(bruto);
      if (!mestre && campos.ownerId !== undefined && campos.ownerId !== member.id) {
        throw forbidden("Jogador não passa token para outra pessoa.");
      }
      if(!mestre&&campos.sheetId!==undefined&&campos.sheetId!==null&&campos.sheetId!==member.id)throw forbidden("Jogador só vincula a própria ficha.");
      const camadaAnterior = existente.layer;
      if (campos.layer !== undefined || campos.camada !== undefined || campos.secret !== undefined) {
        const novaCamada = camadaDe({ ...existente, ...campos });
        if (novaCamada === "secreta" && !mestre) {
          throw forbidden("Só o mestre coloca token na camada secreta.");
        }
        campos.layer = novaCamada;
        delete campos.camada; delete campos.secret;
      }
      if (campos.conditions !== undefined) {
        campos.conditions = normalizarCondicoes(campos.conditions);
      }
      delete campos.hp; delete campos.vida; // vida só pela ação token.hp
      if (campos.npcPhrase !== undefined || campos.frase !== undefined ||
          campos.npcPhraseVisible !== undefined) {
        if (!mestre) throw forbidden("Só o mestre edita a ficha rápida de NPC.");
        if (campos.npcPhrase !== undefined || campos.frase !== undefined) {
          campos.npcPhrase = str(campos.npcPhrase ?? campos.frase, 140) || null;
        }
        delete campos.frase;
        const fraseFinal = campos.npcPhrase !== undefined ? campos.npcPhrase : existente.npcPhrase;
        campos.npcPhraseVisible = campos.npcPhraseVisible !== undefined
          ? !!campos.npcPhraseVisible && !!fraseFinal
          : !!existente.npcPhraseVisible && !!fraseFinal;
      }
      delete campos.light; delete campos.luz; // luz só pela ação token.light
      if (campos.sightRangeM !== undefined) {
        if (!mestre) throw forbidden("Só o mestre altera o alcance de visão do token.");
        campos.sightRangeM = validarAlcanceVisao(campos.sightRangeM);
      }
      if (campos.heightM !== undefined) {
        const altura = Number(campos.heightM);
        if (!Number.isFinite(altura) || altura < 0 || altura > 30) {
          throw bad("Altura do token deve ser 0–30 m.");
        }
        campos.heightM = Math.round(altura * 10) / 10;
      }
      if (campos.defense !== undefined || campos.defesa !== undefined) {
        const defesa = campos.defense === null || campos.defesa === null ? null
          : intIn(campos.defense ?? campos.defesa, -99, 999);
        if (defesa === null && campos.defense !== null && campos.defesa !== null)
          throw bad("Defesa do token deve ser um número.");
        campos.defense = defesa; delete campos.defesa;
      }
      // Movimento limitado por turno (plugin): só durante iniciativa.
      if (normalizarPlugins(room.plugins).movelimit &&
          (campos.x !== undefined || campos.y !== undefined) &&
          room.initiative?.turnId && (room.initiative.entries || []).length) {
        const ativos = iniciativaAtivos(room);
        const atual = ativos.find((e) => e.tokenId === existente.id) ||
          ativos.find((e) => !e.tokenId && existente.ownerId &&
            (e.ownerId === existente.ownerId || e.memberId === existente.ownerId)) ||
          (ativos.length === 1 && existente.ownerId
            ? ativos.find((e) => e.ownerId === existente.ownerId || e.memberId === existente.ownerId) : null);
        const ehDoTurno = !!atual;
        if (!ehDoTurno && !mestre)
          throw bad("Não é o turno desse token — espera tua vez na iniciativa.");
        if (ehDoTurno && (!mestre || payload.force !== true)) {
          const limite = normalizarMoveLimit(room.moveLimit);
          room.moveLimit = limite;
          const dx = (num(campos.x) ?? existente.x ?? 0) - (existente.x ?? 0);
          const dy = (num(campos.y) ?? existente.y ?? 0) - (existente.y ?? 0);
          let casas = casasDaGrade(room.map?.grid, dx, dy);
          const destino = { ...existente, x: num(campos.x) ?? existente.x, y: num(campos.y) ?? existente.y };
          if (zonaDoToken(room, destino, "dificil")) casas *= 2; // terreno difícil custa o dobro
          const usado = limite.used[atual.id] || 0;
          const orcamento = limiteDeMovimento(room, limite.cells, existente.ownerId);
          if (usado + casas > orcamento + 0.01)
            throw bad(`Movimento acabou: restam ${Math.max(0, orcamento - usado).toFixed(1)} casa(s) neste turno.`);
          limite.used[atual.id] = usado + casas;
        }
      }
      Object.assign(existente, campos);
      return {
        resposta: { token: tokenPara(member, existente), tokenId: id,
          moveLimit: moveLimitPara(member, room) },
        evento: type,
        montar: (m) => {
          const mudouCamada = existente.layer !== camadaAnterior;
          if (tokenVisivel(m, room, existente)) return {
            token: tokenPara(m, existente), moveLimit: moveLimitPara(m, room),
            ...(mudouCamada ? { initiative: iniciativaPara(m, room), vfxPins: vfxPinsPara(m, room) } : {}),
          };
          if (!cortinaPara(m) && mudouCamada && camadaAnterior !== "secreta") return {
            hiddenTokenId: existente.id, initiative: iniciativaPara(m, room),
            moveLimit: moveLimitPara(m, room), vfxPins: vfxPinsPara(m, room),
          };
          return cortinaPara(m) && existente.layer !== "secreta" ? pingCortina() : null;
        },
      };
    }

    case "token.condition": {
      // Liga/desliga uma condição. Sem `on`, alterna; com `on`, fixa o estado
      // (é assim que o Alt+Z desfaz sem depender do estado atual).
      const tokenId = str(payload.tokenId ?? payload.id, 80);
      const token = tokenId ? room.tokens.find((t) => t.id === tokenId) : null;
      if (!token) throw notFound("Token não encontrado.");
      if (!mestre && token.layer === "secreta") {
        throw forbidden("Token da camada secreta é só do mestre.");
      }
      if (!mestre && token.ownerId !== member.id) {
        throw forbidden("Só o dono do token e o mestre mexem nas condições dele.");
      }
      const condicao = normalizarCondicao(
        isObj(payload.condition) ? payload.condition : payload);
      if (!condicao) {
        throw bad("Condição precisa de nome e um dos ícones, ou nome e emoji.");
      }
      token.conditions = normalizarCondicoes(token.conditions);
      const ativa = token.conditions.some((c) => c.id === condicao.id);
      const ligar = typeof payload.on === "boolean" ? payload.on : !ativa;
      if (ligar && !ativa) {
        if (token.conditions.length >= MAX_CONDICOES) {
          throw bad(`Máximo de ${MAX_CONDICOES} condições por token.`);
        }
        token.conditions.push(condicao);
      } else if (!ligar && ativa) {
        token.conditions = token.conditions.filter((c) => c.id !== condicao.id);
      }
      return {
        resposta: {
          token: tokenPara(member, token), tokenId: token.id,
          condition: condicao, on: ligar,
        },
        evento: type,
        montar: (m) => (tokenVisivel(m, room, token)
          ? { token: tokenPara(m, token) }
          : cortinaPara(m) && token.layer !== "secreta" ? pingCortina() : null),
      };
    }

    case "token.hp": {
      // Barra de vida: {delta} (−/+), {current, max, visible} ou {remove:true}.
      // Só dono e mestre; token secreto nem existe para jogador.
      const tokenId = str(payload.tokenId ?? payload.id, 80);
      const token = tokenId ? room.tokens.find((t) => t.id === tokenId) : null;
      if (!token) throw notFound("Token não encontrado.");
      if (!mestre && token.layer === "secreta") {
        throw forbidden("Token da camada secreta é só do mestre.");
      }
      if (!mestre && token.ownerId !== member.id) {
        throw forbidden("Só o dono do token e o mestre mexem na vida dele.");
      }
      const ligada = vidaDaFicha(room, token);
      if(!mestre&&ligada&&ligada.ownerId!==member.id)throw forbidden("Só o dono da ficha e o mestre alteram a vida vinculada.");
      sincronizarVidaDoToken(room, token); // parte do valor certo da ficha
      const bruto = isObj(payload.hp) ? payload.hp : payload;
      const hpBefore = clone(token.hp ?? null);
      if (Object.hasOwn(bruto, "expected")) {
        const e = bruto.expected;
        if (e !== null && (!isObj(e) || !Number.isInteger(e.current) || !Number.isInteger(e.max) ||
            e.max < 1 || e.max > MAX_VIDA || e.current < 0 || e.current > e.max || typeof e.visible !== "boolean"))
          throw bad("Estado anterior da vida inválido.");
        const confere = e === null ? hpBefore === null
          : hpBefore && hpBefore.current === e.current && hpBefore.max === e.max && hpBefore.visible === e.visible;
        if (!confere) throw new HttpError(409, "A vida desse token mudou. Nada foi sobrescrito.", "hp_alterado");
      }
      if (bruto.remove === true || payload.remove === true) {
        // Com ficha ligada a barra é da ficha: remover vira só ocultar.
        token.hp = ligada && token.hp ? { ...token.hp, visible: false } : null;
      } else {
        const delta = bruto.delta === undefined ? null : intIn(bruto.delta, -MAX_VIDA, MAX_VIDA);
        if (bruto.delta !== undefined && delta === null) throw bad("delta de vida inválido.");
        const base = token.hp || { current: 10, max: 10, visible: true };
        const maxBruto = bruto.max ?? bruto.maximo;
        const max = maxBruto === undefined ? base.max : intIn(maxBruto, 1, MAX_VIDA);
        if (max === null) throw bad("Máximo de vida deve ser 1–9999.");
        const atualBruto = bruto.current ?? bruto.valor ?? bruto.atual;
        let current = atualBruto === undefined
          ? base.current + (delta ?? 0)
          : intIn(atualBruto, 0, MAX_VIDA);
        if (current === null) throw bad("Vida atual deve ser 0–9999.");
        current = Math.max(0, Math.min(current, max)); // −/+ param nas pontas
        const visible = typeof bruto.visible === "boolean" ? bruto.visible
          : typeof bruto.mostrar === "boolean" ? bruto.mostrar : base.visible;
        token.hp = { current, max, visible };
        gravarVidaNaFicha(room, token); // token → ficha, mesmo número
      }
      const sheetLigada = ligada ? clone(room.sheets[ligada.ownerId]) : null;
      return {
        resposta: { token: tokenPara(member, token), tokenId: token.id, hp: clone(token.hp), hpBefore,
          ...(sheetLigada ? { sheet: sheetLigada, ownerId: ligada.ownerId } : {}) },
        evento: type,
        montar: (m) => (tokenVisivel(m, room, token)
          ? { token: tokenPara(m, token),
              ...(sheetLigada ? { sheet: sheetLigada, ownerId: ligada.ownerId } : {}) }
          : cortinaPara(m) && token.layer !== "secreta" ? pingCortina() : null),
      };
    }

    case "token.light": {
      // Luz da tocha: {on} liga/desliga (sem `on`, alterna), {radius} em
      // casas ajusta o raio. Só dono e mestre; token secreto nem existe
      // para jogador. Alt+Z = mesma ação com o estado anterior.
      const tokenId = str(payload.tokenId ?? payload.id, 80);
      const token = tokenId ? room.tokens.find((t) => t.id === tokenId) : null;
      if (!token) throw notFound("Token não encontrado.");
      if (!mestre && token.layer === "secreta") {
        throw forbidden("Token da camada secreta é só do mestre.");
      }
      if (!mestre && token.ownerId !== member.id) {
        throw forbidden("Só o dono do token e o mestre mexem na luz dele.");
      }
      const bruto = isObj(payload.light) ? payload.light : payload;
      if (bruto.remove === true) {
        token.light = null;
        return {
          resposta: { token: tokenPara(member, token), tokenId: token.id, light: null },
          evento: type,
          montar: (m) => (tokenVisivel(m, room, token)
            ? { token: tokenPara(m, token) }
            : cortinaPara(m) && token.layer !== "secreta" ? pingCortina() : null),
        };
      }
      const atual = normalizarLuz(token.light) ??
        { on: false, radius: 4, rangeM: null, angle: 360, direction: 0,
          edge: "suave", kind: "tocha" };
      const mesclada = { ...atual };
      for (const campo of ["radius", "rangeM", "angle", "direction", "edge", "kind"]) {
        if (bruto[campo] !== undefined) mesclada[campo] = bruto[campo];
      }
      if (bruto.raio !== undefined) mesclada.radius = bruto.raio;
      const onBruto = bruto.on ?? bruto.ligada;
      if (onBruto !== undefined && typeof onBruto !== "boolean") {
        throw bad("Luz deve ser ligada ou desligada (on: true/false).");
      }
      const ajustou = ["radius", "rangeM", "angle", "direction", "edge", "kind", "raio"]
        .some((c) => bruto[c] !== undefined);
      mesclada.on = onBruto !== undefined ? onBruto : ajustou ? atual.on : !atual.on;
      const normalizada = normalizarLuz(mesclada);
      if (normalizada === undefined) {
        throw bad("Luz inválida: alcance 1–60 m, ângulo 15–360°, borda suave/pontilhada.");
      }
      token.light = normalizada;
      return {
        resposta: { token: tokenPara(member, token), tokenId: token.id, light: clone(token.light) },
        evento: type,
        montar: (m) => (tokenVisivel(m, room, token)
          ? { token: tokenPara(m, token) }
          : cortinaPara(m) && token.layer !== "secreta" ? pingCortina() : null),
      };
    }

    case "atlas.note.save":
    case "atlas.note.remove": {
      const active = nevoaCenaAtiva(room);
      if (!room.map || payload.scope !== active)
        throw new HttpError(409, "O mapa mudou. Volte às notas e tente de novo.", "atlas_map_changed");
      const notes = atlasNotes(room,active);
      const previous = notes.find(n=>n.id===payload.id);
      if (payload.id != null && (!previous || previous.version !== payload.version))
        throw new HttpError(409, "A nota mudou em outra aba. Reabra antes de editar.", "atlas_note_changed");
      if (type === "atlas.note.remove") {
        if (!previous) throw bad("Escolha uma nota.");
        atlasStore(room,active,notes.filter(n=>n.id!==previous.id));
      } else {
        const fields = atlasFields(payload), point = previous || atlasPoint(payload.x,payload.y);
        if (!fields || !point) throw bad("Informe um título e marque uma posição no mapa.");
        if (!previous && (notes.length >= ATLAS_PER_MAP || atlasTotal(room) >= ATLAS_PER_ROOM))
          throw bad("Limite de notas atingido. Remova uma nota antes de criar outra.");
        const note = {id:previous?.id || uid(),version:uid(),x:point.x,y:point.y,...fields};
        atlasStore(room,active,previous ? notes.map(n=>n.id===note.id?note:n) : [...notes,note]);
      }
      const atlas = atlasSnapshot(room);
      return {resposta:{atlas},evento:"atlas.notes",montar:(m,client)=>ehMestre(m) && client?.powersVerified ? {atlas} : null};
    }

    case "scene.demo": {
      if (Object.keys(payload).length) throw bad("A demonstração não recebe conteúdo personalizado.");
      if (!tabuleiroAceitaDemo(room)) throw new HttpError(409,
        "Só uma mesa com o tabuleiro completamente vazio pode receber a demonstração.",
        "demo_board_not_blank");
      const board = montarDemoOficial(room);
      abrirMesaPronta(room,board,null);
      return { resposta:{ name:"Observatório do Eclipse", tokenCount:board.tokens.length, boardEpoch:room.boardEpoch },
        evento:"state", montar:(m, client)=>estadoPara(m,room,client?.powersVerified) };
    }

    case "scene.importMap":
    case "scene.music":
    case "scene.save":
    case "scene.duplicate":
    case "scene.open":
    case "scene.return":
    case "scene.remove": {
      const scenes = listaCenas(room);
      if (type === "scene.save" || type === "scene.importMap") {
        const name = str(payload.name, 64);
        if (!name) throw bad("Dê um nome para a cena.");
        if (scenes.length >= MAX_CENAS_PRONTAS) throw bad("A mesa chegou ao limite de cenas prontas.");
        const board = type === "scene.importMap" ? tabuleiroDeMapaImportado(payload, room) : capturarMesa(room, payload.withMusic === true);
        const bytes = tamanhoCena(board);
        if (bytes > CENA_BYTES || scenes.reduce((n, scene) => n + tamanhoCena(scene.board), 0) + bytes > CENAS_BYTES)
          throw bad("Essa biblioteca de cenas ficaria grande demais. Use mapas menores ou remova uma cena antiga.");
        const scene = { id: uid(), name, savedAt: now(), board };
        if (type === "scene.save" && !atlasCopy(room,nevoaCenaAtiva(room),"scene-"+scene.id,uid))
          throw bad("A biblioteca de notas está cheia. Remova algumas notas para salvar esta cena com notas.");
        if (type === "scene.importMap" && payload.open === true) abrirMesaPronta(room, board, scene.id);
        room.preparedScenes = [...scenes, scene];
      } else if (type === "scene.duplicate") {
        const original = scenes.find((s) => s.id === payload.id);
        if (!original) throw notFound("Cena não encontrada.");
        const name = typeof payload.name === "string" && payload.name.length <= 64 ? str(payload.name, 64) : "";
        if (!name) throw bad("Dê um nome para a cópia da cena (até 64 caracteres).");
        if (scenes.some((s) => semAcento(s.name) === semAcento(name))) throw new HttpError(400, "Já existe uma cena com esse nome.", "cena_nome_repetido");
        if (scenes.length >= MAX_CENAS_PRONTAS) throw bad("A mesa chegou ao limite de cenas prontas.");
        const bytes = tamanhoCena(original.board);
        if (bytes > CENA_BYTES || scenes.reduce((n, s) => n + tamanhoCena(s.board), 0) + bytes > CENAS_BYTES)
          throw bad("Essa cópia ultrapassaria o espaço da biblioteca de cenas.");
        const id = uid();
        if (!atlasCopy(room,"scene-"+original.id,"scene-"+id,uid))
          throw bad("A biblioteca de notas está cheia. Remova algumas notas para duplicar esta cena.");
        room.preparedScenes = [...scenes, {id, name, savedAt:now(), board:clone(original.board)}];
      } else if (type === "scene.return") {
        const last = room.sceneReturn;
        if (!last?.board) throw notFound("Não há uma montagem anterior guardada.");
        abrirMesaPronta(room, last.board, scenes.some((s) => s.id === last.activeId) ? last.activeId : null);
      } else {
        const scene = scenes.find((s) => s.id === payload.id);
        if (!scene) throw notFound("Cena não encontrada.");
        if (type === "scene.open") abrirMesaPronta(room, scene.board, scene.id);
        else if (type === "scene.music") {
          const board = { ...scene.board };
          delete board.trilha;
          if (payload.remove !== true) {
            const live = normalizarTrilha(room.trilha), selected = live.queue[live.index];
            if (!selected) throw bad("Escolha uma faixa na trilha antes de vincular.");
            board.trilha = normalizarTrilha({ queue: [selected], index: 0 });
          }
          const bytes = tamanhoCena(board);
          if (bytes > CENA_BYTES || scenes.reduce((n, other) => n + (other.id === scene.id ? bytes : tamanhoCena(other.board)), 0) > CENAS_BYTES)
            throw bad("A biblioteca de cenas está cheia.");
          room.preparedScenes = scenes.map((other) => other.id === scene.id ? { ...scene, board } : other);
        } else {
          room.preparedScenes = scenes.filter((s) => s.id !== scene.id);
          if (room.activePreparedSceneId === scene.id) room.activePreparedSceneId = null;
        }
      }
      const moveu = type === "scene.open" || type === "scene.return" || (type === "scene.importMap" && payload.open === true);
      return {
        resposta: { preparedScenes: listaCenasProntas(room), boardEpoch: room.boardEpoch ?? null },
        evento: "state",
        montar: (m, client) => moveu || ehMestre(m) ? estadoPara(m, room, client?.powersVerified) : null,
      };
    }

    case "map.set": {
      const image = payload.image ?? null;
      if (image !== null) {
        if (typeof image !== "string" || image.length > 12 * 1024 * 1024 ||
            !/^(data:image\/|https?:\/\/|\/)/.test(image)) {
          throw bad("image deve ser dataURL de imagem ou URL.");
        }
      }
      const g = isObj(payload.grid) ? payload.grid : {};
      const metros = g.metersPerCell ?? g.meters ?? room.map?.grid?.metersPerCell ?? 1.5;
      if (num(metros) === null || num(metros) < 0.1 || num(metros) > 100) {
        throw bad("grid.metersPerCell deve ficar entre 0,1 e 100.");
      }
      const trocouImagem = (room.map?.image ?? null) !== image;
      if (trocouImagem) {
        trocarNevoaCena(room, chaveNevoaImagem(image));
        removerVfxDoMapa(room);
      }
      room.map = {
        image,
        ...(image === null && (payload.blank ?? room.map?.blank) === true ? { blank: true } : {}),
        grid: {
          size: num(g.size) ?? 50,
          offsetX: num(g.offsetX) ?? 0,
          offsetY: num(g.offsetY) ?? 0,
          visible: g.visible !== false,
          metersPerCell: num(metros),
          diagonal: (g.diagonal ?? room.map?.grid?.diagonal) === "one-cell" ? "one-cell" : "euclidean",
        },
      };
      return {
        resposta: { map: clone(room.map) },
        evento: type,
        montar: (m,client) => (cortinaPara(m) ? pingCortina() : {
          map: clone(room.map), ...nevoaCenaDelta(m, room),
          ...(ehMestre(m) && client?.powersVerified ? {atlas:atlasSnapshot(room)} : {}),
          ...(trocouImagem ? { vfxPins: vfxPinsPara(m, room) } : {}),
        }),
      };
    }

    case "curtain": {
      const on = payload.on ?? payload.curtain ?? payload.value;
      if (typeof on !== "boolean") throw bad("curtain precisa de {on: true|false}.");
      room.curtain = on;
      room.curtainSinceRevision = on ? room.revision : null;
      return {
        resposta: { curtain: on },
        evento: type,
        // Ao liberar, manda o estado filtrado inteiro: a cena retida chega de uma vez.
        montar: (m, client) => (on && !ehMestre(m)
          ? pingCortina()
          : { curtain: on, state: estadoPara(m, room, client?.powersVerified) }),
      };
    }

    case "vision.set": {
      const { on, shared } = payload;
      if ((on !== undefined && typeof on !== "boolean") ||
          (shared !== undefined && typeof shared !== "boolean") ||
          (on === undefined && shared === undefined)) throw bad("Configuração de visão inválida.");
      if (on !== undefined) room.vision = on;
      if (shared !== undefined) room.visionShared = shared;
      const settings = { vision: typeof room.vision === "boolean" ? room.vision : null,
        visionShared: room.visionShared === true };
      return { resposta: settings, evento: type,
        montar: (m) => (cortinaPara(m) ? pingCortina() : settings) };
    }

    case "walls.set": {
      const walls = payload.walls ?? [];
      const doors = payload.doors ?? room.doors;
      if (!Array.isArray(walls) || walls.length > 2000 ||
          !Array.isArray(doors) || doors.length > 500) throw bad("walls/doors inválidos.");
      const paredes = walls.map((w) => {
        const parede = { x1: num(w?.x1), y1: num(w?.y1), x2: num(w?.x2), y2: num(w?.y2) };
        if (Object.values(parede).some((v) => v === null)) throw bad("Parede com coordenada inválida.");
        return parede;
      });
      const portas = doors.map((d) => {
        const id = str(d?.id, 80);
        if (!id) throw bad("Porta sem identificador.");
        if ([d.x1, d.y1, d.x2, d.y2].some((v) => v !== undefined)) {
          const [x1, y1, x2, y2] = [d.x1, d.y1, d.x2, d.y2].map((v) => typeof v === "number" ? num(v) : null);
          if ([x1, y1, x2, y2].includes(null) || Math.hypot(x2 - x1, y2 - y1) < 12)
            throw bad("Porta precisa de dois pontos válidos, separados por pelo menos 12 px.");
          return { id, x1, y1, x2, y2, x: (x1 + x2) / 2, y: (y1 + y2) / 2, open: !!d.open };
        }
        const x = num(d.x), y = num(d.y);
        if (x === null || y === null) throw bad("Porta inválida: precisa de dois pontos ou de um centro.");
        return { id, x, y, open: !!d.open };
      });
      room.walls = paredes;
      room.doors = portas;
      return {
        resposta: { walls: clone(room.walls), doors: clone(room.doors) },
        evento: type,
        montar: (m) => (cortinaPara(m)
          ? pingCortina()
          : { walls: clone(room.walls), doors: clone(room.doors) }),
      };
    }

    case "door.toggle": {
      const id = str(payload.id ?? payload.doorId, 80);
      const door = room.doors.find((d) => d.id === id);
      if (!door) throw notFound("Porta não encontrada.");
      door.open = !door.open;
      return {
        resposta: { door: clone(door) },
        evento: type,
        montar: (m) => (cortinaPara(m) ? pingCortina() : { door: clone(door) }),
      };
    }

    case "master.clue.share": {
      if(!mestre)throw forbidden("Só o mestre pode revelar pistas.");
      const clue=room.handouts.find(x=>x.id===str(payload.id,80));
      if(!clue)throw notFound("Pista não encontrada.");
      const every=payload.audience==="all";
      const ids=Array.isArray(payload.recipients)?[...new Set(payload.recipients)]:[];
      if(every&&payload.confirmed!==true)throw bad("Confirme a revelação para toda a mesa.");
      if(!every&&(payload.audience!=="selected"||!ids.length||ids.length>100||
          ids.some(id=>typeof id!=="string"||!room.members.some(m=>m.id===id&&!m.kicked&&m.role==="jogador"))))
        throw bad("Escolha os jogadores antes de revelar a pista.");
      if(clue.revealedTo!=="todos"){
        clue.revealedTo=every?"todos":[...new Set([...(Array.isArray(clue.revealedTo)?clue.revealedTo:[]),...ids])];
        clue.revealedRevision=room.revision;
        registrarHistorico(room,"pista",`🃏 Pista revelada: ${clue.title}.`,
          every?{}:{onlyIds:[...clue.revealedTo]});
      }
      return {resposta:{shared:true},evento:"state",montar:(m,client)=>estadoPara(m,room,client?.powersVerified)};
    }

    case "handout.add":
    case "handout.reveal":
    case "handout.remove": {
      const bruto = isObj(payload.handout) ? payload.handout : payload;
      const id = str(bruto.id ?? payload.handoutId, 80) ||
        (type === "handout.add" ? uid() : null);
      if (!id) throw bad("Handout precisa de id.");
      const existente = room.handouts.find((h) => h.id === id) || null;

      const destino = (to) => {
        if (to === undefined || to === null) return null;
        if (to === "todos" || to === "all") return "todos";
        if (typeof to === "string" && membro(room, to) && !membro(room, to).kicked) return [to];
        throw bad("to deve ser \"todos\" ou o memberId de quem está na mesa.");
      };

      if (type === "handout.add") {
        if (existente) throw new HttpError(409, "Já existe um handout com esse id.", "conflito");
        const title = str(bruto.title, 200);
        if (!title) throw bad("Handout precisa de title.");
        const kind = normalizarTipoPista(bruto.kind ?? bruto.tipo ?? "documento");
        if (!kind) throw bad("kind da pista deve ser jornal, carta, documento, cartaz ou celular.");
        const bodyBruto = typeof bruto.body === "string" ? bruto.body : bruto.text;
        const body = typeof bodyBruto === "string" ? bodyBruto.slice(0, 20000) : "";
        const image = bruto.image ?? null;
        if (image !== null && (typeof image !== "string" ||
            image.length > 6 * 1024 * 1024 || !/^(data:image\/|https?:\/\/|\/)/.test(image))) {
          throw bad("image do handout deve ser dataURL de imagem ou URL.");
        }
        const revealedTo = destino(payload.to ?? bruto.to) ?? [];
        const handout = {
          id, kind, title, body, text: body, image, revealedTo,
          revealedRevision: revealedTo === "todos" || revealedTo.length ? room.revision : null,
          createdAt: now(),
        };
        room.handouts.push(handout);
        return {
          resposta: { handout: handoutPara(handout), handoutId: id },
          evento: type,
          montar: (m) => (handoutVisivel(m, room, handout) ? { handout: handoutPara(handout) } : null),
        };
      }

      if (!existente) throw notFound("Handout não encontrado.");
      if (type === "handout.remove") {
        const eraVisivel = (m) => handoutVisivel(m, room, existente);
        room.handouts = room.handouts.filter((h) => h.id !== id);
        return {
          resposta: { handoutId: id },
          evento: type,
          montar: (m) => (eraVisivel(m) ? { handoutId: id } : null),
        };
      }
      // handout.reveal (só mestre — garantido em ACOES_MESTRE)
      const revealedTo = destino(payload.to ?? bruto.to);
      if (revealedTo === null) throw bad("handout.reveal precisa de to: \"todos\" ou memberId.");
      if (revealedTo === "todos") existente.revealedTo = "todos";
      else if (existente.revealedTo !== "todos") {
        existente.revealedTo = [...new Set([...(existente.revealedTo || []), ...revealedTo])];
      }
      existente.revealedRevision = room.revision;
      registrarHistorico(room, "pista", `🃏 Pista revelada: ${existente.title}.`,
        existente.revealedTo === "todos" ? {} : { onlyIds: [...existente.revealedTo] });
      return {
        resposta: { handout: handoutPara(existente), handoutId: id, history: historicoPara(member, room) },
        evento: type,
        montar: (m) => (handoutVisivel(m, room, existente) ? { handout: handoutPara(existente) } : null),
      };
    }

    case "secret.add":
    case "secret.reveal":
    case "secret.remove": {
      // Só mestre (ACOES_MESTRE). Escondido nunca é montado p/ jogador.
      room.secrets = normalizarSegredos(room.secrets);
      const bruto = isObj(payload.secret) ? payload.secret : payload;
      const id = str(bruto.id ?? payload.secretId, 80) ||
        (type === "secret.add" ? uid() : null);
      if (!id) throw bad("Segredo precisa de id.");
      const existente = room.secrets.find((s) => s.id === id) || null;

      if (type === "secret.add") {
        if (existente) throw new HttpError(409, "Já existe um segredo com esse id.", "conflito");
        if (room.secrets.length >= MAX_SEGREDOS)
          throw bad(`Segredos demais nesta mesa (máx. ${MAX_SEGREDOS}).`);
        const title = str(bruto.title, 200);
        if (!title) throw bad("Segredo precisa de title.");
        const bodyBruto = typeof bruto.body === "string" ? bruto.body : bruto.text;
        const segredo = {
          id, title,
          body: typeof bodyBruto === "string" ? bodyBruto.slice(0, 20000) : "",
          revealed: false, revealedAt: null, createdAt: now(),
        };
        room.secrets.push(segredo);
        return {
          resposta: { secret: segredoPara(segredo), secretId: id },
          evento: "secrets",
          montar: (m) => (segredoVisivel(m, segredo)
            ? { secrets: segredosPara(m, room), secret: segredoPara(segredo) } : null),
        };
      }

      if (!existente) throw notFound("Segredo não encontrado.");
      if (type === "secret.remove") {
        const eraVisivel = (m) => segredoVisivel(m, existente);
        room.secrets = room.secrets.filter((s) => s.id !== id);
        return {
          resposta: { secretId: id },
          evento: "secrets",
          montar: (m) => (eraVisivel(m)
            ? { secrets: segredosPara(m, room), secretId: id } : null),
        };
      }
      // secret.reveal: efeito na tela de todos + registro discreto no chat.
      const jaRevelado = !!existente.revealed;
      existente.revealed = true;
      existente.revealedAt = existente.revealedAt || now();
      let message = null;
      if (!jaRevelado) {
        message = {
          id: uid(), kind: "system", authorId: member.id, authorName: member.name,
          text: `🔓 Segredo revelado: ${existente.title}`,
          createdAt: now(), revision: room.revision,
        };
        room.chat.push(message);
        if (room.chat.length > MAX_CHAT) room.chat.splice(0, room.chat.length - MAX_CHAT);
        registrarHistorico(room, "segredo", message.text);
      }
      return {
        resposta: { secret: segredoPara(existente), secretId: id,
          ...(message ? { message: clone(message) } : {}) },
        evento: "secrets",
        montar: (m) => ({ secrets: segredosPara(m, room),
          secret: segredoPara(existente), revealedSecretId: id,
          ...(message ? { message: clone(message) } : {}) }),
      };
    }

    case "sheet.save": {
      if (!isObj(payload.sheet)) throw bad("sheet.save precisa de {sheet: {...}}.");
      if (JSON.stringify(payload.sheet).length > 1024 * 1024) throw bad("Ficha grande demais.");
      let sheet = { ...clone(payload.sheet), ownerId: member.id }; // dono forçado
      if (payload.edits !== undefined) {
        if (payload.starter || JSON.stringify(payload.edits).length > 3 * 1024 * 1024) throw bad("Alteração da ficha inválida.");
        try { sheet = { ...mergeSheetEdits(room.sheets[member.id], sheet, payload.edits), ownerId:member.id }; }
        catch (e) { throw new HttpError(e.status || 400, e.message, "ficha_edicao"); }
        if (JSON.stringify(sheet).length > 1024 * 1024) throw bad("Ficha grande demais.");
      }
      if (payload.starter === true) {
        const atual = room.sheets[member.id];
        if ((Array.isArray(atual?.blocos) && atual.blocos.length) || (Array.isArray(atual?.blocks) && atual.blocks.length))
          throw new HttpError(409, "A ficha já tem blocos. Nenhum conteúdo foi substituído.", "ficha_ja_iniciada");
        if (!Array.isArray(sheet.blocos) || sheet.blocos.length !== 4 ||
            sheet.blocos.some((block) => !isObj(block) || block.tipo !== "texto" || !str(block.id,80) || !str(block.titulo,80)))
          throw bad("Modelo inicial de ficha inválido.");
        const blocos = sheet.blocos.map((b) => ({ id:b.id, tipo:"texto", titulo:b.titulo, texto:"" }));
        // O modelo só acrescenta blocos. Metadados e privacidade da ficha atual vencem.
        sheet = { ...(isObj(atual) ? clone(atual) : sheet), ownerId:member.id, blocos, blocks:clone(blocos) };
      }
      // Clientes antigos não devem desprivatizar uma ficha ao salvá-la.
      sheet.private = typeof sheet.private === "boolean" ? sheet.private
        : room.sheets[member.id]?.private === true;
      room.sheets[member.id] = sheet;
      // Barra "Vida" da ficha reflete no(s) token(s) ligado(s) na hora.
      const ligados = room.tokens.filter((t) =>
        (t.sheetId || t.ownerId) === member.id && vidaDaFicha(room, t));
      for (const t of ligados) sincronizarVidaDoToken(room, t);
      return {
        resposta: { sheet: clone(sheet),
          tokens: ligados.filter((t) => tokenVisivel(member, room, t)).map((t) => tokenPara(member, t)) },
        evento: type,
        montar: (m) => ({ sheet: clone(sheet), ownerId: member.id,
          tokens: ligados.filter((t) => tokenVisivel(m, room, t)).map((t) => tokenPara(m, t)) }),
      };
    }

    case "spell.use": {
      const name = str(payload.name, 120);
      if (!name) throw bad("spell.use precisa de name.");
      const cost = payload.cost === undefined ? 0 : num(payload.cost);
      if (cost === null || cost < 0) throw bad("cost inválido.");
      const resourceBlockId = payload.resourceBlockId ?? null;
      if (resourceBlockId !== null && !str(resourceBlockId, 80)) {
        throw bad("resourceBlockId inválido.");
      }
      // Se a ficha tem blocos e o bloco existe com valor numérico, valida o
      // saldo (o débito só acontece depois que tudo validou).
      let restante = null;
      let debitar = null;
      const sheet = room.sheets[member.id];
      if (resourceBlockId && sheet && Array.isArray(sheet.blocks)) {
        const bloco = sheet.blocks.find((b) => isObj(b) && b.id === resourceBlockId);
        if (!bloco) throw bad("Bloco de recurso não encontrado na ficha.");
        const campo = ["value", "current", "amount"].find((c) => num(bloco[c]) !== null);
        if (campo) {
          if (bloco[campo] < cost) {
            throw new HttpError(422, "Recurso insuficiente para essa magia.", "sem_recurso");
          }
          debitar = () => { bloco[campo] -= cost; restante = bloco[campo]; };
        }
      }
      // Rolagem oficial opcional, no mesmo registro único.
      let roll = null;
      if (payload.roll) {
        roll = sortearRolagem(member, payload.roll === true
          ? { dice: [{ sides: 20, count: 1 }], mode: "publica", label: name }
          : { label: name, ...payload.roll });
      }
      if (debitar) {
        debitar();
        // Se o recurso debitado era a barra Vida, o token acompanha.
        for (const t of room.tokens) {
          if ((t.sheetId || t.ownerId) === member.id) sincronizarVidaDoToken(room, t);
        }
      }
      if (roll) {
        roll.revision = room.revision;
        gravarRolagemOficial(room,roll);
      }
      const msg = {
        id: uid(), kind: "spell", authorId: member.id, authorName: member.name,
        text: `${member.name} usou ${name}${cost ? ` (custo ${cost})` : ""}.`,
        spell: { name, cost, resourceBlockId, remaining: restante },
        ...(roll ? { rollId: roll.id } : {}),
        createdAt: now(), revision: room.revision,
      };
      room.chat.push(msg);
      if (room.chat.length > MAX_CHAT) room.chat.splice(0, room.chat.length - MAX_CHAT);
      return {
        resposta: {
          message: filtrarMensagem(member, room, msg), messageId: msg.id,
          ...(roll ? { roll: filtrarRolagem(member, roll), rollId: roll.id } : {}),
        },
        evento: type,
        montar: (m) => ({ message: filtrarMensagem(m, room, msg) }),
      };
    }

    case "weather": { // só mestre; clima conhecido, normalizado
      const bruto = payload.kind ?? payload.weather ?? null;
      const CLIMAS = { rain: "rain", chuva: "rain", snow: "snow", neve: "snow",
        fog: "fog", nevoa: "fog", "névoa": "fog", clouds: "fog", nuvens: "fog",
        night: "night", noite: "night", none: null, nenhum: null, limpo: null };
      const chave = typeof bruto === "string" ? bruto.trim().toLowerCase() : bruto;
      if (chave !== null && !(chave in CLIMAS))
        throw bad("weather.kind deve ser rain, snow, fog, night ou null.");
      const kind = chave === null ? null : CLIMAS[chave];
      room.weather = kind === null ? null : { kind };
      return {
        resposta: { weather: clone(room.weather) },
        evento: type,
        montar: () => ({ weather: clone(room.weather) }),
      };
    }

    case "calendar": { // só mestre avança o tempo do mundo
      if (payload.off === true || payload.calendar === null) {
        room.calendar = null;
      } else {
        const atual = normalizarCalendario(room.calendar) || { day: 1, minutes: 480 };
        let { day, minutes } = atual;
        if (payload.day !== undefined) {
          day = intIn(payload.day, 1, 99999);
          if (day === null) throw bad("calendar.day deve ser 1–99999.");
        }
        if (payload.minutes !== undefined) {
          minutes = intIn(payload.minutes, 0, 1439);
          if (minutes === null) throw bad("calendar.minutes deve ser 0–1439.");
        }
        const avanco = (payload.advanceMinutes ?? 0) + (payload.advanceDays ?? 0) * 1440;
        if (!Number.isInteger(avanco) || Math.abs(avanco) > 1440 * 366)
          throw bad("calendar.advanceMinutes/advanceDays inválido.");
        const total = (day - 1) * 1440 + minutes + avanco;
        if (total < 0) throw bad("O tempo do mundo não volta antes do dia 1.");
        day = Math.floor(total / 1440) + 1;
        minutes = total % 1440;
        if (day > 99999) throw bad("calendar.day deve ser 1–99999.");
        room.calendar = { day, minutes };
        if (normalizarPlugins(room.plugins).survival && avanco > 0) {
          room.survival = normalizarSurvival(room.survival);
          const dias = Math.floor(avanco / 1440);
          const fomeMenos = dias * 3 + Math.floor((avanco % 1440) / 360);
          const sonoMenos = dias * 2;
          for (const m of room.members.filter((x) => !x.kicked && x.role === "jogador")) {
            const atual = room.survival[m.id] || { fome: 10, sono: 10, sanidade: 10 };
            atual.fome = Math.max(0, atual.fome - fomeMenos);
            atual.sono = Math.max(0, atual.sono - sonoMenos);
            room.survival[m.id] = atual;
          }
        }
      }
      return {
        resposta: { calendar: clone(room.calendar) },
        evento: type,
        montar: (m) => ({ calendar: clone(room.calendar), survival: survivalPara(m, room) }),
      };
    }

    case "master.session.plan": {
      if (!mestre) throw forbidden("Só o mestre agenda a próxima sessão.");
      const previous=planoSessao(room);
      if ((previous?.at??null)!==(payload.baseAt??null) || (previous?.title??"")!==(payload.baseTitle??"") ||
          (previous?.duration??null)!==(payload.baseDuration??null))
        throw new HttpError(409,"A próxima sessão mudou em outra tela.","session_plan_conflict");
      if (payload.clear===true) room.nextSession=null;
      else {
        const at=payload.at, duration=intIn(payload.duration,15,720);
        const title=str(payload.title,100);
        if (!Number.isSafeInteger(at)||at<Date.now()-60000||at>Date.now()+2*366*86400000||!duration||!title)
          throw bad("Informe um título e uma data futura dentro dos próximos dois anos.");
        room.nextSession={at,duration,title};
      }
      return {resposta:{nextSession:planoSessao(room)},evento:"master.session",
        montar:()=>({nextSession:planoSessao(room)})};
    }

    case "master.recap.save":
    case "journal.summary": { // só mestre; resumo visível para a mesa toda
      const texto = typeof payload.text === "string" ? payload.text.trim() : "";
      if (texto.length > 4000) throw bad("journal.summary.text passa de 4000 letras.");
      room.journal = normalizarDiario(room.journal);
      room.plugins = normalizarPlugins(room.plugins);
      room.bestiary = normalizarBestiario(room.bestiary);
      room.worldMap = normalizarMapaMundi(room.worldMap);
      room.history = normalizarHistorico(room.history);
      room.abilities = normalizarHabilidades(room.abilities);
      room.abilityUses = normalizarUsosHabilidade(room.abilityUses);
      room.equipment = normalizarEquipamentos(room.equipment);
      if ("baseText" in payload && payload.baseText !== (room.journal.summary?.text || "")) {
        throw new HttpError(409, "O resumo mudou em outra tela. Compare as versões antes de salvar.", "resumo_alterado");
      }
      room.journal.summary = texto
        ? { text: texto, authorName: member.name, updatedAt: Date.now() } : null;
      return {
        resposta: { journal: diarioPara(member, room) },
        evento: "journal.summary",
        montar: (m) => ({ journal: diarioPara(m, room) }),
      };
    }

    case "journal.add": { // nota pessoal: só o autor lê (servidor filtra)
      if (member.role === "espectador")
        throw forbidden("Espectador não escreve no diário.");
      const texto = typeof payload.text === "string" ? payload.text.trim() : "";
      if (!texto || texto.length > 2000)
        throw bad("journal.add.text deve ter 1–2000 letras.");
      room.journal = normalizarDiario(room.journal);
      room.plugins = normalizarPlugins(room.plugins);
      room.bestiary = normalizarBestiario(room.bestiary);
      room.worldMap = normalizarMapaMundi(room.worldMap);
      room.history = normalizarHistorico(room.history);
      room.abilities = normalizarHabilidades(room.abilities);
      room.abilityUses = normalizarUsosHabilidade(room.abilityUses);
      room.equipment = normalizarEquipamentos(room.equipment);
      const minhas = room.journal.entries.filter((e) => e.authorId === member.id).length;
      if (minhas >= MAX_DIARIO_POR_PESSOA)
        throw new HttpError(422, "Seu diário pessoal está cheio. Apaga uma nota antiga.", "diario_cheio");
      const nota = { id: uid(), authorId: member.id, authorName: member.name,
        text: texto, createdAt: Date.now() };
      room.journal.entries.push(nota);
      return {
        resposta: { journal: diarioPara(member, room), entryId: nota.id },
        evento: type,
        // terceiro recebe o resumo (público) e as PRÓPRIAS notas — nunca a nova
        montar: (m) => ({ journal: diarioPara(m, room) }),
      };
    }

    case "journal.remove": { // só apaga a própria nota; nem o mestre apaga a alheia
      room.journal = normalizarDiario(room.journal);
      room.plugins = normalizarPlugins(room.plugins);
      room.bestiary = normalizarBestiario(room.bestiary);
      room.worldMap = normalizarMapaMundi(room.worldMap);
      room.history = normalizarHistorico(room.history);
      room.abilities = normalizarHabilidades(room.abilities);
      room.abilityUses = normalizarUsosHabilidade(room.abilityUses);
      room.equipment = normalizarEquipamentos(room.equipment);
      const id = str(payload.id ?? payload.entryId, 80);
      const nota = room.journal.entries.find((e) => e.id === id);
      if (!nota) throw bad("journal.remove: nota não encontrada.");
      if (nota.authorId !== member.id)
        throw forbidden("Essa nota é de outra pessoa.");
      room.journal.entries = room.journal.entries.filter((e) => e.id !== id);
      return {
        resposta: { journal: diarioPara(member, room) },
        evento: type,
        montar: (m) => ({ journal: diarioPara(m, room) }),
      };
    }

    case "trilha.control": return acaoTrilha(room, member, payload);
    case "music":
    case "ambience": { // só mestre; ambiente toca em loop junto da música
      const bruto = isObj(payload[type]) ? payload[type] : payload;
      const url = bruto.url ?? bruto.src ?? null;
      // URL externa ou arquivo importado pelo mestre (data:audio). Nada
      // embutido de terceiros: o som é sempre o que o mestre trouxer.
      const urlOk = typeof url === "string" &&
        ((url.length <= 4096 && /^(https?:\/\/|\/)/.test(url)) ||
         (url.length <= 12 * 1024 * 1024 && /^data:audio\/[\w.+-]+;base64,/.test(url)));
      if (url !== null && !urlOk) throw bad(`${type}.url inválida.`);
      const faixa = url === null ? null : {
        url,
        ...(type === "ambience"
          ? { name: str(bruto.name ?? bruto.nome, 60) || "Ambiente" } : {}),
        playing: bruto.playing !== false,
        loop: true,
        startedAt: Date.now(),
      };
      room[type] = faixa;
      return {
        resposta: { [type]: clone(faixa) },
        evento: type,
        montar: () => ({ [type]: clone(faixa) }),
      };
    }

    case "public": {
      const bruto = isObj(payload.public) ? payload.public : payload;
      if (bruto.on !== undefined && typeof bruto.on !== "boolean") throw bad("public.on deve ser true/false.");
      let novosSlots = room.slots;
      if (bruto.slots !== undefined) {
        novosSlots = bruto.slots === null ? null : intIn(bruto.slots, 1, 100);
        if (bruto.slots !== null && novosSlots === null) throw bad("slots deve ser 1–100 ou null.");
      }
      if(bruto.on===true&&room.entryAccess?.digest)throw bad("Reative o código da mesa em Acesso antes de publicar.");
      room.public = bruto.on ?? room.public;
      room.slots = novosSlots;
      if (bruto.description !== undefined) {
        room.description = typeof bruto.description === "string"
          ? bruto.description.trim().slice(0, 300) : "";
      }
      return {
        resposta: { public: room.public, description: room.description, slots: room.slots },
        evento: type,
        montar: () => ({ public: room.public, description: room.description, slots: room.slots }),
      };
    }

    case "kick": {
      const targetId = payload.targetId ?? payload.memberId ?? payload.id;
      const alvo = membro(room, targetId);
      if (!alvo || alvo.kicked) throw notFound("Membro não encontrado.");
      if (alvo.id === member.id) throw bad("O mestre não expulsa a si mesmo.");
      if (ehMestre(alvo)) throw bad("Não dá para expulsar outro mestre.");
      alvo.kicked = true;
      alvo.kickedAt = now();
      // Fecha o SSE do expulso depois de avisar.
      const clients = sseClients.get(room.code) || new Set();
      for (const client of [...clients]) {
        if (client.memberId === alvo.id) {
          enviarSse(client, "kicked", { type: "kicked", revision: room.revision });
          try { client.res.end(); } catch { /* já fechou */ }
          clients.delete(client);
        }
      }
      return {
        resposta: { kicked: alvo.id },
        evento: type,
        montar: () => ({
          kicked: alvo.id,
          members: membrosPublicos(room),
        }),
      };
    }

    case "initiative.add": {
      const ini = room.initiative;
      const tokenId = str(payload.tokenId, 80) || null;
      const token = tokenId ? room.tokens.find((t) => t.id === tokenId) : null;
      if (tokenId && !token) throw notFound("Token não encontrado.");
      if (token && !mestre) {
        if (token.layer === "secreta") throw forbidden("Token da camada secreta é só do mestre.");
        if (token.ownerId && token.ownerId !== member.id)
          throw forbidden("Jogador só rola iniciativa do token dele ou sem dono.");
      }
      if (token && ini.entries.some((e) => e.tokenId === token.id))
        throw new HttpError(409, "Esse token já está na iniciativa.", "conflito");
      if (ini.entries.length >= 60) throw bad("Iniciativa cheia (máx. 60).");
      const name = str(payload.name, 60) || str(token?.name, 60) || member.name;
      const secret = token ? token.layer === "secreta" : payload.secret === true;
      if (secret && !mestre) throw forbidden("Entrada secreta é só do mestre.");
      const sides = payload.sides === undefined ? 20 : intIn(payload.sides, 2, 1000);
      const modifier = payload.modifier === undefined ? 0 : intIn(payload.modifier, -99, 99);
      if (sides === null || modifier === null)
        throw bad("Iniciativa: sides 2–1000 e modifier -99–99.");
      const { entry, msg, roll } = criarEntradaIniciativa(room, member, {
        token, name, secret, sides, modifier,
        ownerId: token ? (token.ownerId ?? null) : member.id,
        memberId: token ? (token.ownerId ?? null) : member.id,
      });
      return {
        resposta: { initiative: iniciativaPara(member, room), entry: clone(entry),
          roll: filtrarRolagem(member, roll), rollId: roll.id },
        evento: "initiative",
        montar: (m) => ({
          initiative: iniciativaPara(m, room), moveLimit: moveLimitPara(m, room),
          ...(filtrarMensagem(m, room, msg) ? { message: filtrarMensagem(m, room, msg) } : {}),
        }),
      };
    }

    case "initiative.call": { // só mestre: "rolar iniciativa para todos"
      const timerAntes = clone(normalizarTimerTurno(room));
      room.initiative = { round: 1, turnId: null, entries: [],
        call: { id: uid(), startedAt: now() }, timer: timerAntes };
      armarTimerTurno(room);
      const msg = {
        id: uid(), kind: "system", authorId: member.id, authorName: member.name,
        text: "⚔ Rolar iniciativa!", createdAt: now(), revision: room.revision,
      };
      room.chat.push(msg);
      if (room.chat.length > MAX_CHAT) room.chat.splice(0, room.chat.length - MAX_CHAT);
      return {
        resposta: { initiative: iniciativaPara(member, room) },
        evento: "initiative",
        montar: (m) => ({ initiative: iniciativaPara(m, room), moveLimit: moveLimitPara(m, room), message: clone(msg) }),
      };
    }

    case "initiative.rollMine": { // jogador responde ao chamado: D20 oficial
      const ini = room.initiative;
      if (!ini.call) throw bad("O mestre ainda não chamou a iniciativa.");
      if (ini.entries.some((e) => e.memberId === member.id && e.callId === ini.call.id))
        throw new HttpError(409, "Você já rolou a iniciativa.", "conflito");
      const token = room.tokens.find((t) =>
        t.layer !== "secreta" && (t.sheetId === member.id || t.ownerId === member.id)) || null;
      if (token && ini.entries.some((e) => e.tokenId === token.id))
        throw new HttpError(409, "Seu token já está na iniciativa.", "conflito");
      const sheet = room.sheets[member.id];
      const name = str(sheet?.nome, 60) || str(token?.name, 60) || member.name;
      const sides = payload.sides === undefined ? 20 : intIn(payload.sides, 2, 1000);
      const modifier = payload.modifier === undefined
        ? modificadorDaFicha(room, member.id, token)
        : intIn(payload.modifier, -99, 99);
      if (sides === null || modifier === null)
        throw bad("Iniciativa: sides 2–1000 e modifier -99–99.");
      const { entry, msg, roll } = criarEntradaIniciativa(room, member, {
        token, name, secret: false, sides, modifier,
        ownerId: member.id, memberId: member.id,
      });
      return {
        resposta: { initiative: iniciativaPara(member, room), entry: clone(entry),
          roll: filtrarRolagem(member, roll), rollId: roll.id },
        evento: "initiative",
        montar: (m) => ({
          initiative: iniciativaPara(m, room), moveLimit: moveLimitPara(m, room),
          ...(filtrarMensagem(m, room, msg) ? { message: filtrarMensagem(m, room, msg) } : {}),
        }),
      };
    }

    case "initiative.rollNpcs": { // só mestre: rola pelos tokens dele/NPCs
      const ini = room.initiative;
      const npcs = room.tokens.filter((t) =>
        (!t.ownerId || t.ownerId === member.id) &&
        !ini.entries.some((e) => e.tokenId === t.id));
      if (!npcs.length) throw bad("Nenhum token seu fora da iniciativa.");
      const mensagens = [];
      for (const token of npcs.slice(0, 60 - ini.entries.length)) {
        const { msg } = criarEntradaIniciativa(room, member, {
          token, name: str(token.name, 60) || "NPC",
          secret: token.layer === "secreta", sides: 20,
          modifier: modificadorDaFicha(room, member.id, token),
          ownerId: token.ownerId ?? null, memberId: null,
        });
        mensagens.push(msg);
      }
      return {
        resposta: { initiative: iniciativaPara(member, room), rolled: mensagens.length },
        evento: "initiative",
        montar: (m) => ({
          initiative: iniciativaPara(m, room), moveLimit: moveLimitPara(m, room),
          messages: mensagens.map((msg) => filtrarMensagem(m, room, msg)).filter(Boolean),
        }),
      };
    }

    case "initiative.group":
    case "initiative.ungroup": {
      const ini = room.initiative, slots = iniciativaTurnos(room);
      const acted = iniciativaJaAgiu(room, slots);
      const active = new Set(iniciativaAtivos(room).map((e) => e.id));
      let scheduled = false;
      if (type === "initiative.group") {
        const ids = payload.entryIds;
        const name = str(payload.name,48);
        if (!name || !Array.isArray(ids) || ids.length < 2 || ids.length > 20 ||
            new Set(ids).size !== ids.length || ids.some((id)=>typeof id !== "string" || id.length > 80))
          throw bad("Informe um nome e selecione de 2 a 20 entradas ainda não agrupadas.");
        const entries = ids.map((id)=>ini.entries.find((e)=>e.id===id));
        if (entries.some((e)=>!e || e.groupId || !e.tokenId))
          throw bad("Selecione apenas tokens ainda não agrupados na iniciativa.");
        if (entries.some((e)=>iniciativaSigilo(room,e)!==iniciativaSigilo(room,entries[0])))
          throw bad("Agrupe somente entradas com a mesma visibilidade.");
        if (ini.advanced && entries.some((e) => acted.has(e.id)))
          throw bad("Algumas entradas já agiram. Agrupe somente o turno atual e os próximos.");
        const id = uid();
        for (const e of entries) { e.groupId=id; e.groupName=name; }
        if (entries.some((e)=>e.id===ini.turnId)) {
          const before = ini.turnId;
          ini.turnId = iniciativaAtivos(room)[0]?.id || ini.turnId;
          if (ini.timer?.turnId === before) ini.timer.turnId = ini.turnId;
        }
      } else {
        const entries = ini.entries.filter((e)=>e.groupId && e.groupId===payload.id);
        if (!entries.length) throw notFound("Grupo não encontrado.");
        if (ini.advanced && entries.some((e) => acted.has(e.id) || active.has(e.id))) {
          ini.pendingUngroup = [...new Set([...(Array.isArray(ini.pendingUngroup) ? ini.pendingUngroup : []), payload.id])];
          scheduled = true;
        } else {
          for (const e of entries) { delete e.groupId; delete e.groupName; }
        }
      }
      ini.actedEntryIds = [...acted];
      return { resposta:{initiative:iniciativaPara(member,room),scheduled},evento:"initiative",
        montar:(m)=>({initiative:iniciativaPara(m,room),moveLimit:moveLimitPara(m,room)}) };
    }

    case "initiative.next": { // só mestre (ACOES_MESTRE)
      const ini = room.initiative;
      const ordem = iniciativaTurnos(room);
      if (!ordem.length) throw bad("Ninguém na iniciativa ainda.");
      const acted = iniciativaJaAgiu(room, ordem);
      // Primeiro clique após o chamado abre a rodada, mesmo em salas
      // antigas que ainda guardavam a primeira resposta como turno ativo.
      if (!ini.call || ini.advanced) {
        for (const entry of iniciativaAtivos(room)) acted.add(entry.id);
      }
      ini.advanced = true;
      iniciativaNovoTurno(room, acted);
      return {
        resposta: { initiative: iniciativaPara(member, room) },
        evento: "initiative",
        montar: (m) => ({ initiative: iniciativaPara(m, room), moveLimit: moveLimitPara(m, room) }),
      };
    }

    case "initiative.remove": {
      const ini = room.initiative;
      const id = str(payload.id ?? payload.entryId, 80);
      const ordem = iniciativaOrdenada(room);
      const idx = ordem.findIndex((e) => e.id === id);
      if (idx < 0) throw notFound("Entrada de iniciativa não encontrada.");
      const entry = ordem[idx];
      if (!mestre && (!entradaVisivel(member, room, entry) || (entry.ownerId && entry.ownerId !== member.id)))
        throw forbidden("Jogador só remove a própria entrada.");
      removerDaIniciativa(room, (e) => e.id === id);
      return {
        resposta: { initiative: iniciativaPara(member, room) },
        evento: "initiative",
        montar: (m) => ({ initiative: iniciativaPara(m, room), moveLimit: moveLimitPara(m, room) }),
      };
    }

    case "initiative.clear": { // só mestre (ACOES_MESTRE)
      const timerAntes = clone(normalizarTimerTurno(room));
      room.initiative = { round: 1, turnId: null, entries: [], call: null, timer: timerAntes };
      armarTimerTurno(room);
      return {
        resposta: { initiative: iniciativaPara(member, room) },
        evento: "initiative",
        montar: (m) => ({ initiative: iniciativaPara(m, room), moveLimit: moveLimitPara(m, room) }),
      };
    }


    case "initiative.timer": { // só mestre: liga/desliga e ajusta os segundos
      const timer = normalizarTimerTurno(room);
      if (payload.on !== undefined && typeof payload.on !== "boolean") {
        throw bad("timer.on deve ser true/false.");
      }
      if (payload.seconds !== undefined) {
        const seconds = intIn(payload.seconds, 10, 600);
        if (seconds === null) throw bad("Timer de turno deve ficar entre 10 e 600 segundos.");
        timer.seconds = seconds;
      }
      if (payload.on !== undefined) timer.on = payload.on;
      armarTimerTurno(room); // ligar já arma pro turno atual; desligar limpa
      return {
        resposta: { initiative: iniciativaPara(member, room) },
        evento: "initiative",
        montar: (m) => ({ initiative: iniciativaPara(m, room) }),
      };
    }

    case "groupRoll.call": { // só mestre: chama teste para todos
      const label = str(payload.label ?? payload.nome ?? payload.name, 60);
      if (!label) throw bad("Dê um nome ao teste (ex.: Furtividade).");
      let dc = null;
      if (payload.dc !== undefined && payload.dc !== null && payload.dc !== "") {
        dc = intIn(payload.dc, -99, 999);
        if (dc === null) throw bad("Dificuldade (CD) inválida.");
      }
      room.groupRoll = { call: { id: uid(), label, dc, closed: false, startedAt: now() }, entries: [] };
      const msg = {
        id: uid(), kind: "system", authorId: member.id, authorName: member.name,
        text: `🎲 Rolar ${label}${dc === null ? "" : ` (CD ${dc})`}!`,
        createdAt: now(), revision: room.revision,
      };
      room.chat.push(msg);
      if (room.chat.length > MAX_CHAT) room.chat.splice(0, room.chat.length - MAX_CHAT);
      return {
        resposta: { groupRoll: grupoPara(member, room) },
        evento: "groupRoll",
        montar: (m) => ({ groupRoll: grupoPara(m, room), message: clone(msg) }),
      };
    }

    case "groupRoll.rollMine": {
      const gr = room.groupRoll;
      if (!gr || gr.call.closed) throw bad("O mestre ainda não chamou um teste em grupo.");
      if (gr.entries.some((e) => e.memberId === member.id && e.callId === gr.call.id))
        throw new HttpError(409, "Você já rolou esse teste.", "conflito");
      const token = room.tokens.find((t) =>
        t.layer !== "secreta" && (t.sheetId === member.id || t.ownerId === member.id)) || null;
      if (token && gr.entries.some((e) => e.tokenId === token.id))
        throw new HttpError(409, "Seu token já rolou esse teste.", "conflito");
      const sheet = room.sheets[member.id];
      const name = str(sheet?.nome, 60) || str(token?.name, 60) || member.name;
      const modifier = payload.modifier === undefined
        ? modificadorAtributo(room, member.id, gr.call.label)
        : intIn(payload.modifier, -99, 99);
      if (modifier === null) throw bad("Modificador deve ser -99–99.");
      const { entry, roll } = criarEntradaGrupo(room, member, {
        token, name, secret: false, modifier, ownerId: member.id, memberId: member.id,
      });
      return {
        resposta: { groupRoll: grupoPara(member, room), entry: clone(entry),
          roll: filtrarRolagem(member, roll), rollId: roll.id },
        evento: "groupRoll",
        montar: (m) => ({ groupRoll: grupoPara(m, room) }),
      };
    }

    case "groupRoll.rollNpcs": { // só mestre
      const gr = room.groupRoll;
      if (!gr || gr.call.closed) throw bad("Chame um teste em grupo primeiro.");
      const npcs = room.tokens.filter((t) =>
        (!t.ownerId || t.ownerId === member.id) &&
        !gr.entries.some((e) => e.tokenId === t.id));
      if (!npcs.length) throw bad("Nenhum token seu fora do teste.");
      let rolled = 0;
      for (const token of npcs.slice(0, 60)) {
        criarEntradaGrupo(room, member, {
          token, name: str(token.name, 60) || "NPC",
          secret: token.layer === "secreta",
          modifier: modificadorAtributo(room, token.ownerId || member.id, gr.call.label),
          ownerId: token.ownerId ?? null, memberId: null,
        });
        rolled += 1;
      }
      return {
        resposta: { groupRoll: grupoPara(member, room), rolled },
        evento: "groupRoll",
        montar: (m) => ({ groupRoll: grupoPara(m, room) }),
      };
    }

    case "groupRoll.close": { // só mestre: encerra e resume no chat, sem spam
      const gr = room.groupRoll;
      if (!gr) throw bad("Nenhum teste em grupo para encerrar.");
      if (gr.call.closed) throw bad("Esse teste já foi encerrado.");
      gr.call.closed = true;
      const mensagens = [];
      for (const secretas of [false, true]) {
        const texto = resumoGrupo(room, secretas);
        if (!texto) continue;
        const msg = {
          id: uid(), kind: secretas ? "system-secret" : "system",
          authorId: member.id, authorName: member.name, text: texto,
          createdAt: now(), revision: room.revision,
        };
        room.chat.push(msg);
        mensagens.push(msg);
      }
      if (!mensagens.length) {
        const msg = {
          id: uid(), kind: "system", authorId: member.id, authorName: member.name,
          text: `🎲 ${gr.call.label}: encerrado sem rolagens.`,
          createdAt: now(), revision: room.revision,
        };
        room.chat.push(msg);
        mensagens.push(msg);
      }
      if (room.chat.length > MAX_CHAT) room.chat.splice(0, room.chat.length - MAX_CHAT);
      return {
        resposta: { groupRoll: grupoPara(member, room) },
        evento: "groupRoll",
        montar: (m) => ({
          groupRoll: grupoPara(m, room),
          messages: mensagens.map((msg) => filtrarMensagem(m, room, msg)).filter(Boolean),
        }),
      };
    }

    case "groupRoll.clear": { // só mestre
      room.groupRoll = null;
      return {
        resposta: { groupRoll: null },
        evento: "groupRoll",
        montar: () => ({ groupRoll: null }),
      };
    }


    case "fog.set": { // só mestre
      validarCenaNevoa(room, payload);
      room.fog = normalizarNevoa(room.fog);
      if (typeof payload.on !== "boolean") throw bad("fog.on deve ser true/false.");
      room.fog.on = payload.on;
      return { resposta: { fog: clone(room.fog) }, evento: "fog",
        montar: (m) => cortinaPara(m) ? pingCortina() : { fog: nevoaPara(m, room) } };
    }
    case "fog.paint": { // só mestre: pinta casas exploradas ou apaga
      validarCenaNevoa(room, payload);
      room.fog = normalizarNevoa(room.fog);
      const bruto = Array.isArray(payload.cells) ? payload.cells : [];
      if (!bruto.length || bruto.length > 2000) throw bad("Pinte de 1 a 2000 casas por vez.");
      const cells = [];
      for (const c of bruto) {
        const x = coordenadaMapa(Array.isArray(c) ? c[0] : c?.x);
        const y = coordenadaMapa(Array.isArray(c) ? c[1] : c?.y);
        if (x === null || y === null) throw bad("Casa da névoa inválida.");
        cells.push([x, y]);
      }
      const chaves = new Set(cells.map(([x, y]) => `${x},${y}`));
      if (payload.erase === true) {
        room.fog.cells = room.fog.cells.filter(([x, y]) => !chaves.has(`${x},${y}`));
      } else {
        const existentes = new Set(room.fog.cells.map(([x, y]) => `${x},${y}`));
        for (const cell of cells) {
          const chave = `${cell[0]},${cell[1]}`;
          if (!existentes.has(chave)) { existentes.add(chave); room.fog.cells.push(cell); }
        }
        if (room.fog.cells.length > 20000) throw bad("Névoa explorada demais (máx. 20000 casas).");
        room.fog.on = true; // pintar já liga a névoa
      }
      return { resposta: { fog: clone(room.fog) }, evento: "fog",
        montar: (m) => cortinaPara(m) ? pingCortina() : { fog: nevoaPara(m, room) } };
    }
    case "fog.edit":
    case "fog.undo": { // operações vetoriais ordenadas e atômicas; só mestre
      const active = nevoaCenaAtiva(room);
      const target = payload.sceneKey == null ? active : chaveNevoaCena(payload.sceneKey);
      const offline = target !== active;
      if (!target || (offline && !Object.hasOwn(room.fogScenes || {}, target))) validarCenaNevoa(room, payload);
      const fog = normalizarNevoa(offline ? room.fogScenes[target] : room.fog);
      const ops = fog.ops || [];
      let patch;
      if (type === "fog.undo") {
        const ids = payload.ids;
        if (!Array.isArray(ids) || !ids.length || ids.length > 16 ||
            ids.some((id) => typeof id !== "string" || id.startsWith(FOG_REGION_PREFIX) || !/^[a-zA-Z0-9_-]{8,80}$/.test(id)))
          throw bad("Traço da névoa inválido.");
        const removidos = new Set(ids);
        fog.ops = ops.filter((op) => !removidos.has(op.id));
        patch = { remove: ids };
      } else {
        const bruto = payload.ops;
        if (!Array.isArray(bruto) || !bruto.length || bruto.length > 16) throw bad("Envie de 1 a 16 traços.");
        const byId = new Map(ops.map((op) => [op.id, op]));
        const add = [];
        for (const item of bruto) {
          const op = normalizarTraçoNevoa(item);
          if (!op || op.id.startsWith(FOG_REGION_PREFIX) || op.id.startsWith("mask-")) throw bad("Traço da névoa inválido.");
          const existing = byId.get(op.id);
          if (existing) {
            if (JSON.stringify(existing) !== JSON.stringify(op)) throw bad("Identificador de névoa já usado.");
            continue;
          }
          byId.set(op.id, op); add.push(op);
        }
        fog.ops = ops.concat(add);
        if (fog.ops.length > FOG_MAX_OPS || fog.ops.reduce((n, op) => n + op.points.length, 0) > FOG_MAX_POINTS)
          throw bad("Esta mesa chegou ao limite de edição vetorial da névoa. Limpe a máscara para começar outra.");
        if (add.some((op) => op.mode === "reveal")) fog.on = true;
        patch = { add, on: fog.on };
      }
      if (offline) {
        const next = { ...room.fogScenes, [target]: fog };
        if (Object.values(next).reduce((n, item) => n + pesoNevoa(item), 0) > FOG_ARCHIVE_POINTS)
          throw bad("Limite de máscaras arquivadas atingido.");
        room.fogScenes = next;
      } else room.fog = fog;
      return { resposta: {}, evento: "fog",
        montar: (m) => offline || nevoaCenaAtiva(room) !== active ? null
          : cortinaPara(m) ? pingCortina() : { fogPatch: patch } };
    }
    case "fog.region.add":
    case "fog.region.rename":
    case "fog.region.reshape":
    case "fog.region.toggle":
    case "fog.region.remove": {
      validarCenaNevoa(room, payload);
      const active = nevoaCenaAtiva(room);
      const fog = normalizarNevoa(room.fog);
      const regions = fog.regions || [];
      const patch = {};
      if (type === "fog.region.add") {
        const region = normalizarRegiaoNevoa(payload.region);
        if (!region) throw bad("Dê um nome à região e desenhe uma área válida.");
        const same = regions.find((r) => r.id === region.id);
        if (same && JSON.stringify(same) !== JSON.stringify(region)) throw bad("Identificador de região já usado.");
        if (!same) {
          if (regions.length >= FOG_MAX_REGIONS) throw bad("Máximo de 80 regiões preparadas por máscara.");
          regions.push(region);
        }
      } else {
        const id = payload.id;
        const index = regions.findIndex((r) => r.id === id);
        if (index < 0) throw notFound("Região da névoa não encontrada.");
        const region = regions[index];
        const opId = FOG_REGION_PREFIX + id;
        const ops = fog.ops || [];
        const previous = ops.find((o) => o.id === opId);
        if (type === "fog.region.rename") {
          const name = str(payload.name, 60);
          if (!name) throw bad("Dê um nome à região.");
          regions[index] = { ...region, name };
        } else if (type === "fog.region.reshape") {
          const mode = fog.on ? previous?.mode ?? null : null;
          if (payload.baseMode !== mode || payload.baseKind !== region.kind ||
              JSON.stringify(payload.basePoints) !== JSON.stringify(region.points)) {
            throw new HttpError(409, "Essa região mudou. Feche e abra o ajuste novamente.", "fog_region_changed");
          }
          const next = normalizarRegiaoNevoa({ ...region, kind: payload.kind, points: payload.points });
          if (!next) throw bad("Desenhe uma forma válida para a região.");
          if (previous && ops.reduce((n, o) => n + (o.id === opId ? next.points.length : o.points.length), 0) > FOG_MAX_POINTS)
            throw bad("A máscara excede o limite de pontos.");
          regions[index] = next;
          // Preserva a ordem dos recortes; uma pincelada posterior continua valendo.
          if (previous) fog.ops = ops.map((o) => o.id === opId ? { ...o, kind: next.kind, points: next.points } : o);
        } else if (type === "fog.region.remove") {
          regions.splice(index, 1);
          if (previous) {
            fog.ops = ops.filter((o) => o.id !== opId); patch.remove = [opId];
          }
        } else {
          if (typeof payload.reveal !== "boolean") throw bad("Escolha revelar ou cobrir a região.");
          if (!fog.on && !payload.reveal) throw bad("Ligue a névoa antes de cobrir a região.");
          const mode = payload.reveal ? "reveal" : "hide";
          if (!previous && !payload.reveal) {
            // Preparar/confirmar uma região nunca antes revelada é invisível ao jogador.
          } else if (previous?.mode !== mode || !fog.on) {
            const op = { id: opId, mode, kind: region.kind, points: region.points };
            fog.ops = ops.filter((o) => o.id !== opId).concat(op);
            if (fog.ops.length > FOG_MAX_OPS ||
                fog.ops.reduce((n, o) => n + o.points.length, 0) > FOG_MAX_POINTS)
              throw bad("Limite de máscara vetorial atingido. Limpe o desenho para continuar.");
            if (payload.reveal) fog.on = true;
            patch.remove = [opId]; patch.add = [op]; patch.on = fog.on;
          }
        }
      }
      fog.regions = regions;
      room.fog = fog;
      patch.regions = regions;
      if (type === "fog.region.reshape")
        return { resposta: {}, evento: "fog", montar: (m) => nevoaCenaAtiva(room) !== active ? null
          : cortinaPara(m) ? pingCortina() : { fog: nevoaPara(m, room) } };
      return { resposta: {}, evento: "fog", montar: (m) => nevoaCenaAtiva(room) === active ? deltaNevoaRegiao(m, room, patch) : null };
    }
    case "fog.clear": { // só mestre
      validarCenaNevoa(room, payload);
      const regions = normalizarNevoa(room.fog).regions;
      room.fog = { on: false, cells: [], ...(regions?.length ? { regions } : {}) };
      return { resposta: { fog: clone(room.fog) }, evento: "fog",
        montar: (m) => cortinaPara(m) ? pingCortina() : { fog: nevoaPara(m, room) } };
    }


    case "clock.add": { // só mestre
      room.clocks = normalizarRelogios(room.clocks);
      if (room.clocks.length >= 12) throw bad("Relógios demais (máx. 12).");
      const name = str(payload.name ?? payload.nome, 60);
      const segments = payload.segments === undefined ? 6 : intIn(payload.segments, 2, 12);
      if (!name || segments === null) throw bad("Relógio precisa de nome e 2–12 pedaços.");
      const clock = { id: uid(), name, segments, filled: 0 };
      room.clocks.push(clock);
      return { resposta: { clocks: clone(room.clocks), clock: clone(clock) }, evento: "clocks",
        montar: () => ({ clocks: clone(room.clocks) }) };
    }
    case "clock.set": { // só mestre: enche/esvazia
      room.clocks = normalizarRelogios(room.clocks);
      const clock = room.clocks.find((c) => c.id === str(payload.id, 80));
      if (!clock) throw notFound("Relógio não encontrado.");
      let filled = clock.filled;
      if (payload.filled !== undefined) filled = intIn(payload.filled, 0, clock.segments);
      else if (payload.delta !== undefined) {
        const delta = intIn(payload.delta, -12, 12);
        filled = delta === null ? null : Math.max(0, Math.min(clock.segments, clock.filled + delta));
      }
      if (filled === null) throw bad("Pedaços cheios inválidos.");
      clock.filled = filled;
      return { resposta: { clocks: clone(room.clocks), clock: clone(clock) }, evento: "clocks",
        montar: () => ({ clocks: clone(room.clocks) }) };
    }
    case "clock.remove": { // só mestre
      room.clocks = normalizarRelogios(room.clocks);
      const id = str(payload.id, 80);
      if (!room.clocks.some((c) => c.id === id)) throw notFound("Relógio não encontrado.");
      room.clocks = room.clocks.filter((c) => c.id !== id);
      return { resposta: { clocks: clone(room.clocks) }, evento: "clocks",
        montar: () => ({ clocks: clone(room.clocks) }) };
    }


    case "ambush.reveal": { // só mestre (ACOES_MESTRE), plugin
      exigirPlugin(room, "ambush");
      const escondidos = room.tokens.filter((t) => t.layer === "secreta");
      for (const t of escondidos) t.layer = "publica";
      const msg = { id: uid(), kind: "system", authorId: member.id,
        authorName: member.name,
        text: escondidos.length
          ? `👁 Emboscada! ${escondidos.length} token(s) surgiram: ${escondidos.map((t) => str(t.name, 60) || "token").join(", ")}.`
          : "👁 Emboscada: nenhum token escondido para revelar.",
        createdAt: now(), revision: room.revision };
      room.chat.push(msg);
      if (room.chat.length > MAX_CHAT) room.chat.splice(0, room.chat.length - MAX_CHAT);
      registrarHistorico(room, "emboscada", msg.text);
      return { resposta: { revealed: escondidos.length,
          tokens: escondidos.map((t) => tokenPara(member, t)), message: clone(msg) },
        evento: "ambush",
        montar: (m) => ({ tokens: escondidos.filter((t) => tokenVisivel(m, room, t))
            .map((t) => tokenPara(m, t)),
          revealedIds: escondidos.map((t) => t.id), vfxPins: vfxPinsPara(m, room),
          message: filtrarMensagem(m, room, msg), history: historicoPara(m, room) }) };
    }

    case "level.up": {
      exigirPlugin(room, "level");
      if (member.role === "espectador") throw forbidden("Espectador só assiste.");
      const hpGain = intIn(payload.hpGain ?? payload.vida ?? 0, 0, 9999);
      const points = intIn(payload.points ?? payload.pontos ?? 1, 0, 100);
      const resourceGain = intIn(payload.resourceGain ?? 0, 0, 100000);
      const resourceName = str(payload.resourceName ?? payload.recurso, 60) || null;
      if (hpGain === null || points === null || resourceGain === null) throw bad("Valores de nível inválidos.");
      let sheet = isObj(room.sheets[member.id]) ? room.sheets[member.id]
        : { ownerId: member.id, nome: member.name, name: member.name, blocos: [], blocks: [] };
      room.sheets[member.id] = sheet;
      const garantirBloco = (nome, tipo, valor, max) => {
        let bloco = null;
        for (const lista of blocosDaFicha(sheet)) {
          bloco = lista.find((b) => isObj(b) && nomeBloco(b) === semAcento(nome));
          if (bloco) break;
        }
        if (!bloco) {
          const id = uid();
          bloco = { id, tipo, nome, valor, ...(max ? { max } : {}) };
          sheet.blocos.push(bloco);
          sheet.blocks.push({ id, type: tipo === "barra" ? "bar" : "counter",
            name: nome, value: valor, ...(max ? { max } : {}) });
        }
        return bloco;
      };
      const blocoNivel = garantirBloco("Nível", "contador", 1);
      const nivelAntes = num(blocoNivel.valor ?? blocoNivel.value) ?? 1;
      const nivel = nivelAntes + 1;
      for (const lista of blocosDaFicha(sheet)) for (const b of lista)
        if (isObj(b) && b.id === blocoNivel.id) { b.valor = nivel; b.value = nivel; }
      if (hpGain > 0) {
        const vida = garantirBloco("Vida", "barra", hpGain, hpGain);
        for (const lista of blocosDaFicha(sheet)) for (const b of lista) {
          if (!isObj(b) || b.id !== vida.id) continue;
          const maxAntes = intIn(b.max ?? b.maximum, 1, MAX_VIDA) ?? hpGain;
          const atualAntes = intIn(b.valor ?? b.value ?? b.current, 0, MAX_VIDA) ?? maxAntes;
          b.max = Math.min(MAX_VIDA, maxAntes + hpGain);
          b.valor = Math.min(b.max, atualAntes + hpGain); b.value = b.valor;
        }
      }
      if (points > 0) {
        const blocoPontos = garantirBloco("Pontos de habilidade", "contador", 0);
        const antes = num(blocoPontos.valor ?? blocoPontos.value) ?? 0;
        for (const lista of blocosDaFicha(sheet)) for (const b of lista)
          if (isObj(b) && b.id === blocoPontos.id) { b.valor = antes + points; b.value = antes + points; }
      }
      if (resourceName && resourceGain > 0) {
        const blocoRec = garantirBloco(resourceName, "contador", 0);
        const antes = num(blocoRec.valor ?? blocoRec.value) ?? 0;
        for (const lista of blocosDaFicha(sheet)) for (const b of lista)
          if (isObj(b) && b.id === blocoRec.id) { b.valor = antes + resourceGain; b.value = antes + resourceGain; }
      }
      const ligados = room.tokens.filter((t) => (t.sheetId || t.ownerId) === member.id);
      for (const t of ligados) sincronizarVidaDoToken(room, t);
      const msg = { id: uid(), kind: "system", authorId: member.id,
        authorName: member.name,
        text: `⬆ ${member.name} subiu para o nível ${nivel}!${hpGain ? ` +${hpGain} de vida.` : ""}${points ? ` +${points} ponto(s) de habilidade.` : ""}`,
        createdAt: now(), revision: room.revision };
      room.chat.push(msg);
      if (room.chat.length > MAX_CHAT) room.chat.splice(0, room.chat.length - MAX_CHAT);
      registrarHistorico(room, "nivel", msg.text);
      return { resposta: { level: nivel, sheet: clone(sheet), ownerId: member.id, message: clone(msg) },
        evento: "sheet.save",
        montar: (m) => ({ sheet: clone(sheet), ownerId: member.id,
          tokens: ligados.filter((t) => tokenVisivel(m, room, t)).map((t) => tokenPara(m, t)),
          message: filtrarMensagem(m, room, msg), history: historicoPara(m, room) }) };
    }



    case "skilltree.node.add":
    case "skilltree.node.remove":
    case "skilltree.unlock":
    case "skilltree.reset": {
      exigirPlugin(room, "skilltree");
      room.skillTree = normalizarSkillTree(room.skillTree);
      const tree = room.skillTree;
      const respostaTree = (extra = {}) => ({
        resposta: { skillTree: skillTreePara(member, room), ...extra },
        evento: "skilltree",
        montar: (m) => ({ skillTree: skillTreePara(m, room), history: historicoPara(m, room) }),
      });
      if (type === "skilltree.node.add") {
        if (!mestre) throw forbidden("Só o mestre monta a árvore.");
        const name = str(payload.name ?? payload.nome, 80);
        if (!name) throw bad("Nó precisa de nome.");
        const cost = intIn(payload.cost ?? payload.custo ?? 1, 0, 99);
        if (cost === null) throw bad("Custo deve ser 0–99 pontos.");
        const existentes = new Set(tree.nodes.map((n) => n.id));
        const requires = (Array.isArray(payload.requires) ? payload.requires : [payload.requires])
          .map((r) => str(r, 80)).filter(Boolean);
        if (requires.some((r) => !existentes.has(r)))
          throw bad("Pré-requisito precisa ser um nó que já existe.");
        if (tree.nodes.length >= 120) throw bad("Árvore cheia (120 nós).");
        const node = { id: uid(), name, icon: str(payload.icon, 8) || "🌿",
          cost, requires: [...new Set(requires)].slice(0, 6),
          effect: str(payload.effect ?? payload.efeito, 300) || "" };
        tree.nodes.push(node);
        return respostaTree({ node });
      }
      if (type === "skilltree.node.remove") {
        if (!mestre) throw forbidden("Só o mestre monta a árvore.");
        const id = str(payload.nodeId ?? payload.id, 80);
        tree.nodes = tree.nodes.filter((n) => n.id !== id);
        for (const n of tree.nodes) n.requires = n.requires.filter((r) => r !== id);
        for (const mid of Object.keys(tree.unlocked))
          tree.unlocked[mid] = tree.unlocked[mid].filter((x) => x !== id);
        return respostaTree();
      }
      if (type === "skilltree.reset") {
        const alvo = mestre ? str(payload.memberId, 80) || member.id : member.id;
        tree.unlocked[alvo] = [];
        return respostaTree();
      }
      // unlock: gasta ponto da ficha, valida pré-requisitos no servidor
      const node = tree.nodes.find((n) => n.id === str(payload.nodeId ?? payload.id, 80));
      if (!node) throw notFound("Nó não encontrado.");
      const meus = tree.unlocked[member.id] || (tree.unlocked[member.id] = []);
      if (meus.includes(node.id)) throw bad("Já desbloqueado.");
      const faltando = node.requires.filter((r) => !meus.includes(r));
      if (faltando.length) {
        const nomes = faltando.map((r) => tree.nodes.find((n) => n.id === r)?.name || r);
        throw bad(`Falta desbloquear antes: ${nomes.join(", ")}.`);
      }
      const { sheet, bloco, pontos } = pontosHabilidade(room, member.id);
      if (node.cost > 0 && pontos < node.cost)
        throw bad(`Pontos insuficientes: tem ${pontos}, custa ${node.cost}. Suba de nível ou peça ao mestre.`);
      if (node.cost > 0 && bloco) {
        for (const lista of blocosDaFicha(sheet)) for (const b of lista)
          if (isObj(b) && b.id === bloco.id) { b.valor = pontos - node.cost; b.value = b.valor; }
      }
      meus.push(node.id);
      registrarHistorico(room, "habilidade",
        `🌿 ${member.name} desbloqueou ${node.icon} ${node.name}.`);
      return respostaTree({ node, pointsLeft: pontos - node.cost });
    }

    case "quest.add":
    case "quest.remove":
    case "quest.complete":
    case "quest.fail":
    case "quest.reveal": {
      exigirPlugin(room, "quests");
      if (!mestre) throw forbidden("Só o mestre mexe nas missões.");
      room.quests = normalizarQuests(room.quests);
      const respostaQuests = (extra = {}) => ({
        resposta: { quests: questsPara(member, room), ...extra },
        evento: "quests",
        montar: (m) => ({ quests: questsPara(m, room), history: historicoPara(m, room) }),
      });
      if (type === "quest.add") {
        const title = str(payload.title ?? payload.titulo, 120);
        if (!title) throw bad("Missão precisa de título.");
        const quest = { id: uid(), title,
          desc: str(payload.desc, 600) || "",
          rewardText: str(payload.rewardText ?? payload.recompensa, 200) || "",
          rewardGold: intIn(payload.rewardGold ?? payload.ouro ?? 0, 0, 999999) ?? 0,
          status: "aberta", secret: payload.secret === true,
          createdAt: now(), completedAt: null };
        room.quests.push(quest);
        if (!quest.secret) registrarHistorico(room, "missao", `📜 Nova missão: ${title}.`);
        return respostaQuests({ quest });
      }
      const quest = room.quests.find((q) => q.id === str(payload.questId ?? payload.id, 80));
      if (!quest) throw notFound("Missão não encontrada.");
      if (type === "quest.remove") {
        room.quests = room.quests.filter((q) => q.id !== quest.id);
        return respostaQuests();
      }
      if (type === "quest.reveal") {
        quest.secret = false;
        registrarHistorico(room, "missao", `📜 Missão revelada: ${quest.title}.`);
        return respostaQuests({ quest });
      }
      if (quest.status !== "aberta") throw bad("Missão já encerrada.");
      quest.status = type === "quest.complete" ? "concluida" : "falhou";
      quest.completedAt = now();
      quest.secret = false;
      let pagos = [];
      if (type === "quest.complete" && quest.rewardGold > 0) {
        for (const m of room.members.filter((x) => !x.kicked && x.role === "jogador"))
          if (creditarOuro(room, m.id, quest.rewardGold)) pagos.push(m.name);
      }
      registrarHistorico(room, "missao",
        type === "quest.complete"
          ? `🏆 Missão concluída: ${quest.title}.${quest.rewardGold ? ` +${quest.rewardGold} ouro pra cada jogador.` : ""}${quest.rewardText ? ` Recompensa: ${quest.rewardText}.` : ""}`
          : `💀 Missão falhou: ${quest.title}.`);
      return respostaQuests({ quest, pagos });
    }

    case "movelimit.set":
    case "movelimit.reset": {
      exigirPlugin(room, "movelimit");
      if (!mestre) throw forbidden("Só o mestre ajusta o movimento.");
      room.moveLimit = normalizarMoveLimit(room.moveLimit);
      if (type === "movelimit.set") {
        const cells = num(payload.cells ?? payload.casas);
        if (cells === null || cells < 1 || cells > 60)
          throw bad("Casas por turno: 1–60.");
        room.moveLimit.cells = cells;
      } else room.moveLimit.used = {};
      return { resposta: { moveLimit: moveLimitPara(member, room) },
        evento: "movelimit",
        montar: (m) => ({ moveLimit: moveLimitPara(m, room) }) };
    }

    case "reaction.propose":
    case "reaction.confirm":
    case "reaction.reject": {
      exigirPlugin(room, "reaction");
      room.reactions = normalizarReactions(room.reactions);
      const respostaReacao = (extra = {}) => ({
        resposta: { reactions: reactionsPara(member, room), ...extra },
        evento: "reactions",
        montar: (m) => ({ reactions: reactionsPara(m, room),
          tokens: room.tokens.filter((t) => tokenVisivel(m, room, t)).map((t) => tokenPara(m, t)),
          history: historicoPara(m, room) }),
      });
      if (type === "reaction.propose") {
        const token = room.tokens.find((t) => t.id === str(payload.targetTokenId, 80));
        if (!token) throw notFound("Alvo não encontrado.");
        if (!mestre && token.layer === "secreta") throw notFound("Alvo não encontrado.");
        const reacao = { id: uid(), fromId: member.id, fromName: member.name,
          kind: ["contra-ataque", "esquiva", "bloqueio", "outra"].includes(payload.kind)
            ? payload.kind : "contra-ataque",
          targetTokenId: token.id, targetName: token.name || "Alvo",
          attackMod: intIn(payload.attackMod ?? 0, -99, 99) ?? 0,
          damageSides: [4, 6, 8, 10, 12, 20].includes(payload.damageSides) ? payload.damageSides : 6,
          damageCount: intIn(payload.damageCount ?? 1, 1, 10) ?? 1,
          damageMod: intIn(payload.damageMod ?? 0, -99, 99) ?? 0,
          text: str(payload.text, 200) || "", status: "pendente",
          result: null, createdAt: now(), resolvedAt: null };
        room.reactions.push(reacao);
        return respostaReacao({ reaction: reacao });
      }
      if (!mestre) throw forbidden("Só o mestre confirma reação.");
      const reacao = room.reactions.find((r) => r.id === str(payload.reactionId ?? payload.id, 80));
      if (!reacao) throw notFound("Reação não encontrada.");
      if (reacao.status !== "pendente") throw bad("Reação já resolvida.");
      reacao.resolvedAt = now();
      if (type === "reaction.reject") {
        reacao.status = "recusada";
        return respostaReacao({ reaction: reacao });
      }
      const token = room.tokens.find((t) => t.id === reacao.targetTokenId);
      if (!token) throw notFound("Alvo saiu da mesa.");
      const ataque = sortearRolagem(member, { dice: [{ sides: 20, count: 1 }],
        modifier: reacao.attackMod, mode: "publica",
        label: `Reação — ${reacao.fromName}` });
      registrarRolagem(room, member, ataque);
      const defesa = defesaDoToken(room, token) ?? 10;
      const acertou = ataque.total >= defesa;
      let dano = 0;
      if (acertou && reacao.kind === "contra-ataque") {
        const rolDano = sortearRolagem(member, {
          dice: [{ sides: reacao.damageSides, count: reacao.damageCount }],
          modifier: reacao.damageMod, mode: "publica", label: "Dano da reação" });
        registrarRolagem(room, member, rolDano);
        dano = Math.max(0, rolDano.total);
        sincronizarVidaDoToken(room, token);
        if (token.hp && dano) {
          token.hp = { ...token.hp, current: Math.max(0, token.hp.current - dano) };
          gravarVidaNaFicha(room, token);
        }
      }
      reacao.status = "confirmada";
      reacao.result = { attackTotal: ataque.total, defense: defesa, hit: acertou, damage: dano };
      registrarHistorico(room, "reacao",
        `↩ ${reacao.fromName} reagiu (${reacao.kind}) em ${reacao.targetName}: ` +
        (acertou ? `acertou ${ataque.total} vs ${defesa}${dano ? `, ${dano} de dano` : ""}.`
                 : `errou ${ataque.total} vs ${defesa}.`));
      return respostaReacao({ reaction: reacao });
    }

    case "terrain.add":
    case "terrain.remove": {
      exigirPlugin(room, "terrain");
      if (!mestre) throw forbidden("Só o mestre marca terreno.");
      room.terrain = normalizarTerrain(room.terrain);
      if (type === "terrain.add") {
        const x = num(payload.x), y = num(payload.y), w = num(payload.w), h = num(payload.h);
        if (x === null || y === null || !w || !h || w <= 0 || h <= 0)
          throw bad("Zona precisa de x, y, largura e altura.");
        const zona = { id: uid(),
          kind: ["cobertura", "dificil", "perigoso"].includes(payload.kind) ? payload.kind : "cobertura",
          name: str(payload.name, 80) || "", x, y, w, h, secret: payload.secret === true };
        room.terrain.push(zona);
        return { resposta: { terrain: terrainPara(member, room), zone: zona },
          evento: "terrain", montar: (m) => ({ terrain: terrainPara(m, room) }) };
      }
      room.terrain = room.terrain.filter((z) => z.id !== str(payload.zoneId ?? payload.id, 80));
      return { resposta: { terrain: terrainPara(member, room) },
        evento: "terrain", montar: (m) => ({ terrain: terrainPara(m, room) }) };
    }

    case "backpack.set": {
      exigirPlugin(room, "backpack");
      if (!mestre) throw forbidden("Só o mestre ajusta a capacidade.");
      room.backpack = normalizarBackpack(room.backpack);
      const capacity = num(payload.capacity ?? payload.capacidade);
      if (capacity === null || capacity < 1 || capacity > 10000)
        throw bad("Capacidade: 1–10000 kg.");
      const alvo = str(payload.memberId, 80);
      if (alvo) room.backpack.capacities[alvo] = capacity;
      else room.backpack.capacity = capacity;
      return { resposta: { backpack: backpackPara(member, room) },
        evento: "backpack", montar: (m) => ({ backpack: backpackPara(m, room), moveLimit: moveLimitPara(m, room) }) };
    }

    case "survival.set": {
      exigirPlugin(room, "survival");
      const alvo = str(payload.memberId, 80) || member.id;
      if (!mestre && alvo !== member.id)
        throw forbidden("Jogador só mexe nas próprias barrinhas.");
      const kind = SURVIVAL_KINDS.includes(payload.kind) ? payload.kind : null;
      if (!kind) throw bad("Tipo: fome, sono ou sanidade.");
      room.survival = normalizarSurvival(room.survival);
      const atual = room.survival[alvo] || { fome: 10, sono: 10, sanidade: 10 };
      if (payload.value !== undefined) {
        const v = intIn(payload.value, 0, 10);
        if (v === null) throw bad("Valor: 0–10.");
        atual[kind] = v;
      } else {
        const delta = intIn(payload.delta ?? 0, -10, 10);
        if (delta === null) throw bad("Delta: -10–10.");
        atual[kind] = Math.max(0, Math.min(10, atual[kind] + delta));
      }
      room.survival[alvo] = atual;
      return { resposta: { survival: survivalPara(member, room) },
        evento: "survival", montar: (m) => ({ survival: survivalPara(m, room) }) };
    }

    case "faction.add":
    case "faction.remove":
    case "faction.rep": {
      exigirPlugin(room, "factions");
      if (!mestre) throw forbidden("Só o mestre mexe nas facções.");
      room.factions = normalizarFactions(room.factions);
      const respostaFac = (extra = {}) => ({
        resposta: { factions: factionsPara(member, room), ...extra },
        evento: "factions",
        montar: (m) => ({ factions: factionsPara(m, room), history: historicoPara(m, room) }),
      });
      if (type === "faction.add") {
        const name = str(payload.name, 80);
        if (!name) throw bad("Facção precisa de nome.");
        const faccao = { id: uid(), name, icon: str(payload.icon, 8) || "🏳",
          rep: Math.max(-10, Math.min(10, intIn(payload.rep ?? 0, -10, 10) ?? 0)),
          note: str(payload.note, 300) || "", secret: payload.secret === true };
        room.factions.push(faccao);
        return respostaFac({ faction: faccao });
      }
      const faccao = room.factions.find((f) => f.id === str(payload.factionId ?? payload.id, 80));
      if (!faccao) throw notFound("Facção não encontrada.");
      if (type === "faction.remove") {
        room.factions = room.factions.filter((f) => f.id !== faccao.id);
        return respostaFac();
      }
      const delta = intIn(payload.delta ?? 0, -20, 20);
      if (delta === null) throw bad("Delta: -20–20.");
      faccao.rep = Math.max(-10, Math.min(10, faccao.rep + delta));
      if (!faccao.secret) registrarHistorico(room, "faccao",
        `${faccao.icon} Reputação com ${faccao.name}: ${faccao.rep} (${rotuloRep(faccao.rep)}).`);
      return respostaFac({ faction: faccao });
    }

    case "npctalk.say": {
      exigirPlugin(room, "npctalk");
      if (!mestre) throw forbidden("Só o mestre faz NPC falar.");
      const token = room.tokens.find((t) => t.id === str(payload.tokenId, 80));
      if (!token) throw notFound("Token não encontrado.");
      const text = str(payload.text, 240);
      if (!text) throw bad("Fala vazia.");
      const fala = { tokenId: token.id, name: token.name || "NPC",
        image: typeof token.image === "string" && token.image.length < 900000 ? token.image : null,
        text };
      return { resposta: { talk: fala }, evento: "npctalk",
        montar: (m) => tokenVisivel(m, room, token) ? { talk: fala } : null };
    }

    case "generator.roll": {
      exigirPlugin(room, "generator");
      const kind = ["nome", "loot", "ambos"].includes(payload.kind) ? payload.kind : "ambos";
      const secreto = payload.secret === true && mestre;
      const resultado = {};
      if (kind !== "loot") resultado.name = gerarNome();
      if (kind !== "nome") resultado.loot = gerarLoot();
      const texto = [
        resultado.name ? `🧑 Nome gerado: ${resultado.name}` : "",
        resultado.loot ? `🎁 Loot ${resultado.loot.rarity}: ${resultado.loot.item} + ${resultado.loot.gold} ouro` : "",
      ].filter(Boolean).join(" · ");
      registrarHistorico(room, "gerador", texto,
        secreto ? { onlyIds: [member.id], secret: true } : {});
      if (!secreto) {
        room.chat.push({ id: uid(), kind: "system", authorId: member.id,
          authorName: member.name, text: texto, createdAt: now(), revision: room.revision });
        if (room.chat.length > MAX_CHAT) room.chat.splice(0, room.chat.length - MAX_CHAT);
      }
      return { resposta: { generated: resultado, text: texto },
        evento: "generator",
        montar: (m) => secreto && m.id !== member.id ? null
          : { generated: resultado, text: texto, history: historicoPara(m, room) } };
    }

    case "poll.create":
    case "poll.vote":
    case "poll.close":
    case "poll.clear": {
      exigirPlugin(room, "poll");
      const respostaPoll = (extra = {}) => ({
        resposta: { poll: pollPara(member, room), ...extra },
        evento: "poll",
        montar: (m) => ({ poll: pollPara(m, room), history: historicoPara(m, room) }),
      });
      if (type === "poll.create") {
        if (!mestre) throw forbidden("Só o mestre cria enquete.");
        const question = str(payload.question, 200);
        const options = (Array.isArray(payload.options) ? payload.options : [])
          .map((o) => str(o, 80)).filter(Boolean).slice(0, 6);
        if (!question || options.length < 2)
          throw bad("Enquete precisa de pergunta e 2–6 opções.");
        room.poll = { id: uid(), question, options, votes: {}, closed: false, createdAt: now() };
        registrarHistorico(room, "enquete", `📊 Enquete: ${question}`);
        return respostaPoll();
      }
      room.poll = normalizarPoll(room.poll);
      if (!room.poll) throw notFound("Nenhuma enquete aberta.");
      if (type === "poll.vote") {
        if (room.poll.closed) throw bad("Enquete encerrada.");
        if (member.role === "espectador") throw forbidden("Espectador não vota.");
        const idx = intIn(payload.option ?? payload.index, 0, room.poll.options.length - 1);
        if (idx === null) throw bad("Opção inválida.");
        room.poll.votes[member.id] = idx; // um voto por pessoa, pode trocar
        return respostaPoll();
      }
      if (!mestre) throw forbidden("Só o mestre encerra a enquete.");
      if (type === "poll.close") {
        room.poll.closed = true;
        const counts = room.poll.options.map((_, i) =>
          Object.values(room.poll.votes).filter((v) => v === i).length);
        const vencedora = counts.indexOf(Math.max(...counts));
        registrarHistorico(room, "enquete",
          `📊 Enquete encerrada: ${room.poll.question} — venceu "${room.poll.options[vencedora]}" (${counts[vencedora]} voto(s)).`);
        return respostaPoll();
      }
      room.poll = null;
      return respostaPoll();
    }

    case "camera.share": { // efêmero: seguir o mestre, sem persistir
      if (!ehMestre(member)) throw forbidden("Só o mestre compartilha a câmera.");
      const cam = { x: num(payload.x) ?? 0, y: num(payload.y) ?? 0,
        scale: Math.max(0.06, Math.min(3.5, num(payload.scale) || 0.6)) };
      const { centerX, centerY, relativeZoom } = payload;
      if ([centerX, centerY, relativeZoom].every(Number.isFinite) &&
          Math.abs(centerX) <= 1000000 && Math.abs(centerY) <= 1000000 &&
          relativeZoom >= .001 && relativeZoom <= 10000) {
        Object.assign(cam, { centerX, centerY, relativeZoom });
      }
      return { resposta: { camera: cam }, evento: "camera",
        montar: (m) => (m.id === member.id ? null : { camera: cam, fromId: member.id }) };
    }
    case "presence.typing": {
      exigirPlugin(room, "presence");
      const para = str(payload.toId, 80) || null;
      return { resposta: { typing: true }, evento: "typing",
        montar: (m) => (!para || m.id === para || m.id === member.id)
          ? { memberId: member.id, name: member.name, whisper: !!para } : null };
    }

    case "bestiary.spawnBatch": {
      if (!mestre) throw forbidden("Só o mestre pode posicionar um grupo.");
      exigirPlugin(room, "bestiary");
      const model = normalizarBestiario(room.bestiary).find(x=>x.id===str(payload.id,80));
      if (!model) throw notFound("Criatura não encontrada.");
      const count = intIn(payload.count,2,12);
      const x=num(payload.x),y=num(payload.y),maxX=num(payload.maxX),maxY=num(payload.maxY);
      if (!count || [x,y,maxX,maxY].some(n=>!Number.isFinite(n)) ||
          maxX<64 || maxY<64 || maxX>100000 || maxY>100000) throw bad("Posição ou quantidade de criaturas inválida.");
      if(room.tokens.length+count>600)throw bad("A mesa já está cheia demais para adicionar o grupo.");
      const step=Math.max((num(room.map?.grid?.size)||64), model.size*1.18);
      const cols=Math.ceil(Math.sqrt(count)), rows=Math.ceil(count/cols);
      const radius=model.size/2;
      if(!(radius*2+step*(cols-1)<=maxX && radius*2+step*(rows-1)<=maxY))
        throw bad("O grupo não cabe neste mapa. Tente com menos criaturas.");
      const left=Math.min(Math.max(radius,x-(cols-1)*step/2),maxX-radius-(cols-1)*step);
      const top=Math.min(Math.max(radius,y-(rows-1)*step/2),maxY-radius-(rows-1)*step);
      const secret=payload.secret!==false;
      const used=new Set(room.tokens.map(t=>t.name));
      const added=Array.from({length:count},(_,i)=>{
        let n=i+1,name;
        do {name=model.name.slice(0,72)+" "+n++;} while(used.has(name));
        used.add(name);
        return {id:uid(),name,x:left+(i%cols)*step,y:top+Math.floor(i/cols)*step,size:model.size,
          layer:secret?"secreta":"publica",ownerId:null,
          image:model.image,defense:model.defense,npcPhrase:model.phrase,npcPhraseVisible:false,
          conditions:[],light:null,hp:{current:model.hpMax,max:model.hpMax,visible:true}};
      });
      room.tokens=room.tokens.concat(added);
      if(!secret)registrarHistorico(room,"bestiario","Grupo de "+count+" criaturas adicionado.");
      return {resposta:{added:count},evento:"state",
        montar:(m,client)=>secret&&!ehMestre(m)?null:estadoPara(m,room,client?.powersVerified)};
    }

    case "bestiary.add":
    case "bestiary.remove":
    case "bestiary.spawn": { // só mestre (ACOES_MESTRE), plugin
      exigirPlugin(room, "bestiary");
      room.bestiary = normalizarBestiario(room.bestiary);
      const respostaBest = (extra = {}) => ({
        resposta: { bestiary: clone(room.bestiary), ...extra },
        evento: "bestiary",
        montar: (m) => ehMestre(m) ? { bestiary: clone(room.bestiary) } : null,
      });
      if (type === "bestiary.add") {
        if (room.bestiary.length >= 200) throw bad("Bestiário cheio (máx. 200).");
        const monstro = normalizarBestiario([{ ...payload, id: uid(), createdAt: now() }])[0];
        if (!monstro) throw bad("Monstro precisa de nome e vida válida.");
        room.bestiary.push(monstro);
        return respostaBest({ monster: clone(monstro), monsterId: monstro.id });
      }
      const id = str(payload.id ?? payload.monsterId, 80);
      const monstro = room.bestiary.find((b) => b.id === id);
      if (!monstro) throw notFound("Monstro não encontrado no bestiário.");
      if (type === "bestiary.remove") {
        room.bestiary = room.bestiary.filter((b) => b.id !== id);
        return respostaBest({ monsterId: id });
      }
      const x = num(payload.x) ?? 400, y = num(payload.y) ?? 300;
      const token = { id: uid(), name: monstro.name, x, y, size: monstro.size,
        ownerId: null, layer: payload.secret === true ? "secreta" : "publica",
        image: monstro.image, defense: monstro.defense,
        npcPhrase: monstro.phrase, npcPhraseVisible: false,
        conditions: [], light: null,
        hp: { current: monstro.hpMax, max: monstro.hpMax, visible: true } };
      room.tokens.push(token);
      return { resposta: { bestiary: clone(room.bestiary), token: tokenPara(member, token), tokenId: token.id },
        evento: "token.add",
        montar: (m) => tokenVisivel(m, room, token) ? { token: tokenPara(m, token) } : null };
    }

    case "worldmap.set":
    case "worldmap.region.add":
    case "worldmap.region.remove":
    case "worldmap.region.open": { // só mestre (ACOES_MESTRE), plugin
      exigirPlugin(room, "worldmap");
      room.worldMap = normalizarMapaMundi(room.worldMap) || { image: null, regions: [] };
      const respostaMundo = (extra = {}) => ({
        resposta: { worldMap: mapaMundiPara(member, room), ...extra },
        evento: "worldmap",
        montar: (m,client) => ({ worldMap: mapaMundiPara(m, room),
          ...(extra.map !== undefined && !cortinaPara(m)
            ? { map: clone(room.map), ...nevoaCenaDelta(m, room), vfxPins: vfxPinsPara(m, room),
                ...(ehMestre(m) && client?.powersVerified ? {atlas:atlasSnapshot(room)} : {}) } : {}),
          ...(extra.handouts ? { handouts: room.handouts.filter((h) => handoutVisivel(m, room, h)).map(handoutPara) } : {}) }),
      });
      if (type === "worldmap.set") {
        const image = payload.image === null ? null : payload.image;
        const candidato = normalizarMapaMundi({ image, regions: room.worldMap.regions });
        if (image && !candidato?.image) throw bad("Imagem do mapa-múndi inválida ou grande demais.");
        room.worldMap = candidato || { image: null, regions: room.worldMap.regions };
        return respostaMundo();
      }
      if (type === "worldmap.region.add") {
        if (room.worldMap.regions.length >= 100) throw bad("Regiões demais (máx. 100).");
        const regiao = normalizarMapaMundi({ image: room.worldMap.image,
          regions: [{ ...payload, id: uid() }] })?.regions[0];
        if (!regiao) throw bad("Região precisa de nome e posição x/y de 0 a 100.");
        if (regiao.handoutId && !room.handouts.some((h) => h.id === regiao.handoutId))
          throw bad("Pista ligada à região não existe.");
        room.worldMap.regions.push(regiao);
        return respostaMundo({ region: clone(regiao), regionId: regiao.id });
      }
      const id = str(payload.id ?? payload.regionId, 80);
      const regiao = room.worldMap.regions.find((r) => r.id === id);
      if (!regiao) throw notFound("Região não encontrada.");
      if (type === "worldmap.region.remove") {
        room.worldMap.regions = room.worldMap.regions.filter((r) => r.id !== id);
        return respostaMundo({ regionId: id });
      }
      // Abrir: troca o mapa da cena e/ou revela a pista ligada para todos.
      let abriu = false;
      if (regiao.mapImage) {
        const key = chaveNevoaCena("reg-" + regiao.id) || chaveNevoaImagem(regiao.mapImage);
        if (nevoaCenaAtiva(room) !== key) removerVfxDoMapa(room);
        trocarNevoaCena(room, key);
        room.map = { ...(isObj(room.map) ? room.map : {}), image: regiao.mapImage,
          grid: isObj(room.map?.grid) ? room.map.grid : { size: 64, offsetX: 0, offsetY: 0, visible: true, metersPerCell: 1.5 } };
        abriu = true;
      }
      let handouts;
      if (regiao.handoutId) {
        const pista = room.handouts.find((h) => h.id === regiao.handoutId);
        if (pista) { pista.revealedTo = "todos"; pista.revealedRevision = room.revision; handouts = true; abriu = true;
          registrarHistorico(room, "pista", `🃏 Pista revelada: ${pista.title}.`); }
      }
      registrarHistorico(room, "mapa-mundi", `🌍 Região aberta: ${regiao.name}.`);
      return respostaMundo({ regionId: id, opened: abriu,
        ...(regiao.mapImage ? { map: clone(room.map) } : {}),
        ...(handouts ? { handouts: true } : {}) });
    }

    case "campaign.import": { // só mestre com sessão confirmada, plugin
      exigirPlugin(room, "export");
      importarCampanha(room, member, payload.campaign ?? payload);
      return { resposta: { imported: true, name: room.name },
        evento: "campaign",
        montar: (m, client) => ({ state: estadoPara(m, room, client?.powersVerified) }) };
    }

    case "equipment.add":
    case "equipment.remove":
    case "equipment.toggle": {
      exigirPlugin(room, "equipment");
      if (member.role === "espectador") throw forbidden("Espectador só assiste.");
      room.equipment = normalizarEquipamentos(room.equipment);
      const respostaEquip = (extra = {}) => ({
        resposta: { equipment: equipamentosPara(member, room), ...extra },
        evento: "equipment",
        montar: (m) => ({ equipment: equipamentosPara(m, room), moveLimit: moveLimitPara(m, room) }),
      });
      if (type === "equipment.add") {
        if (room.equipment.filter((e) => e.ownerId === member.id).length >= 60)
          throw bad("Equipamentos demais (máx. 60 por pessoa).");
        const item = normalizarEquipamentos([{ ...payload, id: uid(),
          ownerId: member.id, createdAt: now() }])[0];
        if (!item) throw bad("Equipamento precisa de nome e bônus válido.");
        room.equipment.push(item);
        return respostaEquip({ item: clone(item), itemId: item.id });
      }
      const id = str(payload.id ?? payload.itemId, 80);
      const item = room.equipment.find((e) => e.id === id);
      if (!item) throw notFound("Equipamento não encontrado.");
      if (item.ownerId !== member.id && !mestre)
        throw forbidden("Só o dono mexe no próprio equipamento.");
      if (type === "equipment.remove") {
        room.equipment = room.equipment.filter((e) => e.id !== id);
        return respostaEquip({ itemId: id });
      }
      item.equipped = typeof payload.equipped === "boolean" ? payload.equipped : !item.equipped;
      return respostaEquip({ item: clone(item), itemId: id });
    }

    case "ability.add": {
      exigirPlugin(room, "abilities");
      room.abilities = normalizarHabilidades(room.abilities);
      if (room.abilities.filter((h) => h.ownerId === member.id).length >= 40)
        throw bad("Habilidades demais (máx. 40 por pessoa).");
      const habilidade = normalizarHabilidade({ ...payload, id: uid(),
        ownerId: member.id, createdAt: now() });
      if (!habilidade) throw bad("Habilidade precisa de nome, dado e tabela de faixas válida (ex.: 1-5 e 16-20).");
      room.abilities.push(habilidade);
      return { resposta: { abilities: habilidadesPara(member, room), ability: clone(habilidade) },
        evento: "abilities",
        montar: (m) => ({ abilities: habilidadesPara(m, room), abilityUses: usosHabilidadePara(m, room) }) };
    }
    case "ability.remove": {
      exigirPlugin(room, "abilities");
      room.abilities = normalizarHabilidades(room.abilities);
      const id = str(payload.id ?? payload.abilityId, 80);
      const habilidade = room.abilities.find((h) => h.id === id);
      if (!habilidade) throw notFound("Habilidade não encontrada.");
      if (habilidade.ownerId !== member.id) throw forbidden("Só o dono apaga a própria habilidade.");
      room.abilities = room.abilities.filter((h) => h.id !== id);
      return { resposta: { abilities: habilidadesPara(member, room), abilityId: id },
        evento: "abilities",
        montar: (m) => ({ abilities: habilidadesPara(m, room), abilityUses: usosHabilidadePara(m, room) }) };
    }
    case "ability.use": {
      exigirPlugin(room, "abilities");
      room.abilities = normalizarHabilidades(room.abilities);
      room.abilityUses = normalizarUsosHabilidade(room.abilityUses);
      room.equipment = normalizarEquipamentos(room.equipment);
      const habilidade = room.abilities.find((h) => h.id === str(payload.abilityId ?? payload.id, 80));
      if (!habilidade) throw notFound("Habilidade não encontrada.");
      if (habilidade.ownerId !== member.id) throw forbidden("Só o dono usa a própria habilidade.");
      // Alvos conforme o modo escolhido no construtor.
      let targetIds = [];
      let area = null;
      if (habilidade.targetMode === "eu") {
        const meu = room.tokens.find((t) => t.ownerId === member.id && tokenVisivel(member, room, t));
        if (meu) targetIds = [meu.id];
      } else if (habilidade.targetMode === "um") {
        const id = str(payload.targetTokenId ?? payload.targetId, 80);
        if (!id) throw bad("Escolhe um alvo para a habilidade.");
        targetIds = [id];
      } else if (habilidade.targetMode === "area") {
        const areaId = str(payload.areaId, 80);
        area = (room.areas || []).find((a) => a.id === areaId) || null;
        if (!area) throw bad("Escolhe uma área marcada para a habilidade.");
        if (!areaVisivel(member, room, area)) throw forbidden("Essa área não está visível para você.");
        targetIds = room.tokens.filter((t) => tokenNaArea(t, area) && tokenVisivel(member, room, t))
          .map((t) => t.id).slice(0, 20);
        if (!targetIds.length) throw bad("Nenhum token dentro da área.");
      }
      const targets = targetIds.map((id) => room.tokens.find((t) => t.id === id) || null);
      if (targets.some((t) => !t)) throw bad("Algum alvo saiu da mesa.");
      for (const t of targets) if (!tokenVisivel(member, room, t))
        throw forbidden("Esse alvo não está visível para você.");
      // Custo/recurso validado antes de rolar; recusar depois devolve.
      let sheet = null, restante = null;
      if (habilidade.cost > 0) {
        sheet = isObj(room.sheets[member.id]) ? room.sheets[member.id] : null;
        const bloco = sheet && habilidade.resourceName ? blocoRecurso(sheet, habilidade.resourceName) : null;
        const saldo = bloco ? num(bloco.valor ?? bloco.value ?? bloco.current) : null;
        if (saldo === null || saldo < habilidade.cost) {
          throw new HttpError(422,
            `Recurso insuficiente: ${habilidade.name} custa ${habilidade.cost} de ${habilidade.resourceName || "recurso"}.`,
            "sem_recurso");
        }
      }
      const secreto = targets.some((t) => t.layer === "secreta") || area?.layer === "secreta";
      const roll = sortearRolagem(member, {
        dice: [{ sides: habilidade.sides, count: 1 }], modifier: habilidade.modifier,
        mode: secreto ? "reservada" : "publica",
        label: `${habilidade.icon} ${habilidade.name} (d${habilidade.sides}${habilidade.modifier ? (habilidade.modifier > 0 ? "+" : "") + habilidade.modifier : ""})` });
      const faixa = habilidade.ranges.find((f) => roll.total >= f.min && roll.total <= f.max) || null;
      if (sheet && habilidade.cost > 0)
        restante = mexerRecurso(sheet, habilidade.resourceName, -habilidade.cost);
      const msgRoll = registrarRolagem(room, member, roll);
      const afetaOutro = targets.some((t) => t.ownerId !== member.id) || habilidade.targetMode === "area";
      const precisaConfirmar = afetaOutro && !!faixa && faixa.hpDelta !== 0;
      const uso = { id: uid(), abilityId: habilidade.id, name: habilidade.name,
        icon: habilidade.icon, kind: habilidade.kind, authorId: member.id,
        authorName: member.name, total: roll.total, rollId: roll.id,
        range: faixa ? clone(faixa) : null,
        targets: targets.map((t) => ({ tokenId: t.id, targetName: str(t.name, 60) || "alvo",
          secret: t.layer === "secreta" })),
        cost: habilidade.cost, resourceName: habilidade.resourceName,
        vfxId: habilidade.vfxId, secret: secreto,
        status: precisaConfirmar ? "pending" : "done", createdAt: now() };
      // Efeito em si mesmo / sem vida: aplica já; em outro: mestre confirma.
      const aplicados = [];
      if (!precisaConfirmar && faixa && faixa.hpDelta !== 0) {
        for (const t of targets) {
          sincronizarVidaDoToken(room, t);
          if (!t.hp) continue;
          t.hp = { ...t.hp, current: Math.max(0, Math.min(t.hp.max, t.hp.current + faixa.hpDelta)) };
          gravarVidaNaFicha(room, t); aplicados.push(t);
        }
      }
      room.abilityUses.push(uso);
      if (room.abilityUses.length > 50) room.abilityUses.splice(0, room.abilityUses.length - 50);
      const texto = faixa
        ? `${habilidade.icon} ${member.name} usou ${habilidade.name}: tirou ${roll.total} — ${faixa.label}${precisaConfirmar ? " (esperando o mestre confirmar)" : ""}.`
        : `${habilidade.icon} ${member.name} usou ${habilidade.name}: tirou ${roll.total}, fora das faixas da tabela.`;
      const msg = { id: uid(), kind: secreto ? "system-secret" : "system",
        authorId: member.id, authorName: member.name, text: texto,
        createdAt: now(), revision: room.revision };
      room.chat.push(msg);
      if (room.chat.length > MAX_CHAT) room.chat.splice(0, room.chat.length - MAX_CHAT);
      registrarHistorico(room, habilidade.kind, texto, secreto ? { secret: true } : {});
      // Uma habilidade sem alvo pode mostrar seu VFX sem ganhar um alvo de regras.
      const tokenVfx = targets[0] || (habilidade.vfxId && habilidade.targetMode === "nenhum"
        ? room.tokens.find((t) => t.ownerId === member.id && t.layer !== "secreta" &&
            t.layer !== "secret" && tokenVisivel(member, room, t))
        : null);
      const centro = tokenVfx || (area ? { x: area.x, y: area.y } : null);
      const vfx = habilidade.vfxId && normalizarPlugins(room.plugins).vfx && centro
        ? { id: uid(), vfxId: habilidade.vfxId, x: centro.x, y: centro.y,
            tokenId: tokenVfx?.id || null, authorId: member.id } : null;
      return { resposta: { abilities: habilidadesPara(member, room),
          abilityUses: usosHabilidadePara(member, room), abilityUse: clone(uso),
          ...(sheet ? { sheet: clone(sheet), ownerId: member.id } : {}),
          ...(vfx ? { vfx } : {}) },
        evento: "abilities",
        montar: (m) => ({ abilities: habilidadesPara(m, room),
          abilityUses: usosHabilidadePara(m, room),
          messages: [msgRoll, msg].map((x) => filtrarMensagem(m, room, x)).filter(Boolean),
          tokens: aplicados.filter((t) => tokenVisivel(m, room, t)).map((t) => tokenPara(m, t)),
          ...(sheet && (ehMestre(m) || m.id === member.id) ? { sheet: clone(sheet), ownerId: member.id } : {}),
          ...(vfx && !(secreto && !ehMestre(m)) && !cortinaPara(m) &&
              (!tokenVfx || room.tokens.some((t) => t.id === tokenVfx.id && tokenVisivel(m, room, t))) ? { vfx } : {}),
          history: historicoPara(m, room) }) };
    }
    case "ability.confirm":
    case "ability.reject": { // só mestre (ACOES_MESTRE)
      exigirPlugin(room, "abilities");
      room.abilityUses = normalizarUsosHabilidade(room.abilityUses);
      room.equipment = normalizarEquipamentos(room.equipment);
      const uso = room.abilityUses.find((u) => u.id === str(payload.useId ?? payload.id, 80));
      if (!uso) throw notFound("Uso de habilidade não encontrado.");
      if (uso.status !== "pending") throw bad("Esse uso já foi resolvido.");
      const aplicados = [];
      let sheetAutor = null;
      if (type === "ability.confirm") {
        for (const alvo of uso.targets || []) {
          const token = room.tokens.find((t) => t.id === alvo.tokenId);
          if (!token) throw notFound("Um alvo saiu da mesa; nada aplicado.");
          sincronizarVidaDoToken(room, token);
          if (!token.hp) throw bad("Um alvo ficou sem barra de vida; nada aplicado.");
          aplicados.push(token);
        }
        for (const token of aplicados) {
          token.hp = { ...token.hp, current: Math.max(0,
            Math.min(token.hp.max, token.hp.current + (uso.range?.hpDelta || 0))) };
          gravarVidaNaFicha(room, token);
        }
        uso.status = "confirmed";
      } else {
        uso.status = "rejected";
        // Recusou: devolve o custo ao autor.
        if (uso.cost > 0 && uso.resourceName && isObj(room.sheets[uso.authorId])) {
          sheetAutor = room.sheets[uso.authorId];
          mexerRecurso(sheetAutor, uso.resourceName, uso.cost);
        }
      }
      uso.resolvedBy = member.id; uso.resolvedAt = now();
      const msg = { id: uid(), kind: uso.secret ? "system-secret" : "system",
        authorId: member.id, authorName: member.name,
        text: type === "ability.confirm"
          ? `✅ Mestre confirmou ${uso.name}: ${uso.range?.label || "efeito aplicado"}.`
          : `✖ Mestre recusou ${uso.name}: nada aplicado e custo devolvido.`,
        createdAt: now(), revision: room.revision };
      room.chat.push(msg);
      if (room.chat.length > MAX_CHAT) room.chat.splice(0, room.chat.length - MAX_CHAT);
      return { resposta: { abilities: habilidadesPara(member, room),
          abilityUses: usosHabilidadePara(member, room), abilityUse: clone(uso),
          tokens: aplicados.map((t) => tokenPara(member, t)) },
        evento: "abilities",
        montar: (m) => ({ abilities: habilidadesPara(m, room),
          abilityUses: usosHabilidadePara(m, room),
          ...(filtrarMensagem(m, room, msg) ? { message: filtrarMensagem(m, room, msg) } : {}),
          tokens: aplicados.filter((t) => tokenVisivel(m, room, t)).map((t) => tokenPara(m, t)),
          ...(sheetAutor && (ehMestre(m) || m.id === uso.authorId)
            ? { sheet: clone(sheetAutor), ownerId: uso.authorId } : {}) }) };
    }

    case "macro.add": {
      room.macros = normalizarMacros(room.macros);
      if (room.macros.filter((m) => m.ownerId === member.id).length >= 30) {
        throw bad("Macros demais (máx. 30 por pessoa). Apaga alguma antes.");
      }
      const macro = normalizarMacro({ ...payload, id: uid(), ownerId: member.id,
        createdAt: now() });
      if (!macro) {
        throw bad("Macro precisa de nome, ataque e dano no formato 1d20+5 e 2d6+3.");
      }
      room.macros.push(macro);
      return { resposta: { macros: macrosPara(member, room), macro: clone(macro) },
        evento: "macros",
        montar: (m) => ({ macros: macrosPara(m, room), macroUses: usosMacroPara(m, room) }) };
    }
    case "macro.remove": {
      room.macros = normalizarMacros(room.macros);
      const id = str(payload.id ?? payload.macroId, 80);
      const macro = room.macros.find((m) => m.id === id);
      if (!macro) throw notFound("Macro não encontrada.");
      if (macro.ownerId !== member.id) throw forbidden("Só o dono apaga a própria macro.");
      room.macros = room.macros.filter((m) => m.id !== id);
      return { resposta: { macros: macrosPara(member, room), macroId: id },
        evento: "macros",
        montar: (m) => ({ macros: macrosPara(m, room), macroUses: usosMacroPara(m, room) }) };
    }
    case "macro.use": {
      room.macros = normalizarMacros(room.macros);
      room.macroUses = normalizarUsosMacro(room.macroUses);
      room.shop = normalizarLoja(room.shop);
      const macroId = str(payload.macroId ?? payload.id, 80);
      const macro = room.macros.find((m) => m.id === macroId);
      if (!macro) throw notFound("Macro não encontrada.");
      if (macro.ownerId !== member.id) throw forbidden("Só o dono usa a própria macro.");
      const combate = normalizarPlugins(room.plugins).combat;
      const areaId = str(payload.areaId, 80);
      let targetIds = Array.isArray(payload.targetTokenIds)
        ? payload.targetTokenIds.map((v) => str(v, 80)).filter(Boolean) : [];
      const singleId = str(payload.targetTokenId ?? payload.targetId, 80);
      if (singleId && !targetIds.includes(singleId)) targetIds.unshift(singleId);
      let area = null;
      if (areaId) {
        if (!combate) exigirPlugin(room, "combat");
        area = (room.areas || []).find((a) => a.id === areaId) || null;
        if (!area) throw notFound("Área não encontrada.");
        if (!areaVisivel(member, room, area)) throw forbidden("Essa área não está visível para você.");
        for (const t of room.tokens) {
          if (tokenNaArea(t, area) && tokenVisivel(member, room, t) && !targetIds.includes(t.id))
            targetIds.push(t.id);
        }
      }
      targetIds = [...new Set(targetIds)].slice(0, 20);
      if ((targetIds.length > 1 || macro.kind === "cura") && !combate) exigirPlugin(room, "combat");
      if (!targetIds.length) throw bad(areaId ? "Nenhum token com vida dentro da área." : "Escolhe um alvo para a macro.");
      const targets = targetIds.map((id) => room.tokens.find((t) => t.id === id) || null);
      if (targets.some((t) => !t)) throw bad("Algum alvo saiu da mesa.");
      for (const target of targets) {
        if (!tokenVisivel(member, room, target)) throw forbidden("Esse alvo não está visível para você.");
        sincronizarVidaDoToken(room, target);
        if (!target.hp) throw bad(`O alvo ${str(target.name, 60) || ""} precisa de barra de vida.`);
      }
      const secreto = targets.some((t) => t.layer === "secreta") || area?.layer === "secreta";
      const mode = secreto ? "reservada" : "publica";
      const mensagens = [];
      const resultados = targets.map((target) => {
        const alvoNome = str(target.name, 60) || "alvo";
        const defesa = combate ? defesaDoToken(room, target) : null;
        const ataque = sortearRolagem(member, {
          dice: [{ sides: macro.attack.sides, count: macro.attack.count }],
          modifier: macro.attack.modifier + bonusEquipamento(room, member.id, "ataque"), mode,
          label: `⚔ ${macro.name} — ${macro.kind === "cura" ? "cura" : "ataque"} em ${alvoNome} (${macro.attack.text})` });
        mensagens.push(registrarRolagem(room, member, ataque));
        const acertou = macro.kind === "cura" || defesa === null || ataque.total >= defesa;
        let danoRoll = null, amount = 0;
        if (acertou) {
          danoRoll = sortearRolagem(member, {
            dice: [{ sides: macro.damage.sides, count: macro.damage.count }],
            modifier: macro.damage.modifier, mode,
            label: `⚔ ${macro.name} — ${macro.kind} em ${alvoNome} (${macro.damage.text})` });
          mensagens.push(registrarRolagem(room, member, danoRoll));
          amount = Math.max(0, danoRoll.total);
        }
        return { tokenId: target.id, targetName: alvoNome, defense: defesa,
          attackTotal: ataque.total, attackRollId: ataque.id, hit: acertou,
          amount, damageRollId: danoRoll?.id || null, secret: target.layer === "secreta" };
      });
      const primeiro = resultados[0];
      const uso = {
        id: uid(), macroId: macro.id, name: macro.name, kind: macro.kind,
        authorId: member.id, authorName: member.name,
        targetTokenId: primeiro.tokenId, targetName: primeiro.targetName,
        attackTotal: primeiro.attackTotal, attackRollId: primeiro.attackRollId,
        damage: primeiro.amount, damageRollId: primeiro.damageRollId,
        targets: resultados, areaId: areaId || null,
        secret: secreto, status: "pending", createdAt: now(),
      };
      room.macroUses.push(uso);
      if (room.macroUses.length > 50) room.macroUses.splice(0, room.macroUses.length - 50);
      return {
        resposta: { macros: macrosPara(member, room),
          macroUses: usosMacroPara(member, room),
          shop: lojaPara(member, room), macroUse: usoMacroPara(member, room, uso) },
        evento: "macros",
        montar: (m) => ({
          macros: macrosPara(m, room), macroUses: usosMacroPara(m, room),
          messages: mensagens.map((msg) => filtrarMensagem(m, room, msg)).filter(Boolean),
        }),
      };
    }
    case "macro.confirm":
    case "macro.reject": { // só mestre (ACOES_MESTRE)
      room.macroUses = normalizarUsosMacro(room.macroUses);
      room.shop = normalizarLoja(room.shop);
      const id = str(payload.useId ?? payload.id, 80);
      const uso = room.macroUses.find((u) => u.id === id);
      if (!uso) throw notFound("Uso de macro não encontrado.");
      if (uso.status !== "pending") throw bad("Esse uso já foi resolvido pelo mestre.");
      const kind = uso.kind === "cura" ? "cura" : "dano";
      const alvosUso = Array.isArray(uso.targets) && uso.targets.length ? uso.targets
        : [{ tokenId: uso.targetTokenId, targetName: uso.targetName, hit: true, amount: uso.damage }];
      const aplicados = [], revisao = new Map();
      if (type === "macro.confirm") {
        if (payload.adjustments !== undefined) {
          if (!Array.isArray(payload.adjustments) || payload.adjustments.length > alvosUso.length)
            throw bad("Ajustes de combate inválidos.");
          for (const item of payload.adjustments) {
            const targetId = item?.tokenId, quantia = item?.amount;
            if (typeof targetId !== "string" || !alvosUso.some((a) => a.tokenId === targetId && a.hit) ||
                revisao.has(targetId) || !Number.isInteger(quantia) || quantia < 0 || quantia > MAX_VIDA)
              throw bad("Ajuste inválido: revise o valor de cada alvo atingido.");
            revisao.set(targetId, quantia);
          }
        }
        // Valida todos antes de aplicar qualquer um. O resultado dos dados não muda.
        for (const alvo of alvosUso) {
          if (!alvo.hit) continue;
          const amount = revisao.has(alvo.tokenId) ? revisao.get(alvo.tokenId) : alvo.amount;
          if (amount === 0) continue;
          const token = room.tokens.find((t) => t.id === alvo.tokenId) || null;
          if (!token) throw notFound("Um alvo saiu da mesa; nada aplicado.");
          sincronizarVidaDoToken(room, token);
          if (!token.hp) throw bad("Um alvo ficou sem barra de vida; nada aplicado.");
          aplicados.push({ alvo, token, amount });
        }
        for (const alvo of alvosUso) {
          if (revisao.has(alvo.tokenId)) alvo.reviewedAmount = revisao.get(alvo.tokenId);
          alvo.appliedAmount = 0;
        }
        for (const { alvo, token, amount } of aplicados) {
          const antes = token.hp.current;
          token.hp = { ...token.hp, current: kind === "cura"
            ? Math.min(token.hp.max, token.hp.current + amount)
            : Math.max(0, token.hp.current - amount) };
          alvo.hpBefore = antes;
          alvo.hpAfter = clone(token.hp);
          alvo.appliedAmount = Math.abs(token.hp.current - antes);
          gravarVidaNaFicha(room, token);
        }
        // Normaliza também registros mais antigos de alvo único.
        uso.targets = alvosUso;
        uso.status = "confirmed";
        uso.hpAfter = aplicados[0] ? clone(aplicados[0].token.hp) : null;
      } else {
        uso.status = "rejected";
      }
      uso.resolvedBy = member.id;
      uso.resolvedAt = now();
      const resumo = alvosUso.map((a) => !a.hit
        ? `${a.targetName} não foi atingido`
        : `${a.targetName} ${kind === "cura" ? "recuperou" : "perdeu"} ${a.appliedAmount ?? 0} PV${a.hpAfter ? ` (${a.hpAfter.current}/${a.hpAfter.max})` : ""}`).join(" · ");
      if (type === "macro.confirm") {
        const ocultarPV = aplicados.some(({ token }) => token.hp?.visible === false || token.layer === "secreta");
        registrarHistorico(room, "combate", `⚔ ${uso.name}: ${resumo}`, uso.secret || ocultarPV ? { secret: true } : {});
      }
      const resumoChat = alvosUso.map((a) => {
        if (!a.hit) return `${a.targetName} não foi atingido`;
        const quantia = a.reviewedAmount ?? a.amount;
        return `${a.targetName}: ${quantia ? `${kind} confirmado` : "sem alteração de PV"}`;
      }).join(" · ");
      const msg = {
        id: uid(), kind: uso.secret ? "system-secret" : "system",
        authorId: member.id, authorName: member.name,
        text: type === "macro.confirm"
          ? `✅ Mestre confirmou ${uso.name}: ${resumoChat}.`
          : `✖ Mestre recusou ${uso.name}: nada aplicado.`,
        createdAt: now(), revision: room.revision,
      };
      room.chat.push(msg);
      if (room.chat.length > MAX_CHAT) room.chat.splice(0, room.chat.length - MAX_CHAT);
      const tokensAplicados = aplicados.map(({ token }) => token);
      const sheetsAplicadas = {};
      for (const token of tokensAplicados) {
        const ligada = vidaDaFicha(room, token);
        if (ligada) sheetsAplicadas[ligada.ownerId] = clone(room.sheets[ligada.ownerId]);
      }
      const primeiroToken = tokensAplicados[0] || null;
      const primeiroOwner = primeiroToken ? vidaDaFicha(room, primeiroToken)?.ownerId : null;
      return {
        resposta: { macros: macrosPara(member, room),
          macroUses: usosMacroPara(member, room),
          shop: lojaPara(member, room), macroUse: clone(uso),
          tokens: tokensAplicados.map((t) => tokenPara(member, t)),
          ...(primeiroToken ? { token: tokenPara(member, primeiroToken) } : {}),
          ...(primeiroOwner ? { sheet: sheetsAplicadas[primeiroOwner], ownerId: primeiroOwner } : {}) },
        evento: "macros",
        montar: (m) => ({
          macros: macrosPara(m, room), macroUses: usosMacroPara(m, room),
          ...(filtrarMensagem(m, room, msg) ? { message: filtrarMensagem(m, room, msg) } : {}),
          tokens: tokensAplicados.filter((t) => tokenVisivel(m, room, t)).map((t) => tokenPara(m, t)),
          ...(primeiroToken && tokenVisivel(m, room, primeiroToken)
            ? { token: tokenPara(m, primeiroToken),
                ...(primeiroOwner && podeVerFicha(m, sheetsAplicadas[primeiroOwner], primeiroOwner)
                  ? { sheet: sheetsAplicadas[primeiroOwner], ownerId: primeiroOwner } : {}) } : {}),
          history: historicoPara(m, room),
        }),
      };
    }

    case "shop.add":
    case "shop.remove":
    case "shop.buy": {
      room.shop = normalizarLoja(room.shop);
      const respostaLoja = (extra = {}, msg = null, sheet = null) => ({
        resposta: { shop: lojaPara(member, room), ...extra },
        evento: "shop",
        montar: (m) => ({
          shop: lojaPara(m, room),
          ...(msg && filtrarMensagem(m, room, msg)
            ? { message: filtrarMensagem(m, room, msg) } : {}),
          ...(sheet && (ehMestre(m) || m.id === member.id)
            ? { sheet: clone(sheet), ownerId: member.id } : {}),
          history: historicoPara(m, room),
        }),
      });
      if (type === "shop.add") { // só mestre (ACOES_MESTRE)
        if (room.shop.items.length >= 100) throw bad("Loja cheia (máx. 100 itens).");
        const bruto = isObj(payload.item) ? payload.item : payload;
        const name = str(bruto.name ?? bruto.nome, 80);
        if (!name) throw bad("Item da loja precisa de nome.");
        const price = intIn(bruto.price ?? bruto.preco, 0, 1000000);
        if (price === null) throw bad("Preço deve ser um número inteiro de 0 em diante.");
        let stock = null;
        if (bruto.stock !== undefined && bruto.stock !== null && bruto.stock !== "") {
          stock = intIn(bruto.stock ?? bruto.estoque, 0, 100000);
          if (stock === null) throw bad("Estoque deve ser um número inteiro de 0 em diante.");
        }
        const item = { id: uid(), name, price, stock,
          description: typeof (bruto.description ?? bruto.descricao) === "string"
            ? (bruto.description ?? bruto.descricao).trim().slice(0, 300) : "" };
        room.shop.items.push(item);
        return respostaLoja({ item: clone(item), itemId: item.id });
      }
      const itemId = str(payload.itemId ?? payload.id, 80);
      const item = room.shop.items.find((i) => i.id === itemId);
      if (!item) throw notFound("Item não encontrado na loja.");
      if (type === "shop.remove") { // só mestre
        room.shop.items = room.shop.items.filter((i) => i.id !== itemId);
        return respostaLoja({ itemId });
      }
      // shop.buy: espectador não compra; saldo e estoque validados antes.
      if (member.role === "espectador") {
        throw forbidden("Espectador só assiste: não compra na loja.");
      }
      if (item.stock !== null && item.stock <= 0) {
        throw new HttpError(422, `${item.name} acabou na loja.`, "sem_estoque");
      }
      const sheet = isObj(room.sheets[member.id]) ? room.sheets[member.id] : null;
      const saldo = sheet ? saldoDinheiro(sheet) : null;
      const dinheiro = saldo ? saldo.valor : 0;
      if (dinheiro < item.price) {
        throw new HttpError(422,
          saldo
            ? `Dinheiro insuficiente: ${item.name} custa ${item.price} e você tem ${dinheiro}.`
            : `Sua ficha não tem bloco de dinheiro (Dinheiro/Ouro/Moedas) para pagar ${item.price}.`,
          "sem_dinheiro");
      }
      const ficha = sheet || { ownerId: member.id, nome: member.name, blocos: [], blocks: [] };
      room.sheets[member.id] = ficha;
      const restante = item.price > 0 ? debitarDinheiro(ficha, item.price) : dinheiro;
      guardarNoInventario(ficha, item.name);
      if (item.stock !== null) item.stock -= 1;
      const venda = { id: uid(), itemId: item.id, itemName: item.name,
        price: item.price, buyerId: member.id, buyerName: member.name,
        balanceAfter: restante, createdAt: now() };
      room.shop.sales.push(venda);
      if (room.shop.sales.length > 100) {
        room.shop.sales.splice(0, room.shop.sales.length - 100);
      }
      const msg = {
        id: uid(), kind: "system", authorId: member.id, authorName: member.name,
        text: `🛒 ${member.name} comprou ${item.name} por ${item.price}.`,
        createdAt: now(), revision: room.revision,
      };
      room.chat.push(msg);
      if (room.chat.length > MAX_CHAT) room.chat.splice(0, room.chat.length - MAX_CHAT);
      registrarHistorico(room, "compra", msg.text);
      return respostaLoja(
        { item: clone(item), sale: clone(venda), balanceAfter: restante,
          sheet: clone(ficha), ownerId: member.id }, msg, ficha);
    }

    case "area.add":
    case "area.move":
    case "area.remove":
    case "area.clear": {
      room.areas ||= [];
      const respostaAreas = (extra = {}) => ({
        resposta: { areas: areasPara(member, room), ...extra },
        evento: "areas",
        montar: (m) => ({ areas: areasPara(m, room) }),
      });
      if (type === "area.clear") {
        const antes = room.areas.length;
        room.areas = mestre ? [] : room.areas.filter((a) => a.ownerId !== member.id);
        return respostaAreas({ removed: antes - room.areas.length });
      }
      const bruto = isObj(payload.area) ? payload.area : payload;
      const id = str(bruto.id ?? payload.areaId, 80) || (type === "area.add" ? uid() : null);
      if (!id) throw bad("Área precisa de id.");
      const existente = room.areas.find((a) => a.id === id) || null;
      const coordenada = (v) => {
        const n = num(v);
        return n !== null && n >= -20000 && n <= 40000 ? Math.round(n * 10) / 10 : null;
      };
      const geometria = (base = {}) => {
        const shape = semAcento(bruto.shape ?? base.shape ?? "");
        const forma = { circulo: "circle", circle: "circle", cone: "cone",
          quadrado: "square", square: "square" }[shape];
        const x = coordenada(bruto.x ?? base.x), y = coordenada(bruto.y ?? base.y);
        const x2 = coordenada(bruto.x2 ?? base.x2), y2 = coordenada(bruto.y2 ?? base.y2);
        if (!forma || [x, y, x2, y2].some((v) => v === null)) {
          throw bad("Área precisa de shape circle/cone/square e coordenadas válidas.");
        }
        const distancia = Math.hypot(x2 - x, y2 - y);
        if (distancia < 4 || distancia > 10000) throw bad("Tamanho da área inválido.");
        return { shape: forma, x, y, x2, y2 };
      };
      if (type === "area.add") {
        if (existente) throw new HttpError(409, "Já existe uma área com esse id.", "conflito");
        if (room.areas.length >= 100) throw bad("Áreas demais na mesa (máx. 100).");
        const layer = camadaDe(bruto);
        if (layer === "secreta" && !mestre) {
          throw forbidden("Só o mestre marca área na camada secreta.");
        }
        const area = {
          id, ownerId: member.id, layer,
          label: typeof bruto.label === "string" ? bruto.label.trim().slice(0, 60) || null : null,
          ...geometria(), createdAt: now(),
        };
        room.areas.push(area);
        return respostaAreas({ area: clone(area), areaId: id });
      }
      if (!existente) throw notFound("Área não encontrada.");
      if (!mestre && existente.ownerId !== member.id) {
        throw forbidden("Jogador só move/apaga a própria área.");
      }
      if (type === "area.remove") {
        room.areas = room.areas.filter((a) => a.id !== id);
        return respostaAreas({ areaId: id });
      }
      Object.assign(existente, geometria(existente));
      if (bruto.label !== undefined) {
        existente.label = typeof bruto.label === "string"
          ? bruto.label.trim().slice(0, 60) || null : null;
      }
      return respostaAreas({ area: clone(existente), areaId: id });
    }

    case "draw.add":
    case "draw.move":
    case "draw.remove":
    case "draw.clear": {
      room.drawings ||= [];
      const respostaDesenhos = (extra = {}) => ({
        resposta: { drawings: desenhosPara(member, room), ...extra },
        evento: "drawings",
        montar: (m) => ({ drawings: desenhosPara(m, room) }),
      });
      if (type === "draw.clear") {
        const antes = room.drawings.length;
        // Jogador limpa só os próprios; mestre limpa a mesa inteira.
        room.drawings = mestre ? []
          : room.drawings.filter((d) => d.ownerId !== member.id);
        return respostaDesenhos({ removed: antes - room.drawings.length });
      }
      const bruto = isObj(payload.drawing) ? payload.drawing : payload;
      const id = str(bruto.id ?? payload.drawingId, 80) ||
        (type === "draw.add" ? uid() : null);
      if (!id) throw bad("Desenho precisa de id.");
      const existente = room.drawings.find((d) => d.id === id) || null;
      if (type === "draw.add") {
        if (existente) throw new HttpError(409, "Já existe um desenho com esse id.", "conflito");
        if (room.drawings.length >= MAX_DESENHOS) {
          throw bad(`Desenhos demais na mesa (máx. ${MAX_DESENHOS}). Apaga algum antes.`);
        }
        if (room.drawings.filter((d) => d.ownerId === member.id).length >=
            MAX_DESENHOS_POR_PESSOA) {
          throw bad(`Você já tem ${MAX_DESENHOS_POR_PESSOA} desenhos/textos. Apaga algum antes.`);
        }
        const layer = camadaDe(bruto);
        if (layer === "secreta" && !mestre) {
          throw forbidden("Só o mestre desenha na camada secreta.");
        }
        // Dono forçado: ninguém desenha em nome de outra pessoa (o Alt+Z de
        // apagar recoloca o próprio desenho com o mesmo id, dono = autor).
        const desenho = normalizarDesenho({
          ...bruto, id, ownerId: member.id, ownerName: member.name, layer,
          createdAt: now(),
        });
        if (!desenho) {
          throw bad("Desenho inválido: traço com 1–600 pontos ou texto de até 80 letras, dentro do mapa.");
        }
        room.drawings.push(desenho);
        return respostaDesenhos({ drawing: clone(desenho), drawingId: id });
      }
      if (!existente) throw notFound("Desenho não encontrado.");
      if (!mestre && existente.ownerId !== member.id) {
        throw forbidden("Jogador só move/apaga o próprio desenho ou texto.");
      }
      if (type === "draw.remove") {
        room.drawings = room.drawings.filter((d) => d.id !== id);
        return respostaDesenhos({ drawingId: id });
      }
      // draw.move: só texto anda (traço se apaga e redesenha).
      if (existente.kind !== "text") throw bad("Só texto anda no mapa; traço se apaga.");
      const x = coordenadaMapa(bruto.x), y = coordenadaMapa(bruto.y);
      if (x === null || y === null) throw bad("Texto precisa de x e y válidos.");
      existente.x = x; existente.y = y;
      return respostaDesenhos({ drawing: clone(existente), drawingId: id });
    }

    case "prop.add":
    case "prop.move":
    case "prop.remove": {
      room.props = normalizarProps(room.props);
      const respostaProps = (extra = {}) => ({
        resposta: { props: propsPara(member, room), ...extra },
        evento: "props",
        montar: (m) => ({ props: propsPara(m, room) }),
      });
      const bruto = isObj(payload.prop) ? payload.prop : payload;
      const id = str(bruto.id ?? payload.propId, 80) ||
        (type === "prop.add" ? uid() : null);
      if (!id) throw bad("Prop precisa de id.");
      const existente = room.props.find((prop) => prop.id === id) || null;
      if (type === "prop.add") {
        if (existente) throw new HttpError(409, "Já existe um prop com esse id.", "conflito");
        if (room.props.length >= MAX_PROPS) {
          throw bad(`Props demais na mesa (máx. ${MAX_PROPS}). Apaga algum antes.`);
        }
        if (room.props.filter((prop) => prop.ownerId === member.id).length >=
            MAX_PROPS_POR_PESSOA) {
          throw bad(`Você já tem ${MAX_PROPS_POR_PESSOA} props na mesa. Apaga algum antes.`);
        }
        const layer = camadaDe(bruto);
        if (layer === "secreta" && !mestre) {
          throw forbidden("Só o mestre põe prop na camada secreta.");
        }
        // Dono forçado: ninguém põe prop em nome de outra pessoa (Alt+Z recoloca o próprio).
        const prop = normalizarProp({ ...bruto, id, ownerId: member.id,
          ownerName: member.name, layer, createdAt: now() });
        if (!prop) {
          throw bad("Prop inválido: tipo/estilo conhecido ou imagem PNG/JPG/WebP/SVG de até ~900 KB, tamanho 24–600.");
        }
        room.props.push(prop);
        return respostaProps({ prop: clone(prop), propId: id });
      }
      if (!existente) throw notFound("Prop não encontrado.");
      if (!mestre && existente.layer === "secreta") {
        throw forbidden("Prop da camada secreta é só do mestre.");
      }
      if (!mestre && existente.ownerId !== member.id) {
        throw forbidden("Jogador só move/apaga o próprio prop.");
      }
      if (type === "prop.remove") {
        room.props = room.props.filter((prop) => prop.id !== id);
        return respostaProps({ propId: id });
      }
      // prop.move: posição, tamanho (redimensionar), nome e camada (mestre).
      const atualizado = normalizarProp({ ...existente, ...bruto, id,
        ownerId: existente.ownerId, ownerName: existente.ownerName,
        kind: existente.kind, style: existente.style, image: existente.image,
        createdAt: existente.createdAt });
      if (!atualizado) throw bad("Prop inválido: confira posição e tamanho (24–600).");
      if (atualizado.layer === "secreta" && !mestre) {
        throw forbidden("Só o mestre põe prop na camada secreta.");
      }
      Object.assign(existente, atualizado);
      return respostaProps({ prop: clone(existente), propId: id });
    }

    case "effect.play": {
      exigirPlugin(room, "effects");
      if (member.role === "espectador") throw forbidden("Espectador só assiste.");
      const kindRaw = semAcento(payload.kind ?? payload.tipo ?? "");
      const kind = { buff: "buff", debuff: "debuff", escudo: "escudo", shield: "escudo",
        cura: "cura", heal: "cura", dano: "dano", damage: "dano" }[kindRaw];
      if (!kind) throw bad("Efeito deve ser buff, debuff, escudo, cura ou dano.");
      const token = room.tokens.find((t) => t.id === str(payload.tokenId, 80));
      if (!token) throw notFound("Token não encontrado.");
      if (!tokenVisivel(member, room, token)) throw forbidden("Esse token não está visível para você.");
      if (!mestre && token.ownerId !== member.id)
        throw forbidden("Só o dono e o mestre soltam efeito no token.");
      const amount = payload.amount === undefined ? null : intIn(payload.amount, -9999, 9999);
      if (amount === null && payload.amount !== undefined) throw bad("Valor do efeito inválido.");
      const effect = { id: uid(), kind, tokenId: token.id, x: token.x, y: token.y,
        amount, authorId: member.id, secret: token.layer === "secreta", createdAt: now() };
      return { resposta: { effect }, evento: "effect",
        montar: (m) => (effect.secret && !ehMestre(m)) || cortinaPara(m) ? null : { effect } };
    }

    case "vfx.pin.add":
    case "vfx.pin.clear":
    case "vfx.pin.remove": {
      if (type !== "vfx.pin.clear") exigirPlugin(room, "vfx");
      if (!mestre) throw forbidden("Só o mestre fixa ou remove efeitos persistentes.");
      const pins = vfxPersistentesAtivos(room);
      if (type === "vfx.pin.clear") {
        room.vfxPins = [];
        return { resposta:{ cleared:pins.length }, evento:"vfx.pins",
          montar:(m)=>pins.some((pin)=>vfxPinVisivel(m,room,pin))?{vfxPins:vfxPinsPara(m,room)}:null };
      }
      let pin;
      if (type === "vfx.pin.add") {
        const seconds = payload.seconds ?? 0;
        if (!VFX_PIN_LIFETIMES.has(seconds)) throw bad("Duração visual inválida.");
        if (pins.length >= MAX_VFX_PINS) throw bad("Máximo de 24 efeitos persistentes. Remova um antes.");
        if (payload.tokenId !== undefined && !str(payload.tokenId, 80)) throw bad("Token inválido.");
        const tokenId = str(payload.tokenId, 80) || null;
        if (tokenId && pins.filter((p) => p.tokenId === tokenId).length >= 3)
          throw bad("Máximo de três efeitos persistentes no mesmo token.");
        let lifetime = null;
        if (payload.lifetime != null) {
          lifetime = normalizarVidaVfx(payload.lifetime);
          if (!lifetime || seconds !== 0) throw bad("Escolha uma única duração para o efeito.");
          if (lifetime.kind === "turn") {
            const ini = room.initiative;
            if (!ini?.turnId || !ini.entries.some((e) => e.id === ini.turnId))
              throw bad("Inicie um turno na iniciativa antes de fixar o efeito.");
            if (lifetime.turnId !== ini.turnId || lifetime.round !== ini.round)
              throw new HttpError(409, "O turno mudou. Fixe o efeito de novo no turno atual.", "vfx_turno_alterado");
          } else {
            const token = room.tokens.find((t) => t.id === tokenId);
            if (!token || !token.conditions?.some((c) => c.id === lifetime.conditionId))
              throw bad("Vincule o efeito a uma condição ativa de um token.");
          }
        }
        const createdAt = Date.now();
        pin = normalizarVfxPins([{ ...payload, lifetime, id: uid(), createdAt,
          expiresAt: seconds ? createdAt + seconds * 1000 : null }], room.tokens, createdAt)[0];
        if (!pin) throw bad("Efeito persistente, token ou ponto no mapa inválido.");
        room.vfxPins = [...pins, pin];
      } else {
        pin = pins.find((p) => p.id === str(payload.id, 80));
        if (!pin) throw notFound("Esse efeito já saiu da cena.");
        room.vfxPins = pins.filter((p) => p.id !== pin.id);
      }
      return { resposta: { vfxPinId: pin.id }, evento: "vfx.pins",
        montar: (m) => vfxPinVisivel(m, room, pin) ? { vfxPins: vfxPinsPara(m, room) } : null };
    }

    case "vfx.play": {
      exigirPlugin(room, "vfx");
      if (member.role === "espectador") throw forbidden("Espectador só assiste.");
      const vfxId = str(payload.vfxId ?? payload.id, 60);
      if (!/^[a-z]{3,20}-[1-6]$/.test(vfxId || "")) throw bad("VFX desconhecido.");
      let x = num(payload.x), y = num(payload.y), secreto = false;
      const tokenId = str(payload.tokenId, 80);
      if (tokenId) {
        const token = room.tokens.find((t) => t.id === tokenId);
        if (!token) throw notFound("Token não encontrado.");
        if (!tokenVisivel(member, room, token)) throw forbidden("Esse token não está visível para você.");
        x = num(token.x); y = num(token.y); secreto = token.layer === "secreta";
      }
      if (x === null || y === null || x < -20000 || x > 40000 || y < -20000 || y > 40000)
        throw bad("VFX precisa de um ponto ou token válido.");
      const agoraVfx = Date.now();
      const chaveVfx = room.code + ":" + member.id;
      if (agoraVfx - (ultimoVfx.get(chaveVfx) || 0) < 350) throw bad("Calma com os efeitos :)");
      let style;
      if (payload.style !== undefined) {
        const o = payload.style;
        if (!isObj(o) || !["impacto","disparo","feixe","cone","onda","aura","barreira","varredura"].includes(o.layout) ||
            !["original","rubra","glacial","esmeralda","violeta","dourada"].includes(o.tint) ||
            !Number.isFinite(o.scale) || o.scale < .55 || o.scale > 1.8 ||
            !Number.isFinite(o.angle) || o.angle < 0 || o.angle >= 360 ||
            !Number.isFinite(o.reach) || o.reach < .8 || o.reach > 4) throw bad("Molde visual inválido.");
        style = {layout:o.layout,tint:o.tint,scale:o.scale,angle:o.angle,reach:o.reach};
      }
      let destination;
      if (payload.destination !== undefined) {
        const d = payload.destination;
        if (!style || !["disparo","feixe","cone","barreira","varredura"].includes(style.layout) ||
            !isObj(d) || !Number.isFinite(d.x) || !Number.isFinite(d.y) ||
            d.x < -20000 || d.x > 40000 || d.y < -20000 || d.y > 40000 ||
            Math.hypot(d.x - x, d.y - y) < .01) throw bad("Destino visual inválido.");
        destination = { x: d.x, y: d.y };
      }
      ultimoVfx.set(chaveVfx, agoraVfx);
      const vfx = { id: uid(), vfxId, x, y, tokenId: tokenId || null,
        authorId: member.id, authorName: member.name, secret: secreto, createdAt: now(),
        ...(style ? { style } : {}), ...(destination ? { destination } : {}) };
      return { resposta: { vfx }, evento: "vfx",
        montar: (m) => (secreto && !ehMestre(m)) || cortinaPara(m) ? null : { vfx } };
    }

    case "reaction": {
      // Reação rápida efêmera: flutua na tela de todos e some. Não grava
      // na campanha nem consome revisão (a rota trata fora da persistência).
      // Espectador também reage. Só ids/emojis da lista, nada livre.
      const PIXEL = ["feliz", "bravo", "choque", "surpreso", "cansado",
        "neutro", "desconfiado", "pensando", "apaixonado", "decepcionado"];
      const EMOJIS = ["❤️", "🔥", "😂", "😱", "👏", "🎲", "💀", "✨"];
      const bruto = typeof payload.reaction === "string" ? payload.reaction.trim() : "";
      const ehPixel = PIXEL.includes(semAcento(bruto));
      if (!ehPixel && !EMOJIS.includes(bruto)) {
        throw bad("Reação desconhecida.");
      }
      const cores = ["#a68bff", "#7fc97f", "#e6b07a", "#6ec3df", "#e0655a",
        "#f2d16b", "#e58fd0", "#8fe3c0"];
      let h = 0;
      for (const ch of String(member.id)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
      const reaction = { authorId: member.id, authorName: member.name,
        color: cores[h % cores.length],
        kind: ehPixel ? "pixel" : "emoji",
        value: ehPixel ? semAcento(bruto) : bruto, at: now() };
      return {
        resposta: { reaction },
        evento: "reaction",
        montar: () => ({ reaction }), // social: todo mundo vê, até sob cortina
      };
    }

    case "ping": {
      // Pointer efêmero: não grava na campanha nem consome revisão (a rota
      // trata "ping" fora do caminho de persistência). Só broadcast filtrado.
      const coordenada = (v) => {
        const n = num(v);
        return n !== null && n >= -20000 && n <= 40000 ? Math.round(n) : null;
      };
      const x = coordenada(payload.x), y = coordenada(payload.y);
      if (x === null || y === null) throw bad("Ping precisa de x e y válidos.");
      const layer = camadaDe(payload);
      if (layer === "secreta" && !mestre) {
        throw forbidden("Só o mestre aponta na camada secreta.");
      }
      const cores = ["#a68bff", "#7fc97f", "#e6b07a", "#6ec3df", "#e0655a",
        "#f2d16b", "#e58fd0", "#8fe3c0"];
      let h = 0;
      for (const ch of String(member.id)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
      const ping = { authorId: member.id, authorName: member.name,
        color: cores[h % cores.length], x, y, layer, at: now() };
      return {
        resposta: { ping },
        evento: "ping",
        montar: (m) => {
          if (ehMestre(m)) return { ping };
          if (room.curtain || layer === "secreta") return null; // não vaza
          return { ping };
        },
      };
    }

    default:
      throw bad(`Ação desconhecida: ${type}`);
  }
}

// --------------------------------------------------------------------- HTTP

function responderJson(res, status, obj) {
  const corpo = JSON.stringify(obj);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(corpo),
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(corpo);
}
const responderErro = (res, err) =>
  responderJson(res, err.status || 500, {
    ok: false,
    error: err.status ? err.message : "Erro interno. Tente de novo.",
    code: err.code || "erro_interno",
    ...(err.code === "persist_failed" ? { retryable: true } : {}),
  });

function lerCorpo(req, limite = MAX_BODY) {
  if (Number(req.headers["content-length"]) > limite)
    return Promise.reject(new HttpError(413, "Pedido grande demais.", "grande_demais"));
  return new Promise((resolve, reject) => {
    const partes = [];
    let tamanho = 0;
    req.on("data", (chunk) => {
      tamanho += chunk.length;
      if (tamanho > limite) {
        reject(new HttpError(413, "Pedido grande demais.", "grande_demais"));
        req.destroy();
        return;
      }
      partes.push(chunk);
    });
    req.on("end", () => {
      if (!partes.length) return resolve({});
      try {
        const dados = JSON.parse(Buffer.concat(partes).toString("utf8"));
        resolve(isObj(dados) ? dados : {});
      } catch {
        reject(bad("JSON inválido."));
      }
    });
    req.on("error", reject);
    req.on("aborted", () => reject(bad("Envio do arquivo foi interrompido.")));
  });
}

function salaOu404(code) {
  const room = rooms.get(String(code || "").toUpperCase());
  if (!room) throw notFound("Sala não encontrada. Confira o código.");
  return room;
}
function membroOu403(room, memberId) {
  const member = membro(room, memberId);
  if (!member) throw forbidden("Você não está nesta sala. Entre de novo pelo código.");
  if (member.kicked) throw forbidden("Você foi removido desta mesa.");
  return member;
}

function vagas(room) {
  if (room.slots === null || room.slots === undefined) return null;
  const jogadores = room.members.filter((m) => !m.kicked && m.role === "jogador").length;
  return Math.max(0, room.slots - jogadores);
}

async function rotaApi(req, res, url, partes) {
  if (["POST","PATCH","PUT","DELETE"].includes(req.method) && storageBlocked) {
    throw new HttpError(503, "Salvamento indisponível. Avise o responsável pelo Frontiers; nenhum dado foi substituído.", "storage_blocked");
  }
  // Community catalog does not accept room state, attached files or profile fields.
  if (partes[1] === "community" && partes.length === 3) {
    if (req.method === "POST" && ["cross-site", "same-site"].includes(req.headers["sec-fetch-site"])) throw forbidden("Abra a comunidade pelo Frontiers.");
    if (req.method === "POST" && !/^application\/json(?:\s*;|$)/i.test(String(req.headers["content-type"] || ""))) {
      throw new HttpError(415, "Envie JSON.", "community_invalid");
    }
    try {
      const body = await community.handle({
        operation: partes[2], method: req.method, account: contaDaSessao(req),
        query: url.searchParams, readBody: () => lerCorpo(req, 4096),
      });
      return responderJson(res, partes[2] === "submit" ? 201 : 200, {ok:true,...body});
    } catch (error) {
      if (String(error.code || "").startsWith("community_")) {
        throw new HttpError(error.status || 500, "Não foi possível concluir a operação na comunidade.", error.code);
      }
      throw error;
    }
  }

  // GET /api/health
  if (partes.length === 2 && partes[1] === "health" && req.method === "GET") {
    return responderJson(res, 200, {
      ok: true, service: "frontiers-vtt", version: VERSION, release: RELEASE, rooms: rooms.size,
      studioGenerationConfigured: process.env.VFX_AI_ENABLE==="1"&&Boolean(String(process.env.OPENAI_API_KEY||"").trim())&&Boolean(String(process.env.VFX_AI_ROOMS||"").trim()),
      persistence: {
        dataDir: DATA_DIR, origin: DATA_DIR_ORIGEM,
        fileExists: fs.existsSync(DATA_FILE),
        roomsLoaded, loadError, lastSavedAt, dirty, backupBeforeUpgrade,
        commitsSinceBoot: groupStore.stats().commits,
        writeProtected: storageBlocked, usingDeclaredVolume: dentroDoVolume(DATA_DIR, RAILWAY_MOUNT),
      },
    });
  }

  // Only aggregate active seats. Exclude hosts, spectators, and closed/duplicate streams.
  if (partes.length === 2 && partes[1] === "presence" && req.method === "GET") {
    const players = new Set();
    for (const [code, streams] of sseClients) {
      if (!streams.size) continue;
      const room = rooms.get(code);
      if (!room) continue;
      const ids = new Set([...streams].map((client) => client.memberId));
      for (const m of room.members) {
        if (m.role === "jogador" && !m.kicked && ids.has(m.id))
          players.add(m.profileOwnerId ? `account:${m.profileOwnerId}` : `seat:${code}:${m.id}`);
      }
    }
    return responderJson(res, 200, { ok: true, activePlayers: players.size });
  }

  // Only listed tables expose a cover. Serve bytes separately, never over SSE.
  if(partes.length===4&&partes[1]==="public-rooms"&&partes[3]==="cover"&&["GET","HEAD"].includes(req.method)){
    const room=rooms.get(partes[2].toUpperCase());
    const bytes=room?.public&&decodeCover(room.tableSetup?.cover);
    if(!bytes)throw new HttpError(404,"Capa indisponível.","missing_cover");
    res.writeHead(200,{"Content-Type":"image/jpeg","Content-Length":bytes.length,
      "Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"});
    return res.end(req.method==="HEAD"?undefined:bytes);
  }

  // GET /api/public-rooms
  if (partes.length === 2 && partes[1] === "public-rooms" && req.method === "GET") {
    const lista = [...rooms.values()]
      .filter((r) => r.public && (vagas(r) === null || vagas(r) > 0))
      .map((r) => ({
        code: r.code, name: r.name, description: r.description || "",
        slots: r.slots ?? null, vagas: vagas(r),
        members: r.members.filter((m) => !m.kicked && m.role !== "espectador").length,
        activePlayers: membrosPublicos(r).filter((m) => m.role === "jogador" && m.online).length,
        createdAt: r.createdAt,
        ...(r.tableSetup?{ setup:setupSummary(r) }:{}),
        ...(r.entryAccess?.approval?{gmApproval:true}:{}),
      }));
    return responderJson(res, 200, { ok: true, rooms: lista });
  }

  // POST /api/rooms
  if (partes.length === 2 && partes[1] === "rooms" && req.method === "POST") {
    const body = await lerCorpo(req);
    const name = str(body.name, 80) || "Mesa sem nome";
    const autorNome = str(body.memberName ?? body.authorName ?? body.hostName, 40) || "Mestre";
    const pubBruto = isObj(body.public) ? body.public : { on: body.public === true };
    const pub = {
      on: pubBruto.on === true,
      description: typeof (pubBruto.description ?? body.description) === "string"
        ? (pubBruto.description ?? body.description).trim().slice(0, 300) : "",
      slots: null,
    };
    const slotsBruto = pubBruto.slots ?? body.slots;
    if (slotsBruto !== undefined && slotsBruto !== null) {
      pub.slots = intIn(slotsBruto, 1, 100);
      if (pub.slots === null) throw bad("slots deve ser 1–100 ou null.");
    }
    const owner=contaDaSessao(req);
    const ownerId=owner?.id||null;
    const createKey=typeof body.createKey==="string"&&/^[a-z0-9-]{24,80}$/i.test(body.createKey)
      ? crypto.createHash("sha256").update(body.createKey).digest("hex"):null;
    let room,mestre,powersSeat;
    if(createKey&&pendingRoomCreates.has(createKey))await pendingRoomCreates.get(createKey);
    if(createKey){
      room=[...rooms.values()].find(r=>r.createKeyHash===createKey&&Date.now()-Date.parse(r.createdAt)<=20*60_000);
      if(room){
        mestre=room.members.find(ehMestre);
        if(!mestre||mestre.kicked||(mestre.profileOwnerId||null)!==ownerId)throw forbidden("Não deu para recuperar a criação da mesa.");
        // Recreate only the browser's seat cookie; do not duplicate the room.
        powersSeat=emitirSegredoPoder(mestre);
        await garantirPersistido();
      }
    }
    if(!room){
      if (rooms.size >= 1000) throw new HttpError(503, "Muitas mesas abertas agora.", "lotado");
      if (body.setup!==undefined&&!isObj(body.setup))throw bad("Configuração de mesa inválida.");
      if (body.setup) await cleanImagesIn(body.setup);
      const setup=setupOf(body.setup);
      if(body.setup){
        if(!SYSTEMS.includes(body.setup.system)||setup.system==="custom"&&!setup.customSystem)throw bad("Escolha ou informe um sistema para a mesa.");
        if(body.setup.cover&&!setup.cover)throw bad("Não consegui validar a capa da mesa.");
      }
      room=novaSala(name,pub);
      if(body.setup){room.tableSetup=setup;room.profileKind=kindOf(body.setup.kind);}
      if(body.gmApproval===true)room.entryAccess=accessOf({approval:true});
      if(createKey)room.createKeyHash=createKey;
      mestre = { id: uid(), name: autorNome, role: "mestre", joinedAt: now(), kicked: false };
      if(ownerId)mestre.profileOwnerId=ownerId;
      powersSeat=emitirSegredoPoder(mestre);
      room.members.push(mestre);
      rooms.set(room.code,room);
      dirty=true;
      const write=garantirPersistido();
      if(createKey)pendingRoomCreates.set(createKey,write);
      try{
        await write;
      }catch(err){
        reconciliarPoderes(room,"room.delete");rooms.delete(room.code);throw err;
      }finally{if(createKey)pendingRoomCreates.delete(createKey);}
    }
    cookiePoder(req, res, room, powersSeat);
    return responderJson(res, 201, {
      ok: true, code: room.code, hostKey: room.hostKey,
      memberId: mestre.id, role: "mestre", revision: room.revision, public: room.public,
    });
  }

  if(partes[1]==="account"&&req.method!=="GET"){
    const site=req.headers["sec-fetch-site"],origin=req.headers.origin;
    if(site==="cross-site"||site==="same-site")throw forbidden("Abra a conta pelo Frontiers.");
    if(origin){let host;try{host=new URL(origin).host;}catch{throw forbidden("Origem inválida.");}
      if(host!==req.headers.host)throw forbidden("Abra a conta pelo Frontiers.");
    }
  }
  if(partes[1]==="account"&&partes[2]==="oauth"){
    res.setHeader("Cache-Control","no-store");
    res.setHeader("Referrer-Policy","no-referrer");
    if(req.method==="GET"&&partes.length===5&&partes[4]==="callback"){
      res.statusCode=303;res.setHeader("Location",await oauth.callback(req,res,url,partes[3]));res.end();return;
    }
    if(req.method==="GET"&&partes.length===3){
      return responderJson(res,200,{ok:true,providers:oauth.available(req)});
    }
    if(req.method==="GET"&&partes.length===4&&partes[3]==="pending"){
      const p=oauth.get(req)?.rec;
      return responderJson(res,200,{ok:true,pending:p?{provider:p.provider,mode:p.mode}:null});
    }
    if(req.method!=="POST"||partes.length!==4)throw notFound("Rota de login desconhecida.");
    if(!oauth.allowedPost(req))throw forbidden("Abra o login por este endereço do Frontiers.");
    if(!["start","finish","cancel"].includes(partes[3]))throw notFound("Rota de login desconhecida.");
    if(partes[3]==="start"){
      const body=await lerCorpo(req,8192);if(!isObj(body))throw bad("Pedido de login inválido.");
      const owner=contaDaSessao(req),tok=tokenConta(req);
      let redirect;
      try{redirect=oauth.start(req,res,{provider:body.provider,mode:body.mode,returnTo:body.returnTo,
        owner:owner?.id,sessionHash:tok?hashTokenSessao(tok):null});}
      catch(e){throw bad(e.message);}
      return responderJson(res,200,{ok:true,redirect});
    }
    if(partes[3]==="cancel"){oauth.clear(res,oauth.get(req)?.k);return responderJson(res,200,{ok:true});}
    const body=await lerCorpo(req,8192);if(!isObj(body))throw bad("Pedido de login inválido.");
    const result=await perfilSerial(async()=>{
      const selected=oauth.get(req);
      if(!selected)throw bad("A confirmação expirou. Comece o login de novo.");
      const {k,rec:p}=selected,owner=contaDaSessao(req),tok=tokenConta(req);
      const matches=[...accounts.values()].filter(a=>a.oauth?.[p.provider]===p.subject);
      const existing=matches[0];
      if(matches.length>1)throw new HttpError(409,"Este vínculo precisa ser revisado antes de entrar.");
      if(p.mode==="link"){
        if(!owner||owner.id!==p.owner||!tok||hashTokenSessao(tok)!==p.sessionHash)throw forbidden("A conta mudou. Volte ao perfil e conecte de novo.");
        if(existing&&existing.id!==owner.id)throw new HttpError(409,"Este login já está conectado a outra conta do Frontiers.");
        if(owner.oauth?.[p.provider]&&owner.oauth[p.provider]!==p.subject)
          throw new HttpError(409,"Já existe um login desse tipo conectado a esta conta.");
        const before=owner.oauth;owner.oauth={...before,[p.provider]:p.subject};
        await studioPersist(()=>{owner.oauth=before;});
        oauth.clear(res,k);
        return {mode:"link"};
      }
      if(owner)throw forbidden("Saia da conta atual antes de usar outro login.");
      if(p.mode==="login"&&!existing)throw new HttpError(409,"Este login ainda não está conectado. Entre com usuário e senha para vinculá-lo, ou escolha Criar uma conta.");
      if(p.mode==="register"&&existing)throw new HttpError(409,"Já existe uma conta com esse login. Use a opção Entrar.");
      let account=existing,added=false;
      if(p.mode==="register"){
        const username=usernameValido(body.username);
        if(!username)throw bad("Escolha um usuário com 3 a 24 letras, números, pontos, hífens ou sublinhados.");
        if(accounts.has(username))throw new HttpError(409,"Esse usuário já existe. Escolha outro ou entre na sua conta.");
        if(accounts.size>=PROFILES_MAX)throw new HttpError(503,"O limite de contas foi atingido.");
        account={id:uid(),username,displayName:profileName(body.displayName,40)||username,passwordHash:null,
          oauth:{[p.provider]:p.subject},createdAt:now(),library:[]};
        accounts.set(username,account);added=true;
      }
      let session;
      try{session=await criarSessaoConta(account);}
      catch(e){if(added)accounts.delete(account.username);throw e;}
      studioAttachAccount(req,res,session.token);oauth.clear(res,k);
      return {mode:p.mode};
    });
    return responderJson(res,200,{ok:true,...result});
  }
  if(partes[1]==="account"&&partes[2]==="profile"){
    const owner=contaOu401(req);
    if(partes.length===4&&partes[3]==="social"){
      if(req.method==="GET")return responderJson(res,200,{ok:true,social:socialOps().view(owner.id)});
      if(req.method==="POST"){
        const body=await lerCorpo(req);
        if(typeof body.action!=="string"||body.action.length>28)throw bad("Ação social inválida.");
        const payload=isObj(body.payload)?body.payload:{};
        const out=await studioSerial(async()=>{
          const before=socialState, changes=new Map();
          const ops=socialOps(changes);
          const result=ops.decide(owner.id,body.action,payload);
          const next=ops.stateOf();
          const changed=JSON.stringify(next)!==JSON.stringify(before);
          if(changed||changes.size){
            socialState=next;
            const old=new Map();
            for(const [key,nextList] of changes){
              old.set(key,studioPersonal.get(key));
              studioPersonal.set(key,nextList);
            }
            await studioPersist(()=>{
              socialState=before;
              for(const [key,prior] of old){if(prior)studioPersonal.set(key,prior);else studioPersonal.delete(key);}
            });
          }
          return {result,social:socialOps().view(owner.id)};
        });
        return responderJson(res,200,{ok:true,...out});
      }
      throw notFound("Rota social inválida.");
    }
    if(partes.length===3&&req.method==="GET")return responderJson(res,200,{ok:true,profile:perfilPara(owner)});
    if(partes.length===3&&req.method==="PATCH"){
      const body=await lerCorpo(req);
      const name=profileName(body.displayName,40);if(!name)throw bad("Escolha um nome no perfil.");
      await perfilSerial(async()=>{
        const old={displayName:owner.displayName,profile:owner.profile};
        owner.displayName=name;owner.profile=normalizeProfile(body);
        await studioPersist(()=>Object.assign(owner,old));
      });
      return responderJson(res,200,{ok:true,profile:perfilPara(owner)});
    }
    if(partes.length===5&&partes[3]==="vfx"&&partes[4]==="import-guest"&&req.method==="POST"){
      const guest=guestProfile(req);
      const copied=await studioSerial(async()=>{
        const incoming=guest?studioPersonal.get(guest)||[]:[];
        if(!incoming.length)return 0;
        const key="a:"+owner.id,old=studioPersonal.get(key)||[];
        const existing=new Set(old.map(x=>x.id)),add=incoming.filter(x=>!existing.has(x.id));
        if(old.length+add.length>PERSONAL_VFX_MAX)throw new HttpError(409,"A biblioteca da conta está cheia.");
        studioPersonal.set(key,[...add,...old]);studioPersonal.delete(guest);
        await studioPersist(()=>{studioPersonal.set(guest,incoming);if(old.length)studioPersonal.set(key,old);else studioPersonal.delete(key);});
        return add.length;
      });
      return responderJson(res,200,{ok:true,copied});
    }
    if(partes.length===4&&partes[3]==="password"&&req.method==="POST"){
      const body=await lerCorpo(req),current=String(body.current||""),next=String(body.newPassword||"");
      if(current.length>128||next.length<8||next.length>128)throw bad("Informe a senha atual e uma nova de 8 a 128 caracteres.");
      limitarTentativasConta(req,owner.username);
      await perfilSerial(async()=>{
        if(!await senhaConfere(current,owner.passwordHash))throw forbidden("A senha atual não confere.");
        const previous=owner.passwordHash,keep=hashTokenSessao(tokenConta(req));
        const closed=[...sessoesConta].filter(([id,v])=>v.accountId===owner.id&&id!==keep);
        owner.passwordHash=await hashSenha(next);
        for(const [id] of closed)sessoesConta.delete(id);
        await studioPersist(()=>{owner.passwordHash=previous;for(const row of closed)sessoesConta.set(...row);});
      });
      return responderJson(res,200,{ok:true});
    }
    if(partes.length===5&&partes[3]==="vfx"&&req.method==="DELETE"){
      await studioSerial(async()=>{
        const key="a:"+owner.id,old=studioPersonal.get(key)||[];
        const next=old.filter(x=>x.id!==partes[4]);
        if(old.length===next.length)throw notFound("Efeito não encontrado.");
        if(next.length)studioPersonal.set(key,next);else studioPersonal.delete(key);
        await studioPersist(()=>studioPersonal.set(key,old));
      });
      return responderJson(res,200,{ok:true});
    }
    if(partes[3]==="rooms"&&partes.length>=5){
      const room=salaOu404(partes[4]);
      if(!profileSeat(room,owner))throw notFound("Esta mesa não está no seu perfil.");
      if(partes.length===6&&partes[5]==="favorite"&&req.method==="PATCH"){
        const body=await lerCorpo(req);
        if(typeof body.favorite!=="boolean")throw bad("Informe se quer favoritar a mesa.");
        await perfilSerial(async()=>{
          if(!profileSeat(room,owner))throw notFound("Essa mesa não está no seu perfil.");
          const old=owner.favoriteRooms||[];
          owner.favoriteRooms=body.favorite?[...new Set([room.code,...old])]:old.filter(code=>code!==room.code);
          await studioPersist(()=>{owner.favoriteRooms=old;});
        });
        return responderJson(res,200,{ok:true,profile:perfilPara(owner)});
      }
      if(partes.length===6&&partes[5]==="resume"&&req.method==="POST")
        return responderJson(res,200,await perfilSerial(()=>resumeProfileSeat(req,res,room,owner)));
      if(partes.length===5&&req.method==="PATCH"){
        const body=await lerCorpo(req);
        await perfilSerial(async()=>{
          if(!ehMestre(profileSeat(room,owner)))throw forbidden("Só o mestre pode editar a mesa.");
          const name=profileName(body.name,80);
          if(!name||!Object.hasOwn(TABLE_KINDS,body.kind))throw bad("Informe o nome e tipo da mesa.");
          const old={name:room.name,profileKind:room.profileKind,revision:room.revision};
          room.name=name;room.profileKind=body.kind;room.revision++;
          await studioPersist(()=>Object.assign(room,old));
          broadcast(room,"state",(m,c)=>estadoPara(m,room,c.powersVerified));
        });
        return responderJson(res,200,{ok:true,profile:perfilPara(owner)});
      }
      if(partes.length===6&&partes[5]==="session"&&req.method==="POST"){
        await perfilSerial(async()=>{
          const seat=profileSeat(room,owner);
          if(!ehMestre(seat))throw forbidden("Só o mestre pode registrar sessão.");
          const clients=[...(sseClients.get(room.code)||[])].filter(c=>c.powersVerified&&!c.res.destroyed);
          if(!clients.some(c=>c.memberId===seat.id))throw forbidden("Abra a mesa como mestre antes de registrar a sessão.");
          const old=room.profileSessions||[],at=Date.now();
          if(old[0]&&at-old[0].at<10*60*1000)throw new HttpError(409,"Uma sessão acabou de ser registrada para esta mesa.");
          if(old.length>=1000)throw new HttpError(409,"O histórico desta mesa atingiu o limite.");
          const attendees=[...new Set(clients.map(c=>membro(room,c.memberId)).filter(m=>m&&!m.kicked&&m.role!=="espectador").map(m=>m.id))];
          room.profileSessions=[{id:uid(),at,attendees},...old];
          await studioPersist(()=>{room.profileSessions=old;});
        });
        return responderJson(res,200,{ok:true,profile:perfilPara(owner)});
      }
    }
    throw notFound("Rota de perfil inválida.");
  }

  // /api/account/... — conta opcional da biblioteca (entrar na mesa não pede)
  if(partes[1]==="account" && req.method!=="GET" && req.headers["sec-fetch-site"]==="cross-site")throw forbidden("Abra a conta pelo Frontiers.");
  if (partes[1] === "account") {
    if (partes.length === 3 && partes[2] === "register" && req.method === "POST") {
      const body = await lerCorpo(req);
      const username = usernameValido(body.username);
      if (!username) {
        throw bad("Usuário deve ter 3–24 letras/números, ponto, hífen ou underline.");
      }
      const senha = typeof body.password === "string" ? body.password : "";
      if (senha.length < 8 || senha.length > 128) {
        throw bad("Senha deve ter de 8 a 128 caracteres.");
      }
      limitarTentativasConta(req, username);
      const pass = await hashSenha(senha);
      const {conta,sessao}=await perfilSerial(async()=>{
        if(accounts.has(username))throw new HttpError(409,"Esse usuário já existe. Entra com ele ou escolhe outro.","usuario_existe");
        if(accounts.size>=PROFILES_MAX)throw new HttpError(503,"O limite de contas foi atingido.");
        const conta={id:uid(),username,displayName:str(body.displayName??body.name,40)||username,
          passwordHash:pass,createdAt:now(),library:[]};
        accounts.set(username,conta);dirty=true;
        try{return {conta,sessao:await criarSessaoConta(conta)};}
        catch(e){accounts.delete(username);throw e;}
      });
      studioAttachAccount(req,res,sessao.token);
      return responderJson(res, 201, { ok: true, ...sessao, account: contaPublica(conta) });
    }
    if (partes.length === 3 && partes[2] === "login" && req.method === "POST") {
      const body = await lerCorpo(req);
      const username = usernameValido(body.username);
      const senha = typeof body.password === "string" ? body.password : "";
      if (!username || !senha || senha.length > 128) {
        throw new HttpError(401, "Usuário ou senha não conferem.", "login_invalido");
      }
      limitarTentativasConta(req, username);
      const conta = accounts.get(username) || null;
      // Mesmo custo com usuário inexistente: não entrega quem tem conta.
      const confere = await senhaConfere(senha, conta?.passwordHash ||
        "scrypt$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
      if (!conta || !confere) {
        throw new HttpError(401, "Usuário ou senha não conferem.", "login_invalido");
      }
      const sessao = await criarSessaoConta(conta);
      studioAttachAccount(req,res,sessao.token);
      return responderJson(res, 200, { ok: true, ...sessao, account: contaPublica(conta) });
    }
    if (partes.length === 3 && partes[2] === "logout" && req.method === "POST") {
      const token=tokenConta(req),hash=token?hashTokenSessao(token):null;
      if(hash&&sessoesConta.has(hash)){
        const old=sessoesConta.get(hash);sessoesConta.delete(hash);dirty=true;
        try{await garantirPersistido();}catch(e){sessoesConta.set(hash,old);throw e;}
      }
      studioAttachAccount(req,res,null);
      return responderJson(res, 200, { ok: true });
    }
    if (partes.length === 3 && partes[2] === "me" && req.method === "GET") {
      const conta = contaOu401(req);
      studioAttachAccount(req,res,tokenConta(req));
      return responderJson(res, 200, { ok: true, account: contaPublica(conta) });
    }
    if (partes.length === 3 && partes[2] === "library" && req.method === "POST") {
      const conta = contaOu401(req);
      const body = await lerCorpo(req);
      conta.library = normalizarBiblioteca(conta.library);
      if (conta.library.length >= MAX_BIBLIOTECA_ITENS) {
        throw new HttpError(422, `Biblioteca cheia (${MAX_BIBLIOTECA_ITENS} itens). Apaga algo antes.`,
          "biblioteca_cheia");
      }
      await cleanImagesIn(body.data);
      const item = normalizarItemBiblioteca({ ...body, id: uid(), createdAt: now() });
      if (!item) {
        throw bad("Item inválido: confira o tipo (token, mapa, música, pista ou prop) e o conteúdo.");
      }
      const bytes = conta.library.reduce(
        (soma, atual) => soma + JSON.stringify(atual).length, 0) +
        JSON.stringify(item).length;
      if (bytes > MAX_BIBLIOTECA_BYTES) {
        throw new HttpError(422, "Biblioteca cheia (24 MB). Apaga um mapa ou música grande antes.",
          "biblioteca_cheia");
      }
      conta.library.push(item);
      dirty = true;
      try { await garantirPersistido(); }
      catch (err) {
        conta.library = conta.library.filter((atual) => atual.id !== item.id);
        throw err;
      }
      return responderJson(res, 201, { ok: true, item: clone(item),
        libraryCount: conta.library.length });
    }
    if (partes.length === 4 && partes[2] === "library" && req.method === "DELETE") {
      const conta = contaOu401(req);
      conta.library = normalizarBiblioteca(conta.library);
      const antes = conta.library;
      conta.library = antes.filter((item) => item.id !== partes[3]);
      if (conta.library.length === antes.length) {
        throw notFound("Item não encontrado na sua biblioteca.");
      }
      dirty = true;
      try { await garantirPersistido(); }
      catch (err) { conta.library = antes; throw err; }
      return responderJson(res, 200, { ok: true, removed: partes[3],
        libraryCount: conta.library.length });
    }
    throw notFound("Rota de conta não encontrada.");
  }

  if (partes[1] === "rooms" && partes[3] === "portable-backup") {
    const isVersion = partes[4] === "versions" && [5,6].includes(partes.length);
    const listVersion = isVersion && partes.length === 5 && req.method === "GET";
    const saveVersion = isVersion && partes.length === 5 && req.method === "POST";
    const removeVersion = isVersion && partes.length === 6 && req.method === "DELETE";
    const original = partes.length === 4 && ["GET","POST"].includes(req.method);
    if (!(original || listVersion || saveVersion || removeVersion))
      throw new HttpError(405, "Método não permitido.", "portable_method");
    const room = salaOu404(partes[2]);
    const actor = url.searchParams.get("member");
    function authorize(){
      const member = membro(room, actor), account = contaDaSessao(req);
      if(member)requireTransferAuthority(req,room,member);
      if (!member || member.kicked || !ehMestre(member) || !sessaoPoderConfirmada(req, member) ||
          !account || member.profileOwnerId !== account.id || ["cross-site","same-site"].includes(req.headers["sec-fetch-site"]))
        throw new HttpError(403, "Abra com a conta vinculada ao lugar original de mestre.", "portable_auth");
      if (req.headers.origin) {
        let host;try { host = new URL(req.headers.origin).host; }catch { host = null; }
        if (host !== req.headers.host) throw new HttpError(403, "Abra pelo Frontiers.", "portable_auth");
      }
      return {member,account};
    }
    const {member,account} = authorize();
    exigirPlugin(room,"export");
    if (lendoBackupGrande) throw new HttpError(429, "Já há uma operação de backup. Tente de novo em instantes.", "backup_ocupado");
    lendoBackupGrande = true;
    let reserved,undo;
    try {
      if (listVersion) {
        const list = await checkpoints.values(room.code,account.id);
        authorize();
        return responderJson(res,200,{ok:true,...list});
      }
      if (removeVersion)
        return responderJson(res,200,{ok:true,...await checkpoints.remove(room.code,account.id,partes[5],authorize)});
      if (saveVersion || req.method === "GET") {
        const options=saveVersion?await lerCorpo(req,4096):null;
        if (saveVersion && (typeof options.name!=="string" ||
            ["book","ownSheet"].some(k=>Object.hasOwn(options,k)&&typeof options[k]!=="boolean"))) {
          throw new HttpError(400,"Confira o nome e as opções da versão.","checkpoint_name");
        }
        const snapshot = await roomDocuments.snapshot({code:room.code,owner:member.id,
          book:saveVersion?options.book===true:url.searchParams.get("book")==="1",
          sheet:saveVersion?options.ownSheet===true:url.searchParams.get("sheet")==="1",
          validate:authorize,capture:()=>exportarCampanha(room)});
        const body = await portableBackups.encode({snapshot,accountId:account.id,seat:member.id,
          setup:setupOf(room.tableSetup),kind:kindOf(room.profileKind)});
        authorize();
        if (saveVersion) {
          const item = await checkpoints.save({room:room.code,owner:account.id,name:options.name,payload:body,
            meta:{book:!!snapshot.rulebook,ownSheetPdf:!!snapshot.ownSheet,playerPdfsOmitted:snapshot.omitted},validate:authorize});
          return responderJson(res,201,{ok:true,item});
        }
        res.writeHead(200,{"Content-Type":"application/json; charset=utf-8","Content-Length":Buffer.byteLength(body),
          "Content-Disposition":"attachment; filename=frontiers-portable.json",
          "Cache-Control":"private, no-store, max-age=0","X-Content-Type-Options":"nosniff",
          "Cross-Origin-Resource-Policy":"same-origin","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow, noarchive"});
        // Keep the existing one-backup concurrency budget until the response
        // drains or the recipient disconnects.
        await new Promise(resolve=>{
          if (res.destroyed) return resolve();
          function done(){res.removeListener("finish",done);res.removeListener("close",done);resolve();}
          res.once("finish",done);res.once("close",done);res.end(body);
        });
        return;
      }
      if (!/^application\/json(?:\s*;|$)/i.test(String(req.headers["content-type"] || ""))) {
        throw new HttpError(415,"Envie um backup JSON.","portable_invalid");
      }
      const intent = req.headers["x-frontiers-copy-key"];
      if (typeof intent !== "string" || !/^[a-z0-9-]{24,80}$/i.test(intent)) {
        throw new HttpError(400,"Falta a confirmação de cópia.","portable_invalid");
      }
      const versionId = url.searchParams.get("version");
      if (versionId!==null && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(versionId))
        throw new HttpError(404,"Versão não encontrada.","checkpoint_unknown");
      const copyHash = digest(versionId===null?`portable-copy:${account.id}:${room.code}:${intent}`:
        `portable-version:${account.id}:${room.code}:${versionId}:${intent}`);
      let copy=[...rooms.values()].find(r=>r.portableRestore?.key===copyHash);
      if (copy) {
        req.resume();
        const returned=await perfilSerial(()=>resumeProfileSeat(req,res,copy,account));
        return responderJson(res,200,{ok:true,...returned,report:copy.portableRestore.report,recovered:true});
      }
      const raw = await lerCorpo(req,versionId===null?PORTABLE_MAX:4096);
      const saved = versionId===null?null:await checkpoints.load(room.code,account.id,versionId,authorize);
      const data = await portableBackups.decodePackage(saved?.data||raw,account.id);
      try { await cleanImagesIn(data.campaign); if(data.setup) await cleanImagesIn(data.setup); }
      catch(e) { throw new HttpError(e.status||400,e.message,e.code); }
      authorize();
      if (rooms.size + pendingPortableRoomCodes.size >= 1000) throw new HttpError(503,"Muitas mesas abertas agora.","lotado");
      copy = novaSala("Cópia da campanha",{on:false,description:"",slots:null});
      reserved=copy.code;pendingPortableRoomCodes.add(reserved);
      const keeper = {id:uid(),name:member.name,role:"mestre",joinedAt:now(),kicked:false,profileOwnerId:account.id};
      copy.members=[keeper];
      copy.tableSetup=setupOf(data.setup);copy.profileKind=kindOf(data.kind);
      // Normalization and campaign validation occur off the room map. Only a
      // cryptographically verified former owner participates in legacy remapping.
      importarCampanha(copy,keeper,data.campaign);
      if(copy.sheets[keeper.id])copy.sheets[keeper.id].ownerId=keeper.id;
      const requestedName="Cópia · "+(saved?saved.meta.name+" · ":"")+copy.name;
      copy.name=requestedName.slice(0,80);
      const report={book:!!data.book,ownSheetPdf:!!data.ownSheet,ownPdfOmitted:data.ownPdfOmitted,
        playerPdfsOmitted:data.playerPdfsOmitted,nativeSheetsOmitted:data.nativeSheetsOmitted,legacy:data.legacy,
        ...(saved?{versionName:saved.meta.name}:{})};
      copy.portableRestore={key:copyHash,report};
      const token=emitirSegredoPoder(keeper);
      undo=await roomDocuments.stagePortable({code:copy.code,owner:keeper.id,rulebook:data.book,ownSheet:data.ownSheet,validate:authorize});
      authorize();
      rooms.set(copy.code,copy);dirty=true;
      try{await garantirPersistido();}
      catch(err){rooms.delete(copy.code);throw err;}
      undo=null;
      cookiePoder(req,res,copy,token);
      return responderJson(res,201,{ok:true,code:copy.code,memberId:keeper.id,role:keeper.role,report});
    } catch(e) {
      if (undo) await undo().catch(()=>{});
      if (e instanceof HttpError) throw e;
      const safe=typeof e.code==="string"&&/^(portable|pdf|checkpoint)_/.test(e.code)?e.code:"portable_storage";
      throw new HttpError(e.status||503,"Não foi possível concluir o backup portátil.",safe);
    } finally {
      if (reserved) pendingPortableRoomCodes.delete(reserved);
      lendoBackupGrande = false;
    }
  }

  // Documents never travel in room state, SSE events or public room lists.
  if (partes[1] === "rooms" && partes[3] === "documents") {
    const requested = partes[4];
    const book = requested === "book" && partes.length === 5;
    const personal = requested === "sheet" && partes.length === 7 && partes[6] === "from-account";
    const sheet = requested === "sheet" && (partes.length === 6 || personal);
    if (!book && !sheet) throw notFound("PDF não encontrado.");
    const mode = personal ? (req.method === "GET" ? "sources" : req.method === "POST" ? "copy" : "") :
      req.method === "GET" && url.searchParams.get("meta") === "1" ? "info" :
      req.method === "GET" || req.method === "HEAD" ? "download" :
      req.method === "PUT" ? "upload" : req.method === "DELETE" ? "delete" : "";
    if (!mode) throw new HttpError(405, "Método não permitido.", "pdf_method");
    const room = salaOu404(partes[2]);
    const owner = sheet ? partes[5] : null;
    const actor = url.searchParams.get("member");
    const denied = () => new HttpError(403, "Abra a mesa com o seu lugar autenticado. Este PDF não é público.", "pdf_seat");
    function validate() {
      if (["cross-site","same-site"].includes(req.headers["sec-fetch-site"])) throw denied();
      if (req.headers.origin) {
        let host;try { host = new URL(req.headers.origin).host; }catch { throw denied(); }
        if (host !== req.headers.host) throw denied();
      }
      const member = membro(room, actor);
      if(!member)throw denied();
      requireTransferAuthority(req,room,member);
      if (member.kicked || !sessaoPoderConfirmada(req, member) ||
          (member.profileOwnerId && contaDaSessao(req)?.id !== member.profileOwnerId)) throw denied();
      const writing = mode === "upload" || mode === "delete" || mode === "copy";
      if (personal && (member.id!==owner || !member.profileOwnerId || contaDaSessao(req)?.id!==member.profileOwnerId)) throw denied();
      if (book) {
        if (member.role === "espectador" || (writing && !ehMestre(member))) throw denied();
      } else {
        const target = membro(room, owner);
        if (!target || target.kicked || target.role === "espectador" ||
            member.role === "espectador" || (member.id !== target.id && (writing || !ehMestre(member)))) throw denied();
      }
    }
    validate();
    try {
      if (mode === "sources") {
        const account = contaDaSessao(req);
        const page = Math.min(50,Math.max(0,Math.trunc(Number(url.searchParams.get("page")))||0));
        const linked = perfilPara(account).rooms.filter(r=>r.code!==room.code && r.role!=="espectador");
        const sources = [];
        // Bounded per visit; list only PDFs actually present on a linked,
        // current seat of this account, never other room member metadata.
        for (const candidate of linked.slice(page*24,page*24+24)) {
          const from = rooms.get(candidate.code);
          const seat = from && profileSeat(from,account);
          if (!seat || seat.role === "espectador") continue;
          const pdf = await roomDocuments.handle({mode:"info",code:candidate.code,owner:seat.id});
          if (pdf.available) sources.push({code:candidate.code,name:candidate.name,updatedAt:pdf.updatedAt});
        }
        validate();
        return responderJson(res,200,{ok:true,sources,hasNext:linked.length>page*24+24});
      }
      if (mode === "copy") {
        if (!/^application\/json(?:\s*;|$)/i.test(String(req.headers["content-type"]||"")))
          throw new HttpError(415,"Envie JSON.","pdf_source");
        const body=await lerCorpo(req,4096);
        if (typeof body.source!=="string"||!/^[A-Z0-9]{6}$/.test(body.source)||body.source===room.code ||
            !Object.hasOwn(body,"expected") || (body.expected!==null &&
            (!isObj(body.expected)||!Number.isInteger(body.expected.size)||typeof body.expected.updatedAt!=="string"||
             !Number.isFinite(Date.parse(body.expected.updatedAt)))))
          throw new HttpError(400,"Confira a mesa de origem e o PDF de destino.","pdf_source");
        validate();
        const account=contaDaSessao(req),from=rooms.get(body.source);
        const sourceSeat=from && profileSeat(from,account);
        function validateBoth(){
          validate();
          if (!sourceSeat || sourceSeat.role==="espectador" || profileSeat(from,account)!==sourceSeat)
            throw new HttpError(404,"O PDF da mesa de origem não está disponível para esta conta.","pdf_source");
        }
        validateBoth();
        const copy=await roomDocuments.copyPersonal({code:room.code,owner,source:from.code,sourceOwner:sourceSeat.id,
          expected:body.expected,validate:validateBoth});
        return responderJson(res,200,{ok:true,...copy});
      }
      const result = await roomDocuments.handle({req,res,mode,code:room.code,owner,validate});
      if (mode === "download") return;
      return responderJson(res,200,{ok:true,...result});
    } catch (err) {
      if (err instanceof HttpError) throw err;
      const code = typeof err.code === "string" && err.code.startsWith("pdf_") ? err.code : "pdf_storage";
      throw new HttpError(err.status || 503, "Não foi possível concluir a operação no PDF.", code);
    }
  }

  // /api/rooms/:code/...
  if (partes.length === 4 && partes[1] === "rooms") {
    const room = salaOu404(partes[2]);
    const acao = partes[3];
    if(req.method!=="GET"&&req.method!=="HEAD"){
      if(["cross-site","same-site"].includes(req.headers["sec-fetch-site"]))throw forbidden("Abra pelo Frontiers.");
      if(req.headers.origin){let host;try{host=new URL(req.headers.origin).host;}catch{}
        if(host!==req.headers.host)throw forbidden("Abra pelo Frontiers.");}
    }

    if(acao==="gm-transfer"&&req.method==="POST"){
      if(["cross-site","same-site"].includes(req.headers["sec-fetch-site"]))throw forbidden("Abra pelo Frontiers.");
      if(req.headers.origin){
        let origin;try{origin=new URL(req.headers.origin).host;}catch{}
        if(origin!==req.headers.host)throw forbidden("Abra pelo Frontiers.");
      }
      const body=await lerCorpo(req,4096);
      const owner=contaDaSessao(req),actor=membro(room,body.memberId);
      const denied=()=>new HttpError(403,"Use o lugar autenticado mais recente da sua conta nesta mesa.","gm_transfer_seat");
      const changed=()=>new HttpError(409,"A proposta expirou ou os participantes precisam reconectar.","gm_transfer_changed");
      const active=m=>Boolean(m?.profileOwnerId&&m.powersSeatHash&&[...(sseClients.get(room.code)||[])]
        .some(c=>{
          const session=c.studioSession?sessoesConta.get(c.studioSession):null;
          return c.memberId===m.id&&c.latestSeatDigest===m.powersSeatHash&&!c.res.destroyed&&
            c.authorityOwner===m.profileOwnerId&&session?.accountId===m.profileOwnerId&&session.expiresAt>Date.now();
        }));
      const check=()=>{
        if(!actor||actor.kicked||!owner||owner.id!==actor.profileOwnerId||!newestSeatDigest(req,actor))throw denied();
        requireTransferAuthority(req,room,actor);
      };
      const candidates=()=>room.members.filter(m=>m.role==="jogador"&&!m.kicked&&m.id!==actor.id&&
        m.profileOwnerId!==actor.profileOwnerId&&active(m));
      const uniqueGM=()=>room.members.filter(m=>!m.kicked&&ehMestre(m)).length===1;
      const summary=()=>{
        const p=readOffer(room),own=p&&(p.from===actor.id||p.to===actor.id);
        return {ok:true,
          canPropose:ehMestre(actor)&&uniqueGM()&&active(actor),
          candidates:ehMestre(actor)?candidates().map(m=>({id:m.id,name:m.name})):[],
          offer:own?{id:p.id,from:membro(room,p.from)?.name||"",to:membro(room,p.to)?.name||"",
            incoming:p.to===actor.id,expiresAt:p.expiresAt}:null};
      };
      check();
      if(body.cmd==="read")return responderJson(res,200,summary());
      const outcome=await perfilSerial(async()=>{
        check();
        const current=readOffer(room);
        if(body.cmd==="propose"){
          if(body.confirm!==true||!ehMestre(actor)||!uniqueGM()||!active(actor))throw denied();
          if(current)throw new HttpError(409,"Já há uma proposta de mestria aguardando.","gm_transfer_pending");
          const target=candidates().find(m=>m.id===body.targetId);
          if(!target)throw changed();
          proposeTransfer(room,actor,target);
          return summary();
        }
        if(!current||current.id!==body.id||![current.from,current.to].includes(actor.id))throw changed();
        if(body.cmd==="cancel"){clearTransfer(room);return summary();}
        if(body.cmd!=="accept"||body.confirm!==true||current.to!==actor.id||current.toOwner!==owner.id)throw denied();
        const from=membro(room,current.from);
        if(!from||from.kicked||!ehMestre(from)||!uniqueGM()||from.profileOwnerId!==current.fromOwner||
          actor.role!=="jogador"||from.profileOwnerId===actor.profileOwnerId||!active(from)||!active(actor))
          throw changed();
        const prev={hostKey:room.hostKey,revision:room.revision,hadAuthority:Object.hasOwn(room,"gmAuthority"),authority:room.gmAuthority};
        lockTransfer(room);
        try{
          from.role="jogador";actor.role="mestre";
          room.hostKey=crypto.randomBytes(32).toString("base64url");
          room.gmAuthority={seat:actor.id,account:owner.id,at:Date.now()};
          room.revision++;
          await studioPersist(()=>{
            from.role="mestre";actor.role="jogador";room.hostKey=prev.hostKey;room.revision=prev.revision;
            if(prev.hadAuthority)room.gmAuthority=prev.authority;else delete room.gmAuthority;
          });
          clearTransfer(room);
        }finally{unlockTransfer(room);}
        broadcast(room,"state",(m,c)=>estadoPara(m,room,c.powersVerified));
        return {ok:true,accepted:true};
      });
      return responderJson(res,200,outcome);
    }

    if(acao==="restore-seat"&&req.method==="POST"){
      if(room.gmAuthority||transferBusy(room))throw new HttpError(403,"Recupere a mestria com sua conta vinculada, em Meu perfil.","gm_authority");
      if(["cross-site","same-site"].includes(req.headers["sec-fetch-site"]))throw forbidden("Abra pelo Frontiers.");
      const body=await lerCorpo(req),m=membro(room,str(body.memberId,80)),secret=String(body.hostKey||"");
      if(!m||m.kicked||!ehMestre(m)||secret.length!==room.hostKey.length||
         !crypto.timingSafeEqual(Buffer.from(digest(secret),"hex"),Buffer.from(digest(room.hostKey),"hex")))throw forbidden("Não consegui confirmar o lugar original do mestre.");
      await perfilSerial(async()=>{
        if(room.gmAuthority||transferBusy(room)||!ehMestre(m)||m.kicked)throw forbidden("Recupere seu lugar pelo perfil.");
        const before=m.powersSeatHash,history=m.powersSeatHashes;
        const token=emitirSegredoPoder(m);
        await studioPersist(()=>{m.powersSeatHash=before;m.powersSeatHashes=history;});
        cookiePoder(req,res,room,token);
      });
      return responderJson(res,200,{ok:true});
    }

    if(acao==="access"&&req.method==="POST"){
      if(["cross-site","same-site"].includes(req.headers["sec-fetch-site"]))throw forbidden("Abra pelo Frontiers.");
      const body=await lerCorpo(req,190*1024);
      const member=membroOu403(room,body.memberId);
      const check=()=>{
        requireTransferAuthority(req,room,member);
        if(!ehMestre(member)||member.kicked||!sessaoPoderConfirmada(req,member)||
           (member.profileOwnerId&&contaDaSessao(req)?.id!==member.profileOwnerId))
          throw new HttpError(403,"Abra a mesa no lugar autenticado do mestre.","access_seat");
      };
      const payload=()=>{
        const summary=setupSummary(room);
        return {ok:true,entry:accessSummary(room),pending:pendingRequests(room),room:{
          name:room.name,description:room.description||"",listed:room.public===true,setup:summary,
          cover:room.tableSetup?.cover||null,slots:room.slots??null
        }};
      };
      check();
      if(body.cmd==="read")return responderJson(res,200,body.pendingOnly===true?{ok:true,entry:accessSummary(room),pending:pendingRequests(room)}:payload());
      if(["approve","deny"].includes(body.cmd)){
        if(!decideRequest(room,body.id,body.cmd==="approve"))throw new HttpError(409,"Pedido expirado ou já resolvido.","wait_changed");
        return responderJson(res,200,payload());
      }
      const result=await perfilSerial(async()=>{
        check();
        const prev={entryAccess:room.entryAccess,public:room.public,revision:room.revision,
          name:room.name,description:room.description,profileKind:room.profileKind,tableSetup:room.tableSetup,slots:room.slots};
        let token=null,clearPending=false;
        if(body.cmd==="save"){
          if(typeof body.approval!=="boolean"||typeof body.listed!=="boolean")throw bad("Informe as opções de entrada.");
          const name=str(body.name,80),draft=body.setup;
          if(!name||!isObj(draft)||!SYSTEMS.includes(draft.system)||!Object.hasOwn(TABLE_KINDS,draft.kind))
            throw bad("Confira o nome, tipo e sistema da mesa.");
          if(draft.cover!==undefined) await cleanImagesIn(draft,{existing:[room.tableSetup?.cover]});
          const metadata=setupOf({...draft,cover:draft.cover===undefined?room.tableSetup?.cover:draft.cover});
          if(metadata.system==="custom"&&!metadata.customSystem)throw bad("Informe o nome do sistema próprio.");
          if(draft.cover&&!metadata.cover)throw bad("Não consegui validar a capa.");
          if(body.listed&&room.entryAccess?.digest)throw bad("Para listar, reative a entrada por código.");
          if(body.listed&&!room.public&&body.confirmListed!==true)throw bad("Confirme que quer publicar esta mesa.");
          let slots=room.slots;
          if(body.slots!==undefined){slots=body.slots===null?null:intIn(body.slots,1,100);if(body.slots!==null&&slots===null)throw bad("Vagas precisa estar entre 1 e 100.");}
          room.name=name;room.profileKind=draft.kind;room.tableSetup=metadata;room.slots=slots;
          room.description=str(body.description,300)||"";
          room.public=body.listed;room.entryAccess={...accessOf(room.entryAccess),approval:body.approval};
          clearPending=prev.entryAccess?.approval===true&&!body.approval;
        }else if(body.cmd==="rotate"){
          if(body.confirm!==true)throw bad("Confirme que quer substituir o convite.");
          token=rotateInvite(room,body.hours);
          if(!token)throw bad("Escolha a duração do convite.");
          clearPending=true;
        }else if(body.cmd==="enableCode"){
          if(body.confirm!==true)throw bad("Confirme que quer reativar o código.");
          room.entryAccess=accessOf({approval:room.entryAccess?.approval});clearPending=true;
        }else throw bad("Ação de acesso inválida.");
        room.revision++;
        await studioPersist(()=>Object.assign(room,prev));
        if(clearPending)discardRequests(room);
        if(privateSeatRequired(room))for(const c of sseClients.get(room.code)||[])if(!c.powersVerified)c.res.end();
        broadcast(room,"state",(m,c)=>estadoPara(m,room,c.powersVerified));
        return {...payload(),...(token?{invite:token}:{})};
      });
      return responderJson(res,200,result);
    }

    if(acao==="access-wait"&&req.method==="POST"){
      const body=await lerCorpo(req,4096);
      const ownerId=contaDaSessao(req)?.id||null;
      const r=getRequest(room,body.waitToken,ownerId);
      if(body.cancel===true){cancelRequest(room,body.waitToken,ownerId);return responderJson(res,200,{ok:true,status:"cancelled"});}
      return responderJson(res,200,{ok:true,status:r?.claiming?"pending":r?.status||"expired"});
    }

    if (acao === "join" && req.method === "POST") {
      const body = await lerCorpo(req);
      if(transferBusy(room))throw new HttpError(409,"O papel de mestre está sendo transferido.","gm_transfer_busy");
      const owner=contaDaSessao(req);
      const seat=owner?profileSeat(room,owner):null;
      if(seat){
        const resumed=await perfilSerial(()=>resumeProfileSeat(req,res,room,owner));
        return responderJson(res,200,resumed);
      }
      if(owner&&room.members.some(x=>x.profileOwnerId===owner.id&&x.kicked))throw forbidden("Você foi removido desta mesa.");
      const proof=body.waitToken?getRequest(room,body.waitToken,owner?.id||null):null;
      if(body.waitToken&&!proof)throw new HttpError(403,"O pedido de entrada expirou.","wait_expired");
      if(proof&&proof.status!=="approved")throw new HttpError(403,"Seu pedido ainda não foi aprovado.","wait_pending");
      if(proof?.claiming)throw new HttpError(409,"Entrada sendo confirmada.","wait_claiming");
      if(proof?.claimed){
        const existing=membroOu403(room,proof.claimed);
        // Rotating the cookie on receipt does not create a second seat.
        const token=emitirSegredoPoder(existing);
        await garantirPersistido();
        cookiePoder(req,res,room,token);
        return responderJson(res,200,{ok:true,code:room.code,memberId:existing.id,role:existing.role,revision:room.revision});
      }
      const name = proof?.name||str(body.name,40);
      if (!name) throw bad("Informe seu nome para entrar.");
      // Expulso não volta: sem login, o bloqueio é pelo memberId e pelo nome.
      if (room.members.some((m) => m.kicked &&
          semAcento(m.name) === semAcento(name))) {
        throw forbidden("Você foi removido desta mesa.");
      }
      const querEspectador = proof?proof.spectator:body.spectator === true || semAcento(body.role) === "espectador";
      const role = querEspectador ? "espectador"
        : !proof&&!room.gmAuthority&&body.hostKey && body.hostKey === room.hostKey ? "mestre" : "jogador";
      if(role!=="mestre"&&!proof){
        if(!isInvited(room,body.invite))throw new HttpError(403,"Este convite não está mais válido. Peça o link atual ao mestre.","invite_invalid");
        if(room.entryAccess?.approval){
          const waitToken=newRequest(room,{name,spectator:querEspectador,ownerId:owner?.id||null});
          if(!waitToken)throw new HttpError(429,"Há muitos pedidos de entrada aguardando.","wait_full");
          return responderJson(res,202,{ok:true,waiting:true,waitToken});
        }
      }
      if (room.members.filter((m) => !m.kicked).length >= MAX_MEMBERS) {
        throw new HttpError(409, "Mesa cheia.", "lotado");
      }
      if (role === "jogador" && room.slots !== null && room.slots !== undefined &&
          vagas(room) === 0) {
        throw new HttpError(409, "Sem vagas de jogador nesta mesa.", "sem_vagas");
      }
      const member = { id: uid(), name, role, joinedAt: now(), kicked: false };
      if(owner)member.profileOwnerId=owner.id;
      const powersSeat = emitirSegredoPoder(member);
      room.members.push(member);
      if(proof)proof.claiming=true;
      room.revision += 1;
      dirty = true;
      try {
        await garantirPersistido();
        if(proof)proof.claimed=member.id;
      } catch (err) {
        room.members = room.members.filter((m) => m.id !== member.id);
        room.revision -= 1;
        throw err;
      }finally{if(proof)proof.claiming=false;}
      avisarPresenca(room);
      cookiePoder(req, res, room, powersSeat);
      return responderJson(res, 200, {
        ok: true, code: room.code, memberId: member.id, role, revision: room.revision,
      });
    }

    if (acao === "state" && req.method === "GET") {
      const member = membroOu403(room, url.searchParams.get("member") || url.searchParams.get("memberId"));
      if(!sessaoPoderConfirmada(req,member))throw new HttpError(403,"Confirme seu lugar nesta mesa.","access_seat");
      requireTransferAuthority(req,room,member);
      const state = estadoPara(member, room, sessaoPoderConfirmada(req, member));
      if (url.searchParams.get("format") === "compact") return responderJson(res, 200, { ok: true, state });
      // Estado no topo e também em .state, para o cliente ler do jeito que preferir.
      return responderJson(res, 200, { ok: true, ...state, state });
    }

    if (acao === "events" && req.method === "GET") {
      const member = membroOu403(room, url.searchParams.get("member") || url.searchParams.get("memberId"));
      requireTransferAuthority(req,room,member);
      const powersVerified = sessaoPoderConfirmada(req, member);
      if(!powersVerified)throw new HttpError(403,"Confirme seu lugar nesta mesa.","access_seat");
      const guest = powersVerified ? ensureStudioGuest(req,res) : null;
      const client = { res, memberId: member.id, powersVerified, studioGuest:guest,
        seatDigest:digest(cookieValue(req,"fvtt_powers")),
        authorityOwner:contaDaSessao(req)?.id||null,latestSeatDigest:newestSeatDigest(req,member),
        studioSession: powersVerified ? studioSessionHash(req) : null };
      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
        "X-Content-Type-Options": "nosniff",
      });
      if (!sseClients.has(room.code)) sseClients.set(room.code, new Set());
      const ativos = sseClients.get(room.code);
      const primeiraConexao = ![...ativos].some((c) => c.memberId === member.id);
      ativos.add(client);
      // Primeiro evento: estado completo já filtrado para esta pessoa.
      // Estado completo direto no topo (embrulho {state:{...}} fazia o
      // cliente sobrescrever o estado bom e token/chat/diário sumirem).
      enviarSse(client, "state", estadoPara(member, room, client.powersVerified));
      if (primeiraConexao) avisarPresenca(room);
      const heartbeat = setInterval(() => {
        if(member.kicked||!authorityStreamValid(room,member,client)){res.end();return;}
        try { res.write(": ping\n\n"); } catch { /* fecha no close */ }
      }, 25000);
      req.on("close", () => {
        clearInterval(heartbeat);
        if (ativos.delete(client) && ![...ativos].some((c) => c.memberId === member.id)) {
          avisarPresenca(room);
        }
      });
      return;
    }

    if (acao === "action" && req.method === "POST") {
      let body, autorBackup = null;
      if (url.searchParams.get("backup") === "1") {
        autorBackup = membroOu403(room, str(req.headers["x-frontiers-member"], 80));
        exigirMestreBackup(req, autorBackup);
        exigirPlugin(room, "export");
        if (lendoBackupGrande) throw new HttpError(429, "Já tem um backup sendo enviado. Tente novamente.", "backup_ocupado");
        lendoBackupGrande = true;
        try { body = await lerCorpo(req, MAX_BACKUP + 65536); }
        finally { lendoBackupGrande = false; }
        if (body.type !== "campaign.import" || body.memberId !== autorBackup.id) throw bad("Envio reservado à importação.");
      } else body = await lerCorpo(req);

      const member = membroOu403(room, body.memberId || body.member);
      requireTransferAuthority(req,room,member);
      if(!sessaoPoderConfirmada(req,member))throw new HttpError(403,"Confirme seu lugar nesta mesa.","access_seat");
      const type = str(body.type, 40);
      if (!type) throw bad("Ação sem type.");
      const payload = isObj(body.payload) ? body.payload : {};
      const clientId = typeof body.clientId === "string" && body.clientId
        ? body.clientId.slice(0, 120) : null;

      if (type === "campaign.export" || type === "campaign.import") {
        exigirMestreBackup(req, member);
        exigirPlugin(room, "export");
        if (type === "campaign.export") {
          const campaign = exportarCampanha(room);
          if (tamanhoCena(campaign) > MAX_BACKUP) throw bad("O backup passa de 72 MiB. Use imagens ou áudios menores.");
          // Só leitura: nunca copie o arquivo inteiro no histórico/idempotência.
          return responderJson(res, 200, { ok: true, campaign });
        }
      }
      if (type==="profile.link") {
        if(req.headers["sec-fetch-site"]==="cross-site"||!sessaoPoderConfirmada(req,member))throw forbidden("Abra a mesa com sua sessão original para vincular.");
        const owner=contaOu401(req);
        await perfilSerial(async()=>{
          if(member.kicked||member.profileOwnerId&&member.profileOwnerId!==owner.id)throw forbidden("Este lugar já pertence a outra conta.");
          const existing=profileSeat(room,owner);
          if(existing&&existing!==member)throw new HttpError(409,"Sua conta já tem um lugar nesta mesa. Volte pela lista do Perfil.");
          if(!member.profileOwnerId){
            member.profileOwnerId=owner.id;
            await studioPersist(()=>{delete member.profileOwnerId;});
          }
        });
        return responderJson(res,200,{ok:true});
      }
      if (type.startsWith("studio.library.")) {
        exigirPlugin(room,"vfx");
        exigirPlugin(room,"vfxstudio");
        if (req.headers["sec-fetch-site"] === "cross-site" || !sessaoPoderConfirmada(req,member)) throw forbidden("Entre de novo para acessar a biblioteca.");
        return responderJson(res,200,{ok:true,type,...await studioLibraryAction(req,res,room,member,type,payload)});
      }
      if (type === "studio.availability" || type === "studio.generate" || type === "studio.create") {
        exigirPlugin(room, "vfx");
        exigirPlugin(room, "vfxstudio");
        const master = ehMestre(member);
        if (member.role === "espectador" || (!master && room.curtain)) throw forbidden("Estúdio indisponível nesta cena.");
        const verified = sessaoPoderConfirmada(req, member);
        const capability = studioAvailability(room.code);
        if (type === "studio.availability") {
          return responderJson(res, 200, {ok:true, type, verified, localAvailable:verified, available:verified && capability.available && (master || capability.players)});
        }
        if (!verified) throw forbidden("Entre de novo na mesa pra confirmar sua sessão.");
        if (req.headers["sec-fetch-site"] === "cross-site") throw forbidden("Abra o Estúdio pela mesa.");
        if (Object.keys(payload).length!==1 || typeof payload.idea !== "string") throw bad("Envie somente a descrição do efeito.");
        if ((room.studioLibrary?.length||0)>=ROOM_VFX_MAX) throw new HttpError(409,"Biblioteca da mesa cheia. O mestre precisa remover um efeito antes de gerar outro.");
        if(payload.idea.trim().length<5||payload.idea.length>900)throw bad("Descreva o efeito em 5 a 900 caracteres.");
        const local=type==="studio.create";
        if(local){
          let rates=localVfxBudget.get(room);
          if(!rates){rates=new Map();localVfxBudget.set(room,rates);}
          const at=Date.now(),memberRates=(rates.get(member.id)||[]).filter(t=>at-t<60000);
          if(memberRates.length>=5)throw new HttpError(429,"Você acabou de criar vários efeitos. Tente daqui a um minuto.");
          rates.set(member.id,[...memberRates,at]);
        }
        try {
          const recipe = local?createVfxLocally(payload.idea):await generateStudio(payload.idea,{room:room.code,actor:member.id,master});
          const entry = await studioSerial(()=>studioSaveRoom(room,recipe));
          return responderJson(res, 200, {ok:true,type,recipe,entry,local});
        } catch (e) {
          throw new HttpError(e.status || 502, e.message || "Não consegui criar o efeito.", e.code==="studio_needs_details"?"studio_needs_details":local?"studio_local":"studio_ia");
        }
      }
      if (type === "powers.play" || type === "powers.stop") {
        if (!sessaoPoderConfirmada(req, member))
          throw new HttpError(403, "Esta sessão não está verificada para compartilhar poderes. Você pode usar a prévia local ou entrar novamente com seu navegador.", "poderes_sessao_ausente");
        if (type === "powers.play") validarEpocaDoTabuleiro(room, body);
        const result = acaoPoder(room, member, type, payload);
        return responderJson(res, 200, { ok: true, type, ...result });
      }

      if (type === "combat.undo.peek" || type === "combat.undo") {
        if (!ehMestre(member) || !sessaoPoderConfirmada(req, member) || ["cross-site","same-site"].includes(req.headers["sec-fetch-site"]))
          throw forbidden("Abra no navegador original do mestre para desfazer combate.");
        if (type === "combat.undo.peek") return responderJson(res, 200, { ok:true, receipt:resumoUndoCombate(room) });
      }

      // The preparation preview is private and read-only. A known member ID alone is not proof.
      if (type === "scene.preview" || type === "scene.duplicate" || type === "scene.demo" || type === "atlas.note.save" || type === "atlas.note.remove") {
        if (!ehMestre(member) || !sessaoPoderConfirmada(req, member) ||
            ["cross-site","same-site"].includes(req.headers["sec-fetch-site"]) ||
            (member.profileOwnerId && contaDaSessao(req)?.id !== member.profileOwnerId))
          throw forbidden("Abra a mesa no lugar original de mestre para preparar cenas.");
        if (type === "scene.preview") {
          const scene = listaCenas(room).find(s => s.id === payload.id);
          if (!scene) throw notFound("Cena não encontrada.");
          const data = scene.board.map?.image;
          const match = typeof data === "string" && data.length <= 2 * 1024 * 1024 &&
            data.match(/^data:(image\/(?:webp|png|jpeg));base64,([A-Za-z0-9+/]+={0,2})$/);
          const preview = match && tipoRaster(Buffer.from(match[2].slice(0,16),"base64")) === match[1] ? data : null;
          const summary = listaCenasProntas(room).scenes.find(s => s.id === scene.id);
          return responderJson(res, 200, { ok:true, type, scene:{...summary, preview} });
        }
      }

      if ((type === "initiative.group" || type === "initiative.ungroup") &&
          (!ehMestre(member) || !sessaoPoderConfirmada(req,member) || ["cross-site","same-site"].includes(req.headers["sec-fetch-site"])))
        throw forbidden("Abra a sessão original do mestre para gerenciar grupos.");

      // Idempotência: mesmo clientId não aplica duas vezes (nem após reiniciar).
      if (type === "master.clue.share" || type === "master.session.plan" || type === "master.recap.save" || type === "bestiary.spawnBatch" || type === "vfx.pin.clear") {
        if (!ehMestre(member) || !sessaoPoderConfirmada(req,member) ||
            ["cross-site","same-site"].includes(req.headers["sec-fetch-site"]) ||
            (member.profileOwnerId && contaDaSessao(req)?.id !== member.profileOwnerId))
          throw forbidden("Abra a mesa com seu lugar autenticado de mestre para fazer essa alteração.");
      }

      const chave = clientId ? `${member.id}:${clientId}` : null;
      if (chave && room.processed[chave]) {
        if (dirty) await garantirPersistido();
        return responderJson(res, 200, {
          ok: true, duplicate: true, type, ...clone(room.processed[chave]),
        });
      }

      // Ping é efêmero: broadcast filtrado, sem revisão, sem persistir,
      // sem idempotência. Espectador também pode apontar (não altera a mesa).
      if (type === "reaction") {
        const resultadoReacao = aplicarAcao(room, member, type, payload);
        const agora = Date.now();
        const chaveReacao = `${room.code}:${member.id}`;
        if (agora - (ultimaReacao.get(chaveReacao) || 0) < 600) {
          return responderJson(res, 200, { ok: true, type, ignored: true });
        }
        ultimaReacao.set(chaveReacao, agora);
        broadcast(room, resultadoReacao.evento, resultadoReacao.montar);
        return responderJson(res, 200, { ok: true, type, ...resultadoReacao.resposta });
      }
      if (type === "vfx.play" || type === "effect.play" || type === "presence.typing" || type === "camera.share") {
        const resultadoVfx = aplicarAcao(room, member, type, payload); // efêmero, sem revisão
        broadcast(room, resultadoVfx.evento, resultadoVfx.montar);
        return responderJson(res, 200, { ok: true, type, ...resultadoVfx.resposta });
      }
      if (type === "ping") {
        const resultadoPing = aplicarAcao(room, member, type, payload); // valida antes
        const agora = Date.now();
        const chavePing = `${room.code}:${member.id}`;
        if (agora - (ultimoPing.get(chavePing) || 0) < 200) {
          return responderJson(res, 200, { ok: true, type, ignored: true });
        }
        ultimoPing.set(chavePing, agora);
        broadcast(room, resultadoPing.evento, resultadoPing.montar);
        return responderJson(res, 200, { ok: true, type, ...resultadoPing.resposta });
      }

      if (member.role === "espectador") {
        throw forbidden("Espectador só assiste: não pode agir na mesa.");
      }
      if (ACOES_MESTRE.has(type) && !ehMestre(member)) {
        throw forbidden("Só o mestre faz isso nesta mesa.");
      }

      // Validate all client image entry routes before applying changes; legacy disk data is not modified on load.
      if (["map.set","scene.importMap","token.add","token.move","prop.add","handout.add","bestiary.add",
           "bestiary.spawnBatch","worldmap.set","worldmap.region.add","campaign.import","sheet.save"].includes(type)) {
        const portrait=room.sheets?.[member.id]?.retrato;
        const existing=type==="sheet.save"?[portrait?.imagem,portrait?.origem]:type==="map.set"?[room.map?.image]:[];
        const maxLength=type==="scene.importMap"?LIMITE_IMAGEM_DATA: /^(token\.|prop\.|bestiary\.)/.test(type)?900000: type==="handout.add"?6*1024*1024: type.startsWith("worldmap.")?4000000: type==="sheet.save"?900000: undefined;
        await cleanImagesIn(payload,{existing,strictMap:type==="scene.importMap",maxLength});
        // Image decode yields to the event loop; revalidate the authenticated actor, role and room epoch.
        if(member.kicked||!sessaoPoderConfirmada(req,member))throw new HttpError(403,"Confirme seu lugar nesta mesa.","access_seat");
        requireTransferAuthority(req,room,member);
        if(ACOES_MESTRE.has(type)&&!ehMestre(member))throw forbidden("Só o mestre faz isso nesta mesa.");
      }
      const tabuleiroAntes = room.boardEpoch ?? null;
      const acaoDeTabuleiro = ACAO_DE_TABULEIRO.test(type);
      if (acaoDeTabuleiro) validarEpocaDoTabuleiro(room, body);

      // Snapshot only the visibility of previous anchors; don't notify players
      // about removal of private or hidden markers.
      const vinculadosAntes = (room.vfxPins || []).filter((p) => p.lifetime).map((p) => ({
        id: p.id, publico: !p.private && !room.curtain &&
          (!p.tokenId || room.tokens.some((t) => t.id === p.tokenId && t.layer !== "secreta")),
      }));
      const undoAntes = prepararUndoCombate(room, type);
      room.revision += 1;
      let resultado;
      // Count only official actions by the authenticated owner of this seat.
      const rollActions=["roll","spell.use","initiative.add","initiative.rollMine","groupRoll.rollMine","macro.use","ability.use"];
      const candidate=member.profileOwnerId&&rollActions.includes(type)&&sessaoPoderConfirmada(req,member)?contaDaSessao(req):null;
      const rollOwner=candidate?.id===member.profileOwnerId?candidate:null,newRolls=[];
      if(rollOwner)actionRolls.set(room,newRolls);
      try {
        resultado = aplicarAcao(room, member, type, payload);
      } catch (err) {
        room.revision -= 1; // ação recusada não consome revisão
        throw err;
      } finally {
        if(rollOwner)actionRolls.delete(room);
      }
      if(rollOwner&&newRolls.length&&(type!=="initiative.add"||resultado.resposta.entry?.memberId===member.id))somarCriticos(rollOwner,newRolls,member);
      fimUndoCombate(room, member, type, undoAntes);
      reconciliarPoderes(room, type === "scene.importMap" && payload.open === true ? "scene.importMap.open" : type);
      let expiraram = [];
      if (vinculadosAntes.length || (room.vfxPins || []).some((p) => p.lifetime)) {
        room.vfxPins = vfxPersistentesAtivos(room);
        const idsAtivos = new Set(room.vfxPins.map((p) => p.id));
        expiraram = vinculadosAntes.filter((p) => !idsAtivos.has(p.id));
      }
      const registro = { revision: room.revision, type, ...resultado.resposta };
      if (chave) {
        // Guarda só o resumo (ids/revisão), sem conteúdo que possa vazar depois.
        const { message, messages, roll, trilha, token, hpBefore, sheet, handout, secret, secrets, map, walls, doors, initiative, groupRoll, fog, clocks, clock, macros, macro, macroUses, macroUse, entry, areas, area, drawings, drawing, props, prop, atlas, ...resumo } = registro;
        room.processed[chave] = resumo;
        const chaves = Object.keys(room.processed);
        if (chaves.length > MAX_PROCESSED) {
          for (const antiga of chaves.slice(0, chaves.length - MAX_PROCESSED)) {
            delete room.processed[antiga];
          }
        }
      }
      dirty = true;
      await garantirPersistido(); // confirma só depois de salvar
      if (!acaoDeTabuleiro || (room.boardEpoch ?? null) === tabuleiroAntes || (resultado.evento === "state" || resultado.evento === "campaign"))
        broadcast(room, resultado.evento, resultado.montar);
      if (expiraram.length && resultado.evento !== "vfx.pins")
        broadcast(room, "vfx.pins", (m) => ehMestre(m) || (!room.curtain && expiraram.some((p) => p.publico))
          ? { vfxPins: vfxPinsPara(m, room) } : null);
      return responderJson(res, 200, { ok: true, type, ...registro });
    }
  }

  throw notFound("Rota não encontrada.");
}

// ------------------------------------------------------------- arquivos (public/)
// HTML só em / e /sala/CODIGO. Todo o resto é arquivo de verdade ou 404.

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".gif": "image/gif", ".webp": "image/webp", ".ico": "image/x-icon",
  ".uvtt": "application/json; charset=utf-8", ".xml": "application/xml; charset=utf-8",
  ".woff": "font/woff", ".woff2": "font/woff2",
  ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav",
  ".txt": "text/plain; charset=utf-8", ".md": "text/plain; charset=utf-8",
};

async function servirArquivo(req, res, caminhoAbs, url) {
  let stat;
  try {
    stat = await fsp.stat(caminhoAbs);
  } catch {
    return responderJson(res, 404, { ok: false, error: "Arquivo não encontrado.", code: "nao_encontrado" });
  }
  if (!stat.isFile()) {
    return responderJson(res, 404, { ok: false, error: "Arquivo não encontrado.", code: "nao_encontrado" });
  }
  const ext = path.extname(caminhoAbs).toLowerCase();
  const ehHtml = ext === ".html";
  const ehSw = path.basename(caminhoAbs) === "sw.js";
  const versionado = url.searchParams.has("v");
  // ?v=hash pode ter cache longo; HTML e sw.js nunca (lição do cache velho).
  const cache = ehHtml || ehSw
    ? "no-cache"
    : versionado
      ? "public, max-age=31536000, immutable"
      : "no-cache";
  const etag = `"${stat.size}-${Math.floor(stat.mtimeMs)}"`;
  if (caminhoAbs.startsWith(path.join(PUBLIC_DIR, "pdf-reader") + path.sep) && ext === ".mjs") res.setHeader("Access-Control-Allow-Origin", "null");
  if (req.headers["if-none-match"] === etag && !versionado) {
    res.writeHead(304, { "Cache-Control": cache, ETag: etag });
    return res.end();
  }
  const pdfReader = caminhoAbs.startsWith(path.join(PUBLIC_DIR, "pdf-reader") + path.sep);
  const readerSecurity = pdfReader ? {
    "Referrer-Policy": "no-referrer",
    ...(ehHtml ? {"Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; font-src blob: data:; img-src blob: data:; connect-src 'none'; worker-src 'none'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'; sandbox allow-scripts"} :
      ext === ".mjs" ? {"Access-Control-Allow-Origin": "null"} : {}),
  } : {};
  res.writeHead(200, {
    "Content-Type": MIME[ext] || "application/octet-stream",
    "Content-Length": stat.size,
    ...readerSecurity,
    "Cache-Control": cache,
    ETag: etag,
    "X-Content-Type-Options": "nosniff",
  });
  if (req.method === "HEAD") return res.end();
  fs.createReadStream(caminhoAbs).pipe(res);
}

async function rotaEstatica(req, res, url) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    throw new HttpError(405, "Método não permitido.", "metodo");
  }
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    throw bad("Caminho inválido.");
  }
  // Rotas de página (as únicas que devolvem HTML).
  if (pathname === "/robots.txt") {
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=600" });
    return res.end(req.method === "HEAD" ? undefined : "User-agent: *\nDisallow: /api/\nSitemap: https://frontiers-vtt-production.up.railway.app/sitemap.xml\n");
  }
  if (pathname === "/" || /^\/sala\/[A-Za-z0-9]{6}\/?$/.test(pathname)) {
    if (pathname !== "/") res.setHeader("X-Robots-Tag", "noindex, nofollow");
    return servirArquivo(req, res, path.join(PUBLIC_DIR, "index.html"), url);
  }
  // Asset: caminho absoluto dentro de public/, sem escapar da pasta.
  const alvo = path.resolve(PUBLIC_DIR, `.${pathname}`);
  if (alvo !== PUBLIC_DIR && !alvo.startsWith(PUBLIC_DIR + path.sep)) {
    return responderJson(res, 404, { ok: false, error: "Arquivo não encontrado.", code: "nao_encontrado" });
  }
  return servirArquivo(req, res, alvo, url);
}

// -------------------------------------------------------------------- servidor

carregar();
await protectUpgrade();

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    const partes = url.pathname.split("/").filter(Boolean);
    if (partes[0] === "api") {
      await rotaApi(req, res, url, partes);
    } else {
      await rotaEstatica(req, res, url);
    }
  } catch (err) {
    if (!res.headersSent) responderErro(res, err);
    else try { res.end(); } catch { /* já fechou */ }
    if (!err.status) console.error("[frontiers] erro interno:", err.message);
  }
});

server.listen(PORT, HOST, () => {
  const porta = server.address().port;
  console.log(`[frontiers] frontiers-vtt ${VERSION} ouvindo em http://${HOST}:${porta} (salas: ${rooms.size}, dados: ${DATA_DIR} via ${DATA_DIR_ORIGEM}${loadError ? `, ERRO ao carregar: ${loadError}` : ""})`);
});

for (const sinal of ["SIGTERM", "SIGINT"]) {
  process.on(sinal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
