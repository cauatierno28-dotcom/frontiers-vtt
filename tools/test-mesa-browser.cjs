// Smoke isolado: suba npm start localmente; requer playwright e Chromium.
// VTT_URL e CHROMIUM_BIN são opcionais. Não executar em produção.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const origin=process.env.VTT_URL || 'http://127.0.0.1:3000';
assert.ok(['127.0.0.1','localhost','[::1]'].includes(new URL(origin).hostname), 'Use apenas um servidor local de teste.');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,headless:true,args:['--no-sandbox']});
 try {
 const problems=[];
 async function page(opts={}) {
   const c=await b.newContext({viewport:{width:1180,height:760}, serviceWorkers:'block',...opts}), p=await c.newPage();
   p.setDefaultTimeout(7500); p.on('pageerror',e=>problems.push(e.stack)); return p;
 }
 async function room(p){
   await p.goto(origin); await p.locator('[data-toggle=create]').click();
   await p.locator('#form-create [name=player]').fill('Mestre QA');
   await p.locator('#form-create [name=room]').fill('Sala isolada Frontiers');
   await p.locator('#form-create [type=submit]').click();
   await p.locator('#created-enter').click(); await p.locator('#empty-token').waitFor();
 }
 async function addToken(p){
   await p.locator('#empty-token').click();
   const name=p.locator('#hub-token-name'); await name.fill('Guardião QA');
   await p.getByText('Vida e defesa (opcional)').click();
   await p.locator('#hub-token-hp').fill('40');
   await p.locator('#hub-token-defense').fill('10');
   await p.locator('#hub-token-add').click();
   const token=p.getByRole('button',{name:/Token Guardião QA/});
   await token.waitFor(); return token;
 }
 async function drag(p,t){
   const box=await t.boundingBox(), x=box.x+box.width/2,y=box.y+box.height/2;
   await p.mouse.move(x,y); await p.mouse.down(); await p.mouse.move(x+105,y+60,{steps:8}); await p.mouse.up();
 }
 const gm=await page(), guest=await page();
 await room(gm);
 const url=new URL(gm.url()).origin+new URL(gm.url()).pathname;
 await guest.goto(url); await guest.locator('#form-gate [name=player]').fill('Jogador QA'); await guest.locator('#form-gate [type=submit]').click();
 await guest.locator('#stage').waitFor();
 assert.equal(await guest.locator('#empty-map-actions').isVisible(),false);
 const t=await addToken(gm);
 assert.equal(await t.locator('.token-hp-num').textContent(),'40/40');
 assert.equal((await t.locator('.token-status-chip').textContent()).trim(),'🛡 10');
 await guest.getByRole('button',{name:/Token Guardião QA/}).waitFor();
 const a=await gm.evaluate(()=>App.state().tokens[0].x);
 const move=gm.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/action')&&r.request().postDataJSON().type==='token.move');
 await drag(gm,t); assert.equal((await move).status(),200);
 await guest.waitForFunction(old=>App.state().tokens[0].x!==old,a);
 const guestToken=guest.getByRole('button',{name:/Token Guardião QA/});
 assert.equal(await guestToken.locator('.token-hp-num').textContent(),'40/40');
 assert.equal(await guestToken.locator('.token-status-chip').count(),0);
 await gm.reload(); await gm.getByRole('button',{name:/Token Guardião QA/}).waitFor();
 assert.notEqual(await gm.evaluate(()=>App.state().tokens[0].x),a);
 console.log('PASS: atalho de token, HUD, arraste, sincronização e recuperação');
 await gm.locator('#nav-more').click();
 await gm.getByRole('button',{name:'Configurações',exact:true}).click();
 await gm.locator('#hub-plugins-all').click();
 await gm.waitForFunction(()=>Object.values(App.state().plugins).length===27&&Object.values(App.state().plugins).every(Boolean));
 await guest.waitForFunction(()=>Object.values(App.state().plugins).length===27&&Object.values(App.state().plugins).every(Boolean));
 console.log('PASS: ativação coletiva sincroniza todos os 27 plugins');
 await gm.locator('#nav-map').click();
 await gm.locator('#quick-fx').click();
 await guest.evaluate(()=>{ window.qaVfx=0; window.addEventListener('frontiers:vfx',()=>window.qaVfx++); });
 await gm.locator('#hub-vfx-preview').click();
 assert.equal(await guest.evaluate(()=>window.qaVfx),0);
 assert.equal(await gm.evaluate(()=>typeof FrontiersVfx.paint),'function');
 await gm.locator('#hub-vfx-play').click();
 await guest.waitForFunction(()=>window.qaVfx===1);
 console.log('PASS: prévia privada e envio de VFX ao jogador');
 await gm.locator('#nav-initiative').click();
 await gm.locator('#macro-name').fill('Ataque QA');
 await gm.locator('#macro-attack').fill('1d20 + 5');
 await gm.locator('#macro-damage').fill('2d6 + 3');
 assert.equal(await gm.locator('.combat-fields legend').textContent(),'Nova ação');
 await gm.locator('#macro-add').click();
 await gm.waitForFunction(()=>App.state().macros.some(m=>m.name==='Ataque QA'));
 console.log('PASS: formulário de combate recebe nome e fórmulas');
 const mobile=await page({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await room(mobile);
 const chooser=mobile.waitForEvent('filechooser');
 await mobile.locator('.empty-import-label').tap();
 const file=await chooser;
 await file.setFiles({name:'mapa.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="#425d7f"/></svg>')});
 await mobile.waitForFunction(()=>App.state().map?.image?.startsWith('data:image/'));
 await mobile.locator('#empty-map').waitFor({state:'hidden'});
 console.log('PASS: importação de mapa por toque e carregamento da imagem');
 const grid=await page();
 await room(grid);
 await grid.locator('#empty-grid').click();
 await grid.waitForFunction(()=>App.state().map?.blank===true&&App.state().map?.grid.visible);
 await grid.locator('#empty-map').waitFor({state:'hidden'});
 await grid.reload(); await grid.locator('#stage').waitFor();
 await grid.waitForFunction(()=>App.state().map?.blank===true);
 assert.equal(await grid.locator('#empty-map').isVisible(),false);
 await grid.locator('#quick-token').click();
 await grid.locator('#hub-token-name').waitFor();
 console.log('PASS: grade vazia visível e persistida após recarregar');
 assert.deepEqual(problems,[]);
 } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
