// Uso em shell autorizado, nunca por HTTP. A origem não é modificada.
import { readFile, open } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
const [source,destination] = process.argv.slice(2);
try {
  if(!source || !destination) throw Error('Uso: node tools/salvar-snapshot.mjs BANCO.json BACKUP_NOVO.json');
  const bytes = await readFile(resolve(source)); // arquivo publicado pelo rename atômico
  const data = JSON.parse(bytes.toString('utf8'));
  const ids = new Set();
  if(data?.format!=='frontiers-v2'||data?.version!==1||!Array.isArray(data.rooms)) throw Error('Formato de backup desconhecido.');
  for(const room of data.rooms){
    if(!room||typeof room.code!=='string'||!room.code||typeof room.hostKey!=='string'||!room.hostKey||
       !Array.isArray(room.members)||ids.has(room.code))throw Error('O backup contém salas inválidas ou duplicadas.');
    ids.add(room.code);
  }
  const hash = value=>createHash('sha256').update(value).digest('hex');
  const dst=resolve(destination);
  const file=await open(dst,'wx',0o600);
  try {await file.writeFile(bytes);await file.sync();}finally{await file.close();}
  const check = await readFile(dst);
  if(!check.equals(bytes))throw Error('Verificação do conteúdo falhou. Não use esta cópia.');
  console.log(JSON.stringify({ok:true,bytes:bytes.length,rooms:data.rooms.length,sha256:hash(bytes)}));
}catch(e){
  console.error(e?.code==='EEXIST'?'O destino já existe. Nada foi substituído.':e?.message || 'Erro ao verificar a cópia.');
  process.exitCode=1;
}
