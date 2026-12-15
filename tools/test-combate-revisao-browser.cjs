/* Mestre + dois jogadores numa mesa isolada; nenhum resultado forçado. */
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const origin=process.env.TEST_VTT||'http://127.0.0.1:18510';
assert.equal(new URL(origin).hostname,'127.0.0.1');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,args:['--no-sandbox']});
 const errors=[];
 async function page(){const p=await browser.newPage({viewport:{width:1280,height:820},serviceWorkers:'block'});p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(String(e)));return p;}
 const action=(p,type,payload)=>p.evaluate(([typ,data])=>App.api(typ,data),[type,payload]);
 async function settled(p,fn,arg){await p.waitForFunction(fn,arg);}
 async function hp(p,id,n){await settled(p,([token,total])=>App.state()?.tokens?.find(t=>t.id===token)?.hp?.current===total,[id,n]);}
 function join(p,code,name){return (async()=>{await p.goto(origin);await p.locator('[data-toggle=join]').click();await p.locator('#form-join [name=code]').fill(code);await p.locator('#form-join [name=player]').fill(name);await p.locator('#form-join [type=submit]').click();await p.locator('#table').waitFor();await settled(p,()=>!!App.state()?.you?.memberId);})();}
 try {
  const gm=await page(),p=await page(),privatePlayer=await page();
  await gm.goto(origin);await gm.locator('[data-toggle=create]').click();await gm.locator('#form-create [name=player]').fill('Mestre QA');
  await gm.locator('#form-create [name=room]').fill('Combate revisão QA');
  await gm.locator('#form-create [type=submit]').click();await gm.locator('#created-enter').waitFor();
  const code=await gm.locator('#created-code').textContent();await gm.locator('#created-enter').click();await gm.locator('#empty-grid').click();
  await join(p,code,'Atacante QA');await join(privatePlayer,code,'Dono da ficha QA');
  const owner=await privatePlayer.evaluate(()=>App.memberId());
  await action(gm,'plugin.set',{plugin:'combat',on:true});
  await action(gm,'plugin.set',{plugin:'history',on:true});
  await action(privatePlayer,'sheet.save',{sheet:{private:true,title:'Ficha secreta de teste',blocks:[{id:'private-vital',type:'bar',name:'Vida',value:40,current:40,max:40}]}});
  await action(gm,'token.add',{id:'alvo-visivel-v80',name:'Guardião QA',x:642,y:390,defense:-10,hp:{current:40,max:40,visible:true}});
  await action(gm,'token.add',{id:'alvo-oculto-v80',name:'Alvo com PV privado',x:780,y:480,defense:-10,hp:{current:40,max:40,visible:false},ownerId:owner});
  await hp(gm,'alvo-visivel-v80',40);
  await gm.locator('[aria-label^="Token Guardião QA"]').click();
  await gm.locator('#tt-hp').click();
  await gm.locator('#hp-fast-amount').fill('17');await gm.getByRole('button',{name:'Dano',exact:true}).click();
  await hp(gm,'alvo-visivel-v80',23);await hp(p,'alvo-visivel-v80',23);
  await gm.locator('#undo-btn').click();await hp(gm,'alvo-visivel-v80',40);
  await action(gm,'token.hp',{tokenId:'alvo-visivel-v80',current:38});
  await hp(gm,'alvo-visivel-v80',38);
  await gm.getByRole('button',{name:'Cura',exact:true}).click();await hp(gm,'alvo-visivel-v80',40);
  await action(gm,'token.hp',{tokenId:'alvo-visivel-v80',current:39});
  const stale=await gm.evaluate(async()=>{try{await App.api('token.hp',{tokenId:'alvo-visivel-v80',current:38,expected:{current:40,max:40,visible:true}});return 0;}catch(e){return e.status;}});
  assert.equal(stale,409);await hp(gm,'alvo-visivel-v80',39);
  const add=await action(p,'macro.add',{name:'Ataque QA',attack:'1d20+8',damage:'1d4+12',kind:'dano'});
  const id=add.macros.find(m=>m.name==='Ataque QA').id;
  const first=await action(p,'macro.use',{macroId:id,targetTokenIds:['alvo-visivel-v80','alvo-oculto-v80']});
  const use=first.macroUse;
  assert.ok(use.targets.every(t=>t.hit&&t.amount>=13&&t.amount<=16));
  await hp(gm,'alvo-visivel-v80',39);
  const denied=await p.evaluate(async u=>{try{await App.api('macro.confirm',{useId:u,adjustments:[]});return 0;}catch(e){return e.status;}},use.id);
  assert.equal(denied,403);
  const invalid=await gm.evaluate(async u=>{try{await App.api('macro.confirm',{useId:u,adjustments:[{tokenId:'alvo-visivel-v80',amount:5},{tokenId:'nao-e-um-alvo',amount:1}]});return 0;}catch(e){return e.status;}},use.id);
  assert.equal(invalid,400);await hp(gm,'alvo-visivel-v80',39);
  await gm.locator('#nav-initiative').click();
  const row=gm.locator('.macro-pending').filter({hasText:'Ataque QA'});await row.waitFor();
  await row.getByRole('spinbutton',{name:'Dano a aplicar em Guardião QA',exact:true}).fill('7');
  await row.getByRole('spinbutton',{name:'Dano a aplicar em Alvo com PV privado',exact:true}).fill('0');
  // Mudança de outro token redesenha o painel, sem apagar a revisão digitada.
  await action(gm,'token.hp',{tokenId:'alvo-oculto-v80',delta:-1});
  await hp(gm,'alvo-oculto-v80',39);
  assert.equal(await row.getByRole('spinbutton',{name:'Dano a aplicar em Guardião QA',exact:true}).getAttribute('value'),'7');
  await row.getByRole('button',{name:'Confirmar',exact:true}).click();
  await hp(gm,'alvo-visivel-v80',32);await hp(p,'alvo-visivel-v80',32);await hp(gm,'alvo-oculto-v80',39);
  const confirmed=await gm.evaluate(id=>App.state().macroUses.find(m=>m.id===id),use.id);
  assert.equal(confirmed.status,'confirmed');
  assert.equal(confirmed.targets[0].amount,use.targets[0].amount);
  assert.equal(confirmed.targets[0].reviewedAmount,7);assert.equal(confirmed.targets[1].appliedAmount,0);
  const replay=await gm.evaluate(async u=>{try{await App.api('macro.confirm',{useId:u});return 0;}catch(e){return e.status;}},use.id);
  assert.equal(replay,400);await hp(gm,'alvo-visivel-v80',32);
  const second=await action(p,'macro.use',{macroId:id,targetTokenIds:['alvo-oculto-v80']});
  await action(gm,'macro.confirm',{useId:second.macroUse.id,adjustments:[{tokenId:'alvo-oculto-v80',amount:2}]});
  await hp(gm,'alvo-oculto-v80',37);
  await settled(p,key=>App.state()?.macroUses.some(m=>m.id===key&&m.status==='confirmed'),second.macroUse.id);
  const privacy=await p.evaluate(([owner,use])=>{
   const st=App.state(),u=st.macroUses.find(m=>m.id===use);
   return {sheet:!!st.sheets[owner],hp:'hpAfter' in u.targets[0]||'appliedAmount' in u.targets[0],
    chat:st.chat.filter(m=>/Mestre confirmou Ataque QA/.test(m.text)).map(m=>m.text)};
  },[owner,second.macroUse.id]);
  assert.equal(privacy.sheet,false);assert.equal(privacy.hp,false);assert.ok(!privacy.chat.some(t=>/37\/40/.test(t)));
  assert.deepEqual(errors,[]);
  console.log('PASS dano/cura rápidos, desfazer com proteção, revisão de ataque pelo mestre, dado preservado, zero não altera, sem duplicação, privacidade e atualização entre abas.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
