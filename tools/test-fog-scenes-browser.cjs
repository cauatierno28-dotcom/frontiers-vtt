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
   assert.equal(await g.getByRole('button',{name:'Cobrir Biblioteca secreta',exact:true}).textContent(),'Cobrir');
   const primary=await g.evaluate(()=>App.state().fogScene);
   await g.evaluate(()=>App.api('plugin.set',{plugin:'worldmap',on:true}));
   const stages=await g.evaluate(async()=>{
     const image='data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%221000%22%20height=%22800%22%3E%3C/svg%3E';
     const add=(name,x)=>App.api('worldmap.region.add',{name,x,y:30,mapImage:image});
     return [(await add('Estalagem A',45)).regionId,(await add('Estalagem B',65)).regionId];
   });
   const openScene=(id)=>g.evaluate((id)=>App.api('worldmap.region.open',{id}),id);
   await openScene(stages[0]);
   await wait(g,(id)=>App.state().fogScene==='reg-'+id,stages[0]);
   await wait(p,()=>App.state().map.image.startsWith('data:')&&App.state().fog.on&&!App.state().fog.ops?.length);
   assert.equal(await p.evaluate(()=>App.state().fogScene),undefined,'identidade interna é só GM');
   await opaque(p,{x:520,y:411,value:255});
   const op=(id)=>({id,mode:'reveal',kind:'brush',radius:20,points:[[310,280],[325,300]]});
   const oldStroke=op('late-only-origin');
   await g.evaluate(({key,oldStroke})=>App.api('fog.edit',{sceneKey:key,ops:[oldStroke]}),{key:primary,oldStroke});
   assert.equal(await p.evaluate(()=>App.state().fog.ops?.length||0),0,'traço atrasado não vaza à cena ativa');
   const firstScene='reg-'+stages[0], liveStroke=op('first-inn-stroke');
   await g.evaluate(({key,liveStroke})=>App.api('fog.edit',{sceneKey:key,ops:[liveStroke]}),{key:firstScene,liveStroke});
   await wait(p,()=>App.state().fog.ops?.some(o=>o.id==='first-inn-stroke'));
   await openScene(stages[1]);
   await wait(g,(id)=>App.state().fogScene==='reg-'+id,stages[1]);
   await wait(p,()=>App.state().fog.on&&!App.state().fog.ops?.length);
   assert.equal(await g.evaluate(()=>App.state().fog.regions?.length||0),0);
   await openScene(stages[0]);
   await wait(p,()=>App.state().fog.ops?.some(o=>o.id==='first-inn-stroke'));
   await g.evaluate(()=>App.api('map.set',{image:null,blank:true,grid:{size:64}}));
   await wait(g,key=>App.state().fogScene===key,primary);
   await wait(p,()=>App.state().fog.ops?.some(o=>o.id==='late-only-origin'));
   assert.equal(await g.evaluate(()=>App.state().fog.regions[0].name),'Biblioteca secreta');
   assert.deepEqual(errors,[]);
   await g.evaluate(()=>App.api('plugin.set',{plugin:'export',on:true}));
   const archive=await g.evaluate(async()=> (await App.api('campaign.export',{})).campaign);
   assert.ok(archive.fogScenes[firstScene].ops.some(x=>x.id==='first-inn-stroke'));
   assert.equal(archive.fogScene,primary);
   await g.evaluate(async (exported)=> {
     await App.api('fog.clear',{});
     await App.api('campaign.import',{campaign:exported});
   },archive);
   await wait(g,()=>App.state().fog.regions?.[0]?.name==='Biblioteca secreta');
   await stop();await start();await g.reload(); await wait(g,()=>!!App.state()?.fogScene);
   await openScene(stages[0]);await wait(g,()=>App.state().fog.ops?.some(o=>o.id==='first-inn-stroke'));
   console.log('PASS cenas independentes mesmo com imagem idêntica, nenhuma fuga de traços, rascunhos na cena original, exportar/importar e reiniciar');
 }finally{ await browser.close();await stop();await fs.rm(temp,{force:true,recursive:true}); }
})().catch(e=>{console.error(e);process.exitCode=1});
