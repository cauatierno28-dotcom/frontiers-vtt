/* Actual disposable local browser session; no production tables modified. */
const {chromium}=require('playwright'),sharp=require('sharp'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs/promises');
const phase=(a,b,n)=>Math.abs(a-b-Math.round((a-b)/n)*n);
async function image(w,h,step,ox,oy){
  let lines='';
  if(step){
    for(let x=ox;x<w;x+=step)lines+='<path d="M'+x+' 0V'+h+'"/>';
    for(let y=oy;y<h;y+=step)lines+='<path d="M0 '+y+'H'+w+'"/>';
  }
  return sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'"><defs><linearGradient id="g"><stop stop-color="#918167"/><stop offset="1" stop-color="#676854"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="200" cy="170" r="140" fill="#616546"/><rect x="330" y="200" width="240" height="140" fill="#823123"/><g stroke="#151716" stroke-opacity=".33" stroke-width="1.2">'+lines+'</g></svg>')).png().toBuffer();
}
(async()=>{
  const dir=await fs.mkdtemp('/tmp/fvtt-v123-grid-');let server,browser;
  const fail=(msg)=>{throw Error(msg)};
  try{
    server=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:'0',DATA_DIR:dir,VFX_AI_ENABLE:'0'},stdio:['ignore','pipe','inherit']});
    const url=await new Promise((res,rej)=>{server.stdout.on('data',b=>{const m=String(b).match(/http:\/\/127\.0\.0\.1:\d+/);if(m)res(m[0])});server.on('exit',rej)});
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-proxy-server','--no-zygote']});
    const errors=[];
    const page=async(v={width:1366,height:820},mobile=false)=>{const p=await browser.newPage({viewport:v,isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'});p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));return p};
    const gm=await page();await gm.goto(url);
    await gm.locator('[data-toggle=create]').click();await gm.locator('#form-create [name=room]').fill('Grade QA');
    await gm.locator('#form-create [name=player]').fill('GM QA');await gm.locator('#form-create button[type=submit]').click();await gm.locator('#created-enter').waitFor();
    const code=(await gm.locator('#created-code').textContent()).trim();await gm.locator('#created-enter').click();
    await gm.waitForFunction(()=>App.state()?.you?.role==='mestre');
    const png=await image(823,512,47.5,18,11),noGrid=await image(800,480,0,0,0);
    const values=async(p)=>p.evaluate(()=>['mapas-grade','mapas-x','mapas-y'].map(id=>Number(document.getElementById(id).value)));
    const check=(g,n,x,y)=>{assert(Math.abs(g[0]-n)<.25,JSON.stringify(g));assert(phase(g[1],x,n)<1,JSON.stringify(g));assert(phase(g[2],y,n)<1,JSON.stringify(g))};
    const load=async(p,buffer,name='renamed-cropped-room.png')=>{
      const start=Date.now();await p.locator('#mapas-arquivo').setInputFiles({name,mimeType:'image/png',buffer});
      await p.locator('#mapas-form').waitFor({state:'visible'});return Date.now()-start;
    };
    const drag=async(p,buffer,name)=>p.evaluate(({base64,name})=>{
      const dt=new DataTransfer();dt.items.add(new File([Uint8Array.from(atob(base64),x=>x.charCodeAt(0))],name,{type:'image/png'}));
      document.getElementById('stage').dispatchEvent(new DragEvent('dragover',{dataTransfer:dt,bubbles:true,cancelable:true}));
      document.getElementById('stage').dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));
    },{base64:buffer.toString('base64'),name});
    await gm.locator('#empty-import').click();
    const ms=await load(gm,png);check(await values(gm),47.5,18,11);
    assert.equal(await gm.locator('#mapas-status').getAttribute('data-kind'),'ok');
    assert.equal(await gm.locator('#mapas-ajustes').evaluate(el=>el.open),false);
    assert.equal(await gm.evaluate(()=>Boolean(App.state().map)),false);
    if(process.env.FVTT_QA_SHOTS)await gm.screenshot({path:process.env.FVTT_QA_SHOTS+'/import-auto-v123.png'});
    await gm.locator('#mapas-abrir').click();await gm.waitForFunction(()=>App.state()?.map?.image);
    const pc=await page();await pc.goto(url+'/sala/'+code);await pc.locator('#form-gate [name=player]').fill('PC QA');
    await pc.locator('#form-gate button[type=submit]').click();await pc.waitForFunction(()=>App.state()?.you?.role==='jogador'&&App.state()?.map?.image);
    for(const p of [gm,pc])check(await p.evaluate(()=>{const g=App.state().map.grid;return [g.size,g.offsetX,g.offsetY]}),47.5,18,11);
    console.log('PASS import from empty board, no manual fields, confirmed saved/SSE on both seats:',ms,'ms to preview');
    await drag(pc,noGrid,'gridless.png');assert.equal(await pc.locator('#mapas-importar').evaluate(el=>el.open),false);
    let before=await gm.evaluate(()=>App.state().map.grid.size);
    await drag(gm,noGrid,'gridless.png');await gm.locator('#mapas-form').waitFor({state:'visible'});
    assert.equal(await gm.locator('#mapas-status').getAttribute('data-kind'),'warn');
    assert.equal(await gm.evaluate(()=>App.state().map.grid.size),before);
    assert.equal((await values(gm))[0],64);
    await gm.locator('#mapas-ajustes summary').click();await gm.locator('#mapas-colunas').fill('16');await gm.locator('#mapas-encaixar').click();check(await values(gm),50,0,0);
    if(process.env.FVTT_QA_SHOTS)await gm.screenshot({path:process.env.FVTT_QA_SHOTS+'/import-gridless-v123.png'});
    await gm.locator('#mapas-salvar').click();await gm.waitForFunction(()=>!document.getElementById('mapas-importar').open);
    assert.equal(await gm.evaluate(()=>App.state().map.grid.size),before);
    console.log('PASS direct file drop GM-only; no-grid honest fallback, fit by columns and save without switching scene');
    // Actual hub entry opens same importer. UI routing via GM role and Scene group.
    await gm.locator('#nav-more').click();await gm.locator('#hub-role-master').click();
    if(!await gm.locator('#hub-map-file').isVisible()){
      const tab=gm.getByRole('button',{name:'Cena',exact:true});
      if(await tab.isVisible())await tab.click();
    }
    await gm.locator('#hub-map-file').click();await load(gm,png);check(await values(gm),47.5,18,11);await gm.locator('#mapas-fechar').click();
    console.log('PASS normal hub import uses same auto-alignment');
    // Mobile viewport, same room as a separate master? guest credential is private;
    // use existing authenticated GM context with changed viewport and touch emulation not necessary.
    await gm.setViewportSize({width:390,height:844});
    await drag(gm,png,'mobile-cropped.png');await gm.locator('#mapas-form').waitFor({state:'visible'});check(await values(gm),47.5,18,11);
    assert.equal(await gm.locator('#mapas-abrir').isVisible(),true);
    assert(await gm.locator('#mapas-importar').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    if(process.env.FVTT_QA_SHOTS)await gm.screenshot({path:process.env.FVTT_QA_SHOTS+'/import-mobile-v123.png'});
    await gm.locator('#mapas-fechar').click();
    console.log('PASS portrait viewport, buttons visible');
    await gm.setViewportSize({width:1366,height:820});
    // Test only Frontiers' local import controls, not the external editor.
    await gm.route('https://app.dungeonscrawl.com/**',route=>route.abort());
    await gm.locator('#scrawl-toggle').click();
    await gm.locator('#scrawl-importar').click();await load(gm,noGrid,'Dungeon Scrawl 20x12.png');
    check(await values(gm),40,0,0);
    assert.equal(await gm.locator('#mapas-status').getAttribute('data-kind'),'ok');
    await gm.locator('#mapas-fechar').click();
    await gm.locator('#scrawl-importar').click();
    await gm.locator('#mapas-arquivo').setInputFiles('public/art/observatorio-eclipse.uvtt');
    await gm.locator('#mapas-form').waitFor({state:'visible'});
    check(await values(gm),42,0,0);assert.equal(await gm.locator('#mapas-grade').evaluate(el=>el.readOnly),true);
    await gm.locator('#mapas-abrir').click();
    await pc.waitForFunction(()=>App.state()?.map?.grid?.size===42&&App.state().walls?.length>0&&App.state().doors?.length>0);
    console.log('PASS Dungeon Scrawl import control, named PNG and actual UVTT scale/walls/doors synchronized');
    assert.deepEqual(errors,[]);
  }finally{
    await browser?.close();server?.kill('SIGTERM');await fs.rm(dir,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e);process.exitCode=1});
