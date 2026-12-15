/* Suite de ponta a ponta: duas pessoas, servidor real local e API de vídeo simulada. */
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const origin=process.env.TEST_VTT||'http://127.0.0.1:18494';
assert.equal(new URL(origin).hostname,'127.0.0.1');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,args:['--no-sandbox']});
 const errors=[];let external=0;
 async function page(width,height){
  const p=await browser.newPage({viewport:{width,height},serviceWorkers:'block'});p.setDefaultTimeout(9000);
  p.on('pageerror',e=>errors.push(String(e)));
  await p.route('https://www.youtube.com/iframe_api',r=>{
   external++;
   return r.fulfill({contentType:'text/javascript',body:`window.YT={Player:class{
    constructor(slot,o){this.o=o;this.state=-1;this.dur=153;this.log=[];this.time=0;this.frame=document.createElement('iframe');slot.replaceWith(this.frame);window.mockYT=this;setTimeout(()=>o.events.onReady({target:this}),10);}
    getIframe(){return this.frame;} getDuration(){return this.dur;} getCurrentTime(){return this.time;} getVideoData(){return {video_id:this.id,title:'Faixa de teste '+this.id};} getPlayerState(){return this.state;}
    stateTo(s){this.state=s;queueMicrotask(()=>this.o.events.onStateChange({target:this,data:s}));}
    loadVideoById(v){this.id=v.videoId;this.position=v.startSeconds;this.time=v.startSeconds;this.log.push(['load',v]);this.stateTo(1);}
    cueVideoById(v){this.id=v.videoId;this.position=v.startSeconds;this.time=v.startSeconds;this.log.push(['cue',v]);this.stateTo(5);}
    seekTo(n){this.time=n;this.log.push(['seek',n]);} playVideo(){this.log.push(['play']);this.stateTo(1);} pauseVideo(){this.log.push(['pause']);this.stateTo(2);}
    destroy(){this.frame.remove();this.log.push(['destroy']);}
   }};window.onYouTubeIframeAPIReady();`});
  });return p;
 }
 const state=(p,fn,arg)=>p.waitForFunction(fn,arg);
 async function ready(p){
  await p.locator('#table').waitFor();
  try{if(await p.locator('#empty-grid').isVisible())await p.locator('#empty-grid').click({timeout:1500});}catch(_){}
  await p.locator('#trilha-toggle').click();
 }
 try{
  const gm=await page(1280,720), pl=await page(390,844);
  await gm.goto(origin);
  await gm.locator('[data-toggle=create]').click();
  await gm.locator('#form-create [name=player]').fill('Mestre da trilha');
  await gm.locator('#form-create [name=room]').fill('QA local da trilha');
  await gm.locator('#form-create [type=submit]').click();
  await gm.locator("#created-enter").waitFor();
  const code=await gm.locator('#created-code').textContent();
  await gm.locator('#created-enter').click();await ready(gm);
  await pl.goto(origin);await pl.locator('[data-toggle=join]').click();
  await pl.locator('#form-join [name=code]').fill(code);
  await pl.locator('#form-join [name=player]').fill('Jogador da trilha');
  await pl.locator('#form-join [type=submit]').click();await ready(pl);
  assert.equal(external,0);
  assert.equal(await pl.locator('#trilha-form').isVisible(),false);
  assert.equal(await pl.locator('.trilha-linha').isVisible(),false);
  const unauthorized=await pl.evaluate(async()=>{try{await App.api('trilha.control',{cmd:'add',id:'M7lc1UVf-VE',seq:0});return false;}catch(e){return /Só o mestre/.test(e.message);}});
  assert.equal(unauthorized,true);
  async function add(link){await gm.locator('#trilha-url').fill(link);await gm.locator('#trilha-form button').click();}
  await add('https://youtube.com.example.org/watch?v=M7lc1UVf-VE');
  assert.match(await gm.locator('#trilha-status').textContent(),/link HTTPS/);
  await add('https://youtu.be/M7lc1UVf-VE?t=90');
  await state(gm,()=>mockYT?.getPlayerState()===1);
  await state(pl,()=>App.state()?.trilha?.queue.length===1);
  assert.equal(external,1,'não acessa YouTube automaticamente para os jogadores');
  await pl.locator('#trilha-listen').click();
  await state(pl,()=>mockYT?.id==='M7lc1UVf-VE'&&mockYT.getPlayerState()===1);
  assert.ok(await pl.evaluate(()=>mockYT.position>=0&&mockYT.position<10));
  assert.ok(await pl.locator('#trilha-player').boundingBox().then(r=>r.width>=200&&r.height>=200));
  assert.ok(await pl.locator('#trilha-panel').boundingBox().then(r=>r.x>=0&&r.x+r.width<=390&&r.y+r.height<=844));
  await add('https://www.youtube.com/watch?v=aqz-KE-bpKQ');
  await state(pl,()=>App.state()?.trilha?.queue.length===2);
  await gm.locator('#trilha-forward').click();
  await state(pl,()=>mockYT?.time>=10);
  await gm.locator('#trilha-back').click();
  await state(pl,()=>mockYT?.time<4);
  await gm.locator('#trilha-play').click();
  await state(pl,()=>mockYT?.state===2);
  await gm.locator('#trilha-play').click();
  await state(pl,()=>mockYT?.state===1);
  await gm.locator('#trilha-next').click();
  await state(pl,()=>mockYT?.id==='aqz-KE-bpKQ');
  await gm.locator('#trilha-prev').click();
  await state(pl,()=>mockYT?.id==='M7lc1UVf-VE');
  await gm.locator('#trilha-loop').click();
  await state(pl,()=>App.state().trilha.loop===true);
  await gm.evaluate(()=>{mockYT.time=mockYT.dur;mockYT.stateTo(0);});
  await state(gm,()=>mockYT?.state===1&&mockYT.time<3);
  assert.equal(await pl.evaluate(()=>App.state().trilha.index),0);
  await gm.locator('#trilha-loop').click();
  await state(pl,()=>App.state().trilha.loop===false);
  await gm.evaluate(()=>mockYT.stateTo(0));
  await state(pl,()=>mockYT?.id==='aqz-KE-bpKQ');
  await pl.locator('#trilha-close').click();
  assert.ok(await pl.evaluate(()=>mockYT.log.some(x=>x[0]==='destroy')));
  assert.ok(await gm.evaluate(()=>mockYT.state===1));
  await gm.locator('#trilha-fila li').nth(0).getByRole('button',{name:'Remover faixa 1'}).click();
  await state(pl,()=>App.state().trilha.queue.length===1&&App.state().trilha.index===0);
  await pl.reload();await ready(pl);
  await state(pl,()=>App.state().trilha.queue[0]==='aqz-KE-bpKQ');
  assert.equal(await pl.evaluate(()=>typeof window.mockYT),'undefined','recarregar requer Ouvir novamente');
  await pl.locator('#trilha-listen').click();await state(pl,()=>mockYT?.id==='aqz-KE-bpKQ');
  await pl.evaluate(()=>mockYT.o.events.onError({data:150}));
  assert.match(await pl.locator('#trilha-status').textContent(),/não permite/);
  assert.deepEqual(errors,[]);
  if(process.env.TRILHA_PREVIEW)await gm.screenshot({path:process.env.TRILHA_PREVIEW});
  console.log('PASS trilha compartilhada: fila, permissões, replay, sincronização, pause, ±10s, próxima/anterior, loop, reconexão, erro de incorporação e saída local.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
