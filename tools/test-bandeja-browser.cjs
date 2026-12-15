/* Teste num servidor isolado em loopback. WebGL via Mesa/SwiftShader neste executor. */
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=process.env.TEST_VTT||'http://127.0.0.1:18471';
if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(base))throw new Error('Use apenas uma sala local de teste.');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader',...(process.env.DISABLE_WEBGL?['--disable-webgl']:[])]});
 try{
  const g=await b.newPage({viewport:{width:1280,height:720},serviceWorkers:'block'});
  g.setDefaultTimeout(9000);
  const errors=[];g.on('pageerror',e=>errors.push(String(e)));
  await g.goto(base);await g.locator('[data-toggle=create]').click();await g.locator('#form-create [name=player]').fill('Mestre QA física');await g.locator('#form-create [name=room]').fill('Teste isolado');await g.locator('#form-create button[type=submit]').click();await g.locator('#created-enter').click();await g.locator('#empty-grid').click();
  await g.locator('#nav-dice').click();
  for(const [width,height] of [[1920,1080],[1600,900],[1366,768],[1280,720],[820,1180],[390,844],[844,390]]){
   await g.setViewportSize({width,height});
   await g.waitForTimeout(90);
   const d=await g.evaluate(()=>({
    inner:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth,
    visible:[...document.querySelectorAll('.dados-dado-btn')].map(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth && r.top>=0&&r.bottom<=innerHeight;}),
    total:document.querySelector('.dados-rolar')?.getBoundingClientRect().height
   }));
   assert.equal(d.overflow,false,JSON.stringify({width,height,d}));
   assert.equal(d.visible.length,7);
   console.log('viewport',width,height,'visíveis sem rolar:', d.visible.filter(Boolean).length+'/7');
   if(width===1280)assert.ok(d.visible.every(Boolean));
  }
  await g.setViewportSize({width:1280,height:720});
  for(const n of [4,6,8,10,12,20,100])await g.locator('.dados-dado-btn[data-sides="'+n+'"]').click();
  const initial=await g.evaluate(()=>App.state()?.rolls?.length||0);
  await g.evaluate(()=>{window.rafMajor=[];window.qaPhysics=[];
    if(window.FrontiersDadosFisica){const engine=FrontiersDadosFisica, orig=engine.launch;
      engine.launch=function(...args){const p=orig.apply(this,args);if(p)qaPhysics.push({p,count:args[1].length});return p;};}
let start=performance.now(),prev=start;
    function raf(now){rafMajor.push(now-prev);prev=now;if(now-start<2400)requestAnimationFrame(raf);}
    requestAnimationFrame(raf);
  });
  await g.locator('.dados-rolar-btn').click();
  await g.waitForFunction(n=>App.state()?.rolls?.length===n+1,initial);
  const expected=await g.evaluate(()=>App.state().rolls.at(-1).total);
  await g.waitForFunction(v=>document.querySelector('.dados-total').textContent.trim()===String(v),expected);
  await g.waitForTimeout(2450);
  if(process.env.BANDEJA_FISICA==='1'){
    const conv=await g.evaluate(()=>qaPhysics.map(({p,count})=>({ms:p.duracao,contacts:p.contatos.length,count})));
    assert.ok(conv.some(x=>x.count===8&&x.ms>=1000&&x.ms<=10000&&x.contacts>0), JSON.stringify(conv));
    console.log('PASS motor convexo usado no navegador:',JSON.stringify(conv));
  }
  const glShown=await g.locator('.dados-canvas-gl').isVisible();
  assert.equal(glShown,!process.env.DISABLE_WEBGL,'uso real de WebGL ou fallback ortográfico, sem esconder falha');
  const rate=await g.evaluate(()=>{const a=rafMajor.slice(1).filter(x=>x>0).sort((a,b)=>a-b);return {frames:a.length,medianMs:+(a[Math.floor(a.length*.5)]||0).toFixed(1),p95Ms:+(a[Math.floor(a.length*.95)]||0).toFixed(1)}});
  assert.equal(errors.length,0,errors.join('; '));
  console.log('PASS rolagem mista incluiu os sete formatos; bandeja bateu com o total oficial. Medição Chromium/SwiftShader:',JSON.stringify(rate));
  if(process.env.DICE_QA_SCREENSHOT)await g.screenshot({path:process.env.DICE_QA_SCREENSHOT});
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
