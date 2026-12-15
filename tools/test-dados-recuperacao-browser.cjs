/* Falhas de transporte simuladas apenas num servidor local de teste. */
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const origin=process.env.TEST_VTT||'http://127.0.0.1:18505';
assert.equal(new URL(origin).hostname,'127.0.0.1');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const p=await b.newPage({viewport:{width:1280,height:800},serviceWorkers:'block'});p.setDefaultTimeout(11000);
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));
  await p.addInitScript(()=>localStorage.setItem('fvtt:dice-playback','resultado'));
  const gm=await b.newPage({viewport:{width:1280,height:800},serviceWorkers:'block'});
  await gm.goto(origin);await gm.locator('[data-toggle=create]').click();
  await gm.locator('#form-create [name=player]').fill('Mestre');await gm.locator('#form-create [name=room]').fill('Mesa isolada');
  await gm.locator('#form-create [type=submit]').click();await gm.locator('#created-enter').waitFor();
  const code=await gm.locator('#created-code').textContent();
  await gm.locator('#created-enter').click();await gm.locator('#empty-grid').click();
  await p.goto(origin);await p.locator('[data-toggle=join]').click();
  await p.locator('#form-join [name=code]').fill(code);await p.locator('#form-join [name=player]').fill('QA recuperação');
  await p.locator('#form-join [type=submit]').click();await p.locator('#table').waitFor();
  await p.locator('#nav-dice').click();await p.locator('.dados-dado-btn[data-sides="20"]').click();
  let mode='no-confirmation', committed=null, attempts=0;
  await p.route('**/api/rooms/*/action',async r=>{
    if(r.request().method()!=='POST'||r.request().postDataJSON()?.type!=='roll')return r.continue();
    attempts++;
    if(mode==='no-confirmation'){await r.abort('failed');return;}
    if(mode==='lost-http'){
      const real=await r.fetch();committed=(await real.json()).roll;
      assert.equal(real.status(),200);
      await r.abort('failed');return;
    }
    await r.continue();
  });
  const count=()=>p.evaluate(()=>App.state()?.rolls?.length||0);
  await p.locator('.dados-rolar-btn').click();
  await p.waitForFunction(()=>document.querySelector('#toast')?.textContent.includes('Confira as rolagens recentes'));
  assert.equal(await count(),0);assert.equal(await p.locator('.dados-rolar-btn').isEnabled(),true);
  assert.equal(attempts,1,'não reenvia automaticamente');
  mode='lost-http';
  await p.locator('.dados-rolar-btn').click();
  await p.waitForFunction(()=>!/^[—…]$/.test(document.querySelector('.dados-total').textContent.trim()));
  assert.equal(await p.locator('.dados-total').textContent(),String(committed.total));
  assert.equal(await count(),1);
  assert.equal(attempts,2);
  // Cega: a recuperação por SSE utiliza somente o recibo do autor.
  await p.locator('.dados-modo-btn').click();await p.locator('.dados-modo-btn').click();
  await p.locator('.dados-rolar-btn').click();
  await p.waitForFunction(()=>document.querySelector('.dados-aviso').textContent.includes('Rolagem cega enviada'));
  assert.equal(committed.receipt,true);assert.equal('total' in committed,false);assert.equal('dice' in committed,false);
  assert.equal(await p.locator('.dados-total').textContent(),'—');
  assert.equal(await count(),2);
  await p.locator('.dados-modo-btn').click();
  mode='normal';
  await p.evaluate(()=>{FrontiersDadosMateriais.aura=function(){throw new Error('canvas testado com falha');};});
  await p.locator('.dados-expressao input').fill('1d12');
  await p.locator('.dados-expressao input').press('Enter');
  await p.waitForFunction(()=>App.state()?.rolls?.length===3);
  const latest=await p.evaluate(()=>App.state().rolls.at(-1).total);
  await p.waitForFunction(n=>document.querySelector('.dados-total')?.textContent===String(n),latest);
  assert.equal(await p.locator('.dados-rolar-btn').isEnabled(),true);
  await p.locator('.dados-skin-btn').click();
  await p.locator('[data-modo="mapa"]').click();
  await p.locator('.dados-rolar-btn').click();
  await p.waitForFunction(()=>App.state()?.rolls?.length===4);
  const mapTotal=await p.evaluate(()=>App.state().rolls.at(-1).total);
  await p.waitForFunction(n=>document.querySelector('.dados-mapa-registro strong')?.textContent===String(n),mapTotal);
  assert.deepEqual(errors,[]);
  console.log('PASS click destrava sem confirmação; resposta HTTP perdida recupera o mesmo total via SSE; cega fica sigilosa; fórmula funciona mesmo se o canvas falhar.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1);});
