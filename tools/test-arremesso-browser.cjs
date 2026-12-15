const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const origin=process.env.TEST_VTT||'http://127.0.0.1:18471';
assert.equal(new URL(origin).hostname,'127.0.0.1');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  for(const mobile of [false,true]){
   const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:720},isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'});
   const page=await context.newPage(); page.setDefaultTimeout(11000);
   await page.goto(origin);await page.locator('[data-toggle=create]').click();
   await page.locator('#form-create [name=player]').fill('Mestre de teste');
   await page.locator('#form-create [name=room]').fill('Bandeja isolada');
   await page.locator('#form-create [type=submit]').click();await page.locator('#created-enter').click();await page.locator('#empty-grid').click();
   await page.locator('#nav-dice').click();await page.locator('.dados-dado-btn[data-sides="20"]').click();
   const canvas=page.locator('.dados-feltro .dados-canvas:not(.dados-canvas-gl)');
   const box=await canvas.boundingBox();
   const x=box.x+box.width/2,y=box.y+box.height/2;
   await page.evaluate(()=>{
     window.throwQA=[];window.eventsQA=[];window.posesQA=[];window.afterRelease=false;
     const render=FrontiersDados3D.render;
     document.querySelector('.dados-feltro canvas').addEventListener('pointerup',()=>{
       if(window.gravarSoltura){window.afterRelease=true;window.releaseQA=performance.now();}
     },true);
     FrontiersDados3D.render=function(canvas,corpos,...args){
       if(afterRelease&&canvas.closest('.dados-feltro')&&corpos.length&&throwQA.length===0){
         const {x,y,r,previa,rotulo}=corpos[0];posesQA.push({x,y,r,previa,rotulo,t:performance.now()-releaseQA});
       }
       return render.call(this,canvas,corpos,...args);
     };
     for(const ev of ['pointerdown','pointermove','pointerup','pointercancel'])document.addEventListener(ev,e=>{if(e.target.matches('.dados-feltro canvas'))eventsQA.push([ev,e.clientX,e.clientY,e.timeStamp,e.pointerType]);},true);
     const fn=FrontiersDadosFisica.launch;
     FrontiersDadosFisica.launch=function(id,cs,gesture){
       const play=fn(id,cs,gesture); if(!play)return play;
       function tagged(t,cs,w,h){
         const more=play(t,cs,w,h); const a=FrontiersDadosFisica.moldura(w,h);
         if(t===0||!more){
           const d=cs[0]; throwQA.push({gesture:gesture||null,t,r:d.r,size:a.h,x:d.x,y:d.y,w,h,value:d.valor,flight:more});
         }return more;
       }
       Object.defineProperties(tagged,{duracao:{get:()=>play.duracao},contatos:{get:()=>play.contatos}});
       return tagged;
     };
   });
   const cdp=mobile?await context.newCDPSession(page):null;
   const start=async(x,y)=>{if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
       else{await page.mouse.move(x,y);await page.mouse.down();}};
   const move=async(x,y)=>{if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y}]});else await page.mouse.move(x,y);};
   const end=async()=>{if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await page.mouse.up();};
   await start(x,y);
   await page.waitForFunction(()=>document.querySelector('.dados-feltro canvas').dataset.segurando==='1');
   await move(x+17,y-8);await new Promise(r=>setTimeout(r,175));await end();
   assert.equal(await page.evaluate(()=>App.state().rolls.length),0,'soltar devagar não rola');
   const x1=x+17,y1=y-8;
   await page.route('**/api/rooms/*/action',async route=>{
     const req=route.request();
     if(req.method()==='POST'&&req.postDataJSON()?.type==='roll')await new Promise(r=>setTimeout(r,310));
     return route.continue();
   });
   await page.evaluate(()=>{window.gravarSoltura=true;});
   await start(x1,y1);
   for(let i=1;i<=3;i++)await move(x1+24*i,y1-7*i);
   await end();
   try{await page.waitForFunction(()=>App.state().rolls.length===1);}catch(e){throw Error(JSON.stringify(await page.evaluate(()=>({events:eventsQA,rolls:App.state().rolls.length,held:document.querySelector('.dados-feltro canvas').dataset.segurando,throws:throwQA}))),{cause:e});}
   const total=await page.evaluate(()=>App.state().rolls[0].total);
   await page.waitForFunction(n=>document.querySelector('.dados-total').textContent.trim()===String(n),total);
   const data=await page.evaluate(()=>throwQA);
   const first=data.find(r=>r.t===0&&r.gesture);
   assert.ok(first,JSON.stringify(data));assert.ok(first.gesture.vx>0&&first.gesture.vy<0);
   assert.ok(first.r/first.size<=.121,'dado ocupa até 24,2% da altura em diâmetro');
   assert.equal(data.at(-1).value,total);
   const held=await page.evaluate(()=>posesQA);
   assert.ok(held.length>=2,JSON.stringify(held));
   const pose=held[0],last=held.at(-1);
   const moved=held.find(h=>Math.hypot(h.x-pose.x,h.y-pose.y)>2);
   assert.ok(moved&&moved.t<235,JSON.stringify({moved,held}));
   assert.ok(moved.previa&&moved.rotulo==='·','pré-movimento não mostra número');
   assert.ok(last.x>pose.x&&last.y<pose.y,'primeiros pixels seguem o gesto');
   assert.ok(Math.hypot(last.x-first.x,last.y-first.y)<2,JSON.stringify({pose,last,first}));
   assert.ok(held.every(h=>Math.abs(h.r-first.r)<.01),JSON.stringify(held));
   assert.equal(data.at(-1).value,total);
   assert.equal(await page.evaluate(()=>App.state().rolls.length),1);
   await page.locator('.dados-rolar-btn').click();await page.waitForFunction(()=>App.state().rolls.length===2);
   console.log('PASS '+(mobile?'toque celular':'mouse desktop')+': segura, reposiciona sem rolar, primeiro movimento em '+Math.round(moved.t)+' ms com rede atrasada 310 ms; continuidade, tamanho e total oficial');
   await context.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
