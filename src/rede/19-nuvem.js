/* ============================================================
   NUVEM (Frente 2) — ponte com o servidor próprio.
   Se a página foi servida pelo servidor do projeto, a sala vive
   na nuvem: autoridade de dados, cortina e campanha no servidor,
   entrada por código + nome (mestre com a chave da sala).
   Sem servidor (arquivo local, hospedagem só estática), nada
   muda: o modo aparelho-do-mestre continua como estava.
   ============================================================ */
var CLOUD={on:false,code:'',token:'',role:'',es:null,saveTimer:null,stateRevision:0,joining:false,public:null};
function cloudKey(code){return 'frontiers-nuvem-'+code}
function cloudStore(code){try{return JSON.parse(localStorage.getItem(cloudKey(code))||'null')}catch(e){return null}}
function cloudSaveStore(code,data){try{localStorage.setItem(cloudKey(code),JSON.stringify(data))}catch(e){}}
async function cloudApi(method,path,body){
  var r=await fetch(path,{method:method,headers:Object.assign({'Content-Type':'application/json'},CLOUD.token?{Authorization:'Bearer '+CLOUD.token}:{},(typeof ACCOUNT!=='undefined'&&ACCOUNT.token)?{'X-Account-Token':ACCOUNT.token}:{}),body:body?JSON.stringify(body):undefined});
  var data=null;try{data=await r.json()}catch(e){}
  if(!r.ok)throw new Error((data&&data.error)||('servidor respondeu '+r.status));
  return data;
}
async function cloudDetect(){
  if(location.protocol!=='http:'&&location.protocol!=='https:')return false;
  try{var r=await fetch('/api/health');var d=await r.json();return !!(d&&d.ok)}catch(e){return false}
}
function cloudApplyView(view){
  if(!view)return;
  CLOUD.stateRevision=view.stateRevision||0;
  if(view.public)CLOUD.public=view.public;
  NET.presence=view.presence||[];
  if(view.curtain&&!!view.curtain.hidden!==curtainActive()&&CLOUD.role!=='mestre'){
    receiveCurtain(view.curtain.hidden,view.curtain.at,view.curtain.revision);
  }
  (view.rolls||[]).forEach(function(rec){if(rec&&rec.id&&!S.rolls.some(function(r){return r.id===rec.id}))upsertRoll(rec)});
  if(view.state&&view.state.core&&CLOUD.role!=='mestre'&&window.__frontiersCore){
    window.__frontiersCore.applyRemote(view.state.core,view.name,view.code);
  }
  if(view.state&&view.state.plus&&CLOUD.role!=='mestre'&&!curtainActive()){
    var plus=view.state.plus;
    if(plus.immersion)receiveImmersion(plus.immersion);
    if(plus.map)S.map=plus.map;
    if(plus.board)S.board=plus.board;
    if(plus.ambience){S.ambience=plus.ambience;applyAmbience(false)}
  }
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
      var rec=JSON.parse(ev.data).record;
      if(!rec)return;
      if(rec.receiptOnly){receiveReceipt(rec);return}
      if(!S.rolls.some(function(r){return r.id===rec.id}))receiveRollRecord(rec,false);
    }catch(e){}
  });
  es.addEventListener('curtain',function(ev){
    try{
      var d=JSON.parse(ev.data);
      if(CLOUD.role!=='mestre')receiveCurtain(d.hidden,d.at,d.revision);
    }catch(e){}
  });
  es.addEventListener('state',function(ev){
    try{
      var d=JSON.parse(ev.data);
      CLOUD.stateRevision=d.stateRevision||CLOUD.stateRevision;
      /* estado novo da campanha chega com a cortina aberta; aplicar
         a camada Plus sem recarregar a página */
      if(d.state&&d.state.core&&CLOUD.role!=='mestre'&&window.__frontiersCore){
        window.__frontiersCore.applyRemote(d.state.core,null,CLOUD.code);
      }
      if(d.state&&d.state.plus&&CLOUD.role!=='mestre'&&!curtainActive()){
        var keepRolls=S.rolls;
        var keepMine={trackers:S.trackers,panels:S.panels,layouts:S.layouts,notes:S.notes,dice:S.dice};
        S=Object.assign(defaultState(),d.state.plus,keepMine);
        S.rolls=keepRolls.length?keepRolls:(S.rolls||[]);
        if(S.immersion){S.ambience={weather:S.immersion.weather,light:S.immersion.timeOfDay==='noite'?'noite':S.immersion.timeOfDay==='tarde'?'entardecer':'dia'};applyAmbience(false)}
        save();refreshAll();renderDock();
      }
    }catch(e){}
  });
  es.onerror=function(){/* EventSource reconecta sozinho */};
}
var COMPLETO_CACHE={raw:null,data:null};
function cloudPushState(){
  if(!CLOUD.on||CLOUD.role!=='mestre')return;
  clearTimeout(CLOUD.saveTimer);
  /* Frente 11: 450ms (era 900) — jogador vê a mudança do mestre
     em metade do tempo; o servidor coalesce rajadas de escrita. */
  CLOUD.saveTimer=setTimeout(async function(){
    try{
      var completo=null;try{var rawC=localStorage.getItem('frontiers-amigos-completo-v2');
        if(rawC!==COMPLETO_CACHE.raw){COMPLETO_CACHE={raw:rawC,data:JSON.parse(rawC||'null')}}
        completo=COMPLETO_CACHE.data}catch(e){}
      var core=window.__frontiersCore?window.__frontiersCore.exportState():null;
      var out=await cloudApi('PUT','/api/rooms/'+CLOUD.code+'/state',{state:{plus:S,completo:completo,core:core,at:Date.now()}});
      CLOUD.stateRevision=out.stateRevision;
    }catch(e){/* tenta de novo no próximo salvar */}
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
