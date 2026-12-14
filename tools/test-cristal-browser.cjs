// Smoke de navegador isolado: requer Playwright, Chromium e servidor local. VTT_URL e CHROMIUM_BIN são opcionais.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_BIN, args:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
 try{
 const url=process.env.VTT_URL || 'http://127.0.0.1:3000';
 assert.ok(['127.0.0.1','localhost','[::1]'].includes(new URL(url).hostname),'Execute apenas em servidor local.');
 const c=await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
 const p=await c.newPage();p.setDefaultTimeout(7500);
 const errors=[];p.on('pageerror',err=>errors.push(err.message));
 await p.goto(url);await p.locator('[data-toggle=create]').tap();await p.locator('#form-create [name=player]').fill('Mestre QA Cristal');
 await p.locator('#form-create [type=submit]').tap();await p.locator('#created-enter').tap();await p.locator('#stage').waitFor();
 await p.locator('#nav-dice').tap();
 await p.locator('.dados-skin-btn').tap();
 const req=p.waitForResponse(r=>r.request().method()==='POST'&&r.request().postDataJSON()?.type==='dice.skin.set');
 await p.locator('[data-skin=cristal-arcano]').tap();assert.equal((await req).status(),200);
 const tracker=await p.evaluate(()=>{
  const d=FrontiersDados3D, original=d.render;
  window.qaFrames=[];
  d.render=function(canvas,corpos,w,h,skins,phase){const ok=original.apply(this,arguments);
   if(corpos.some(c=>c.skinId==='cristal-arcano'&&!c.previa))window.qaFrames.push({ok,phase,faces:corpos.map(c=>[c.sides,c.valor,c.fase])});return ok;};
  return DadosLogica.skinPorId('cristal-arcano').cristal;
 });assert.equal(tracker,true);
 const response=p.waitForResponse(r=>r.request().method()==='POST'&&r.request().postDataJSON()?.type==='roll');
 await p.locator('.dados-expressao input').fill('1d20 + 1d6 + 3');
 await p.locator('.dados-expressao button').tap();
 const body=(await (await response).json()).roll; assert.equal(body.skinId,'cristal-arcano');
 await p.waitForFunction(total=>document.querySelector('.dados-total')?.textContent===String(total),body.total);
 let frames=await p.evaluate(()=>window.qaFrames);
 assert.ok(frames.some(f=>f.ok&&f.phase>0.25));
 const last=frames.at(-1);assert.equal(last.phase,0); assert.ok(last.ok);
 assert.deepEqual(last.faces.map(([s,v])=>[s,v]),body.dice.flatMap(g=>g.results.map(v=>[g.sides,v])));
 console.log('PASS móvel: cristal aceito pelo servidor, WebGL animado e faces oficiais');
 await p.emulateMedia({reducedMotion:'reduce'});
 await p.evaluate(()=>window.qaFrames.length=0);
 const r2=p.waitForResponse(r=>r.request().method()==='POST'&&r.request().postDataJSON()?.type==='roll');
 await p.locator('.dados-expressao input').fill('1d20');
 await p.locator('.dados-expressao button').tap();
 const second=await (await r2).json();
 await p.waitForFunction(total=>document.querySelector('.dados-total')?.textContent===String(total),second.roll.total);
 frames=await p.evaluate(()=>window.qaFrames);
 assert.ok(frames.length&&frames.every(f=>f.ok&&f.phase===0&&f.faces.every(c=>c[2]==='pousado')));
 console.log('PASS acessibilidade: cristal estático com movimento reduzido');
 await p.evaluate(()=>{FrontiersDados3D.render=()=>false;});
 await p.locator('.dados-expressao input').fill('1d20');
 const r3=p.waitForResponse(r=>r.request().method()==='POST'&&r.request().postDataJSON()?.type==='roll');
 await p.locator('.dados-expressao button').tap();
 const third=(await(await r3).json()).roll;
 await p.waitForFunction(total=>document.querySelector('.dados-total')?.textContent===String(total),third.total);
 assert.equal(await p.locator('.dados-canvas-gl').first().isVisible(),false);
 assert.deepEqual(errors,[]);
 console.log('PASS fallback: sem WebGL a versão 2D mantém a rolagem e o total');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
