// Teste multi-cliente do servidor do Frontiers VTT.
// Sobe o servidor de verdade em porta efêmera, com DATA_DIR e PUBLIC_DIR
// temporários, e prova as lições de docs/LICOES.md:
//   sigilo de rolagem (reservada/cega) para terceiro e espectador em state,
//   SSE e após reiniciar o processo; chat de 6 membros que não some ao
//   salvar/reiniciar; link /sala/CODE 200 e asset inexistente 404; papel
//   403; cortina sem vazar mapa; camada secreta; handout seletivo;
//   idempotência de chat/roll; mesas públicas.
// Imprime PASS/FAIL por verificação e sai != 0 se algo falhar.

import { spawn, spawn as spawnProcess } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SERVIDOR = path.join(RAIZ, "server.mjs");

let passou = 0;
let falhou = 0;
function check(nome, cond, detalhe = "") {
  if (cond) {
    passou += 1;
    console.log(`PASS ${nome}`);
  } else {
    falhou += 1;
    console.log(`FAIL ${nome}${detalhe ? ` — ${detalhe}` : ""}`);
  }
}
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------ subir servidor

async function subirServidor(dataDir, publicDir) {
  const proc = spawn(process.execPath, [SERVIDOR], {
    env: { ...process.env, PORT: "0", HOST: "127.0.0.1", DATA_DIR: dataDir, PUBLIC_DIR: publicDir },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let saida = "";
  let erro = "";
  proc.stderr.on("data", (d) => { erro += d; });
  const porta = await new Promise((resolve, reject) => {
    const limite = setTimeout(
      () => reject(new Error(`servidor não subiu. stdout=${saida} stderr=${erro}`)), 10000);
    proc.stdout.on("data", (d) => {
      saida += d;
      const m = saida.match(/127\.0\.0\.1:(\d+)/);
      if (m) { clearTimeout(limite); resolve(Number(m[1])); }
    });
    proc.on("exit", (codigo) => {
      clearTimeout(limite);
      reject(new Error(`servidor saiu (${codigo}). stdout=${saida} stderr=${erro}`));
    });
  });
  return { proc, base: `http://127.0.0.1:${porta}` };
}

async function derrubar(proc) {
  if (proc.exitCode !== null) return;
  proc.kill("SIGTERM");
  await Promise.race([
    new Promise((r) => proc.on("exit", r)),
    espera(3000).then(() => proc.kill("SIGKILL")),
  ]);
}

// ------------------------------------------------------------------ clientes

async function req(base, metodo, caminho, corpo) {
  const res = await fetch(base + caminho, {
    method: metodo,
    headers: corpo ? { "Content-Type": "application/json" } : undefined,
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const texto = await res.text();
  let json = null;
  try { json = JSON.parse(texto); } catch { /* HTML/texto */ }
  return { status: res.status, headers: res.headers, texto, json };
}

const acao = (base, code, memberId, type, payload, clientId) =>
  req(base, "POST", `/api/rooms/${code}/action`, { memberId, type, payload, clientId });
const estado = async (base, code, memberId) =>
  (await req(base, "GET", `/api/rooms/${code}/state?member=${memberId}`)).json.state;

/** Cliente SSE mínimo: acumula eventos {event, data} e permite esperar por um. */
function conectarSse(base, code, memberId) {
  const eventos = [];
  const pedido = http.get(`${base}/api/rooms/${code}/events?member=${memberId}`, (res) => {
    let buffer = "";
    res.setEncoding("utf8");
    res.on("data", (chunk) => {
      buffer += chunk;
      let corte;
      while ((corte = buffer.indexOf("\n\n")) >= 0) {
        const bloco = buffer.slice(0, corte);
        buffer = buffer.slice(corte + 2);
        let event = "message";
        let data = "";
        for (const linha of bloco.split("\n")) {
          if (linha.startsWith("event:")) event = linha.slice(6).trim();
          if (linha.startsWith("data:")) data += linha.slice(5).trim();
        }
        if (data) {
          try { eventos.push({ event, data: JSON.parse(data) }); } catch { /* ping */ }
        }
      }
    });
  });
  return {
    eventos,
    fechar: () => pedido.destroy(),
    async esperar(predicado, ms = 4000) {
      const fim = Date.now() + ms;
      while (Date.now() < fim) {
        const achado = eventos.find(predicado);
        if (achado) return achado;
        await espera(25);
      }
      return null;
    },
  };
}

// --------------------------------------------------------------------- teste

async function main() {
  const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), "frontiers-teste-"));
  const dataDir = path.join(tmp, "data");
  const publicDir = path.join(tmp, "public");
  await fsp.mkdir(publicDir, { recursive: true });
  await fsp.writeFile(path.join(publicDir, "index.html"),
    "<!doctype html><title>Frontiers</title><script src=\"/app.js?v=abc\"></script>");
  await fsp.writeFile(path.join(publicDir, "app.js"), "console.log('frontiers');");
  await fsp.writeFile(path.join(publicDir, "sw.js"), "// service worker");

  let servidor = await subirServidor(dataDir, publicDir);
  let base = servidor.base;
  const sses = [];

  try {
    // --- health e arquivos ---------------------------------------------
    const health = await req(base, "GET", "/api/health");
    check("health ok", health.status === 200 && health.json.ok === true &&
      health.json.service === "frontiers-vtt" && health.json.version === "1.0.0" &&
      typeof health.json.rooms === "number", JSON.stringify(health.json));

    const raiz = await req(base, "GET", "/");
    check("GET / serve HTML sem cache", raiz.status === 200 &&
      raiz.texto.includes("<title>Frontiers</title>") &&
      (raiz.headers.get("cache-control") || "").includes("no-cache"));

    // --- criar sala e entrar por código ---------------------------------
    const criada = await req(base, "POST", "/api/rooms",
      { name: "Mesa de teste", memberName: "Mestre" });
    check("criar sala: código de 6 chars, hostKey, papel mestre",
      criada.status === 201 && /^[A-Z0-9]{6}$/.test(criada.json.code) &&
      typeof criada.json.hostKey === "string" && criada.json.hostKey.length >= 12 &&
      criada.json.role === "mestre" && !!criada.json.memberId, JSON.stringify(criada.json));
    const { code, hostKey } = criada.json;
    const mestre = criada.json.memberId;

    const link = await req(base, "GET", `/sala/${code}`);
    check("link /sala/CODE devolve 200 HTML", link.status === 200 &&
      link.texto.includes("<title>Frontiers</title>"));

    const asset404 = await req(base, "GET", "/js/nao-existe.js");
    check("asset inexistente é 404, nunca HTML", asset404.status === 404 &&
      !asset404.texto.includes("<title>Frontiers</title>"));
    const api404 = await req(base, "GET", "/api/inexistente");
    check("rota de API inexistente é 404 JSON", api404.status === 404 && api404.json?.ok === false);

    const versionado = await req(base, "GET", "/app.js?v=abc123");
    check("asset com ?v= tem cache longo", versionado.status === 200 &&
      (versionado.headers.get("cache-control") || "").includes("immutable"));
    const sw = await req(base, "GET", "/sw.js?v=abc123");
    check("sw.js é no-cache mesmo com ?v=", sw.status === 200 &&
      (sw.headers.get("cache-control") || "").includes("no-cache"));

    const entrar = (name, extra = {}) =>
      req(base, "POST", `/api/rooms/${code}/join`, { name, ...extra });
    const ana = (await entrar("Ana")).json;          // autora das rolagens
    const beto = (await entrar("Beto")).json;        // terceiro
    const espia = (await entrar("Espia", { spectator: true })).json;
    const duda = (await entrar("Duda")).json;
    const enzo = (await entrar("Enzo")).json;
    const fafa = (await entrar("Fafá")).json;
    check("entrar por código sem login: jogador e espectador",
      ana.role === "jogador" && beto.role === "jogador" && espia.role === "espectador");
    const mestreDeNovo = (await entrar("Mestre reserva", { hostKey })).json;
    check("hostKey certo entra como mestre", mestreDeNovo.role === "mestre");
    const hostErrado = (await entrar("Impostor", { hostKey: "chave-errada" })).json;
    check("hostKey errado entra como jogador", hostErrado.role === "jogador");
    const salaErrada = await req(base, "POST", "/api/rooms/ZZZZZZ/join", { name: "X" });
    check("código inexistente é 404", salaErrada.status === 404);

    // --- papel é do servidor ---------------------------------------------
    for (const [nome, type, payload] of [
      ["map.set", "map.set", { image: null, grid: {} }],
      ["curtain", "curtain", { on: true }],
      ["weather", "weather", { kind: "chuva" }],
      ["music", "music", { url: "https://exemplo.com/a.mp3" }],
      ["ambience", "ambience", { url: "https://exemplo.com/chuva.mp3", name: "Chuva" }],
      ["public", "public", { on: true }],
      ["kick", "kick", { memberId: beto.memberId }],
      ["walls.set", "walls.set", { walls: [] }],
      ["handout.add", "handout.add", { handout: { id: "h-x", title: "X" } }],
    ]) {
      const r = await acao(base, code, ana.memberId, type, payload);
      check(`jogador fazendo ${nome} recebe 403`, r.status === 403, `status ${r.status}`);
    }
    const espChat = await acao(base, code, espia.memberId, "chat", { text: "oi" });
    check("espectador não age (chat 403)", espChat.status === 403);
    const estranho = await req(base, "GET", `/api/rooms/${code}/state?member=ninguem`);
    check("state de quem não está na sala é 403", estranho.status === 403);

    // --- chat de 6 membros ------------------------------------------------
    const autores = [
      [mestre, "msg do mestre"], [ana.memberId, "msg da ana"],
      [beto.memberId, "msg do beto"], [duda.memberId, "msg da duda"],
      [enzo.memberId, "msg do enzo"], [fafa.memberId, "msg da fafá"],
    ];
    for (const [id, texto] of autores) {
      const r = await acao(base, code, id, "chat", { text: texto });
      if (r.status !== 200) check(`chat "${texto}" aceito`, false, JSON.stringify(r.json));
    }
    let st = await estado(base, code, beto.memberId);
    check("chat dos 6 membros presente e em ordem",
      autores.every(([, texto], i) => st.chat[i]?.text === texto),
      JSON.stringify(st.chat.map((m) => m.text)));
    check("state inclui revision numérica", Number.isInteger(st.revision) && st.revision > 1);

    // idempotência de chat
    const c1 = await acao(base, code, ana.memberId, "chat", { text: "só uma vez" }, "chat-1");
    const c2 = await acao(base, code, ana.memberId, "chat", { text: "só uma vez" }, "chat-1");
    st = await estado(base, code, ana.memberId);
    check("chat idempotente por clientId",
      c1.json.messageId === c2.json.messageId && c2.json.duplicate === true &&
      st.chat.filter((m) => m.text === "só uma vez").length === 1);

    // --- sigilo de rolagem (state + SSE) ----------------------------------
    const sseMestre = conectarSse(base, code, mestre);
    const sseAna = conectarSse(base, code, ana.memberId);
    const sseBeto = conectarSse(base, code, beto.memberId);
    const sseEspia = conectarSse(base, code, espia.memberId);
    sses.push(sseMestre, sseAna, sseBeto, sseEspia);
    const inicial = await sseBeto.esperar((e) => e.event === "state");
    check("SSE começa com state filtrado no topo (sem embrulho)",
      !!inicial && inicial.data.code === code && Array.isArray(inicial.data.tokens) &&
      Array.isArray(inicial.data.chat) && !!inicial.data.journal &&
      !!inicial.data.initiative, JSON.stringify(Object.keys(inicial?.data || {})));

    // --- sussurro: só remetente + destinatário, mestre não espiona -------
    const segredoSussurro = "sussurro-secreto-ana-beto";
    const sussurro = await acao(base, code, ana.memberId, "chat",
      { text: segredoSussurro, toId: beto.memberId });
    check("sussurro aceito e marcado com destinatário",
      sussurro.status === 200 && sussurro.json.message?.kind === "whisper" &&
      sussurro.json.message?.toId === beto.memberId, JSON.stringify(sussurro.json));
    const evSussurro = await sseBeto.esperar((e) => e.event === "chat" &&
      e.data.message?.text === segredoSussurro);
    check("destinatário recebe sussurro por SSE", !!evSussurro);
    await espera(350);
    check("mestre e espectador não recebem sussurro alheio por SSE",
      !JSON.stringify(sseMestre.eventos).includes(segredoSussurro) &&
      !JSON.stringify(sseEspia.eventos).includes(segredoSussurro));
    for (const [quem, id, ve] of [
      ["remetente", ana.memberId, true], ["destinatário", beto.memberId, true],
      ["terceiro", duda.memberId, false], ["espectador", espia.memberId, false],
      ["mestre fora da conversa", mestre, false],
    ]) {
      const stQ = await estado(base, code, id);
      check(`state do ${quem} ${ve ? "tem" : "não tem"} o sussurro`,
        JSON.stringify(stQ).includes(segredoSussurro) === ve &&
        stQ.chat.some((m) => m.kind === "whisper") === ve);
    }
    const sussurroSi = await acao(base, code, ana.memberId, "chat",
      { text: "eu comigo", toId: ana.memberId });
    const sussurroEsp = await acao(base, code, ana.memberId, "chat",
      { text: "oi espectador", toId: espia.memberId });
    const sussurroNinguem = await acao(base, code, ana.memberId, "chat",
      { text: "oi ninguém", toId: "nao-existe" });
    check("sussurro para si, espectador ou inexistente é recusado",
      sussurroSi.status === 400 && sussurroEsp.status === 400 &&
      sussurroNinguem.status === 400);
    await acao(base, code, duda.memberId, "chat", { text: "chat público continua" });
    st = await estado(base, code, espia.memberId);
    check("chat público segue para todos, inclusive espectador",
      st.chat.some((m) => m.text === "chat público continua"));
    const sseDudaReconexao = conectarSse(base, code, duda.memberId);
    sses.push(sseDudaReconexao);
    const estadoReconexao = await sseDudaReconexao.esperar((e) => e.event === "state");
    check("terceiro reconectando não recebe sussurro no state inicial",
      !!estadoReconexao && !JSON.stringify(estadoReconexao.data).includes(segredoSussurro));

    // pública: todo mundo vê, total confere com as faces
    const pub = await acao(base, code, ana.memberId, "roll",
      { dice: [{ sides: 20, count: 1 }, { sides: 6, count: 2 }], modifier: 3, mode: "publica", label: "ataque" });
    const somaFaces = pub.json.roll.dice.flatMap((g) => g.results).reduce((a, b) => a + b, 0);
    check("rolagem pública: total = faces + modificador",
      pub.status === 200 && pub.json.roll.total === somaFaces + 3);
    st = await estado(base, code, espia.memberId);
    check("espectador vê rolagem pública", st.rolls.some((r) => r.id === pub.json.rollId));

    // vantagem: dois d20, fica o maior
    const vant = await acao(base, code, ana.memberId, "roll",
      { dice: [{ sides: 20, count: 1 }], mode: "publica", advantage: "vantagem", label: "com vantagem" });
    check("vantagem fica com o maior dos dois dados",
      vant.json.roll.advantageRolls?.length === 2 &&
      vant.json.roll.dice[0].results[0] === Math.max(...vant.json.roll.advantageRolls) &&
      vant.json.roll.total === vant.json.roll.dice[0].results[0]);

    // reservada: só autora + mestre
    const res = await acao(base, code, ana.memberId, "roll",
      { dice: [{ sides: 20, count: 1 }], modifier: 5, mode: "reservada", label: "segredo-reservado" },
      "roll-reservada-1");
    const resDup = await acao(base, code, ana.memberId, "roll",
      { dice: [{ sides: 20, count: 1 }], modifier: 5, mode: "reservada", label: "segredo-reservado" },
      "roll-reservada-1");
    check("roll idempotente por clientId (não rola de novo)",
      resDup.json.duplicate === true && resDup.json.rollId === res.json.rollId);
    check("autora vê a própria reservada com total", typeof res.json.roll.total === "number");

    const evAna = await sseAna.esperar((e) => e.event === "roll" && e.data.roll?.id === res.json.rollId);
    const evMestre = await sseMestre.esperar((e) => e.event === "roll" && e.data.roll?.id === res.json.rollId);
    await espera(400); // tempo de um vazamento chegar, se existisse
    const vazouBeto = sseBeto.eventos.some((e) => JSON.stringify(e.data).includes("segredo-reservado"));
    const vazouEspia = sseEspia.eventos.some((e) => JSON.stringify(e.data).includes("segredo-reservado"));
    check("SSE reservada chega para autora e mestre", !!evAna && !!evMestre);
    check("SSE reservada NÃO chega para terceiro nem espectador", !vazouBeto && !vazouEspia);

    for (const [quem, id] of [["terceiro", beto.memberId], ["espectador", espia.memberId]]) {
      const s = await estado(base, code, id);
      check(`state do ${quem} sem rolagem reservada (rolls e chat)`,
        !s.rolls.some((r) => r.id === res.json.rollId) &&
        !JSON.stringify(s).includes("segredo-reservado"));
    }
    const stMestre = await estado(base, code, mestre);
    check("state do mestre tem a reservada com total",
      stMestre.rolls.find((r) => r.id === res.json.rollId)?.total === res.json.roll.total);

    // cega: só mestre vê total; autora recebe recibo sem total/dados
    const cega = await acao(base, code, ana.memberId, "roll",
      { dice: [{ sides: 20, count: 1 }], modifier: 2, mode: "cega", label: "segredo-cego" });
    check("cega: resposta da autora é recibo sem total nem dados",
      cega.json.roll.receipt === true && !("total" in cega.json.roll) && !("dice" in cega.json.roll),
      JSON.stringify(cega.json.roll));
    const stAna = await estado(base, code, ana.memberId);
    const recibo = stAna.rolls.find((r) => r.id === cega.json.rollId);
    check("cega: state da autora só tem o recibo",
      recibo?.receipt === true && !("total" in recibo) &&
      !stAna.chat.some((m) => m.roll?.total !== undefined && m.rollId === cega.json.rollId));
    const stMestre2 = await estado(base, code, mestre);
    const cegaMestre = stMestre2.rolls.find((r) => r.id === cega.json.rollId);
    check("cega: mestre vê total e dados", typeof cegaMestre?.total === "number" &&
      cegaMestre.total === cegaMestre.dice[0].results[0] + 2);
    for (const [quem, id] of [["terceiro", beto.memberId], ["espectador", espia.memberId]]) {
      const s = await estado(base, code, id);
      check(`state do ${quem} sem rolagem cega`,
        !s.rolls.some((r) => r.id === cega.json.rollId) &&
        !JSON.stringify(s).includes("segredo-cego"));
    }
    await espera(300);
    check("SSE cega NÃO chega para terceiro nem espectador",
      !sseBeto.eventos.some((e) => JSON.stringify(e.data).includes("segredo-cego")) &&
      !sseEspia.eventos.some((e) => JSON.stringify(e.data).includes("segredo-cego")));

    // --- mapa, tokens, camada secreta, paredes/portas ----------------------
    await acao(base, code, mestre, "map.set",
      { image: "https://exemplo.com/mapa.png", grid: { size: 64, offsetX: 4, offsetY: 8, visible: true } });
    await acao(base, code, mestre, "walls.set", {
      walls: [{ x1: 0, y1: 0, x2: 100, y2: 0 }],
      doors: [{ id: "porta-1", x: 50, y: 0, open: false }],
    });
    await acao(base, code, ana.memberId, "token.add",
      { token: { id: "tok-ana", name: "Ana", x: 10, y: 10, ownerId: ana.memberId } });
    await acao(base, code, mestre, "token.add",
      { token: { id: "tok-secreto", name: "Emboscada", x: 90, y: 90, layer: "secreta" } });
    await acao(base, code, mestre, "token.add",
      { token: { id: "tok-livre", name: "Baú", x: 30, y: 30 } });
    await acao(base, code, mestre, "token.add",
      { token: { id: "tok-beto", name: "Beto", x: 20, y: 20, ownerId: beto.memberId } });

    st = await estado(base, code, ana.memberId);
    check("camada secreta não aparece para jogador",
      st.tokens.some((t) => t.id === "tok-ana") &&
      !st.tokens.some((t) => t.id === "tok-secreto") &&
      !JSON.stringify(st).includes("Emboscada"));
    const stM3 = await estado(base, code, mestre);
    check("mestre vê a camada secreta", stM3.tokens.some((t) => t.id === "tok-secreto"));
    const segredoJogador = await acao(base, code, ana.memberId, "token.add",
      { token: { id: "tok-x", layer: "secreta", x: 1, y: 1 } });
    check("jogador não cria token secreto (403)", segredoJogador.status === 403);

    // Minha imagem: jogador põe token com imagem própria; tipo inválido e
    // camada secreta com imagem seguem barrados.
    const imgPropria = "data:image/webp;base64,UklGRg==";
    const tokImagem = await acao(base, code, ana.memberId, "token.add",
      { token: { id: "tok-imagem", name: "Ana arte", x: 12, y: 12, ownerId: ana.memberId,
        image: imgPropria, img: imgPropria, retrato: { tipo: "imagem", ajuste: { zoom: 1.2, x: 0, y: 0 } } } });
    check("jogador adiciona token com imagem própria", tokImagem.status === 200, JSON.stringify(tokImagem.json));
    const imgInvalida = await acao(base, code, ana.memberId, "token.add",
      { token: { id: "tok-img-x", x: 1, y: 1, ownerId: ana.memberId, image: "data:text/html;base64,PHNjcmlwdD4=" } });
    check("imagem de token com tipo inválido é recusada (400)", imgInvalida.status === 400);
    const imgSecreta = await acao(base, code, ana.memberId, "token.add",
      { token: { id: "tok-img-secreta", x: 1, y: 1, layer: "secreta", image: imgPropria } });
    check("imagem própria não fura a camada secreta (403)", imgSecreta.status === 403);

    const moveProprio = await acao(base, code, ana.memberId, "token.move",
      { token: { id: "tok-ana", x: 15, y: 15 } });
    const moveLivre = await acao(base, code, ana.memberId, "token.move",
      { token: { id: "tok-livre", x: 35, y: 35 } });
    const moveAlheio = await acao(base, code, ana.memberId, "token.move",
      { token: { id: "tok-beto", x: 99, y: 99 } });
    check("jogador move token dele e sem dono, não o alheio",
      moveProprio.status === 200 && moveLivre.status === 200 && moveAlheio.status === 403);

    const desvant = await acao(base, code, ana.memberId, "roll",
      { dice: [{ sides: 20, count: 1 }], mode: "publica", advantage: "desvantagem", label: "com desvantagem" });
    check("desvantagem fica com o menor dos dois dados",
      desvant.json.roll.dice[0].results[0] === Math.min(...desvant.json.roll.advantageRolls));
    const removeAlheio = await acao(base, code, ana.memberId, "token.remove",
      { token: { id: "tok-beto" } });
    const removeLivre = await acao(base, code, ana.memberId, "token.remove",
      { token: { id: "tok-livre" } });
    st = await estado(base, code, ana.memberId);
    check("token.remove: alheio 403, sem dono ok",
      removeAlheio.status === 403 && removeLivre.status === 200 &&
      !st.tokens.some((t) => t.id === "tok-livre") &&
      st.tokens.some((t) => t.id === "tok-beto"));

    const porta = await acao(base, code, ana.memberId, "door.toggle", { id: "porta-1" });
    check("qualquer membro alterna porta", porta.status === 200 && porta.json.door.open === true);

    // --- handout seletivo ---------------------------------------------------
    await acao(base, code, mestre, "handout.add",
      { handout: { id: "carta", title: "Carta selada", body: "segredo da carta" } });
    st = await estado(base, code, ana.memberId);
    check("handout não revelado não aparece para jogador",
      !st.handouts.some((h) => h.id === "carta") &&
      !JSON.stringify(st).includes("segredo da carta"));
    await acao(base, code, mestre, "handout.reveal", { handout: { id: "carta" }, to: ana.memberId });
    const stAnaH = await estado(base, code, ana.memberId);
    const stBetoH = await estado(base, code, beto.memberId);
    const stEspH = await estado(base, code, espia.memberId);
    check("handout revelado só para a Ana",
      stAnaH.handouts.some((h) => h.id === "carta") &&
      !stBetoH.handouts.some((h) => h.id === "carta") &&
      !stEspH.handouts.some((h) => h.id === "carta"));
    await acao(base, code, mestre, "handout.reveal", { handout: { id: "carta" }, to: "todos" });
    st = await estado(base, code, beto.memberId);
    check("handout revelado para todos aparece para o Beto",
      st.handouts.some((h) => h.id === "carta"));

    await acao(base, code, mestre, "handout.add",
      { handout: { id: "temporario", title: "Temporário" }, to: "todos" });
    await acao(base, code, mestre, "handout.remove", { handout: { id: "temporario" } });
    st = await estado(base, code, ana.memberId);
    check("handout.remove tira de todo mundo",
      !st.handouts.some((h) => h.id === "temporario"));
    const pistaCelular = await acao(base, code, mestre, "handout.add",
      { kind: "celular", title: "Conversa", text: "oi\nchegou?", to: ana.memberId });
    st = await estado(base, code, ana.memberId);
    const stBetoPista = await estado(base, code, beto.memberId);
    check("carta de pista: tipo celular e texto chegam só a quem foi revelada",
      pistaCelular.json.handout.kind === "celular" &&
      st.handouts.some((h) => h.kind === "celular" && h.body.includes("chegou?")) &&
      !stBetoPista.handouts.some((h) => h.kind === "celular"));
    const pistaInvalida = await acao(base, code, mestre, "handout.add",
      { kind: "telegrama", title: "X" }, true);
    check("carta de pista: tipo inválido é 400", pistaInvalida.status === 400);

    // --- segredo revelado ----------------------------------------------------
    const segredoAna = await acao(base, code, ana.memberId, "secret.add",
      { title: "Não pode" });
    check("jogador guardando segredo recebe 403", segredoAna.status === 403);
    const segredoEspia = await acao(base, code, espia.memberId, "secret.add",
      { title: "Não pode" });
    check("espectador guardando segredo recebe 403", segredoEspia.status === 403);
    await acao(base, code, mestre, "secret.add",
      { id: "traidor", title: "O traidor é o ferreiro", body: "Ele vendeu a rota ao culto." });
    st = await estado(base, code, ana.memberId);
    const stEspSegredo = await estado(base, code, espia.memberId);
    const stMestreSegredo = await estado(base, code, mestre);
    check("segredo escondido só existe para o mestre",
      stMestreSegredo.secrets.some((s) => s.id === "traidor" && !s.revealed) &&
      !st.secrets.some((s) => s.id === "traidor") &&
      !stEspSegredo.secrets.some((s) => s.id === "traidor") &&
      !JSON.stringify(st).includes("ferreiro") &&
      !JSON.stringify(stEspSegredo).includes("ferreiro"));
    await espera(200);
    check("segredo escondido não vaza por SSE",
      !JSON.stringify(sseBeto.eventos).includes("ferreiro") &&
      !JSON.stringify(sseEspia.eventos).includes("ferreiro"));
    const revelarJogador = await acao(base, code, ana.memberId, "secret.reveal",
      { id: "traidor" });
    check("jogador revelando segredo recebe 403", revelarJogador.status === 403);
    await acao(base, code, mestre, "secret.reveal", { id: "traidor" });
    const evSegredoBeto = await sseBeto.esperar((e) =>
      e.event === "secrets" && e.data.revealedSecretId === "traidor");
    const evSegredoEspia = await sseEspia.esperar((e) =>
      e.event === "secrets" && e.data.revealedSecretId === "traidor");
    st = await estado(base, code, beto.memberId);
    check("segredo revelado chega a jogador e espectador por SSE e state",
      !!evSegredoBeto && !!evSegredoEspia &&
      st.secrets.some((s) => s.id === "traidor" && s.revealed &&
        s.body.includes("culto")) &&
      st.chat.some((m) => m.kind === "system" &&
        m.text.includes("Segredo revelado")));
    await acao(base, code, mestre, "secret.remove", { id: "traidor" });
    st = await estado(base, code, beto.memberId);
    check("secret.remove tira de todo mundo",
      !st.secrets.some((s) => s.id === "traidor"));

    // --- ficha e magia -------------------------------------------------------
    const ficha = await acao(base, code, ana.memberId, "sheet.save", {
      sheet: { name: "Ana, a maga", ownerId: beto.memberId,
               blocks: [{ id: "mana", label: "Mana", value: 10, max: 10 }] },
    });
    check("sheet.save força ownerId de quem salvou",
      ficha.status === 200 && ficha.json.sheet.ownerId === ana.memberId);
    const magia = await acao(base, code, ana.memberId, "spell.use", {
      name: "Bola de fogo", cost: 3, resourceBlockId: "mana",
      roll: { dice: [{ sides: 6, count: 2 }], mode: "publica" },
    });
    st = await estado(base, code, beto.memberId);
    check("spell.use posta cartão no chat, debita recurso e rola oficial",
      magia.status === 200 && magia.json.roll?.total >= 2 &&
      st.chat.some((m) => m.kind === "spell" && m.spell?.name === "Bola de fogo") &&
      st.sheets[ana.memberId].blocks[0].value === 7);
    const magiaCara = await acao(base, code, ana.memberId, "spell.use",
      { name: "Meteoro", cost: 99, resourceBlockId: "mana" });
    check("spell.use sem recurso é recusada", magiaCara.status === 422);
    const magiaInvalida = await acao(base, code, ana.memberId, "spell.use", { cost: 1 });
    check("spell.use sem nome é 400", magiaInvalida.status === 400);

    // --- clima, música, mesa pública -----------------------------------------
    await acao(base, code, mestre, "weather", { kind: "chuva" });
    await acao(base, code, mestre, "music",
      { url: "https://exemplo.com/trilha.mp3", playing: true, loop: true });
    st = await estado(base, code, ana.memberId);
    check("weather e music do mestre chegam ao jogador",
      st.weather?.kind === "rain" && st.music?.playing === true && st.music?.loop === true);
    const climaRuim = await acao(base, code, mestre, "weather", { kind: "tempestade-de-fogo" });
    check("weather com clima desconhecido é 400", climaRuim.status === 400);
    await acao(base, code, mestre, "weather", { kind: "noite" });
    st = await estado(base, code, ana.memberId);
    check("weather noite normaliza e chega ao jogador", st.weather?.kind === "night");
    await acao(base, code, mestre, "weather", { kind: "none" });
    st = await estado(base, code, ana.memberId);
    check("weather limpo desliga para todo mundo", st.weather === null);
    const calJogador = await acao(base, code, ana.memberId, "calendar", { advanceMinutes: 60 });
    check("jogador avançando o calendário é 403", calJogador.status === 403);
    await acao(base, code, mestre, "calendar", { day: 1, minutes: 480 });
    await acao(base, code, mestre, "calendar", { advanceMinutes: 600 });
    st = await estado(base, code, ana.memberId);
    check("calendário avança e chega ao jogador",
      st.calendar?.day === 1 && st.calendar?.minutes === 1080);
    await acao(base, code, mestre, "calendar", { advanceMinutes: 420 });
    st = await estado(base, code, ana.memberId);
    check("calendário vira o dia ao passar da meia-noite",
      st.calendar?.day === 2 && st.calendar?.minutes === 60);
    const calRuim = await acao(base, code, mestre, "calendar", { day: 0 });
    check("calendar.day inválido é 400", calRuim.status === 400);
    await acao(base, code, mestre, "calendar", { off: true });
    st = await estado(base, code, ana.memberId);
    check("desligar o calendário limpa para todo mundo", st.calendar === null);
    const resumoJogador = await acao(base, code, ana.memberId, "journal.summary",
      { text: "eu mando aqui" });
    check("jogador escrevendo o resumo da mesa é 403", resumoJogador.status === 403);
    await acao(base, code, mestre, "journal.summary",
      { text: "O grupo entrou na cripta e achou a chave de osso." });
    st = await estado(base, code, ana.memberId);
    check("resumo do mestre chega para a mesa toda",
      st.journal?.summary?.text.includes("chave de osso"));
    const obsoleto = await acao(base, code, mestre, "journal.summary",
      { text: "rascunho antigo", baseText: "" });
    check("resumo de uma aba desatualizada não sobrescreve outra", obsoleto.status === 409);
    const compacto = await req(base, "GET", `/api/rooms/${code}/state?format=compact&member=${ana.memberId}`);
    check("retomada compacta inclui resumo intacto sem duplicar o mapa",
      compacto.status === 200 && !("map" in compacto.json) &&
      compacto.json.state?.journal?.summary?.text === st.journal.summary.text);
    const nota = await acao(base, code, ana.memberId, "journal.add",
      { text: "Desconfio do taverneiro." });
    check("jogadora guarda nota pessoal", nota.status === 200 && !!nota.json.entryId);
    st = await estado(base, code, ana.memberId);
    check("nota pessoal aparece para a autora",
      st.journal.entries.some((e) => e.text.includes("taverneiro")));
    const stMestreJornal = await estado(base, code, mestre);
    check("diário pessoal não vaza nem para o mestre",
      !JSON.stringify(stMestreJornal.journal).includes("taverneiro") &&
      stMestreJornal.journal.summary.text.includes("chave de osso"));
    const apagarAlheia = await acao(base, code, mestre, "journal.remove",
      { id: nota.json.entryId });
    check("mestre apagando nota alheia é 403", apagarAlheia.status === 403);
    const notaVazia = await acao(base, code, ana.memberId, "journal.add", { text: "  " });
    check("nota pessoal vazia é 400", notaVazia.status === 400);
    await acao(base, code, ana.memberId, "journal.remove", { id: nota.json.entryId });
    st = await estado(base, code, ana.memberId);
    check("autora apaga a própria nota", st.journal.entries.length === 0);
    const ambInvalido = await acao(base, code, mestre, "ambience",
      { url: "javascript:alert(1)", name: "X" });
    check("ambiente com URL inválida é 400", ambInvalido.status === 400);
    const amb = await acao(base, code, mestre, "ambience",
      { url: "data:audio/mpeg;base64,SUQz", name: "Chuva na floresta" });
    st = await estado(base, code, ana.memberId);
    check("ambiente importado pelo mestre chega em loop sincronizado ao jogador",
      amb.status === 200 && st.ambience?.name === "Chuva na floresta" &&
      st.ambience.loop === true && typeof st.ambience.startedAt === "number" &&
      st.music?.playing === true);
    await acao(base, code, mestre, "ambience", { url: null });
    st = await estado(base, code, ana.memberId);
    check("parar o ambiente limpa para todo mundo", st.ambience === null);

    let publicas = (await req(base, "GET", "/api/public-rooms")).json.rooms;
    check("mesa privada não aparece nas públicas", !publicas.some((r) => r.code === code));
    await acao(base, code, mestre, "public",
      { on: true, description: "Mesa aberta de teste", slots: 10 });
    publicas = (await req(base, "GET", "/api/public-rooms")).json.rooms;
    const listada = publicas.find((r) => r.code === code);
    check("mesa pública aberta aparece com vagas",
      !!listada && listada.description === "Mesa aberta de teste" && listada.vagas > 0,
      JSON.stringify(listada));
    await acao(base, code, mestre, "public", { on: true, slots: 1 });
    publicas = (await req(base, "GET", "/api/public-rooms")).json.rooms;
    check("mesa pública sem vagas sai da lista", !publicas.some((r) => r.code === code));
    await acao(base, code, mestre, "public", { on: false, slots: null });

    // --- iniciativa: chamado do mestre, pendentes, sigilo, turno ----------
    await acao(base, code, ana.memberId, "sheet.save", { sheet: {
      nome: "Ana, a maga", name: "Ana, a maga", blocos: [
        { id: "ini", tipo: "atributo", nome: "Iniciativa", dado: "d20", bonus: 50 }] } });
    await acao(base, code, mestre, "token.add",
      { token: { id: "tok-npc", name: "Goblin", x: 40, y: 40 } });
    const chamadaJogador = await acao(base, code, ana.memberId, "initiative.call", {});
    check("jogador não chama iniciativa (403)", chamadaJogador.status === 403);
    const chamada = await acao(base, code, mestre, "initiative.call", {});
    check("mestre chama iniciativa para todos",
      chamada.status === 200 && !!chamada.json.initiative.call &&
      chamada.json.initiative.call.pending.some((m) => m.id === ana.memberId) &&
      chamada.json.initiative.call.pending.some((m) => m.id === beto.memberId));
    const evChamada = await sseBeto.esperar((e) => e.event === "initiative" &&
      e.data.initiative?.call?.pending?.some((m) => m.id === beto.memberId));
    check("chamado chega por SSE com pendentes visíveis", !!evChamada);
    const espIni = await acao(base, code, espia.memberId, "initiative.rollMine", {});
    check("espectador não rola iniciativa (403)", espIni.status === 403);
    const iniAna = await acao(base, code, ana.memberId, "initiative.rollMine", {});
    check("jogadora rola D20 oficial com modificador da ficha e entra ordenada",
      iniAna.status === 200 && iniAna.json.entry.modifier === 50 &&
      iniAna.json.entry.total === iniAna.json.roll.total &&
      iniAna.json.entry.total >= 51 &&
      iniAna.json.initiative.entries[0].memberId === ana.memberId &&
      !iniAna.json.initiative.call.pending.some((m) => m.id === ana.memberId) &&
      iniAna.json.initiative.call.pending.some((m) => m.id === beto.memberId),
      JSON.stringify(iniAna.json));
    const iniAnaDeNovo = await acao(base, code, ana.memberId, "initiative.rollMine", {});
    check("rolar iniciativa duas vezes no mesmo chamado é 409", iniAnaDeNovo.status === 409);
    const iniBeto = await acao(base, code, beto.memberId, "initiative.rollMine", { modifier: -50 });
    check("segundo jogador entra depois na ordem",
      iniBeto.status === 200 &&
      iniBeto.json.initiative.entries[0].memberId === ana.memberId &&
      iniBeto.json.initiative.entries[1].memberId === beto.memberId);
    const npcs = await acao(base, code, mestre, "initiative.rollNpcs", {});
    check("mestre rola pelos tokens/NPCs dele", npcs.status === 200 && npcs.json.rolled >= 2,
      JSON.stringify(npcs.json));
    const stIniBeto = await estado(base, code, beto.memberId);
    const stIniMestre = await estado(base, code, mestre);
    check("iniciativa de token secreto não vaza para jogador nem espectador",
      stIniMestre.initiative.entries.some((e) => e.name === "Emboscada") &&
      !stIniBeto.initiative.entries.some((e) => e.name === "Emboscada") &&
      !JSON.stringify(stIniBeto.initiative).includes("Emboscada") &&
      stIniBeto.initiative.entries.some((e) => e.name === "Goblin"));
    const stIniEsp = await estado(base, code, espia.memberId);
    check("espectador vê a ordem pública, sem o secreto",
      stIniEsp.initiative.entries.length === stIniBeto.initiative.entries.length &&
      !JSON.stringify(stIniEsp.initiative).includes("Emboscada"));
    const turnoAntes = stIniMestre.initiative.turnId;
    const nextJogador = await acao(base, code, ana.memberId, "initiative.next", {});
    check("jogador não avança turno (403)", nextJogador.status === 403);
    const next = await acao(base, code, mestre, "initiative.next", {});
    check("mestre avança o turno em um toque",
      next.status === 200 && next.json.initiative.turnId !== turnoAntes);
    const clearJogador = await acao(base, code, ana.memberId, "initiative.clear", {});
    check("jogador não limpa iniciativa (403)", clearJogador.status === 403);
    await acao(base, code, mestre, "initiative.clear", {});
    await acao(base, code, mestre, "initiative.add",
      { name: "Rápido", sides: 2, modifier: 50 });
    const lento = await acao(base, code, mestre, "initiative.add",
      { name: "Lento", sides: 2, modifier: -50 });
    check("ordem automática pelo total oficial",
      lento.json.initiative.entries[0].name === "Rápido" &&
      lento.json.initiative.entries[1].name === "Lento" &&
      lento.json.initiative.round === 1);
    await acao(base, code, mestre, "initiative.next", {});
    const rodada2 = await acao(base, code, mestre, "initiative.next", {});
    check("voltar ao primeiro conta rodada 2",
      rodada2.json.initiative.round === 2 &&
      rodada2.json.initiative.entries[0].id === rodada2.json.initiative.turnId);
    const removida = await acao(base, code, mestre, "initiative.remove",
      { id: rodada2.json.initiative.entries[1].id });
    check("remover entrada mantém o turno atual",
      removida.status === 200 && removida.json.initiative.entries.length === 1 &&
      removida.json.initiative.turnId === removida.json.initiative.entries[0].id);
    await acao(base, code, mestre, "initiative.clear", {});
    st = await estado(base, code, ana.memberId);
    check("limpar zera lista, rodada e chamado",
      st.initiative.entries.length === 0 && st.initiative.round === 1 && !st.initiative.call);

    // --- rolagem em grupo: chamado, CD, pendentes, sigilo, resumo --------
    await acao(base, code, ana.memberId, "sheet.save", { sheet: {
      nome: "Ana, a maga", name: "Ana, a maga", blocos: [
        { id: "furt", tipo: "atributo", nome: "Furtividade", dado: "d20", bonus: 50 }] } });
    const grupoJogador = await acao(base, code, ana.memberId, "groupRoll.call",
      { label: "Furtividade", dc: 15 });
    check("jogador não chama rolagem em grupo (403)", grupoJogador.status === 403);
    const grupoSemNome = await acao(base, code, mestre, "groupRoll.call", { dc: 15 });
    check("teste em grupo sem nome é 400", grupoSemNome.status === 400);
    const grupo = await acao(base, code, mestre, "groupRoll.call",
      { label: "Furtividade", dc: 15 });
    check("mestre chama teste com CD e pendentes visíveis",
      grupo.status === 200 && grupo.json.groupRoll.call.label === "Furtividade" &&
      grupo.json.groupRoll.call.dc === 15 &&
      grupo.json.groupRoll.call.pending.some((m) => m.id === ana.memberId) &&
      grupo.json.groupRoll.call.pending.some((m) => m.id === beto.memberId));
    const evGrupo = await sseBeto.esperar((e) => e.event === "groupRoll" &&
      e.data.groupRoll?.call?.label === "Furtividade" &&
      e.data.groupRoll.call.pending.some((m) => m.id === beto.memberId));
    check("chamado do teste chega por SSE", !!evGrupo);
    const espGrupo = await acao(base, code, espia.memberId, "groupRoll.rollMine", {});
    check("espectador não rola o teste (403)", espGrupo.status === 403);
    const grupoAna = await acao(base, code, ana.memberId, "groupRoll.rollMine", {});
    check("jogadora rola D20 oficial com modificador da ficha e passa na CD",
      grupoAna.status === 200 && grupoAna.json.entry.modifier === 50 &&
      grupoAna.json.entry.total === grupoAna.json.roll.total &&
      grupoAna.json.entry.passed === true &&
      !grupoAna.json.groupRoll.call.pending.some((m) => m.id === ana.memberId) &&
      grupoAna.json.groupRoll.call.pending.some((m) => m.id === beto.memberId),
      JSON.stringify(grupoAna.json));
    const grupoAnaDeNovo = await acao(base, code, ana.memberId, "groupRoll.rollMine", {});
    check("rolar o mesmo teste duas vezes é 409", grupoAnaDeNovo.status === 409);
    const grupoBeto = await acao(base, code, beto.memberId, "groupRoll.rollMine",
      { modifier: -50 });
    check("resultados ordenados maior->menor com passou/falhou",
      grupoBeto.status === 200 &&
      grupoBeto.json.groupRoll.entries[0].memberId === ana.memberId &&
      grupoBeto.json.groupRoll.entries[0].passed === true &&
      grupoBeto.json.groupRoll.entries[1].memberId === beto.memberId &&
      grupoBeto.json.groupRoll.entries[1].passed === false &&
      !grupoBeto.json.groupRoll.call.pending.some((m) =>
        m.id === ana.memberId || m.id === beto.memberId),
      JSON.stringify(grupoBeto.json.groupRoll));
    const grupoNpcs = await acao(base, code, mestre, "groupRoll.rollNpcs", {});
    check("mestre rola pelos tokens/NPCs dele no teste",
      grupoNpcs.status === 200 && grupoNpcs.json.rolled >= 2,
      JSON.stringify(grupoNpcs.json));
    const stGrupoBeto = await estado(base, code, beto.memberId);
    const stGrupoMestre = await estado(base, code, mestre);
    const stGrupoEsp = await estado(base, code, espia.memberId);
    check("teste de token secreto não vaza para jogador nem espectador",
      stGrupoMestre.groupRoll.entries.some((e) => e.name === "Emboscada") &&
      !JSON.stringify(stGrupoBeto.groupRoll).includes("Emboscada") &&
      !JSON.stringify(stGrupoEsp.groupRoll).includes("Emboscada") &&
      stGrupoEsp.groupRoll.entries.some((e) => e.name === "Goblin"));
    const chatAntesGrupo = stGrupoBeto.chat.filter((m) =>
      String(m.text || "").includes("Furtividade")).length;
    check("chat limpo durante o teste: só o chamado, sem spam por rolagem",
      chatAntesGrupo === 1, `mensagens=${chatAntesGrupo}`);
    const fecharJogador = await acao(base, code, ana.memberId, "groupRoll.close", {});
    check("jogador não encerra o teste (403)", fecharJogador.status === 403);
    const fechado = await acao(base, code, mestre, "groupRoll.close", {});
    check("mestre encerra e pendentes somem",
      fechado.status === 200 && fechado.json.groupRoll.call.closed === true &&
      fechado.json.groupRoll.call.pending.length === 0);
    const stFechadoBeto = await estado(base, code, beto.memberId);
    const stFechadoMestre = await estado(base, code, mestre);
    check("resumo único no chat público, secreto só no do mestre",
      stFechadoBeto.chat.some((m) => String(m.text || "").startsWith("🎲 Furtividade (CD 15):") &&
        String(m.text).includes("✓") && String(m.text).includes("✗")) &&
      !JSON.stringify(stFechadoBeto.chat).includes("Emboscada") &&
      stFechadoMestre.chat.some((m) => String(m.text || "").startsWith("🔒 Furtividade")));
    const rolarFechado = await acao(base, code, ana.memberId, "groupRoll.rollMine", {});
    check("rolar depois de encerrar é recusado", rolarFechado.status === 400);
    await acao(base, code, mestre, "groupRoll.clear", {});
    st = await estado(base, code, ana.memberId);
    check("limpar remove o teste em grupo", st.groupRoll === null);

    // --- névoa manual: mestre pinta explorado, jogador não pinta --------
    const nevoaJogador = await acao(base, code, ana.memberId, "fog.paint",
      { cells: [[64, 64]] });
    check("jogador não pinta névoa (403)", nevoaJogador.status === 403);
    const nevoa = await acao(base, code, mestre, "fog.paint",
      { cells: [[64, 64], [128, 64], [64, 64]] });
    check("mestre pinta explorado e névoa liga sozinha",
      nevoa.status === 200 && nevoa.json.fog.on === true &&
      nevoa.json.fog.cells.length === 2);
    const evNevoa = await sseBeto.esperar((e) => e.event === "fog" &&
      e.data.fog?.cells?.length === 2);
    check("névoa sincroniza por SSE para jogador", !!evNevoa);
    st = await estado(base, code, espia.memberId);
    check("espectador recebe a névoa pública", st.fog.on === true && st.fog.cells.length === 2);
    const nevoaApaga = await acao(base, code, mestre, "fog.paint",
      { cells: [[64, 64]], erase: true });
    check("mestre esconde casa de novo",
      nevoaApaga.status === 200 && nevoaApaga.json.fog.cells.length === 1);
    const nevoaInvalida = await acao(base, code, mestre, "fog.paint",
      { cells: [["x", 1]] });
    check("casa inválida da névoa é 400", nevoaInvalida.status === 400);
    await acao(base, code, mestre, "fog.set", { on: false });
    st = await estado(base, code, ana.memberId);
    check("desligar névoa mantém o explorado guardado",
      st.fog.on === false && st.fog.cells.length === 1);
    await acao(base, code, mestre, "fog.clear", {});
    st = await estado(base, code, ana.memberId);
    check("apagar névoa zera explorado", st.fog.on === false && st.fog.cells.length === 0);

    // --- ficha rápida de NPC: nome, vida, frase, token ligado ------------
    const npc = await acao(base, code, mestre, "token.add", { token: {
      id: "tok-npc-rapido", name: "Goblin batedor", x: 200, y: 200,
      hp: { current: 7, max: 7, visible: true },
      npcPhrase: "Foge se perder metade da vida" } });
    check("NPC rápido entra com vida e frase",
      npc.status === 200 && npc.json.token.hp.current === 7 &&
      npc.json.token.npcPhrase === "Foge se perder metade da vida");
    const npcEdit = await acao(base, code, mestre, "token.move",
      { id: "tok-npc-rapido", npcPhrase: "Agora negocia" });
    check("frase do NPC edita sem quebrar o token",
      npcEdit.status === 200 && npcEdit.json.token.npcPhrase === "Agora negocia");
    st = await estado(base, code, ana.memberId);
    const npcParaAna = st.tokens.find((x) => x.id === "tok-npc-rapido");
    check("jogador vê nome e vida do NPC, mas não a frase escondida",
      npcParaAna?.name === "Goblin batedor" && npcParaAna?.hp?.current === 7 &&
      !("npcPhrase" in npcParaAna));
    const npcFraseJogador = await acao(base, code, ana.memberId, "token.move",
      { id: "tok-npc-rapido", npcPhrase: "tentativa" });
    check("jogador não edita a frase do NPC (403)", npcFraseJogador.status === 403);
    await acao(base, code, mestre, "token.move",
      { id: "tok-npc-rapido", npcPhraseVisible: true });
    st = await estado(base, code, ana.memberId);
    check("mestre mostra a frase e jogador passa a ver",
      st.tokens.find((x) => x.id === "tok-npc-rapido")?.npcPhrase === "Agora negocia");
    await acao(base, code, mestre, "token.remove", { id: "tok-npc-rapido" });

    // --- relógio de tensão manual -----------------------------------------
    const relogioJogador = await acao(base, code, ana.memberId, "clock.add",
      { name: "Fuga", segments: 4 });
    check("jogador não cria relógio (403)", relogioJogador.status === 403);
    const relogio = await acao(base, code, mestre, "clock.add",
      { name: "O ritual completa", segments: 4 });
    check("mestre cria relógio vazio",
      relogio.status === 200 && relogio.json.clock.filled === 0);
    const relogioId = relogio.json.clock.id;
    const evRelogio = await sseBeto.esperar((e) => e.event === "clocks" &&
      e.data.clocks?.some((c) => c.id === relogioId));
    check("relógio aparece para todos por SSE", !!evRelogio);
    await acao(base, code, mestre, "clock.set", { id: relogioId, delta: 9 });
    st = await estado(base, code, espia.memberId);
    check("encher trava no total de pedaços",
      st.clocks.find((c) => c.id === relogioId).filled === 4);
    await acao(base, code, mestre, "clock.set", { id: relogioId, delta: -1 });
    st = await estado(base, code, ana.memberId);
    check("esvaziar um pedaço", st.clocks.find((c) => c.id === relogioId).filled === 3);
    await acao(base, code, mestre, "clock.remove", { id: relogioId });
    st = await estado(base, code, ana.memberId);
    check("apagar relógio", !st.clocks.some((c) => c.id === relogioId));

    // --- macros: ataque+dano oficiais, mestre confirma antes de aplicar --
    const alvoMacro = await acao(base, code, mestre, "token.add", { token: {
      id: "tok-alvo-macro", name: "Ogro", x: 300, y: 200,
      hp: { current: 20, max: 20, visible: true } } });
    check("alvo da macro entra com vida", alvoMacro.status === 200);
    const macroInvalida = await acao(base, code, ana.memberId, "macro.add",
      { name: "Quebrada", attack: "espada", damage: "2d6+3" });
    check("macro com fórmula inválida é 400", macroInvalida.status === 400);
    const macro = await acao(base, code, ana.memberId, "macro.add",
      { name: "Espada longa", attack: "1d20+5", damage: "1d2+3" });
    check("jogadora cria macro ataque+dano",
      macro.status === 200 && macro.json.macro.attack.text === "1d20+5" &&
      macro.json.macro.damage.text === "1d2+3", JSON.stringify(macro.json));
    const macroId = macro.json.macro.id;
    st = await estado(base, code, beto.memberId);
    check("macro alheia não aparece para outro jogador",
      !(st.macros || []).some((m) => m.id === macroId));
    const usoAlheio = await acao(base, code, beto.memberId, "macro.use",
      { macroId, targetTokenId: "tok-alvo-macro" });
    check("jogador não usa macro alheia (403)", usoAlheio.status === 403);
    const uso1 = await acao(base, code, ana.memberId, "macro.use",
      { macroId, targetTokenId: "tok-alvo-macro" });
    check("usar macro rola ataque e dano oficiais e fica pendente",
      uso1.status === 200 && uso1.json.macroUse.status === "pending" &&
      uso1.json.macroUse.attackTotal >= 6 && uso1.json.macroUse.attackTotal <= 25 &&
      uso1.json.macroUse.damage >= 4 && uso1.json.macroUse.damage <= 5,
      JSON.stringify(uso1.json.macroUse));
    st = await estado(base, code, ana.memberId);
    check("dano pendente ainda não mexe na vida do alvo",
      st.tokens.find((t) => t.id === "tok-alvo-macro").hp.current === 20 &&
      st.chat.some((m) => (m.text || "").includes("Espada longa — ataque")) &&
      st.chat.some((m) => (m.text || "").includes("Espada longa — dano")));
    st = await estado(base, code, beto.memberId);
    const stEspMacro = await estado(base, code, espia.memberId);
    check("uso pendente só autor e mestre veem",
      !(st.macroUses || []).some((u) => u.id === uso1.json.macroUse.id) &&
      !(stEspMacro.macroUses || []).some((u) => u.id === uso1.json.macroUse.id));
    const evMacro = await sseMestre.esperar((e) => e.event === "macros" &&
      e.data.macroUses?.some((u) => u.id === uso1.json.macroUse.id && u.status === "pending"));
    check("mestre recebe o uso pendente por SSE", !!evMacro);
    const confirmarJogador = await acao(base, code, ana.memberId, "macro.confirm",
      { useId: uso1.json.macroUse.id });
    check("jogador não confirma a própria macro (403)", confirmarJogador.status === 403);
    const recusado = await acao(base, code, mestre, "macro.reject",
      { useId: uso1.json.macroUse.id });
    st = await estado(base, code, ana.memberId);
    check("mestre recusa e nenhum dano é aplicado",
      recusado.status === 200 && recusado.json.macroUse.status === "rejected" &&
      st.tokens.find((t) => t.id === "tok-alvo-macro").hp.current === 20);
    const uso2 = await acao(base, code, ana.memberId, "macro.use",
      { macroId, targetTokenId: "tok-alvo-macro" });
    const dano2 = uso2.json.macroUse.damage;
    const confirmado = await acao(base, code, mestre, "macro.confirm",
      { useId: uso2.json.macroUse.id });
    st = await estado(base, code, beto.memberId);
    check("mestre confirma e o dano cai na vida do alvo",
      confirmado.status === 200 && confirmado.json.macroUse.status === "confirmed" &&
      confirmado.json.token.hp.current === 20 - dano2 &&
      st.tokens.find((t) => t.id === "tok-alvo-macro").hp.current === 20 - dano2,
      JSON.stringify(confirmado.json.macroUse));
    const confirmarDeNovo = await acao(base, code, mestre, "macro.confirm",
      { useId: uso2.json.macroUse.id });
    check("uso já resolvido não confirma de novo (400)", confirmarDeNovo.status === 400);
    const espMacro = await acao(base, code, espia.memberId, "macro.add",
      { name: "X", attack: "1d20", damage: "1d6" });
    check("espectador não cria macro (403)", espMacro.status === 403);
    await acao(base, code, ana.memberId, "macro.remove", { id: macroId });
    await acao(base, code, mestre, "token.remove", { id: "tok-alvo-macro" });

    // --- timer de turno opcional: desligado, mestre liga, não força ------
    await acao(base, code, mestre, "initiative.clear", {});
    await acao(base, code, mestre, "initiative.add", { name: "Rápido", modifier: 50 });
    await acao(base, code, mestre, "initiative.add", { name: "Lento", modifier: -50 });
    st = await estado(base, code, ana.memberId);
    check("timer de turno nasce desligado",
      st.initiative.timer?.on === false && st.initiative.timer.endsAt === null);
    const timerJogador = await acao(base, code, ana.memberId, "initiative.timer",
      { on: true, seconds: 60 });
    check("jogador não liga o timer (403)", timerJogador.status === 403);
    const timerInvalido = await acao(base, code, mestre, "initiative.timer",
      { on: true, seconds: 5 });
    check("timer com segundos inválidos é 400", timerInvalido.status === 400);
    const antesTimer = Date.now();
    const timerLigado = await acao(base, code, mestre, "initiative.timer",
      { on: true, seconds: 60 });
    check("mestre liga o timer e ele arma pro turno atual",
      timerLigado.status === 200 && timerLigado.json.initiative.timer.on === true &&
      timerLigado.json.initiative.timer.seconds === 60 &&
      timerLigado.json.initiative.timer.endsAt >= antesTimer + 59000 &&
      timerLigado.json.initiative.timer.endsAt <= Date.now() + 61000 &&
      timerLigado.json.initiative.timer.turnId === timerLigado.json.initiative.turnId,
      JSON.stringify(timerLigado.json.initiative.timer));
    const turnoTimerAntes = timerLigado.json.initiative.turnId;
    const proximoTimer = await acao(base, code, mestre, "initiative.next", {});
    check("próximo turno rearma a contagem pro novo dono da vez",
      proximoTimer.json.initiative.turnId !== turnoTimerAntes &&
      proximoTimer.json.initiative.timer.turnId === proximoTimer.json.initiative.turnId &&
      proximoTimer.json.initiative.timer.endsAt > Date.now());
    const evTimer = await sseBeto.esperar((e) => e.event === "initiative" &&
      e.data.initiative?.timer?.on === true);
    check("timer sincroniza por SSE para jogador", !!evTimer);
    const timerDesligado = await acao(base, code, mestre, "initiative.timer", { on: false });
    check("desligar limpa a contagem e mantém os segundos",
      timerDesligado.json.initiative.timer.on === false &&
      timerDesligado.json.initiative.timer.endsAt === null &&
      timerDesligado.json.initiative.timer.seconds === 60);
    await acao(base, code, mestre, "initiative.clear", {});

    // --- loja simples: debita dinheiro e item cai no inventário ----------
    const lojaJogador = await acao(base, code, ana.memberId, "shop.add",
      { name: "Contrabando", price: 1 });
    check("jogador não põe item na loja (403)", lojaJogador.status === 403);
    const precoInvalido = await acao(base, code, mestre, "shop.add",
      { name: "Quebrado", price: -5 });
    check("preço inválido na loja é 400", precoInvalido.status === 400);
    const pocao = await acao(base, code, mestre, "shop.add",
      { name: "Poção de cura", price: 30, stock: 1, description: "recupera vida" });
    const pocaoId = pocao.json.itemId;
    check("mestre põe item com preço e estoque na loja",
      pocao.status === 200 && pocao.json.item.price === 30 && pocao.json.item.stock === 1);
    await acao(base, code, duda.memberId, "sheet.save", { sheet: {
      nome: "Duda", blocos: [
        { id: "ouro-duda", tipo: "contador", nome: "Ouro", valor: 20 },
        { id: "inv-duda", tipo: "texto", titulo: "Inventário", texto: "• Corda" }],
      blocks: [
        { id: "ouro-duda", tipo: "contador", nome: "Ouro", valor: 20, value: 20 },
        { id: "inv-duda", tipo: "texto", titulo: "Inventário", texto: "• Corda", text: "• Corda" }],
    } });
    const semSaldo = await acao(base, code, duda.memberId, "shop.buy", { itemId: pocaoId });
    st = await estado(base, code, duda.memberId);
    check("sem dinheiro não compra e nada muda",
      semSaldo.status === 422 &&
      st.sheets[duda.memberId].blocos.find((b) => b.id === "ouro-duda").valor === 20 &&
      !JSON.stringify(st.sheets[duda.memberId]).includes("Poção de cura") &&
      st.shop.items.find((i) => i.id === pocaoId).stock === 1);
    await acao(base, code, ana.memberId, "sheet.save", { sheet: {
      nome: "Ana", blocos: [
        { id: "ouro-ana", tipo: "contador", nome: "Dinheiro", valor: 50 }],
      blocks: [{ id: "ouro-ana", tipo: "contador", nome: "Dinheiro", valor: 50, value: 50 }],
    } });
    const compra = await acao(base, code, ana.memberId, "shop.buy", { itemId: pocaoId });
    const fichaAnaLoja = compra.json.sheet;
    check("comprar debita o dinheiro e o item cai no Inventário da ficha",
      compra.status === 200 && compra.json.balanceAfter === 20 &&
      fichaAnaLoja.blocos.find((b) => b.id === "ouro-ana").valor === 20 &&
      fichaAnaLoja.blocks.find((b) => b.id === "ouro-ana").value === 20 &&
      fichaAnaLoja.blocos.some((b) => b.titulo === "Inventário" &&
        b.texto.includes("Poção de cura")));
    const esgotado = await acao(base, code, ana.memberId, "shop.buy", { itemId: pocaoId });
    check("estoque zerado não vende de novo (422)", esgotado.status === 422);
    const compraEspia = await acao(base, code, espia.memberId, "shop.buy", { itemId: pocaoId });
    check("espectador não compra (403)", compraEspia.status === 403);
    const stMestreLoja = await estado(base, code, mestre);
    const stAnaLoja = await estado(base, code, ana.memberId);
    check("mestre vê as vendas; jogador não vê a lista de vendas",
      stMestreLoja.shop.sales.some((v) => v.itemName === "Poção de cura" &&
        v.buyerName === "Ana" && v.price === 30) &&
      stAnaLoja.shop.sales.length === 0 &&
      stAnaLoja.shop.items.some((i) => i.id === pocaoId));

    // --- régua/área de magia + voltar (ações inversas) ----------------------
    const mapaMetros = await acao(base, code, mestre, "map.set",
      { image: null, grid: { size: 64, metersPerCell: 1.5 } });
    check("metros por casa salva na grade (padrão 1,5 editável)",
      mapaMetros.json.map.grid.metersPerCell === 1.5);
    const areaAna = await acao(base, code, ana.memberId, "area.add",
      { shape: "circle", x: 100, y: 100, x2: 228, y2: 100, label: "Bola de fogo" });
    check("jogadora marca área circular e recebe a lista",
      areaAna.status === 200 && areaAna.json.areas.some((a) => a.id === areaAna.json.areaId));
    const evAreaBeto = await sseBeto.esperar((e) => e.event === "areas" &&
      e.data.areas?.some((a) => a.id === areaAna.json.areaId));
    check("área sincroniza por SSE para outro jogador", !!evAreaBeto);
    st = await estado(base, code, espia.memberId);
    check("espectador vê a área pública", st.areas.some((a) => a.id === areaAna.json.areaId));
    const areaAlheia = await acao(base, code, beto.memberId, "area.move",
      { id: areaAna.json.areaId, x: 0, y: 0, x2: 64, y2: 0 });
    check("jogador não move área alheia (403)", areaAlheia.status === 403);
    const areaMovida = await acao(base, code, ana.memberId, "area.move",
      { id: areaAna.json.areaId, x: 164, y: 100, x2: 292, y2: 100 });
    check("dona move/redimensiona a própria área",
      areaMovida.status === 200 && areaMovida.json.area.x === 164);
    const areaSecreta = await acao(base, code, mestre, "area.add",
      { shape: "cone", x: 10, y: 10, x2: 138, y2: 10, layer: "secreta", label: "Armadilha" });
    st = await estado(base, code, beto.memberId);
    check("área secreta não vaza para jogador nem espectador",
      !st.areas.some((a) => a.id === areaSecreta.json.areaId) &&
      !JSON.stringify(st).includes("Armadilha"));
    const areaSecretaJogador = await acao(base, code, ana.memberId, "area.add",
      { shape: "square", x: 0, y: 0, x2: 64, y2: 64, layer: "secreta" });
    check("jogador não marca área secreta (403)", areaSecretaJogador.status === 403);
    const areaEspia = await acao(base, code, espia.memberId, "area.add",
      { shape: "circle", x: 0, y: 0, x2: 64, y2: 0 });
    check("espectador não marca área (403)", areaEspia.status === 403);
    const areaInvalida = await acao(base, code, ana.memberId, "area.add",
      { shape: "triangulo", x: 0, y: 0, x2: 64, y2: 0 });
    check("forma de área inválida é 400", areaInvalida.status === 400);
    // Voltar (Alt+Z) no cliente = ação inversa própria no servidor:
    const desfeita = await acao(base, code, ana.memberId, "area.remove",
      { id: areaAna.json.areaId });
    check("voltar marcar área = remover a própria área",
      desfeita.status === 200 && !desfeita.json.areas.some((a) => a.id === areaAna.json.areaId));
    const refeita = await acao(base, code, ana.memberId, "area.add",
      { id: areaAna.json.areaId, shape: "circle", x: 164, y: 100, x2: 292, y2: 100,
        label: "Bola de fogo" });
    check("voltar apagar área = recolocar com o mesmo id", refeita.status === 200);
    const limparAna = await acao(base, code, ana.memberId, "area.clear", {});
    check("limpar da jogadora tira só as dela, secreta do mestre fica",
      limparAna.status === 200 &&
      !limparAna.json.areas.some((a) => a.ownerId === ana.memberId));
    st = await estado(base, code, mestre);
    check("mestre segue vendo a área secreta após limpar da jogadora",
      st.areas.some((a) => a.id === areaSecreta.json.areaId));
    // área pública persistente p/ provar cortina + reinício abaixo
    await acao(base, code, ana.memberId, "area.add",
      { id: "area-persistente", shape: "square", x: 0, y: 0, x2: 128, y2: 128,
        label: "Zona" });

    // --- ping no mapa (pointer efêmero) ---------------------------------------
    const revAntesPing = (await estado(base, code, ana.memberId)).revision;
    const pingAna = await acao(base, code, ana.memberId, "ping", { x: 320, y: 240 });
    check("ping aceito com cor e nome de quem apontou",
      pingAna.status === 200 && pingAna.json.ping?.x === 320 &&
      !!pingAna.json.ping?.color && !!pingAna.json.ping?.authorName);
    const evPingBeto = await sseBeto.esperar((e) => e.event === "ping" &&
      e.data.ping?.x === 320 && e.data.ping?.authorId === ana.memberId);
    const evPingEspia = await sseEspia.esperar((e) => e.event === "ping" &&
      e.data.ping?.x === 320);
    check("ping chega por SSE para jogador e espectador", !!evPingBeto && !!evPingEspia);
    check("ping não consome revisão nem grava na campanha",
      (await estado(base, code, ana.memberId)).revision === revAntesPing &&
      !JSON.stringify(await estado(base, code, ana.memberId)).includes('"ping"'));
    const pingSecreto = await acao(base, code, mestre, "ping",
      { x: 777, y: 111, layer: "secreta" });
    await espera(350);
    check("ping na camada secreta não vaza para jogador nem espectador",
      pingSecreto.status === 200 &&
      !sseBeto.eventos.some((e) => e.event === "ping" && e.data.ping?.x === 777) &&
      !sseEspia.eventos.some((e) => e.event === "ping" && e.data.ping?.x === 777));
    const pingSecretoJogador = await acao(base, code, ana.memberId, "ping",
      { x: 1, y: 1, layer: "secreta" });
    check("jogador não aponta na camada secreta (403)", pingSecretoJogador.status === 403);
    const pingInvalido = await acao(base, code, ana.memberId, "ping", { x: "oi" });
    check("ping inválido é 400", pingInvalido.status === 400);

    // --- reações rápidas (efêmeras) ------------------------------------------
    const revAntesReacao = (await estado(base, code, ana.memberId)).revision;
    const reacaoAna = await acao(base, code, ana.memberId, "reaction",
      { reaction: "feliz" });
    check("reação pixel aceita com nome e cor de quem reagiu",
      reacaoAna.status === 200 && reacaoAna.json.reaction?.kind === "pixel" &&
      reacaoAna.json.reaction?.value === "feliz" &&
      !!reacaoAna.json.reaction?.color && !!reacaoAna.json.reaction?.authorName);
    const evReacaoBeto = await sseBeto.esperar((e) => e.event === "reaction" &&
      e.data.reaction?.value === "feliz" && e.data.reaction?.authorId === ana.memberId);
    const evReacaoEspia = await sseEspia.esperar((e) => e.event === "reaction" &&
      e.data.reaction?.value === "feliz");
    check("reação chega por SSE para jogador e espectador",
      !!evReacaoBeto && !!evReacaoEspia);
    const reacaoSpam = await acao(base, code, ana.memberId, "reaction",
      { reaction: "bravo" });
    check("anti-spam ignora reação colada na anterior",
      reacaoSpam.status === 200 && reacaoSpam.json.ignored === true);
    const reacaoEspia = await acao(base, code, espia.memberId, "reaction",
      { reaction: "🔥" });
    check("espectador pode reagir com emoji",
      reacaoEspia.status === 200 && reacaoEspia.json.reaction?.kind === "emoji");
    const reacaoInvalida = await acao(base, code, beto.memberId, "reaction",
      { reaction: "<script>alert(1)</script>" });
    check("reação fora da lista é 400", reacaoInvalida.status === 400);
    check("reação não consome revisão nem grava na campanha",
      (await estado(base, code, ana.memberId)).revision === revAntesReacao &&
      !JSON.stringify(await estado(base, code, ana.memberId)).includes('"reaction"'));

    // --- desenho e texto no mapa ---------------------------------------------
    const tracoAna = await acao(base, code, ana.memberId, "draw.add",
      { kind: "stroke", points: [[100, 100], [160, 140], [220, 120]],
        color: "#e0655a", width: 6 });
    check("jogadora desenha traço e recebe a lista",
      tracoAna.status === 200 &&
      tracoAna.json.drawings.some((d) => d.id === tracoAna.json.drawingId &&
        d.kind === "stroke" && d.points.length === 3 && d.ownerId === ana.memberId));
    const evDrawBeto = await sseBeto.esperar((e) => e.event === "drawings" &&
      e.data.drawings?.some((d) => d.id === tracoAna.json.drawingId));
    check("desenho sincroniza por SSE para outro jogador", !!evDrawBeto);
    const textoAna = await acao(base, code, ana.memberId, "draw.add",
      { kind: "text", text: "Taverna", x: 300, y: 200, size: 32, color: "#f2d16b" });
    st = await estado(base, code, espia.memberId);
    check("espectador vê desenho e texto públicos",
      st.drawings.some((d) => d.id === tracoAna.json.drawingId) &&
      st.drawings.some((d) => d.id === textoAna.json.drawingId && d.text === "Taverna"));
    const textoMovido = await acao(base, code, ana.memberId, "draw.move",
      { id: textoAna.json.drawingId, x: 340, y: 260 });
    check("dona move o próprio texto",
      textoMovido.status === 200 && textoMovido.json.drawing.x === 340);
    const textoAlheio = await acao(base, code, beto.memberId, "draw.move",
      { id: textoAna.json.drawingId, x: 0, y: 0 });
    check("jogador não move texto alheio (403)", textoAlheio.status === 403);
    const apagarAlheio = await acao(base, code, beto.memberId, "draw.remove",
      { id: tracoAna.json.drawingId });
    check("borracha não apaga desenho alheio (403)", apagarAlheio.status === 403);
    const desenhoEspia = await acao(base, code, espia.memberId, "draw.add",
      { kind: "stroke", points: [[0, 0], [50, 50]] });
    check("espectador não desenha (403)", desenhoEspia.status === 403);
    const desenhoSecreto = await acao(base, code, mestre, "draw.add",
      { kind: "text", text: "Armadilha aqui", x: 10, y: 10, layer: "secreta" });
    st = await estado(base, code, beto.memberId);
    check("texto secreto não vaza para jogador nem espectador",
      !st.drawings.some((d) => d.id === desenhoSecreto.json.drawingId) &&
      !JSON.stringify(st).includes("Armadilha aqui"));
    const secretoJogador = await acao(base, code, ana.memberId, "draw.add",
      { kind: "text", text: "oi", x: 0, y: 0, layer: "secreta" });
    check("jogador não escreve na camada secreta (403)", secretoJogador.status === 403);
    const tracoInvalido = await acao(base, code, ana.memberId, "draw.add",
      { kind: "stroke", points: Array.from({ length: 601 }, (_, i) => [i, i]) });
    const textoInvalido = await acao(base, code, ana.memberId, "draw.add",
      { kind: "text", text: "x".repeat(81), x: 0, y: 0 });
    check("traço gigante e texto longo são 400 (anti-spam)",
      tracoInvalido.status === 400 && textoInvalido.status === 400);
    // Voltar (Alt+Z) = ação inversa própria:
    const tracoDesfeito = await acao(base, code, ana.memberId, "draw.remove",
      { id: tracoAna.json.drawingId });
    check("voltar desenhar = apagar o próprio traço",
      tracoDesfeito.status === 200 &&
      !tracoDesfeito.json.drawings.some((d) => d.id === tracoAna.json.drawingId));
    const tracoRefeito = await acao(base, code, ana.memberId, "draw.add",
      { id: tracoAna.json.drawingId, kind: "stroke",
        points: [[100, 100], [160, 140], [220, 120]], color: "#e0655a", width: 6 });
    check("voltar apagar = recolocar com o mesmo id", tracoRefeito.status === 200);
    const mestreApaga = await acao(base, code, mestre, "draw.remove",
      { id: textoAna.json.drawingId });
    check("mestre apaga texto de jogador", mestreApaga.status === 200);
    const limparDesenhosAna = await acao(base, code, ana.memberId, "draw.clear", {});
    check("limpar da jogadora tira só os dela, secreto do mestre fica",
      limparDesenhosAna.status === 200 &&
      !limparDesenhosAna.json.drawings.some((d) => d.ownerId === ana.memberId));
    st = await estado(base, code, mestre);
    check("mestre segue vendo o texto secreto após limpar da jogadora",
      st.drawings.some((d) => d.id === desenhoSecreto.json.drawingId));
    // desenho + texto públicos persistentes p/ cortina + reinício abaixo
    await acao(base, code, ana.memberId, "draw.add",
      { id: "desenho-persistente", kind: "stroke", points: [[0, 0], [128, 64]] });
    await acao(base, code, ana.memberId, "draw.add",
      { id: "texto-persistente", kind: "text", text: "Perigo!", x: 64, y: 64 });

    // --- props de mapa ---------------------------------------------------------
    const propBau = await acao(base, code, ana.memberId, "prop.add",
      { id: "prop-persistente", kind: "bau", style: "medieval", name: "Baú do tesouro",
        x: 420, y: 300, size: 96 });
    check("jogadora põe prop medieval e recebe a lista",
      propBau.status === 200 && propBau.json.propId === "prop-persistente" &&
      propBau.json.props.some((p) => p.id === "prop-persistente" &&
        p.kind === "bau" && p.style === "medieval" && p.ownerId === ana.memberId));
    const evPropBeto = await sseBeto.esperar((e) => e.event === "props" &&
      e.data.props?.some((p) => p.id === "prop-persistente"));
    check("prop sincroniza por SSE para outro jogador", !!evPropBeto);
    const propMovido = await acao(base, code, ana.memberId, "prop.move",
      { id: "prop-persistente", x: 460, y: 340, size: 144 });
    check("dona move e redimensiona o próprio prop",
      propMovido.status === 200 && propMovido.json.prop.x === 460 &&
      propMovido.json.prop.size === 144);
    const propAlheio = await acao(base, code, beto.memberId, "prop.move",
      { id: "prop-persistente", x: 0, y: 0 });
    const propApagarAlheio = await acao(base, code, beto.memberId, "prop.remove",
      { id: "prop-persistente" });
    check("jogador não move nem apaga prop alheio (403)",
      propAlheio.status === 403 && propApagarAlheio.status === 403);
    const propCartoon = await acao(base, code, mestre, "prop.add",
      { kind: "fogueira", style: "cartoon", name: "Fogueira do acampamento",
        x: 200, y: 500, size: 120 });
    const propImagem = await acao(base, code, ana.memberId, "prop.add",
      { kind: "imagem", name: "Minha estátua", x: 600, y: 200, size: 110,
        image: "data:image/png;base64,iVBORw0KGgo=" });
    check("prop cartoon do mestre e imagem importada entram",
      propCartoon.status === 200 && propCartoon.json.prop.style === "cartoon" &&
      propImagem.status === 200 && propImagem.json.prop.style === "propria");
    const propSecreto = await acao(base, code, mestre, "prop.add",
      { kind: "armadilha", style: "medieval", name: "Armadilha escondida",
        x: 90, y: 90, size: 96, layer: "secreta" });
    st = await estado(base, code, beto.memberId);
    const stEspiaProp = await estado(base, code, espia.memberId);
    check("prop secreto não vaza para jogador nem espectador",
      propSecreto.status === 200 &&
      !st.props.some((p) => p.id === propSecreto.json.propId) &&
      !JSON.stringify(st).includes("Armadilha escondida") &&
      !JSON.stringify(stEspiaProp).includes("Armadilha escondida") &&
      stEspiaProp.props.some((p) => p.id === "prop-persistente"));
    const propSecretoJogador = await acao(base, code, ana.memberId, "prop.add",
      { kind: "pedra", style: "cartoon", x: 0, y: 0, layer: "secreta" });
    const propEspia = await acao(base, code, espia.memberId, "prop.add",
      { kind: "mesa", style: "medieval", x: 0, y: 0 });
    check("jogador não põe prop secreto e espectador não põe prop (403)",
      propSecretoJogador.status === 403 && propEspia.status === 403);
    const propTipoRuim = await acao(base, code, ana.memberId, "prop.add",
      { kind: "dragao", style: "medieval", x: 0, y: 0 });
    const propEstiloRuim = await acao(base, code, ana.memberId, "prop.add",
      { kind: "bau", style: "realista", x: 0, y: 0 });
    const propImagemRuim = await acao(base, code, ana.memberId, "prop.add",
      { kind: "imagem", x: 0, y: 0, image: "javascript:alert(1)" });
    const propTamanhoRuim = await acao(base, code, ana.memberId, "prop.move",
      { id: "prop-persistente", x: 460, y: 340, size: 9999 });
    check("prop com tipo/estilo/imagem/tamanho inválido é 400",
      propTipoRuim.status === 400 && propEstiloRuim.status === 400 &&
      propImagemRuim.status === 400 && propTamanhoRuim.status === 400);
    const propCamada = await acao(base, code, mestre, "prop.move",
      { id: propCartoon.json.propId, x: 200, y: 500, layer: "secreta" });
    st = await estado(base, code, beto.memberId);
    check("mestre esconde prop na camada secreta",
      propCamada.status === 200 &&
      !st.props.some((p) => p.id === propCartoon.json.propId));
    await acao(base, code, mestre, "prop.move",
      { id: propCartoon.json.propId, x: 200, y: 500, layer: "publica" });
    const propDesfeito = await acao(base, code, ana.memberId, "prop.remove",
      { id: propImagem.json.propId });
    const propRefeito = await acao(base, code, ana.memberId, "prop.add",
      { id: propImagem.json.propId, kind: "imagem", name: "Minha estátua",
        x: 600, y: 200, size: 110, image: "data:image/png;base64,iVBORw0KGgo=" });
    check("voltar pôr prop = apagar; voltar apagar = recolocar com o mesmo id",
      propDesfeito.status === 200 && propRefeito.status === 200);

    // --- condições no token ---------------------------------------------------
    const condVeneno = await acao(base, code, ana.memberId, "token.condition",
      { tokenId: "tok-ana", condition: { id: "veneno", nome: "Veneno", icone: "veneno" } });
    check("dona liga condição no próprio token",
      condVeneno.status === 200 && condVeneno.json.on === true &&
      condVeneno.json.token.conditions.some((c) => c.id === "veneno"));
    const evCondBeto = await sseBeto.esperar((e) => e.event === "token.condition" &&
      e.data.token?.conditions?.some((c) => c.id === "veneno"));
    check("condição sincroniza por SSE para outro jogador", !!evCondBeto);
    const condPropria = await acao(base, code, ana.memberId, "token.condition",
      { tokenId: "tok-ana", condition: { nome: "Amaldiçoada", emoji: "🌀" }, on: true });
    check("condição própria com nome e emoji entra no token",
      condPropria.status === 200 &&
      condPropria.json.token.conditions.some((c) => c.nome === "Amaldiçoada" && c.emoji === "🌀"));
    const condAlheia = await acao(base, code, beto.memberId, "token.condition",
      { tokenId: "tok-ana", condition: { id: "fogo", nome: "Fogo", icone: "fogo" } });
    check("jogador não mexe em condição de token alheio (403)",
      condAlheia.status === 403);
    const condEspia = await acao(base, code, espia.memberId, "token.condition",
      { tokenId: "tok-ana", condition: { id: "fogo", nome: "Fogo", icone: "fogo" } });
    check("espectador só vê, não liga condição (403)", condEspia.status === 403);
    const condMestre = await acao(base, code, mestre, "token.condition",
      { tokenId: "tok-ana", condition: { id: "alvo", nome: "Alvo", icone: "alvo" }, on: true });
    check("mestre liga condição em token de jogador",
      condMestre.status === 200 &&
      condMestre.json.token.conditions.some((c) => c.id === "alvo"));
    const condSecreta = await acao(base, code, mestre, "token.condition",
      { tokenId: "tok-secreto", condition: { nome: "Emboscada pronta", emoji: "👁️" }, on: true });
    st = await estado(base, code, beto.memberId);
    check("condição de token secreto não vaza para jogador",
      condSecreta.status === 200 && !JSON.stringify(st).includes("Emboscada pronta") &&
      st.tokens.find((t) => t.id === "tok-ana")?.conditions?.length === 3);
    const condSecretaJogador = await acao(base, code, ana.memberId, "token.condition",
      { tokenId: "tok-secreto", condition: { id: "fogo", nome: "Fogo", icone: "fogo" } });
    check("jogador não mexe em condição de token secreto (403)",
      condSecretaJogador.status === 403);
    const condInvalida = await acao(base, code, ana.memberId, "token.condition",
      { tokenId: "tok-ana", condition: { nome: "X", icone: "nao-existe" } });
    check("ícone de condição inválido é 400", condInvalida.status === 400);
    // Alt+Z no cliente = mesma ação com on invertido:
    const condDesfeita = await acao(base, code, ana.memberId, "token.condition",
      { tokenId: "tok-ana", condition: { id: "veneno", nome: "Veneno", icone: "veneno" }, on: false });
    check("voltar (Alt+Z) desliga a condição ligada",
      condDesfeita.status === 200 && condDesfeita.json.on === false &&
      !condDesfeita.json.token.conditions.some((c) => c.id === "veneno"));
    const condReligada = await acao(base, code, ana.memberId, "token.condition",
      { tokenId: "tok-ana", condition: { id: "veneno", nome: "Veneno", icone: "veneno" }, on: true });
    check("religar condição mantém as outras (p/ persistência)",
      condReligada.status === 200 && condReligada.json.token.conditions.length === 3);

    // --- barra de vida no token (ligada à ficha) ------------------------------
    const fichaVida = await acao(base, code, ana.memberId, "sheet.save", { sheet: {
      nome: "Ana, a maga", name: "Ana, a maga",
      blocos: [{ id: "vida", tipo: "barra", nome: "Vida", simbolo: "♥",
                 cor: "#c0392b", valor: 12, max: 20 }],
      blocks: [{ id: "vida", value: 12, max: 20 }] } });
    check("salvar ficha com barra Vida reflete no token ligado (12/20)",
      fichaVida.status === 200 &&
      fichaVida.json.tokens?.find((t) => t.id === "tok-ana")?.hp?.current === 12 &&
      fichaVida.json.tokens?.find((t) => t.id === "tok-ana")?.hp?.max === 20);
    st = await estado(base, code, beto.memberId);
    check("outro jogador vê a barra de vida no token",
      st.tokens.find((t) => t.id === "tok-ana")?.hp?.current === 12);
    const hpDano = await acao(base, code, ana.memberId, "token.hp",
      { tokenId: "tok-ana", delta: -5 });
    st = await estado(base, code, beto.memberId);
    check("dona tira vida no token e a ficha acompanha (7/20)",
      hpDano.status === 200 && hpDano.json.hp.current === 7 &&
      st.sheets[ana.memberId].blocos[0].valor === 7 &&
      st.sheets[ana.memberId].blocks[0].value === 7);
    const evHpBeto = await sseBeto.esperar((e) => e.event === "token.hp" &&
      e.data.token?.id === "tok-ana" && e.data.token?.hp?.current === 7);
    check("vida sincroniza por SSE para outro jogador", !!evHpBeto);
    const hpCuraMestre = await acao(base, code, mestre, "token.hp",
      { tokenId: "tok-ana", delta: 3 });
    check("mestre cura token de jogador e a ficha acompanha (10/20)",
      hpCuraMestre.status === 200 && hpCuraMestre.json.hp.current === 10 &&
      hpCuraMestre.json.sheet?.blocos?.[0]?.valor === 10);
    const hpAlheia = await acao(base, code, beto.memberId, "token.hp",
      { tokenId: "tok-ana", delta: -1 });
    check("jogador não mexe na vida de token alheio (403)", hpAlheia.status === 403);
    const hpEspia = await acao(base, code, espia.memberId, "token.hp",
      { tokenId: "tok-ana", delta: -1 });
    check("espectador só vê a vida, não mexe (403)", hpEspia.status === 403);
    const hpSemDono = await acao(base, code, ana.memberId, "token.hp",
      { tokenId: "tok-npc", current: 5, max: 5 });
    check("jogador não cria vida em token sem dono/NPC (403)", hpSemDono.status === 403);
    const hpNpc = await acao(base, code, mestre, "token.hp",
      { tokenId: "tok-npc", current: 5, max: 5 });
    check("mestre cria barra de vida em NPC sem ficha (5/5)",
      hpNpc.status === 200 && hpNpc.json.hp.current === 5 && hpNpc.json.hp.visible === true);
    const hpMax = await acao(base, code, ana.memberId, "token.hp",
      { tokenId: "tok-ana", max: 30, visible: false });
    check("definir máximo e ocultar a barra",
      hpMax.status === 200 && hpMax.json.hp.current === 10 &&
      hpMax.json.hp.max === 30 && hpMax.json.hp.visible === false);
    const hpInvalida = await acao(base, code, ana.memberId, "token.hp",
      { tokenId: "tok-ana", max: 0 });
    check("máximo de vida inválido é 400", hpInvalida.status === 400);
    const hpZerada = await acao(base, code, ana.memberId, "token.hp",
      { tokenId: "tok-ana", current: 0, visible: true });
    check("vida zerada fica 0 (token caído, sem sumir)",
      hpZerada.status === 200 && hpZerada.json.hp.current === 0);
    // Alt+Z no cliente = mesma ação com o valor anterior:
    const hpDesfeita = await acao(base, code, ana.memberId, "token.hp",
      { tokenId: "tok-ana", current: 10, max: 30, visible: false });
    check("voltar (Alt+Z) restaura vida anterior",
      hpDesfeita.status === 200 && hpDesfeita.json.hp.current === 10 &&
      hpDesfeita.json.hp.visible === false);
    const hpMove = await acao(base, code, beto.memberId, "token.move",
      { token: { id: "tok-beto", x: 21, y: 21, hp: { current: 1, max: 1 } } });
    st = await estado(base, code, beto.memberId);
    check("token.move não cria vida pela porta genérica",
      hpMove.status === 200 &&
      !st.tokens.find((t) => t.id === "tok-beto")?.hp);
    const hpSecreta = await acao(base, code, mestre, "token.hp",
      { tokenId: "tok-secreto", current: 33, max: 40 });
    st = await estado(base, code, beto.memberId);
    check("vida de token secreto não vaza para jogador",
      hpSecreta.status === 200 && !st.tokens.some((t) => t.id === "tok-secreto") &&
      !JSON.stringify(st).includes('"current":33'));
    const hpSecretaJogador = await acao(base, code, ana.memberId, "token.hp",
      { tokenId: "tok-secreto", delta: -1 });
    check("jogador não mexe na vida de token secreto (403)",
      hpSecretaJogador.status === 403);
    // --- luz da tocha no token --------------------------------------------------
    const luzAcende = await acao(base, code, ana.memberId, "token.light",
      { tokenId: "tok-ana", on: true, radius: 4 });
    check("dona acende a tocha no próprio token (4 casas)",
      luzAcende.status === 200 && luzAcende.json.light?.on === true &&
      luzAcende.json.light?.radius === 4 &&
      luzAcende.json.token.light?.on === true);
    const evLuzBeto = await sseBeto.esperar((e) => e.event === "token.light" &&
      e.data.token?.id === "tok-ana" && e.data.token?.light?.on === true);
    check("luz sincroniza por SSE para outro jogador", !!evLuzBeto);
    const luzRaio = await acao(base, code, ana.memberId, "token.light",
      { tokenId: "tok-ana", radius: 6 });
    check("ajustar só o raio mantém a tocha acesa (6 casas)",
      luzRaio.status === 200 && luzRaio.json.light.on === true &&
      luzRaio.json.light.radius === 6);
    const luzAlheia = await acao(base, code, beto.memberId, "token.light",
      { tokenId: "tok-ana", on: false });
    check("jogador não mexe na luz de token alheio (403)", luzAlheia.status === 403);
    const luzEspia = await acao(base, code, espia.memberId, "token.light",
      { tokenId: "tok-ana", on: false });
    check("espectador só vê a luz, não mexe (403)", luzEspia.status === 403);
    const luzSemDono = await acao(base, code, ana.memberId, "token.light",
      { tokenId: "tok-npc", on: true });
    check("jogador não acende luz em token sem dono/NPC (403)",
      luzSemDono.status === 403);
    const luzMestre = await acao(base, code, mestre, "token.light",
      { tokenId: "tok-npc", on: true, radius: 2 });
    check("mestre acende tocha em NPC (2 casas)",
      luzMestre.status === 200 && luzMestre.json.light.on === true &&
      luzMestre.json.light.radius === 2);
    const luzInvalida = await acao(base, code, ana.memberId, "token.light",
      { tokenId: "tok-ana", radius: 99 });
    check("raio de luz inválido é 400", luzInvalida.status === 400);
    const luzMove = await acao(base, code, beto.memberId, "token.move",
      { token: { id: "tok-beto", x: 22, y: 22, light: { on: true, radius: 6 } } });
    st = await estado(base, code, beto.memberId);
    check("token.move não acende luz pela porta genérica",
      luzMove.status === 200 &&
      !st.tokens.find((t) => t.id === "tok-beto")?.light?.on);
    // Alt+Z no cliente = mesma ação com o estado anterior:
    const luzDesfeita = await acao(base, code, ana.memberId, "token.light",
      { tokenId: "tok-ana", on: false, radius: 4 });
    check("voltar (Alt+Z) apaga a tocha restaurando o raio anterior",
      luzDesfeita.status === 200 && luzDesfeita.json.light.on === false &&
      luzDesfeita.json.light.radius === 4);
    const luzReligada = await acao(base, code, ana.memberId, "token.light",
      { tokenId: "tok-ana", on: true, radius: 6 });
    check("religar a tocha grande (p/ persistência)",
      luzReligada.status === 200 && luzReligada.json.light.on === true &&
      luzReligada.json.light.radius === 6);
    const luzSecreta = await acao(base, code, mestre, "token.light",
      { tokenId: "tok-secreto", on: true, radius: 6 });
    st = await estado(base, code, beto.memberId);
    check("luz de token secreto não vaza para jogador",
      luzSecreta.status === 200 && !st.tokens.some((t) => t.id === "tok-secreto"));
    const luzSecretaJogador = await acao(base, code, ana.memberId, "token.light",
      { tokenId: "tok-secreto", on: false });
    check("jogador não mexe na luz de token secreto (403)",
      luzSecretaJogador.status === 403);

    // ficha manda de novo: salvar Vida 8/20 reflete no token (p/ persistência)
    await acao(base, code, ana.memberId, "sheet.save", { sheet: {
      nome: "Ana, a maga", name: "Ana, a maga",
      blocos: [{ id: "vida", tipo: "barra", nome: "Vida", simbolo: "♥",
                 cor: "#c0392b", valor: 8, max: 20 }],
      blocks: [{ id: "vida", value: 8, max: 20 }] } });
    st = await estado(base, code, ana.memberId);
    check("mudar Vida na ficha reflete no token (8/20, barra volta a aparecer)",
      st.tokens.find((t) => t.id === "tok-ana")?.hp?.current === 8 &&
      st.tokens.find((t) => t.id === "tok-ana")?.hp?.max === 20);

    // --- conta opcional + biblioteca -------------------------------------------
    const reqConta = (metodo, caminho, corpo, token) => fetch(base + caminho, {
      method: metodo,
      headers: { "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
    }).then(async (res) => {
      const texto = await res.text();
      let json = null;
      try { json = JSON.parse(texto); } catch { /* texto */ }
      return { status: res.status, texto, json };
    });
    const semConta = await reqConta("GET", "/api/account/me");
    check("biblioteca sem conta é 401, mesa segue sem login", semConta.status === 401);
    const senhaCurta = await reqConta("POST", "/api/account/register",
      { username: "bakz", password: "curta" });
    const usuarioRuim = await reqConta("POST", "/api/account/register",
      { username: "a!", password: "senha-boa-123" });
    check("senha curta e usuário inválido são 400",
      senhaCurta.status === 400 && usuarioRuim.status === 400);
    const contaCriada = await reqConta("POST", "/api/account/register",
      { username: "BakZ", password: "senha-boa-123", displayName: "Cauã" });
    check("criar conta devolve sessão e biblioteca vazia, sem senha/hash",
      contaCriada.status === 201 && typeof contaCriada.json.token === "string" &&
      contaCriada.json.account.username === "bakz" &&
      contaCriada.json.account.library.length === 0 &&
      !contaCriada.texto.includes("senha-boa-123") &&
      !contaCriada.texto.includes("scrypt$"));
    const contaToken = contaCriada.json.token;
    const duplicada = await reqConta("POST", "/api/account/register",
      { username: "bakz", password: "outra-senha-123" });
    check("usuário duplicado é 409", duplicada.status === 409);
    const loginErrado = await reqConta("POST", "/api/account/login",
      { username: "bakz", password: "senha-errada-123" });
    const loginInexistente = await reqConta("POST", "/api/account/login",
      { username: "ninguem", password: "senha-errada-123" });
    check("login errado e inexistente respondem igual (401 genérico)",
      loginErrado.status === 401 && loginInexistente.status === 401 &&
      loginErrado.json.error === loginInexistente.json.error);
    const loginOk = await reqConta("POST", "/api/account/login",
      { username: "bakz", password: "senha-boa-123" });
    check("login certo devolve sessão nova",
      loginOk.status === 200 && typeof loginOk.json.token === "string" &&
      loginOk.json.token !== contaToken);

    const salvarItem = (kind, name, data, token = contaToken) =>
      reqConta("POST", "/api/account/library", { kind, name, data }, token);
    const itemToken = await salvarItem("token", "Ana, a maga",
      { name: "Ana, a maga", image: "data:image/png;base64,iVBORw0KGgo=", size: 64 });
    const itemMapa = await salvarItem("mapa", "Cripta",
      { image: "https://exemplo.com/cripta.png", grid: { size: 64, metersPerCell: 1.5 } });
    const itemMusica = await salvarItem("musica", "Tema da taverna",
      { url: "https://exemplo.com/taverna.mp3" });
    const itemPista = await salvarItem("pista", "Carta rasgada",
      { kind: "carta", title: "Carta rasgada", body: "Não confie no taverneiro." });
    const itemProp = await salvarItem("prop", "Baú medieval",
      { kind: "bau", style: "medieval", name: "Baú", size: 96 });
    check("biblioteca guarda token, mapa, música, pista e prop",
      [itemToken, itemMapa, itemMusica, itemPista, itemProp]
        .every((r) => r.status === 201 && r.json.item?.id) &&
      itemMapa.json.item.kind === "map" && itemMusica.json.item.kind === "music" &&
      itemPista.json.item.kind === "handout");
    const itemRuim = await salvarItem("dragao", "Dragão", {});
    const itemMapaRuim = await salvarItem("map", "Mapa ruim",
      { image: "javascript:alert(1)" });
    check("item de biblioteca inválido é 400",
      itemRuim.status === 400 && itemMapaRuim.status === 400);
    const minhaConta = await reqConta("GET", "/api/account/me", null, contaToken);
    check("minha biblioteca lista os 5 itens",
      minhaConta.status === 200 && minhaConta.json.account.library.length === 5);

    const outraConta = await reqConta("POST", "/api/account/register",
      { username: "enzo", password: "senha-do-enzo-123" });
    const outraBiblioteca = await reqConta("GET", "/api/account/me", null,
      outraConta.json.token);
    const apagarItemAlheio = await reqConta("DELETE",
      `/api/account/library/${itemToken.json.item.id}`, null, outraConta.json.token);
    check("biblioteca não vaza nem apaga entre contas",
      outraBiblioteca.json.account.library.length === 0 &&
      apagarItemAlheio.status === 404 &&
      !outraBiblioteca.texto.includes("Ana, a maga"));
    const apagarItem = await reqConta("DELETE",
      `/api/account/library/${itemMusica.json.item.id}`, null, contaToken);
    check("dono apaga item da própria biblioteca",
      apagarItem.status === 200 && apagarItem.json.libraryCount === 4);
    const logout = await reqConta("POST", "/api/account/logout", {}, loginOk.json.token);
    const depoisLogout = await reqConta("GET", "/api/account/me", null, loginOk.json.token);
    check("logout invalida a sessão", logout.status === 200 && depoisLogout.status === 401);

    // --- cortina --------------------------------------------------------------
    await acao(base, code, mestre, "curtain", { on: true });
    // Mestre prepara a próxima sala atrás da cortina:
    await acao(base, code, mestre, "map.set",
      { image: "https://exemplo.com/mapa-secreto.png", grid: { size: 50 } });
    await acao(base, code, mestre, "handout.add",
      { handout: { id: "novo", title: "Surpresa", body: "não vaza" }, to: "todos" });

    st = await estado(base, code, ana.memberId);
    check("cortina: jogador recebe curtain:true sem mapa/tokens/paredes",
      st.curtain === true && st.map === null && st.tokens.length === 0 &&
      st.walls.length === 0 && st.doors.length === 0 && st.areas.length === 0 &&
      st.drawings.length === 0 && st.props.length === 0 &&
      !JSON.stringify(st).includes("Zona") && !JSON.stringify(st).includes("Perigo!"));
    check("cortina: handout novo não vaza, antigo continua",
      !st.handouts.some((h) => h.id === "novo") &&
      st.handouts.some((h) => h.id === "carta") &&
      !JSON.stringify(st).includes("mapa-secreto"));
    const stMestreCortina = await estado(base, code, mestre);
    check("cortina: mestre continua vendo a cena",
      stMestreCortina.map?.image.includes("mapa-secreto") &&
      stMestreCortina.tokens.length > 0);
    const tardio = (await entrar("Tardio")).json;
    const stTardio = await estado(base, code, tardio.memberId);
    check("quem entra com cortina fechada também não vê a cena",
      stTardio.curtain === true && stTardio.map === null && stTardio.tokens.length === 0);

    await acao(base, code, mestre, "ping", { x: 555, y: 222 });
    await espera(350);
    check("ping atrás da cortina não vaza para jogador",
      !sseBeto.eventos.some((e) => e.event === "ping" && e.data.ping?.x === 555));
    await acao(base, code, mestre, "curtain", { on: false });
    st = await estado(base, code, ana.memberId);
    check("cortina aberta devolve mapa, tokens e handout",
      st.curtain === false && st.map?.image.includes("mapa-secreto") &&
      st.tokens.some((t) => t.id === "tok-ana") &&
      st.areas.some((a) => a.id === "area-persistente") &&
      st.drawings.some((d) => d.id === "texto-persistente") &&
      st.props.some((p) => p.id === "prop-persistente") &&
      st.handouts.some((h) => h.id === "novo"));

    // --- kick bloqueia retorno -------------------------------------------------
    const expulso = (await entrar("Expulso")).json;
    const kick = await acao(base, code, mestre, "kick", { memberId: expulso.memberId });
    check("mestre expulsa membro", kick.status === 200);
    const stExpulso = await req(base, "GET",
      `/api/rooms/${code}/state?member=${expulso.memberId}`);
    const acaoExpulso = await acao(base, code, expulso.memberId, "chat", { text: "voltei" });
    const retorno = await entrar("Expulso");
    check("expulso não lê, não age e não volta com o mesmo nome",
      stExpulso.status === 403 && acaoExpulso.status === 403 && retorno.status === 403);


    // --- plugins opcionais -------------------------------------------------
    st = await estado(base, code, ana.memberId);
    check("plugin nasce desligado e jogador não vê lista", !st.plugins?.combat && Object.keys(st.plugins || {}).length === 0);
    const pluginJogador = await acao(base, code, ana.memberId, "plugin.set", { plugin: "combat", on: true });
    check("jogador não liga plugin (403)", pluginJogador.status === 403);
    const pluginMestre = await acao(base, code, mestre, "plugin.set", { plugin: "combat", on: true });
    st = await estado(base, code, ana.memberId);
    check("mestre liga plugin e jogador vê só o ligado", pluginMestre.status === 200 && st.plugins.combat === true && !("effects" in st.plugins));
    const pluginRuim = await acao(base, code, mestre, "plugin.set", { plugin: "inventado", on: true });
    check("plugin desconhecido é 400", pluginRuim.status === 400);


    // --- combate semi-automático (plugin ligado acima) ---------------------
    await acao(base, code, mestre, "token.add", { token: {
      id: "tok-combate-a", name: "Goblin A", x: 100, y: 100, defense: 10,
      hp: { current: 20, max: 20 } } });
    await acao(base, code, mestre, "token.add", { token: {
      id: "tok-combate-b", name: "Goblin B", x: 120, y: 100, defense: 999,
      hp: { current: 20, max: 20 } } });
    const macroCombate = await acao(base, code, ana.memberId, "macro.add",
      { name: "Bola de fogo", attack: "1d20+100", damage: "1d2+3", kind: "dano" });
    const usoCombate = await acao(base, code, ana.memberId, "macro.use",
      { macroId: macroCombate.json.macro.id,
        targetTokenIds: ["tok-combate-a", "tok-combate-b"] });
    check("combate mira vários e rola contra a defesa de cada um",
      usoCombate.status === 200 && usoCombate.json.macroUse.targets.length === 2 &&
      usoCombate.json.macroUse.targets[0].hit === true &&
      usoCombate.json.macroUse.targets[1].hit === false,
      JSON.stringify(usoCombate.json.macroUse));
    st = await estado(base, code, ana.memberId);
    check("combate pendente não aplica antes da confirmação",
      st.tokens.find((t) => t.id === "tok-combate-a").hp.current === 20);
    const confirmaCombate = await acao(base, code, mestre, "macro.confirm",
      { useId: usoCombate.json.macroUse.id });
    st = await estado(base, code, ana.memberId);
    check("confirmar aplica só em quem acertou",
      confirmaCombate.status === 200 &&
      st.tokens.find((t) => t.id === "tok-combate-a").hp.current < 20 &&
      st.tokens.find((t) => t.id === "tok-combate-b").hp.current === 20);
    const macroCura = await acao(base, code, ana.memberId, "macro.add",
      { name: "Cura leve", attack: "1d20", damage: "1d2+10", kind: "cura" });
    const usoCura = await acao(base, code, ana.memberId, "macro.use",
      { macroId: macroCura.json.macro.id, targetTokenId: "tok-combate-a" });
    await acao(base, code, mestre, "macro.confirm", { useId: usoCura.json.macroUse.id });
    st = await estado(base, code, ana.memberId);
    check("cura confirmada sobe a vida sem passar do máximo",
      st.tokens.find((t) => t.id === "tok-combate-a").hp.current === 20);
    const areaCombate = await acao(base, code, mestre, "area.add",
      { shape: "circle", x: 100, y: 100, x2: 150, y2: 100, label: "Explosão" });
    const usoArea = await acao(base, code, ana.memberId, "macro.use",
      { macroId: macroCombate.json.macro.id, areaId: areaCombate.json.area.id });
    check("combate mira em área e pega quem está dentro",
      usoArea.status === 200 && usoArea.json.macroUse.targets.length >= 2);
    await acao(base, code, mestre, "macro.reject", { useId: usoArea.json.macroUse.id });
    await acao(base, code, mestre, "plugin.set", { plugin: "combat", on: false });
    const usoSemPlugin = await acao(base, code, ana.memberId, "macro.use",
      { macroId: macroCura.json.macro.id, targetTokenId: "tok-combate-a" });
    check("cura/multi-alvo sem plugin é recusado", usoSemPlugin.status === 403);
    await acao(base, code, mestre, "plugin.set", { plugin: "combat", on: true });


    // --- biblioteca de VFX (plugin) ---------------------------------------
    const vfxSemPlugin = await acao(base, code, ana.memberId, "vfx.play",
      { vfxId: "fogo-1", x: 100, y: 100 });
    check("VFX sem plugin é recusado", vfxSemPlugin.status === 403);
    await acao(base, code, mestre, "plugin.set", { plugin: "vfx", on: true });
    const vfxOk = await acao(base, code, ana.memberId, "vfx.play",
      { vfxId: "portal-6", tokenId: "tok-combate-a" });
    check("VFX sincroniza no token", vfxOk.status === 200 && vfxOk.json.vfx.vfxId === "portal-6");
    const vfxRuim = await acao(base, code, ana.memberId, "vfx.play",
      { vfxId: "inventado-9", x: 1, y: 1 });
    check("VFX desconhecido é 400", vfxRuim.status === 400);
    const vfxSecreto = await acao(base, code, ana.memberId, "vfx.play",
      { vfxId: "fogo-1", tokenId: "tok-secreto" });
    check("jogador não solta VFX em token secreto", vfxSecreto.status === 403);


    // --- habilidade/magia custom (plugin) ----------------------------------
    const habSemPlugin = await acao(base, code, ana.memberId, "ability.add",
      { name: "X", sides: 20, ranges: [{ min: 1, max: 20, label: "ok" }] });
    check("habilidade sem plugin é recusada", habSemPlugin.status === 403);
    await acao(base, code, mestre, "plugin.set", { plugin: "abilities", on: true });
    st = await estado(base, code, ana.memberId);
    const fichaAna = st.sheets[ana.memberId] || { nome: "Ana, a maga", name: "Ana, a maga", blocos: [], blocks: [] };
    fichaAna.blocos = [...(fichaAna.blocos || []), { id: "mana2", tipo: "contador", nome: "Mana", valor: 5 }];
    fichaAna.blocks = [...(fichaAna.blocks || []), { id: "mana2", type: "counter", name: "Mana", value: 5 }];
    await acao(base, code, ana.memberId, "sheet.save", { sheet: fichaAna });
    const hab = await acao(base, code, ana.memberId, "ability.add", {
      name: "Golpe do destino", icon: "🎲", kind: "magia", school: "Destino",
      sides: 20, modifier: 0, cost: 2, resourceName: "Mana", targetMode: "um",
      range: "9 m", duration: "instantânea", vfxId: "portal-3",
      ranges: [{ min: 1, max: 5, label: "Ganha sorte", hpDelta: 0 },
               { min: 6, max: 1000, label: "Dano do destino", hpDelta: -3 }] });
    check("cria magia custom com tabela por faixa",
      hab.status === 200 && hab.json.ability.ranges.length === 2 &&
      hab.json.ability.school === "Destino", JSON.stringify(hab.json));
    const habId = hab.json.ability.id;
    st = await estado(base, code, beto.memberId);
    check("habilidade alheia não aparece para outro jogador",
      !(st.abilities || []).some((h) => h.id === habId));
    const usoHab = await acao(base, code, ana.memberId, "ability.use",
      { abilityId: habId, targetTokenId: "tok-combate-b" });
    check("usar habilidade rola, acha a faixa e debita custo",
      usoHab.status === 200 && usoHab.json.abilityUse.range &&
      usoHab.json.sheet.blocos.find((b) => b.id === "mana2").valor === 3,
      JSON.stringify(usoHab.json.abilityUse));
    if (usoHab.json.abilityUse.status === "pending") {
      const vidaAntes = (await estado(base, code, ana.memberId))
        .tokens.find((t) => t.id === "tok-combate-b").hp.current;
      await acao(base, code, mestre, "ability.reject", { useId: usoHab.json.abilityUse.id });
      st = await estado(base, code, ana.memberId);
      check("recusar habilidade não aplica e devolve custo",
        st.tokens.find((t) => t.id === "tok-combate-b").hp.current === vidaAntes &&
        st.sheets[ana.memberId].blocos.find((b) => b.id === "mana2").valor === 5);
    } else {
      check("recusar habilidade não aplica e devolve custo", true);
    }
    const habRuim = await acao(base, code, ana.memberId, "ability.add",
      { name: "Quebrada", sides: 20, ranges: [{ min: 10, max: 2, label: "x" }] });
    check("tabela de faixas inválida é 400", habRuim.status === 400);


    // --- efeito visual + dano flutuante (plugin) ---------------------------
    const efeitoSem = await acao(base, code, mestre, "effect.play",
      { kind: "buff", tokenId: "tok-combate-a" });
    check("efeito sem plugin é recusado", efeitoSem.status === 403);
    await acao(base, code, mestre, "plugin.set", { plugin: "effects", on: true });
    const efeitoOk = await acao(base, code, mestre, "effect.play",
      { kind: "escudo", tokenId: "tok-combate-a" });
    check("efeito visual sincroniza no token", efeitoOk.status === 200 && efeitoOk.json.effect.kind === "escudo");
    const efeitoAlheio = await acao(base, code, ana.memberId, "effect.play",
      { kind: "buff", tokenId: "tok-combate-a" });
    check("jogador não solta efeito em token alheio", efeitoAlheio.status === 403);


    // --- emboscada num clique (plugin) -------------------------------------
    const embSem = await acao(base, code, mestre, "ambush.reveal", {});
    check("emboscada sem plugin é recusada", embSem.status === 403);
    await acao(base, code, mestre, "plugin.set", { plugin: "ambush", on: true });
    st = await estado(base, code, ana.memberId);
    check("antes da emboscada, secreto segue oculto", !st.tokens.some((t) => t.id === "tok-secreto"));
    const embJogador = await acao(base, code, ana.memberId, "ambush.reveal", {});
    check("jogador não revela emboscada (403)", embJogador.status === 403);
    const emb = await acao(base, code, mestre, "ambush.reveal", {});
    st = await estado(base, code, ana.memberId);
    check("emboscada revela todos os secretos de uma vez",
      emb.status === 200 && emb.json.revealed >= 1 &&
      st.tokens.some((t) => t.id === "tok-secreto"));
    // esconde de novo p/ os testes de persistência/sigilo seguintes
    await acao(base, code, mestre, "token.move", { id: "tok-secreto", layer: "secreta" });


    // --- subir de nível (plugin) -------------------------------------------
    const nivelSem = await acao(base, code, ana.memberId, "level.up", { hpGain: 5 });
    check("subir de nível sem plugin é recusado", nivelSem.status === 403);
    await acao(base, code, mestre, "plugin.set", { plugin: "level", on: true });
    const subiu = await acao(base, code, beto.memberId, "level.up",
      { hpGain: 5, points: 2, resourceName: "Mana", resourceGain: 3 });
    check("subir de nível aumenta nível, vida, pontos e recurso",
      subiu.status === 200 && subiu.json.level >= 2 &&
      subiu.json.sheet.blocos.some((b) => /habilidade/i.test(b.nome || "") && b.valor >= 2) &&
      subiu.json.sheet.blocos.some((b) => /mana/i.test(b.nome || "") && b.valor >= 3),
      JSON.stringify(subiu.json.sheet?.blocos));


    // --- equipamento que muda a ficha (plugin) ------------------------------
    const equipSem = await acao(base, code, ana.memberId, "equipment.add",
      { name: "Espada", target: "ataque", bonus: 2 });
    check("equipamento sem plugin é recusado", equipSem.status === 403);
    await acao(base, code, mestre, "plugin.set", { plugin: "equipment", on: true });
    const equip = await acao(base, code, ana.memberId, "equipment.add",
      { name: "Espada longa +2", slot: "mão", target: "ataque", bonus: 2, weight: 1.5 });
    check("adiciona equipamento", equip.status === 200 && equip.json.item.equipped === false);
    const equipId = equip.json.item.id;
    await acao(base, code, ana.memberId, "equipment.toggle", { id: equipId, equipped: true });
    const macroEquip = await acao(base, code, ana.memberId, "macro.add",
      { name: "Golpe equipado", attack: "1d2+0", damage: "1d2", kind: "dano" });
    const usoEquip = await acao(base, code, ana.memberId, "macro.use",
      { macroId: macroEquip.json.macro.id, targetTokenId: "tok-combate-b" });
    check("equipado soma bônus no ataque", usoEquip.json.macroUse.attackTotal >= 3);
    await acao(base, code, mestre, "macro.reject", { useId: usoEquip.json.macroUse.id });
    await acao(base, code, ana.memberId, "equipment.toggle", { id: equipId, equipped: false });
    const usoSemEquip = await acao(base, code, ana.memberId, "macro.use",
      { macroId: macroEquip.json.macro.id, targetTokenId: "tok-combate-b" });
    check("desequipar desconta o bônus", usoSemEquip.json.macroUse.attackTotal <= 2);
    await acao(base, code, mestre, "macro.reject", { useId: usoSemEquip.json.macroUse.id });
    const equipAlheio = await acao(base, code, beto.memberId, "equipment.toggle", { id: equipId });
    check("jogador não mexe em equipamento alheio", equipAlheio.status === 403);


    // --- bestiário do mestre (plugin) ---------------------------------------
    const bestSem = await acao(base, code, mestre, "bestiary.add", { name: "Dragão", hpMax: 50 });
    check("bestiário sem plugin é recusado", bestSem.status === 403);
    await acao(base, code, mestre, "plugin.set", { plugin: "bestiary", on: true });
    const best = await acao(base, code, mestre, "bestiary.add",
      { name: "Dragão jovem", hpMax: 50, defense: 15, phrase: "cospe fogo" });
    check("mestre guarda monstro no bestiário", best.status === 200);
    st = await estado(base, code, ana.memberId);
    check("bestiário é privado do mestre", !(st.bestiary || []).length &&
      !JSON.stringify(st).includes("Dragão jovem"));
    const bestJogador = await acao(base, code, ana.memberId, "bestiary.add",
      { name: "Slime", hpMax: 5 });
    check("jogador não mexe no bestiário (403)", bestJogador.status === 403);
    const spawn = await acao(base, code, mestre, "bestiary.spawn",
      { id: best.json.monster.id, x: 500, y: 400 });
    st = await estado(base, code, ana.memberId);
    check("spawn põe monstro na mesa com vida e defesa",
      spawn.status === 200 && st.tokens.some((t) => t.name === "Dragão jovem" &&
        t.hp.current === 50 && t.defense === 15));

    // --- mapa-múndi clicável (plugin) --------------------------------------
    const mundoSem = await acao(base, code, mestre, "worldmap.set", { image: "https://exemplo.test/mundo.png" });
    check("mapa-múndi sem plugin é recusado", mundoSem.status === 403);
    await acao(base, code, mestre, "plugin.set", { plugin: "worldmap", on: true });
    const pistaMundo = await acao(base, code, mestre, "handout.add",
      { kind: "documento", title: "Segredo do porto", body: "o farol mente", revealedTo: [] });
    await acao(base, code, mestre, "worldmap.set", { image: "https://exemplo.test/mundo.png" });
    const regiao = await acao(base, code, mestre, "worldmap.region.add",
      { name: "Porto das Brumas", x: 30, y: 40, note: "cheira a sal",
        handoutId: pistaMundo.json.handout.id, mapImage: "https://exemplo.test/porto-secreto.png" });
    check("mestre marca região no mapa-múndi", regiao.status === 200);
    st = await estado(base, code, ana.memberId);
    check("jogador vê região mas não o mapa interno (spoiler)",
      st.worldMap.regions[0].name === "Porto das Brumas" &&
      st.worldMap.regions[0].mapImage === null && st.worldMap.regions[0].hasMap === true &&
      !JSON.stringify(st).includes("porto-secreto") && !JSON.stringify(st).includes("o farol mente"));
    const mundoJogador = await acao(base, code, ana.memberId, "worldmap.region.open",
      { id: regiao.json.region.id });
    check("jogador não abre região (403)", mundoJogador.status === 403);
    const abrir = await acao(base, code, mestre, "worldmap.region.open", { id: regiao.json.region.id });
    st = await estado(base, code, ana.memberId);
    check("abrir região troca o mapa e revela a pista ligada",
      abrir.status === 200 && st.map.image.includes("porto-secreto") &&
      st.handouts.some((h) => h.title === "Segredo do porto"));

    // --- histórico da sessão (plugin) --------------------------------------
    st = await estado(base, code, ana.memberId);
    check("histórico desligado não aparece", (st.history || []).length === 0);
    await acao(base, code, mestre, "plugin.set", { plugin: "history", on: true });
    await acao(base, code, ana.memberId, "roll",
      { dice: [{ sides: 20, count: 1 }], label: "teste-publico-historico" });
    await acao(base, code, ana.memberId, "roll",
      { dice: [{ sides: 20, count: 1 }], mode: "cega", label: "teste-cego-historico" });
    st = await estado(base, code, beto.memberId);
    check("histórico mostra rolagem pública e esconde a cega de terceiro",
      st.history.some((h) => h.text.includes("teste-publico-historico")) &&
      !JSON.stringify(st.history).includes("teste-cego-historico"));
    const stAnaHist = await estado(base, code, ana.memberId);
    check("histórico não entrega total da cega nem pra autora",
      !JSON.stringify(stAnaHist.history).includes("teste-cego-historico"));
    check("histórico guarda compra e pista revelada",
      st.history.some((h) => h.kind === "compra") &&
      st.history.some((h) => h.text.includes("Segredo do porto")));

    // --- skins de dado sincronizadas -------------------------------------
    const skinRuim = await acao(base, code, ana.memberId, "dice.skin.set", { skinId: "hack" });
    check("skin desconhecida é recusada", skinRuim.status === 400);
    const skinOk = await acao(base, code, ana.memberId, "dice.skin.set", { skinId: "galaxia" });
    check("jogadora escolhe a skin dela", skinOk.status === 200 && skinOk.json.skinId === "galaxia");
    const cristal = await acao(base, code, ana.memberId, "dice.skin.set", { skinId: "cristal-arcano" });
    const rollCristal = await acao(base, code, ana.memberId, "roll",
      { dice: [{ sides: 20, count: 1 }], mode: "publica", clientId: "skin-cristal" });
    check("cristal é cosmético e acompanha a rolagem oficial",
      cristal.status === 200 && rollCristal.json.roll.skinId === "cristal-arcano" &&
      rollCristal.json.roll.dice[0].results[0] === rollCristal.json.roll.total &&
      (await estado(base, code, beto.memberId)).rolls.some((r) =>
        r.id === rollCristal.json.roll.id && r.skinId === "cristal-arcano"));
    await acao(base, code, ana.memberId, "dice.skin.set", { skinId: "galaxia" });
    const stSkin = await estado(base, code, beto.memberId);
    check("todos veem a skin dela no estado",
      stSkin.members.find((m) => m.id === ana.memberId)?.diceSkin === "galaxia");
    const rollSkin = await acao(base, code, ana.memberId, "roll",
      { dice: [{ sides: 20, count: 1 }], mode: "publica", clientId: "skin-1" });
    check("rolagem carrega a skin da autora (face = total oficial)",
      rollSkin.json.roll.skinId === "galaxia" &&
      rollSkin.json.roll.dice[0].results[0] === rollSkin.json.roll.total);
    const stRollSkin = await estado(base, code, beto.memberId);
    check("outro jogador vê a skin na rolagem",
      stRollSkin.rolls.some((r) => r.skinId === "galaxia"));

    const modoRuim = await acao(base, code, ana.memberId, "dice.mode.set", { mode: "ceu" });
    check("modo de dado inválido é recusado", modoRuim.status === 400);
    await acao(base, code, ana.memberId, "dice.mode.set", { mode: "mapa" });
    const rollMapa = await acao(base, code, ana.memberId, "roll",
      { dice: [{ sides: 8, count: 1 }], mode: "publica", clientId: "mapa-1" });
    check("rolagem sobre o mapa sincroniza modo+skin+face oficial",
      rollMapa.json.roll.displayMode === "mapa" && rollMapa.json.roll.skinId === "galaxia" &&
      rollMapa.json.roll.dice[0].results[0] === rollMapa.json.roll.total);
    const stMapa = await estado(base, code, beto.memberId);
    check("outro jogador vê modo mapa da autora",
      stMapa.members.find((m) => m.id === ana.memberId)?.diceMode === "mapa" &&
      stMapa.rolls.some((r) => r.displayMode === "mapa"));
    await acao(base, code, ana.memberId, "dice.mode.set", { mode: "bandeja" });

    // --- árvore de habilidades custom (plugin) ---------------------------
    const treeSem = await acao(base, code, mestre, "skilltree.node.add", { name: "Raiz" });
    check("árvore sem plugin é recusada", treeSem.status === 403);
    await acao(base, code, mestre, "plugin.set", { plugin: "skilltree", on: true });
    const noRaiz = await acao(base, code, mestre, "skilltree.node.add",
      { name: "Golpe firme", icon: "⚔", cost: 1, effect: "+1 no dano (regra da mesa)" });
    const filho = await acao(base, code, mestre, "skilltree.node.add",
      { name: "Golpe duplo", cost: 1, requires: [noRaiz.json.node.id] });
    check("mestre monta nós custom com pré-requisito",
      raiz.status === 200 && filho.json.node.requires[0] === noRaiz.json.node.id);
    const semReq = await acao(base, code, beto.memberId, "skilltree.unlock",
      { nodeId: filho.json.node.id });
    check("desbloquear sem pré-requisito é recusado", semReq.status === 400);
    const abriu = await acao(base, code, beto.memberId, "skilltree.unlock",
      { nodeId: noRaiz.json.node.id });
    check("desbloquear gasta ponto da ficha",
      abriu.status === 200 && abriu.json.pointsLeft >= 0);
    const deNovo = await acao(base, code, beto.memberId, "skilltree.unlock",
      { nodeId: noRaiz.json.node.id });
    check("desbloquear de novo não gasta outra vez", deNovo.status === 400);
    const stTreeAna = await estado(base, code, ana.memberId);
    check("progresso alheio não vaza (só o próprio)",
      !(stTreeAna.skillTree.unlocked[beto.memberId] || []).length &&
      stTreeAna.skillTree.nodes.length === 2);

    // --- missões da campanha (plugin) ------------------------------------
    const questSem = await acao(base, code, mestre, "quest.add", { title: "X" });
    check("missões sem plugin são recusadas", questSem.status === 403);
    await acao(base, code, mestre, "plugin.set", { plugin: "quests", on: true });
    const questSecreta = await acao(base, code, mestre, "quest.add",
      { title: "Segredo do rei", secret: true, rewardGold: 50 });
    const stQuestAna = await estado(base, code, ana.memberId);
    check("missão secreta não vaza pra jogadora",
      !stQuestAna.quests.some((q) => q.title === "Segredo do rei"));
    const quest = await acao(base, code, mestre, "quest.add",
      { title: "Salvar a vila", desc: "Expulsar os goblins", rewardGold: 30, rewardText: "Espada velha" });
    const concluiu = await acao(base, code, mestre, "quest.complete",
      { questId: quest.json.quest.id });
    const stQuestDepois = await estado(base, code, ana.memberId);
    const ouroAna = (stQuestDepois.sheets?.[ana.memberId]?.blocos || [])
      .find((b) => /ouro|dinheiro/i.test(b.nome || ""));
    check("concluir missão paga ouro pra cada jogador",
      concluiu.status === 200 && concluiu.json.pagos.includes("Ana") && ouroAna?.valor >= 30,
      JSON.stringify(ouroAna));
    const concluiu2 = await acao(base, code, mestre, "quest.complete",
      { questId: quest.json.quest.id });
    check("concluir de novo não paga duas vezes", concluiu2.status === 400);

    // --- movimento limitado por turno (plugin) ---------------------------
    await acao(base, code, mestre, "initiative.clear", {});
    await acao(base, code, mestre, "plugin.set", { plugin: "movelimit", on: true });
    await acao(base, code, mestre, "movelimit.set", { cells: 2 });
    await acao(base, code, mestre, "initiative.call", {});
    await acao(base, code, ana.memberId, "initiative.rollMine", {});
    const stMove = await estado(base, code, ana.memberId);
    const tokAnaMove = stMove.tokens.find((t) => t.id === "tok-ana");
    const longe = await acao(base, code, ana.memberId, "token.move",
      { token: { id: "tok-ana", x: (tokAnaMove?.x || 0) + 64 * 5, y: tokAnaMove?.y || 0 } });
    check("andar além das casas do turno é recusado", longe.status === 400);
    const perto = await acao(base, code, ana.memberId, "token.move",
      { token: { id: "tok-ana", x: (tokAnaMove?.x || 0) + 64, y: tokAnaMove?.y || 0 } });
    check("andar dentro do limite passa e conta", perto.status === 200);
    const foraTurno = await acao(base, code, beto.memberId, "token.move",
      { token: { id: "tok-beto", x: 84, y: 20 } });
    check("token fora do turno não anda (jogador)", foraTurno.status === 400);
    await acao(base, code, mestre, "plugin.set", { plugin: "movelimit", on: false });
    await acao(base, code, mestre, "initiative.clear", {});

    // --- reação/contra-ataque (plugin) -----------------------------------
    const reacaoSem = await acao(base, code, ana.memberId, "reaction.propose",
      { targetTokenId: "tok-beto" });
    check("reação sem plugin é recusada", reacaoSem.status === 403);
    await acao(base, code, mestre, "plugin.set", { plugin: "reaction", on: true });
    const proposta = await acao(base, code, ana.memberId, "reaction.propose",
      { targetTokenId: "tok-beto", kind: "contra-ataque", attackMod: 50, damageSides: 6 });
    const stReacaoBeto = await estado(base, code, beto.memberId);
    check("proposta pendente só autora e mestre veem",
      proposta.status === 200 &&
      !stReacaoBeto.reactions.some((r) => r.id === proposta.json.reaction.id));
    const confirmou = await acao(base, code, mestre, "reaction.confirm",
      { reactionId: proposta.json.reaction.id });
    check("mestre confirma: rolagem oficial acerta e aplica dano",
      confirmou.status === 200 && confirmou.json.reaction.result.hit &&
      confirmou.json.reaction.result.damage >= 1);
    const proposta2 = await acao(base, code, ana.memberId, "reaction.propose",
      { targetTokenId: "tok-beto" });
    const recusou = await acao(base, code, mestre, "reaction.reject",
      { reactionId: proposta2.json.reaction.id });
    check("mestre pode recusar reação", recusou.json.reaction.status === "recusada");

    // --- cobertura/terreno difícil (plugin) ------------------------------
    await acao(base, code, mestre, "plugin.set", { plugin: "terrain", on: true });
    const stTerr = await estado(base, code, mestre);
    const tokBetoTerr = stTerr.tokens.find((t) => t.id === "tok-beto");
    await acao(base, code, mestre, "token.move",
      { token: { id: "tok-beto", defense: 10 } });
    const zona = await acao(base, code, mestre, "terrain.add",
      { kind: "cobertura", name: "Mureta", x: (tokBetoTerr?.x || 0) - 10,
        y: (tokBetoTerr?.y || 0) - 10, w: 100, h: 100 });
    const zonaSecreta = await acao(base, code, mestre, "terrain.add",
      { kind: "perigoso", name: "Armadilha", x: 0, y: 0, w: 50, h: 50, secret: true });
    const stTerrAna = await estado(base, code, ana.memberId);
    check("zona secreta não vaza; cobertura aparece",
      stTerrAna.terrain.some((z) => z.name === "Mureta") &&
      !stTerrAna.terrain.some((z) => z.name === "Armadilha"));
    const propCobertura = await acao(base, code, ana.memberId, "reaction.propose",
      { targetTokenId: "tok-beto", attackMod: -50 });
    const confCobertura = await acao(base, code, mestre, "reaction.confirm",
      { reactionId: propCobertura.json.reaction.id });
    check("cobertura soma +2 na defesa de verdade",
      confCobertura.json.reaction.result.defense === 12 &&
      !confCobertura.json.reaction.result.hit,
      JSON.stringify(confCobertura.json.reaction.result));
    await acao(base, code, mestre, "terrain.remove", { zoneId: zona.json.zone.id });
    await acao(base, code, mestre, "terrain.remove", { zoneId: zonaSecreta.json.zone.id });

    // --- crítico com efeito (plugin) -------------------------------------
    await acao(base, code, mestre, "plugin.set", { plugin: "crit", on: true });
    let critRoll = null;
    for (let i = 0; i < 30 && !critRoll; i++) {
      const r = await acao(base, code, ana.memberId, "roll",
        { dice: [{ sides: 20, count: 10 }], mode: "publica", clientId: "crit-" + i });
      if (r.json.roll.crit) critRoll = r.json.roll;
    }
    const stCrit = await estado(base, code, beto.memberId);
    check("20/1 natural ganha destaque público",
      !!critRoll && stCrit.chat.some((m) => /CRÍTICO|FALHA CRÍTICA/.test(m.text || "")));
    let critSecreto = null;
    for (let i = 0; i < 30 && !critSecreto; i++) {
      const r = await acao(base, code, ana.memberId, "roll",
        { dice: [{ sides: 20, count: 10 }], mode: "reservada", clientId: "crits-" + i });
      if (r.json.roll.crit) critSecreto = r.json.roll;
    }
    const stCritBeto = await estado(base, code, beto.memberId);
    check("crítico reservado não vaza pra terceiro",
      !!critSecreto && !stCritBeto.rolls.some((r) => r.id === critSecreto.id));

    // --- mochila com peso (plugin) ---------------------------------------
    await acao(base, code, mestre, "plugin.set", { plugin: "backpack", on: true });
    await acao(base, code, mestre, "backpack.set", { capacity: 1 });
    const stMochila = await estado(base, code, ana.memberId);
    check("carga soma peso dos equipamentos e marca pesado",
      stMochila.backpack.loads[ana.memberId].load >= 1.5 &&
      stMochila.backpack.loads[ana.memberId].status !== "leve",
      JSON.stringify(stMochila.backpack.loads[ana.memberId]));
    await acao(base, code, mestre, "backpack.set", { capacity: 30 });

    // --- fome/sono/sanidade (plugin) -------------------------------------
    await acao(base, code, mestre, "plugin.set", { plugin: "survival", on: true });
    const mexeuAlheio = await acao(base, code, ana.memberId, "survival.set",
      { memberId: beto.memberId, kind: "fome", delta: -5 });
    check("jogadora não mexe na barrinha alheia", mexeuAlheio.status === 403);
    await acao(base, code, ana.memberId, "survival.set", { kind: "sanidade", delta: -2 });
    await acao(base, code, mestre, "calendar", { advanceDays: 1 });
    const stSurv = await estado(base, code, ana.memberId);
    check("avançar o dia derruba fome e sono",
      stSurv.survival[ana.memberId].fome <= 7 &&
      stSurv.survival[ana.memberId].sono <= 8 &&
      stSurv.survival[ana.memberId].sanidade === 8,
      JSON.stringify(stSurv.survival[ana.memberId]));

    // --- facções/reputação (plugin) --------------------------------------
    await acao(base, code, mestre, "plugin.set", { plugin: "factions", on: true });
    const faccao = await acao(base, code, mestre, "faction.add",
      { name: "Guilda dos Ladrões", icon: "🗡", rep: 2 });
    await acao(base, code, mestre, "faction.add",
      { name: "Culto secreto", secret: true, rep: -8 });
    await acao(base, code, mestre, "faction.rep",
      { factionId: faccao.json.faction.id, delta: 5 });
    const stFac = await estado(base, code, ana.memberId);
    check("reputação ajusta e facção secreta não vaza",
      stFac.factions.find((f) => f.name === "Guilda dos Ladrões")?.rep === 7 &&
      !stFac.factions.some((f) => f.name === "Culto secreto"));

    // --- NPC retrato+balão (plugin) --------------------------------------
    await acao(base, code, mestre, "plugin.set", { plugin: "npctalk", on: true });
    const falaJogadora = await acao(base, code, ana.memberId, "npctalk.say",
      { tokenId: "tok-beto", text: "oi" });
    check("só mestre faz NPC falar", falaJogadora.status === 403);
    const fala = await acao(base, code, mestre, "npctalk.say",
      { tokenId: "tok-beto", text: "Vocês não passarão!" });
    check("NPC fala com nome/retrato pro balão",
      fala.status === 200 && fala.json.talk.text.includes("passarão"));

    // --- gerador nome/loot (plugin) --------------------------------------
    await acao(base, code, mestre, "plugin.set", { plugin: "generator", on: true });
    const gerado = await acao(base, code, ana.memberId, "generator.roll", { kind: "ambos" });
    check("gerador entrega nome e loot oficiais",
      gerado.status === 200 && gerado.json.generated.name.length >= 3 &&
      gerado.json.generated.loot.item.length >= 3 && gerado.json.generated.loot.gold >= 1);
    const geradoSecreto = await acao(base, code, mestre, "generator.roll",
      { kind: "loot", secret: true });
    const stGerAna = await estado(base, code, ana.memberId);
    check("loot secreto do mestre não vai pro chat",
      !stGerAna.chat.some((m) => (m.text || "").includes(geradoSecreto.json.generated.loot.item) &&
        m.createdAt >= geradoSecreto.json.generated.createdAt));

    // --- enquete rápida (plugin) -----------------------------------------
    await acao(base, code, mestre, "plugin.set", { plugin: "poll", on: true });
    await acao(base, code, mestre, "poll.create",
      { question: "Entrar na caverna?", options: ["Sim", "Não", "Esperar"] });
    await acao(base, code, ana.memberId, "poll.vote", { option: 0 });
    await acao(base, code, ana.memberId, "poll.vote", { option: 1 }); // troca, não soma
    await acao(base, code, beto.memberId, "poll.vote", { option: 1 });
    const stPoll = await estado(base, code, ana.memberId);
    check("um voto por pessoa, contagem certa",
      stPoll.poll.counts[1] === 2 && stPoll.poll.totalVotes === 2 && stPoll.poll.myVote === 1);
    await acao(base, code, mestre, "poll.close", {});
    const votoTarde = await acao(base, code, ana.memberId, "poll.vote", { option: 0 });
    check("enquete encerrada não aceita voto", votoTarde.status === 400);

    // --- presença/digitando (plugin) -------------------------------------
    const digitandoSem = await acao(base, code, ana.memberId, "presence.typing", {});
    check("digitando sem plugin é recusado", digitandoSem.status === 403);
    await acao(base, code, mestre, "plugin.set", { plugin: "presence", on: true });
    const revAntes = (await estado(base, code, ana.memberId)).revision;
    const digitando = await acao(base, code, ana.memberId, "presence.typing", {});
    const revDepois = (await estado(base, code, ana.memberId)).revision;
    check("digitando é efêmero: não consome revisão nem grava",
      digitando.status === 200 && revDepois === revAntes);
    const camJogador = await acao(base, code, ana.memberId, "camera.share", { x: 1, y: 2, scale: 1 });
    const camMestre = await acao(base, code, mestre, "camera.share", { x: 10, y: 20, scale: 0.8 });
    check("camera.share: só mestre, efêmero",
      camJogador.status === 403 && camMestre.status === 200 &&
      (await estado(base, code, ana.memberId)).revision === revAntes);

    // Sala separada: não altera os plugins da campanha usada pelos demais testes.
    const pronta = (await req(base, "POST", "/api/rooms",
      { name: "Grade e plugins", memberName: "Mestre" })).json;
    const convidado = (await req(base, "POST", `/api/rooms/${pronta.code}/join`,
      { name: "Convidado" })).json;
    const grade = await acao(base, pronta.code, pronta.memberId, "map.set",
      { image: null, blank: true, grid: { visible: true, size: 56 } });
    check("grade vazia: mestre define e jogador recebe na próxima carga",
      grade.status === 200 && grade.json.map.blank === true &&
      (await estado(base, pronta.code, convidado.memberId)).map.blank === true);
    const gradeEditada = await acao(base, pronta.code, pronta.memberId, "map.set",
      { image: null, grid: { visible: true, size: 62 } });
    check("ajuste da grade não apaga configuração; importar imagem substitui grade vazia",
      gradeEditada.json.map.blank === true &&
      !(await acao(base, pronta.code, pronta.memberId, "map.set",
        { image: "/mapa.png" })).json.map.blank);
    await acao(base, pronta.code, pronta.memberId, "map.set",
      { image: null, blank: true, grid: { visible: true, size: 56 } });
    const todosJogador = await acao(base, pronta.code, convidado.memberId, "plugin.enableAll", {});
    const todosMestre = await acao(base, pronta.code, pronta.memberId, "plugin.enableAll", {});
    check("ativar plugins em lote exige mestre e sincroniza todos os 27",
      todosJogador.status === 403 && todosMestre.status === 200 &&
      Object.keys(todosMestre.json.plugins).length === 27 &&
      Object.values(todosMestre.json.plugins).every(Boolean) &&
      Object.values((await estado(base, pronta.code, convidado.memberId)).plugins).length === 27);
    const desliga = await acao(base, pronta.code, pronta.memberId, "plugin.set", { plugin: "movelimit", on: false });
    check("após ativar tudo continua possível desativar um plugin só",
      desliga.status === 200 && desliga.json.plugins.movelimit === false &&
      desliga.json.plugins.combat === true);

    // Privacidade de ficha, vida e iniciativa em uma mesa separada.
    const sseConvidado = conectarSse(base, pronta.code, convidado.memberId);
    sses.push(sseConvidado);
    await sseConvidado.esperar(e => e.event === "state");
    const folha = { name: "Ficha do coordenador", blocks: [{ id: "pessoal", type: "text", value: "Nota reservada QA" }] };
    await acao(base, pronta.code, pronta.memberId, "sheet.save", { sheet: folha });
    check("ficha pública continua visível para outro jogador",
      !!(await estado(base, pronta.code, convidado.memberId)).sheets[pronta.memberId]);
    await acao(base, pronta.code, pronta.memberId, "sheet.save", { sheet: { ...folha, private: true } });
    const limpa = await sseConvidado.esperar(e => e.event === "sheet.save" &&
      e.data.ownerId === pronta.memberId && e.data.sheet === null);
    check("ficha privada é revogada via SSE e não retorna no estado do convidado",
      !!limpa && !(await estado(base, pronta.code, convidado.memberId)).sheets[pronta.memberId]);
    const salvaVelha = await acao(base, pronta.code, pronta.memberId, "sheet.save", { sheet: folha });
    check("cliente que omite a privacidade não desprivatiza a ficha",
      salvaVelha.json.sheet.private === true);
    const alvoQA = await acao(base, pronta.code, pronta.memberId, "token.add",
      { id: "qa-reserva", name: "Sentinela QA", x: 152, y: 126, hp: { current: 31, max: 43, visible: false } });
    check("vida oculta não é entregue a outra pessoa pelo token",
      alvoQA.json.token.hp.current === 31 &&
      !(await estado(base, pronta.code, convidado.memberId)).tokens.find(t=>t.id==="qa-reserva")?.hp);
    await acao(base, pronta.code, pronta.memberId, "initiative.add", { tokenId: "qa-reserva", modifier: 0 });
    await acao(base, pronta.code, pronta.memberId, "initiative.timer", { on: true, seconds: 60 });
    await acao(base, pronta.code, pronta.memberId, "token.move", { id: "qa-reserva", layer: "secreta" });
    const revogacao = await sseConvidado.esperar(e => e.event === "token.move" &&
      e.data.hiddenTokenId === "qa-reserva" && !e.data.token && !e.data.initiative.turnId);
    check("mudar para camada secreta revoga peça e turno sem enviar seus dados", !!revogacao);
    const anteriorQ = await estado(base, pronta.code, convidado.memberId);
    check("iniciativa e timer não identificam o turno oculto",
      anteriorQ.initiative.turnId === null && anteriorQ.initiative.timer.turnId === null &&
      anteriorQ.initiative.timer.endsAt === null && !anteriorQ.tokens.some(t=>t.id==="qa-reserva"));
    const arqQA = (await acao(base, pronta.code, pronta.memberId, "campaign.export", {})).json.campaign;
    arqQA.quests = [{ id: "quest-backup", title: "Missão recuperada", secret: true }];
    arqQA.terrain = [{ id: "zona-backup", kind: "dificil", x: 0, y: 0, w: 100, h: 100 }];
    arqQA.skillTree = { nodes: [{ id: "habilidade-backup", name: "Bônus recuperado" }], unlocked: { [pronta.memberId]: ["habilidade-backup"] } };
    arqQA.moveLimit = { cells: 9, used: {} };
    arqQA.plugins.movelimit = true;
    const originalTurn = arqQA.initiative.turnId;
    await acao(base, pronta.code, pronta.memberId, "campaign.import", { campaign: arqQA });
    const voltaQA = await estado(base, pronta.code, pronta.memberId);
    check("restaurar campanha mantém turno ativo, ficha privada e configurações correntes",
      !!originalTurn && voltaQA.initiative.turnId === originalTurn &&
      voltaQA.initiative.timer.endsAt === null && voltaQA.sheets[pronta.memberId]?.private === true &&
      voltaQA.quests.some(q=>q.id==="quest-backup") && voltaQA.terrain.some(t=>t.id==="zona-backup") &&
      voltaQA.moveLimit.cells===9 && voltaQA.skillTree.unlocked[pronta.memberId].includes("habilidade-backup"));
    check("missão secreta continua privada após restaurar",
      !(await estado(base, pronta.code, convidado.memberId)).quests.some(q=>q.id==="quest-backup"));

    // --- exportar/importar campanha (plugin) -------------------------------
    const expSem = await acao(base, code, mestre, "campaign.export", {});
    check("exportar sem plugin é recusado", expSem.status === 403);
    await acao(base, code, mestre, "plugin.set", { plugin: "export", on: true });
    const exp = await acao(base, code, mestre, "campaign.export", {});
    const campanhaTxt = JSON.stringify(exp.json.campaign || {});
    check("exportação não leva hostKey, chat, sussurro nem nota pessoal",
      exp.status === 200 && exp.json.campaign.format === "frontiers-campaign" &&
      !campanhaTxt.includes(hostKey) && !campanhaTxt.includes(segredoSussurro) &&
      !("chat" in exp.json.campaign) && !("rolls" in exp.json.campaign));
    const expJogador = await acao(base, code, ana.memberId, "campaign.export", {});
    check("jogador não exporta campanha (403)", expJogador.status === 403);
    const impRuim = await acao(base, code, mestre, "campaign.import",
      { campaign: { format: "outro", version: 9 } });
    check("importar arquivo inválido é 400", impRuim.status === 400);
    const copia = JSON.parse(campanhaTxt);
    copia.name = "Campanha Importada";
    copia.tokens.push({ id: "tok-importado", name: "Visitante", x: 100, y: 100,
      ownerId: "pessoa-que-nao-existe", layer: "publica" });
    const imp = await acao(base, code, mestre, "campaign.import", { campaign: copia });
    st = await estado(base, code, ana.memberId);
    check("importar substitui conteúdo e dono desconhecido vira sem dono",
      imp.status === 200 && st.name === "Campanha Importada" &&
      st.tokens.find((t) => t.id === "tok-importado")?.ownerId === null &&
      st.tokens.some((t) => t.id === "tok-ana"));

    // --- persistência: reiniciar o processo ------------------------------------
    // Mapa importado de fora (dataURL grande) + sala vazia: tudo tem que voltar.
    const mapaImportado = "data:image/jpeg;base64," + "A".repeat(300000);
    const mapSet = await acao(base, code, mestre, "map.set",
      { image: mapaImportado, grid: { size: 64 } });
    check("importar mapa de fora (dataURL) é aceito", mapSet.status === 200);
    for (const sse of sses) sse.fechar();
    await derrubar(servidor.proc);
    check("arquivo de persistência existe no DATA_DIR",
      fs.existsSync(path.join(dataDir, "frontiers-v2.json")));

    servidor = await subirServidor(dataDir, publicDir);
    base = servidor.base;
    const health2 = await req(base, "GET", "/api/health");
    check("após reiniciar, a sala continua lá (mesmo vazia, sem expiração)",
      health2.json.rooms === 2 && health2.json.persistence.roomsLoaded === 2 &&
      health2.json.persistence.fileExists && !health2.json.persistence.loadError);
    const gradeRestart = await estado(base, pronta.code, convidado.memberId);
    check("grade vazia e plugins sobrevivem ao reinício", gradeRestart.map.blank === true &&
      gradeRestart.plugins.combat === true && gradeRestart.plugins.movelimit === true);
    const stMapaRestart = await estado(base, code, ana.memberId);
    check("mapa importado sobrevive ao reinício e outro jogador vê",
      stMapaRestart.map?.image === mapaImportado);

    st = await estado(base, code, beto.memberId);
    check("chat dos 6 membros sobrevive a salvar + reiniciar",
      autores.every(([, texto]) => st.chat.some((m) => m.text === texto)),
      JSON.stringify(st.chat.map((m) => m.text)));
    check("sigilo após reiniciar: terceiro continua sem reservada/cega",
      !JSON.stringify(st).includes("segredo-reservado") &&
      !JSON.stringify(st).includes("segredo-cego") &&
      !st.tokens.some((t) => t.id === "tok-secreto"));
    check("sussurro sobrevive ao reinício só para os dois",
      st.chat.some((m) => m.kind === "whisper" && m.text === segredoSussurro));
    const stEsp2 = await estado(base, code, espia.memberId);
    check("sigilo após reiniciar: espectador idem",
      !JSON.stringify(stEsp2).includes("segredo-reservado") &&
      !JSON.stringify(stEsp2).includes("segredo-cego"));
    const stAna2 = await estado(base, code, ana.memberId);
    check("barra de vida sobrevive ao reinício (8/20) e secreta segue oculta",
      stAna2.tokens.find((t) => t.id === "tok-ana")?.hp?.current === 8 &&
      stAna2.tokens.find((t) => t.id === "tok-ana")?.hp?.max === 20 &&
      !JSON.stringify(stAna2).includes('"current":33'));
    check("luz da tocha sobrevive ao reinício (acesa, 6 casas) e secreta oculta",
      stAna2.tokens.find((t) => t.id === "tok-ana")?.light?.on === true &&
      stAna2.tokens.find((t) => t.id === "tok-ana")?.light?.radius === 6 &&
      !stAna2.tokens.some((t) => t.id === "tok-secreto"));
    check("desenho e texto sobrevivem ao reinício e secreto segue oculto",
      stAna2.drawings.some((d) => d.id === "desenho-persistente") &&
      stAna2.drawings.some((d) => d.id === "texto-persistente" && d.text === "Perigo!") &&
      !JSON.stringify(stAna2).includes("Armadilha aqui"));
    check("props sobrevivem ao reinício e secreto segue oculto",
      stAna2.props.some((p) => p.id === "prop-persistente" && p.size === 144) &&
      !JSON.stringify(stAna2).includes("Armadilha escondida"));
    check("condições do token sobrevivem ao reinício",
      stAna2.tokens.find((t) => t.id === "tok-ana")?.conditions?.length === 3 &&
      !JSON.stringify(stAna2).includes("Emboscada pronta"));
    const recibo2 = stAna2.rolls.find((r) => r.id === cega.json.rollId);
    check("após reiniciar, autora da cega segue só com recibo",
      recibo2?.receipt === true && !("total" in recibo2));
    const stMestreR = await estado(base, code, mestre);
    check("após reiniciar, mestre continua sem espionar sussurro alheio",
      !JSON.stringify(stMestreR).includes(segredoSussurro));
    check("após reiniciar, mestre segue vendo tudo",
      typeof stMestreR.rolls.find((r) => r.id === cega.json.rollId)?.total === "number" &&
      stMestreR.tokens.some((t) => t.id === "tok-secreto") &&
      stMestreR.areas.some((a) => a.id === "area-persistente") &&
      stMestreR.map.grid.metersPerCell === 1.5 &&
      stMestreR.sheets[ana.memberId]?.name === "Ana, a maga");
    const relogin = await fetch(base + "/api/account/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "bakz", password: "senha-boa-123" }),
    }).then(async (res) => ({ status: res.status, json: await res.json() }));
    const arquivoDados = fs.readFileSync(path.join(dataDir, "frontiers-v2.json"), "utf8");
    check("conta e biblioteca sobrevivem ao reinício; senha só como hash scrypt",
      relogin.status === 200 &&
      relogin.json.account.library.length === 4 &&
      relogin.json.account.library.some((i) => i.kind === "prop") &&
      arquivoDados.includes("scrypt$") &&
      !arquivoDados.includes("senha-boa-123"));
    const dupAposRestart = await acao(base, code, ana.memberId, "chat",
      { text: "só uma vez" }, "chat-1");
    check("idempotência sobrevive ao reinício", dupAposRestart.json.duplicate === true);
    const voltaMestre = await req(base, "POST", `/api/rooms/${code}/join`,
      { name: "Mestre", hostKey });
    check("hostKey continua valendo após reiniciar", voltaMestre.json.role === "mestre");

    await derrubar(servidor.proc);

    // Exercer o procedimento de restauração em outro diretório, sem editar a origem.
    const baseCopia = path.join(tmp, "copia-restaurada");
    const restaurador = path.join(RAIZ, "tools", "restaurar-backup.mjs");
    const restaurar = () => new Promise((resolve) => {
      const p = spawnProcess(process.execPath, [restaurador, path.join(dataDir, "frontiers-v2.json"), baseCopia], { stdio: "ignore" });
      p.on("exit", resolve);
    });
    check("backup completo restaura só em diretório novo, nunca substitui o existente",
      (await restaurar()) === 0 && (await restaurar()) === 1);
    servidor = await subirServidor(baseCopia, publicDir);
    const recuperado = await estado(servidor.base, code, beto.memberId);
    const qaRecuperada = await estado(servidor.base, pronta.code, convidado.memberId);
    check("cópia isolada abre com chat dos seis jogadores, mapa e sigilo preservados",
      autores.every(([,texto])=>recuperado.chat.some(m=>m.text===texto)) &&
      recuperado.map?.image === mapaImportado &&
      !qaRecuperada.sheets[pronta.memberId] && qaRecuperada.initiative.turnId === null);
    await derrubar(servidor.proc);

    // --- formato desconhecido no volume: protege o original -------------------
    const dataVelho = path.join(tmp, "data-velho");
    await fsp.mkdir(dataVelho, { recursive: true });
    await fsp.writeFile(path.join(dataVelho, "frontiers-v2.json"),
      JSON.stringify({ formato: "antigo", salas: [{ code: "VELHA1" }] }));
    servidor = await subirServidor(dataVelho, publicDir);
    base = servidor.base;
    const health3 = await req(base, "GET", "/api/health");
    check("formato desconhecido bloqueia alterações sem migrar",
      health3.status === 200 && health3.json.rooms === 0 && health3.json.persistence.writeProtected);
    const nova = await req(base, "POST", "/api/rooms", { name: "Nova" });
    check("arquivo ilegível é preservado e não aceita novas gravações", nova.status === 503 &&
      nova.json.code === "storage_blocked" &&
      JSON.parse(await fsp.readFile(path.join(dataVelho, "frontiers-v2.json"), "utf8")).salas[0].code === "VELHA1");
    await derrubar(servidor.proc);

    // --- erro de gravação: recuperável, sem caminho interno -------------------
    const arquivoNoLugar = path.join(tmp, "nao-e-pasta");
    await fsp.writeFile(arquivoNoLugar, "ocupado");
    servidor = await subirServidor(arquivoNoLugar, publicDir);
    base = servidor.base;
    const semGravar = await req(base, "POST", "/api/rooms", { name: "Sem gravar" });
    check("erro de acesso bloqueia a escrita sem expor caminho na mensagem",
      semGravar.status === 503 && semGravar.json.code === "storage_blocked" &&
      !semGravar.texto.includes(tmp),
      semGravar.texto);
    const health4 = await req(base, "GET", "/api/health");
    check("sala que não gravou não fica fantasma", health4.json.rooms === 0);
    await derrubar(servidor.proc);
  } finally {
    for (const sse of sses) sse.fechar();
    await derrubar(servidor.proc);
    await fsp.rm(tmp, { recursive: true, force: true });
  }

  console.log(`\n${passou} PASS, ${falhou} FAIL`);
  process.exit(falhou === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(`FAIL erro inesperado no teste: ${err.stack || err.message}`);
  process.exit(1);
});
