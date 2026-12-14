/* Aceite da especificação: mestre + 2 jogadores + espectador, teste A/B
 * de reload (token/chat/diário/iniciativa), privadas e duplicado. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fvtt-aceite-'));
const porta = 18777;
const base = `http://127.0.0.1:${porta}`;
let falhas = 0;
const check = (nome, ok, extra = '') => {
  console.log((ok ? 'PASS ' : 'FAIL ') + nome + (ok ? '' : ' ' + extra));
  if (!ok) falhas++;
};
async function req(metodo, url, body) {
  const r = await fetch(base + url, {
    method: metodo, headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, json: await r.json().catch(() => ({})) };
}
const acao = (code, memberId, type, payload, clientId) =>
  req('POST', `/api/rooms/${code}/action`, { memberId, type, payload, clientId });
const estado = async (code, memberId) =>
  (await req('GET', `/api/rooms/${code}/state?member=${memberId}`)).json.state;

async function sseInicial(code, memberId) {
  const ctrl = new AbortController();
  const r = await fetch(`${base}/api/rooms/${code}/events?member=${memberId}`,
    { signal: ctrl.signal });
  const leitor = r.body.getReader();
  let buf = '';
  while (!buf.includes('\n\n')) {
    const { value, done } = await leitor.read();
    if (done) break;
    buf += new TextDecoder().decode(value);
  }
  ctrl.abort();
  const linha = buf.split('\n').find(l => l.startsWith('data:'));
  return JSON.parse(linha.slice(5));
}

const servidor = spawn('node', ['server.mjs'], {
  cwd: new URL('..', import.meta.url).pathname,
  env: { ...process.env, PORT: String(porta), DATA_DIR: dir },
  stdio: 'ignore',
});
try {
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(base + '/api/health')).ok) break; } catch {}
    await new Promise(r => setTimeout(r, 200));
  }
  const sala = await req('POST', '/api/rooms', { name: 'Mestre A', roomName: 'Aceite' });
  const code = sala.json.code, mestre = sala.json.memberId;
  const jog1 = (await req('POST', `/api/rooms/${code}/join`, { name: 'Lia' })).json;
  const jog2 = (await req('POST', `/api/rooms/${code}/join`, { name: 'Beto' })).json;
  const esp = (await req('POST', `/api/rooms/${code}/join`,
    { name: 'Olho', spectator: true })).json;

  await acao(code, mestre, 'chat', { text: 'B23 teste' });
  await acao(code, mestre, 'plugin.set', { plugin: 'vfx', on: true });
  await acao(code, mestre, 'journal.summary', { text: 'A17 Torre' });
  const tok = await acao(code, mestre, 'token.add',
    { name: 'C45 Atlas', x: 300, y: 300, size: 64, layer: 'tokens', ownerId: jog1.memberId });
  const tokenId = tok.json.token?.id || tok.json.id;
  check('token C45 criado', tok.status === 200 && !!tokenId, JSON.stringify(tok.json));

  // B (jogadora) vê tudo; espectador vê cena pública sem diário pessoal
  let stB = await estado(code, jog1.memberId);
  check('B vê token, chat e resumo',
    stB.tokens.some(t => t.id === tokenId) &&
    stB.chat.some(m => m.text === 'B23 teste') &&
    stB.journal.summary.text === 'A17 Torre');

  // iniciativa em B, rodada 2
  await acao(code, mestre, 'initiative.call', {});
  await acao(code, jog1.memberId, 'initiative.rollMine', { modifier: 2 });
  await acao(code, mestre, 'initiative.rollNpcs', {});
  await acao(code, mestre, 'initiative.next', {});
  await acao(code, mestre, 'initiative.next', {});

  // RELOAD de A: state fetch + SSE inicial têm de trazer o mesmo estado
  const stA = await estado(code, mestre);
  const sseA = await sseInicial(code, mestre);
  check('reload A: token presente no fetch e no SSE inicial',
    stA.tokens.some(t => t.id === tokenId) &&
    Array.isArray(sseA.tokens) && sseA.tokens.some(t => t.id === tokenId),
    JSON.stringify(Object.keys(sseA)));
  check('reload A: chat antigo volta',
    sseA.chat.some(m => m.text === 'B23 teste'));
  check('reload A: diário mostra o resumo salvo',
    sseA.journal.summary.text === 'A17 Torre');
  check('reload A: iniciativa presente com entradas',
    (sseA.initiative.entries || []).length > 0,
    JSON.stringify(sseA.initiative));
  check('SSE inicial sem embrulho {state:{...}}',
    sseA.code === code && !sseA.state);

  // privadas: cega não vaza p/ autora nem espectador; sussurro idem
  const cega = await acao(code, jog1.memberId, 'roll',
    { dice: [{ sides: 20, count: 1 }], mode: 'cega', label: 'Segredo' });
  check('cega: autora recebe só recibo', cega.json.roll.total == null);
  const stEsp = await estado(code, esp.memberId);
  check('espectador não vê rolagem cega nem resumo pessoal',
    !JSON.stringify(stEsp.rolls).includes('Segredo') &&
    !JSON.stringify(stEsp.chat).includes('Segredo'));
  await acao(code, jog1.memberId, 'chat', { text: 'psiu-secreto', toId: jog2.memberId });
  const stEsp2 = await estado(code, esp.memberId);
  const stMestre = await estado(code, mestre);
  check('sussurro não vaza p/ espectador nem mestre',
    !JSON.stringify(stEsp2.chat).includes('psiu-secreto') &&
    !JSON.stringify(stMestre.chat).includes('psiu-secreto'));

  // duplicado não duplica
  const d1 = await acao(code, jog1.memberId, 'chat', { text: 'uma vez' }, 'dup-1');
  const d2 = await acao(code, jog1.memberId, 'chat', { text: 'uma vez' }, 'dup-1');
  const stDup = await estado(code, jog1.memberId);
  check('evento repetido não duplica chat',
    d2.json.duplicate === true &&
    stDup.chat.filter(m => m.text === 'uma vez').length === 1);

  // explosivos: total = soma das faces, limite respeitado
  const exp = await acao(code, jog1.memberId, 'roll',
    { dice: [{ sides: 2, count: 3 }], mode: 'publica', exploding: 3, label: 'Boom' });
  const g = exp.json.roll.dice[0];
  check('explosivos: total = soma e extras dentro do limite',
    exp.json.roll.total === g.results.reduce((a, b) => a + b, 0) &&
    g.results.length <= 3 + 9 && exp.json.roll.exploding === 3,
    JSON.stringify(exp.json.roll));

  // cartão de rolagem no chat com números p/ quem pode ver
  const stCartao = await estado(code, jog2.memberId);
  const msgBoom = stCartao.chat.find(m => m.rollId === exp.json.roll.id);
  check('chat traz rolagem anexada com números',
    !!msgBoom && msgBoom.roll && msgBoom.roll.total === exp.json.roll.total);

  // luz dinâmica: cone/alcance/tipo/borda + sigilo da luz secreta
  const luz = await acao(code, jog1.memberId, 'token.light',
    { tokenId, on: true, rangeM: 9, angle: 90, direction: 45,
      edge: 'pontilhada', kind: 'lanterna' });
  check('luz cone 90° 9m lanterna pontilhada salva',
    luz.status === 200 && luz.json.light.angle === 90 &&
    luz.json.light.rangeM === 9 && luz.json.light.direction === 45 &&
    luz.json.light.kind === 'lanterna' && luz.json.light.edge === 'pontilhada',
    JSON.stringify(luz.json));
  const luzInvalida = await acao(code, jog1.memberId, 'token.light',
    { tokenId, angle: 5 });
  check('ângulo inválido recusado', luzInvalida.status === 400);
  const altura = await acao(code, jog1.memberId, 'token.move',
    { tokenId, heightM: 3.5 });
  check('altura do token salva', altura.status === 200);
  const secreto = await acao(code, mestre, 'token.add',
    { name: 'Oculto', x: 600, y: 600, size: 64, layer: 'secreta' });
  const secretoId = secreto.json.token?.id;
  await acao(code, mestre, 'token.light',
    { tokenId: secretoId, on: true, rangeM: 12, angle: 60, direction: 0 });
  const stJog = await estado(code, jog1.memberId);
  check('luz de token secreto não vaza p/ jogador',
    !JSON.stringify(stJog.tokens).includes('Oculto'));
  const removida = await acao(code, jog1.memberId, 'token.light',
    { tokenId, remove: true });
  check('remover luz limpa o token',
    removida.status === 200 && removida.json.light === null);

  // espectador não age
  const espAge = await acao(code, esp.memberId, 'chat', { text: 'oi' });
  check('espectador não edita', espAge.status === 403);
} finally {
  servidor.kill();
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(falhas ? `${falhas} FAIL` : 'ACEITE OK');
process.exit(falhas ? 1 : 0);
