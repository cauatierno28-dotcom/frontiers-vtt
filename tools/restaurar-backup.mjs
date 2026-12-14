/* Uso: node tools/restaurar-backup.mjs BACKUP.json DIRETORIO_NOVO
 * Cópia isolada do banco completo: nunca substitui um diretório existente.
 * O arquivo contém dados privados de todas as mesas e não é um export de campanha. */
import { readFile, mkdir, open } from 'node:fs/promises';
import { resolve, join } from 'node:path';
const [origem, destino] = process.argv.slice(2);
try {
  if (!origem || !destino) throw new Error('Informe o arquivo e um diretório novo.');
  const bytes = await readFile(resolve(origem));
  const data = JSON.parse(bytes.toString('utf8'));
  if (data?.format !== 'frontiers-v2' || data.version !== 1 || !Array.isArray(data.rooms))
    throw new Error('Escolha um backup completo do servidor Frontiers v1.');
  const paths = new Set();
  if (data.rooms.some(r => !r || typeof r.hostKey !== 'string' || typeof r.code !== 'string' ||
      !Array.isArray(r.members) || paths.has(r.code) || (paths.add(r.code), false)))
    throw new Error('O backup tem salas inválidas ou repetidas.');
  const dir = resolve(destino);
  await mkdir(dir,{mode:0o700});
  const fh=await open(join(dir,'frontiers-v2.json'),'wx',0o600);
  try { await fh.writeFile(bytes); await fh.sync(); } finally { await fh.close(); }
  console.log('Backup copiado para um diretório novo. Inicie uma instância isolada usando esse DATA_DIR.');
} catch(e) {
  console.error(e.code==='EEXIST'?'O destino já existe. Nada foi substituído.':e.message);
  process.exitCode=1;
}
