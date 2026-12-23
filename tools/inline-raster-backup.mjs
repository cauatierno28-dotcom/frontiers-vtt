// Offline recovery: write a NEW v120-compatible inline JSON copy. Never run
// against a live database or overwrite originals. Include the blob directory.
import fs from 'node:fs/promises';
import path from 'node:path';
import {rasterStore,atomicWrite} from '../lib/durable-store.mjs';
const [source,destination]=process.argv.slice(2).map(f=>path.resolve(f));
if(!source||!destination||source===destination)throw new Error('Uso: node tools/inline-raster-backup.mjs copia/frontiers-v2.json outra-pasta/frontiers-v2.json');
try{await fs.access(destination);throw new Error('Destino já existe. Escolha um novo arquivo.');}
catch(e){if(e.code!=='ENOENT')throw e;}
const decoded=rasterStore(path.dirname(source)).decode(await fs.readFile(source,'utf8'));
await atomicWrite(destination,JSON.stringify(decoded));
console.log('Cópia inline criada; original e imagens intactos.');
