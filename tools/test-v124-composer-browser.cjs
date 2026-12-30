// Exercises text → newly authored timeline → private preview → edit → shared cast.
const assert=require('node:assert/strict'),{chromium}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),fs=require('node:fs/promises');
(async()=>{
 const dir=await fs.mkdtemp('/tmp/fvtt-v124-composer-');let server,browser;
 try{
  server=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:'0',DATA_DIR:dir,VFX_AI_ENABLE:'0'},stdio:['ignore','pipe','inherit']});
  const url=await new Promise((resolve,reject)=>{server.stdout.on('data',d=>{const m=String(d).match(/http:\/\/127\.0\.0\.1:\d+/);if(m)resolve(m[0]);});server.on('exit',reject)});
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||'/tmp/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-proxy-server','--no-zygote']});
  const errors=[],gm=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'});gm.on('pageerror',e=>errors.push(e.message));gm.setDefaultTimeout(15000);
  await gm.goto(url);await gm.locator('[data-toggle=create]').click();await gm.locator('#form-create [name=room]').fill('QA Composer');await gm.locator('#form-create [name=player]').fill('GM QA');await gm.locator('#form-create button[type=submit]').click();await gm.locator('#created-enter').waitFor();const code=(await gm.locator('#created-code').textContent()).trim();await gm.locator('#created-enter').click();await gm.locator('#empty-grid').click();await gm.waitForFunction(()=>App.state()?.you?.role==='mestre'&&!!App.state()?.map);
  await gm.evaluate(async()=>{await App.api('plugin.set',{plugin:'vfxstudio',on:true});await App.refresh()});
  const pc=await browser.newPage({viewport:{width:1280,height:800},serviceWorkers:'block'});pc.on('pageerror',e=>errors.push(e.message));pc.setDefaultTimeout(15000);await pc.goto(url+'/sala/'+code);await pc.locator('#form-gate [name=player]').fill('PC QA');await pc.locator('#form-gate button[type=submit]').click();await pc.waitForFunction(()=>App.state()?.you?.role==='jogador'&&App.state().plugins?.vfxstudio);
  await pc.evaluate(()=>{window.recv=[];window.addEventListener('frontiers:powers',e=>window.recv.push(e.detail));});
  await gm.locator('#board-actions').click();await gm.locator('#powers-open').click();const studio=gm.locator('.pw-studio');await studio.getByText('Compositor procedural',{exact:true}).waitFor();assert.equal(await studio.getByText('Modo rápido',{exact:true}).count(),0);
  const prompt='Um portal roxo aparece na origem, depois três lanças de gelo azul em espiral até o inimigo, depois solta seis borboletas douradas.';
  const create=gm.waitForResponse(res=>{try{return res.request().postDataJSON()?.type==='studio.create'}catch{return false}});
  await studio.locator('#pw-studio-idea').fill(prompt);await studio.getByRole('button',{name:'Compor VFX',exact:true}).click();
  const response=await create,body=await response.json();assert(response.ok(),JSON.stringify(body));const r=body.recipe;
  assert.deepEqual(r.tracks.map(t=>[t.kind,t.shape,t.count]),[['portal','circle',1],['projectile','spear',3],['scatter','butterfly',6]]);
  await studio.locator('.pw-studio-summary .pw-studio-chip').first().waitFor();
  await studio.locator('.pw-studio-timeline > summary').click();assert.match(await studio.locator('.pw-studio-tracks').textContent(),/Portal.*Disparo.*Dispersão/s);
  assert.deepEqual(await pc.evaluate(()=>recv),[]);
  // Verify each phase actually changes what is rendered, not only recipe metadata.
  const fitted=await gm.evaluate(r=>FrontiersVfxStudio.fitCastToBoard(r,{x:0,y:0},{x:3,y:0},1),r);
  const scrub=studio.getByRole('slider',{name:'Posição da prévia'});
  const canvas=studio.locator('.pw-studio-plate canvas'),hashes=[];
  for(let i=0;i<fitted.tracks.length;i++){
    const t=fitted.tracks[i],at=Math.round((t.startMs+(t.endMs-t.startMs)*.6)/10)*10;
    await scrub.fill(String(at));await scrub.dispatchEvent('input');
    hashes.push(await canvas.evaluate(c=>c.toDataURL()));
    if(process.env.FVTT_QA_SHOTS)await canvas.screenshot({path:process.env.FVTT_QA_SHOTS+'/phase-'+i+'.png'});
  }
  assert.equal(new Set(hashes).size,3);
  // Same color, count and timing, distinct authored silhouettes.
  const silhouettes=await gm.evaluate(r=>{
    const c=document.createElement('canvas');c.width=320;c.height=180;const cx=c.getContext('2d');
    const t={...r.tracks[2],startMs:0,endMs:1200,count:3,palette:null};
    return ['butterfly','star','petal','eye','skull','wing','diamond'].map(shape=>{cx.clearRect(0,0,320,180);FrontiersVfxStudio.draw(cx,{...r,form:'FOCO',durationMs:1200,tracks:[{...t,shape}]},{points:[{x:160,y:90}],radius:55,elapsed:460,quality:'high',alpha:1});return c.toDataURL()});
  },r);
  assert.equal(new Set(silhouettes).size,7);
  // Edit separate layer and save a distinct version, not just a preset selection.
  await studio.locator('.pw-studio-editor > summary').click();await studio.locator('.pw-layer-editor > summary').click();
  await studio.getByRole('combobox',{name:'Camada selecionada'}).selectOption('2');
  await studio.getByRole('combobox',{name:'Silhueta'}).selectOption('star');
  await studio.getByLabel('Cor da camada',{exact:true}).fill('#ccff00');await studio.getByLabel('Cor da camada',{exact:true}).dispatchEvent('change');
  await studio.getByRole('spinbutton',{name:'Cópias da camada'}).fill('4');await studio.getByRole('spinbutton',{name:'Cópias da camada'}).dispatchEvent('change');
  await studio.getByRole('textbox',{name:'Nome do efeito'}).fill('Portal, lanças e estrelas');await studio.getByRole('textbox',{name:'Nome do efeito'}).dispatchEvent('change');
  const saved=gm.waitForResponse(res=>{try{return res.request().postDataJSON()?.type==='studio.library.save'}catch{return false}});
  await studio.getByRole('button',{name:'Salvar na mesa',exact:true}).click();const savedRes=await saved;assert(savedRes.ok());const edited=(await savedRes.json()).entry.recipe;
  assert.equal(edited.tracks[2].shape,'star');assert.equal(edited.tracks[2].count,4);assert.equal(edited.tracks[2].palette[0],'#ccff00');
  assert.equal(edited.tracks[1].palette[0],'#397fff');assert.deepEqual(await pc.evaluate(()=>recv),[]);
  if(process.env.FVTT_QA_SHOTS)await gm.screenshot({path:process.env.FVTT_QA_SHOTS+'/editor.png'});
  // Real cast via the visible entry point: choose table scope, mark both anchors.
  await studio.getByRole('combobox',{name:'Quem vai ver o VFX do Estúdio'}).selectOption('table');
  const cast=gm.waitForResponse(res=>{try{return res.request().postDataJSON()?.type==='powers.play'}catch{return false}});
  await studio.getByRole('button',{name:'Mirar no mapa'}).click();await gm.locator('#powers-aim-bar').waitFor();
  const box=await gm.locator('#stage').boundingBox();await gm.mouse.click(box.x+box.width*.35,box.y+box.height*.46);await gm.mouse.click(box.x+box.width*.63,box.y+box.height*.46);
  const castRes=await cast;assert(castRes.ok(),await castRes.text());
  await pc.waitForFunction(()=>recv.some(e=>e.kind==='start'&&e.studio?.version===2));const event=await pc.evaluate(()=>recv.find(e=>e.kind==='start'&&e.studio?.version===2));
  assert.equal(event.studio.tracks[2].shape,'star');assert.equal(event.studio.tracks[2].palette[0],'#ccff00');
  await pc.waitForFunction(()=>['powers-ground','powers-contact'].some(id=>{const c=document.getElementById(id);if(!c||!c.width||!c.height)return false;return c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0)}),{timeout:4000});
  assert.deepEqual(errors,[]);
  console.log('PASS v124 browser: original portal → spiraling spears → butterflies; distinct silhouettes; editable layers, private preview, save and actual two-client cast.');
 }finally{if(browser)await browser.close();if(server?.exitCode===null){const e=once(server,'exit');server.kill();await e;}await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
