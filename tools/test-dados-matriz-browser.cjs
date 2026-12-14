// WebGL dos materiais em cada geometria e rolagem d100 em uma sala local.
// Requer Playwright e Chromium; CHROMIUM_BIN / VTT_URL configuráveis.
const assert=require('node:assert/strict');
const { chromium }=require('playwright');
const origin=process.env.VTT_URL||'http://127.0.0.1:3000';
assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(origin).hostname),'Use um servidor local de teste.');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  page.setDefaultTimeout(9000);
  await page.goto(origin);await page.waitForFunction(()=>!!window.DadosLogica);
  const total=await page.evaluate(()=>{
   const materiais=FrontiersDadosMateriais, motor=FrontiersDados3D, skin=DadosLogica.skinPorId;
   const ids=materiais.skins.map(s=>s.id).concat(['ryn','lava','cristal-arcano']);
   const base=[4,6,8,10,12,20];
   const cv=document.createElement('canvas'),W=120,H=86;
   let combinacoes=0,pecas=0;
   function rotuloFrente(c) {
    const faces=motor.geometria(c.sides).faces,m=motor.rotacao(c);
    const face=faces.reduce((a,b)=>motor.aplicarMatriz(m,a.normal)[2]>motor.aplicarMatriz(m,b.normal)[2]?a:b);
    return motor.textoFace(c,face);
   }
   for(const id of ids){
    for(const s of base.concat([100])){
     const d=s===100?[{sides:10,valor:77,parte:'dezenas',x:36,y:45,r:24},{sides:10,valor:77,parte:'unidades',x:84,y:45,r:24}]:[{sides:s,valor:s,x:60,y:43,r:33}];
     d.forEach(c=>{c.skinId=id;});
     const expected=s===100?['70','7']:[String(s)];
     if(d.map(rotuloFrente).join('|')!==expected.join('|'))return {bad:id+' / '+s+' orientação'};
     if(!motor.render(cv,d,W,H,skin,.75))return {bad:id+' / '+s+' WebGL'};
     const gl=cv.getContext('webgl'), p=new Uint8Array(cv.width*cv.height*4);
     gl.readPixels(0,0,cv.width,cv.height,gl.RGBA,gl.UNSIGNED_BYTE,p);
     let left=0,right=0;
     for(let i=3;i<p.length;i+=4)if(p[i]>220){if(((i>>2)%cv.width)<cv.width/2)left++;else right++;}
     if(left<200||right<200||gl.getError())return {bad:id+' / '+s+' pixels',left,right};
     pecas+=d.length;combinacoes++;
    }
   }
   const zero=['dezenas','unidades'].map(parte=>rotuloFrente({sides:10,valor:100,parte}));
   return {skins:ids.length,combinacoes,pecas,zero};
  });
  assert.deepEqual(total,{skins:32,combinacoes:224,pecas:256,zero:['00','0']});
  console.log('PASS: 224 combinações de acabamento e forma; 256 peças com o par do d100.');
  await page.locator('[data-toggle=create]').tap();
  await page.locator('#form-create [name=player]').fill('Teste percentual');
  await page.locator('#form-create [type=submit]').tap();
  await page.locator('#created-enter').tap();await page.locator('#stage').waitFor();
  await page.locator('#nav-dice').tap();
  await page.locator('.dados-skin-btn').tap();
  const escolha=page.waitForResponse(r=>r.request().method()==='POST'&&r.request().postDataJSON()?.type==='dice.skin.set');
  await page.locator('[data-skin=madeira-rustica]').tap();
  assert.equal((await (await escolha).json()).skinId,'madeira-rustica');
  await page.evaluate(()=>{
   window.d100Capturados=[];
   const motor=FrontiersDados3D, render=motor.render;
   motor.render=function(canvas,dados,w,h,skin,t){
    const ok=render.apply(this,arguments);
    if(dados.some(d=>d.parte)) window.d100Capturados.push({ok,dados:dados.map(d=>[d.parte,d.valor,d.skinId])});
    return ok;
   };
  });
  await page.locator('.dados-expressao input').fill('1d100');
  const req=page.waitForResponse(r=>r.request().method()==='POST'&&r.request().postDataJSON()?.type==='roll');
  await page.locator('.dados-expressao button').tap();
  const {roll}=await(await req).json();
  assert.equal(roll.skinId,'madeira-rustica');
  await page.waitForFunction(expected=>document.querySelector('.dados-total')?.textContent===String(expected),roll.total);
  const last=await page.evaluate(()=>window.d100Capturados.at(-1));
  assert.deepEqual(last,{ok:true,dados:[['dezenas',roll.total,'madeira-rustica'],['unidades',roll.total,'madeira-rustica']]});
  console.log('PASS: d100 rolado de verdade no celular, com os dois dados na mesma skin e o total oficial.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
