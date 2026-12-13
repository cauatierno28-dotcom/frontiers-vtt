// Testes da Frente 11 (código/performance + lacunas dos fluxos):
// abertura com 1 CSS e scripts defer sem mudar ordem/cascata,
// estáticos com ETag/304 e brotli/gzip pré-comprimidos, API com
// gzip, rajada de salvamentos durável após reiniciar, cortina que
// reabre devolvendo a cena, d100 em dezenas+unidades e fórmula
// inválida recusada sem registrar rolagem.
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, brotliDecompressSync } from 'node:zlib';
import { CSS_PARTS } from './build.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 5351;
const BASE = `http://127.0.0.1:${PORT}`;
let failures = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASSOU' : 'FALHOU'} — ${name}${extra ? ' · ' + extra : ''}`);
  if (!ok) failures++;
};

/* 1. Abertura: cascata idêntica, ordem de scripts idêntica */
const index = await readFile(path.join(root, 'dist/index.html'), 'utf8');
const cssLinks = [...index.matchAll(/rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]);
check('abertura liga um CSS só, versionado por hash (Frente 14)', cssLinks.length === 1 && /^\/css\/frontiers\.css\?v=[a-f0-9]{10}$/.test(cssLinks[0]), cssLinks.join(','));
const parts = [];
for (const name of CSS_PARTS) parts.push(await readFile(path.join(root, 'src/styles', name), 'utf8'));
const bundleCss = await readFile(path.join(root, 'dist/css/frontiers.css'), 'utf8');
check('CSS único é a concatenação exata das camadas na ordem', bundleCss === parts.join('\n'),
  `${bundleCss.length} bytes`);
check('última camada de CSS continua por último na cascata',
  bundleCss.endsWith(parts[parts.length - 1]));
const scripts = [...index.matchAll(/<script([^>]*) src="([^"]+)"/g)];
check('scripts defer na ordem modal → plus',
  scripts.length === 2 && scripts.every((m) => /\bdefer\b/.test(m[1])) &&
  /^\/js\/modal-e-rascunhos\.js\?v=[a-f0-9]{10}$/.test(scripts[0][2]) &&
  /^\/js\/frontiers-plus\.js\?v=[a-f0-9]{10}$/.test(scripts[1][2]));
