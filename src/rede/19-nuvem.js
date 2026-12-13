/* ============================================================
   NUVEM (Frente 2) — ponte com o servidor próprio.
   Se a página foi servida pelo servidor do projeto, a sala vive
   na nuvem: autoridade de dados, cortina e campanha no servidor,
   entrada por código + nome (mestre com a chave da sala).
   Sem servidor (arquivo local, hospedagem só estática), nada
   muda: o modo aparelho-do-mestre continua como estava.

   Frente 12 (servidor/sigilo):
   - o mestre APLICA os eventos confirmados do grupo (chat, peças,
     portas) em vez de ignorá-los e depois salvar uma cópia velha
     por cima das mensagens;
   - todo salvamento manda baseRevision; se o servidor fundiu
     mensagens preservadas, elas entram na tela do mestre;
   - histórico/total recente são por pessoa: rolagem reservada/
     cega que o servidor não confirmou para mim some da cópia
     local (falha fechada), e a bandeja não viaja no estado;
   - papel vem da sessão confirmada (view.role / evento.role),
     nunca do estado compartilhado;
   - status de salvamento exposto p/ a UI: local | sincronizando
     | confirmado | erro, com revisão confirmada e nova tentativa.
   ============================================================ */
var CLOUD={on:false,code:'',token:'',role:'',es:null,saveTimer:null,stateRevision:0,
  confirmedRevision:0,rollsRevision:0,syncState:'local',syncError:'',syncRetryTimer:null,
  joining:false,public:null};
function cloudKey(code){return 'frontiers-nuvem-'+code}
function cloudStore(code){try{return JSON.parse(localStorage.getItem(cloudKey(code))||'null')}catch(e){return null}}
function cloudSaveStore(code,data){try{localStorage.setItem(cloudKey(code),JSON.stringify(data))}catch(e){}}
function cloudSetSync(state,error){
  CLOUD.syncState=state;CLOUD.syncError=error||'';
  try{window.dispatchEvent(new CustomEvent('frontiers-cloud-sync',{detail:cloudStatus()}))}catch(e){}
  if(typeof renderNetBits==='function')renderNetBits();
}
/* contrato p/ a UI distinguir cópia local de versão confirmada */
function cloudStatus(){
  return{on:CLOUD.on,code:CLOUD.code,role:CLOUD.role,syncState:CLOUD.syncState,
    syncError:CLOUD.syncError,stateRevision:CLOUD.stateRevision,
    confirmedRevision:CLOUD.confirmedRevision,rollsRevision:CLOUD.rollsRevision};
}
window.__frontiersCloudStatus=cloudStatus;
async function cloudApi(method,path,body){
  var r=await fetch(path,{method:method,headers:Object.assign({'Content-Type':'application/json'},CLOUD.token?{Authorization:'Bearer '+CLOUD.token}:{},(typeof ACCOUNT!=='undefined'&&ACCOUNT.token)?{'X-Account-Token':ACCOUNT.token}:{}),body:body?JSON.stringify(body):undefined});
  var data=null;try{data=await r.json()}catch(e){}
  if(!r.ok){var err=new Error((data&&data.error)||('servidor respondeu '+r.status));
    err.status=r.status;err.retryable=!!(data&&data.retryable);throw err}
  return data;
}
async function cloudDetect(){
  if(location.protocol!=='http:'&&location.protocol!=='https:')return false;
  try{var r=await fetch('/api/health');var d=await r.json();return !!(d&&d.ok)}catch(e){return false}
}
/* histórico por pessoa, falha fechada: o servidor manda as
   rolagens que EU posso ver; qualquer reservada/cega local que
   não esteja nessa lista (ex.: vazamento antigo salvo no
   aparelho) é descartada, e o total recente segue a mesma regra. */
