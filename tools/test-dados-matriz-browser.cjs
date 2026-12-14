// Teste local de regressão: requer Playwright/Chromium. VTT_URL e CHROMIUM_BIN são opcionais.
const assert=require('node:assert/strict');
const { chromium }=require('playwright');
const origin=process.env.VTT_URL||'http://127.0.0.1:3000';
assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(origin).hostname));
const sides=[4,6,8,10,12,20,100];
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
 try{
 const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
 p.setDefaultTimeout(19000);
 await p.goto(origin,{waitUntil:'domcontentloaded'});
 await p.locator('[data-toggle=create]').tap();
 await p.locator('#form-create [name=player]').fill('Mestre QA');
 await p.locator('#form-create [name=room]').fill('Teste privado de todos os modelos de dado');
 await p.locator('#form-create [type=submit]').tap();
 await p.locator('#created-enter').tap();await p.locator('#nav-dice').tap();
 await p.locator('.dados-skin-btn').tap();
 const ids=await p.locator('[data-skin]').evaluateAll(items=>items.map(x=>x.dataset.skin));
 const req=p.waitForResponse(r=>r.request().method()==='POST'&&r.request().postDataJSON()?.type==='dice.skin.set');
 await p.locator('[data-skin=gosma-anomala]').tap();assert.equal((await(await req).json()).skinId,'gosma-anomala');
 await p.evaluate(()=>{
  window.qaBodies=[];const m=FrontiersDados3D,render=m.render;
  window.qaFront=(c)=>{
   const R=m.rotacao(c),faces=m.geometria(c.sides).faces;
   const f=faces.reduce((a,b)=>m.aplicarMatriz(R,a.normal)[2]>m.aplicarMatriz(R,b.normal)[2]?a:b);
   return m.textoFace(c,f);
  };
  m.render=function(canvas,corpos){
   const ok=render.apply(this,arguments), data=corpos.filter(c=>!c.previa).map(c=>[c.sides,c.parte,c.valor,qaFront(c)]);
   if(data.length)window.qaBodies=data;return ok;
  };
 });
 for(const s of sides){
  const expr=p.locator('.dados-expressao input');await expr.fill('8d'+s);
  const res=p.waitForResponse(r=>r.request().method()==='POST'&&r.request().postDataJSON()?.type==='roll');
  await p.locator('.dados-expressao button').tap();
  const {roll}=await(await res).json();
  assert.equal(roll.skinId,'gosma-anomala');assert.equal(roll.dice.length,1);assert.equal(roll.dice[0].sides,s);
  const v=roll.dice[0].results;assert.equal(v.length,8);assert.ok(v.every(n=>n>=1&&n<=s));
  assert.equal(v.reduce((t,x)=>t+x,0),roll.total);
  await p.waitForFunction(t=>document.querySelector('.dados-total').textContent===String(t),roll.total);
  const vistos=await p.evaluate(()=>window.qaBodies);
  const esperados=v.flatMap(n=>s===100?[[10,'dezenas',n,(Math.floor(n/10)%10)+'0'],[10,'unidades',n,String(n%10)]]:[[s,null,n,String(n)]]);
  assert.deepEqual(vistos,esperados);
  console.log('PASS d'+s+': '+v.join(', ')+' · total '+roll.total);
 }
 {
  const r=await p.evaluate(({ids,sides})=>{
   const m=FrontiersDados3D, c=document.createElement('canvas'), get=DadosLogica.skinPorId;
   let count=0;
   for(const skinId of ids){
    for(const s of sides){
     const corpos=s===100?[{sides:10,valor:100,parte:'dezenas',x:26,y:38,r:18},{sides:10,valor:100,parte:'unidades',x:79,y:38,r:18}]:[{sides:s,valor:s,x:52,y:38,r:26}];
     corpos.forEach(d=>{d.skinId=skinId;});
     const a=corpos.map(qaFront), e=s===100?['00','0']:[String(s)];
     if(a.join('|')!==e.join('|')||!m.render(c,corpos,105,76,get,.31))return {bad:skinId+' '+s,a,e};
     const gl=c.getContext('webgl'), px=new Uint8Array(c.width*c.height*4);
     gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,px);
     let l=0,r=0;
     for(let i=3;i<px.length;i+=4)if(px[i]>25){if((i>>2)%c.width<c.width/2)l++;else r++;}
     if(l<130||r<130||gl.getError())return {bad:skinId+' '+s,l,r};
     count++;
    }
   }
   return {count};
  },{ids,sides});
  assert.equal(ids.length,44);
  assert.deepEqual(r,{count:308});
  console.log('PASS: 44 skins × 7 tipos = 308 combinações renderizadas; 00 + 0 conferido em todas.');
 }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
