import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'fvtt-fog-vector-'));
let server;
async function start() {
  server = spawn(process.execPath, ['server.mjs'], {env: {...process.env, DATA_DIR:directory, HOST:'127.0.0.1', PORT:'0'}, stdio:['ignore','pipe','inherit']});
  let output = '';
  for await (const d of server.stdout) {
    output += d;
    const m = output.match(/127\.0\.0\.1:(\d+)/);
    if (m) return 'http://127.0.0.1:' + m[1];
  }
  throw Error('Servidor não iniciou.');
}
async function stop() { if (server?.exitCode === null) { const done=once(server,'exit'); server.kill('SIGTERM'); await done; } }
let base;
async function json(route, body, expected=200) {
  const result=await fetch(base+route,body ? {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)} : {});
  const data=await result.json();
  assert.equal(result.status, expected, JSON.stringify(data));
  return data;
}
const brush={id:'fog-test-one', mode:'reveal', kind:'brush', points:[[64.75,81.26],[240.1,128.5]], radius:23.25};
try {
  base=await start();
  const {code,memberId}=await json('/api/rooms',{name:'Névoa vetorial',memberName:'Mestre'},201);
  const room='/api/rooms/'+code;
  const a=(type,payload,id=memberId,status)=>json(room+'/action',{memberId:id,type,payload},status);
  const {memberId:other}=await json(room+'/join',{name:'Jogador'});
  const state=async (id=other)=>(await json(room+'/state?member='+id)).state;
  await a('fog.paint',{cells:[[64,64]]});
  await a('fog.edit',{ops:[brush]},other,403);
  function makeOp(id, extra={}) { return {...brush, id, ...extra}; }
  await a('fog.edit',{ops:[makeOp('fog-could-stick'),makeOp('fog-bad-radius',{radius:10000})]},memberId,400);
  assert.equal((await state()).fog.ops,undefined,'lote inválido não é aplicado pela metade');
  const stream=await fetch(base+room+'/events?member='+other,{signal:AbortSignal.timeout(5000)});
  const reader=stream.body.getReader();
  await a('fog.edit',{ops:[brush]});
  let buffered='';
  while (!buffered.includes('fogPatch')) {
    const next=await reader.read();
    assert.equal(next.done,false);
    buffered+=new TextDecoder().decode(next.value);
  }
  assert.match(buffered,/event: fog\b[\s\S]*fogPatch/);
  assert.match(buffered,/"points":\[\[64\.8,81\.3\]/);
  await reader.cancel();
  await a('fog.edit',{ops:[brush]});
  assert.deepEqual((await state()).fog.cells,[[64,64]]);
  assert.equal((await state()).fog.ops.length,1,'repetir id confirmado é idempotente');
  await a('fog.edit',{ops:[makeOp(brush.id,{radius:32})]},memberId,400);
  const hides=makeOp('fog-circle-hide',{mode:'hide',kind:'circle',points:[[120,100],[140,108]]});
  await a('fog.edit',{ops:[hides]});
  assert.deepEqual((await state()).fog.ops.map(x=>x.id),[brush.id,hides.id]);
  await a('fog.undo',{ids:[hides.id]},other,403);
  await a('fog.undo',{ids:[hides.id]});
  await stop();
  base=await start();
  const saved=(await state()).fog;
  assert.deepEqual(saved.cells,[[64,64]]);
  assert.deepEqual(saved.ops.map(x=>x.id),[brush.id]);
  await a('fog.clear',{});
  assert.deepEqual((await state()).fog,{on:false,cells:[]});
  console.log('PASS vetor, precisão decimal, SSE incremental, compatibilidade legada, permissões, atomicidade, idempotência, desfazer e reinício');
} finally { await stop(); await fs.rm(directory,{recursive:true,force:true}); }
