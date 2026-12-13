// Teste de verdade do servidor da Frente 2, sem navegador:
// sobe o servidor numa porta temporária com dados temporários,
// cria sala, entra como mestre e como segundo cliente (jogador),
// rola dado oficial, oculta o tabuleiro e confere o sigilo,
// salva a campanha, reinicia o servidor e recupera tudo.
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 5317;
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

const dataDir = await mkdtemp(path.join(tmpdir(), 'frontiers-test-'));
let server = await startServer(dataDir);
try {
  const health = await api('GET', '/api/health');
  check('servidor responde /api/health', health.status === 200 && health.data.ok);

  const page = await fetch(BASE + '/');
  check('site servido na raiz', page.status === 200 && (await page.text()).includes('<html'));

  const created = await api('POST', '/api/rooms', { name: 'Mesa de teste' });
  check('criar sala devolve código e chave do mestre', created.status === 201 && !!created.data.code && !!created.data.gmKey, created.data.code);
  const code = created.data.code;

  const gm = await api('POST', `/api/rooms/${code}/join`, { name: 'Mestra', playerId: 'gm-1', gmKey: created.data.gmKey });
  check('mestre entra com a chave', gm.status === 200 && gm.data.role === 'mestre');
  const wrong = await api('POST', `/api/rooms/${code}/join`, { name: 'Impostor', playerId: 'x', gmKey: 'errada' });
  check('chave errada é recusada', wrong.status === 403);
  const player = await api('POST', `/api/rooms/${code}/join`, { name: 'Lia', playerId: 'lia-1' });
  check('jogador entra só com código + nome', player.status === 200 && player.data.role === 'jogador');

  const immersion = {
    timeOfDay: 'noite', weather: 'chuva', camera: 'cima', vision: true, revision: 1,
    segments: [
      { id: 'parede-1', type: 'parede', a: { x: 0.5, y: 0 }, b: { x: 0.5, y: 1 } },
      { id: 'porta-1', type: 'porta', open: false, a: { x: 0.5, y: 0.45 }, b: { x: 0.5, y: 0.55 } },
      { id: 'secreta-1', type: 'secreta', open: false, revealed: false, a: { x: 0.2, y: 0.2 }, b: { x: 0.3, y: 0.2 } },
    ],
    objects: [{ id: 'fogueira-1', kind: 'fogueira', name: 'Fogueira', x: 0.3, y: 0.6, light: 3.2, sound: 'fogueira' }],
    portals: [{ id: 'portal-1', name: 'Arco', destName: 'Fora da casa', x: 0.8, y: 0.5, to: { x: 2, y: 2 } }],
    documents: [
      { id: 'doc-publico', title: 'Carta aberta', kind: 'carta', audience: 'todos', delivered: true, pages: ['Venham ao porto.'] },
      { id: 'doc-secreto', title: 'Diário do chefe', kind: 'livro', audience: 'outra-pessoa', delivered: true, pages: ['SEGREDO-DO-CHEFE'] },
      { id: 'doc-guardado', title: 'Ainda não entregue', kind: 'pergaminho', audience: 'todos', delivered: false, pages: ['NAO-ENTREGUE'] },
    ],
  };
  const saved = await api('PUT', `/api/rooms/${code}/state`, { state: { plus: { segredo: 'sala-do-chefe', immersion, board: { placed: [{ id: 'peca-lia', ownerId: 'lia-1', x: 7, y: 7 }] } }, at: 1 } }, gm.data.token);
  check('mestre salva a campanha', saved.status === 200 && saved.data.stateRevision === 1);
  const playerSave = await api('PUT', `/api/rooms/${code}/state`, { state: { hack: true } }, player.data.token);
  check('jogador não salva por cima da campanha', playerSave.status === 403);
  const immView = await api('GET', `/api/rooms/${code}/state`, null, player.data.token);
  const immText = JSON.stringify(immView.data);
  check('imersão sincroniza hora do dia e clima', immView.data.state.plus.immersion.timeOfDay === 'noite' && immView.data.state.plus.immersion.weather === 'chuva');
  check('documento secreto não vaza para outro jogador', !immText.includes('SEGREDO-DO-CHEFE') && !immText.includes('Diário do chefe'));
  check('documento não entregue não vaza', !immText.includes('NAO-ENTREGUE'));
  check('passagem secreta não revelada não vaza', !immText.includes('secreta-1'));
  check('documento entregue chega ao jogador', immText.includes('Carta aberta'));
  const door = await api('POST', `/api/rooms/${code}/immersion/action`, { type: 'door-toggle', id: 'porta-1' }, player.data.token);
  check('jogador abre a porta pela autoridade do servidor', door.status === 200 && door.data.immersion.segments.find((x) => x.id === 'porta-1').open === true);
  const secretDoor = await api('POST', `/api/rooms/${code}/immersion/action`, { type: 'door-toggle', id: 'secreta-1' }, player.data.token);
  check('passagem secreta escondida não pode ser usada', secretDoor.status === 404);
  const portal = await api('POST', `/api/rooms/${code}/immersion/action`, { type: 'portal-use', id: 'portal-1' }, player.data.token);
  check('portal move a peça do jogador no servidor', portal.status === 200);
  const afterPortal = await api('GET', `/api/rooms/${code}/state`, null, gm.data.token);
  check('posição do portal persistiu no estado', afterPortal.data.state.plus.board.placed[0].x === 2 && afterPortal.data.state.plus.board.placed[0].y === 2);

  const roll = await api('POST', `/api/rooms/${code}/roll`, { requestId: 'pedido-1', formula: '1d12!+3', audience: 'publica', reason: 'Investigação' }, player.data.token);
  const rec = roll.data.record;
  check('rolagem oficial gerada no servidor', roll.status === 201 && rec && rec.total >= 4 && rec.faces.length === 1, rec && `${rec.formula} = ${rec.total}`);
  const again = await api('POST', `/api/rooms/${code}/roll`, { requestId: 'pedido-1', formula: '1d12!+3', audience: 'publica' }, player.data.token);
  check('repetir o pedido devolve o mesmo registro', again.data.record.id === rec.id && again.data.record.total === rec.total);

  const blind = await api('POST', `/api/rooms/${code}/roll`, { requestId: 'pedido-cego', formula: '1d20', audience: 'cega' }, player.data.token);
  check('rolagem cega: autor recebe só comprovante', blind.data.record.receiptOnly === true && blind.data.record.total === undefined);
  const gmView = await api('GET', `/api/rooms/${code}/state`, null, gm.data.token);
  check('rolagem cega: mestre vê o resultado', gmView.data.rolls.some((r) => r.requestId === 'pedido-cego' && typeof r.total === 'number'));

  const curtain = await api('POST', `/api/rooms/${code}/curtain`, { hidden: true }, gm.data.token);
  check('mestre oculta o tabuleiro inteiro', curtain.status === 200 && curtain.data.curtain.hidden === true);
  const playerView = await api('GET', `/api/rooms/${code}/state`, null, player.data.token);
  check('sigilo: jogador não recebe a campanha com a cortina fechada',
    playerView.data.state === null && !JSON.stringify(playerView.data).includes('sala-do-chefe'));
  const playerCurtain = await api('POST', `/api/rooms/${code}/curtain`, { hidden: false }, player.data.token);
  check('jogador não abre a cortina', playerCurtain.status === 403);

  // SSE: segundo cliente recebe a rolagem ao vivo
  const sse = await fetch(`${BASE}/api/rooms/${code}/events?token=${encodeURIComponent(player.data.token)}`);
  const reader = sse.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const readUntil = async (needle) => {
    const deadline = Date.now() + 5000;
    while (!buffer.includes(needle) && Date.now() < deadline) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
    }
    return buffer.includes(needle);
  };
  check('SSE entrega a visão inicial sem spoiler', await readUntil('event: hello') && !buffer.includes('sala-do-chefe'));
  await api('POST', `/api/rooms/${code}/roll`, { requestId: 'pedido-sse', formula: '2d6', audience: 'publica' }, gm.data.token);
  check('SSE entrega rolagem ao vivo ao segundo cliente', await readUntil('pedido-sse'));
  await reader.cancel().catch(() => {});

  await api('POST', `/api/rooms/${code}/curtain`, { hidden: false }, gm.data.token);

  // reinicia o servidor e recupera
  await stop(server);
  server = await startServer(dataDir);
  const rejoined = await api('POST', `/api/rooms/${code}/join`, { name: 'Mestra', playerId: 'gm-1', gmKey: created.data.gmKey });
  check('após reiniciar, a sala continua existindo', rejoined.status === 200);
  check('campanha recuperada após reiniciar', rejoined.data.view.state?.plus?.segredo === 'sala-do-chefe');
  check('imersão recuperada após reiniciar', rejoined.data.view.state?.plus?.immersion?.weather === 'chuva' && rejoined.data.view.state?.plus?.immersion?.documents?.length === 3);
  check('histórico de rolagens recuperado', rejoined.data.view.rolls.length >= 3);
} finally {
  await stop(server);
  await rm(dataDir, { recursive: true, force: true });
}
console.log(failures ? `\n${failures} teste(s) falharam.` : '\nTodos os testes do servidor passaram.');
process.exit(failures ? 1 : 0);
