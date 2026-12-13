/* pista vai só para a pessoa indicada */
  if(card.clue&&card.clue.text){
    deliverNoteShare({id:uid('pista'),title:'Pista revelada',text:card.clue.text,toName:card.clue.toName||'',fromName:ME.name,at:Date.now()},{playerId:ME.playerId,name:ME.name});
  }
  applyStage(payload,true);
}
function clearStage(){
  S.narrative.stage=null;S.narrative.liveId=null;save();
  if(isHost())broadcastFiltered(function(){return{kind:'fx-stage',stage:null}});
  applyStage(null,false);
}
function applyStage(stage,announce){
  S.narrative.stage=stage;save();
  var el=$('#fx-stage-live');
  if(!el)return;
  if(!stage){el.hidden=true;el.innerHTML='';return}
  el.hidden=false;
  el.className=S.settings.highContrast?'fx-hc':'';
  var cast=(stage.cast||[]).slice().sort(function(a,b){return(a.order||0)-(b.order||0)});
  el.innerHTML='<div class="fx-live-bg" style="'+(stage.bg?'background-image:url('+esc(stage.bg)+')':'background:radial-gradient(ellipse at 50% 30%,#1d4030,#07120d)')+'"></div>'+
    '<div class="fx-live-shade"></div>'+
    '<div class="fx-live-inner">'+
      '<p class="fx-pill copper" style="align-self:flex-start">Narrativa · '+esc((NARR_TYPES.filter(function(t){return t[0]===stage.type})[0]||['','Cena'])[1])+'</p>'+
      '<h2 class="fx-live-title">'+esc(stage.title)+'</h2>'+
      (cast.length?'<div class="fx-live-cast">'+cast.map(function(c){
        return '<figure class="'+(c.highlight?'spot':'dim')+'"><img src="'+esc(c.image||'assets/token-cavaleiro.jpg')+'" alt="'+esc(c.name)+'" style="width:'+(104*(c.size||1))+'px;height:'+(104*(c.size||1))+'px">'+
        '<figcaption>'+esc(c.name)+(c.expression?' · '+esc(c.expression):'')+'</figcaption></figure>'}).join('')+'</div>':'')+
      (stage.clockPublic?'<div class="fx-live-line" style="margin-bottom:10px"><strong>'+esc(stage.clockPublic.label)+' · '+stage.clockPublic.value+'/'+stage.clockPublic.max+'</strong>'+
        '<div class="fx-segs" style="margin-top:8px">'+Array.from({length:stage.clockPublic.max},function(_,i){return '<i class="'+(i<stage.clockPublic.value?'on':'')+'"></i>'}).join('')+'</div></div>':'')+
      (stage.line?'<div class="fx-live-line">'+esc(stage.line)+'</div>':'')+
      (S.settings.legends&&stage.caption?'<p style="font-size:17px;text-shadow:0 2px 10px #000;margin:12px 0 0">'+esc(stage.caption)+'</p>':'')+
    '</div>'+
    '<div class="fx-live-tools">'+
      '<button data-act="open-tray">Dados</button>'+
      '<button data-act="open-sheet" data-tab="caderno">Caderno</button>'+
      '<button data-act="stage-volume">Volume local</button>'+
      '<button data-act="stage-legends" aria-pressed="'+S.settings.legends+'">Legendas</button>'+
      '<button data-act="stage-contrast" aria-pressed="'+S.settings.highContrast+'">Alto contraste</button>'+
      '<button data-act="stage-motion" aria-pressed="'+S.settings.reducedMotion+'">Reduzir movimento</button>'+
      (isHost()?'<button data-act="stage-prev">Cartão anterior</button><button data-act="stage-next">Próximo cartão</button><button data-act="stage-clear">Apagar palco</button>'
        :'<button data-act="stage-hide">Recolher (voltar ao mapa)</button>')+
    '</div>';
  if(announce&&S.settings.effects)ambientSound(stage.ambient);
}
var AMBIENT={ctx:null,node:null};
function ambientSound(kind){
  stopAmbient();
  if(!kind||kind==='silencio'||!S.settings.volume)return;
  try{
    var ctx=AMBIENT.ctx||(AMBIENT.ctx=new (window.AudioContext||window.webkitAudioContext)());
    if(ctx.state==='suspended')ctx.resume();
    var buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
    var data=buffer.getChannelData(0),last=0;
    for(var i=0;i<data.length;i++){var white=Math.random()*2-1;last=(last+0.02*white)/1.02;data[i]=last*3.2}
    var src=ctx.createBufferSource();src.buffer=buffer;src.loop=true;
    var filter=ctx.createBiquadFilter();filter.type='lowpass';
    filter.frequency.value=kind==='chuva'?1400:kind==='caldeira'?320:700;
    var gain=ctx.createGain();gain.gain.value=S.settings.volume*0.14;
    src.connect(filter);filter.connect(gain);gain.connect(ctx.destination);src.start();
    AMBIENT.node={src:src,gain:gain};
  }catch(e){}
}
function stopAmbient(){if(AMBIENT.node){try{AMBIENT.node.src.stop()}catch(e){}AMBIENT.node=null}}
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
    