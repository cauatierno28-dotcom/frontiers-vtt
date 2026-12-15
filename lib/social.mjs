import {randomUUID} from 'node:crypto';
import {readScene} from '../public/js/estudio-cena.mjs';

const DAY=86400000,FORTNIGHT=14*DAY;
const badges={
 profile:['Identidade revelada','Personalize uma bio, símbolo ou cor.','✧'],
 table:['Primeira mesa','Vincule uma mesa ao perfil.','⬡'],
 session:['Começou a aventura','Participe de uma sessão registrada.','☾'],
 five:['Companhia veterana','Participe de cinco sessões registradas.','✦'],
 twenty:['Crônicas de longa data','Participe de vinte sessões registradas.','♜'],
 friend:['Laço de aventura','Aceite ou receba sua primeira amizade.','◆'],
 share:['Mão estendida','Tenha um convite de mesa ou VFX aceito.','✉'],
 collector:['Colecionador arcano','Reúna cinco efeitos na biblioteca pessoal.','⚡']
};
const array=v=>Array.isArray(v)?v:[];
const id=v=>typeof v==='string'&&/^[a-f0-9-]{36}$/i.test(v);
const finite=Number.isFinite;
const clean=(v,n)=>typeof v==='string'?v.slice(0,n):'';
const fail=(status,message)=>Object.assign(new Error(message),{status});
const isRecent=(r,now)=>r.at+FORTNIGHT>now;
const pair=(a,b)=>[a,b].sort().join(':');
const each=(rows,limit,prepare)=>array(rows).slice(0,limit).flatMap(r=>{try{const x=prepare(r);return x?[x]:[];}catch{return [];}});
export function loadSocial(raw,known,now=Date.now()){
 const owner=x=>id(x)&&known(x);
 const out={links:[],inbox:[],awards:[]};
 out.links=each(raw?.links,12000,r=>{
  if(!owner(r.from)||!owner(r.to)||r.from===r.to||!finite(r.at)||!['pending','friends','declined','blocked'].includes(r.kind))return;
  const blocks=array(r.blocks).filter(x=>x===r.from||x===r.to);
  if(r.kind==='pending'&&!isRecent(r,now)||r.kind==='declined'&&now-r.at>DAY||r.kind==='blocked'&&!blocks.length)return;
  return {from:r.from,to:r.to,at:r.at,kind:r.kind,...(r.kind==='blocked'?{blocks:[...new Set(blocks)]}:{})};
 });
 out.inbox=each(raw?.inbox,12000,r=>{
  if(!id(r.id)||!owner(r.from)||!owner(r.to)||r.from===r.to||!finite(r.at)||!isRecent(r,now)||!['pending','accepted','declined'].includes(r.status))return;
  const base={id:r.id,from:r.from,to:r.to,at:r.at,status:r.status,kind:r.kind};
  if(r.kind==='room'&&/^[A-Z0-9]{6}$/.test(r.code))return {...base,code:r.code,title:clean(r.title,80)};
  if(r.kind==='vfx'&&id(r.effectId))return {...base,effectId:r.effectId,title:clean(r.title,70),...(r.status==='pending'?{recipe:readScene(r.recipe)}:{})};
 });
 out.awards=each(raw?.awards,10000,row=>{
  if(!Array.isArray(row)||!owner(row[0]))return;
  return [row[0],Object.fromEntries(Object.entries(row[1]||{}).filter(([k,v])=>Object.hasOwn(badges,k)&&finite(v)))];
 });
 return out;
}
export function useSocial(state,deps){
 const {people,findUser,snapshot,room,personal,putPersonal,maxPersonal,now=Date.now}=deps;
 const deadline=deps.limits||new Map(),awards=new Map(state.awards);
 // Indexes rebuilt from bounded persisted records, never sent to the client.
 const links=new Map(state.links.map(x=>[pair(x.from,x.to),x]));
 const shares=new Map(state.inbox.map(x=>[x.id,x]));
 const person=(who)=>{
  const a=people(who);if(!a)return null;
  return {username:a.username,name:a.displayName,icon:a.profile?.icon||'✧',color:a.profile?.color||'violeta'};
 };
 const link=(a,b)=>links.get(pair(a,b));
 const related=(a,r)=>r.from===a||r.to===a;
 const other=(a,r)=>r.from===a?r.to:r.from;
 function award(a,key){const marks=awards.get(a)||{};if(!marks[key])awards.set(a,{...marks,[key]:now()});}
 function derived(a){
  const person=people(a),s=snapshot(a),own=personal(a),count=s.rooms.reduce((n,r)=>n+r.sessions,0);
  const hasFriend=[...links.values()].some(r=>related(a,r)&&r.kind==='friends');
  return {profile:!!(person.profile?.bio||person.profile?.icon&&person.profile.icon!=='✧'||person.profile?.color&&person.profile.color!=='violeta'),table:!!s.rooms.length,session:count>=1,five:count>=5,twenty:count>=20,friend:hasFriend,collector:own.length>=5};
 }
 function harvest(a){
  for(const [k,value] of Object.entries(derived(a)))if(value)award(a,k);
 }
 function stateOf(){
  const date=now();
  return {links:[...links.values()].filter(r=>r.kind!=='declined'||r.at+DAY>date).filter(r=>r.kind!=='pending'||isRecent(r,date)),
   inbox:[...shares.values()].filter(r=>isRecent(r,date)),awards:[...awards]};
 }
 function view(a){
  const when=now(),raw=derived(a), earned=awards.get(a)||{};
  const friends=[],incoming=[],outgoing=[],blocked=[];
  for(const r of links.values()){
   if(!related(a,r))continue;
   const p=person(other(a,r));if(!p)continue;
   if(r.kind==='friends')friends.push(p);
   else if(r.kind==='blocked'&&r.blocks.includes(a))blocked.push(p);
   else if(r.kind==='pending'&&isRecent(r,when))(r.to===a?incoming:outgoing).push(p);
  }
  const list=[...shares.values()].filter(r=>related(a,r)&&isRecent(r,when)).reverse().slice(0,100).map(r=>{
   const p=person(other(a,r));
   const res={id:r.id,by:p,direction:r.to===a?'in':'out',status:r.status,kind:r.kind,title:r.title,at:r.at,expiresAt:r.at+FORTNIGHT};
   if(r.kind==='room'&&r.to===a&&r.status==='accepted'&&room(r.code)?.canInvite(r.from,r.to))res.code=r.code;
   return res;
  });
  return {friends,incoming,outgoing,blocked,inbox:list,unread:incoming.length+list.filter(x=>x.direction==='in'&&x.status==='pending').length,
   awards:Object.entries(badges).map(([key,[name,text,icon]])=>({key,name,text,icon,earnedAt:earned[key]||null,earned:!!(earned[key]||raw[key])}))};
 }
 function rate(a){
  const time=now(),last=(deadline.get(a)||[]).filter(x=>time-x<60000);
  if(last.length>=12)throw fail(429,'Muitas ações seguidas. Aguarde um minuto.');
  deadline.set(a,[...last,time]);
 }
 function target(a,name){
  const who=findUser(String(name||'').trim().toLowerCase().replace(/^@/,''));
  if(!who||who.id===a)throw fail(404,'Não foi possível encontrar esse contato.');
  return who.id;
 }
 const capped=(a)=>[...links.values()].filter(x=>related(a,x)&&['friends','pending'].includes(x.kind)&& (x.kind==='friends'||isRecent(x,now()))).length>=100;
 function decide(a,action,v){
  const at=now(),body=v||{};
  if(action==='refresh'){harvest(a);return null;}
  if(action==='share.accept'||action==='share.decline'||action==='share.cancel'){
   const r=shares.get(body.id);
   if(!r||!isRecent(r,at)||r.status!=='pending'||(action==='share.cancel'?r.from!==a:r.to!==a))throw fail(404,'Compartilhamento indisponível.');
   if(action==='share.cancel'){shares.delete(r.id);return null;}
   const row={...r,status:action==='share.accept'?'accepted':'declined'};delete row.recipe;
   if(action==='share.accept'){
    if(link(a,r.from)?.kind!=='friends')throw fail(403,'Compartilhamento indisponível.');
    if(r.kind==='room'&&!room(r.code)?.canInvite(r.from,a))throw fail(409,'O convite não é mais válido.');
    if(r.kind==='vfx'){
     const old=personal(a);const dup=old.some(e=>e.id===r.effectId);
     if(!dup&&old.length>=maxPersonal)throw fail(409,'Libere espaço na sua biblioteca antes de aceitar.');
     if(!dup)putPersonal(a,[{id:r.effectId,recipe:readScene(r.recipe),createdAt:at,publishedAt:at},...old]);
    }
    award(r.from,'share');harvest(a);
   }
   shares.set(row.id,row);return r.kind==='room'&&action==='share.accept'?{code:r.code}:null;
  }
  if(!['friend.request','friend.accept','friend.decline','friend.cancel','friend.remove','block','unblock','share.room','share.vfx'].includes(action))throw fail(400,'Ação social inválida.');
  if(action==='friend.request'||action.startsWith('share.'))rate(a);
  const t=target(a,body.username),cur=link(a,t),pk=pair(a,t);
  if(action==='block'){
   if([...links.values()].filter(r=>r.kind==='blocked'&&r.blocks.includes(a)).length>=100&&!cur?.blocks?.includes(a))throw fail(409,'Limite de bloqueios atingido.');
   if(links.size>=12000&&!cur)throw fail(409,'Central social no limite.');
   links.set(pk,{from:a,to:t,kind:'blocked',at,blocks:[...new Set([...(cur?.blocks||[]),a])]});
   for(const r of shares.values())if(pair(r.from,r.to)===pk&&r.status==='pending')shares.delete(r.id);
   return null;
  }
  if(action==='unblock'){
   if(!cur?.blocks?.includes(a))return null;
   const blocks=cur.blocks.filter(x=>x!==a);
   if(blocks.length)links.set(pk,{...cur,blocks});else links.delete(pk);
   return null;
  }
  if(cur?.kind==='blocked')throw fail(404,'Contato indisponível.');
  if(action==='friend.request'){
   if(cur?.kind==='friends'||cur?.kind==='pending'&&isRecent(cur,at))throw fail(409,'Já existe uma amizade ou pedido pendente.');
   if(cur?.kind==='declined'&&cur.at+DAY>at)throw fail(409,'Não foi possível enviar outro pedido agora.');
   if(capped(a)||capped(t)||links.size>=12000&&!cur)throw fail(409,'Limite de contatos atingido.');
   links.set(pk,{from:a,to:t,kind:'pending',at});return null;
  }
  if(action==='friend.accept'||action==='friend.decline'){
   if(cur?.kind!=='pending'||cur.to!==a||!isRecent(cur,at))throw fail(404,'Pedido indisponível.');
   links.set(pk,{...cur,kind:action==='friend.accept'?'friends':'declined',at});
   if(action==='friend.accept'){award(a,'friend');award(t,'friend');}
   return null;
  }
  if(action==='friend.cancel'||action==='friend.remove'){
   if(action==='friend.cancel'&&!(cur?.kind==='pending'&&cur.from===a)||action==='friend.remove'&&cur?.kind!=='friends')throw fail(404,'Contato indisponível.');
   links.set(pk,{...cur,kind:'declined',at});
   for(const r of shares.values())if(pair(r.from,r.to)===pk&&r.status==='pending')shares.delete(r.id);
   return null;
  }
  if(cur?.kind!=='friends')throw fail(403,'Compartilhamento só entre amigos confirmados.');
  const active=[...shares.values()].filter(r=>isRecent(r,at)&&r.status==='pending');
  if(shares.size>=12000||active.filter(x=>x.from===a).length>=30||active.filter(x=>x.to===t).length>=50)throw fail(409,'Limite de compartilhamentos pendentes atingido.');
  const base={id:randomUUID(),from:a,to:t,at,status:'pending'};
  if(action==='share.room'){
   const item=room(body.code);
   if(!item?.canInvite(a,t))throw fail(403,'Só o mestre pode enviar um convite válido para essa mesa.');
   if(active.some(r=>r.from===a&&r.to===t&&r.code===item.code))throw fail(409,'Já existe um convite pendente pra essa mesa.');
   shares.set(base.id,{...base,kind:'room',code:item.code,title:item.title});
  }else{
   const item=personal(a).find(v=>v.id===body.effectId);
   if(!item)throw fail(404,'Efeito não encontrado na sua biblioteca.');
   if(personal(t).some(v=>v.id===item.id)||active.some(r=>r.from===a&&r.to===t&&r.effectId===item.id))throw fail(409,'Seu amigo já tem este efeito ou um envio está pendente.');
   shares.set(base.id,{...base,kind:'vfx',effectId:item.id,title:item.recipe.name,recipe:readScene(item.recipe)});
  }
  return null;
 }
 return {stateOf,view,decide};
}
