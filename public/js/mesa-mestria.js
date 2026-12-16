/* An offer does not switch roles. The recipient must accept from their own
   actively connected seat. The server owns all authorization and persistence. */
(function(){
  'use strict';
  const d=document,$=s=>d.querySelector(s);
  const dict={
    open:['Transferir mestria','Transfer GM role'], close:['Fechar','Close'],
    heading:['Transferência de mestria','GM role transfer'],
    intro:['Ao aceitar, a outra pessoa vira mestre desta mesma mesa e você passa a jogador. Mapa, aliados e PDFs continuam em seus lugares. O PDF de ficha continua pertencendo ao dono original.','On acceptance, the other person becomes GM of this same table and you become a player. The map, participants and PDFs stay in place. Character-sheet PDFs keep their original owners.'],
    linked:['Os dois precisam estar conectados em lugares autenticados, com contas diferentes. Se não aparecer quem você espera, peçam para reabrir a mesa por Meu perfil.','Both people need to be connected in verified seats under different accounts. If someone is missing, ask them to reopen from My profile.'],
    choose:['Jogador que vai receber a mestria','Player to receive the GM role'],
    chooseEmpty:['Escolha um jogador autenticado','Choose a verified player'],
    none:['Nenhum jogador elegível conectado agora.','No eligible player is connected right now.'],
    propose:['Enviar proposta','Send offer'],cancel:['Cancelar proposta','Cancel offer'],decline:['Recusar proposta','Decline offer'],
    accept:['Aceitar a mestria','Accept GM role'],
    gmCheck:['Confirma enviar uma proposta? Se a outra pessoa aceitar, você deixará de ser mestre.','Send this offer? If the other person accepts, you will no longer be GM.'],
    targetCheck:['Confirma assumir a mestria desta mesa? A outra pessoa passará a jogador.','Become the GM of this table? The other person will become a player.'],
    incoming:['Proposta de mestria recebida','GM transfer offer received'],
    incomingFrom:['Proposta enviada por','Offer from'],outgoingTo:['Proposta enviada para','Offer sent to'],
    expires:['Expira em até 90 segundos.','Expires within 90 seconds.'],
    waiting:['Aguardando resposta…','Waiting for a response…'],
    accepted:['Você agora é mestre desta mesa. Para recuperar o lugar, volte pelo seu perfil.','You are now the GM of this table. To recover the seat, reopen it from your profile.'],
    replaced:['A mestria foi transferida. Você agora é jogador desta mesa.','The GM role was transferred. You are now a player at this table.'],
    done:['Proposta encerrada. Nenhum papel foi alterado.','Offer closed. No roles changed.'],
    changed:['A proposta não está mais disponível. Confiram se os dois ainda estão conectados.','The offer is no longer available. Make sure both people are connected.'],
    verify:['Reabra pelo seu perfil com a conta certa para confirmar seu lugar.','Reopen from your profile using the correct account to verify this seat.'],
    loading:['Verificando lugares…','Checking seats…'],
    retry:['Não consegui confirmar. A mesa não será reclassificada por esta tela.','Could not confirm. This screen will not change the table roles.'],
    signIn:['Abra o perfil, entre na conta e vincule este lugar à conta antes de transferir a mestria.','Open your profile, sign in and link this seat to your account before transferring the GM role.']
  };
  const T=k=>dict[k]?.[window.FrontiersIdioma.lang()==='en'?1:0]||k;
  function node(tag,text,attr={}){
    const n=d.createElement(tag);for(const [k,v] of Object.entries(attr))n.setAttribute(k,v);if(text)n.textContent=text;
    return n;
  }
  function tagged(tag,key,attr={}){return node(tag,T(key),{...attr,'data-gmx':key});}
  function button(key,attr={}){return tagged('button',key,{type:'button',class:'btn',...attr});}
  const trigger=button('open',{id:'gm-transfer-open'});trigger.hidden=true;
  $('#open-room-access')?.after(trigger);
  const alert=button('incoming',{id:'gm-transfer-notice',class:'btn primary'});alert.hidden=true;
  $('#table')?.append(alert);
  const panel=node('dialog',null,{id:'gm-transfer-panel','aria-labelledby':'gm-transfer-title'});
  const head=node('header'),close=button('close');
  head.append(tagged('h2','heading',{id:'gm-transfer-title'}),close);
  const status=node('p',null,{id:'gm-transfer-status',role:'status','aria-live':'polite'});
  const view=node('div',null,{id:'gm-transfer-view'});
  panel.append(head,status,view);d.body.append(panel);
  let room=null,snapshot=null,busy=false,checking=false,readSeq=0,lastRole=null,pendingStatus='';
  function feedback(key){pendingStatus=key;status.textContent=key?T(key):'';}
  function available(){return Boolean(App.account()&&App.state()&&room&&App.state().code===room);}
  function paint(){
    trigger.hidden=!App.state()||!App.isMaster();
    alert.hidden=!snapshot?.offer?.incoming||!available();
    if(!panel.open)return;
    view.replaceChildren(tagged('p','intro'));
    if(!available()){view.append(tagged('p','signIn'));return;}
    if(snapshot?.offer){
      const p=snapshot.offer;
      view.append(node('p',T(p.incoming?'incomingFrom':'outgoingTo')+' '+(p.incoming?p.from:p.to)),tagged('small','expires'));
      const bar=node('div',null,{class:'gm-transfer-actions'});
      if(p.incoming){
        const yes=button('accept',{id:'gm-transfer-accept',class:'btn primary'});yes.disabled=busy;
        yes.onclick=()=>{if(confirm(T('targetCheck')))void act('accept',{id:p.id,confirm:true});};
        bar.append(yes);
      }
      const no=button(p.incoming?'decline':'cancel',{id:'gm-transfer-cancel'});no.disabled=busy;
      no.onclick=()=>act('cancel',{id:p.id});bar.append(no);view.append(bar);return;
    }
    if(!App.isMaster())return;
    view.append(tagged('p','linked'));
    const row=node('label'),select=node('select',null,{id:'gm-transfer-target'});
    const prev=snapshot?.selectId||'';
    for(const c of [{id:'',name:T(snapshot?.candidates?.length?'chooseEmpty':'none')},...(snapshot?.candidates||[])])
      select.add(new Option(c.name,c.id));
    select.value=prev;row.append(tagged('span','choose'),select);view.append(row);
    const submit=button('propose',{id:'gm-transfer-send',class:'btn primary'});
    const ready=()=>{submit.disabled=busy||!select.value||!snapshot?.canPropose;};
    select.onchange=()=>{snapshot.selectId=select.value;ready();};ready();
    submit.onclick=()=>{if(select.value&&confirm(T('gmCheck')))void act('propose',{targetId:select.value,confirm:true});};
    view.append(submit);
  }
  function errKey(err){const k=err?.data?.code;return ['gm_transfer_seat','gm_authority'].includes(k)?'verify':
    ['gm_transfer_changed','gm_transfer_busy','gm_transfer_pending'].includes(k)?'changed':'retry';}
  async function read(force){
    if(!available()||busy||checking)return;
    checking=true;const selectedRoom=room,seq=++readSeq;
    if(force)feedback('loading');
    try{
      const v=await App.gmTransfer('read');
      if(room!==selectedRoom||seq!==readSeq)return;
      const newData=JSON.stringify([v.offer,v.canPropose,v.candidates])!==JSON.stringify([snapshot?.offer,snapshot?.canPropose,snapshot?.candidates]);
      snapshot={...v,selectId:snapshot?.selectId||''};
      if(force&&pendingStatus==='loading')feedback('');
      if(newData||force)paint();
    }catch(err){if(room===selectedRoom&&seq===readSeq&&panel.open&&force)feedback(errKey(err));}
    finally{checking=false;}
  }
  async function act(cmd,data){
    if(busy||!available())return;
    busy=true;++readSeq;const selectedRoom=room;paint();
    try{
      const v=await App.gmTransfer(cmd,data);
      if(room!==selectedRoom)return;
      if(v.accepted){snapshot=null;feedback('accepted');await App.refresh().catch(()=>{});}
      else {snapshot=v;feedback(cmd==='propose'?'waiting':'done');}
    }catch(err){if(room===selectedRoom){feedback(errKey(err));snapshot=null;}}
    finally{busy=false;paint();void read(false);}
  }
  function open(){
    if(!room)return;
    if(!panel.open)panel.showModal();
    feedback('');paint();void read(true);
  }
  close.onclick=()=>panel.close();trigger.onclick=open;alert.onclick=open;
  App.onState(state=>{
    const former=lastRole,changed=room!==state.code;
    if(changed){room=state.code;snapshot=null;++readSeq;if(panel.open)panel.close();}
    lastRole=state.you?.role;
    if(!changed&&!busy&&former==='mestre'&&lastRole==='jogador'){
      snapshot=null;
      if(panel.open)feedback('replaced');
      App.toast(T('replaced'));
    }
    if(!changed&&!busy&&former==='jogador'&&lastRole==='mestre'){
      if(panel.open)feedback('accepted');
      else App.toast(T('accepted'));
    }
    paint();
  });
  App.onAccount(()=>{if(!available()){snapshot=null;paint();}else void read(false);});
  setInterval(()=>{if(!d.hidden)void read(false);},3200);
  window.addEventListener('frontiers:language',()=>{
    for(const n of d.querySelectorAll('[data-gmx]'))n.textContent=T(n.dataset.gmx);
    if(pendingStatus)feedback(pendingStatus);paint();
  });
})();
