/* Cada face com exatamente a mesma probabilidade (d20 = 5% por número):
     gerador criptográfico do navegador, rejeição para não ter viés de
     módulo, sem peso, sem memória de resultados anteriores, sem piedade
     nem correção de sequência. A animação só representa este sorteio. */
  var limit=Math.floor(4294967296/sides)*sides,buf=new Uint32Array(1),x;
  do{crypto.getRandomValues(buf);x=buf[0]}while(x>=limit);
  return (x%sides)+1;
}
function resolveRoll(parsed,faceFn){
  var faces=[],total=parsed.modifier;
  parsed.terms.forEach(function(term,ti){
    var termFaces=[];
    for(var i=0;i<term.count;i++){
      var chain=[],value=faceFn(term.sides),explosions=0;
      chain.push(value);
      while(term.explode&&value===term.sides&&explosions<20){value=faceFn(term.sides);chain.push(value);explosions++}
      var entry={term:ti,sides:term.sides,chain:chain,sum:chain.reduce(function(a,b){return a+b},0),discarded:false,sign:term.sign};
      if(term.sides===100){var pr=d100Pair(chain[0]);entry.tens=pr.tens;entry.units=pr.units;entry.display=pr.tensLabel+' + '+pr.unitsLabel}
      else if(term.sides===10)entry.display=String(chain[0]%10)+(chain[0]===10?' (=10)':'');
      else entry.display=chain.join(' → ');
      termFaces.push(entry);faces.push(entry);
    }
    if(term.keep){
      var sorted=termFaces.slice().sort(function(a,b){return term.keep==='kh'?b.sum-a.sum:a.sum-b.sum});
      sorted.forEach(function(f,i){if(i>=term.keepN)f.discarded=true});
    }
    termFaces.forEach(function(f){if(!f.discarded)total+=term.sign*f.sum});
  });
  return{faces:faces,total:total};
}
function audienceText(aud,authorName){
  if(aud==='publica')return 'Pública — toda a mesa vê o resultado';
  if(aud==='reservada')return 'Reservada — só '+(authorName||'quem rolou')+' e o mestre veem';
  return 'Cega para o mestre — '+(authorName||'quem rolou')+' recebe só o comprovante; o mestre vê o resultado';
}
/* ============================================================
   AUTORIDADE DA SALA (anfitrião) + canal entre aparelhos.
   Confiança declarada: quem hospeda é o mestre; o aparelho dele
   gera as faces, grava o registro e pode administrar registros
   (anular vira novo evento). Nenhum total vindo do cliente é
   aceito como resultado oficial.
   ============================================================ */
