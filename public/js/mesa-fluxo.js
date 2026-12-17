/* Frontiers Master: local UX preferences, confirmed action status, and a shared session recap. */
(function(){
'use strict';
const app=window.App, $=(q,p=document)=>p.querySelector(q);
if(!app||!$('#table'))return;
const en=()=>document.documentElement.lang==='en';
const t=(p,e)=>en()?e:p;
const ui=(tag,txt,cl)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cl)n.className=cl;return n;};
const b=(txt,fn,cl='btn')=>{const n=ui('button',txt,cl);n.type='button';n.addEventListener('click',fn);return n;};
const storage={get(k){try{return localStorage.getItem(k);}catch{}},set(k,v){try{localStorage.setItem(k,v);}catch{}},remove(k){try{localStorage.removeItem(k);}catch{}}};
const top=$('#table-top'),sync=$('#sync-room'),utility=$('#drawer-more .table-utility');
const badge=ui('small','', 'fluxo-save-badge');badge.hidden=true;sync?.append(badge);
const group=ui('div',null,'fluxo-actions');utility?.after(group);
const recap=b('',()=>open('recap',recap)), access=b('',()=>open('access',access)), display=b('',()=>open('display',display));
const squad=b('',()=>open('squad',squad));squad.hidden=true;
const schedule=b('',()=>open('schedule',schedule));
group.append(recap,access,display,schedule,squad);
const dlg=ui('dialog',null,'fluxo-dialog');dlg.id='master-fluxo-dialog';dlg.setAttribute('aria-labelledby','master-fluxo-title');
const head=ui('header'),title=ui('h2');title.id='master-fluxo-title';
const close=b('×',()=>dlg.close(),'btn small');head.append(title,close);
const body=ui('div',null,'fluxo-content'),hint=ui('output',null,'fluxo-status');hint.setAttribute('aria-live','polite');
dlg.append(head,body,hint);document.body.append(dlg);
let mode='',focusFrom=null,draft=null,noteBase='',noteKey='',inSave=false,room='',roleKey='',savedAt=0,pending=0,failed=false;
let saveLine=null, lastTurn='', planBase=null, workingPlan=false, currentClue=null;
const controls=[
  ['map','Mapa','Map'],['sheet','Ficha','Sheet'],['dice','Dados','Dice'],
  ['initiative','Iniciativa','Initiative'],['chat','Chat','Chat'],['more','Mais','More']
];
const defaultKeys=Object.fromEntries(controls.map(([k],i)=>[k,String(i+1)]));
function readKeys(){
  const out={...defaultKeys};let stored;
  try{stored=JSON.parse(storage.get('fvtt:master-shortcuts')||'{}');}catch{}
  const taken=new Set();
  for(const [k] of controls){
    const value=stored?.[k]??defaultKeys[k];
    out[k]=typeof value==='string'&&/^[1-9]?$/.test(value)&&!taken.has(value)?value:'';
    if(out[k])taken.add(out[k]);
  }
  return out;
}
let keys=readKeys();
window.FrontiersDesk={shortcut:code=>/^Digit[1-9]$/.test(code)?
  controls.find(([k])=>keys[k]===code.slice(-1))?.[0]||null:null};
