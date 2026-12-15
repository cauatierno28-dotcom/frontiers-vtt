const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const origin=process.env.TEST_VTT||'http://127.0.0.1:18481';
assert.equal(new URL(origin).hostname,'127.0.0.1');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
 for(const touch of [false,true]){
  const ctx=await browser.newContext({viewport:touch?{width:390,height:844}:{width:1200,height:750},isMobile:touch,hasTouch:touch,serviceWorkers:'block',deviceScaleFactor:2});
  const page=await ctx.newPage();page.setDefaultTimeout(14000);
  let enviados=0;
  await page.route('**/api/rooms/*/action',async r=>{
    if(r.request().method()==='POST'&&r.request().postDataJSON()?.type==='roll'){
      enviados++;
      await new Promise(ok=>setTimeout(ok,1050));
    }return r.continue();
  });
  await page.goto(origin);await page.locator('[data-toggle=create]').click();
  await page.locator('#form-create [name=player]').fill('Jogador de teste');
  await page.locator('#form-create [name=room]').fill('Teste de manuseio');
  await page.locator('#form-create [type=submit]').click();await page.locator('#created-enter').click();await page.locator('#empty-grid').click();
  await page.locator('#nav-dice').click();
  await page.evaluate(()=>{
   window.provas=[];
   const render=FrontiersDados3D.render;
   FrontiersDados3D.render=function(canvas,corpos,W,H,skins,seg,mov){
    const ok=render.call(this,canvas,corpos,W,H,skins,seg,mov);
    if(canvas.closest('.dados-feltro')&&corpos[0]){
      const c=corpos[0],r=canvas.getBoundingClientRect();
      provas.push({x:c.x+r.left,y:c.y+r.top,r:c.r,phase:c.fase,neutral:c.previa&&c.rotulo==='·',m:c.fisicaMatriz?.flat(),gl:ok,px:canvas.width,W,t:performance.now()});
    }
    return ok;
   };
  });
  await page.locator('.dados-dado-btn[data-sides="20"]').click();
  const cdp=touch?await ctx.newCDPSession(page):null;
  const start=async(x,y)=>cdp?cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]}):(await page.mouse.move(x,y),await page.mouse.down());
  const move=async(x,y)=>cdp?cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y}]}):page.mouse.move(x,y);
  const end=async()=>cdp?cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}):page.mouse.up();
  const at=()=>page.evaluate(()=>provas.at(-1));
  const target=page.locator('.dados-feltro .dados-canvas').first();
  const bounds=await target.boundingBox();
  const a={x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2};
  await start(a.x,a.y);
  await page.waitForFunction(()=>document.querySelector('.dados-feltro canvas').dataset.segurando==='1');
  await move(a.x+18,a.y-6);
  await page.waitForFunction(()=>provas.at(-1)?.phase==='arrastando'&&provas.at(-1)?.m?.length===9);
  const b=await at();await move(a.x+42,a.y-14);
  await page.waitForFunction(before=>provas.at(-1)?.m?.some((x,i)=>Math.abs(x-before[i])>.03),b.m);
  await move(a.x+70,a.y-24);await end();
  await page.waitForFunction(()=>provas.some(d=>d.neutral&&d.gl));
  assert.equal(await page.evaluate(()=>App.state().rolls.length),0,'a rolagem não foi registrada antes do servidor');
  const perf=await page.evaluate(()=>provas.find(d=>d.neutral));
  assert.ok(Math.abs(perf.px-perf.W)<2,'WebGL usa menos pixels enquanto o dado se move');
  if(!touch){
    // Press near the current moving pose; the window is deliberately long.
    let pegou=false;
    for(let i=0;i<4&&!pegou;i++){
      const moving=await at();await start(moving.x,moving.y);
      pegou=(await page.locator('.dados-feltro canvas').first().getAttribute('data-segurando'))==='1';
      if(!pegou)await end();
    }
    assert.ok(pegou,'é possível pegar o dado antes do fim');
    const held=await at();
    await move(held.x-26,held.y+13);await move(held.x-95,held.y+34);await end();
    try{await page.waitForFunction(()=>App.state().rolls.length===2);}catch(e){console.log({enviados,tail:await page.evaluate(()=>provas.slice(-5))});throw e;}
    await page.waitForFunction(()=>/^[0-9]+$/.test(document.querySelector('.dados-total').textContent.trim()));
    assert.equal(enviados,2,'um POST oficial por arremesso deliberado');
    console.log('PASS mouse: gira na mão, sai antes da rede, pode recapturar e relançar com dois resultados oficiais');
  }else{
    await page.waitForFunction(()=>App.state().rolls.length===1);
    const total=await page.evaluate(()=>App.state().rolls[0].total);
    await page.waitForFunction(n=>document.querySelector('.dados-total').textContent.trim()===String(n),total);
    assert.equal(enviados,1);
    console.log('PASS toque: gira na mão, início local e total confirmado');
  }
  await ctx.close();
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
