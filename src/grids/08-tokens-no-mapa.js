/* ============================================================
   FOTO VIRA PERSONAGEM — token com imagem própria, recorte,
   molduras e vistas (mapa, ficha, iniciativa, narrativa).
   ============================================================ */
var TOKEN_EDIT=null;
var SUGGESTIONS=['assets/art/retrato-cavaleiro.webp','assets/art/retrato-elfa.webp','assets/art/retrato-mago.webp','assets/art/retrato-cleriga.webp','assets/art/retrato-ladina.webp','assets/art/retrato-barbaro.webp','assets/art/retrato-bardo.webp','assets/art/retrato-anao.webp','assets/art/retrato-orc.webp','assets/art/retrato-draconato.webp','assets/art/retrato-goblin.webp','assets/art/retrato-necromante.webp'];
function newTokenDraft(existing){
  return Object.assign({id:uid('token'),name:'',kind:'heroi',released:true,ownerId:ME.playerId,ownerName:ME.name,
    image:null,original:null,shape:'circulo',frameColor:'#c47b3a',frameWidth:4,sizeHouses:1,direction:0,glow:false,
    indicators:true,hp:41,maxHp:41,crop:{zoom:1,x:0,y:0,rot:0},expressions:{}},existing?JSON.parse(JSON.stringify(existing)):{});
}
function processImageFile(file,cb){
  if(!file)return;
  if(['image/png','image/jpeg','image/webp'].indexOf(file.type)<0){toast('Formato não aceito: envie PNG, JPEG ou WebP. A imagem anterior foi preservada.');return}
  if(file.size>12*1024*1024){toast('Imagem grande demais (máx. 12 MB). A imagem anterior foi preservada.');return}
  var reader=new FileReader();
  reader.onload=function(){
    var img=new Image();
    img.onload=function(){
      if(img.naturalWidth<32||img.naturalHeight<32){toast('Imagem pequena demais para um token legível.');return}
      cb(reader.result,img.naturalWidth,img.naturalHeight);
    };
    img.onerror=function(){toast('Não consegui ler essa imagem. A anterior foi preservada — tente de novo.')};
    img.src=reader.result;
  };
  reader.readAsDataURL(file);
}
function renderCropPreview(){
  var canvas=$('#fx-crop-canvas');if(!canvas||!TOKEN_EDIT||!TOKEN_EDIT.original)return;
  var ctx=canvas.getContext('2d'),size=canvas.width;
  ctx.clearRect(0,0,size,size);
  var img=new Image();
  img.onload=function(){
    var crop=TOKEN_EDIT.crop;
    var scale=Math.max(size/img.naturalWidth,size/img.naturalHeight)*crop.zoom;
    ctx.save();
    ctx.beginPath();
    if(TOKEN_EDIT.shape==='circulo')ctx.arc(size/2,size/2,size/2-4,0,6.29);
    else if(TOKEN_EDIT.shape==='hexagono'){for(var i=0;i<6;i++){var a=Math.PI/6+i/3*Math.PI;var x=size/2+Math.cos(a)*(size/2-4),y=size/2+Math.sin(a)*(size/2-4);i?ctx.lineTo(x,y):ctx.moveTo(x,y)}ctx.closePath()}
    else ctx.rect(4,4,size-8,size-8);
    ctx.clip();
    ctx.translate(size/2+crop.x,size/2+crop.y);ctx.rotate(crop.rot*Math.PI/180);
    ctx.drawImage(img,-img.naturalWidth*scale/2,-img.naturalHeight*scale/2,img.naturalWidth*scale,img.naturalHeight*scale);
    ctx.restore();
    ctx.strokeStyle=TOKEN_EDIT.frameColor;ctx.lineWidth=TOKEN_EDIT.frameWidth;
    ctx.beginPath();
    if(TOKEN_EDIT.shape==='circulo')ctx.arc(size/2,size/2,size/2-4,0,6.29);
    else if(TOKEN_EDIT.shape==='hexagono'){for(var j=0;j<6;j++){var a2=Math.PI/6+j/3*Math.PI;var x2=size/2+Math.cos(a2)*(size/2-4),y2=size/2+Math.sin(a2)*(size/2-4);j?ctx.lineTo(x2,y2):ctx.moveTo(x2,y2)}ctx.closePath()}
    else ctx.rect(4,4,size-8,size-8);
    ctx.stroke();
    TOKEN_EDIT._preview=canvas.toDataURL('image/png');
  };
  img.src=TOKEN_EDIT.original;
}
function saveTokenDraft(){
  if(!TOKEN_EDIT)return;
  if(!TOKEN_EDIT.name.trim()){toast('Dê um nome ao personagem antes de salvar.');return}
  if(TOKEN_EDIT._preview)TOKEN_EDIT.image=TOKEN_EDIT._preview;
  if(!TOKEN_EDIT.image){toast('Escolha uma imagem (sua foto ou uma sugestão) antes de salvar.');return}
  var clean=JSON.parse(JSON.stringify(TOKEN_EDIT));delete clean._preview;
  var i=S.tokens.findIndex(function(t){return t.id===clean.id});
  if(i>=0){clean.hp=S.tokens[i].hp;clean.maxHp=S.tokens[i].maxHp;clean.ownerId=S.tokens[i].ownerId;S.tokens[i]=clean}
  else S.tokens.push(clean);
  save();toast('Token de '+clean.name+' salvo no seu acervo. PV e dono preservados.');
  TOKEN_EDIT=null;renderSheetBody();
}
/* ============================================================
   FRENTE 12 — FOTO VIRA PEÇA NA CENA (não numa segunda superfície)
   Antes, "Colocar no mapa" punha a foto só em S.board.placed (o
   mapa da gaveta de Grids) e a cena principal do núcleo nunca a
   via. Agora o destino é nomeado antes de inserir e é a MESMA
   cena do tabuleiro: mestre insere na cena que está vendo (ao
   vivo ou rascunho rotulado), jogador pede a entrada na cena ao
   vivo e a peça só aparece quando a autoridade confirma.
   O espelho em S.board.placed existe só para a gaveta/Imersão
   enxergarem a mesma peça — e só para peça visível da cena ao
   vivo: peça oculta ou de rascunho nunca espelha (o broadcast da
   gaveta não filtra por destinatário, então espelhar vazaria).
   ============================================================ */
