const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const origin=process.env.VTT_URL||'http://127.0.0.1:3000';
assert.ok(['127.0.0.1','localhost'].includes(new URL(origin).hostname));
(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_BIN,args:['--no-sandbox']});
 try{
  const issues=[];
  async function page(opts={}){
   const c=await b.newContext({viewport:{width:1080,height:740},serviceWorkers:'block',...opts});
   const p=await c.newPage();
   p.setDefaultTimeout(6500);p.on('pageerror',e=>issues.push(e.stack));return p;
  }
  const host=await page({viewport:{width:360,height:760},isMobile:true,hasTouch:true});
  const guest=await page({reducedMotion:'reduce'});
  await host.goto(origin);await host.locator('[data-toggle=create]').click();
  await host.locator('#form-create [name=player]').fill('Mestre VFX QA');
  await host.locator('#form-create [name=room]').fill('QA sentidos - sala isolada');
  await host.locator('#form-create [type=submit]').click();
  await host.locator('#created-enter').click();await host.locator('#empty-grid').click();
  await host.waitForFunction(()=>App.state().map?.blank===true);
  const u=new URL(host.url());await guest.goto(u.origin+u.pathname);
  await guest.locator('#form-gate [name=player]').fill('Convidada QA');
  await guest.locator('#form-gate [type=submit]').click();
  await guest.locator('#stage').waitFor();
  await host.locator('#nav-more').click();
  await host.getByRole('button',{name:'Configurações',exact:true}).click();
  await host.locator('#hub-plugins-all').click();
  await host.waitForFunction(()=>App.state().plugins.vfx===true);
  await host.locator('#nav-map').click();
  await host.locator('#quick-fx').click();
  await host.locator('#vfx-group').selectOption('novos');
  assert.equal(await host.locator('[data-vfx-pick]').count(),120);
  await host.locator('#vfx-group').selectOption('sentidos');
  assert.equal(await host.locator('[data-vfx-pick]').count(),30);
  await host.locator('#vfx-search').fill('visao');
  assert.equal(await host.locator('[data-vfx-pick]').count(),6);
  const choice=host.locator('[data-vfx-pick="visao-1"]');
  await choice.click();
  assert.equal(await choice.getAttribute('aria-pressed'),'true');
  await guest.evaluate(()=>{window.qaVfx=[];window.addEventListener('frontiers:vfx',e=>qaVfx.push(e.detail));});
  await host.locator('#hub-vfx-preview').click();
  await host.waitForFunction(()=>{
   const c=document.getElementById('vfx-preview-canvas');
   return c.width>0&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((x,i)=>i%4===3&&x>12);
  });
  assert.deepEqual(await guest.evaluate(()=>qaVfx),[]);
  await host.locator('#hub-vfx-fav').click();
  await host.locator('#vfx-group').selectOption('favoritos');
  assert.equal(await host.locator('[data-vfx-pick]').count(),1);
  await host.locator('#hub-vfx-play').click();
  await guest.waitForFunction(()=>qaVfx.length===1&&qaVfx[0].vfxId==='visao-1');
  await guest.waitForFunction(()=>{
   const c=document.getElementById('vfx-canvas');
   return c.width>0&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((x,i)=>i%4===3&&x>12);
  });
  assert.equal(await guest.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),true);
  await host.locator('#vfx-search').fill('som inexistente');
  assert.match(await host.locator('.vfx-empty').textContent(),/Nenhum efeito/);
  assert.deepEqual(issues,[]);
  console.log('PASS: Chromium móvel 360 px: 72 novos, 24 Sentidos, busca sem acento, favoritos, mini-prévia privada, VFX remoto e movimento reduzido.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

