import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {rasterStore,atomicWrite,durableGroupCommit} from '../lib/durable-store.mjs';
import {setTimeout as sleep} from 'node:timers/promises';
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'frontiers-storage-'));
try{
 const codec=rasterStore(dir);const bytes=await fs.readFile(new URL('../public/art/token-arquivista.png',import.meta.url));
 const data='data:image/png;base64,'+bytes.toString('base64');
 const legacy={format:'frontiers-v2',rooms:[{map:{image:data},token:{image:data},notes:['@frontiers-storage:blob:fake','literal']}]};
 assert.deepEqual(codec.decode(JSON.stringify(legacy)),legacy);
 const encoded=await codec.encode(legacy);
 assert(encoded.length<1000);
 assert.equal((await fs.readdir(path.join(dir,'frontiers-raster-blobs-v1'))).length,1);
 assert.deepEqual(rasterStore(dir).decode(encoded),legacy);
 assert.equal(await codec.encode(legacy),encoded);
 const stored=(await fs.readdir(path.join(dir,'frontiers-raster-blobs-v1')))[0];
 await fs.writeFile(path.join(dir,'frontiers-raster-blobs-v1',stored),Buffer.from('corrupt'));
 assert.throws(()=>rasterStore(dir).decode(encoded),/corrompida/);
 await fs.unlink(path.join(dir,'frontiers-raster-blobs-v1',stored));
 assert.throws(()=>rasterStore(dir).decode(encoded),e=>e.code==='ENOENT');
 let snapshots=0,dirty=false,value=0,failNext=false;
 const file=path.join(dir,'commits.json');const g=durableGroupCommit(async()=>{
   const v=value;if(failNext){failNext=false;throw Error('disk failed');}
   snapshots++;await atomicWrite(file,JSON.stringify({v}));await sleep(20);
 },{windowMs:20,onDirty:v=>{dirty=v;}});
 await Promise.all(Array.from({length:32},()=>{value++;return g.request()}));
 assert.equal(snapshots,1);assert.equal(JSON.parse(await fs.readFile(file)).v,32);assert.equal(dirty,false);
 const first=(value++,g.request());await sleep(25);const second=(value++,g.request());await first;assert.equal(dirty,true);await second;assert.equal(JSON.parse(await fs.readFile(file)).v,34);
 failNext=true;const failed=await Promise.allSettled([g.request(),g.request()]);assert(failed.every(x=>x.status==='rejected'));assert(dirty);value++;await g.request();assert.equal(dirty,false);
 console.log('PASS legacy, immutable blobs, 2 references/1 blob, marker escaping, corruption fail closed, 32 concurrent callers/1 commit, late arrivals + failed cohort recovery');
}finally{await fs.rm(dir,{recursive:true,force:true})}