function cloudMergeRolls(serverRolls){
  var visible=Array.isArray(serverRolls)?serverRolls:[];
  var byId={};visible.forEach(function(r){if(r&&r.id)byId[r.id]=r});
  var kept=(S.rolls||[]).filter(function(r){
    if(!r||byId[r.id])return false; /* substituída pela versão do servidor */
    if(!r.audience||r.audience==='publica')return true;
    if(CLOUD.role==='mestre')return true; /* mestre vê as próprias cópias */
    /* reservada minha fica; cega/reservada de outro sem confirmação sai */
    return r.audience==='reservada'&&typeof ME!=='undefined'&&r.authorId===ME.playerId;
  });
  S.rolls=kept.concat(visible).sort(function(a,b){return (a.at||0)-(b.at||0)}).slice(-300);
  if(S.lastReceipt&&S.lastReceipt.audience&&S.lastReceipt.audience!=='publica'&&CLOUD.role!=='mestre'&&!byId[S.lastReceipt.id]){
    S.lastReceipt=visible.length?visible[visible.length-1]:null;
  }
}
function cloudMergeLog(remoteLog){
  /* chat confirmado entra no núcleo do mestre sem apagar o local */
  if(!Array.isArray(remoteLog)||!remoteLog.length)return 0;
  var core=(window.__frontiersCore&&window.__frontiersCore.exportState())||null;
  if(!core)return 0;
  if(!Array.isArray(core.log))core.log=[];
  var have={};core.log.forEach(function(m){if(m&&m.id)have[m.id]=true});
  var added=0;
  remoteLog.forEach(function(m){if(m&&m.id&&!have[m.id]){core.log.push(m);have[m.id]=true;added++}});
  if(added){
    core.log.sort(function(a,b){return (a.at||0)-(b.at||0)});
    core.log=core.log.slice(-400);
    if(typeof corePersist==='function')corePersist();
    if(typeof coreRender==='function')coreRender();
  }
  return added;
}
function cloudMergeRemoteCoreForGm(remoteCore,origin){
  if(!remoteCore)return;
  cloudMergeLog(remoteCore.log);
  /* ação confirmada de jogador: posição/PV/ficha da peça dele e
     reivindicação aparecem p/ o mestre; no eco do próprio
     salvamento (origin 'state') só o chat é fundido, p/ não
     desfazer edição local ainda não enviada. */
  if(origin!=='core-action')return;
  var core=(window.__frontiersCore&&window.__frontiersCore.exportState())||null;
  if(!core||!Array.isArray(core.scenes)||!Array.isArray(remoteCore.scenes))return;
  var changed=false;
  remoteCore.scenes.forEach(function(remoteScene){
    var scene=core.scenes.filter(function(s){return s&&s.id===remoteScene.id})[0];
    if(!scene||!Array.isArray(scene.tokens))return;
    (remoteScene.tokens||[]).forEach(function(rt){
      var t=scene.tokens.filter(function(x){return x&&x.id===rt.id})[0];
      if(!t)return;
      ['x','y','hp','maxHp','ownerId','sheet','name'].forEach(function(k){
        if(JSON.stringify(t[k])!==JSON.stringify(rt[k])){t[k]=rt[k];changed=true}
      });
    });
  });
  if(changed){
    if(typeof corePersist==='function')corePersist();
    if(typeof coreRender==='function')coreRender();
  }
}
/* Frente 13: biblioteca de magias e trackers compartilhados são
   fundidos, não substituídos — o que é meu fica, o que o servidor
   confirmou da mesa entra (grupo/mestre), sem apagar o resto. */
