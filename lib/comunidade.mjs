import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';

const PAGE = 12, MAX = 300, MAX_BYTES = 512 * 1024;
const seed = [
 ['vigia','bestiary',18,12,'Vigia do Farol','O sino rachado toca antes que o vigia apareça. Ele protege a lanterna, não o tesouro.','Lighthouse Keeper','A cracked bell rings before the keeper appears. They guard the lantern, not the treasure.'],
 ['manto','bestiary',24,14,'Manto de Cinzas','Ao cair à metade da vida, deixa rastros de fuligem que denunciam os passos no escuro.','Ash Mantle','At half health it leaves trails of soot that give away its footsteps in the dark.'],
 ['farejador','bestiary',12,11,'Farejador de Sal','Prefere farejar comida ou moedas antigas a perseguir quem atravessa o sal grosso.','Salt Sniffer','It would rather sniff out food or old coins than cross a trail of coarse salt.'],
 ['farol','template',null,null,'Resgate no Farol Partido','Objetivo: recuperar a lanterna antes da maré subir.\nMapa: passarela, escada e câmara da lanterna.\nRelógio: quatro marcas; avance quando o grupo falhar ou demorar.\nSaída: consertar a ponte ou descer pela parede de pedra.','Rescue at the Broken Lighthouse','Goal: recover the lantern before the tide rises.\nMap: walkway, stairs and lantern room.\nClock: four marks; advance after a setback or a delay.\nEscape: fix the bridge or climb down the stone wall.'],
 ['corredor','template',null,null,'Emboscada no Corredor de Cristal','Prepare duas rotas, uma segura e outra curta.\nQuando o primeiro token cruzar o cristal, revele os inimigos na camada secreta.\nDê uma saída não violenta: apagar a luz ou negociar passagem.','Ambush in the Crystal Corridor','Prepare a safe route and a short route.\nWhen the first token crosses the crystal, reveal the enemies on the secret layer.\nOffer a nonviolent exit: dim the light or negotiate passage.'],
 ['vigilia','template',null,null,'Vigília da Floresta','Objetivo: escoltar uma testemunha até a clareira.\nPrepare uma pista verdadeira e outra enganosa.\nA cada turno, a névoa avança uma zona.\nA testemunha só coopera depois que os jogadores provam que conhecem o caminho.','Forest Vigil','Goal: guide a witness to the clearing.\nPrepare a true lead and a misleading one.\nEvery round, the fog advances one zone.\nThe witness cooperates once the party proves it knows the way.']
];
const identifier = /^[0-9a-f-]{36}$/i;
const langs = new Set(['pt-BR','en']);
const states = new Set(['pending','approved','rejected']);
function asText(s,max,min) {
 const text = typeof s==='string' ? s.normalize('NFC').trim() : '';
 if (text.length<min || text.length>max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e]|(?:https?:\/\/|www\.|@\w+\.\w+)/i.test(text)) return null;
 return text;
}
function content(x) {
 const title=asText(x?.title,72,3), description=asText(x?.description,650,12);
 if (!title || !description || !langs.has(x.language) || !['bestiary','template'].includes(x.kind)) return null;
 if (x.kind==='bestiary' && (!Number.isInteger(x.hpMax) || x.hpMax<1 || x.hpMax>9999 ||
     (x.defense!==null && (!Number.isInteger(x.defense) || x.defense< -99 || x.defense>999)))) return null;
 return {title,description,kind:x.kind,language:x.language,
   ...(x.kind==='bestiary'?{hpMax:x.hpMax,defense:x.defense}:{})};
}
function showcase(lang) {
 return seed.map(([key,kind,hpMax,defense,pt,ptText,en,enText])=>({id:'frontiers-'+key,kind,
   title:lang==='en'?en:pt,description:lang==='en'?enText:ptText,language:lang,
   source:'frontiers',...(kind==='bestiary'?{hpMax,defense}:{})}));
}
const searchKey = (str)=>str.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');
class CatalogError extends Error {
 constructor(status,code){super(code);this.status=status;this.code=code;}
}
const fail=(status,code)=>{throw new CatalogError(status,code);};
const published=({id,title,description,kind,language,hpMax,defense})=>({id,title,description,kind,language,source:'community',...(kind==='bestiary'?{hpMax,defense}:{})});

