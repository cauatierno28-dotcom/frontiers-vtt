/* Tabuleiro compartilhado (peças/pausa/trava) entre mestre e jogadores.
   Frente 14: editor de cenário e narrativa/palco removidos — dados
   antigos dessas áreas são ignorados na migração, sem abrir tela. */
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

