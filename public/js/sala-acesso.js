(function(){
'use strict';
const d=document, $=(s,parent=d)=>parent.querySelector(s), W=window.FrontiersWizard;
const words={
 profileGM:['Convite protegido. Volte à mesa e abra Mais → Ferramentas do mestre → Acesso e convites para compartilhar um convite válido.','Protected invite. Return to the table and open More → GM tools → Access and invites to share a valid invite.'],
 profilePlayer:['Convite protegido. Peça o link atual ao mestre.','Protected invite. Ask the GM for the current link.'],
 open:['Acesso e convites','Access and invites'], close:['Fechar','Close'],
 heading:['Gerenciar entrada da mesa','Manage table access'],
 invite:['Convite atual','Current invite'],
 privacy:['Só por convite','Unlisted by invite'],listed:['Listar publicamente','List publicly'],
 approve:['Aprovar','Approve'],deny:['Recusar','Decline'],
 gmApproval:['Exigir aprovação para novas entradas','Require approval for new arrivals'],
 gmNote:['Jogadores e espectadores só entram após autorização. Quem já tem lugar autenticado continua na mesa.','New players and spectators need approval. Existing verified seats stay in the table.'],
 pending:['Pedidos de entrada','Join requests'],none:['Nenhum pedido aguardando.','No pending requests.'],
 spectator:['espectador','spectator'],player:['jogador','player'],
 ready:['Configurações salvas.','Settings saved.'],saved:['Convite atualizado. Somente o novo link admite novas entradas.','Invite replaced. Only the new link admits newcomers.'],
 code:['Reativar entrada por código','Re-enable entry by code'], codeOn:['Entrada por código reativada.','Entry by code re-enabled.'],
 restoreConfirm:['Quem souber o código antigo poderá pedir para entrar novamente. Continuar?','Anyone who knows the old code can request entry again. Continue?'],
 rotate:['Gerar novo link','Generate a new link'],
 rotateConfirm:['O link anterior e os pedidos pendentes serão invalidados e a mesa sairá da lista pública. Quem já está na mesa continua. Gerar o novo link?','The old link and pending requests will be invalidated, and the table will become unlisted. Existing seats stay. Generate the new link?'],
 hours:['Validade do link','Link expires in'],regular:['O código atual continua válido.','The existing room code still works.'],
 validUntil:['O link atual vale até','The current link is valid until'],expiredInvite:['O link expirou. Gere outro para admitir novas pessoas.','This link expired. Generate another to admit newcomers.'],
 codeOff:['O código puro não admite novas entradas; compartilhe o link atual.','The room code alone does not admit newcomers; share the current link.'],
 unavailable:['Por segurança, o link protegido só é mostrado quando é gerado. Use o link que você já guardou ou gere outro se precisar.','For security, a protected link is shown only when generated. Use the link you already saved or generate a new one if needed.'],
 copy:['Copiar link','Copy link'],copied:['Link copiado.','Link copied.'],listedAck:['Confirmo a publicação do nome, tipo, sistema, descrição, tags, capa e link de entrada.','I confirm publishing the title, type, system, description, tags, cover and join link.'],
 details:['Detalhes da mesa','Table details'],name:['Nome da mesa','Table name'],system:['Sistema de RPG','RPG system'],
 customSys:['Sistema próprio','Custom system'],systemName:['Nome do sistema próprio','Custom system name'],
 kind:['Tipo','Type'],tags:['Tags, separadas por vírgula','Comma-separated tags'],description:['Descrição','Description'],
 seats:['Limite de jogadores (opcional)','Player limit (optional)'],cover:['Imagem de capa','Cover image'],
 removeCover:['Remover capa','Remove cover'],save:['Salvar alterações','Save changes'],
 pendingWait:['Aguardando autorização do mestre','Waiting for GM approval'],
 pendingNote:['Esta tela não tem acesso ao mapa, à ficha nem aos PDFs. A mesa abre quando o mestre aprovar.','This screen cannot access the map, sheets or PDFs. The table opens when the GM approves.'],
 trying:['Confirmando seu lugar…','Confirming your seat…'],cancel:['Cancelar pedido','Cancel request'],
 denied:['O pedido foi recusado.','The request was declined.'],expired:['O pedido venceu ou foi revogado. Peça um convite atualizado.','This request expired or was revoked. Ask for an updated invite.'],
 again:['Voltar ao convite','Back to invite'],network:['Sem resposta. Verificando novamente…','Not responding. Checking again…'],
 invalid:['Este convite não está mais válido. Peça o link atual ao mestre.','This invite no longer works. Ask the GM for the current link.'],
 full:['Há muitos pedidos de entrada aguardando. Tente mais tarde.','Too many join requests are pending. Try again later.'],
 tagError:['Use até quatro tags de 22 caracteres.','Use up to four tags of 22 characters each.'],
 masterError:['Abra a mesa no seu lugar autenticado para gerenciar convites.','Open the table using your verified GM seat to manage invites.'],
 loading:['Carregando…','Loading…'],saveError:['Não consegui aplicar a alteração.','Could not apply the change.'],
 waitResume:['Seu pedido não foi concluído. Volte ao convite e tente novamente.','Your request did not complete. Return to the invite and try again.']
};
const t=k=>words[k]?.[window.FrontiersIdioma.lang()==='en'?1:0]??k;
const e=(tag,text,attrs={})=>{const n=d.createElement(tag);if(text)n.textContent=text;for(const [a,v] of Object.entries(attrs))n.setAttribute(a,v);return n;};
const tr=(tag,key,attrs={})=>e(tag,t(key),{...attrs,'data-access-key':key});
const button=(key,cls='btn')=>tr('button',key,{type:'button',class:cls});
const note=(key)=>tr('p',key,{class:'muted'});
const panel=e('dialog',null,{id:'access-panel','aria-labelledby':'access-heading'});
const head=e('header');head.append(tr('h2','heading',{id:'access-heading'}));
const close=button('close');close.onclick=()=>panel.close();head.append(close);panel.append(head);
const info=e('p',null,{role:'status','aria-live':'polite',class:'access-status'});panel.append(info);
const body=e('div',null,{class:'access-panel-body'});body.hidden=true;panel.append(body);
const approvals=e('section',null,{class:'access-block'}), requests=e('ul',null,{id:'access-requests'});
approvals.append(tr('h3','pending'),requests);
const links=e('section',null,{class:'access-block'});links.append(tr('h3','invite'));
const context=e('p',null,{class:'muted',id:'access-invite-status'});const unavailable=note('unavailable');unavailable.hidden=true;links.append(context,unavailable);
const quick=e('div',null,{class:'access-actions'});
const duration=e('select',null,{id:'access-hours', 'aria-label':t('hours')});
const durationText=tr('span','hours');const expiryLabel=e('label');expiryLabel.append(durationText,duration);
const rotate=button('rotate','btn primary');rotate.id='access-rotate';
const enableCode=button('code');enableCode.id='access-code';
const copy=button('copy');copy.id='access-copy';
const newLink=e('input',null,{id:'access-link',readonly:'',type:'text','aria-label':t('invite')});
newLink.hidden=copy.hidden=true;quick.append(expiryLabel,rotate,enableCode);links.append(quick,newLink,copy);
const form=e('form',null,{id:'access-form',class:'access-block'});form.append(tr('h3','details'));
function input(name,type,attrs={}){return e('input',null,{type,name,...attrs});}
function field(key,n){const label=e('label');label.append(tr('span',key),n);return label;}
function select(name,values){const n=e('select',null,{name});for(const [v,s] of Object.entries(values))n.add(new Option(s,v));return n;}
const systemValues={open:'open',dnd5e:'D&D 5e',tormenta20:'Tormenta20',ordem:'Ordem Paranormal RPG',pathfinder2e:'Pathfinder 2e',custom:'custom'};
const kinds={campaign:'campaign',oneshot:'oneshot',minicampaign:'mini',test:'test',other:'other'};
const title=input('name','text',{required:'',maxlength:'80'}),system=select('system',systemValues),type=select('kind',kinds);
const custom=input('customSystem','text',{maxlength:'48'}),customField=field('systemName',custom);
const tags=input('tags','text',{maxlength:'92'}),desc=e('textarea',null,{name:'description',maxlength:'300',rows:'2'});
const seats=input('slots','number',{min:'1',max:'100',step:'1'});
const cover=input('cover','file',{accept:'image/png,image/jpeg,image/webp'});
const coverView=e('img',null,{alt:'',width:'640',height:'360'}),rmCover=button('removeCover');coverView.hidden=rmCover.hidden=true;
const listed=input('listed','checkbox'),approval=input('approval','checkbox'),consent=input('confirmListed','checkbox');
const confirmField=e('label',null,{class:'access-check'});confirmField.append(consent,tr('span','listedAck'));
const listedField=e('label',null,{class:'access-check'});listedField.append(listed,tr('span','listed'));
const approvalField=e('label',null,{class:'access-check'});approvalField.append(approval,tr('span','gmApproval'));
const grid=e('div',null,{class:'access-grid'});grid.append(field('name',title),field('system',system),customField,field('kind',type),field('tags',tags),field('seats',seats),field('description',desc),field('cover',cover));
const save=tr('button','save',{type:'submit',class:'btn primary'});
form.append(grid,coverView,rmCover,listedField,confirmField,approvalField,note('gmNote'),save);
body.append(approvals,links,form);d.body.append(panel);
const trigger=button('open');trigger.id='open-room-access';trigger.hidden=true;
$('#drawer-more .drawer-head')?.after(trigger);
trigger.onclick=open;
let snapshot=null,busy=false,preview,coverSeq=0,editing=false,editRoom=null,readSeq=0,pendingRead=false;
function announce(key,text=''){info.textContent=t(key)+(text?' '+text:'');}
function locale(){
 d.querySelectorAll('[data-access-key]').forEach(n=>{n.textContent=t(n.dataset.accessKey);});
 duration.setAttribute('aria-label',t('hours'));newLink.setAttribute('aria-label',t('invite'));
 const old=duration.value||'24';duration.replaceChildren();
 [1,6,24,72,168].forEach(n=>duration.add(new Option(n<24?n+' h':(n/24)+(window.FrontiersIdioma.lang()==='en'?(n===24?' day':' days'):(n===24?' dia':' dias')),n)));
 duration.value=old;
 for(const o of system.options)if(['open','custom'].includes(o.value))o.textContent=W.msg(o.value);
 for(const o of type.options)o.textContent=W.msg(kinds[o.value]);
 if(snapshot)paintStatus(snapshot);
}
function showCover(src){coverView.hidden=rmCover.hidden=!src;if(src)coverView.src=src;else coverView.removeAttribute('src');}
function syncForm(){
 const personal=system.value==='custom';customField.hidden=!personal;custom.disabled=!personal;custom.required=personal;
 const needs=listed.checked&&!snapshot?.room?.listed;confirmField.hidden=!needs;consent.required=needs;consent.disabled=!needs;
 listed.disabled=!!snapshot?.entry?.inviteOnly;
}
system.onchange=listed.onchange=syncForm;
cover.onchange=async()=>{
 const seq=++coverSeq;editing=!!cover.files.length;save.disabled=editing;
 if(!editing)return;
 try{const img=await W.readCover(cover.files[0]);if(seq!==coverSeq)return;preview=img;showCover(img);}
 catch{if(seq===coverSeq){cover.value='';announce('saveError',W.msg('coverError'));}}
 finally{if(seq===coverSeq){editing=false;save.disabled=busy;}}
};
rmCover.onclick=()=>{coverSeq++;editing=false;preview=null;cover.value='';showCover(null);save.disabled=busy;};
function fill(data){
 const v=data.room;title.value=v.name;system.value=v.setup.system;type.value=v.setup.kind;custom.value=v.setup.customSystem;
 tags.value=v.setup.tags.join(', ');desc.value=v.description;seats.value=v.slots??'';listed.checked=v.listed;approval.checked=data.entry.approval;consent.checked=false;
 preview=undefined;cover.value='';showCover(v.cover);syncForm();
}
function paintStatus(data){
 const s=data.entry;
 context.textContent=s.inviteOnly?(s.expiresAt>Date.now()?t('validUntil')+' '+new Date(s.expiresAt).toLocaleString(window.FrontiersIdioma.lang())+'. '+t('codeOff'):t('expiredInvite')):t('regular');
 enableCode.hidden=!s.inviteOnly;
 unavailable.hidden=!s.inviteOnly||!newLink.hidden;
 requests.replaceChildren();
 if(!data.pending.length){requests.append(tr('li','none'));return;}
 for(const item of data.pending){
  const line=e('li'),label=e('strong',item.name+' · '+t(item.spectator?'spectator':'player'));
  const yes=button('approve','btn primary'),no=button('deny');yes.onclick=()=>change('approve',{id:item.id},false);no.onclick=()=>change('deny',{id:item.id},false);
  line.append(label,yes,no);requests.append(line);
 }
}
function synced(data,doFill){
 snapshot={...snapshot,...data};if(doFill)fill(snapshot);paintStatus(snapshot);
}
async function open(){
 if(!App.isMaster())return;
 ++readSeq;editRoom=App.roomCode();body.hidden=true;preview=undefined;coverSeq++;
 newLink.hidden=copy.hidden=true;newLink.value='';
 if(!panel.open)panel.showModal();announce('loading');
 try{
   const data=await App.access('read');
   if(!panel.open||editRoom!==App.roomCode())return;
   synced(data,true);body.hidden=false;info.textContent='';
 }catch(err){announce('masterError');}
}
async function change(cmd,payload,refill=true){
 if(busy||editing||!panel.open||editRoom!==App.roomCode())return;
 busy=true;save.disabled=true;++readSeq;
 try{
   const data=await App.access(cmd,payload);
   if(!panel.open||editRoom!==App.roomCode())return;
   synced(data,refill);
   if(data.invite){
    newLink.value=location.origin+'/sala/'+App.roomCode()+'#i='+data.invite;
    newLink.hidden=copy.hidden=false;unavailable.hidden=true;announce('saved');
   }else if(cmd==='enableCode'){
    newLink.hidden=copy.hidden=true;newLink.value='';announce('codeOn');
   }else announce('ready');
 }catch(err){announce(err.data?.code==='access_seat'?'masterError':'saveError',err.message);}
 finally{busy=false;save.disabled=editing;}
}
form.onsubmit=ev=>{
 ev.preventDefault();
 const cleaned=tags.value.split(',').map(x=>x.trim()).filter(Boolean);
 if(cleaned.length>4||cleaned.some(x=>x.length>22)){announce('tagError');tags.focus();return;}
 const setup={system:system.value,kind:type.value,customSystem:custom.value,tags:cleaned};
 if(preview!==undefined)setup.cover=preview;
 change('save',{name:title.value,description:desc.value,slots:seats.value?Number(seats.value):null,
    listed:listed.checked,confirmListed:consent.checked,approval:approval.checked,setup});
};
rotate.onclick=()=>{if(confirm(t('rotateConfirm')))change('rotate',{hours:Number(duration.value),confirm:true});};
enableCode.onclick=()=>{if(confirm(t('restoreConfirm')))change('enableCode',{confirm:true});};
copy.onclick=()=>App.copyText(newLink.value,t('copied'));
App.onState(()=>{
 trigger.hidden=!App.isMaster();
 if(panel.open&&(!App.isMaster()||App.roomCode()!==editRoom))panel.close();
});
setInterval(async()=>{
 if(!panel.open||body.hidden||busy||pendingRead||d.hidden)return;
 pendingRead=true;const seq=++readSeq;
 try{
  const data=await App.access('read',{pendingOnly:true});
  if(seq===readSeq&&!busy&&panel.open&&App.roomCode()===editRoom)synced(data,false);
 }catch{/* Leave the form intact during a temporary disconnection. */}
 finally{pendingRead=false;}
},3200);

const wait=e('section',null,{id:'room-waiting','aria-labelledby':'wait-title'});
wait.hidden=true;const waitTitle=tr('h2','pendingWait',{id:'wait-title'});
const waitStatus=e('p',null,{role:'status','aria-live':'polite',id:'wait-status'});
const waitBack=button('cancel');waitBack.id='cancel-wait';
wait.append(waitTitle,note('pendingNote'),waitStatus,waitBack);
$('#form-gate')?.after(wait);
const storageKey='fvtt:waiting-invite';
let active=null,timer=null,ended=false;
function remember(data){try{if(data)sessionStorage.setItem(storageKey,JSON.stringify(data));else sessionStorage.removeItem(storageKey);}catch{}}
function leaveWait(){clearTimeout(timer);active=null;wait.hidden=true;}
function stopWait(key){
 clearTimeout(timer);remember(null);ended=true;waitStatus.textContent=t(key);
 waitBack.dataset.accessKey='again';waitBack.textContent=t('again');
}
async function poll(data){
 if(active!==data||ended)return;
 try{
  const result=await App.waitAccess(data.code,data.token,false);
  if(active!==data)return;
  if(result.status==='approved'){
    waitStatus.textContent=t('trying');
    try{
      await App.finishWaiting(data,()=>active===data);
      if(active===data){remember(null);leaveWait();}
      return;
    }catch(err){
      if(active!==data)return;
      if(err.status&&err.status<500&&!['wait_claiming','wait_pending'].includes(err.data?.code)){stopWait('waitResume');return;}
      waitStatus.textContent=t('network');
    }
  }else if(result.status==='pending')waitStatus.textContent=t('pendingWait');
  else {stopWait(result.status==='denied'?'denied':'expired');return;}
 }catch(err){
  if(active!==data)return;
  if(err.status===404){stopWait('expired');return;}
  waitStatus.textContent=t('network');
 }
 timer=setTimeout(()=>poll(data),1700);
}
function startWait(data){
 leaveWait();ended=false;active=data;remember(data);App.gateWaiting(data.code);
 wait.hidden=false;waitBack.dataset.accessKey='cancel';waitBack.textContent=t('cancel');
 waitStatus.textContent=t('pendingWait');waitBack.focus({preventScroll:true});void poll(data);
}
function resumeWait(code){
 if(active)return;
 try{const data=JSON.parse(sessionStorage.getItem(storageKey)||'null');if(data?.code===code&&/^[A-Za-z0-9_-]{32}$/.test(data.token))startWait(data);}catch{}
}
waitBack.onclick=()=>{
 const data=active;if(!data)return;
 const cancelled=ended;remember(null);leaveWait();App.resetWaiting(data.code);
 if(!cancelled)void App.waitAccess(data.code,data.token,true).catch(()=>{});
};
function joinError(err){
 const k={invite_invalid:'invalid',wait_full:'full',wait_expired:'expired',access_seat:'masterError'}[err?.data?.code];
 return k?t(k):'';
}
window.FrontiersAccess={startWait,resumeWait,leaveWait,joinError,protectedNotice:isGM=>t(isGM?'profileGM':'profilePlayer'),openOrExplain:()=>App.isMaster()?open():App.toast(t('profilePlayer'))};
locale();window.addEventListener('frontiers:language',locale);
const initial=location.pathname.match(/^\/sala\/([A-Z0-9]{6})$/i);
if(initial&&!$('#gate').hidden)resumeWait(initial[1].toUpperCase());
})();