function cloudMergeSpells(incoming){
  if(!Array.isArray(incoming))return;
  var mine=(S.spells||[]).filter(function(sp){return sp&&sp.ownerId===ME.playerId});
  var others=incoming.filter(function(sp){return sp&&sp.ownerId!==ME.playerId});
  S.spells=mine.concat(others);
}
function cloudMergeTrackers(plus){
  if(!plus)return;
  if(plus.shared&&typeof plus.shared==='object')S.shared=plus.shared;
  (plus.trackers||[]).forEach(function(rt){
    if(!rt||!rt.id)return;
    var local=S.trackers.filter(function(t){return t.id===rt.id})[0];
    if(local){
      /* valor confirmado da mesa vence; edição local ainda não
         enviada do dono pode ser refeita — o log mostra quem foi. */
      if(JSON.stringify(local.value)!==JSON.stringify(rt.value)){local.value=rt.value}
      if(Array.isArray(rt.log))local.log=rt.log;
    }else if(rt.ownerId!==ME.playerId){
      S.trackers.push(rt);
    }
  });
}
function cloudApplyView(view){
  if(!view)return;
  if(view.role)CLOUD.role=view.role; /* papel confirmado pelo servidor */
  CLOUD.stateRevision=view.stateRevision||CLOUD.stateRevision;
  CLOUD.confirmedRevision=view.confirmedRevision!=null?view.confirmedRevision:CLOUD.stateRevision;
  if(view.rollsRevision!=null)CLOUD.rollsRevision=view.rollsRevision;
  if(view.public)CLOUD.public=view.public;
  NET.presence=view.presence||[];
  if(view.curtain&&!!view.curtain.hidden!==curtainActive()&&CLOUD.role!=='mestre'){
    receiveCurtain(view.curtain.hidden,view.curtain.at,view.curtain.revision);
  }
  cloudMergeRolls(view.rolls||[]);
  if(view.state&&view.state.core){
    if(CLOUD.role==='mestre')cloudMergeRemoteCoreForGm(view.state.core,'state');
    else if(window.__frontiersCore)window.__frontiersCore.applyRemote(view.state.core,view.name,view.code);
  }
  if(view.state&&view.state.plus&&CLOUD.role!=='mestre'&&!curtainActive()){
    var plus=view.state.plus;
    if(plus.immersion)receiveImmersion(plus.immersion);
    if(plus.map)S.map=plus.map;
    if(plus.board)S.board=plus.board;
    if(plus.ambience){S.ambience=plus.ambience;applyAmbience(false)}
    if(plus.calendar)S.calendar=plus.calendar;
    cloudMergeSpells(plus.spells);
    cloudMergeTrackers(plus);
    if(plus.music){
      var vol=S.music&&S.music.volume;
      S.music=plus.music;
      if(vol!=null)S.music.volume=vol; /* volume é de cada pessoa */
      if(typeof applyMusic==='function'&&pluginOn('musica'))applyMusic(true);
    }
  }
  if(view.state&&view.state.plus&&CLOUD.role==='mestre'){
    cloudMergeSpells(view.state.plus.spells);
    cloudMergeTrackers(view.state.plus);
  }
  cloudSetSync('confirmado');
  save();renderNetBits();refreshAll();
}
async function cloudJoin(){
  if(CLOUD.joining)return;
  var code=roomCode();
  if(!code)return;
  CLOUD.joining=true;
  try{
    var stored=cloudStore(code)||{};
    var gmKey=stored.gmKey||'';
    if(isHost()&&!gmKey){
      /* primeira vez nesta nuvem: cria a sala e guarda a chave do mestre */
      try{
        var created=await cloudApi('POST','/api/rooms',{code:code,name:CAMP.hostName||'Mesa Frontiers'});
        gmKey=created.gmKey;cloudSaveStore(code,{gmKey:gmKey});
        toast('Sala criada na nuvem. Link permanente: '+location.origin+'/sala/'+code);
      }catch(e){/* sala já existe: entra como jogador ou com a chave guardada */}
    }
    var pubJoin=window.__frontiersPublicJoin;
    var viaPublic=pubJoin&&pubJoin.code===code?pubJoin:null;
    if(viaPublic)window.__frontiersPublicJoin=null;
    var joined=await cloudApi('POST','/api/rooms/'+code+'/join',{name:ME.name,playerId:ME.playerId,gmKey:gmKey||undefined,accountToken:(typeof ACCOUNT!=='undefined'?ACCOUNT.token:undefined),public:viaPublic?true:undefined,role:viaPublic?viaPublic.role:undefined});
    CLOUD.code=code;CLOUD.token=joined.token;CLOUD.role=joined.role;CLOUD.on=true;
    NET.status=joined.role==='mestre'?'aberta':'conectado';
    cloudApplyView(joined.view);
    cloudEvents();
    renderNetBits();
  }catch(e){
    NET.status='offline';renderNetBits();
    if(e&&e.message&&/público|lotada|removido|fechou/i.test(e.message))toast(e.message);
  }finally{CLOUD.joining=false}
}
function cloudEvents(){
  try{if(CLOUD.es)CLOUD.es.close()}catch(e){}
  var es=new EventSource('/api/rooms/'+CLOUD.code+'/events?token='+encodeURIComponent(CLOUD.token));
  CLOUD.es=es;
  es.addEventListener('hello',function(ev){try{cloudApplyView(JSON.parse(ev.data))}catch(e){}});
  es.addEventListener('presence',function(ev){try{NET.presence=JSON.parse(ev.data).presence||[];renderNetBits()}catch(e){}});
  es.addEventListener('kicked',function(ev){
    try{toast(JSON.parse(ev.data).reason||'Você saiu desta mesa.')}catch(e){toast('Você saiu desta mesa.')}
    CLOUD.on=false;try{es.close()}catch(e){}
    if(typeof coreLeaveTable==='function')coreLeaveTable();
  });
  es.addEventListener('roll',function(ev){
    try{
      var d=JSON.parse(ev.data);
      if(d.role)CLOUD.role=d.role;
      if(d.rollsRevision!=null)CLOUD.rollsRevision=d.rollsRevision;
      var rec=d.record;
      if(!rec)return;
      if(rec.receiptOnly){receiveReceipt(rec);return}
      if(!S.rolls.some(function(r){return r.id===rec.id}))receiveRollRecord(rec,false);
    }catch(e){}
  });
  es.addEventListener('relay',function(ev){
    /* Frente 13: reação, sussurro, desconforto, sugestão, trecho de
       nota e pedido de nova rolagem chegando pela nuvem, já com o
       destinatário validado pelo servidor. */
    try{
      var d=JSON.parse(ev.data),p=d.payload||{};
      var who={playerId:d.fromId,name:d.fromName};
      if(d.kind==='emote'&&typeof showEmote==='function')showEmote(p.symbol,d.fromName);
      else if(d.kind==='whisper'&&typeof receiveWhisper==='function'){
        if(isHost()){
          /* mestre lê o sussurro (declarado), sem reenviar: o
             servidor já entregou direto a quem foi indicado. */
          if(!S.whispers.some(function(w){return w.id===p.id})){
            S.whispers.push({id:p.id,fromId:d.fromId,fromName:d.fromName,toId:p.toId,text:p.text,at:Date.now()});
            save();refreshAll();
          }
          if(p.toId===ME.playerId)toast('Sussurro de '+d.fromName+': '+p.text);
        }else if(!S.whispers.some(function(w){return w.id===p.id})){
          receiveWhisper({id:p.id,fromId:d.fromId,fromName:d.fromName,toId:p.toId,text:p.text,at:Date.now()},who);
        }
      }
      else if(d.kind==='discomfort'&&typeof receiveDiscomfort==='function')receiveDiscomfort(who);
      else if(d.kind==='reroll-ask'&&typeof receiveRerollAsk==='function')receiveRerollAsk(p,who);
      else if(d.kind==='suggest'&&typeof receiveSuggestion==='function')receiveSuggestion(p);
      else if(d.kind==='note-share'&&p.share&&typeof receiveNoteShare==='function')receiveNoteShare(p.share);
    }catch(e){}
  });
  es.addEventListener('curtain',function(ev){
    try{
      var d=JSON.parse(ev.data);
      if(d.role)CLOUD.role=d.role;
      if(d.confirmedRevision!=null)CLOUD.confirmedRevision=d.confirmedRevision;
      if(CLOUD.role!=='mestre')receiveCurtain(d.hidden,d.at,d.revision);
      else if(d.state&&d.state.core)cloudMergeRemoteCoreForGm(d.state.core,'state');
    }catch(e){}
  });
  es.addEventListener('state',function(ev){
    try{
      var d=JSON.parse(ev.data);
      if(d.role)CLOUD.role=d.role; /* servidor é a autoridade do papel */
      CLOUD.stateRevision=d.stateRevision||CLOUD.stateRevision;
      if(d.confirmedRevision!=null)CLOUD.confirmedRevision=d.confirmedRevision;
      if(d.rollsRevision!=null)CLOUD.rollsRevision=d.rollsRevision;
      if(CLOUD.role==='mestre'){
        /* Frente 12: evento confirmado do grupo também vale p/ o
           mestre — chat, peças e portas entram na tela dele, em
           vez de ele salvar depois uma cópia sem as mensagens. */
        if(d.state&&d.state.core)cloudMergeRemoteCoreForGm(d.state.core,d.origin);
        if(d.state&&d.state.plus&&d.origin==='immersion'&&d.state.plus.immersion){
          receiveImmersion(d.state.plus.immersion);
        }
        if(d.state&&d.state.plus){
          cloudMergeRolls(d.state.plus.rolls||[]);
          /* contador do grupo mexido por jogador aparece aqui */
          cloudMergeTrackers(d.state.plus);
          cloudMergeSpells(d.state.plus.spells);
        }
        refreshAll();
        return;
      }
      /* estado novo da campanha chega com a cortina aberta; aplicar
         a camada Plus sem recarregar a página */
      if(d.state&&d.state.core&&window.__frontiersCore){
        window.__frontiersCore.applyRemote(d.state.core,null,CLOUD.code);
      }
      if(d.state&&d.state.plus&&!curtainActive()){
        /* Frente 13: o que é de cada aparelho não volta ao estado do
           mestre a cada sincronização — plugins ligados, PDFs,
           ajustes, painéis e a minha biblioteca de magias ficam. */
        var keepMine={trackers:S.trackers,panels:S.panels,layouts:S.layouts,notes:S.notes,dice:S.dice,
          plugins:S.plugins,pdfs:S.pdfs,settings:S.settings,spells:S.spells};
        var myVolume=S.music&&S.music.volume;
        var serverRolls=d.state.plus.rolls||[];
        var incomingPlus=d.state.plus;
        S=Object.assign(defaultState(),incomingPlus,keepMine);
        /* histórico é o que o servidor confirmou p/ mim, não a
           cópia local antiga (que podia ter total sigiloso) */
        cloudMergeRolls(serverRolls);
        cloudMergeSpells(incomingPlus.spells);
        cloudMergeTrackers(incomingPlus);
        /* clima/luz publicados na ferramenta Ambiente mandam; a
           imersão só preenche quando não veio ambiente nenhum. */
        if(!incomingPlus.ambience&&S.immersion){
          S.ambience={weather:S.immersion.weather,light:S.immersion.timeOfDay==='noite'?'noite':S.immersion.timeOfDay==='tarde'?'entardecer':'dia'};
        }
        if(S.ambience)applyAmbience(false);
        if(S.music){
          if(myVolume!=null)S.music.volume=myVolume;
          if(typeof applyMusic==='function'&&pluginOn('musica'))applyMusic(true);
        }
        save();refreshAll();renderDock();
      }
    }catch(e){}
  });
  es.onerror=function(){/* EventSource reconecta sozinho */};
}
/* Frente 13: envia ferramenta social pela nuvem (o servidor valida
   papel e destinatário). Devolve Promise; quem chama avisa a pessoa. */