var NET={peer:null,conns:{},hostConn:null,status:'solo',presence:[],pending:{}};
function netStatusText(){
  if(isHost())return NET.status==='aberta'?'Sala aberta neste aparelho (você é a autoridade)':'Autoridade neste aparelho — sala ainda não anunciada';
  if(NET.status==='conectado')return 'Conectado à autoridade da sala (aparelho do mestre)';
  if(NET.status==='conectando')return 'Conectando à autoridade da sala…';
  return 'Sem autoridade acessível — rolagem oficial indisponível (simulação continua possível)';
}
function presenceList(){
  /* com servidor, o papel é o confirmado na sessão (Frente 12);
     isHost() local só vale no modo aparelho-do-mestre */
  var myRole=(typeof CLOUD!=='undefined'&&CLOUD.on&&CLOUD.role)?CLOUD.role:(isHost()?'mestre':'jogador');
  var list=[{playerId:ME.playerId,name:ME.name,role:myRole,me:true}];
  Object.keys(NET.conns).forEach(function(k){var c=NET.conns[k];if(c.identity)list.push({playerId:c.identity.playerId,name:c.identity.name,role:'jogador'})});
  NET.presence.forEach(function(p){if(!list.some(function(x){return x.playerId===p.playerId}))list.push(p)});
  return list;
}
function sendTo(conn,msg){try{if(conn&&conn.open)conn.send(msg)}catch(e){}}
function broadcastFiltered(makeMsg){
  Object.keys(NET.conns).forEach(function(k){var c=NET.conns[k];if(!c.identity)return;var m=makeMsg(c.identity);if(m)sendTo(c.conn,m)});
}
function startNet(){
  var code=roomCode();
  if(typeof Peer==='undefined'){NET.status=isHost()?'solo':'offline';renderNetBits();return}
  try{if(NET.peer)NET.peer.destroy()}catch(e){}
  NET.conns={};NET.hostConn=null;
  if(isHost()){
    if(!code){NET.status='solo';renderNetBits();return}
    NET.status='abrindo';
    var peer=new Peer('frontiers-amigos-v2-'+code.toLowerCase()+'-plus');NET.peer=peer;
    peer.on('open',function(){NET.status='aberta';renderNetBits();broadcastPresence()});
    peer.on('connection',function(conn){
      var entry={conn:conn,identity:null};NET.conns[conn.peer]=entry;
      conn.on('data',function(msg){handleHostMessage(entry,msg)});
      conn.on('close',function(){delete NET.conns[conn.peer];broadcastPresence();renderNetBits()});
      conn.on('error',function(){delete NET.conns[conn.peer]});
    });
    peer.on('error',function(err){NET.status=(err&&err.type==='unavailable-id')?'ocupada':'erro';renderNetBits()});
    peer.on('disconnected',function(){try{peer.reconnect()}catch(e){}});
  }else{
    if(!code){NET.status='offline';renderNetBits();return}
    NET.status='conectando';
    var gp=new Peer();NET.peer=gp;
    gp.on('open',function(){
      var conn=gp.connect('frontiers-amigos-v2-'+code.toLowerCase()+'-plus',{reliable:true});
      NET.hostConn=conn;
      conn.on('open',function(){
        NET.status='conectado';
        sendTo(conn,{kind:'fx-hello',identity:{playerId:ME.playerId,name:ME.name}});
        /* retoma pedidos pendentes com o MESMO identificador */
        Object.keys(NET.pending).forEach(function(rid){sendTo(conn,{kind:'fx-roll-status',requestId:rid,identity:{playerId:ME.playerId,name:ME.name}})});
        renderNetBits();
      });
      conn.on('data',handleGuestMessage);
      conn.on('close',function(){NET.status='offline';NET.hostConn=null;renderNetBits();markPendingWaiting()});
      conn.on('error',function(){NET.status='offline';renderNetBits()});
    });
    gp.on('error',function(){NET.status='offline';renderNetBits()});
  }
  renderNetBits();
}
function broadcastPresence(){
  var list=presenceList();
  broadcastFiltered(function(){return{kind:'fx-presence',presence:list}});
  renderNetBits();
}
function handleHostMessage(entry,msg){
  if(!msg||typeof msg!=='object')return;
  if(msg.kind==='fx-hello'&&msg.identity&&msg.identity.playerId){
    entry.identity={playerId:String(msg.identity.playerId),name:String(msg.identity.name||'Jogador').slice(0,40)};
    sendTo(entry.conn,{kind:'fx-welcome',presence:presenceList(),
      rolls:S.rolls.filter(function(r){return canSeeRoll(r,entry.identity.playerId)}).slice(-60).map(function(r){return publicRollFor(r,entry.identity.playerId)}),
      shared:sharedFor(entry.identity.playerId),
      opportunities:S.opportunities.filter(function(o){return o.toId===entry.identity.playerId&&!o.usedAt}),
      curtain:{hidden:curtainActive(),at:curtainState().at,revision:curtainState().revision},
      map:mapForGuest(),
      ambience:curtainActive()?{weather:'nenhum',light:'dia'}:S.ambience,
      calendar:ensureCalendar(),
      music:curtainActive()?{src:null,name:'',loop:true,playing:false}
        :(function(){var mus=ensureMusic();return{src:mus.src,name:mus.name,loop:mus.loop,playing:mus.playing}})(),
      board:boardForGuest()});
    broadcastPresence();return;
  }
  if(!entry.identity)return;
  var who=entry.identity;
  if(msg.kind==='fx-roll-request'){hostAcceptRoll(msg.request,who,entry);return}
  if(msg.kind==='fx-roll-status'){
    var rec=S.rolls.filter(function(r){return r.requestId===msg.requestId})[0];
    if(rec&&canSeeRoll(rec,who.playerId))sendTo(entry.conn,{kind:'fx-roll-record',record:publicRollFor(rec,who.playerId)});
    else if(rec)sendTo(entry.conn,{kind:'fx-roll-receipt',receipt:receiptFor(rec)});
    else sendTo(entry.conn,{kind:'fx-roll-unknown',requestId:msg.requestId});
    return;
  }
  if(msg.kind==='fx-tracker'){hostAcceptTracker(msg,who);return}
  if(msg.kind==='fx-note-share'){deliverNoteShare(msg.share,who);return}
  if(msg.kind==='fx-whisper'){receiveWhisper(msg.whisper,who);return}
  if(msg.kind==='fx-discomfort'){receiveDiscomfort(who);return}
  if(msg.kind==='fx-reroll-ask'){receiveRerollAsk(msg,who);return}
  if(msg.kind==='fx-move'){if(!curtainActive())hostAcceptMove(msg,who);return}
  if(msg.kind==='fx-hp'){if(curtainActive())return;
    var plHp=S.board.placed.filter(function(x){return x.id===msg.placedId})[0];
    if(plHp&&plHp.snapshot){plHp.snapshot.hp=clamp(Number(msg.hp)||0,0,plHp.snapshot.maxHp||999);
      save();broadcastBoard();refreshAll();drawMapCanvas()}
    return}
  if(msg.kind==='fx-place'&&msg.token&&msg.token.id){if(curtainActive())return;
    var tkIn=msg.token;
    var ex=S.board.placed.filter(function(pl){return pl.tokenId===tkIn.id})[0];
    if(ex){ex.snapshot=tkIn}
    else S.board.placed.push({id:uid('peca'),tokenId:tkIn.id,snapshot:tkIn,
      x:Math.floor((activeGrid().cols||16)/2),y:4,locked:false,ownerId:who.playerId});
    save();broadcastBoard();refreshAll();drawMapCanvas();
    toast(tkIn.name+' entrou no mapa (token de '+who.name+').');
    return}
  if(msg.kind==='fx-emote'){showEmote(msg.symbol,msg.fromName||who.name);broadcastFiltered(function(){return msg});return}
}
function handleGuestMessage(msg){
  if(!msg||typeof msg!=='object')return;
  if(msg.kind==='fx-welcome'){
    NET.presence=msg.presence||[];
    if(msg.curtain){var cc=curtainState();cc.hidden=!!msg.curtain.hidden;cc.at=msg.curtain.at||Date.now();cc.revision=msg.curtain.revision||0;
      if(cc.hidden)purgeGuestBoard()}
    (msg.rolls||[]).forEach(function(r){upsertRoll(r)});
    S.shared=msg.shared||{};S.opportunities=(msg.opportunities||[]).concat(S.opportunities.filter(function(o){return o.usedAt}));
    if(msg.map)receiveMap(msg.map);
    if(msg.board)receiveBoard(msg.board);
    if(msg.calendar){S.calendar=msg.calendar;save();renderWidgets()}
    if(msg.music){var keepVol=ensureMusic().volume;S.music=Object.assign({},msg.music,{volume:keepVol});save();applyMusic(true)}
    if(msg.ambience){S.ambience=msg.ambience;applyAmbience(false)}
    save();refreshAll();renderCurtain();return;
  }
  if(msg.kind==='fx-curtain'){receiveCurtain(msg.hidden,msg.at,msg.revision);return}
  if(msg.kind==='fx-presence'){NET.presence=msg.presence||[];renderNetBits();return}
  if(msg.kind==='fx-roll-record'){receiveRollRecord(msg.record);return}
  if(msg.kind==='fx-roll-receipt'){receiveReceipt(msg.receipt);return}
  if(msg.kind==='fx-roll-unknown'){
    var p=NET.pending[msg.requestId];
    if(p&&NET.hostConn){sendTo(NET.hostConn,{kind:'fx-roll-request',request:p.request})}
    return;
  }
  if(msg.kind==='fx-roll-error'){failPending(msg.requestId,msg.error);return}
  if(msg.kind==='fx-shared'){S.shared=msg.shared||{};save();renderWidgets();renderSheetBody();return}
  if(msg.kind==='fx-opportunity'){S.opportunities.push(msg.opportunity);save();toast('O mestre pediu um teste: '+msg.opportunity.label+' ('+msg.opportunity.formula+'). Abra a bandeja para rolar.');renderTray();return}
  if(msg.kind==='fx-map'){receiveMap(msg.map);return}
  if(msg.kind==='fx-calendar'){S.calendar=msg.calendar;save();renderWidgets();return}
  if(msg.kind==='fx-music'){var kv=ensureMusic().volume;S.music=Object.assign({},msg.music,{volume:kv});save();applyMusic(true);return}
  if(msg.kind==='fx-note-share'){receiveNoteShare(msg.share);return}
  if(msg.kind==='fx-whisper'){receiveWhisper(msg.whisper,null);return}
  if(msg.kind==='fx-suggest'){receiveSuggestion(msg.suggestion);return}
  if(msg.kind==='fx-pause'){S.board.paused=!!msg.paused;save();toast(msg.paused?'O mestre pausou a mesa. Você pode consultar, conversar e mover a câmera.':'A mesa foi retomada.');refreshAll();return}
  if(msg.kind==='fx-board'){receiveBoard(msg.board);return}
  if(msg.kind==='fx-ambience'){S.ambience=msg.ambience||S.ambience;save();applyAmbience(false);renderSheetBody();return}
  if(msg.kind==='fx-emote'){if(msg.fromId!==ME.playerId)showEmote(msg.symbol,msg.fromName||'Alguém');return}
}
function canSeeRoll(rec,playerId){
  if(isHost()&&playerId===ME.playerId)return true;
  if(rec.audience==='publica')return true;
  if(rec.audience==='reservada')return rec.authorId===playerId;
  if(rec.audience==='cega')return false; /* só o mestre (autoridade) vê */
  return false;
}
function publicRollFor(rec,playerId){
  if(rec.audience==='cega'&&rec.authorId===playerId&&!(isHost()&&playerId===ME.playerId))return receiptFor(rec);
  return rec;
}
function receiptFor(rec){
  return{id:rec.id,requestId:rec.requestId,blind:true,authorId:rec.authorId,authorName:rec.authorName,character:rec.character,reason:rec.reason,at:rec.at,audience:'cega',receiptOnly:true};
}
function upsertRoll(rec){
  if(!rec||!rec.id)return;
  var i=S.rolls.findIndex(function(r){return r.id===rec.id});
  if(i>=0)S.rolls[i]=rec;else S.rolls.push(rec);
  S.rolls=S.rolls.slice(-300);
}
function hostAcceptRoll(req,who,entry){
  try{
    var rec=createOfficialRoll(req,who);
    distributeRoll(rec);
  }catch(err){
    if(entry)sendTo(entry.conn,{kind:'fx-roll-error',requestId:req&&req.requestId,error:err.message});
    else throw err;
  }
}
function createOfficialRoll(req,who){
  if(!req||!req.requestId)throw new Error('Pedido sem identificador.');
  var existing=S.rolls.filter(function(r){return r.requestId===req.requestId})[0];
  if(existing)return existing; /* repetição devolve o mesmo registro */
  if(S.board.paused&&who.playerId!==ME.playerId)throw new Error('A mesa está pausada pelo mestre.');
  var parsed=parseFormula(req.formula);
  var opp=null;
  if(req.opportunityId){
    opp=S.opportunities.filter(function(o){return o.id===req.opportunityId})[0];
    if(!opp)throw new Error('Oportunidade de rolagem não reconhecida.');
    if(opp.usedAt)throw new Error('Essa oportunidade já foi usada — uma nova rolagem precisa de nova autorização.');
    if(opp.toId!==who.playerId)throw new Error('Essa oportunidade pertence a outra pessoa.');
    if(opp.formula&&opp.formula.replace(/\s+/g,'').toLowerCase()!==parsed.src)throw new Error('A fórmula não bate com o teste pedido pelo mestre ('+opp.formula+').');
  }
  var resolved=resolveRoll(parsed,secureFace);
  S.seq=(S.seq||0)+1;
  var rec={id:'#'+String(S.seq).padStart(3,'0'),requestId:req.requestId,seq:S.seq,at:Date.now(),
    authorId:who.playerId,authorName:who.name,character:String(req.character||'').slice(0,60),
    reason:String(req.reason||'').slice(0,120),origin:String(req.origin||'bandeja').slice(0,40),
    formula:formulaText(parsed),formulaSrc:parsed.src,modifier:parsed.modifier,
    faces:resolved.faces,total:resolved.total,
    audience:['publica','reservada','cega'].indexOf(req.audience)>=0?req.audience:'publica',
    rule:req.rule||'Mesa livre',free:!opp,
    opportunityId:opp?opp.id:null,linkedTo:opp?(opp.linkedTo||null):(req.linkedTo||null),
    cost:opp?(opp.cost||''):'',groupId:opp?(opp.groupId||null):null,held:false,annulled:false};
  if(rec.groupId){
    var groupOpps=S.opportunities.filter(function(o){return o.groupId===rec.groupId});
    var doneAfter=groupOpps.filter(function(o){return o.usedAt||o.id===(opp&&opp.id)}).length;
    rec.held=doneAfter<groupOpps.length;
  }
  if(opp){opp.usedAt=Date.now();opp.recordId=rec.id}
  S.rolls.push(rec);S.rolls=S.rolls.slice(-300);save();
  return rec;
}
function distributeRoll(rec){
  /* publica automaticamente para quem tem direito — sem "enviar resultado" */
  if(rec.held){
    