const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const origin=process.env.VTT_URL||'http://127.0.0.1:3000';
assert.ok(['127.0.0.1','localhost'].includes(new URL(origin).hostname));
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_BIN,args:['--no-sandbox']});
 try {
  const m=await browser.newContext({viewport:{width:360,height:800},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  const p=await m.newPage();p.setDefaultTimeout(7500);
  const g=await browser.newContext({viewport:{width:1080,height:750},reducedMotion:'reduce',serviceWorkers:'block'});
  const guest=await g.newPage();guest.setDefaultTimeout(7500);
  await guest.addInitScript(()=>{
    window.qaVfx=null;window.qaSegments=[];
    window.addEventListener('frontiers:vfx',e=>window.qaVfx=e.detail);
    const move=CanvasRenderingContext2D.prototype.moveTo,line=CanvasRenderingContext2D.prototype.lineTo;
    CanvasRenderingContext2D.prototype.moveTo=function(x,y){if(this.canvas.id==='vfx-canvas')this.qaFrom=[x,y];return move.call(this,x,y)};
    CanvasRenderingContext2D.prototype.lineTo=function(x,y){if(this.canvas.id==='vfx-canvas'&&this.qaFrom)window.qaSegments.push([this.qaFrom,[x,y]]);return line.call(this,x,y)};
  });
  await p.goto(origin);await p.locator('[data-toggle=create]').click();
  await p.locator('#form-create [name=player]').fill('Mestre geometria');
  await p.locator('#form-create [name=room]').fill('Mira local QA');
  await p.locator('#form-create [type=submit]').click();
  await p.locator('#created-enter').click();await p.locator('#empty-grid').click();
  await p.waitForFunction(()=>App.state().map?.blank===true);
  const u=new URL(p.url());await guest.goto(u.origin+u.pathname);
  await guest.locator('#form-gate [name=player]').fill('Convidada geometria');
  await guest.locator('#form-gate [type=submit]').click();await guest.locator('#stage').waitFor();
  await guest.locator('#zoom-in').click();await guest.locator('#zoom-in').click();
  await p.locator('#nav-more').click();await p.getByRole('button',{name:'Configurações',exact:true}).click();
  await p.locator('#hub-plugins-all').click();await p.waitForFunction(()=>App.state().plugins.vfx===true);
  await p.locator('#nav-map').click();await p.locator('#quick-fx').click();
  await p.locator('#vfx-layout').selectOption('feixe');
  await p.locator('#vfx-layout').scrollIntoViewIfNeeded();
  assert.equal(await p.locator('.vfx-cast-dock').evaluate(el=>{
    const r=el.getBoundingClientRect(),container=el.closest('.drawer-scroll').getBoundingClientRect();
    return getComputedStyle(el).position==='sticky'&&r.top>=container.top-1&&r.bottom<=container.bottom+1;
  }),true,'cast dock stays available while scrolling at 360px');
  await p.locator('#vfx-variant').selectOption('fogo-4');
  assert.equal(await p.locator('#vfx-variant').inputValue(),'fogo-4');
  await p.locator('#hub-vfx-aim').click();await p.locator('#vfx-aim-help').waitFor();
  const stage=await p.locator('#stage').boundingBox();
  const from={x:stage.x+96,y:stage.y+295},to={x:stage.x+292,y:stage.y+470};
  const expected=await p.evaluate(({from,to})=>{
    const camera=new DOMMatrix(getComputedStyle(document.querySelector('#world')).transform);
    const stage=document.querySelector('#stage').getBoundingClientRect();
    const point=k=>({x:(k.x-stage.left-camera.e)/camera.a,y:(k.y-stage.top-camera.f)/camera.d});
    return {a:point(from),b:point(to)};
  },{from,to});
  const action=p.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/action')&&r.request().postDataJSON().type==='vfx.play');
  await p.mouse.move(from.x,from.y);await p.mouse.down();await p.mouse.move(to.x,to.y,{steps:8});await p.mouse.up();
  const reply=await action;assert.equal(reply.status(),200);
  await guest.waitForFunction(()=>qaVfx?.destination&&qaVfx?.vfxId==='fogo-4');
  const payload=await guest.evaluate(()=>qaVfx);
  for(const a of ['x','y']){
    assert.ok(Math.abs(payload[a]-expected.a[a])<1, 'origin coordinate '+a);
    assert.ok(Math.abs(payload.destination[a]-expected.b[a])<1, 'destination coordinate '+a);
  }
  await guest.waitForFunction(()=>{
    const camera=new DOMMatrix(getComputedStyle(document.querySelector('#world')).transform);
    const a={x:qaVfx.x*camera.a+camera.e,y:qaVfx.y*camera.d+camera.f};
    const b={x:qaVfx.destination.x*camera.a+camera.e,y:qaVfx.destination.y*camera.d+camera.f};
    return qaSegments.some(([p,q])=>Math.hypot(p[0]-a.x,p[1]-a.y)<.5&&Math.hypot(q[0]-b.x,q[1]-b.y)<.5);
  });
  const bad=await p.evaluate(async()=>{
    const style=FrontiersVfxMoldes.valid({layout:'feixe'});
    try{await App.api('vfx.play',{x:1,y:2,vfxId:'fogo-4',style,destination:{x:100000,y:1}});return '';}
    catch(e){return e.message;}
  });
  assert.ok(/Destino visual|Calma com os efeitos/.test(bad));
  console.log('PASS: Chromium 360px sticky dock, native variant, exact world drag and two-client alignment across zoom, reduced-motion line.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
