import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {readScene} from '../public/js/estudio-cena.mjs';

const data=await mkdtemp('/tmp/frontiers-vfx-v122-');
let child,base;
function cookie(r){return r.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ')}
async function request(path,body,session='',extra={}){
 const res=await fetch(base+path,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(session?{cookie:session}:{}),...extra},...(body?{body:JSON.stringify(body)}:{})});
 return {status:res.status,json:await res.json(),cookie:cookie(res)};
}
function ok(r){assert(r.status<300,JSON.stringify(r.json));return r;}
try{
 child=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:'0',DATA_DIR:data,VFX_AI_ENABLE:'0'},stdio:['ignore','pipe','inherit']});
 base=await new Promise((done,fail)=>{child.stdout.on('data',d=>{const m=String(d).match(/http:\/\/127\.0\.0\.1:\d+/);if(m)done(m[0])});child.on('exit',fail);child.on('error',fail);});
 const gm=ok(await request('/api/rooms',{name:'VFX v122',memberName:'GM'}));const path='/api/rooms/'+gm.json.code;
 const player=ok(await request(path+'/join',{name:'Player'}));
 const spectator=ok(await request(path+'/join',{name:'Spectator',spectator:true}));
 function action(u,type,payload={},session=u.cookie,extra={}){return request(path+'/action',{memberId:u.json.memberId,type,payload,boardEpoch:null},session,extra);}
 ok(await action(gm,'plugin.set',{plugin:'vfx',on:true}));ok(await action(gm,'plugin.set',{plugin:'vfxstudio',on:true}));
 let a=ok(await action(player,'studio.availability'));assert.equal(a.json.localAvailable,true);assert.equal(a.json.available,false);
 let list=ok(await action(player,'studio.library.list'));const initial=list.json.table.length;
 const prompt='Dois chicotes elétricos roxos acertam o inimigo, sem fumaça, núcleo #1155FF. ';
 const generated=ok(await action(player,'studio.create',{idea:prompt}));
 const recipe=readScene(generated.json.recipe);
 assert.equal(generated.json.local,true);assert.equal(recipe.form,'ELO');assert.equal(recipe.material,'electric');assert.equal(recipe.palette[2],'#1155ff');
 assert.equal(recipe.tracks.find(x=>x.kind==='lash').count,2);assert(!recipe.tracks.some(x=>x.kind==='smoke'));
 list=ok(await action(player,'studio.library.list'));assert.equal(list.json.table.length,initial+1);
 const invalid=await action(player,'studio.create',{idea:'Nove chicotes roxos'});assert.equal(invalid.status,422);assert.equal(invalid.json.code,'studio_needs_details');
 list=ok(await action(player,'studio.library.list'));assert.equal(list.json.table.length,initial+1);
 assert.equal((await action(player,'studio.create',{idea:prompt},'')).status,403);
 assert.equal((await action(player,'studio.create',{idea:prompt},spectator.cookie)).status,403);
 assert.equal((await action(spectator,'studio.create',{idea:prompt})).status,403);
 assert.equal((await action(player,'studio.create',{idea:prompt},player.cookie,{'sec-fetch-site':'cross-site'})).status,403);
 console.log('VFX v122 HTTP: local availability, exact recipe, persisted library, rejected invalid prompt, identity/spectator/cross-site: OK');
}finally{
 if(child&&child.exitCode===null){const exited=once(child,'exit');child.kill();await exited;}
 await rm(data,{recursive:true,force:true});
}