export function createCommunity(dir,{reviewers=''}={}) {
 const file=path.join(dir,'frontiers-community-v1.json');
 const mods=new Set(String(reviewers).split(',').map(s=>s.trim()).filter(s=>/^[A-Za-z0-9_-]{8,96}$/.test(s)));
 let db=null,init,queue=Promise.resolve();
 const events=new Map();
 let lastClean=0;
 function budget(accountId) {
  const now=Date.now(), old=(events.get(accountId)||[]).filter(time=>now-time<10*60000);
  if(now-lastClean>30000){lastClean=now;for(const [key,v] of events) if(now-v.at(-1)>10*60000)events.delete(key);}
  if(old.length>=12 || (!events.has(accountId)&&events.size>=2000)) fail(429,'community_slow_down');
  old.push(now);events.set(accountId,old);
 }
 async function read() {
  try {
   const stat=await fs.stat(file);
   if(!stat.isFile()||stat.size>MAX_BYTES) throw Error();
   const data=JSON.parse(await fs.readFile(file,'utf8'));
   if(data?.version!==1 || !Array.isArray(data.entries) || data.entries.length>MAX) throw Error();
   const seen=new Set();
   db=data.entries.map(row=>{
    const c=content(row);
    if(!c || !identifier.test(row.id) || seen.has(row.id) ||
      !/^[A-Za-z0-9_-]{8,96}$/.test(row.owner) || !states.has(row.status)) throw Error();
    seen.add(row.id);
    return {...c,id:row.id,owner:row.owner,status:row.status};
   });
  }catch(e){if(e.code==='ENOENT')db=[];else fail(503,'community_storage');}
 }
 async function write(next) {
  const tmp=file+'.'+randomUUID()+'.tmp';
  let h;
  try {
   const bytes=JSON.stringify({version:1,entries:next});
   if(Buffer.byteLength(bytes)>MAX_BYTES)fail(409,'community_full');
   await fs.mkdir(dir,{recursive:true});
   h=await fs.open(tmp,'wx',0o600);await h.writeFile(bytes);await h.sync();await h.close();h=null;
   await fs.rename(tmp,file);db=next;
  }catch(e){ if(e instanceof CatalogError)throw e;fail(503,'community_storage'); }
  finally{ try{await h?.close();}catch{} try{await fs.unlink(tmp);}catch{} }
 }
 function serial(run){const task=queue.then(run);queue=task.catch(()=>{});return task;}
 const isMod=({id}={})=>mods.has(id);
 async function handle({operation,method,account,query,readBody}) {
  if(operation==='catalog' && method==='GET'){
   const lang=query.get('lang')==='en'?'en':'pt-BR',kind=query.get('kind');
   const phrase=searchKey(String(query.get('q')||'').slice(0,80)).trim();
   const page=Math.min(30,Math.max(1,Math.trunc(Number(query.get('page')))||1));
   let entries=showcase(lang),degraded=false;
   try{await(init??=read());entries.push(...db.filter(x=>x.status==='approved').map(published));}
   catch{degraded=true;}
   const filtered=entries.filter(x=>(!kind||x.kind===kind)&&(!phrase||searchKey(x.title+' '+x.description).includes(phrase)));
   return {items:filtered.slice((page-1)*PAGE,page*PAGE),page,hasNext:filtered.length>page*PAGE,degraded};
  }
  if(!account)fail(401,'community_login');
  await(init??=read());
  if(operation==='mine' && method==='GET'){
   return {items:db.filter(x=>x.owner===account.id).map(x=>({...published(x),status:x.status})),
     canReview:isMod(account),submissionEnabled:mods.size>0};
  }
  if(operation==='review' && method==='GET'){
   if(!isMod(account))fail(403,'community_forbidden');
   const page=Math.min(30,Math.max(1,Math.trunc(Number(query.get('page')))||1));
   const waiting=db.filter(x=>x.owner!==account.id &&
     (query.get('status')==='approved'?x.status==='approved':x.status==='pending'));
   return {items:waiting.slice((page-1)*PAGE,page*PAGE).map(x=>({...published(x),status:x.status})),
     page,hasNext:waiting.length>page*PAGE};
  }
  if(operation==='submit' && method==='POST'){
   if(!mods.size)fail(503,'community_submissions_paused');
   budget(account.id);
   const body=await readBody(), c=content(body);
   if(!c || body.consent!==true)fail(400,'community_invalid');
   return serial(async()=>{
    if(db.length>=MAX)fail(409,'community_full');
    if(db.filter(x=>x.owner===account.id).length>=8)fail(409,'community_limit');
    const row={...c,id:randomUUID(),owner:account.id,status:'pending'};
    await write([...db,row]);
    return {item:{...published(row),status:'pending'}};
   });
  }
  if((operation==='withdraw' || operation==='review') && method==='POST'){
   if(operation==='review'&&!isMod(account))fail(403,'community_forbidden');
   budget(account.id);
   const {id,decision}=await readBody();
   if(typeof id!=='string'||!identifier.test(id))fail(400,'community_invalid');
   return serial(async()=>{
    const row=db.find(x=>x.id===id);
    if(!row|| (operation==='withdraw' ? row.owner!==account.id : row.owner===account.id))fail(404,'community_not_found');
    if(operation==='withdraw'){
     await write(db.filter(x=>x.id!==id));return {};
    }
    if((row.status!=='pending'||!['approved','rejected'].includes(decision)) &&
       !(row.status==='approved'&&decision==='rejected')) fail(409,'community_already_reviewed');
    await write(db.map(x=>x.id===id?{...x,status:decision}:x));return {};
   });
  }
  fail(404,'community_not_found');
 }
 return {handle};
}
