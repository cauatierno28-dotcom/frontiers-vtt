const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const fs=require('node:fs/promises');

(async()=>{
 const dir=await fs.mkdtemp('/tmp/fvtt-v122-studio-');
 let browser,server;
 try{
  server=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:'0',DATA_DIR:dir,VFX_AI_ENABLE:'0'},stdio:['ignore','pipe','inherit']});
  const url=await new Promise((resolve,reject)=>{server.stdout.on('data',d=>{const m=String(d).match(/http:\/\/127\.0\.0\.1:\d+/);if(m)resolve(m[0]);});server.on('exit',reject);});
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-proxy-server','--no-zygote']});
  const gm=await browser.newPage({viewport:{width:1366,height:768},serviceWorkers:'block'});
  gm.setDefaultTimeout(12000);const errors=[];gm.on('pageerror',e=>errors.push(e.message));
  const playRequests=[];gm.on('request',r=>{const text=r.postData()||'';if(text.includes('"powers.play"'))playRequests.push(text);});
  await gm.goto(url);await gm.locator('[data-toggle=create]').click();await gm.locator('#form-create [name=room]').fill('QA V122 Studio');await gm.locator('#form-create [name=player]').fill('GM QA');await gm.locator('#form-create button[type=submit]').click();await gm.locator('#created-enter').waitFor();const code=(await gm.locator('#created-code').textContent()).trim();await gm.locator('#created-enter').click();await gm.locator('#empty-grid').click();await gm.waitForFunction(()=>App.state()?.you?.role==='mestre'&&!!App.state()?.map);
  await gm.evaluate(async()=>{await App.api('plugin.set',{plugin:'vfxstudio',on:true});await App.refresh();});
  await gm.locator('#board-actions').click();await gm.locator('#powers-open').click();const studio=gm.locator('.pw-studio');
  await studio.locator('.pw-studio-mode').getByText('Compositor procedural',{exact:true}).waitFor();
  assert.equal(await studio.locator('.pw-studio-empty').isVisible(),true);
  await studio.getByRole('textbox',{name:'Descreva seu VFX'}).fill('Dois chicotes elétricos roxos acertam o inimigo.');
  await studio.getByRole('button',{name:'Compor VFX',exact:true}).click();
  await studio.locator('.pw-studio-summary .pw-studio-chip').first().waitFor();
  assert.equal(await studio.locator('.pw-studio-empty').isVisible(),false);
  await studio.locator('.pw-studio-editor > summary').click();
  await studio.getByRole('combobox',{name:'Quantidade do gesto'}).selectOption('3');
  const colors=studio.locator('input[type=color]');
  await colors.first().fill('#1c3fef');
  await colors.first().dispatchEvent('change');
  assert.equal(await studio.locator('.pw-studio-hex').first().textContent(),'#1C3FEF');
  await studio.locator('.pw-studio-timeline > summary').click();
  assert.match(await studio.locator('.pw-studio-tracks').textContent(),/Chicote · ×3/);
  assert.equal(await playRequests.length,0);
  assert.equal(await studio.getByRole('button',{name:'Mirar no mapa'}).isEnabled(),true);
  const input=studio.getByRole('textbox',{name:'Descreva seu VFX'});
  await input.fill('Dois chicotes elétricos roxos acertam o inimigo, sem fumaça.');
  assert.equal(await studio.getByRole('button',{name:'Mirar no mapa'}).isEnabled(),false);
  assert.equal(await studio.getByRole('button',{name:'Guardar no navegador'}).isEnabled(),false);
  await studio.getByRole('button',{name:'Compor VFX',exact:true}).click();
  await studio.locator('.pw-studio-summary').getByText('Sem fumaça',{exact:true}).waitFor();
  assert.equal(await studio.getByRole('button',{name:'Mirar no mapa'}).isEnabled(),true);
  assert.match(await studio.locator('.pw-studio-tracks').textContent(),/Chicote · ×2/);
  assert(!/Fumaça/.test(await studio.locator('.pw-studio-tracks').textContent()));
  // After generation, the adjusted-color controls must be enabled again.
  await colors.first().fill('#2288ff');await colors.first().dispatchEvent('change');
  assert.equal(await studio.locator('.pw-studio-hex').first().textContent(),'#2288FF');
  const preview=studio.getByRole('img',{name:/Prévia privada da magia/});
  await studio.getByRole('button',{name:'▶ Repetir prévia'}).click();
  await gm.waitForFunction(()=>document.querySelector('.pw-studio-progress')?.value===1);
  assert.equal(await preview.evaluate(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0)),true);
  assert.equal(await playRequests.length,0);assert.deepEqual(errors,[]);
  console.log('PASS private preview, local color/count, actual no-smoke parser, stale prompt guards, replay, no map send');
  const pc=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce'});
  pc.on('pageerror',e=>errors.push(e.message));pc.setDefaultTimeout(12000);
  await pc.goto(url+'/sala/'+code);await pc.locator('#form-gate [name=player]').fill('PC QA');await pc.locator('#form-gate button[type=submit]').tap();await pc.waitForFunction(()=>App.state()?.you?.role==='jogador');
  await pc.locator('#board-actions').tap();await pc.locator('#powers-open').tap();const m=pc.locator('.pw-studio');await m.getByRole('button',{name:'＋ Criar do zero'}).tap();
  assert.equal(await m.locator('.pw-studio-progress').evaluate(e=>e.value),1);
  assert.equal(await pc.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.equal(await m.evaluate(el=>el.scrollWidth>el.clientWidth),false);
  assert.deepEqual(errors,[]);
  console.log('PASS player mobile portrait, private reduced-motion frame and no horizontal overflow');
 }finally{
  if(browser)await browser.close();
  if(server?.exitCode===null){const ex=once(server,'exit');server.kill();await ex;}
  await fs.rm(dir,{recursive:true,force:true});
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
