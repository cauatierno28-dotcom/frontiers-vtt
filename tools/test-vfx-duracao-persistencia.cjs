/* Reinicia apenas uma instância local isolada em diretório novo. */
const assert=require('node:assert/strict'), child=require('node:child_process'), fs=require('node:fs');
const port=process.env.VFX_TEST_PORT||'18515', root='http://127.0.0.1:'+port, dir=fs.mkdtempSync('/tmp/v82-vfx-fixtures-');
async function start(){
 const s=child.spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:port,DATA_DIR:dir},stdio:['ignore','pipe','pipe']});
 const ready=new Promise((ok,no)=>{const t=setTimeout(()=>no(Error('Servidor de teste não iniciou.')),4000);s.once('error',no);s.stdout.on('data',b=>{if(b.toString().includes('ouvindo')){clearTimeout(t);ok();}});s.stderr.on('data',b=>process.stderr.write(b));});
 try{await ready;return s;}catch(e){s.kill();throw e;}
}
function stop(s){return new Promise(ok=>{if(!s||s.exitCode!==null)return ok();s.once('exit',ok);s.kill();});}
async function req(path,body){
 const res=await fetch(root+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{}), data=await res.json();
 assert.equal(res.ok,true,JSON.stringify(data));return data;
}
(async()=>{
 let p=await start();
 try{
  const me=await req('/api/rooms',{name:'Mestre QA'}), path='/api/rooms/'+me.code;
  const a=(type,payload={})=>req(path+'/action',{memberId:me.memberId,type,payload});
  const state=()=>req(path+'/state?format=compact&member='+me.memberId).then(x=>x.state);
  const tokenId='t-vfx-restart', condition={id:'veneno',nome:'Envenenado',icone:'veneno'}, vfxId='visao-1';
  await a('plugin.set',{plugin:'vfx',on:true});await a('token.add',{id:tokenId,name:'Token QA',x:110,y:90});
  await a('token.condition',{tokenId,condition,on:true});
  await a('initiative.add',{tokenId});await a('initiative.next');
  const {initiative}=await state();
  await a('vfx.pin.add',{tokenId,vfxId,lifetime:{kind:'turn',round:initiative.round,turnId:initiative.turnId}});
  await a('vfx.pin.add',{tokenId,vfxId,lifetime:{kind:'condition',conditionId:condition.id}});
  await stop(p);p=await start();
  assert.equal((await state()).vfxPins.length,2);
  await a('initiative.next');await a('token.condition',{tokenId,condition,on:false});await a('token.condition',{tokenId,condition,on:true});
  await stop(p);p=await start();
  assert.equal((await state()).vfxPins.length,0);
  console.log('PASS vínculos ativos sobrevivem ao reinício; vínculos vencidos não reaparecem.');
 }finally{await stop(p);}
})().catch(e=>{console.error(e);process.exit(1);});