function keyLabels(){
  for(const [k] of controls){
    const nav=$('#nav-'+k);
    if(keys[k])nav?.setAttribute('aria-keyshortcuts','Alt+'+keys[k]);
    else nav?.removeAttribute('aria-keyshortcuts');
  }
  const row=$('#drawer-more .table-utility details p');
  if(row)row.textContent=controls.filter(([k])=>keys[k]).map(([k,a,b])=>'Alt + '+keys[k]+' '+t(a,b)).join(' · ')+
    (controls.some(([k])=>keys[k])?' · ':'')+t('Esc fecha os painéis.','Esc closes panels.');
}
function keysSettings(){
  const box=ui('details',null,'fluxo-key-settings'), sum=ui('summary',t('Personalizar atalhos Alt + número','Customize Alt + number shortcuts'));
  const grid=ui('div',null,'fluxo-key-grid'), sels={};
  for(const [k,a,b] of controls){
    const select=ui('select');select.setAttribute('aria-label',t(a,b));
    const off=ui('option',t('Desligado','Off'));off.value='';select.append(off);
    for(let i=1;i<=9;i++){const opt=ui('option','Alt + '+i);opt.value=String(i);select.append(opt);}
    sels[k]=select;select.value=keys[k];grid.append(label(t(a,b),select));
    select.addEventListener('change',()=>{
      const value=select.value, previous=keys[k];
      const other=value&&controls.find(([id])=>id!==k&&keys[id]===value)?.[0];
      if(other){keys[other]=previous;sels[other].value=previous;}
      keys[k]=value;storage.set('fvtt:master-shortcuts',JSON.stringify(keys));keyLabels();
    });
  }
  const reset=b(t('Voltar aos atalhos padrão','Reset shortcuts'),()=>{
    keys={...defaultKeys};storage.remove('fvtt:master-shortcuts');
    for(const [k] of controls)sels[k].value=keys[k];keyLabels();
  },'btn small');
  box.append(sum,grid,reset);return box;
}
function formatPlan(at){
  return new Intl.DateTimeFormat(en()?'en':'pt-BR',{dateStyle:'medium',timeStyle:'short'}).format(new Date(at));
}
function localInput(at){
  const date=new Date(at), pad=n=>String(n).padStart(2,'0');
  return date.getFullYear()+'-'+pad(date.getMonth()+1)+'-'+pad(date.getDate())+'T'+pad(date.getHours())+':'+pad(date.getMinutes());
}
function turnNotice(s) {
  const ini=s?.initiative;
  const k=ini?.turnId ? [s.code,s.you?.memberId,ini.round,ini.turnId].join(':') : '';
  const previous=lastTurn;
  lastTurn=k||'none:'+String(s?.code||'');
  if(!previous||!k||k===previous||storage.get('fvtt:master-turn-off')==='1'||
    s?.you?.role!=='jogador'||document.hidden||$('#table').hidden)return;
  if(ini.myTurn)app.toast(t('É o seu turno.','It’s your turn.'));
  else if(ini.myNextTurn)app.toast(t('Você é o próximo.','You’re up next.'));
}
function turnToggle(){
  const n=ui('input');n.type='checkbox';n.checked=storage.get('fvtt:master-turn-off')!=='1';
  n.addEventListener('change',()=>storage.set('fvtt:master-turn-off',n.checked?'0':'1'));
  return label(t('Avisar quando for meu turno ou quando eu for o próximo','Notify me on my turn or when I’m up next'),n);
}
function activate(){
  const code=app.roomCode();if(!code||$('#table').hidden)return;
  const member=app.memberId(),key=code+':'+member;
  if(key===roleKey)return;
  roleKey=key;room=code;pending=0;failed=false;lastTurn='';
  const previousSave=Number(storage.get('fvtt:last-save:'+key));
  savedAt=Number.isSafeInteger(previousSave)&&previousSave>0&&previousSave<=Date.now()?previousSave:0;
  if(dlg.open)dlg.close();
}
function paintSave(){
  activate();
  let offline=$('#conn-dot')?.classList.contains('off')||!navigator.onLine;
  let value=pending ? 'pending' : offline ? 'offline' : failed ? 'unknown' : savedAt ? 'saved' : '';
  const line=value==='pending'?t('Salvando…','Saving…'):value==='offline'?t('Sem conexão','Offline'):
    value==='unknown'?t('Envio não confirmado','Change unconfirmed'):value==='saved'?t('Salvo','Saved'):'';
  const when=savedAt?new Intl.DateTimeFormat(en()?'en':'pt-BR',{hour:'2-digit',minute:'2-digit'}).format(new Date(savedAt)):'';
  const long=line||t('Nenhuma alteração confirmada neste aparelho.','No changes confirmed on this device.');
  const extra=when?t('Último envio confirmado: ','Last confirmed change: ')+when:'';
  badge.hidden=!value;badge.textContent=value?line:'';
  if(value)badge.dataset.kind=value;else delete badge.dataset.kind;
  badge.title=[long,extra].filter(Boolean).join(' · ');
  if(saveLine)saveLine.textContent=badge.title;
}
window.addEventListener('frontiers:save-status',e=>{
  activate();const d=e.detail;if(!d||d.code!==room||d.member!==app.memberId()||$('#table').hidden)return;
  if(d.phase==='start')++pending;
  else {
    pending=Math.max(0,pending-1);
    if(d.phase==='saved'){savedAt=d.at||Date.now();storage.set('fvtt:last-save:'+roleKey,String(savedAt));failed=false;}
    else if(d.phase==='unconfirmed')failed=true;
  }
  paintSave();
});
window.addEventListener('online',paintSave);window.addEventListener('offline',paintSave);
const dot=$('#conn-dot');if(dot)new MutationObserver(paintSave).observe(dot,{attributes:true,attributeFilter:['class']});
function roomHistory(s){
  if(!s?.code||!s.you?.memberId)return;
  const info=JSON.stringify({code:s.code,name:String(s.name||'').slice(0,80),role:s.you.role,nextAt:s.nextSession?.at||null});
  if(storage.get('fvtt:resume-caption')!==info)storage.set('fvtt:resume-caption',info);
}
function paintResume(){
  let cap=$('#master-resume-caption'), resume=$('#resume-table');
  if(!resume||$('#home').hidden)return;
  if(!cap){cap=ui('span',null,'master-resume-caption');cap.id='master-resume-caption';resume.prepend(cap);}
  try{
    const c=JSON.parse(storage.get('fvtt:resume-caption')||'null');
    const code=storage.get('fvtt:last-table');
    if(c?.code!==code||!code||!storage.get('fvtt:'+code)||!c.name){cap.hidden=true;return;}
    const role=c.role==='mestre'?t('Mestre','GM'):c.role==='espectador'?t('Espectador','Spectator'):t('Jogador','Player');
    cap.textContent=c.name+' · '+role+(c.nextAt>Date.now()?' · '+t('Próxima: ','Next: ')+formatPlan(c.nextAt):'');cap.hidden=false;
  }catch{cap.hidden=true;}
}
const home=$('#home');
if(home)new MutationObserver(paintResume).observe(home,{attributes:true,attributeFilter:['hidden']});
$('#forget-table')?.addEventListener('click',()=>{storage.remove('fvtt:resume-caption');paintResume();});
let quickTitle=null;
function arrangeQuickTools(){
  if(!utility||!group.isConnected)return;
  const masterGroup=ui('div',null,'fluxo-actions fluxo-actions-master');
  for (const button of [squad]) masterGroup.append(button);
  utility.closest('.drawer').insertBefore(masterGroup,$('#more-scroll'));
  const tools=ui('details',null,'fluxo-quick');tools.open=storage.get('fvtt:master-tools-closed')!=='1';
  quickTitle=ui('summary',t('Ferramentas da mesa','Table tools'));
  group.before(tools);tools.append(quickTitle,group);
  for(const selector of ['#open-room-access','#gm-transfer-open','#prep-room-open','#prep-organizer-open','#atlas-open','.room-pdf-book','.room-pdf-master','.portable-backup-open']){
    const node=$('#drawer-more '+selector);if(node)(selector==='.room-pdf-book'?group:masterGroup).append(node);
  }
  tools.addEventListener('toggle',()=>storage.set('fvtt:master-tools-closed',tools.open?'0':'1'));
}
document.addEventListener('DOMContentLoaded',arrangeQuickTools,{once:true});
function captions(){
  if(quickTitle)quickTitle.textContent=t('Ferramentas da mesa','Table tools');
  recap.textContent=t('Resumo da sessão','Session recap');
  access.textContent=t('Quem pode ver?','Who can see?');
  display.textContent=t('Leitura e contraste','Text and contrast');
  squad.textContent=t('Grupo de criaturas','Creature group');
  schedule.textContent=t('Próxima sessão','Next session');keyLabels();
  close.setAttribute('aria-label',t('Fechar','Close'));
  paintResume();paintSave();
}
function open(m,from){
  const s=app.state();if(!s||$('#table').hidden)return;
  mode=m;focusFrom=from;draft=null;saveLine=null;hint.textContent='';
  if(m==='recap'){noteBase=s.journal?.summary?.text||'';noteKey=s.code+':'+s.you?.memberId;}
  if(m==='schedule')planBase=s.nextSession||null;
  render(s);if(!dlg.open)dlg.showModal();
}
function para(text){body.append(ui('p',text));}
function label(name,field){const n=ui('label');n.append(ui('span',name),field);return n;}
function sticky(id,cl){
  return label(id,(()=>{const n=ui('input');n.type='checkbox';n.checked=document.body.classList.contains(cl);
    n.addEventListener('change',()=>{document.body.classList.toggle(cl,n.checked);storage.set('fvtt:'+cl,n.checked?'1':'0');});return n;})());
}
['master-contrast','master-large-text','master-compact-player'].forEach(k=>document.body.classList.toggle(k,storage.get('fvtt:'+k)==='1'));
function render(s){
  const keepDraft=draft?.value;draft=null;body.replaceChildren();
  if(mode==='display'){
    title.textContent=t('Leitura e contraste','Text and contrast');
    para(t('Ajustes locais, sem mudar a interface dos outros jogadores.','Local preferences. They don’t change anyone else’s table.'));
    body.append(sticky(t('Contraste mais alto','Higher contrast'),'master-contrast'),
      sticky(t('Texto maior nos painéis','Larger panel text'),'master-large-text'),
      sticky(t('Topo compacto no celular (jogadores)','Compact mobile header (players)'),'master-compact-player'),
      turnToggle(),keysSettings());
    saveLine=ui('p','','fluxo-save-detail');body.append(saveLine);paintSave();return;
  }
  if(mode==='schedule'){
    title.textContent=t('Próxima sessão','Next session');
    const plan=s.nextSession;
    if(plan){
      para(plan.title+' · '+formatPlan(plan.at)+' · '+plan.duration+' min');
      const copy=b(t('Copiar data e horário','Copy date and time'),()=>app.copyText(plan.title+' — '+formatPlan(plan.at)+' · '+plan.duration+' min'));
      body.append(copy);
    }else para(t('Ainda sem sessão marcada.','No session scheduled yet.'));
    para(t('Horário mostrado no fuso deste aparelho. Não envia convites nem cria eventos na agenda.','Times use this device’s time zone. This does not send invitations or create calendar events.'));
    if(!app.isMaster())return;
    const form=ui('form'), titleInput=ui('input'), at=ui('input'), duration=ui('input');
    titleInput.type='text';titleInput.required=true;titleInput.maxLength=100;titleInput.value=planBase?.title||plan?.title||'';
    at.type='datetime-local';at.required=true;at.value=planBase?.at?localInput(planBase.at):'';
    duration.type='number';duration.min='15';duration.max='720';duration.required=true;duration.value=String(planBase?.duration||180);
    const confirm=ui('button',t('Salvar próxima sessão','Save next session'),'btn primary');confirm.type='submit';
    const clearPlan=b(t('Remover data da mesa','Remove table date'),()=>{if(window.confirm(t('Remover esta data da mesa?','Remove this date from the table?')))void submit(true);},'btn');
    const buttons=ui('div',null,'fluxo-buttons');buttons.append(confirm);if(plan)buttons.append(clearPlan);
    form.append(label(t('Título','Title'),titleInput),label(t('Data e horário local','Local date and time'),at),
      label(t('Duração em minutos','Duration in minutes'),duration),buttons);
    body.append(form);
    form.addEventListener('submit',e=>{e.preventDefault();void submit(false);});
    async function submit(clear){
      if(workingPlan||!dlg.open||!app.isMaster())return;
      const local=Date.parse(at.value);
      if(!clear&&(!Number.isFinite(local)||!titleInput.value.trim()||localInput(local)!==at.value)){
        hint.textContent=t('Confira o título, a data e o horário local.','Check the title, date and local time.');return;
      }
      const base={baseAt:planBase?.at??null,baseTitle:planBase?.title??'',baseDuration:planBase?.duration??null};
      workingPlan=true;confirm.disabled=true;clearPlan.disabled=true;
      try{
        const r=await app.api('master.session.plan',{...base,clear,at:local,duration:duration.valueAsNumber,title:titleInput.value.trim()});
        if(dlg.open&&mode==='schedule'){
          planBase=r.nextSession;render({...app.state(),nextSession:r.nextSession});
          hint.textContent=clear?t('Data removida.','Date removed.'):t('Próxima sessão salva.','Next session saved.');
        }
      }catch(e){hint.textContent=e?.status===409?t('A data mudou em outra tela. Feche e abra de novo para revisar.','The date changed elsewhere. Close and reopen to review.'):
        t('Não consegui confirmar o horário. Revise os dados e tente de novo.','I couldn’t confirm the date. Review it and retry.');}
      finally{workingPlan=false;confirm.disabled=false;clearPlan.disabled=false;}
    }
    return;
  }
  if(mode==='squad'){
    title.textContent=t('Grupo de criaturas','Creature group');
    if(!app.isMaster()){para(t('Só o mestre posiciona grupos.','Only the GM can place a group.'));return;}
    const models=Array.isArray(s.bestiary)?s.bestiary:[];
    if(!models.length||!window.Mesa?.placement){
      para(t('Ative o Bestiário e adicione uma criatura primeiro.','Enable the bestiary and add a creature first.'));return;
    }
    para(t('Posiciona o grupo em formação perto do centro da sua vista. Cada criatura tem PV próprios.',
      'Place the group in formation near the center of your view. Each creature has its own HP.'));
    const form=ui('form'), model=ui('select'), count=ui('input'), secret=ui('input');
    for(const item of models){const option=ui('option',item.name);option.value=item.id;model.append(option);}
    count.type='number';count.min='2';count.max='12';count.step='1';count.value='4';count.required=true;
    secret.type='checkbox';secret.checked=true;
    const submit=ui('button',t('Posicionar grupo','Place group'),'btn primary');submit.type='submit';
    form.append(label(t('Criatura','Creature'),model),label(t('Quantidade','Count'),count),
      label(t('Começar escondido dos jogadores','Start hidden from players'),secret),submit);
    form.addEventListener('submit',async e=>{
      e.preventDefault();if(submit.disabled||!dlg.open||!app.isMaster())return;
      submit.disabled=true;hint.textContent=t('Salvando…','Saving…');
      try{
        const result=await app.api('bestiary.spawnBatch',{id:model.value,count:count.valueAsNumber,secret:secret.checked,...window.Mesa.placement()});
        hint.textContent=result.added+' '+t('criaturas adicionadas.','creatures added.');
      }catch(e){hint.textContent=t('Não confirmei o grupo. Confira o mapa antes de tentar de novo.','Could not confirm the group. Check the map before retrying.');}
      finally{submit.disabled=false;}
    });
    body.append(form);return;
  }
  if(mode==='clue'){
    title.textContent=t('Revelar pista','Reveal clue');
    const clue=(s.handouts||[]).find(h=>h.id===currentClue);
    if(!app.isMaster()||!clue){para(t('Pista indisponível.','Clue unavailable.'));return;}
    para(clue.title||t('Pista sem título','Untitled clue'));
    para(t('Você escolhe novos destinatários. Quem já viu mantém o acesso.','Choose new recipients. Anyone who has seen it keeps access.'));
    const buttons=ui('div',null,'fluxo-buttons');
    const back=b(t('Voltar à visibilidade','Back to visibility'),()=>{mode='access';currentClue=null;hint.textContent='';render(app.state()||s);});
    if(clue.revealedTo==='todos'){para(t('Já revelada para a mesa toda.','Already revealed to the whole table.'));body.append(back);return;}
    const roster=(s.members||[]).filter(m=>m.role==='jogador');
    const picked=[];
    const list=ui('div',null,'fluxo-clue-recipients');
    const former=new Set(Array.isArray(clue.revealedTo)?clue.revealedTo:[]);
    for(const m of roster){
      const check=ui('input');check.type='checkbox';check.disabled=former.has(m.id);check.checked=check.disabled;
      list.append(label(m.name||t('Jogador','Player'),check));picked.push([m.id,check]);
    }
    const single=b(t('Revelar aos selecionados','Reveal to selected players'),()=>send(false),'btn primary');
    const all=b(t('Revelar à mesa toda','Reveal to the whole table'),()=>{
      if(window.confirm(t('Todos na mesa vão poder ver esta pista. Continuar?','Everyone at the table will see this clue. Continue?')))void send(true);
    });
    let busy=false;
    async function send(every){
      if(busy||!app.isMaster()||!dlg.open)return;
      const ids=picked.filter(([,n])=>n.checked&&!n.disabled).map(([id])=>id);
      if(!every&&!ids.length){hint.textContent=t('Escolha pelo menos um novo destinatário.','Choose at least one new recipient.');return;}
      busy=all.disabled=single.disabled=true;
      try{
        await app.api('master.clue.share',{id:clue.id,audience:every?'all':'selected',recipients:ids,confirmed:every});
        if(dlg.open&&mode==='clue'){mode='access';currentClue=null;render(app.state()||s);hint.textContent=t('Pista revelada.','Clue revealed.');}
      }catch(e){hint.textContent=t('Não confirmei a revelação. Veja a visibilidade antes de tentar outra vez.','Could not confirm the reveal. Check visibility before retrying.');}
      finally{busy=all.disabled=single.disabled=false;}
    }
    if(roster.length)body.append(list);else para(t('Nenhum jogador elegível nesta mesa.','No eligible players at this table.'));
    buttons.append(single,all,back);body.append(buttons);return;
  }
  if(mode==='access'){
    title.textContent=t('Quem pode ver?','Who can see?');
    const rows=[
      [t('Livro em PDF','Rulebook PDF'),t('Mestre e jogadores com lugar verificado na mesa. Não aparece no catálogo público.','The GM and verified players at this table. It isn’t listed publicly.')],
      [t('PDF da ficha','Sheet PDF'),t('Dono da ficha e mestre. Compartilhar a ficha editável não compartilha o PDF.','The sheet owner and GM. Sharing the editable sheet does not share its PDF.')],
      [t('Ficha editável','Editable sheet'),t('Se privada: dono e mestre. Se compartilhada: os participantes autorizados pela mesa.','If private: owner and GM. If shared: participants with table access.')],
      [t('Pistas e notas','Clues and notes'),t('Pistas: quem o mestre escolheu. Notas pessoais: só o autor. Resumo: a mesa toda.','Clues: selected recipients. Personal notes: their author only. Recap: the whole table.')],
      [t('Dados','Dice'),t('Pública: todos. Reservada: autor e mestre. Cega: resultado só pro mestre.','Public: everyone. Private: roller and GM. Blind: only the GM sees the result.')]
    ];
    const list=ui('dl');rows.forEach(([k,v])=>list.append(ui('dt',k),ui('dd',v)));body.append(list);
    if(app.isMaster()){
      const details=ui('details',null,'fluxo-audit'), title=ui('summary',t('Visibilidade das pistas desta mesa','Clue visibility in this table'));
      const items=ui('ul');details.append(title,items);
      const name=id=>(s.members||[]).find(m=>m.id===id)?.name||t('Lugar removido','Removed seat');
      for(const h of (s.handouts||[]).slice(0,100)){
        const target=h.revealedTo==='todos'?t('Mesa toda','Whole table'):Array.isArray(h.revealedTo)&&h.revealedTo.length?
          h.revealedTo.map(name).join(', '):t('Só mestre','GM only');
        const item=ui('li',(h.title||t('Sem título','Untitled'))+' · '+target);
        if(h.revealedTo!=='todos'){
          const action=b(t('Escolher destinatários','Choose recipients'),()=>{
            currentClue=h.id;mode='clue';hint.textContent='';render(app.state()||s);
          },'btn small');
          item.append(action);
        }
        items.append(item);
      }
      if(!items.childElementCount)items.append(ui('li',t('Nenhuma pista ainda.','No clues yet.')));
      body.append(details);
    }
    return;
  }
  if(mode!=='recap')return;
  title.textContent=t('Resumo da sessão','Session recap');
  const master=app.isMaster();
  para(t('Resumo compartilhado com quem participa da mesa. Não cole aqui notas pessoais.','This recap is shared with the table. Keep personal notes out of it.'));
  const summary=s.journal?.summary;
  if(!master){para(summary?.text||t('Ainda não há resumo da sessão.','There’s no session recap yet.'));return;}
  const form=ui('form');draft=ui('textarea');draft.maxLength=4000;draft.rows=7;draft.value=keepDraft??noteBase;
  const appendClues=b(t('Sugerir pistas públicas','Suggest public clues'),()=>{
    const live=app.state();
    const names=live?.curtain?[]:(live?.handouts||[]).filter(h=>h.revealedTo==='todos'&&typeof h.title==='string').map(h=>h.title.slice(0,160)).slice(0,15);
    if(!names.length){hint.textContent=t('Nenhuma pista pública disponível.','No public clues available.');return;}
    const line='\n\n'+t('Pistas públicas:','Public clues:')+'\n'+names.map(n=>'• '+n).join('\n');
    if(!draft.value.includes(line)){if(draft.value.length+line.length>4000){hint.textContent=t('Não há espaço pra incluir todas as pistas.','There isn’t room for all the clues.');return;}draft.value+=line;}
    draft.focus();
  });
  const buttons=ui('div',null,'fluxo-buttons');
  const save=ui('button',t('Salvar resumo','Save recap'),'btn primary');save.type='submit';save.disabled=inSave;
  if(summary?.updatedAt)para(t('Último resumo salvo: ','Last recap saved: ')+new Date(summary.updatedAt).toLocaleString(en()?'en':'pt-BR'));
  buttons.append(save,appendClues);
  form.append(label(t('O que aconteceu e o que vem a seguir?','What happened, and what’s next?'),draft),buttons);
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(inSave||!dlg.open||!app.isMaster())return;
    const text=draft.value,activeKey=noteKey;inSave=true;save.disabled=true;
    hint.textContent=t('Salvando…','Saving…');
    try{
      await app.api('master.recap.save',{text,baseText:noteBase});
      if(noteKey===activeKey&&mode==='recap'){noteBase=text.trim();hint.textContent=t('Resumo salvo.','Recap saved.');}
    }catch(err){
      if(noteKey===activeKey&&mode==='recap'){
        hint.textContent=err?.status===409?t('O resumo mudou em outra tela. Copie seu rascunho e reabra antes de tentar novamente.','The recap changed elsewhere. Copy your draft and reopen before retrying.'):
          t('Não consegui confirmar o resumo. Seu rascunho continua aqui.','Couldn’t confirm the recap. Your draft is still here.');
      }
    }finally{inSave=false;save.disabled=false;}
  });
  body.append(form);
}
dlg.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation();});
dlg.addEventListener('close',()=>{mode='';saveLine=null;draft=null;if(focusFrom?.isConnected)focusFrom.focus();focusFrom=null;});
window.addEventListener('frontiers:language',()=>{captions();if(dlg.open)render(app.state()||{});});
app.onState(s=>{activate();roomHistory(s);turnNotice(s);document.body.classList.toggle('master-at-player',s?.you?.role==='jogador');squad.hidden=!app.isMaster();if(dlg.open&&['recap','schedule'].includes(mode)&&!app.isMaster())render(s);});
captions();
})();
