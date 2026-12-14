// Smoke local da bandeja, com Chromium/Playwright. VTT_URL e CHROMIUM_BIN são opcionais.
const assert=require('node:assert/strict');const {chromium}=require('playwright');
const origin=process.env.VTT_URL||'http://127.0.0.1:3000';
assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(origin).hostname));
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
 try{
 const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 p.setDefaultTimeout(17000);await p.goto(origin,{waitUntil:'domcontentloaded'});
 await p.locator('[data-toggle=create]').tap();await p.locator('#form-create [name=player]').fill('Mestre QA');
 await p.locator('#form-create [name=room]').fill('Verificação privada dos dados');
 await p.locator('#form-create [type=submit]').tap();await p.locator('#created-enter').tap();
 await p.locator('#nav-dice').tap();await p.locator('.dados-skin-btn').tap();
 const amostra=await p.locator('[data-skin] .dados-skin-bolha').allTextContents();
 assert.ok(amostra.length>0&&amostra.every(t=>!/[0-9]/.test(t)));
 await p.locator('[data-skin=gosma-anomala]').tap();
 {
  await p.locator('.dados-aviso-previa').waitFor();assert.equal(await p.locator('.dados-total').textContent(),'—');
  const d6=p.locator('[data-sides="6"]');
  await d6.tap();await d6.tap();await d6.tap();
  const chip=p.getByRole('button',{name:'Remover um d6 (3 selecionados)'});
  await chip.tap();
  await p.getByRole('button',{name:'Remover um d6 (2 selecionados)'}).waitFor();
  await d6.click({button:'right'});await d6.click({button:'right'});
  assert.equal(await p.getByRole('button',{name:/Remover um d6/}).count(),0);
  console.log('PASS: toque adiciona, chip remove e dois cliques direitos removem em sequência.');
 }
 await p.evaluate(()=>{window.qaDiceFaces=[];const m=FrontiersDados3D,render=m.render;
  m.render=function(canvas,dados){
   const ok=render.apply(this,arguments);
   const a=dados.filter(c=>!c.previa).map(c=>{
    const R=m.rotacao(c),f=m.geometria(c.sides).faces;
    const face=f.reduce((a,b)=>m.aplicarMatriz(R,a.normal)[2]>m.aplicarMatriz(R,b.normal)[2]?a:b);
    return [c.sides,c.valor,m.textoFace(c,face)];
   });
   if(a.length)window.qaDiceFaces=a;return ok;};
 });
 const oficiais=[];
 const form=p.locator('.dados-expressao input');
 for(const formula of ['1d20','1d20','1d20','1d20','1d20','1d20','1d6','1d8','1d12']){
  await form.fill(formula);
  const req=p.waitForResponse(r=>r.request().method()==='POST'&&r.request().postDataJSON()?.type==='roll');
  await p.locator('.dados-expressao button').tap();
  const {roll}=await (await req).json();
  assert.ok(roll&&typeof roll.total==='number');
  await p.waitForFunction(t=>document.querySelector('.dados-total').textContent===String(t),roll.total);
  const value=roll.dice[0].results[0];assert.equal(value,roll.total);
  const face=await p.evaluate(()=>window.qaDiceFaces);
  assert.deepEqual(face,[[roll.dice[0].sides,value,String(value)]]);
  assert.equal(await p.locator('.dados-aviso-previa').isVisible(),false);
  oficiais.push([formula,roll.total]);
 }
 assert.ok(new Set(oficiais.slice(0,6).map(x=>x[1])).size>1);
 console.log('PASS. Resultados oficiais e face coincidiram:',oficiais);
 await p.locator('.dados-limpar').tap();
 await p.locator('.dados-skin-btn').tap();
 await p.locator('[data-skin=cristal-arcano]').tap();
 await p.locator('.dados-aviso-previa').waitFor();
 let disparos=0;
 p.on('request',r=>{if(r.method()==='POST'&&r.postDataJSON()?.type==='roll')disparos++;});
 const baseHistorico=await p.evaluate(()=>App.state().rolls.length);
 const area=await p.locator('.dados-canvas').first().boundingBox();
 const x=area.x+area.width/2,y=area.y+area.height/2;
 await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+Math.min(120,area.width*.36),y+44);await p.mouse.up();
 await p.waitForTimeout(650);
 assert.equal(disparos,0);
 assert.equal(await p.evaluate(()=>App.state().rolls.length),baseHistorico);
 console.log('PASS: arrastar a amostra de tema não repete a rolagem anterior.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
