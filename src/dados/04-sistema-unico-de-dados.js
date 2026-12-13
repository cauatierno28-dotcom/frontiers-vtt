/* teste oposto: segura até a janela de revelação fechar */
    var authorConn=Object.keys(NET.conns).map(function(k){return NET.conns[k]}).filter(function(c){return c.identity&&c.identity.playerId===rec.authorId})[0];
    if(authorConn)sendTo(authorConn.conn,{kind:'fx-roll-receipt',receipt:{id:rec.id,requestId:rec.requestId,held:true,authorId:rec.authorId,authorName:rec.authorName,reason:rec.reason,at:rec.at,receiptOnly:true}});
    if(rec.authorId===ME.playerId)receiveReceipt({id:rec.id,requestId:rec.requestId,held:true,authorName:rec.authorName,reason:rec.reason,at:rec.at,receiptOnly:true});
    checkGroupReveal(rec.groupId);
    refreshAll();return;
  }
  broadcastFiltered(function(identity){
    if(rec.audience==='cega'&&identity.playerId===rec.authorId)return{kind:'fx-roll-receipt',receipt:receiptFor(rec)};
    if(canSeeRoll(rec,identity.playerId))return{kind:'fx-roll-record',record:rec};
    return null;
  });
  if(rec.authorId===ME.playerId||canSeeRoll(rec,ME.playerId))receiveRollRecord(rec,true);
  else refreshAll();
}
function checkGroupReveal(groupId){
  if(!groupId)return;
  var opps=S.opportunities.filter(function(o){return o.groupId===groupId});
  if(opps.length&&opps.every(function(o){return o.usedAt}))revealGroup(groupId);
}
function revealGroup(groupId){
  S.rolls.filter(function(r){return r.groupId===groupId&&r.held}).forEach(function(r){r.held=false;distributeRoll(r)});
  save();
}
function receiveRollRecord(rec,local){
  if(!rec)return;
  upsertRoll(rec);save();
  var p=NET.pending[rec.requestId];
  if(p){delete NET.pending[rec.requestId];p.resolve&&p.resolve(rec)}
  S.lastReceipt=rec;save();
  if((rec.faces||[]).some(function(f){return f.chain&&f.chain[0]===f.sides&&f.sides>=12}))critSound();
  queueAnimation(rec);
  refreshAll();
}
function receiveReceipt(receipt){
  if(!receipt)return;
  upsertRoll(receipt);save();
  var p=NET.pending[receipt.requestId];
  if(p){delete NET.pending[receipt.requestId];p.resolve&&p.resolve(receipt)}
  S.lastReceipt=receipt;save();
  showReceipt(receipt);
  toast(receipt.held?('Jogada '+receipt.id+' registrada — aguardando a revelação do teste oposto.'):('Jogada '+receipt.id+' registrada para o mestre.'));
  refreshAll();
}
function failPending(requestId,error){
  var p=NET.pending[requestId];
  if(p){delete NET.pending[requestId];p.reject&&p.reject(new Error(error||'A autoridade recusou a rolagem.'))}
  setTrayStatus('Recusada: '+(error||'erro desconhecido'),'bad');
  renderTray();
}
function markPendingWaiting(){
  Object.keys(NET.pending).forEach(function(rid){setTrayStatus('Aguardando confirmação da autoridade… (pedido '+rid.slice(-6)+')','warn')});
}
function syncIdentity(){
  try{
    var t=JSON.parse(localStorage.getItem('vtt-identity')||'null');
    if(t&&t.playerId&&t.playerId!==ME.playerId)ME={playerId:String(t.playerId),name:String(t.name||ME.name)};
    else if(t&&t.name&&t.name!==ME.name)ME.name=String(t.name);
  }catch(e){}
}
function refreshCamp(){
  syncIdentity();
  var fresh=readCampaignInfo();
  if(fresh.hostCode!==CAMP.hostCode||fresh.guestCode!==CAMP.guestCode||fresh.campaignId!==CAMP.campaignId){
    CAMP=fresh;ME=readIdentity();startNet();renderDock();
  }
}
function requestOfficialRoll(req){
  refreshCamp();
  req.requestId=req.requestId||uid('pedido');
  return new Promise(function(resolve,reject){
    if(isHost()){
      try{var rec=createOfficialRoll(req,{playerId:ME.playerId,name:ME.name});distributeRoll(rec);resolve(rec)}
      catch(err){reject(err)}
      return;
    }
    if(!NET.hostConn||NET.status!=='conectado'){
      reject(new Error('Sem autoridade acessível: a rolagem oficial precisa do aparelho do mestre conectado. Use a simulação (sem valor na mesa) ou reconecte.'));
      return;
    }
    NET.pending[req.requestId]={request:req,resolve:resolve,reject:reject,at:Date.now()};
    setTrayStatus('Aguardando confirmação da autoridade…','warn');
    sendTo(NET.hostConn,{kind:'fx-roll-request',request:req});
    setTimeout(function(){
      if(NET.pending[req.requestId]&&NET.hostConn)sendTo(NET.hostConn,{kind:'fx-roll-status',requestId:req.requestId,identity:{playerId:ME.playerId,name:ME.name}});
    },6000);
  });
}
