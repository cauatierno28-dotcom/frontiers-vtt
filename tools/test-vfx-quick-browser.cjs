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
  const p=await make({viewport:{width:360,height:820},isMobile:true,hasTouch:true}),q=await make({viewport:{width:390,height:820},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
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
  await q.evaluate(()=>{window.qaQuickVfx=0;window.addEventListener('frontiers:vfx',()=>window.qaQuickVfx++);});
  await p.locator('#quick-fx').click();
  await p.locator('#vfx-variant').selectOption('fogo-2');
  await p.locator('#hub-vfx-fav').click();
  const quick=p.locator('[data-vfx-fast="fogo-2"]');
  await quick.waitFor();
  await p.locator('#vfx-variant').selectOption('fogo-1');
  assert.equal(await quick.getAttribute('aria-pressed'),'false');
  await quick.focus();await p.keyboard.press('Enter');
  assert.equal(await p.locator('#vfx-variant').inputValue(),'fogo-2');
  assert.equal(await quick.getAttribute('aria-pressed'),'true');
  assert.equal(await q.evaluate(()=>window.qaQuickVfx),0,'favorite only selects, never casts');
  assert.equal(await q.evaluate(()=>localStorage.getItem('fvtt:vfx-favs')),null);
  console.log('PASS: 360px quick favorites, keyboard selection, preserved focus, no broadcast.');
 }finally{await b.close();await stop();}
})().catch(async e=>{console.error(e);await stop();process.exitCode=1;});
