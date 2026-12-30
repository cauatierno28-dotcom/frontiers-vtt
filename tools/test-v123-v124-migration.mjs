import {spawn} from 'node:child_process';import {once} from 'node:events';import {mkdtemp,readFile,rm,stat} from 'node:fs/promises';import assert from 'node:assert/strict';
import path from 'node:path';
const data=await mkdtemp('/tmp/fvtt-upgrade-');let child,url;
const base=process.env.FRONTIERS_V123_DIR||path.resolve('../../frontiers-v123/candidate');
async function start(cwd,release){child=spawn(process.execPath,['server.mjs'],{cwd,env:{...process.env,HOST:'127.0.0.1',PORT:'0',DATA_DIR:data,FRONTIERS_REQUIRE_PERSISTENT:'1',RAILWAY_VOLUME_MOUNT_PATH:data,VFX_AI_ENABLE:'0'},stdio:['ignore','pipe','inherit']});url=await new Promise((res,rej)=>{child.stdout.on('data',d=>{let m=String(d).match(/http:\/\/127\.0\.0\.1:\d+/);if(m)res(m[0])});child.on('exit',rej)});let h=(await call('/api/health')).j;assert.equal(h.release,release);return h;}
async function stop(signal='SIGTERM'){if(child?.exitCode===null){let e=once(child,'exit');child.kill(signal);await e;}}
async function call(route,body,cookie){let r=await fetch(url+route,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(cookie?{cookie}:{})},...(body?{body:JSON.stringify(body)}:{})});let j=await r.json();assert(r.ok,JSON.stringify(j));return{j,cookie:r.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ')};}
try{await start(base,'v123');let rooms=[];
for(let i=0;i<47;i++){const {j,cookie}=await call('/api/rooms',{name:'Mesa QA '+i,memberName:'Mestre '+i});rooms.push({j,cookie})}
const {j:g,cookie:gm}=rooms[0],route='/api/rooms/'+g.code;const {j:p,cookie:pc}=await call(route+'/join',{name:'Jogador QA'});const state=(m=g.memberId,c=gm)=>call(route+'/state?format=compact&member='+m,null,c).then(r=>r.j.state);
const act=(type,payload,m=g.memberId,c=gm,epoch=null)=>call(route+'/action',{type,payload,memberId:m,boardEpoch:epoch},c);
const img='data:image/webp;base64,'+(await readFile('public/art/observatorio-eclipse.webp')).toString('base64');
await act('map.set',{image:img,grid:{size:64}});await act('token.add',{id:'test',name:'PC',ownerId:p.memberId,x:192,y:192,hp:{current:15,max:20}});await act('chat',{text:'Registro QA'},p.memberId,pc,(await state()).boardEpoch);
await act('fog.paint',{cells:[[192,192]]});await act('roll',{dice:[{sides:20,count:1}],mode:'publica'},p.memberId,pc,(await state()).boardEpoch);
await act('plugin.set',{plugin:'vfx',on:true});await act('plugin.set',{plugin:'vfxstudio',on:true});
const oldEffect=(await act('studio.create',{idea:'Dois chicotes elétricos roxos sem fumaça'})).j.recipe;assert.equal(oldEffect.version,1);
const before=await state();await stop();const original=await readFile(path.join(data,'frontiers-v2.json'));
const h=await start(process.cwd(),'v124');assert.equal(h.rooms,47);assert.equal(h.persistence.roomsLoaded,47);assert.equal(h.persistence.backupBeforeUpgrade,true);assert.equal(h.persistence.loadError,null);assert.equal(h.persistence.writeProtected,false);assert.deepEqual(await readFile(path.join(data,'frontiers-v2.pre-v124.json')),original);assert.deepEqual(await readFile(path.join(data,'frontiers-v2.json')),original);
const after=await state();for(const k of ['map','tokens','chat','rolls','fog'])assert.deepEqual(after[k],before[k]);assert.equal((await state(p.memberId,pc)).you.role,'jogador');
const oldLibrary=(await act('studio.library.list',{})).j.table;assert.deepEqual(oldLibrary[0].recipe,oldEffect);
const fresh=(await act('studio.create',{idea:'Um portal roxo na origem, depois três lanças de gelo azul em espiral no inimigo, depois seis borboletas douradas.'})).j.recipe;assert.equal(fresh.version,2);
await act('token.hp',{id:'test',delta:-2},p.memberId,pc,after.boardEpoch);await stop('SIGKILL');const h2=await start(process.cwd(),'v124');assert.equal(h2.rooms,47);const restored=await state();assert.equal(restored.tokens[0].hp.current,13);assert.deepEqual(restored.map,before.map);assert.deepEqual(restored.rolls,before.rolls);const library=(await act('studio.library.list',{})).j.table;assert.equal(library.length,2);assert.deepEqual(library.find(e=>e.recipe.version===1).recipe,oldEffect);assert.deepEqual(library.find(e=>e.recipe.version===2).recipe,fresh);assert.deepEqual(await readFile(path.join(data,'frontiers-v2.pre-v124.json')),original);
console.log('PASS migration v123->v124 47 synthetic rooms; backup identical; no write on boot; guest credentials, map, token, chat, fog, rolls and PV persisted; v1 and v2 VFX recipes survived crash restart.');
}finally{await stop();await rm(data,{recursive:true,force:true})}