/*PURE-BEGIN*/
function fxLiveScene(state){
  var scenes=(state&&state.scenes)||[];
  var liveId=state&&state.frontiers&&state.frontiers.liveSceneId;
  return scenes.filter(function(s){return s.id===liveId})[0]||scenes[0]||null;
}
function fxPlaceDestination(state,isGm){
  var scenes=(state&&state.scenes)||[];
  var live=fxLiveScene(state);
  var editing=scenes.filter(function(s){return s.id===(state&&state.activeSceneId)})[0]||live;
  var scene=isGm?editing:live;
  if(!scene)return null;
  var isLive=!!live&&scene.id===live.id;
  return{scene:scene,liveScene:live,isLive:isLive,
    label:isLive?'cena ao vivo “'+scene.name+'”'
      :'rascunho “'+scene.name+'” (os jogadores seguem em “'+(live?live.name:'')+'” até você mostrar à mesa)',
    buttonLabel:'Colocar em “'+scene.name+'”'+(isLive?' (ao vivo)':' (rascunho)')};
}
function fxFreeCell(scene){
  var cols=Math.max(1,scene.cols||16),rows=Math.max(1,scene.rows||10);
  var taken={};
  (scene.tokens||[]).forEach(function(t){taken[Math.round(t.x)+','+Math.round(t.y)]=true});
  var cx=Math.floor(cols/2),cy=Math.floor(rows/2);
  for(var r=0;r<Math.max(cols,rows);r++){
    for(var dy=-r;dy<=r;dy++)for(var dx=-r;dx<=r;dx++){
      if(Math.max(Math.abs(dx),Math.abs(dy))!==r)continue;
      var x=cx+dx,y=cy+dy;
      if(x<0||y<0||x>=cols||y>=rows)continue;
      if(!taken[x+','+y])return{x:x,y:y};
    }
  }
  return{x:cx,y:cy};
}
function fxTokenToPiece(tk,scene,ownerId){
  var kind={heroi:'heroi',npc:'npc',objeto:'objeto',efeito:'objeto',marcador:'objeto'}[tk.kind]||'npc';
  var maxHp=Math.max(0,Number(tk.maxHp)||0);
  var hp=maxHp>0?Math.max(0,Math.min(maxHp,Number(tk.hp)||0)):Math.max(0,Number(tk.hp)||0);
  var owner=tk.ownerId||ownerId||'';
  var cell=fxFreeCell(scene);
  return{id:String(tk.id),name:String(tk.name||'Personagem').slice(0,60),kind:kind,
    x:cell.x,y:cell.y,size:Math.max(0.5,Math.min(4,Number(tk.sizeHouses)||1)),
    color:tk.frameColor||'#c47b3a',icon:'user',image:tk.image||null,
    hp:hp,maxHp:maxHp,hidden:false,locked:false,conditions:[],notes:'',
    sheet:null,ownerId:owner,claimable:!owner&&tk.released!==false,characterId:''};
}
function fxUpsertPiece(scene,piece){
  scene.tokens=Array.isArray(scene.tokens)?scene.tokens:[];
  var existing=scene.tokens.filter(function(t){return t.id===piece.id})[0];
  if(!existing){scene.tokens.push(piece);return{piece:piece,created:true}}
  /* recolocar a mesma foto atualiza a peça, sem duplicar nem
     teletransportar: posição, sigilo, dono e ficha ficam. */
  existing.name=piece.name;existing.kind=piece.kind;existing.image=piece.image;
  existing.color=piece.color;existing.size=piece.size;
  existing.hp=piece.hp;existing.maxHp=piece.maxHp;
  if(!existing.ownerId&&piece.ownerId)existing.ownerId=piece.ownerId;
  return{piece:existing,created:false};
}
/* Validação da peça que um jogador pede para colocar (o servidor
   deve aplicar a mesma regra no core-action 'place'): dono é quem
   pediu, nunca oculto, posição dentro da grade, imagem limitada. */
