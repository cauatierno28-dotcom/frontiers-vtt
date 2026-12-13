/* ============================================================
   CADERNO, PISTAS E CAMPANHA — nota privada de verdade fica
   neste aparelho; compartilhar um trecho manda só o trecho.
   ============================================================ */
function newNote(over){
  return Object.assign({id:uid('nota'),title:'Nova nota',text:'',folder:'Pessoal',tags:'',favorite:false,pinned:false,
    audience:'privada',toName:'',refs:'',tasks:[],versions:[],status:'Rascunho',updatedAt:Date.now(),author:ME.name,pin:null},over||{});
}
function deliverNoteShare(share,who){
  /* autoridade entrega só a quem foi indicado (por nome na sala) */
  var delivered=false;
  broadcastFiltered(function(identity){
    if(share.toName&&identity.name.toLowerCase()!==String(share.toName).toLowerCase())return null;
    delivered=true;return{kind:'fx-note-share',share:share};
  });
  if(!share.toName||share.toName.toLowerCase()===ME.name.toLowerCase())receiveNoteShare(share);
  S.reveals.push({id:share.id,title:share.title,toName:share.toName||'grupo',from:who?who.name:ME.name,at:Date.now(),delivered:delivered});
  save();
}
function receiveNoteShare(share){
  if(!share||S.notes.some(function(n){return n.id===share.id}))return;
  S.notes.push(newNote({id:share.id,title:share.title,text:share.text,folder:'Recebidas',audience:'recebida',author:share.fromName||'',status:'Salvo'}));
  save();toast('Você recebeu: '+share.title);
  refreshAll();
}
function receiveWhisper(whisper,who){
  if(!whisper)return;
  if(isHost()){
    