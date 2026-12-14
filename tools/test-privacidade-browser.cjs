// Exercita a revogação de ficha e token entre contextos independentes.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const origin=process.env.VTT_URL||'http://127.0.0.1:3000';
assert.ok(['127.0.0.1','localhost','[::1]'].includes(new URL(origin).hostname));
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,args:['--no-sandbox']});
 try{
 const m=await b.newPage(), j=await b.newPage();
 await m.goto(origin);await m.locator('[data-toggle=create]').click();
 await m.fill('#form-create [name=player]','Mestre QA');await m.locator('#form-create [type=submit]').click();
 await m.locator('#created-enter').click();await m.locator('#stage').waitFor();
 const u=new URL(m.url());await j.goto(u.origin+u.pathname);await j.fill('#form-gate [name=player]','Jogador QA');await j.locator('#form-gate [type=submit]').click();
 await j.locator('#stage').waitFor();
 const id=await m.evaluate(async()=>{
  const id=App.me().id;
  await App.api('sheet.save',{sheet:{nome:'Ficha QA',blocos:[{id:'texto',tipo:'texto',texto:'Nota de teste'}]}});
  await App.api('token.add',{id:'ficha-qa',name:'Token QA',ownerId:id,sheetId:id,x:790,y:475,hp:{max:30,current:27,visible:false}});
  return id;
 });
 await j.waitForFunction(id=>!!App.state().sheets[id],id);
 await j.getByRole('button',{name:'Token Token QA'}).dblclick();
 await j.getByText('Ficha de outro jogador — só leitura').waitFor();
 assert.equal(await j.evaluate(()=>App.state().tokens.find(t=>t.id==='ficha-qa').hp),undefined);
 await m.locator('#nav-sheet').click();await m.locator('[data-acao=privacidade]').click();
 await j.waitForFunction(id=>!App.state().sheets[id],id);
 await j.getByText('Ficha de outro jogador — só leitura').waitFor({state:'hidden'});
 await m.evaluate(()=>App.api('token.move',{id:'ficha-qa',layer:'secreta'}));
 await j.waitForFunction(()=>!App.state().tokens.some(t=>t.id==='ficha-qa'));
 await m.evaluate(()=>App.api('token.move',{id:'ficha-qa',layer:'tokens'}));
 await j.waitForFunction(()=>App.state().tokens.some(t=>t.id==='ficha-qa'));
 assert.ok(!(await j.evaluate(id=>App.state().sheets[id],id)));
 console.log('PASS: revogação ao vivo da ficha, PV ocultos e token removido/revelado para o convidado.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
