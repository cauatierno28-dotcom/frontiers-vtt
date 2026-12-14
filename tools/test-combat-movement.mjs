// Integração: movimento, escala, turnos e continuidade ao abrir mapa de região.
import { spawn } from "node:child_process";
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

const temp = await fsp.mkdtemp(path.join(os.tmpdir(), "frontiers-combat-test-"));
const { base, proc } = await subirServidor(temp, path.join(RAIZ, "public"));
let eventA, eventB;
try {
  const created = await req(base, "POST", "/api/rooms", { name: "Teste do movimento", memberName: "Mestre" });
  if (created.status !== 201) throw new Error(created.texto);
  const { code, memberId: gm } = created.json;
  const join = async (name) => (await req(base, "POST", `/api/rooms/${code}/join`, { name })).json.memberId;
  const ana = await join("Ana");
  const beto = await join("Beto");
  const a = async (member, type, payload = {}, status = 200) => {
    const result = await acao(base, code, member, type, payload);
    if (result.status !== status) throw new Error(`${type}: ${result.status}, esperado ${status}: ${result.texto}`);
    return result.json;
  };
  const move = (member, id, x, y, status) => a(member, "token.move", { tokenId: id, token: { x, y } }, status);
  const tok = { id: "a", name: "Ana", ownerId: ana, x: 64, y: 64 };
  await a(ana, "token.add", { token: tok });
  await a(beto, "token.add", { token: { id: "b", name: "Beto", ownerId: beto, x: 64, y: 64 } });
  for (const plugin of ["movelimit", "equipment", "backpack"])
    await a(gm, "plugin.set", { plugin, on: true });
  eventA = conectarSse(base, code, ana);
  eventB = conectarSse(base, code, beto);
  await Promise.all([eventA.esperar((e) => e.event === "state"), eventB.esperar((e) => e.event === "state")]);
  await a(gm, "initiative.add", { tokenId: "a", modifier: 90 });
  await a(gm, "initiative.add", { tokenId: "b", modifier: -90 });

  const first = await move(ana, "a", 128, 64);
  check("sem mapa, uma casa usa 64 pixels", first.moveLimit.active.used === 1 && first.moveLimit.active.remaining === 5);
  const otherMove = await eventB.esperar((e) => e.event === "token.move" && e.data.token?.x === 128);
  check("SSE do movimento esconde saldo de terceiros", otherMove?.data.moveLimit?.active === null);
  const ownMove = await eventA.esperar((e) => e.event === "token.move" && e.data.token?.x === 128);
  check("SSE do movimento informa saldo ao dono", ownMove?.data.moveLimit?.active?.remaining === 5);
  await a(gm, "backpack.set", { memberId: ana, capacity: 1 });
  await a(ana, "equipment.add", { name: "Armadura", bonus: 0, weight: 10 });
  const afterEquip = await eventA.esperar((e) => e.event === "equipment" && e.data.moveLimit?.active?.budget === 3);
  check("mudança de carga recalcula orçamento pelo SSE", afterEquip?.data.moveLimit?.active?.remaining === 2);
  const second = await move(ana, "a", 192, 64);
  const third = await move(ana, "a", 256, 64);
  check("carga reduz só orçamento efetivo, sem mutação cumulativa", second.moveLimit.active.remaining === 1 &&
    third.moveLimit.active.remaining === 0 && third.moveLimit.cells === 6 && third.moveLimit.active.budget === 3);
  await move(ana, "a", 320, 64, 400);
  await a(gm, "initiative.next");
  const betoTurn = await eventB.esperar((e) => e.event === "initiative" && e.data.moveLimit?.active?.budget === 6);
  check("troca de turno renova saldo de outro jogador sem herdar penalidade", betoTurn?.data.moveLimit?.active?.remaining === 6);
  const diagonal = await move(beto, "b", 128, 128);
  check("diagonal geométrica continua sendo o padrão", Math.abs(diagonal.moveLimit.active.used - Math.SQRT2) < 1e-9);
  await a(gm, "map.set", { grid: { size: 64, metersPerCell: 3, diagonal: "one-cell" } });
  await a(gm, "movelimit.reset");
  const square = await move(beto, "b", 192, 192);
  check("opção de diagonal de uma casa se aplica à cena", square.moveLimit.active.used === 1 &&
    (await estado(base, code, beto)).map.grid.metersPerCell === 3);
  await a(gm, "plugin.set", { plugin: "worldmap", on: true });
  await a(ana, "token.hp", { tokenId: "a", current: 12, max: 40, visible: true });
  await a(ana, "token.condition", { tokenId: "a", condition: { id: "veneno", nome: "Envenenada", emoji: "☠️" }, on: true });
  const region = await a(gm, "worldmap.region.add", { name: "Nova região", x: 20, y: 30, mapImage: "/test-map.png" });
  await a(gm, "worldmap.region.open", { regionId: region.regionId });
  const newScene = await estado(base, code, ana);
  const persisted = newScene.tokens.find((token) => token.id === "a");
  check("ao abrir região, mantém PV, condição e escala", newScene.map.image === "/test-map.png" &&
    newScene.map.grid.metersPerCell === 3 && newScene.map.grid.diagonal === "one-cell" &&
    persisted.hp.current === 12 && persisted.hp.max === 40 &&
    persisted.conditions.some((condition) => condition.id === "veneno"));

} finally {
  eventA?.fechar();
  eventB?.fechar();
  await derrubar(proc);
  await fsp.rm(temp, { recursive: true, force: true });
}
console.log(`${passou} passaram, ${falhou} falharam.`);
if (falhou) process.exitCode = 1;