function fxSanitizePlacedPiece(raw,scene,ownerId){
  if(!raw||!raw.id||!scene)return null;
  var image=typeof raw.image==='string'?raw.image:null;
  if(image&&image.length>2500000)return null;
  if(image&&image.indexOf('data:image/')!==0&&image.indexOf('assets/')!==0)image=null;
  var kind=['heroi','npc','objeto'].indexOf(raw.kind)>=0?raw.kind:'npc';
  var maxHp=Math.max(0,Math.min(9999,Number(raw.maxHp)||0));
  var size=Math.max(0.5,Math.min(4,Number(raw.size)||1));
  return{id:String(raw.id).slice(0,80),name:String(raw.name||'Personagem').slice(0,60),
    kind:kind,size:size,color:String(raw.color||'#c47b3a').slice(0,32),icon:'user',image:image,
    x:Math.max(0,Math.min(Math.max(0,(scene.cols||16)-size),Number(raw.x)||0)),
    y:Math.max(0,Math.min(Math.max(0,(scene.rows||10)-size),Number(raw.y)||0)),
    hp:maxHp>0?Math.max(0,Math.min(maxHp,Number(raw.hp)||0)):0,maxHp:maxHp,
    hidden:false,locked:false,conditions:[],notes:'',sheet:null,
    ownerId:ownerId||'',claimable:false,characterId:''};
}
/*PURE-END*/
function fxCoreReady(){
  return typeof CORE!=='undefined'&&!!CORE.campaign&&typeof coreIsGm==='function';
}
function fxMirrorPlaced(piece,tk,dest){
  if(typeof S==='undefined'||!S.board)return;
  var mayMirror=dest&&dest.isLive&&!piece.hidden;
  var i=S.board.placed.findIndex(function(pl){return pl.tokenId===piece.id&&pl.coreMirror});
  if(!mayMirror){if(i>=0)S.board.placed.splice(i,1);return}
  var snapshot=tk?JSON.parse(JSON.stringify(tk)):{
    id:piece.id,name:piece.name,kind:piece.kind,image:piece.image,hp:piece.hp,
    maxHp:piece.maxHp,frameColor:piece.color,frameWidth:3,sizeHouses:piece.size||1,
    ownerId:piece.ownerId||''};
  if(i>=0){
    S.board.placed[i].x=piece.x;S.board.placed[i].y=piece.y;
    S.board.placed[i].snapshot=snapshot;S.board.placed[i].ownerId=piece.ownerId||'';
  }else{
    S.board.placed.push({id:uid('peca'),tokenId:piece.id,snapshot:snapshot,
      x:piece.x,y:piece.y,locked:!!piece.locked,ownerId:piece.ownerId||'',coreMirror:true});
  }
}
/* Gaveta e tabuleiro mostram as mesmas peças da cena ao vivo:
   espelha as visíveis, retira espelho de peça oculta/fora dela.
   Peças legadas sem coreMirror (ex.: encontro preparado) ficam. */
