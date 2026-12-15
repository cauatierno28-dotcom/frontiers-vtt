const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const origin=process.env.TEST_VTT||'http://127.0.0.1:18488';
assert.equal(new URL(origin).hostname,'127.0.0.1');
const make=(opts={})=>({id:'zap-unit',skinId:'zap',total:20,dice:[{sides:20,value:20}],...opts});
require('../public/js/dados.js');const zap=global.DadosLogica.zapCritico;
assert.equal(zap(make()),true);
assert.equal(zap(make({total:25})),true);
assert.equal(zap(make({dice:[{sides:20,value:18}],modifier:2})),false);
assert.equal(zap(make({dice:[{sides:20,value:20,dropped:true},{sides:20,value:4}],total:4})),false);
assert.equal(zap(make({dice:[{sides:20,count:1,results:[4]}],total:4,advantageRolls:[20,4]})),false);
assert.equal(zap(make({receipt:true,dice:undefined,total:undefined})),false);
assert.equal(zap(make({skinId:'frontiers'})),false);
assert.equal(zap(make({dice:[{sides:100,value:20}]})),false);
const path=require('node:path');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const page=await b.newPage({viewport:{width:1280,height:900},serviceWorkers:'block'});page.setDefaultTimeout(14000);
  await page.addInitScript(()=>{
    localStorage.setItem('fvtt:dice-playback','resultado');
    window.zapPlays=[];window.zapTocou=0;
    const play=HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play=function(...args){
      if(this.src.endsWith('/audio/zap-critico.mp3?v=2')){zapPlays.push({v:this.volume,src:this.src});this.addEventListener('playing',()=>zapTocou++,{once:true});}
      return play.apply(this,args);
    };
  });
  await page.goto(origin);await page.locator('[data-toggle=create]').click();
  await page.locator('#form-create [name=player]').fill('Mestre Zap');
  await page.locator('#form-create [name=room]').fill('QA local do Zap');
  await page.locator('#form-create [type=submit]').click();await page.locator('#created-enter').click();
  await page.locator('#empty-grid').click();await page.locator('#nav-dice').click();
  await page.locator('.dados-dado-btn[data-sides="20"]').click();
  await page.locator('.dados-skin-btn').click();
  const saved=page.waitForResponse(r=>r.request().method()==='POST'&&r.request().postDataJSON()?.type==='dice.skin.set');
  await page.locator('[data-skin="zap"]').click();
  assert.equal((await saved).status(),200);
  assert.ok(await page.locator('.dados-canvas-gl').isVisible());
  const preview=await page.evaluate(()=>{
    const cv=document.createElement('canvas');
    const gl=cv.getContext('webgl');
    const zap=FrontiersDadosMateriais.skins.find(s=>s.id==='zap');
    const skin=()=>zap;
    const ok=FrontiersDados3D.render(cv,[{sides:20,x:125,y:100,r:81,previa:true,rotulo:'◇',valor:20,skinId:'zap'}],250,200,skin,0);
    const px=new Uint8Array(cv.width*cv.height*4);
    gl.readPixels(0,0,cv.width,cv.height,gl.RGBA,gl.UNSIGNED_BYTE,px);
    let verde=0,claro=0;
    for(let i=0;i<px.length;i+=4){
      if(px[i+3]>140&&px[i+1]>px[i]*1.32&&px[i+1]>px[i+2]*1.17)verde++;
      if(px[i+3]>140&&px[i]>175&&px[i+1]>208&&px[i+2]>179)claro++;
    }
    return {ok,verde,claro,error:gl.getError(),data:cv.toDataURL()};
  });
  assert.ok(preview.ok&&preview.verde>1200&&preview.claro>70&&preview.error===0,JSON.stringify({...preview,data:undefined}));
  if(process.env.ZAP_SCREEN)require('fs').writeFileSync(process.env.ZAP_SCREEN,Buffer.from(preview.data.split(',')[1],'base64'));
  const wav=await page.request.get(origin+'/audio/zap-critico.mp3?v=2');
  assert.equal(wav.status(),200);assert.match(wav.headers()['content-type'],/audio\/mpeg/);
  const orig=require('fs').readFileSync(path.join(__dirname,'../public/audio/zap-critico.mp3'));
  assert.deepEqual(await wav.body(),orig);
  let opts=make(), realSkin=false, record=null;
  // Only the loopback response is pinned so the test isn't a 1-in-20 lottery.
  await page.route('**/api/rooms/*/action',async route=>{
    const request=route.request();
    if(request.method()!=='POST'||request.postDataJSON()?.type!=='roll')return route.continue();
    const actual=await route.fetch();
    const obj=await actual.json(), roll=obj.roll||obj;
    assert.ok(roll.id);
    if(roll.skinId==='zap')realSkin=true;
    const patched={...roll,...opts,id:roll.id};record=patched;
    return route.fulfill({response:actual,json:obj.roll?{...obj,roll:patched}:patched});
  });
  async function run(o,expected){
    opts=make(o);
    await page.locator('.dados-rolar-btn').click();
    if(opts.receipt)await page.locator('.dados-aviso').waitFor();
    else await page.waitForFunction(n=>document.querySelector('.dados-total').textContent.trim()===String(n),opts.total);
    assert.equal(await page.evaluate(()=>zapPlays.length),expected);
  }
  await run({total:20,dice:[{sides:20,value:18}],modifier:2},0);
  await run({total:4,dice:[{sides:20,value:4}],advantageRolls:[20,4]},0);
  await run({skinId:'frontiers'},0);
  await run({total:25,modifier:5},1);
  assert.ok(realSkin,'skin veio do servidor real');
  await page.waitForFunction(()=>zapTocou===1);
  await page.evaluate(r=>Dados.receber(r),record);
  assert.equal(await page.evaluate(()=>zapPlays.length),1,'repetir o evento não toca de novo');
  assert.ok(await page.evaluate(()=>zapPlays[0].v>0&&zapPlays[0].src.endsWith('/audio/zap-critico.mp3?v=2')));
  await page.locator('.dados-skin-btn').click();
  await page.locator('.dados-volume-controle').fill('0');
  await page.locator('[data-skin="zap"]').click();
  await run({},1);
  console.log('PASS Zap: servidor aceitou a skin; núcleo verde no WebGL, MP3 idêntico, crítico natural e áudio respeita volume mudo.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exit(1)});
