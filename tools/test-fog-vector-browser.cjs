const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN || undefined,args:['--no-sandbox']});
 try {
  const page=await browser.newPage();
  await page.route('http://fog.test/',route=>route.fulfill({contentType:'text/html',body:
    '<main id="table"><div id="stage" style="width:500px;height:500px"><canvas id="fog-canvas"></canvas></div></main>'}));
  await page.goto('http://fog.test/');
  await page.evaluate(()=>{
    window.qa={ master:true, calls:[], held:[], state:{code:'FQTEST',fog:{on:true,cells:[]},map:{grid:{size:64}},vision:false} };
    window.App={isMaster:()=>qa.master,state:()=>qa.state,roomCode:()=>qa.state.code,memberId:()=>qa.master?'gm':'guest',
      api:(type,payload)=>new Promise((resolve,reject)=>{
        qa.calls.push({type,payload});
        qa.held.push({ ok:()=>{
          qa.state.fog={ ...qa.state.fog, ops:[...(qa.state.fog.ops || []), ...(payload.ops||[])] };
          resolve({});
        }, retry:()=>reject(new Error('offline')) });
      }), refresh:async()=>{}, toast:()=>{}};
  });
  const src=fs.readFileSync(path.join(__dirname,'../public/js/mesa.js'),'utf8');
  await page.addScriptTag({content:src.replace('  window.Mesa =', [
   '  window.FogQA = { enable:setFog, draw:drawFog, paint:pintarNevoa, finish:concluirNevoa, init:restaurarFilaNevoa,',
   '    zoom:function (scale) { view.scale=scale; }, radius:function (r) { fogBrush=r; },',
   '    sync:nevoaConfirmada, cursor:function (x,y) {fogCursor={point:{x:x,y:y}};} }; window.Mesa =',
  ].join('\n'))});
  await page.evaluate(()=>{
    FogQA.init(); FogQA.enable(true);
    FogQA.zoom(2); FogQA.radius(12);
    FogQA.paint({x:40.4,y:50.3},true); FogQA.paint({x:146.8,y:50.3},false); FogQA.finish();
    FogQA.paint({x:160,y:180},true); FogQA.finish();
  });
  const first=await page.evaluate(()=>[qa.calls.length,JSON.parse(localStorage.getItem('fvtt:fog-queue:FQTEST:gm')).length,
    qa.calls[0].payload.ops[0].points]);
  assert.deepEqual(first,[1,2,[[40.4,50.3],[146.8,50.3]]],'dois gestos rápidos são enfileirados e mantêm coordenadas contínuas');
  await page.evaluate(()=>qa.held[0].retry());
  await page.waitForFunction(()=>qa.calls.length===2);
  assert.equal(await page.evaluate(()=>qa.calls[0].payload.ops[0].id===qa.calls[1].payload.ops[0].id), true);
  await page.evaluate(()=>qa.held[1].ok());
  await page.waitForFunction(()=>qa.calls.length===3);
  await page.evaluate(()=>qa.held[2].ok());
  await page.waitForFunction(()=>!localStorage.getItem('fvtt:fog-queue:FQTEST:gm'));
  const result=await page.evaluate(()=>{
    FogQA.sync(); FogQA.enable(false); qa.master=false; FogQA.draw();
    const ctx=document.querySelector('canvas').getContext('2d');
    const alpha=(x,y)=>ctx.getImageData(x,y,1,1).data[3];
    const first={mid:alpha(180,100),rimInside:alpha(180,120),rimOutside:alpha(180,128),
      roundInside:alpha(68,104),roundOutside:alpha(61,120),second:alpha(320,360)};
    qa.state.map.grid.size=92; FogQA.draw();
    return {first,after:alpha(180,100)};
  });
  assert.deepEqual(result,{first:{mid:0,rimInside:0,rimOutside:255,roundInside:0,roundOutside:255,second:0},after:0});
  console.log('PASS Chromium: contorno circular, raio em zoom 2x, independente da grade, reta rápida, fila durável e repetição do mesmo ID');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
