/* ---------- integração do núcleo: nuvem, PeerJS, cortina ---------- */
function coreBroadcast(){
  if(!coreIsGm()||curtainActive())return;
  broadcastFiltered(function(identity){
    return{kind:'fx-core-state',name:CORE.campaign.name,code:CORE.campaign.code,
      state:coreFilterForGuest(CORE.campaign.state,identity.playerId)};
  });
}
/* Cena recebida com a cortina fechada fica RETIDA aqui: não entra
   na campanha nem no DOM até ser liberada. Peça criada durante a
   pausa, portanto, não aparece antes da hora — nem atrás da
   cortina, nem numa gaveta aberta por cima dela. */
var CORE_PENDING_SCENE=null;
function coreApplyRemote(state,name,code){
  if(!CORE.guest||!state)return;
  var hidden=!!(state.frontiers&&state.frontiers.boardHidden);
  if(hidden){
    CORE_PENDING_SCENE={state:state,name:name,code:code};
    CORE.waiting=false;
    if(!curtainActive())receiveCurtain(true,Date.now(),curtainState().revision+1);
    else renderCurtain();
    return;
  }
  CORE_PENDING_SCENE=null;
  CORE.campaign=coreCampaign({id:CORE.campaign?CORE.campaign.id:coreUid('mesa'),
    name:name||state.name||'Mesa',code:code||CORE.guestCode,state:state});
  CORE.waiting=false;
  if(curtainActive())receiveCurtain(false,Date.now(),curtainState().revision+1);
  coreRender();renderDock();renderCurtain();
}
window.__frontiersPendingScene={
  has:function(){return !!CORE_PENDING_SCENE},
  apply:function(){
    if(!CORE_PENDING_SCENE)return false;
    var pending=CORE_PENDING_SCENE;CORE_PENDING_SCENE=null;
    /* libera a cena retida como se tivesse chegado agora, aberta:
       o boardHidden dela era da pausa, quem levantou foi o mestre */
    var state=JSON.parse(JSON.stringify(pending.state));
    if(state.frontiers)state.frontiers.boardHidden=false;
    coreApplyRemote(state,pending.name,pending.code);
    return true;
  }
};
function coreSendAction(action){
  if(coreIsGm())return;
  if(typeof CLOUD!=='undefined'&&CLOUD.on){
    cloudApi('POST','/api/rooms/'+CLOUD.code+'/core-action',{action:action})
      .catch(function(e){toast('Ação não aceita: '+e.message)});
    return;
  }
  if(NET.hostConn&&NET.status==='conectado'){
    sendTo(NET.hostConn,{kind:'fx-core-action',action:action});
  }else{
    toast('Sem conexão com a mesa do mestre agora. Tente de novo em instantes.');
  }
}
/* Validação das ações do jogador na autoridade (aparelho do mestre).
   O servidor faz a mesma validação no modo nuvem. */
function coreApplyGuestAction(action,who){
  if(!coreIsGm()||!action||curtainActive())return false;
  var st=CORE.campaign.state,sc=st.scenes.filter(function(s){return s.id===st.frontiers.liveSceneId})[0];
  if(!sc)return false;
  var t=action.tokenId?sc.tokens.filter(function(x){return x.id===action.tokenId})[0]:null;
  if(action.type==='ping'){
    coreShowPing(Number(action.x)||50,Number(action.y)||50,who.name);
    broadcastFiltered(function(){return{kind:'fx-core-ping',x:action.x,y:action.y,fromName:who.name}});
    return true;
  }
  if(action.type==='chat'&&action.message){
    st.log.push({id:coreUid('msg'),kind:'chat',author:who.name,authorId:who.playerId,at:Date.now(),
      text:String(action.message.text||'').slice(0,500),
      visibility:action.message.visibility==='mestre'?'mestre':'publica'});
    coreChanged();coreRender();return true;
  }
  if(!t||t.hidden)return false;
  var mine=t.ownerId===who.playerId;
  if(action.type==='claim'&&t.claimable&&!t.ownerId){
    t.ownerId=who.playerId;
    st.log.push({id:coreUid('msg'),kind:'system',author:'Mesa',at:Date.now(),
      text:who.name+' assumiu '+t.name+'.',visibility:'publica'});
    coreChanged();coreRender();return true;
  }
  if(!mine)return false;
  if(action.type==='move'){
    t.x=Math.max(0,Math.min(sc.cols-(t.size||1),Number(action.x)||t.x));
    t.y=Math.max(0,Math.min(sc.rows-(t.size||1),Number(action.y)||t.y));
  }else if(action.type==='hp'){
    t.hp=Math.max(0,Math.min(t.maxHp||999,Number(action.hp)||0));
  }else if(action.type==='sheet'){
    if(action.name)t.name=String(action.name).slice(0,60);
    if(action.sheet)t.sheet=coreSheet(action.sheet);
    if(typeof action.hp==='number')t.hp=Math.max(0,action.hp);
    if(typeof action.maxHp==='number')t.maxHp=Math.max(0,action.maxHp);
  }else return false;
  coreChanged();coreRender();return true;
}
var _coreHandleGuest=handleGuestMessage;
handleGuestMessage=function(msg){
  if(msg&&msg.kind==='fx-core-state'){coreApplyRemote(msg.state,msg.name,msg.code);return}
  if(msg&&msg.kind==='fx-core-ping'){coreShowPing(msg.x,msg.y,msg.fromName);return}
  _coreHandleGuest(msg);
};
var _coreHandleHost=handleHostMessage;
handleHostMessage=function(entry,msg){
  _coreHandleHost(entry,msg);
  if(!msg||!entry.identity)return;
  if(msg.kind==='fx-hello'&&coreIsGm()&&!curtainActive()){
    sendTo(entry.conn,{kind:'fx-core-state',name:CORE.campaign.name,code:CORE.campaign.code,
      state:coreFilterForGuest(CORE.campaign.state,entry.identity.playerId)});
  }
  if(msg.kind==='fx-core-action')coreApplyGuestAction(msg.action,entry.identity);
};
/* ponte da cortina: o tabuleiro do núcleo e a cortina da camada Plus
   são a mesma coisa — ocultar some com tudo para os jogadores */
window.__frontiersBoardCurtain={
  playerView:false,
  get hidden(){return CORE.campaign?!!CORE.campaign.state.frontiers.boardHidden:curtainActive()},
  get at(){return CORE.campaign?(CORE.campaign.state.frontiers.boardHiddenAt||0):curtainState().at},
  get revision(){return curtainState().revision||0},
  commit:function(hidden,at){
    if(CORE.campaign&&coreIsGm()){
      CORE.campaign.state.frontiers.boardHidden=!!hidden;
      CORE.campaign.state.frontiers.boardHiddenAt=at||Date.now();
      corePersist();
      if(!hidden)coreBroadcast();
    }
  }
};
window.__frontiersCore={
  exportState:function(){return CORE.campaign?CORE.campaign.state:null},
  exportCampaign:function(){return CORE.campaign},
  applyRemote:coreApplyRemote,
  isGm:coreIsGm
};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',coreRender);
else coreRender();
})();
