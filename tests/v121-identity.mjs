import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
const data=await mkdtemp('/tmp/fvtt-auth-test-');let p,base;
function cookie(s){return s.map(x=>x.split(';')[0]).join('; ')}
async function boot(){p=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:'0',DATA_DIR:data},stdio:['ignore','pipe','inherit']});base=await new Promise((res,rej)=>{p.stdout.on('data',d=>{const m=String(d).match(/http:\/\/127\.0\.0\.1:\d+/);if(m)res(m[0])});p.on('exit',rej)});}
async function stop(){if(p&&p.exitCode===null){const exit=once(p,'exit');p.kill();await exit}}
async function api(path,body,cookies='',extra={}){const r=await fetch(base+path,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(cookies?{cookie:cookies}:{}),...extra},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,j:await r.json(),cookie:cookie(r.headers.getSetCookie())}}
function ok(r){assert(r.status<300,JSON.stringify(r.j));return r}
let i=0;const check=(status,s)=>{assert.equal(status,s);i++};
try{
await boot();
const gm=ok(await api('/api/rooms',{name:'A',memberName:'GM'}));const code=gm.j.code,path='/api/rooms/'+code;const player=ok(await api(path+'/join',{name:'Player'}));const p2=ok(await api(path+'/join',{name:'Other'}));const spec=ok(await api(path+'/join',{name:'Spectator',spectator:true}));const other=ok(await api('/api/rooms',{name:'B',memberName:'Other GM'}));
const get=(u,c=u.cookie)=>api(path+'/state?format=compact&member='+u.j.memberId,null,c);
const action=(u,type,payload,c=u.cookie,id=u.j.memberId)=>api(path+'/action',{memberId:id,type,payload,boardEpoch:null},c);
check((await get(gm,'')).status,403);check((await get(gm,player.cookie)).status,403);check((await get(gm,other.cookie)).status,403);check((await get(player)).status,200);check((await get(spec)).status,200);
check((await fetch(base+path+'/events?member='+gm.j.memberId,{headers:{cookie:player.cookie}})).status,403);
const stream=new AbortController();const es=await fetch(base+path+'/events?member='+player.j.memberId,{headers:{cookie:player.cookie},signal:stream.signal});check(es.status,200);const read=es.body.getReader();const initial=await read.read();assert.match(new TextDecoder().decode(initial.value),/event: state/);stream.abort();
check((await action(gm,'token.add',{id:'npc',name:'Secret',layer:'secreta',x:10,y:10})).status,200);
check((await action(player,'token.add',{id:'own',x:50,y:50})).status,200);
check((await action(p2,'token.move',{id:'own',x:60,y:60})).status,403);
check((await action(player,'token.move',{id:'own',x:60,y:60})).status,200);
check((await action(player,'token.add',{id:'bad',sheetId:p2.j.memberId,x:50,y:50})).status,403);
check((await action(player,'token.move',{id:'own',sheetId:p2.j.memberId})).status,403);
check((await action(player,'token.move',{id:'npc',x:80,y:80})).status,403);
check((await action(player,'token.move',{id:'npc',x:80,y:80},player.cookie,gm.j.memberId)).status,403);
check((await action(spec,'token.add',{id:'sp',x:50,y:50})).status,403);
assert(!(await get(player)).j.state.tokens.some(t=>t.id==='npc'));check((await api(path+'/action',{memberId:gm.j.memberId,type:'chat',payload:{text:'X'}},gm.cookie,{'sec-fetch-site':'cross-site'})).status,403);
check((await api(path+'/restore-seat',{memberId:gm.j.memberId,hostKey:'wrong'},player.cookie)).status,403);
const restore=ok(await api(path+'/restore-seat',{memberId:gm.j.memberId,hostKey:gm.j.hostKey},gm.cookie));check((await get(gm,restore.cookie)).status,200);check((await get(gm,gm.cookie)).status,403);
const invite=ok(await api(path+'/access',{memberId:gm.j.memberId,cmd:'rotate',hours:24,confirm:true},restore.cookie));assert(invite.j.invite);check((await api(path+'/join',{name:'Denied'})).status,403);const invited=ok(await api(path+'/join',{name:'Invited',invite:invite.j.invite}));check((await get(invited)).status,200);
await stop();
const db=JSON.parse(await readFile(data+'/frontiers-v2.json','utf8'));const room=db.rooms.find(r=>r.code===code);delete room.members.find(m=>m.id===p2.j.memberId).powersSeatHash;await writeFile(data+'/frontiers-v2.json',JSON.stringify(db));await boot();
check((await get(invited)).status,200);check((await get(p2)).status,403);check((await get(p2,player.cookie)).status,403);check((await get(gm,restore.cookie)).status,200);
console.log('PASS',i,'HTTP/SSE checks and private state + guest/GM recovery/protected invite/legacy no-cookie denial');
}finally{await stop();await rm(data,{recursive:true,force:true})}