check('nenhum recurso externo na abertura', !/(?:src|href)="https?:/.test(index));
const sw = await readFile(path.join(root, 'dist/sw.js'), 'utf8');
check('service worker v14 com casca versionada e atualização forçada',
  /frontiers-v14-[a-f0-9]{10}/.test(sw) &&
  /css\/frontiers\.css\?v=[a-f0-9]{10}/.test(sw) &&
  /js\/frontiers-plus\.js\?v=[a-f0-9]{10}/.test(sw) &&
  sw.includes('skipWaiting') && sw.includes('clients.claim') &&
  sw.includes("cache: 'reload'") && sw.includes('/api/'));

/* 2. Servidor: cache, compressão e fluxos */
function raw(method, p, headers = {}, body) {
  return new Promise((resolve, reject) => {
    const req = http.request(BASE + p, { method, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}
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

const dataDir = await mkdtemp(path.join(tmpdir(), 'frontiers-f11-'));
let server = await startServer(dataDir);
try {
  const jsDisk = await readFile(path.join(root, 'dist/js/frontiers-plus.js'));
  const br = await raw('GET', '/js/frontiers-plus.js', { 'Accept-Encoding': 'br, gzip' });
  check('JS servido em brotli íntegro', br.headers['content-encoding'] === 'br' &&
    brotliDecompressSync(br.body).equals(jsDisk), `${br.body.length} de ${jsDisk.length} bytes`);
  const gz = await raw('GET', '/js/frontiers-plus.js', { 'Accept-Encoding': 'gzip' });
  check('JS servido em gzip íntegro e menor que o cru',
    gz.headers['content-encoding'] === 'gzip' && gunzipSync(gz.body).equals(jsDisk) && gz.body.length < jsDisk.length / 2);
  const etag = gz.headers.etag;
  const notModified = await raw('GET', '/js/frontiers-plus.js', { 'Accept-Encoding': 'gzip', 'If-None-Match': etag });
  check('ETag devolve 304 sem corpo', !!etag && notModified.status === 304 && notModified.body.length === 0);
  const head = await raw('HEAD', '/css/frontiers.css', { 'Accept-Encoding': 'gzip' });
  check('HEAD responde sem corpo e com tamanho', head.status === 200 && head.body.length === 0 &&
    Number(head.headers['content-length']) > 0);
  const traversal = await raw('GET', '/../server/server.mjs');
  check('caminho fora do dist não vaza código do servidor',
    !traversal.body.toString('utf8').includes('scryptSync'));

  const created = await api('POST', '/api/rooms', { name: 'Mesa livre F11' });
  const code = created.data.code;
  const gm = await api('POST', `/api/rooms/${code}/join`, { name: 'Mestra', playerId: 'gm-f11', gmKey: created.data.gmKey });
  const player = await api('POST', `/api/rooms/${code}/join`, { name: 'Lia', playerId: 'lia-f11' });
  check('mesa livre nasce e entra sem sistema', created.status === 201 && gm.data.role === 'mestre' && player.data.role === 'jogador');

  const bigState = { plus: { segredo: 'proxima-sala', mapa: 'x'.repeat(60000) } };
  await api('PUT', `/api/rooms/${code}/state`, { state: bigState }, gm.data.token);
  const viewGz = await raw('GET', `/api/rooms/${code}/state`,
    { 'Accept-Encoding': 'gzip', Authorization: 'Bearer ' + gm.data.token });
  check('visão grande da mesa viaja em gzip íntegro',
    viewGz.headers['content-encoding'] === 'gzip' &&
    JSON.parse(gunzipSync(viewGz.body).toString('utf8')).state.plus.segredo === 'proxima-sala' &&
    viewGz.body.length < 10000, `${viewGz.body.length} bytes no fio`);

  // cortina fecha e reabre: sigilo nos dois sentidos
  await api('POST', `/api/rooms/${code}/curtain`, { hidden: true }, gm.data.token);
  const hiddenView = await api('GET', `/api/rooms/${code}/state`, null, player.data.token);
  check('cortina fechada não vaza estado nem segredo',
    hiddenView.data.state === null && !JSON.stringify(hiddenView.data).includes('proxima-sala'));
  await api('POST', `/api/rooms/${code}/curtain`, { hidden: false }, gm.data.token);
  const openView = await api('GET', `/api/rooms/${code}/state`, null, player.data.token);
  check('cortina reaberta devolve a cena ao jogador', openView.data.state !== null);

  // dados: d100 dezenas+unidades; fórmula inválida não registra
  const d100 = await api('POST', `/api/rooms/${code}/roll`,
    { requestId: 'f11-d100', formula: '1d100', audience: 'publica' }, player.data.token);
  const face = d100.data.record.faces[0];
  check('d100 oficial com dezenas e unidades coerentes',
    d100.status === 201 && face.tens + face.units === face.chain[0] &&
    d100.data.record.total === face.chain[0], face.display);
  const bad = await api('POST', `/api/rooms/${code}/roll`,
    { requestId: 'f11-ruim', formula: '1d7', audience: 'publica' }, player.data.token);
  const afterBad = await api('GET', `/api/rooms/${code}/state`, null, gm.data.token);
  check('fórmula inválida recusada sem registrar rolagem',
    bad.status === 400 && !afterBad.data.rolls.some((r) => r.requestId === 'f11-ruim'));
  const tooMany = await api('POST', `/api/rooms/${code}/roll`,
    { requestId: 'f11-muitos', formula: '33d6', audience: 'publica' }, player.data.token);
  check('rolagem acima do limite é recusada', tooMany.status === 400);

  // rajada de salvamentos: coalescida, mas durável após reiniciar
  const burst = await Promise.all(Array.from({ length: 20 }, (_, i) =>
    api('PUT', `/api/rooms/${code}/state`, { state: { plus: { segredo: 'rajada-' + i } } }, gm.data.token)));
  check('rajada de 20 salvamentos responde a todos', burst.every((r) => r.status === 200));
  const finalSave = await api('PUT', `/api/rooms/${code}/state`,
    { state: { plus: { segredo: 'estado-final' } } }, gm.data.token);
  await stop(server);
  server = await startServer(dataDir);
  const rejoined = await api('POST', `/api/rooms/${code}/join`,
    { name: 'Mestra', playerId: 'gm-f11', gmKey: created.data.gmKey });
  check('último salvamento sobrevive ao reinício',
    rejoined.data.view.state?.plus?.segredo === 'estado-final' &&
    rejoined.data.view.stateRevision === finalSave.data.stateRevision);
} finally {
  await stop(server);
  await rm(dataDir, { recursive: true, force: true });
}
console.log(failures ? `\n${failures} teste(s) falharam.` : '\nTodos os testes da Frente 11 passaram.');
process.exit(failures ? 1 : 0);
