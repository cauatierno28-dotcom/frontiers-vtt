import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const data=await fs.mkdtemp(path.join(os.tmpdir(),'frontiers-durable-server-'));
let server,url,seq=0;
async function boot(){
 server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,HOST:'127.0.0.1',PORT:'0',DATA_DIR:data,RAILWAY_VOLUME_MOUNT_PATH:data,FRONTIERS_REQUIRE_PERSISTENT:'1'},stdio:['ignore','pipe','pipe']});
 url=await new Promise((res,rej)=>{server.stdout.on('data',d=>{let m=String(d).match(/http:\/\/127\.0\.0\.1:\d+/);if(m)res(m[0])});server.on('exit',()=>rej(Error('server exited')));});
}
async function stop(signal='SIGKILL'){if(server?.exitCode===null){let e=once(server,'exit');server.kill(signal);await e;}}
async function request(route,body,cookie) {
 const response=await fetch(url+route,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(cookie?{cookie}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const j=await response.json();assert.ok(response.ok,JSON.stringify(j));return {j,cookie:response.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ')};
}
try{
 await boot();
 const {j:c,cookie:gm}=await request('/api/rooms',{name:'Teste storage',memberName:'GM'});
 const route='/api/rooms/'+c.code;
 const state=async()=> (await request(route+'/state?format=compact&member='+c.memberId,null,gm)).j.state;
 const act=(type,payload,epoch=null)=>request(route+'/action',{type,payload,memberId:c.memberId,boardEpoch:epoch,clientId:'qa-'+(++seq)},gm);
 const image='data:image/webp;base64,'+(await fs.readFile(path.join(root,'public/art/token-arquivista.webp'))).toString('base64');
 await act('map.set',{image,grid:{size:64}});
 const normalized=(await state()).map.image; const epoch=(await state()).boardEpoch;
 await act('token.add',{id:'t0',name:'Token',x:64,y:64,image},epoch);
 const before=(await request('/api/health')).j.persistence.commitsSinceBoot;
 await Promise.all(Array.from({length:24},(_,i)=>act('chat',{text:'chat '+i},epoch)));
 const after=(await request('/api/health')).j.persistence.commitsSinceBoot;
 const saved=await fs.readFile(path.join(data,'frontiers-v2.json'),'utf8');
 assert(!saved.includes(normalized));assert(saved.includes('@frontiers-storage:blob:webp:'));
 assert.equal((await fs.readdir(path.join(data,'frontiers-raster-blobs-v1'))).length,1);
 assert(after-before<24,'concurrent requests did not coalesce');
 await stop();await boot();
 let s=await state();assert.equal(s.map.image,normalized);assert.equal(s.tokens[0].image,normalized);assert.equal(s.chat.filter(m=>m.text.startsWith('chat ')).length,24);
 await act('plugin.set',{plugin:'export',on:true});
 let exported=(await act('campaign.export',{})).j.campaign;
 assert.equal(exported.map.image,normalized);
 assert.equal(exported.tokens[0].image,normalized);
 console.log(JSON.stringify({pass:'server SIGKILL after ACK; 24 messages preserved; map+token restored; portable campaign dataURL intact',chatWrites:after-before,manifestBytes:saved.length,imageDataUrlBytes:normalized.length}));
}finally{await stop();await fs.rm(data,{recursive:true,force:true})}
