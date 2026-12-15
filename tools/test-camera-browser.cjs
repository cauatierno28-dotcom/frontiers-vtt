const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const origin = process.env.VTT_URL || 'http://127.0.0.1:3000';
assert.ok(['127.0.0.1','localhost'].includes(new URL(origin).hostname));
async function camera(page) {
  return page.evaluate(() => {
    const el = document.querySelector('#stage'), world = document.querySelector('#world');
    const m = new DOMMatrix(getComputedStyle(world).transform), r = el.getBoundingClientRect();
    return { x: (r.width/2-m.e)/m.a, y:(r.height/2-m.f)/m.a,
      z:m.a/Math.min(r.width/world.offsetWidth,r.height/world.offsetHeight) };
  });
}
function close(a,b) { return Math.abs(a.x-b.x)<1 && Math.abs(a.y-b.y)<1 && Math.abs(a.z-b.z)<.01; }
async function settings(page) {
  await page.locator('#nav-more').click();
  await page.getByRole('button',{name:'Configurações',exact:true}).click();
}
(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_BIN,args:['--no-sandbox']});
  try {
    const host = await browser.newPage({viewport:{width:1366,height:768},serviceWorkers:'block'});
    const guest = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
    for(const p of [host,guest]) p.setDefaultTimeout(8000);
    await host.goto(origin); await host.locator('[data-toggle=create]').click();
    await host.locator('#form-create [name=player]').fill('Mestre câmera');
    await host.locator('#form-create [name=room]').fill('Câmera isolada');
    await host.locator('#form-create [type=submit]').click(); await host.locator('#created-enter').click();
    await host.locator('#empty-grid').click();
    await guest.goto(origin+new URL(host.url()).pathname);
    await guest.locator('#form-gate [name=player]').fill('Visitante');
    await guest.locator('#form-gate [type=submit]').click(); await guest.locator('#stage').waitFor();
    await host.locator('#zoom-in').click();
    await host.mouse.move(420,280); await host.mouse.down({button:'middle'});
    await host.mouse.move(570,360,{steps:8}); await host.mouse.up({button:'middle'});
    await settings(guest); await guest.locator('#hub-follow').click();
    await settings(host);
    const relay=guest.evaluate(()=>new Promise(resolve=>window.addEventListener('fvtt:camera',e=>resolve(e.detail.camera),{once:true})));
    await host.locator('#hub-share-camera').click();
    assert.equal(typeof (await relay).relativeZoom,'number','servidor envia centro e zoom relativos');
    await guest.waitForFunction(() => document.querySelector('#hub-follow')?.getAttribute('aria-pressed') === 'true');
    await guest.waitForFunction(() => new DOMMatrix(getComputedStyle(document.querySelector('#world')).transform).a > .25);
    const expected=await camera(host);
    for(let i=0;i<20&&!close(expected,await camera(guest));i++)await new Promise(resolve=>setTimeout(resolve,40));
    assert.ok(close(expected,await camera(guest)),'desktop e celular mostram o mesmo ponto com zoom proporcional');
    await guest.setViewportSize({width:812,height:390});
    for(let i=0;i<20&&!close(expected,await camera(guest));i++)await new Promise(resolve=>setTimeout(resolve,40));
    assert.ok(close(expected,await camera(guest)),'a câmera segue alinhada em paisagem');
    await guest.locator('#hub-follow').click();
    const parada=await camera(guest);
    const novo=guest.evaluate(()=>new Promise(resolve=>window.addEventListener('fvtt:camera',()=>resolve(true),{once:true})));
    await host.locator('#nav-map').click(); await host.locator('#zoom-out').click(); await novo;
    assert.ok(close(parada,await camera(guest)),'desativar o seguimento não move a câmera local');
    console.log('PASS câmera: mestre desktop, jogador celular retrato/paisagem, compartilhar e parar de seguir');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