function cloudRelay(kind,payload){
  if(!CLOUD.on)return Promise.reject(new Error('sem nuvem'));
  return cloudApi('POST','/api/rooms/'+CLOUD.code+'/core-action',
    {action:{type:'relay',kind:kind,payload:payload||{}}});
}
var COMPLETO_CACHE={raw:null,data:null};
function cloudPushState(){
  if(!CLOUD.on||CLOUD.role!=='mestre')return;
  clearTimeout(CLOUD.saveTimer);
  cloudSetSync('sincronizando');
  /* Frente 11: 450ms (era 900) — jogador vê a mudança do mestre
     em metade do tempo; o servidor coalesce rajadas de escrita. */
  CLOUD.saveTimer=setTimeout(async function(){
    try{
      var completo=null;try{var rawC=localStorage.getItem('frontiers-amigos-completo-v2');
        if(rawC!==COMPLETO_CACHE.raw){COMPLETO_CACHE={raw:rawC,data:JSON.parse(rawC||'null')}}
        completo=COMPLETO_CACHE.data}catch(e){}
      var core=window.__frontiersCore?window.__frontiersCore.exportState():null;
      /* a bandeja e o papel local não viajam no estado
         compartilhado: rolagem oficial mora no servidor, por
         pessoa; papel vem da sessão confirmada. */
      var plus=Object.assign({},S);
      delete plus.rolls;delete plus.lastReceipt;delete plus.simRolls;delete plus.roleMode;
      if(Array.isArray(plus.autoLog)){
        plus.autoLog=plus.autoLog.filter(function(e){return !/Rolagem\s+#\d+/.test(String((e&&e.text)||''))});
      }
      var out=await cloudApi('PUT','/api/rooms/'+CLOUD.code+'/state',{
        baseRevision:CLOUD.stateRevision,
        state:{plus:plus,completo:completo,core:core,at:Date.now()}});
      CLOUD.stateRevision=out.stateRevision;
      CLOUD.confirmedRevision=out.confirmedRevision!=null?out.confirmedRevision:out.stateRevision;
      /* mensagens que o servidor preservou da cópia velha entram
         na tela do mestre agora, não só no próximo carregamento */
      if(out.preservedMessages&&out.preservedMessages.length)cloudMergeLog(out.preservedMessages);
      cloudSetSync('confirmado');
    }catch(e){
      /* falha visível e nova tentativa sozinha — não espera outra
         alteração p/ avisar (erro de gravação da avaliação) */
      cloudSetSync('erro',(e&&e.message)||'falha ao sincronizar');
      clearTimeout(CLOUD.syncRetryTimer);
      CLOUD.syncRetryTimer=setTimeout(function(){cloudPushState()},5000);
    }
  },450);
}
/* --- substitui o transporte quando há servidor --- */
var _startNetLocal=startNet;
startNet=function(){
  cloudDetect().then(function(has){
    if(!has){_startNetLocal();return}
    if(!CLOUD.on)cloudJoin();
  });
};
var _requestOfficialRollLocal=requestOfficialRoll;
requestOfficialRoll=function(req){
  if(!CLOUD.on)return _requestOfficialRollLocal(req);
  req.requestId=req.requestId||uid('pedido');
  return cloudApi('POST','/api/rooms/'+CLOUD.code+'/roll',req).then(function(out){
    if(out.rollsRevision!=null)CLOUD.rollsRevision=out.rollsRevision;
    if(out.confirmedRevision!=null)CLOUD.confirmedRevision=out.confirmedRevision;
    var rec=out.record;
    if(!rec)throw new Error('A autoridade não devolveu o registro.');
    if(rec.receiptOnly){receiveReceipt(rec);return rec}
    if(!S.rolls.some(function(r){return r.id===rec.id}))receiveRollRecord(rec,true);
    return rec;
  });
};
var _setBoardCurtainLocal=setBoardCurtain;
setBoardCurtain=function(hidden){
  _setBoardCurtainLocal(hidden);
  if(CLOUD.on&&CLOUD.role==='mestre'){
    cloudApi('POST','/api/rooms/'+CLOUD.code+'/curtain',{hidden:!!hidden}).catch(function(){});
    cloudPushState();
  }
};
var _saveLocal=save;
save=function(){_saveLocal();cloudPushState()};
/* link permanente /sala/CODIGO preenche o código de entrada */
try{
  var m=location.pathname.match(/\/sala\/([A-Za-z0-9]{4,12})/);
  if(m&&!CAMP.hostCode){S.code=m[1].toUpperCase();CAMP.guestCode=S.code}
}catch(e){}
setTimeout(function(){startNet()},600);
