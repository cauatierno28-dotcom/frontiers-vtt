/* ---------- estado da camada ---------- */
var LSKEY='frontiers-plus-v1';
function defaultState(){return{v:2,roleMode:'auto',code:'',profile:'exploracao',
  dice:{color:'#9a5a28',ink:'#f2ead8',material:'brilhante',opacity:1,font:'Cinzel',outline:true,speed:1,volume:0.5,reduced:false,use2d:false},
  tray:{dock:(window.innerWidth<760?'bottom':'right'),size:480},
  panels:[],layouts:{exploracao:{},combate:{},narrativa:{}},trackers:[],trash:[],
  tokens:[],scenarios:[],activeScenarioId:null,board:{placed:[],paused:false,locked:false,budget:8,moves:[],fixedRulers:[],cam:{x:0,y:0,z:1}},
  narrative:{cards:null,liveId:null,nextId:null,stage:null,paused:false},
  notes:[],noteTrash:[],rolls:[],simRolls:[],opportunities:[],shared:{},whispers:[],reveals:[],
  settings:{legends:true,highContrast:false,reducedMotion:false,effects:true,volume:0.5,railCollapsed:false},
  ambience:{weather:'nenhum',light:'dia'},
  map:{image:null,name:'',w:0,h:0,visible:true,activeGridId:null,grids:[],pins:[]},
  plugins:{},autoLog:[],calendar:null,pdfs:[],music:{src:null,name:'',loop:true,playing:false,volume:0.7},
  boardCurtain:{hidden:false,at:0,revision:0},
  seq:0,lastReceipt:null};}
var S;
try{S=Object.assign(defaultState(),JSON.parse(localStorage.getItem(LSKEY)||'{}'))}catch(e){S=defaultState()}
if(!S.layouts)S.layouts={exploracao:{},combate:{},narrativa:{}};
if(!S.ambience)S.ambience={weather:'nenhum',light:'dia'};
if(!S.settings)S.settings={legends:true,highContrast:false,reducedMotion:false,effects:true,volume:0.5,railCollapsed:false};
if(!S.plugins)S.plugins={};if(!Array.isArray(S.autoLog))S.autoLog=[];if(!Array.isArray(S.pdfs))S.pdfs=[];
if(!S.boardCurtain||typeof S.boardCurtain!=='object')S.boardCurtain={hidden:false,at:0,revision:0};
(S.trackers||[]).forEach(function(t){
  if(t.color2===undefined)t.color2='';if(t.labelTop===undefined)t.labelTop='';
  if(t.labelBottom===undefined)t.labelBottom='';if(!t.bigStep)t.bigStep=5;
  if(!t.die)t.die=12;if(t.bonus===undefined)t.bonus=0;if(t.explode===undefined)t.explode=false;
  if(t.showMax===undefined)t.showMax=true;
});
var saveTimer=null,saveState='Salvo';
function save(){saveState='Salvando…';clearTimeout(saveTimer);saveTimer=setTimeout(function(){
  try{localStorage.setItem(LSKEY,JSON.stringify(S));saveState='Salvo às '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}
  catch(e){saveState='Falha ao salvar (armazenamento cheio). Exporte uma cópia de recuperação.';
    if(!save._warned){save._warned=true;toast('Armazenamento cheio: não deu para salvar. Exporte uma cópia em Sessão.')}}
  var el=$('#fx-save-state');if(el)el.textContent=saveState;
},180)}
function isHost(){
  if(S.roleMode==='mestre')return true;if(S.roleMode==='jogador')return false;
  return !!CAMP.hostCode&&(!CAMP.guestCode||CAMP.guestCode===CAMP.hostCode);
}
function roomCode(){return (S.code||(isHost()?CAMP.hostCode:CAMP.guestCode)||'').toUpperCase().replace(/[^A-Z0-9]/g,'')}
/* ============================================================
   CORTINA DO TABULEIRO — o tabuleiro INTEIRO some para os
   jogadores (não é o grid: o grid tem o botão dele, separado).
   O mestre oculta, prepara a próxima sala/mapa/tokens sem
   spoiler nenhum e mostra tudo de uma vez. Enquanto oculto,
   nenhum dado do próximo tabuleiro é enviado aos jogadores:
   mapa e peças são retidos na origem e o que o jogador tinha
   na tela é limpo do aparelho dele.
   ============================================================ */
