/* editor de cenário removido: dados antigos ficam guardados, sem abrir nada */
  if(!sc||!sc.id)return;
  var i=S.scenarios.findIndex(function(x){return x.id===sc.id});
  if(i>=0)S.scenarios[i]=sc;else S.scenarios.push(sc);
  save();
}
function receiveBoard(board){
  if(!board)return;
  S.board.placed=board.placed||S.board.placed;
  S.board.paused=!!board.paused;S.board.locked=!!board.locked;
  save();refreshAll();drawMapCanvas();
}
function broadcastBoard(){
  if(isHost()&&!curtainActive())broadcastFiltered(function(){return{kind:'fx-board',board:{placed:S.board.placed,paused:S.board.paused,locked:S.board.locked}}});
}
function hostAcceptMove(msg,who){
  var pl=S.board.placed.filter(function(p){return p.id===msg.placedId})[0];
  if(!pl)return;
  if(S.board.paused&&who.playerId!==ME.playerId)return;
  if(pl.locked||S.board.locked)return;
  if(pl.ownerId&&pl.ownerId!==who.playerId)return;
  if(S.board.moves.some(function(m){return m.opId===msg.opId}))return;
  pl.x=msg.x;pl.y=msg.y;
  S.board.moves.push({opId:msg.opId,placedId:msg.placedId,who:who.name,x:msg.x,y:msg.y,at:Date.now()});
  save();broadcastBoard();refreshAll();
}

/* ============================================================
   NARRATIVA COM DIREÇÃO DE CENA — preparação privada separada
   da apresentação ao vivo. Nada entra no palco só por existir:
   o mestre escolhe elenco, posição, nome público e saída.
   ============================================================ */
var NARR_TYPES=[['ilustracao','Ilustração em tela cheia'],['dialogo','Diálogo com retratos'],['pista','Descoberta de pista'],
  ['viagem','Viagem'],['local','Apresentação de local'],['confronto','Confronto'],['recap','Recapitulação']];
var NARR_BGS=[['','Sem fundo (verde-escuro)'],['assets/art/cena-cidade.webp','Cidade'],['assets/art/cena-taverna.webp','Taverna'],
  ['assets/art/cena-mansao.webp','Mansão'],['assets/art/cena-ritual.webp','Ritual'],['assets/art/map-floresta.webp','Floresta'],
  ['assets/art/map-masmorra.webp','Masmorra'],['assets/art/map-taverna.webp','Mapa da taverna'],['assets/art/map-pergaminho.webp','Pergaminho']];
function defaultCards(){
  return[
    {id:uid('card'),type:'local',title:'Porto sob chuva',bg:'assets/art/cena-cidade.webp',cast:[],line:'',caption:'O porto, a chuva e nenhuma ficha na tela.',
     gmNotes:'A causa do incêndio continua privada. Não revelar.',clockPublic:null,clockSecret:{label:'Sabotagem',value:1,max:4},clue:null,ambient:'chuva',transition:'fade'},
    {id:uid('card'),type:'dialogo',title:'A testemunha',bg:'assets/art/cena-taverna.webp',
     cast:[{tokenId:null,name:'Operária',publicName:'Operária',image:'assets/art/retrato-cleriga.webp',position:'centro',expression:'assustada',size:1,order:1,highlight:true,exit:''}],
     line:'“A roda girou sozinha.”',caption:'',gmNotes:'Revelar o bilhete só para Lia, se ela pedir.',
     clockPublic:null,clockSecret:null,clue:{text:'Bilhete: “Não foi acidente.”',toName:'Lia'},ambient:'taverna',transition:'fade'},
    {id:uid('card'),type:'pista',title:'A pressão sobe',bg:'assets/art/cena-ritual.webp',cast:[],line:'',caption:'A caldeira geme. Algo precisa ser feito.',
     gmNotes:'Se investigarem, abrir teste de Intelecto com o dado da ficha.',
     clockPublic:{label:'Pressão da caldeira',value:2,max:6},clockSecret:{label:'Sabotagem',value:1,max:4},clue:null,ambient:'caldeira',transition:'fade'},
    {id:uid('card'),type:'local',title:'Galeria',bg:'assets/art/map-masmorra.webp',cast:[],line:'',caption:'Pelo ponto de chegada. Os 41 PV, a dona do personagem e o bilhete continuam os mesmos.',
     gmNotes:'Diário público só com o que o mestre aprovar.',clockPublic:null,clockSecret:null,clue:null,ambient:'silencio',transition:'fade'}
  ];
}
function narrativeCards(){
  if(!S.narrative.cards){S.narrative.cards=defaultCards();save()}
  return S.narrative.cards;
}
function publicStagePayload(card){
  /* só o liberado viaja: sem roteiro, sem relógio secreto, sem pista alheia */
  return{id:card.id,type:card.type,title:card.title,bg:card.bg,
    cast:(card.cast||[]).map(function(c){return{name:c.publicName||c.name,image:c.image,position:c.position,expression:c.expression,size:c.size,order:c.order,highlight:c.highlight}}),
    line:card.line,caption:card.caption,clockPublic:card.clockPublic,ambient:card.ambient,transition:card.transition,at:Date.now()};
}
function publishCard(card){
  var payload=publicStagePayload(card);
  S.narrative.liveId=card.id;S.narrative.stage=payload;S.narrative.paused=false;save();
  if(isHost())broadcastFiltered(function(){return{kind:'fx-stage',stage:payload}});
  