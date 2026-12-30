/* Browser regression — animated tabletop surround, never an animated grid. */
const { chromium }=require('playwright'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),fs=require('node:fs/promises'),sharp=require('sharp');
(async()=>{
  const dir=await fs.mkdtemp('/tmp/fvtt-v123-surround-');
  let server,browser;
  try {
    server=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:'0',DATA_DIR:dir,VFX_AI_ENABLE:'0'},stdio:['ignore','pipe','inherit']});
    const url=await new Promise((resolve,reject)=>{server.stdout.on('data',d=>{const m=String(d).match(/http:\/\/127\.0\.0\.1:\d+/);if(m)resolve(m[0])});server.on('exit',reject)});
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-proxy-server','--no-zygote']});
    const gm=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block',reducedMotion:'no-preference'});
    const errors=[];gm.on('pageerror',e=>errors.push(e.message));
    await gm.goto(url);
    await gm.locator('[data-toggle=create]').click();await gm.locator('#form-create [name=room]').fill('QA surround');await gm.locator('#form-create [name=player]').fill('GM');await gm.locator('#form-create button[type=submit]').click();
    await gm.locator('#created-enter').waitFor();const code=(await gm.locator('#created-code').textContent()).trim();await gm.locator('#created-enter').click();await gm.locator('#empty-grid').click();
    await gm.waitForFunction(()=>App.state()?.map?.blank&&document.querySelector('#map-canvas').width===1600);
    const inspect=()=>gm.evaluate(()=>{const stage=document.querySelector('#stage'),pseudo=getComputedStyle(stage,'::before'),world=document.querySelector('#world'),canvas=document.querySelector('#map-canvas');return {bg:getComputedStyle(stage).backgroundImage,pseudo:bgStyle(pseudo),world:getComputedStyle(world).backgroundColor,canvas:getComputedStyle(canvas).backgroundColor,edge:getComputedStyle(world).outlineColor,rgba:[...canvas.getContext('2d').getImageData(11,11,1,1).data],worldRect:world.getBoundingClientRect().toJSON()};function bgStyle(s){return {image:s.backgroundImage,name:s.animationName,transform:s.transform,pointer:s.pointerEvents}}});
    let a=await inspect();assert.equal(a.rgba[3],255);assert.equal(a.rgba.slice(0,3).join(','),'37,42,50');assert.equal(a.bg,'none');assert(!a.pseudo.image.includes('url'));assert.equal(a.pseudo.name,'fv-table-surround');assert.equal(a.pseudo.pointer,'none');
    await gm.waitForTimeout(800);let b=await inspect();assert.notEqual(a.pseudo.transform,b.pseudo.transform);assert.deepEqual(a.rgba,b.rgba);
    // At reduced zoom the decorative surround remains visible around the solid world.
    await gm.mouse.move(720,450);for(let i=0;i<4;i++){await gm.mouse.wheel(0,350);await gm.waitForTimeout(80);}
    await gm.waitForTimeout(500);a=await inspect();assert(a.worldRect.width<1100);assert.equal(a.rgba[3],255);
    const shot1=await gm.screenshot();await gm.waitForTimeout(1700);const shot2=await gm.screenshot();
    const crop={left:Math.floor(a.worldRect.x+80),top:Math.floor(a.worldRect.y+80),width:60,height:60};
    const board1=await sharp(shot1).extract(crop).raw().toBuffer(),board2=await sharp(shot2).extract(crop).raw().toBuffer();
    assert.deepEqual(board1,board2,'rendered grid pixels must not move');
    const outer={left:Math.floor(a.worldRect.right+40),top:Math.floor(a.worldRect.top+90),width:60,height:60};
    const outside1=await sharp(shot1).extract(outer).raw().toBuffer(),outside2=await sharp(shot2).extract(outer).raw().toBuffer();
    assert.notDeepEqual(outside1,outside2,'outside region must visibly animate');
    if(process.env.FVTT_QA_SHOTS)await fs.writeFile(process.env.FVTT_QA_SHOTS+'/surround-grid.png',shot1);
    // Pan the actual board and verify the solid interior follows the transformed world.
    await gm.mouse.move(710,420);await gm.mouse.down();await gm.mouse.move(805,500,{steps:10});await gm.mouse.up();await gm.waitForTimeout(300);b=await inspect();assert(b.worldRect.x>a.worldRect.x+50);assert(b.worldRect.y>a.worldRect.y+50);assert.deepEqual(a.rgba,b.rgba);
    // The imported opaque pixels are unchanged, transparent pixels have a neutral base.
    const data=Buffer.alloc(320*240*4);
    for(let y=0;y<240;y++)for(let x=0;x<320;x++)if(x<160){const i=(y*320+x)*4;data[i]=201;data[i+1]=110;data[i+2]=39;data[i+3]=255;}
    const map='data:image/png;base64,'+(await sharp(data,{raw:{width:320,height:240,channels:4}}).png().toBuffer()).toString('base64');
    await gm.evaluate(image=>App.api('map.set',{image,grid:{size:40,offsetX:0,offsetY:0,visible:false}}),map);
    await gm.waitForFunction(()=>document.querySelector('#map-canvas').width===320&&!!App.state()?.map?.image);
    const samples=await gm.evaluate(()=>{const c=document.querySelector('#map-canvas').getContext('2d');return [[40,50],[200,50]].map(([x,y])=>[...c.getImageData(x,y,1,1).data])});
    assert.deepEqual(samples,[[201,110,39,255],[37,42,50,255]]);
    if(process.env.FVTT_QA_SHOTS)await gm.screenshot({path:process.env.FVTT_QA_SHOTS+'/surround-imported-map.png'});
    await gm.emulateMedia({reducedMotion:'reduce'});assert.equal((await inspect()).pseudo.name,'none');
    await gm.emulateMedia({reducedMotion:'no-preference'});await gm.evaluate(()=>document.documentElement.setAttribute('data-table-lite',''));assert.equal((await inspect()).pseudo.name,'none');
    // Phone: actual page layout, no horizontal scroll, stationary reduced-motion.
    const pc=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});pc.on('pageerror',e=>errors.push(e.message));
    await pc.goto(url+'/sala/'+code);await pc.locator('#form-gate [name=player]').fill('PC');await pc.locator('#form-gate button[type=submit]').tap();await pc.waitForFunction(()=>App.state()?.you?.role==='jogador'&&document.querySelector('#map-canvas').width===320);
    assert.equal(await pc.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    assert.equal(await pc.evaluate(()=>getComputedStyle(document.querySelector('#stage'),'::before').animationName),'none');
    if(process.env.FVTT_QA_SHOTS)await pc.screenshot({path:process.env.FVTT_QA_SHOTS+'/surround-mobile.png'});
    assert.deepEqual(errors,[]);
    console.log('PASS real browser: grid opaque and invariant over time; exterior screenshot visibly changed; pan/zoom, transparent and opaque imported pixels, lite/reduced motion, mobile layout and no JS errors.');
  } finally {if(browser)await browser.close();if(server?.exitCode===null){const ex=once(server,'exit');server.kill();await ex}await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
