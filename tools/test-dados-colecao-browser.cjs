// Smoke visual e multiplayer; usa somente servidor de teste em loopback.
const assert=require('node:assert/strict');
const { chromium }=require('playwright');
const base=process.env.VTT_URL||'http://127.0.0.1:3000';
assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(base).hostname));

(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
 try {
 const context=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 const p=await context.newPage(); p.setDefaultTimeout(8000); const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(base);await p.locator('[data-toggle=create]').tap();
 await p.locator('#form-create [name=player]').fill('Gênesis QA');await p.locator('#form-create [type=submit]').tap();
 await p.locator('#created-enter').tap();await p.locator('#stage').waitFor();
 const guest=await (await b.newContext({serviceWorkers:'block',reducedMotion:'reduce'})).newPage();
 await guest.goto(new URL(p.url()).origin+new URL(p.url()).pathname);
 await guest.locator('#form-gate [name=player]').fill('Amigo QA');await guest.locator('#form-gate [type=submit]').click();
 await p.locator('#nav-dice').tap();await p.locator('.dados-skin-btn').tap();
 await p.locator('[data-colecao=classicos]').tap();
 assert.equal(await p.locator('[data-skin]:visible').count(),10);
 await p.locator('[data-colecao=especiais]').tap();
 assert.equal(await p.locator('[data-skin]:visible').count(),19);
 const novo=p.waitForResponse(r=>r.request().method()==='POST'&&r.request().postDataJSON()?.type==='dice.skin.set');
 await p.locator('[data-skin=gosma-anomala]').tap();assert.equal((await novo).status(),200);
 await guest.waitForFunction(()=>App.state().members.some(m=>m.diceSkin==='gosma-anomala'));
 const rolagem=p.waitForResponse(r=>r.request().method()==='POST'&&r.request().postDataJSON()?.type==='roll');
 await p.locator('.dados-expressao input').fill('1d6 + 1d20 + 2');
 await p.locator('.dados-expressao button').tap();
 const {roll}=await(await rolagem).json();assert.equal(roll.skinId,'gosma-anomala');
 await p.waitForFunction(total=>document.querySelector('.dados-total')?.textContent===String(total),roll.total);
 await guest.waitForFunction(id=>App.state().rolls.some(r=>r.id===id&&r.skinId==='gosma-anomala'),roll.id);
 const visuais=await p.evaluate(()=>{
  const m=FrontiersDadosMateriais, get=DadosLogica.skinPorId, cv=document.createElement('canvas'), visual=[];
  for(const s of m.skins){
   const ok=FrontiersDados3D.render(cv,[{sides:6,valor:6,x:55,y:55,r:42,skinId:s.id}],110,110,get,.42);
   if(!ok)return {failure:s.id};
   const gl=cv.getContext('webgl'), row=new Uint8Array(110*110*4);
   gl.readPixels(0,0,110,110,gl.RGBA,gl.UNSIGNED_BYTE,row);
   let hash=2166136261, vis=0;
   for(let i=0;i<row.length;i++){hash=Math.imul(hash^row[i],16777619);if(i%4===3&&row[i])vis++;}
   if(vis<1100||gl.getError())return {failure:s.id,vis};
   visual.push(hash);
  }
  const shot=(t,covered)=>{
   const c={sides:6,valor:1,x:55,y:55,r:42,skinId:'gosma-anomala',coberto:covered};
   FrontiersDados3D.render(cv,[c],110,110,get,t);
   const gl=cv.getContext('webgl'), row=new Uint8Array(110*110*4);gl.readPixels(0,0,110,110,gl.RGBA,gl.UNSIGNED_BYTE,row);
   let h=0;for(const v of row) h=Math.imul(h^v,16777619);return h;
  };
  const auraCanvas=document.createElement('canvas');auraCanvas.width=auraCanvas.height=160;
  const auraCtx=auraCanvas.getContext('2d');
  const aura=(t,coberto)=>{
   auraCtx.clearRect(0,0,160,160);
   m.aura(auraCtx,[{x:80,y:80,r:39,skinId:'gosma-anomala',coberto}],t);
   const data=auraCtx.getImageData(0,0,160,160).data;
   let sum=0, hash=0;
   for(let j=0;j<data.length;j++) {sum+=data[j];hash=Math.imul(hash^data[j],16777619);}
   return {sum,hash};
  };
  return {total:visual.length,unicos:new Set(visual).size,animado:shot(0,false)!==shot(.73,false),
   cegoEstavel:shot(0,true)===shot(.73,true),auraVisivel:aura(.31,false).sum>0,
   bolhasMudam:aura(.31,false).hash!==aura(.76,false).hash,auraCega:aura(.31,true).sum};
 });
 assert.deepEqual(visuais,{total:29,unicos:29,animado:true,cegoEstavel:true,auraVisivel:true,bolhasMudam:true,auraCega:0});
 assert.deepEqual(errors,[]);
 console.log('PASS: 29 texturas WebGL distintas, filtros móveis, Gosma animada e rolagem oficial sincronizada.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
