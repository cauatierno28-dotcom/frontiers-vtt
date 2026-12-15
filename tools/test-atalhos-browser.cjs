// Run against a local server only. Uses separate browser profiles for each role.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const url = process.env.TEST_VTT || 'http://127.0.0.1:18631';
assert.equal(new URL(url).hostname, '127.0.0.1');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_BIN, args: ['--no-sandbox'] });
  const errors = [];
  const page = async (n=1150) => {
    const p=await browser.newPage({viewport:{width:n,height:830},serviceWorkers:'block'});
    p.setDefaultTimeout(10000); p.on('pageerror',e=>errors.push(String(e)));
    return p;
  };
  const wait=(p,fn,arg)=>p.waitForFunction(fn,arg,{timeout:10000});
  const a=(p,type,payload={})=>p.evaluate(([t,d])=>App.api(t,d),[type,payload]);
  async function join(p,code,name,spectator=false) {
    await p.goto(url);
    await p.locator('[data-toggle=join]').click();
    await p.locator('#form-join [name=code]').fill(code);
    await p.locator('#form-join [name=player]').fill(name);
    if(spectator) await p.locator('#form-join [name=spectator]').check();
    await p.locator('#form-join button[type=submit]').click();
    await wait(p,()=>!!window.App?.state()?.you?.memberId);
  }
  const observe=async p=>p.evaluate(()=>{
    window.testVisual=[]; window.testDice=[];
    window.addEventListener('frontiers:vfx',e=>testVisual.push(e.detail));
    const original=Dados.receber;
    Dados.receber=(roll,...args)=>{testDice.push(roll);return original(roll,...args);};
  });
  try {
    const g=await page(), p=await page(390), s=await page();
    await g.goto(url);
    await g.locator('[data-toggle=create]').click();
    await g.locator('#form-create [name=player]').fill('Mestre QA');
    await g.locator('#form-create [name=room]').fill('Atalhos QA');
    await g.locator('#form-create button[type=submit]').click();
    await g.locator('#created-enter').waitFor();
    const code=(await g.locator('#created-code').textContent()).trim();
    await g.locator('#created-enter').click(); await g.locator('#empty-grid').click();
    await join(p,code,'Jogadora QA'); await join(s,code,'Espectador QA',true);
    const playerId=await p.evaluate(()=>App.memberId()), gmId=await g.evaluate(()=>App.memberId());
    await a(g,'plugin.set',{plugin:'abilities',on:true});await a(g,'plugin.set',{plugin:'vfx',on:true});
    await p.locator('#ability-hotbar').waitFor(); await g.locator('#ability-hotbar').waitFor();
    assert.equal(await s.locator('#ability-hotbar').isVisible(),false);
    await a(g,'token.add',{id:'ancora-jogadora',ownerId:playerId,name:'Lia QA',x:450,y:440});
    await a(g,'token.add',{id:'guarda-qa',name:'Guarda QA',x:660,y:440,hp:{current:20,max:20,visible:true}});
    await a(g,'token.add',{id:'ancora-secreta',ownerId:gmId,name:'Segredo QA',layer:'secreta',x:790,y:445});
    await wait(p,()=>App.state().tokens.some(t=>t.id==='guarda-qa'));
    const skill=async(p,name,targetMode,hpDelta)=> {
      const result=await a(p,'ability.add',{name,targetMode,vfxId:'visao-1',sides:6,ranges:[{min:1,max:6,label:'Efeito de teste',hpDelta}]});
      return result.abilities.find(h=>h.name===name).id;
    };
    const hit=await skill(p,'Toque de Fogo','um',-4);
    const aura=await skill(p,'Facho de Luz','nenhum',0);
    const secret=await skill(g,'Clarão do Mestre','nenhum',0);
    const unauthorized=await g.evaluate(async id=>{try{await App.api('ability.use',{abilityId:id,targetTokenId:'guarda-qa'});return 0;}catch(e){return e.status;}},hit);
    assert.equal(unauthorized,403);
    await p.getByRole('button',{name:'Configurar atalhos',exact:true}).click();
    await p.getByRole('combobox',{name:'Espaço 1',exact:true}).selectOption(hit);
    await p.getByRole('combobox',{name:'Espaço 2',exact:true}).selectOption(aura);
    await p.getByRole('button',{name:'Fechar configuração de atalhos'}).click();
    await p.reload(); await p.getByRole('button',{name:'Atalho 1: Toque de Fogo',exact:true}).waitFor();
    assert.equal(await p.getByRole('button',{name:'Atalho 2: Facho de Luz',exact:true}).isVisible(),true);
    const bounds=await p.locator('#ability-hotbar').boundingBox();
    assert.ok(bounds.x>=0 && bounds.x+bounds.width<=390, JSON.stringify(bounds));
    assert.equal(await g.getByRole('button',{name:'Atalho 1: Toque de Fogo',exact:true}).count(),0);
    await wait(p,()=>!!window.Dados?.receber); await wait(s,()=>!!window.Dados?.receber);
    await observe(p); await observe(s);
    let requests=0;
    p.on('request',r=>{ if (r.method()==='POST' && r.url().endsWith('/action') && r.postDataJSON()?.type==='ability.use') requests++; });
    await p.getByRole('button',{name:'Atalho 1: Toque de Fogo',exact:true}).click();
    await p.getByRole('status').filter({hasText:'Selecione um token'}).waitFor();
    assert.equal(requests,0);
    await p.locator('[aria-label^="Token Guarda QA"]').click();
    await p.getByRole('button',{name:'Atalho 1: Toque de Fogo',exact:true}).click();
    await wait(g,()=>App.state().abilityUses.some(u=>u.name==='Toque de Fogo'&&u.status==='pending'));
    await wait(p,()=>testVisual.length===1 && testDice.length===1);
    await wait(s,()=>testVisual.length===1 && testDice.length===1);
    const proposal=await g.evaluate(()=>App.state().abilityUses.find(u=>u.name==='Toque de Fogo'));
    assert.equal(proposal.targets[0].tokenId,'guarda-qa');
    assert.equal(await g.evaluate(()=>App.state().tokens.find(t=>t.id==='guarda-qa').hp.current),20);
    assert.equal(await p.locator('#drawer-more').isVisible(),false);
    assert.equal(requests,1);
    const state=await p.evaluate(id=>({
      dice:testDice.filter(r=>r.id===id).length,
      roll:App.state().rolls.filter(r=>r.id===id).length,
      officialChat:App.state().chat.filter(m=>m.roll?.id===id).length,
      visibleEffect:testVisual.filter(f=>f.tokenId==='guarda-qa').length
    }),proposal.rollId);
    assert.deepEqual(state,{dice:1,roll:1,officialChat:1,visibleEffect:1});
    await g.locator('#nav-more').click();
    await g.getByRole('button',{name:'Personagens',exact:true}).click();
    const card=g.locator('.macro-pending').filter({hasText:'Toque de Fogo'});
    await card.getByRole('button',{name:'Confirmar',exact:true}).click();
    await wait(p,()=>App.state().tokens.find(t=>t.id==='guarda-qa')?.hp?.current===16);
    await p.getByRole('button',{name:'Atalho 2: Facho de Luz',exact:true}).click();
    await wait(s,()=>testVisual.some(f=>f.tokenId==='ancora-jogadora'));
    const nd=await p.evaluate(()=>App.state().abilityUses.find(u=>u.name==='Facho de Luz'));
    assert.equal(nd.targets.length,0);
    await g.locator('[data-close-drawer]').filter({visible:true}).first().click();
    await g.getByRole('button',{name:'Configurar atalhos',exact:true}).click();
    await g.getByRole('combobox',{name:'Espaço 1',exact:true}).selectOption(secret);
    await g.getByRole('button',{name:'Fechar configuração de atalhos'}).click();
    await g.getByRole('button',{name:'Atalho 1: Clarão do Mestre',exact:true}).click();
    await wait(g,()=>App.state().abilityUses.some(u=>u.name==='Clarão do Mestre'));
    await wait(s,()=>testDice.length===3);
    assert.equal(await s.evaluate(()=>testVisual.length),2);
    assert.equal(await s.evaluate(()=>App.state().tokens.some(t=>t.id==='ancora-secreta')),false);
    assert.deepEqual(errors,[]);
    console.log('PASS mobile hotbar, configure/reload/role isolation, no target hint, official die/chat/VFX once, GM confirmation, safe no-target anchoring and privacy');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
