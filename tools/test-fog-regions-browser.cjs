// Dois clientes reais, rede/SSE real e reinício com a mesma pasta de dados.
const { chromium } = require('playwright');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const assert=require('node:assert/strict');
const delay=(ms)=>new Promise((r)=>setTimeout(r,ms));
(async () => {
 const root=path.resolve(__dirname,'..'), temp=await fs.mkdtemp(path.join(os.tmpdir(),'fog-regions-'));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--no-sandbox']});
 let server, url, port='0';
 async function start() {
   server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,DATA_DIR:temp,PUBLIC_DIR:path.join(root,'public'),HOST:'127.0.0.1',PORT:port},stdio:['ignore','pipe','inherit']});
   let out='';
   for await(const chunk of server.stdout) {
     out+=chunk;
     const match=out.match(/127\.0\.0\.1:(\d+)/);
     if(match){port=match[1];url='http://127.0.0.1:'+port;return;}
   }
   throw Error('Servidor não iniciou');
 }
 async function stop() { if(server?.exitCode===null){const done=once(server,'exit');server.kill('SIGTERM');await done;} }
 const wait=(page,fn,arg)=>page.waitForFunction(fn,arg,{timeout:9000});
 const opaque=(p,a)=>wait(p,({x,y,value})=>{const c=document.getElementById('fog-canvas');return c.width>100&&c.getContext('2d').getImageData(x,y,1,1).data[3]===value;},a);
 try {
   await start();
   const g=await browser.newPage({viewport:{width:1160,height:820},serviceWorkers:'block'});
   const p=await browser.newPage({viewport:{width:1160,height:820},serviceWorkers:'block'});
   const errors=[];
   [g,p].forEach(pg=>pg.on('pageerror',e=>errors.push(String(e))));
   await g.goto(url);
   await g.locator('[data-toggle=create]').click();
   await g.locator('#form-create [name=player]').fill('Mestre QA');
   await g.locator('#form-create [name=room]').fill('Névoa QA');
   await g.locator('#form-create button[type=submit]').click();
   await g.locator('#created-enter').click();
   await g.locator('#empty-grid').click();
   const code=(await g.locator('#room-code-label').textContent()).trim();
   await p.goto(url); await p.locator('[data-toggle=join]').click();
   await p.locator('#form-join [name=code]').fill(code);
   await p.locator('#form-join [name=player]').fill('Jogador QA');
   await p.locator('#form-join button[type=submit]').click();
   await wait(p,()=>Boolean(window.App?.state()?.map));
   await wait(g,()=>Boolean(window.App?.state()?.map));
   await g.locator('#fog-btn').click(); await g.locator('#fog-toggle').click();
   await wait(p,()=>App.state().fog.on); await opaque(p,{x:520,y:411,value:255});
   const original=await p.evaluate(()=>App.state().revision);
   await g.getByRole('button',{name:'Salas',exact:true}).click();
   await g.getByRole('textbox',{name:'Nome da sala'}).fill('Biblioteca secreta');
   await g.getByRole('button',{name:'Preparar área'}).click();
   assert.equal(await g.locator('#fog-shape').inputValue(),'rect');
   await g.mouse.move(429,332);await g.mouse.down();await g.mouse.move(631,499,{steps:9});await g.mouse.up();
   await wait(g,()=>App.state().fog.regions?.length===1);
   assert.equal(await g.getByRole('list',{name:'Salas preparadas'}).getByText('Biblioteca secreta').count(),1);
   const region=await g.evaluate(()=>App.state().fog.regions[0]);
   assert.equal(await p.evaluate(()=>App.state().revision),original,'jogador não recebe SSE de rascunho');
   assert.equal(await p.evaluate(()=>App.state().fog.regions),undefined);
   assert.equal(await p.locator('#fog-btn').isVisible(),false);
   const playerId=await p.evaluate(()=>App.memberId());
   const refused=await fetch(url+'/api/rooms/'+code+'/action',{method:'POST',headers:{'content-type':'application/json'},
     body:JSON.stringify({memberId:playerId,type:'fog.region.toggle',payload:{id:region.id,reveal:true}})});
   assert.equal(refused.status,403);
   await g.getByRole('button',{name:'Revelar Biblioteca secreta',exact:true}).click();
   await wait(p,()=>App.state().fog.ops?.[0]?.mode==='reveal'); await opaque(p,{x:520,y:411,value:0});
   assert.equal(await p.evaluate(()=>JSON.stringify(App.state().fog).includes('Biblioteca secreta')),false);
   await g.getByRole('button',{name:'Cobrir Biblioteca secreta',exact:true}).click();
   await wait(p,()=>App.state().fog.ops?.[0]?.mode==='hide'); await opaque(p,{x:520,y:411,value:255});
   await g.getByRole('button',{name:'Revelar Biblioteca secreta',exact:true}).click();
   await wait(p,()=>App.state().fog.ops?.[0]?.mode==='reveal');
   await stop(); await start();
   await p.reload(); await wait(p,()=>App.state()?.fog?.ops?.[0]?.mode==='reveal');
   await opaque(p,{x:520,y:411,value:0});
   await g.reload(); await wait(g,()=>App.state()?.fog?.regions?.[0]?.name==='Biblioteca secreta');
   await g.locator('#fog-btn').click(); await g.getByRole('button',{name:'Salas',exact:true}).click();
   const label=await g.getByRole('button',{name:'Cobrir Biblioteca secreta',exact:true}).textContent();
   assert.equal(label,'Cobrir');
   g.once('dialog', d=>d.accept());
   await g.locator('#fog-clear').click();
   await wait(g,()=>!App.state().fog.on && App.state().fog.regions.length===1);
   await wait(p,()=>!App.state().fog.on && !App.state().fog.regions);
   assert.deepEqual(errors,[]);
   console.log('PASS sala preparada via interface; GM vê cadastro, jogador não; clique revela, recobre; reconexão, reinício e limpar sem perder a sala');
 }finally{ await browser.close();await stop();await fs.rm(temp,{force:true,recursive:true}); }
})().catch(e=>{console.error(e);process.exitCode=1});
