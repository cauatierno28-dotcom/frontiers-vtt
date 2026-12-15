const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {mkdtemp}=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('playwright');
const host='127.0.0.1',port=Number(process.env.QA_PORT||4195),url='http://'+host+':'+port;
const app=process.env.VFX_APP||path.resolve(__dirname,'..');
let server, dir;
async function start(){
 server=spawn(process.execPath,['server.mjs'],{cwd:app,env:{...process.env,HOST:host,PORT:String(port),DATA_DIR:dir},stdio:'inherit'});
 for(let i=0;i<80;i++){
  try{const r=await fetch(url);if(r.ok)return;}catch(e){}
  await new Promise(resolve=>setTimeout(resolve,100));
 }
 throw Error('Servidor local não iniciou');
}
async function stop(){
 if(!server||server.exitCode!==null)return;
 const stopped=new Promise(resolve=>server.once('exit',resolve));server.kill('SIGTERM');await stopped;
}
(async()=>{
 dir=await mkdtemp('/tmp/frontiers-vfx-pin-test-');
 await start();
 const b=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_BIN,args:['--no-sandbox']});
 try{
  async function make(overrides={}){
   const c=await b.newContext({viewport:{width:1100,height:770},serviceWorkers:'block',...overrides});
   const p=await c.newPage();p.setDefaultTimeout(10000);return p;
  }
  const p=await make(),q=await make({viewport:{width:390,height:820},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  await p.goto(url);await p.locator('[data-toggle=create]').click();
  await p.locator('#form-create [name=player]').fill('Mestre marcador');
  await p.locator('#form-create [name=room]').fill('Teste local da fixação');
  await p.locator('#form-create [type=submit]').click();
  await p.locator('#created-enter').click();await p.locator('#empty-grid').click();
  await p.waitForFunction(()=>App.state().map?.blank===true);
  const roomURL=new URL(p.url());await q.goto(roomURL.origin+roomURL.pathname);
  await q.locator('#form-gate [name=player]').fill('Visitante de teste');
  await q.locator('#form-gate [type=submit]').click();await q.locator('#stage').waitFor();
  await p.locator('#nav-more').click();await p.getByRole('button',{name:'Configurações',exact:true}).click();
  await p.locator('#hub-plugins-all').click();await p.waitForFunction(()=>App.state().plugins.vfx===true);
  await p.locator('#nav-map').click();
  await p.evaluate(()=>App.act('token.add',{id:'qa-pin-token',name:'Guarda QA',x:485,y:405,size:66}));
  const token=p.getByRole('button',{name:/Token Guarda QA/});
  const guestToken=q.getByRole('button',{name:/Token Guarda QA/});
  await token.click();await p.locator('#quick-fx').click();
  await p.locator('#hub-vfx-pin-token').click();
  await token.locator('[data-vfx-fixed]').waitFor();
  await guestToken.locator('[data-vfx-fixed]').waitFor();
  assert.equal(await guestToken.locator('[data-vfx-fixed]').evaluate(el=>getComputedStyle(el,'::before').animationName),'none');
  const tokenPin=await q.evaluate(()=>App.state().vfxPins.find(pin=>pin.tokenId==='qa-pin-token').id);
  await p.evaluate(()=>App.act('token.move',{id:'qa-pin-token',x:585,y:385}));
  await q.waitForFunction(()=>App.state().tokens.some(t=>t.id==='qa-pin-token'&&t.x===585));
  assert.equal(await guestToken.locator('[data-vfx-fixed]').getAttribute('data-vfx-fixed'),tokenPin);
  const denied=await q.evaluate(async()=>{try{
   await App.api('vfx.pin.add',{x:88,y:55,vfxId:'cura-1'});return false;
  }catch(e){return /Só o mestre/.test(e.message);}});
  assert.equal(denied,true);
  await p.evaluate(()=>App.act('token.move',{id:'qa-pin-token',layer:'secreta'}));
  await q.waitForFunction(id=>!App.state().vfxPins.some(pin=>pin.id===id),tokenPin);
  await p.evaluate(()=>App.act('token.move',{id:'qa-pin-token',layer:'publica'}));
  await guestToken.locator('[data-vfx-fixed]').waitFor();

  async function openIfNeeded(){
   if(!await p.locator('#hub-vfx-pin-map').isVisible())await p.locator('#quick-fx').click();
   await p.locator('#hub-vfx-pin-map').waitFor();
  }
  async function pinMap(privateFlag,sec,x=380,y=355){
   await openIfNeeded();
   await p.locator('#vfx-pin-seconds').selectOption(String(sec));
   await p.locator('#vfx-pin-private').setChecked(privateFlag);
   await p.locator('#hub-vfx-pin-map').click();
   await p.locator('#vfx-aim-help').waitFor();
   await p.mouse.click(x,y);
  }
  await pinMap(true,0);
  await p.waitForFunction(()=>App.state().vfxPins.some(pin=>pin.private&&!pin.tokenId));
  const privateId=await p.evaluate(()=>App.state().vfxPins.find(pin=>pin.private&&!pin.tokenId).id);
  await p.locator('[data-vfx-fixed="'+privateId+'"]').waitFor();
  assert.equal(await q.evaluate(id=>App.state().vfxPins.some(pin=>pin.id===id),privateId),false);
  await pinMap(false,0,450,420);
  await q.waitForFunction(()=>App.state().vfxPins.some(pin=>!pin.tokenId));
  const mapId=await q.evaluate(()=>App.state().vfxPins.find(pin=>!pin.tokenId).id);
  await q.locator('[data-vfx-fixed="'+mapId+'"]').waitFor();

  await stop();await start();
  await Promise.all([p.reload(),q.reload()]);
  await q.locator('[data-vfx-fixed="'+mapId+'"]').waitFor();
  await q.locator('[data-vfx-fixed="'+tokenPin+'"]').waitFor();
  await p.locator('[data-vfx-fixed="'+privateId+'"]').waitFor();
  assert.equal(await q.evaluate(id=>App.state().vfxPins.some(pin=>pin.id===id),privateId),false);
  await p.evaluate(()=>App.act('curtain',{on:true}));
  await q.waitForFunction(()=>App.state().curtain===true&&App.state().vfxPins.length===0);
  await p.evaluate(()=>App.act('curtain',{on:false}));
  await q.locator('[data-vfx-fixed="'+mapId+'"]').waitFor();
  await openIfNeeded();
  await p.locator('[data-vfx-unpin="'+mapId+'"]').click();
  await q.locator('[data-vfx-fixed="'+mapId+'"]').waitFor({state:'detached'});
  await pinMap(false,15,445,428);
  await q.waitForFunction(()=>App.state().vfxPins.some(pin=>pin.expiresAt!==null));
  const timedId=await q.evaluate(()=>App.state().vfxPins.find(pin=>pin.expiresAt!==null).id);
  await q.locator('[data-vfx-fixed="'+timedId+'"]').waitFor();
  await q.locator('[data-vfx-fixed="'+timedId+'"]').waitFor({state:'detached',timeout:18000});
  await q.reload();await q.locator('#stage').waitFor();
  assert.equal(await q.evaluate(id=>App.state().vfxPins.some(pin=>pin.id===id),timedId),false);
  const campaign=await p.evaluate(()=>App.api('campaign.export',{}));
  assert.equal(campaign.campaign.vfxPins.length,2);
  await p.evaluate(()=>App.act('map.set',{image:'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22640%22%20height%3D%22480%22%3E%3C%2Fsvg%3E'}));
  await p.locator('[data-vfx-fixed="'+privateId+'"]').waitFor({state:'detached'});
  await q.locator('[data-vfx-fixed="'+tokenPin+'"]').waitFor();
  await p.evaluate(()=>App.act('token.remove',{id:'qa-pin-token'}));
  await q.locator('[data-vfx-fixed="'+tokenPin+'"]').waitFor({state:'detached'});
  console.log('PASS: map and token pin; role/curtain/secret filtering; reduced motion; follow; restart; manual remove; 15s expiry; campaign backup; scene & token cleanup.');
 }finally{await b.close();await stop();}
})().catch(async e=>{console.error(e);await stop();process.exitCode=1;});
