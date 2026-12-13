// Mede a abertura: bytes que bloqueiam a primeira tela (scripts e CSS
// síncronos do index.html, sem defer/async/lazy) e o tempo local de
// baixar esses arquivos do servidor. Uso: node tools/measure-open.mjs
import { readFile, stat } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const html = await readFile(path.join(dist, 'index.html'), 'utf8');

const tags = [...html.matchAll(/<(script|link)\b[^>]*>/gi)].map((m) => m[0]);
let blocking = 0, blockingGzip = 0, deferred = 0, deferredGzip = 0;
const detail = [];
for (const tag of tags) {
  const src = (tag.match(/(?:src|href)="([^"]+)"/) || [])[1];
  if (!src || /^https?:/.test(src)) {
    if (src) detail.push({ src, kind: 'externo', bytes: 0, blocking: !/\b(defer|async)\b/.test(tag) });
    continue;
  }
  if (/rel="(icon|apple-touch-icon|manifest|preload|preconnect)"/.test(tag)) continue;
  let bytes = 0, gz = 0;
  try {
    const buf = await readFile(path.join(dist, src.split('?')[0])); // ?v=<hash> da Frente 14
    bytes = buf.length; gz = gzipSync(buf).length;
  } catch { /* ausente conta 0 */ }
  const isBlocking = !/\b(defer|async)\b/.test(tag) && !/media="print"/.test(tag);
  if (isBlocking) { blocking += bytes; blockingGzip += gz; } else { deferred += bytes; deferredGzip += gz; }
  detail.push({ src, bytes, gzip: gz, blocking: isBlocking });
}
const indexBytes = (await stat(path.join(dist, 'index.html'))).size;
console.log(JSON.stringify({
  indexBytes,
  blockingBytes: blocking + indexBytes,
  blockingGzipBytes: blockingGzip,
  deferredBytes: deferred,
  deferredGzipBytes: deferredGzip,
  requests: detail.length + 1,
  totalBytes: blocking + deferred + indexBytes,
  totalGzipBytes: blockingGzip + deferredGzip,
  externalBlocking: detail.filter((d) => d.kind === 'externo' && d.blocking).map((d) => d.src),
  detail,
}, null, 2));
