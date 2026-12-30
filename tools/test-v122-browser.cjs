/* End-to-end checks using disposable rooms and local Chromium, not production. */
const {chromium}=require('playwright'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),fs=require('node:fs/promises');
(async()=>{
 const dir=await fs.mkdtemp('/tmp/fvtt-v122-browser-');let server,browser;
 try{
  server=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:'0',DATA_DIR:dir,VFX_AI_ENABLE:'0'},stdio:['ignore','pipe','inherit']});
  const url=await new Promise((resolve,reject)=>{server.stdout.on('data',d=>{const m=String(d).match(/http:\/\/127\.0\.0\.1:\d+/);if(m)resolve(m[0])});server.on('exit',reject)});
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-proxy-server','--no-zygote']});
  const errors=[];const contexts=[];
  const newPage=async(viewport,mobile=false)=>{const p=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'});p.setDefaultTimeout(15000);p.on('pageerror',x=>errors.push(x.message));return p};
  const gm=await newPage({width:1440,height:900});
  await gm.goto(url);if(process.env.FVTT_QA_SHOTS)await gm.screenshot({path:process.env.FVTT_QA_SHOTS+'/home.png'});assert.equal(await gm.locator('link[href="/css/frontiers-v122.css?v=123"]').count(),1);
  await gm.locator('[data-toggle=create]').click();await gm.locator('#form-create [name=room]').fill('QA v122');await gm.locator('#form-create [name=player]').fill('GM QA');await gm.locator('#form-create button[type=submit]').click();await gm.locator('#created-enter').waitFor();
  const code=(await gm.locator('#created-code').textContent()).trim();await gm.locator('#created-enter').click();await gm.locator('#empty-grid').click();await gm.waitForFunction(()=>App.state()?.you?.role==='mestre'&&!!App.state()?.map);
  const pc=await newPage({width:1280,height:800});await pc.goto(url+'/sala/'+code);await pc.locator('#form-gate [name=player]').fill('PC QA');await pc.locator('#form-gate button[type=submit]').click();await pc.waitForFunction(()=>App.state()?.you?.role==='jogador');
  console.log('PASS entrada mestre e jogador separados');
  // Verify the blank grid is opaque with non-galactic decoration only outside it.
  const bg=await gm.locator('#stage').evaluate(el=>({background:getComputedStyle(el).backgroundImage,pseudo:getComputedStyle(el,'::before').backgroundImage,canvasAlpha:document.querySelector('#map-canvas').getContext('2d').getImageData(11,11,1,1).data[3]}));
  if(process.env.FVTT_QA_SHOTS)await gm.screenshot({path:process.env.FVTT_QA_SHOTS+'/table.png'});
  console.log('SURROUND',JSON.stringify(bg).slice(0,500));assert(bg.pseudo!=='none');assert(!JSON.stringify(bg).includes('galaxy'));assert.equal(bg.canvasAlpha,255);
  const showAction=async(p,id)=>{if(!await p.locator(id).isVisible())await p.locator('#board-actions').click();await p.locator(id).click()};
  // Local fast pointer + bounded outgoing messages; peer receives actual network event.
  const sendTimes=[];gm.on('request',r=>{try{const b=r.postDataJSON();if(b?.type==='ping')sendTimes.push(Date.now());}catch{}});
  await showAction(gm,'#ping-btn');
  const stage=await gm.locator('#stage').boundingBox();assert(stage);
  const origin={x:stage.x+stage.width*.38,y:stage.y+stage.height*.46};
  await gm.mouse.move(origin.x,origin.y);await gm.mouse.down();
  await gm.waitForSelector('#ping-layer .ping-marker.ping-own',{state:'attached'});
  await gm.bringToFront();
  const timing=gm.evaluate(()=>new Promise(resolve=>{const dt=[];let previous=performance.now();function f(t){dt.push(t-previous);previous=t;if(dt.length<60)requestAnimationFrame(f);else resolve(dt.slice(1));}requestAnimationFrame(f)}));
  let positions=new Set();
  for(let i=0;i<34;i++){
    await gm.mouse.move(origin.x+i*5,origin.y+i*2);
    positions.add(await gm.locator('#ping-layer .ping-marker.ping-own').evaluate(el=>el.style.transform));
  }
  await gm.mouse.up();await pc.waitForSelector('#ping-layer .ping-marker',{state:'attached'});
  assert(positions.size>=15,'pointer local should have many individual positions; got '+positions.size);
  await gm.waitForTimeout(270);
  const dt=(await timing).sort((a,b)=>a-b);const median=dt[Math.floor(dt.length/2)],p95=dt[Math.floor(dt.length*.95)];
  const span=(sendTimes.at(-1)||0)-(sendTimes[0]||0),minimum=sendTimes.slice(1).reduce((n,t,i)=>Math.min(n,t-sendTimes[i]),Infinity);
  console.log('PASS pointer local individual updates',positions.size,'network messages',sendTimes.length,'minimum send interval ms',minimum,'rAF median ms',median.toFixed(2),'p95 ms',p95.toFixed(2));assert(sendTimes.length <= Math.ceil(span/220)+2);
  await showAction(gm,'#ping-btn');
  // Fog is authorised only for GM. Reveal and undo are visible to the PC.
  await showAction(gm,'#fog-btn');
  if(process.env.FVTT_QA_SHOTS)await gm.screenshot({path:process.env.FVTT_QA_SHOTS+'/fog.png'});
  assert.equal(await pc.locator('#fog-btn').isVisible(),false);
  await gm.locator('#fog-compact').click();assert.equal(await gm.locator('#fog-compact').getAttribute('aria-pressed'),'true');
  await gm.locator('#fog-compact').click();
  const before=await gm.evaluate(()=>App.state().fog?.on===true);
  if(!before)await gm.locator('#fog-toggle').click();
  await pc.waitForFunction(()=>App.state().fog?.on===true);
  await gm.locator('[data-fog-mode="reveal"]').click();
  await gm.locator('#fog-shape').selectOption('rect');
  const fr=await gm.locator('#stage').boundingBox();
  let p1={x:fr.x+fr.width*.52,y:fr.y+fr.height*.38},p2={x:p1.x+130,y:p1.y+95};
  const opsBefore=await gm.evaluate(()=>App.state().fog?.ops?.length||0);
  await gm.mouse.move(p1.x,p1.y);await gm.mouse.down();await gm.mouse.move(p2.x,p2.y,{steps:8});await gm.mouse.up();
  await pc.waitForFunction(n=>(App.state().fog?.ops?.length||0)>n,opsBefore);
  assert.equal(await pc.evaluate(async()=>{try{await App.api('fog.set',{on:false,sceneKey:App.state().fogScene});return false}catch{return true}}),true);
  console.log('PASS névoa retangular sincronizada; jogador não edita');
  // preview is local and does not mutate the saved fog. Undo is explicit and confirmed.
  await gm.locator('#fog-preview').click();assert.equal(await gm.locator('#fog-preview').getAttribute('aria-pressed'),'true');
  assert.equal(await pc.evaluate(()=>App.state().fog.on),true);
  await gm.locator('#fog-preview').click();await gm.locator('#fog-undo').click();
  await pc.waitForFunction(n=>(App.state().fog?.ops?.length||0)===n,opsBefore);
  console.log('PASS prévia local e desfazer último recorte confirmado');
  await gm.locator('#fog-close').click();
  // Optional interface sound is per-device and is off until explicitly toggled.
  await gm.locator('#nav-more').click();if(!await gm.locator('#table-preferences').evaluate(el=>el.open))await gm.locator('#table-preferences > summary').click();
  const sound=gm.locator('#table-preferences [data-ui-sound]');assert.equal(await sound.getAttribute('aria-pressed'),'false');await sound.click();assert.equal(await sound.getAttribute('aria-pressed'),'true');assert.equal(await pc.evaluate(()=>localStorage.getItem('fvtt:ui-sound:v1')),null);await sound.click();assert.equal(await sound.getAttribute('aria-pressed'),'false');
  await gm.locator('#nav-more').click();console.log('PASS sons UI configurados localmente');
  // Studio: deterministic mode is explicitly not advanced AI. Prompt exact colour/count.
  await gm.evaluate(()=>App.api('plugin.set',{plugin:'vfxstudio',on:true}));await gm.waitForFunction(()=>App.state().plugins?.vfxstudio);
  await showAction(gm,'#powers-open');
  await gm.locator('#pw-studio-idea').waitFor();
  await gm.locator('#pw-studio-idea').fill('Dois chicotes elétricos roxos acertam o inimigo, sem fumaça, núcleo azul.');
  const create=gm.locator('.pw-studio-form button[type=submit]');await create.click();
  await gm.locator('.pw-studio-summary .pw-studio-swatch').first().waitFor();
  const palette=await gm.locator('.pw-studio-summary .pw-studio-swatch').evaluateAll(els=>els.map(e=>e.title));
  console.log('STUDIO',palette);assert.equal(palette[0].toLowerCase(),'#a66bff');assert.equal(palette[2].toLowerCase(),'#397fff');
  await gm.locator('.pw-studio-editor summary').click();assert(await gm.locator('.pw-studio-color input[type=color]').first().isVisible());
  await gm.locator('.pw-studio-color input[type=color]').first().fill('#00ff00');await gm.locator('.pw-studio-color input[type=color]').first().dispatchEvent('change');
  await gm.waitForFunction(()=>Array.from(document.querySelectorAll('.pw-studio-summary .pw-studio-swatch')).some(e=>e.title.toLowerCase()==='#00ff00'));
  if(process.env.FVTT_QA_SHOTS)await gm.screenshot({path:process.env.FVTT_QA_SHOTS+'/studio.png'});
  console.log('PASS VFX prévia e ajuste manual de cor');
  // Phone: no new horizontal overflow, controls can open and game state is retained.
  const mobile=await newPage({width:390,height:844},true);await mobile.goto(url+'/sala/'+code);await mobile.locator('#form-gate [name=player]').fill('Mobile QA');await mobile.locator('#form-gate button[type=submit]').tap();await mobile.waitForFunction(()=>App.state()?.you?.role==='jogador');
  assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await mobile.locator('#nav-more').tap();assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  if(process.env.FVTT_QA_SHOTS)await mobile.screenshot({path:process.env.FVTT_QA_SHOTS+'/mobile.png'});
  console.log('PASS celular emulado sem overflow na mesa e Mais');
  assert.deepEqual(errors,[]);console.log('PASS nenhum erro JS de página (v122)');
 }finally{if(browser)await browser.close();if(server?.exitCode===null){const ex=once(server,'exit');server.kill();await ex}await fs.rm(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