function curtainState(){
  if(!S.boardCurtain||typeof S.boardCurtain!=='object')S.boardCurtain={hidden:false,at:0,revision:0};
  return S.boardCurtain;
}
function curtainActive(){return !!curtainState().hidden}
function playerSeesCurtain(){
  var bridge=window.__frontiersBoardCurtain;
  if(bridge&&bridge.playerView)return !!bridge.hidden; /* "ver como jogador" / TV */
  return curtainActive()&&!isHost();
}
function emptyGuestMap(){
  var g=defaultGrids()[0];
  return{image:null,name:'',w:0,h:0,visible:false,activeGridId:g.id,grids:[g],pins:[],overlay:null,curtain:true};
}
function mapForGuest(){return curtainActive()?emptyGuestMap():ensureMap()}
function boardForGuest(){
  if(curtainActive())return{placed:[],paused:!!S.board.paused,locked:!!S.board.locked,curtain:true};
  return{placed:S.board.placed,paused:S.board.paused,locked:S.board.locked};
}
function purgeGuestBoard(){
  S.map=emptyGuestMap();ensureMap();
  S.board.placed=[];S.board.fixedRulers=[];
  if(typeof MAPUI!=='undefined'&&MAPUI){MAPUI.area=null;MAPUI.ruler=null}
}
var CURTAIN_SYNCING=false;
function setBoardCurtain(hidden){
  if(!isHost()){toast('Quem oculta e mostra o tabuleiro é o mestre.');return}
  var c=curtainState();
  if(!!c.hidden===!!hidden){renderCurtain();renderDock();return}
  c.hidden=!!hidden;c.at=Date.now();c.revision=(c.revision||0)+1;save();
  CURTAIN_SYNCING=true;
  try{
    var bridge=window.__frontiersBoardCurtain;
    if(bridge&&bridge.commit)bridge.commit(c.hidden,c.at);
  }catch(e){}
  CURTAIN_SYNCING=false;
  if(c.hidden){
    /* só o aviso da cortina viaja; mapa, tokens, clima e música ficam retidos */
    broadcastFiltered(function(){return{kind:'fx-curtain',hidden:true,at:c.at,revision:c.revision}});
    toast('Tabuleiro oculto. Os jogadores veem só a tela de espera — prepare a próxima cena sem spoiler. Mostrar traz tudo de volta.');
    autoLog('Tabuleiro oculto dos jogadores');
  }else{
    /* primeiro os dados novos (ainda sob a cortina), depois levanta:
       o jogador vê o tabuleiro novo de uma vez, com transição suave */
    broadcastMap();broadcastBoard();applyAmbience(true);broadcastMusic();
    broadcastFiltered(function(){return{kind:'fx-curtain',hidden:false,at:c.at,revision:c.revision}});
    toast('Tabuleiro mostrado — todo mundo está vendo a nova cena.');
    autoLog('Tabuleiro mostrado aos jogadores');
  }
  renderDock();renderCurtain();
  if(SHEET.open)renderSheetBody();
}
function receiveCurtain(hidden,at,revision){
  var c=curtainState();
  var wasHidden=!!c.hidden;
  c.hidden=!!hidden;c.at=at||Date.now();c.revision=revision||c.revision||0;
  if(c.hidden){purgeGuestBoard();if(!wasHidden)toast('O mestre está preparando a próxima cena…')}
  save();renderCurtain();renderDock();refreshAll();
}
function renderCurtain(){
  var el=$('#fx-curtain');
  if(!el){
    el=document.createElement('div');el.id='fx-curtain';
    el.setAttribute('role','status');el.setAttribute('aria-live','polite');
    document.body.appendChild(el);
  }
  var landing=!!document.querySelector('input[aria-label="Código da mesa"]');
  var show=playerSeesCurtain()&&!landing;
  var bridge=window.__frontiersBoardCurtain;
  var preview=!!(bridge&&bridge.playerView&&isHost());
  var sig=(show?'1':'0')+'|'+(preview?'1':'0');
  if(el.dataset.sig!==sig){
    el.dataset.sig=sig;
    el.innerHTML='<div class="fx-curtain-card">'+
      '<svg class="fx-curtain-eye" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+
      '<path d="M3 12s3.2-5.5 9-5.5S21 12 21 12s-3.2 5.5-9 5.5S3 12 3 12Z"/><circle cx="12" cy="12" r="3"/><path d="m4 4 16 16"/></svg>'+
      '<h2>O mestre está preparando a próxima cena</h2>'+
      '<p>Você não saiu da mesa: o tabuleiro volta já já. Enquanto isso, <b>Dados</b>, <b>Minha mesa</b> e <b>Caderno</b> continuam no trilho ao lado.</p>'+
      (preview?'<span class="fx-pill warn">Prévia — é isto que os jogadores veem</span>':'')+
      '</div>';
  }
  el.classList.toggle('show',show);
  document.body.classList.toggle('fx-curtain-on',show);
}
var CURTAIN_REVEAL_TIMER=null;
function syncCurtainFromBridge(){
  var bridge=window.__frontiersBoardCurtain;
  if(!bridge||CURTAIN_SYNCING)return;
  var c=curtainState();
  if(isHost()&&!bridge.playerView){
    if(!!bridge.hidden!==!!c.hidden){
      if((bridge.at||0)>(c.at||0))setBoardCurtain(!!bridge.hidden); /* toggled no painel Cenas */
      else if(bridge.commit){CURTAIN_SYNCING=true;try{bridge.commit(!!c.hidden,c.at)}catch(e){}CURTAIN_SYNCING=false}
    }
  }else if(!isHost()){
    if(bridge.hidden&&!c.hidden)receiveCurtain(true,bridge.at,bridge.revision);
    else if(!bridge.hidden&&c.hidden&&!CURTAIN_REVEAL_TIMER){
      