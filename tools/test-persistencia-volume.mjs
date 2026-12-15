import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
const dir=await mkdtemp(join(tmpdir(),'frontiers-volume-'));
const vol=join(dir,'volume'),outside=join(dir,'outside');
const server=fileURLToPath(new URL('../server.mjs',import.meta.url));
const save=fileURLToPath(new URL('./salvar-snapshot.mjs',import.meta.url));
const restore=fileURLToPath(new URL('./restaurar-backup.mjs',import.meta.url));
const pathdb=d=>join(d,'frontiers-v2.json');
await mkdir(vol);
let p;
async function boot(dataDir,mount=vol){
 const env={...process.env,PORT:'0',HOST:'127.0.0.1',RAILWAY_VOLUME_MOUNT_PATH:mount,FRONTIERS_REQUIRE_PERSISTENT:'1'};
 delete env.DATA_DIR;
 if(dataDir)env.DATA_DIR=dataDir;
 p=spawn(process.execPath,[server],{env,stdio:['ignore','pipe','pipe']});
 p.stderr.resume();
 let out='';
 return await new Promise((res,rej)=>{
  const t=setTimeout(()=>rej(Error('processo não iniciou')),8000);
  p.once('exit',code=>{clearTimeout(t);rej(Error('servidor encerrou: '+code));});
  p.stdout.on('data',b=>{out+=b;const m=out.match(/127\.0\.0\.1:(\d+)/);if(m){clearTimeout(t);res('http://127.0.0.1:'+m[1]);}});
 });
}
async function end(){if(p&&p.exitCode==null){p.kill('SIGTERM');await once(p,'exit');}}
const create=(b,name)=>fetch(b+'/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name})});
try{
 let origin=await boot(outside);
 let refused=await create(origin,'recusada');assert.equal(refused.status,503);
 assert.equal((await refused.json()).code,'storage_blocked');
 await end();
 origin=await boot(undefined); // variável anunciada pelo serviço; não precisa de DATA_DIR
 const health=await (await fetch(origin+'/api/health')).json();
 assert.equal(health.persistence.usingDeclaredVolume,true);
 assert.equal(health.persistence.writeProtected,false);
 let r=await create(origin,'Teste isolado de persistência');assert.equal(r.status,201);
 const code=(await r.json()).code;assert.ok(code);
 const bkp=join(dir,'bkp.json'), restored=join(dir,'restored');
 let saved=JSON.parse(execFileSync(process.execPath,[save,pathdb(vol),bkp],{encoding:'utf8'}));
 assert.equal(saved.rooms,1);assert.match(saved.sha256,/^[a-f\d]{64}$/);
 const cp=spawn(process.execPath,[save,pathdb(vol),bkp],{stdio:'ignore'});
 let [failure]=await once(cp,'exit');assert.equal(failure,1);
 execFileSync(process.execPath,[restore,bkp,restored]);
 assert.deepEqual(await readFile(pathdb(restored)),await readFile(pathdb(vol)));
 await end();
 origin=await boot(restored,restored);
 const after=await (await fetch(origin+'/api/health')).json();
 assert.equal(after.persistence.roomsLoaded,1);
 assert.equal(after.persistence.writeProtected,false);
 assert.ok(JSON.parse(await readFile(pathdb(restored),'utf8')).rooms.some(x=>x.code===code));
 await end();
 const damaged='{"format":"frontiers-v2","rooms":[{}]}';
 await writeFile(pathdb(vol),damaged,'utf8');
 origin=await boot(vol);
 assert.equal((await create(origin,'não substitui')).status,503);
 assert.equal(await readFile(pathdb(vol),'utf8'),damaged);
 console.log('PASS volume declarado, bloqueio fora dele, snapshot verificado por SHA-256, restauração isolada após reinício e proteção contra sobrescrita de banco ilegível.');
}finally{await end();await rm(dir,{recursive:true,force:true});}