function fxReconcilePlaced(){
  if(!fxCoreReady()||typeof S==='undefined'||!S.board)return;
  var live=fxLiveScene(CORE.campaign.state);if(!live)return;
  var visible={};
  (live.tokens||[]).forEach(function(t){if(!t.hidden)visible[t.id]=t});
  var before=JSON.stringify(S.board.placed.map(function(pl){return[pl.tokenId,pl.x,pl.y]}));
  S.board.placed=S.board.placed.filter(function(pl){
    return !pl.coreMirror||!!visible[pl.tokenId];
  });
  Object.keys(visible).forEach(function(id){
    fxMirrorPlaced(visible[id],S.tokens.filter(function(t){return t.id===id})[0],
      {isLive:true});
  });
  var after=JSON.stringify(S.board.placed.map(function(pl){return[pl.tokenId,pl.x,pl.y]}));
  if(before!==after)save();
}
function placePhotoToken(tk){
  if(!tk)return null;
  if(!fxCoreReady()){
    /* fora de uma mesa do núcleo, mantém o comportamento antigo */
    var gridNow=activeGrid();
    var existing=S.board.placed.filter(function(pl){return pl.tokenId===tk.id})[0];
    if(existing)existing.snapshot=JSON.parse(JSON.stringify(tk));
    else S.board.placed.push({id:uid('peca'),tokenId:tk.id,snapshot:JSON.parse(JSON.stringify(tk)),
      x:Math.floor((gridNow.cols||16)/2),y:4,locked:false,ownerId:tk.ownerId});
    save();
    if(isHost())broadcastBoard();
    else if(NET.hostConn)sendTo(NET.hostConn,{kind:'fx-place',token:tk});
    openSheet('mapa');
    toast(tk.name+' no mapa — arraste para mover.');
    return{legacy:true};
  }
  var dest=fxPlaceDestination(CORE.campaign.state,coreIsGm());
  if(!dest){toast('Sem cena para colocar a peça agora.');return null}
  if(coreIsGm()){
    var piece=fxTokenToPiece(tk,dest.scene,ME.playerId);
    var res=fxUpsertPiece(dest.scene,piece);
    fxMirrorPlaced(res.piece,tk,dest);
    CORE.selectedTokenId=res.piece.id;
    save();coreChanged();coreRender();
    if(typeof closeSheet==='function')closeSheet();
    if(res.piece.hidden){
      toast(tk.name+' já estava na '+dest.label+', oculta — revele a peça para a mesa ver.');
    }else if(dest.isLive&&typeof curtainActive==='function'&&curtainActive()){
      toast(tk.name+' entrou na '+dest.label+'. O tabuleiro está oculto: os jogadores só veem quando você mostrar.');
    }else if(dest.isLive){
      toast(tk.name+' entrou na '+dest.label+' — todo mundo já vê a peça no tabuleiro.');
    }else{
      toast(tk.name+' entrou no '+dest.label+'.');
    }
    return res;
  }
  /* jogador: pede à autoridade; nada de peça local disfarçada de
     confirmada. No PeerJS o mestre aceita aqui embaixo; na nuvem
     o servidor precisa aceitar core-action {type:'place'}. */
  var ask=fxTokenToPiece(tk,dest.scene,ME.playerId);
  ask.ownerId=ME.playerId;ask.claimable=false;
  coreSendAction({type:'place',token:ask});
  toast('Pedido para colocar '+tk.name+' na '+dest.label+' enviado — a peça aparece no tabuleiro quando confirmar.');
  return{pending:true,destination:dest};
}
function fxHostAcceptPlace(action,who){
  if(!fxCoreReady()||!coreIsGm())return false;
  if(typeof curtainActive==='function'&&curtainActive())return false;
  var live=fxLiveScene(CORE.campaign.state);if(!live)return false;
  var piece=fxSanitizePlacedPiece(action&&action.token,live,who.playerId);
  if(!piece){toast('Peça recusada: foto grande demais ou dados inválidos.');return false}
  var existing=(live.tokens||[]).filter(function(t){return t.id===piece.id})[0];
  if(existing&&(existing.hidden||(existing.ownerId&&existing.ownerId!==who.playerId))){
    toast('Peça recusada: já existe uma peça com esse nome de outro dono ou oculta.');
    return false;
  }
  var res=fxUpsertPiece(live,piece);
  fxMirrorPlaced(res.piece,null,{isLive:true});
  save();coreChanged();coreRender();
  toast(res.piece.name+' entrou na cena ao vivo “'+live.name+'” (foto de '+who.name+').');
  return true;
}
if(typeof handleHostMessage==='function'){
  var _fxHandleHostPlace=handleHostMessage;
  handleHostMessage=function(entry,msg){
    if(msg&&msg.kind==='fx-core-action'&&msg.action&&msg.action.type==='place'&&entry.identity){
      fxHostAcceptPlace(msg.action,entry.identity);return;
    }
    _fxHandleHostPlace(entry,msg);
  };
}
/* O botão diz o destino ANTES do toque. O rótulo original mora
   fora deste escopo (ui/11), então reescrevemos o texto no DOM. */
function fxRelabelPlaceButtons(){
  if(!fxCoreReady()||typeof document==='undefined')return;
  var dest=fxPlaceDestination(CORE.campaign.state,coreIsGm());
  if(!dest)return;
  $$('[data-act="token-place"]').forEach(function(btn){
    if(btn.textContent!==dest.buttonLabel)btn.textContent=dest.buttonLabel;
    btn.title='Destino: '+dest.label;
  });
}
document.addEventListener('click',function(e){
  var btn=e.target.closest&&e.target.closest('[data-act="token-place"]');
  if(!btn)return;
  var tk=S.tokens.filter(function(x){return x.id===btn.dataset.id})[0];
  if(!tk)return;
  /* captura: impede o caminho antigo (só gaveta) em ui/18 */
  e.preventDefault();e.stopPropagation();
  placePhotoToken(tk);
},true);
if(typeof MutationObserver!=='undefined'&&typeof document!=='undefined'&&document.body){
  new MutationObserver(function(){fxRelabelPlaceButtons()})
    .observe(document.body,{childList:true,subtree:true});
}
