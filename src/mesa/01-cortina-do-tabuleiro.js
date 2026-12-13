/* ---------- estado da camada ---------- */
var LSKEY='frontiers-plus-v1';
function defaultState(){return{v:2,roleMode:'auto',code:'',profile:'exploracao',
  dice:{color:'#9a5a28',ink:'#f2ead8',material:'brilhante',opacity:1,font:'Cinzel',outline:true,speed:1,volume:0.5,reduced:false,use2d:false},
  tray:{dock:(window.innerWidth<760?'bottom':'right'),size:480},
  panels:[],layouts:{exploracao:{},combate:{}},trackers:[],trash:[],
  tokens:[],board:{placed:[],paused:false,locked:false,budget:8,moves:[],fixedRulers:[],cam:{x:0,y:0,z:1}},
  notes:[],noteTrash:[],rolls:[],simRolls:[],opportunities:[],shared:{},whispers:[],reveals:[],
  settings:{legends:true,highContrast:false,reducedMotion:false,effects:true,volume:0.5,railCollapsed:false},
  ambience:{weather:'nenhum',light:'dia'},
  map:{image:null,name:'',w:0,h:0,visible:true,activeGridId:null,grids:[],pins:[]},
  plugins:{},autoLog:[],calendar:null,pdfs:[],music:{src:null,name:'',loop:true,playing:false,volume:0.7},
  boardCurtain:{hidden:false,at:0,revision:0},
  seq:0,lastReceipt:null};}
var S;
try{S=Object.assign(defaultState(),JSON.parse(localStorage.getItem(LSKEY)||'{}'))}catch(e){S=defaultState()}
if(!S.layouts)S.layouts={exploracao:{},combate:{}};
if(!S.ambience)S.ambience={weather:'nenhum',light:'dia'};
if(!S.settings)S.settings={legends:true,highContrast:false,reducedMotion:false,effects:true,volume:0.5,railCollapsed:false};
if(!S.plugins)S.plugins={};if(!Array.isArray(S.autoLog))S.autoLog=[];if(!Array.isArray(S.pdfs))S.pdfs=[];
if(!S.boardCurtain||typeof S.boardCurtain!=='object')S.boardCurtain={hidden:false,at:0,revision:0};
/* Frente 14 (migração segura): campanha antiga pode trazer dados da
   preparação/editor/narrativa. Eles são descartados aqui, uma vez, sem
   tocar mapa importado, tokens, ficha, notas, dados nem cortina. */
['prep','sceneToolsPublic','sharedNotebook','scenarios','activeScenarioId','narrative','library']
  .forEach(function(k){delete S[k]});
(S.trackers||[]).forEach(function(t){
  if(t.color2===undefined)t.color2='';if(t.labelTop===undefined)t.labelTop='';
  if(t.labelBottom===undefined)t.labelBottom='';if(!t.bigStep)t.bigStep=5;
  if(!t.die)t.die=12;if(t.bonus===undefined)t.bonus=0;if(t.explode===undefined)t.explode=false;
  if(t.showMax===undefined)t.showMax=true;
});
var saveTimer=null,saveState='Salvo neste aparelho';
function save(){saveState='Salvando neste aparelho…';clearTimeout(saveTimer);saveTimer=setTimeout(function(){
  try{localStorage.setItem(LSKEY,JSON.stringify(S));saveState='Salvo neste aparelho às '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}
  catch(e){saveState='Falha ao salvar neste aparelho (armazenamento cheio). Exporte uma cópia de recuperação.';
    if(!save._warned){save._warned=true;toast('Armazenamento cheio: não deu para salvar. Exporte uma cópia em Sessão.')}}
  /* nuvem: quem confirma é a revisão do servidor (núcleo 24 acompanha);
     aqui só avisamos que um envio começou — nunca "confirmado" por conta própria */
  if(window.__frontiersSaveSync&&window.__frontiersSaveSync.begin)window.__frontiersSaveSync.begin();
  var el=$('#fx-save-state');
  if(el)el.textContent=(window.__frontiersSaveSync&&window.__frontiersSaveSync.label)
    ?window.__frontiersSaveSync.label():saveState;
},180)}
/* ============================================================
   PAPEL ÚNICO (Frente 12) — uma fonte só para a interface inteira:
   o papel CONFIRMADO da sessão. Ordem de confiança:
   1. nuvem conectada: CLOUD.role (o servidor disse quem você é);
   2. mesa aberta no núcleo: convidado é jogador/espectador,
      dono da campanha neste aparelho é mestre (modo local
      aparelho-do-mestre continua valendo);
   3. fora de mesa: o modo local salvo (roleMode/CAMP).
   S.roleMode NUNCA manda sozinho dentro de uma sessão: o estado
   compartilhado do mestre já sobrescreveu S no aparelho do
   jogador (roleMode='mestre' viajando junto), e foi isso que fez
   a gaveta dizer "Você é o mestre" para quem era jogador — e a
   cortina nem aparecer para ele. */
function sessionRole(){
  if(typeof CLOUD!=='undefined'&&CLOUD&&CLOUD.on&&CLOUD.role){
    if(CLOUD.role==='mestre'||CLOUD.role==='comestre')return 'mestre';
    if(CLOUD.role==='espectador')return 'espectador';
    return 'jogador';
  }
  if(typeof CORE!=='undefined'&&CORE&&CORE.campaign){
    if(CORE.guest){
      var pub=window.__frontiersPublicJoin;
      if(pub&&pub.role==='espectador')return 'espectador';
      if(CORE.spectator)return 'espectador';
      return 'jogador';
    }
    if(typeof coreIsGm==='function')return coreIsGm()?'mestre':'jogador';
    return 'mestre'; /* campanha própria aberta neste aparelho */
  }
  if(S.roleMode==='mestre')return 'mestre';
  if(S.roleMode==='jogador')return 'jogador';
  return (!!CAMP.hostCode&&(!CAMP.guestCode||CAMP.guestCode===CAMP.hostCode))?'mestre':'jogador';
}
function isHost(){return sessionRole()==='mestre'}
function isSpectator(){return sessionRole()==='espectador'}
window.__frontiersSessionRole=sessionRole;
var _roleUiLast='';
function applyRoleUi(){
  var role=sessionRole();
  document.body.classList.toggle('fx-role-mestre',role==='mestre');
  document.body.classList.toggle('fx-role-jogador',role==='jogador');
  document.body.classList.toggle('fx-role-espectador',role==='espectador');
  document.body.dataset.fxRole=role;
  /* conserta o roleMode local contaminado pelo estado compartilhado,
     para ele não ressuscitar "mestre" no próximo carregamento */
  var inSession=(typeof CLOUD!=='undefined'&&CLOUD&&CLOUD.on&&CLOUD.role)||
    (typeof CORE!=='undefined'&&!!(CORE&&CORE.campaign));
  if(inSession){
    var expected=role==='mestre'?'mestre':'jogador';
    if(S.roleMode!==expected){S.roleMode=expected;save()}
  }
  /* espectador/jogador: o topo do núcleo (módulo 26) só conhece
     mestre/jogador; o rótulo certo entra aqui até ele usar sessionRole */
  if(role==='espectador'){
    var top=document.querySelector('.core-top .fx-muted');
    if(top&&top.textContent.indexOf('· jogador ·')>=0)
      top.textContent=top.textContent.replace('· jogador ·','· espectador (só leitura) ·');
    var sub=document.querySelector('#fx-sheet .fx-sub');
    if(sub&&sub.firstChild&&/Jogador/.test(sub.firstChild.textContent))
      sub.firstChild.textContent=sub.firstChild.textContent.replace('Jogador','Espectador (só leitura)');
  }
  if(role!==_roleUiLast){
    var first=_roleUiLast==='';
    _roleUiLast=role;
    if(!first){
      /* papel mudou (ex.: nuvem confirmou): redesenha trilho e gaveta
         para nenhum controle de mestre sobreviver na tela do jogador */
      if(typeof renderDock==='function')renderDock();
      if(typeof SHEET!=='undefined'&&SHEET.open&&typeof renderSheetBody==='function')renderSheetBody();
    }
  }
  return role;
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
  if(isHost())return false;
  if(curtainActive())return true;
  /* quem acabou de entrar: cobre a cena provisória (grade vazia)
     até a cena liberada chegar — nada de tabuleiro pela metade */
  if(typeof CORE!=='undefined'&&CORE&&CORE.campaign&&CORE.guest&&CORE.waiting)return true;
  return false;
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
  if(!hidden&&window.__frontiersPendingScene&&window.__frontiersPendingScene.apply){
    /* cena que chegou durante a pausa só entra em cena agora,
       já liberada — peça criada na pausa não aparece antes */
    window.__frontiersPendingScene.apply();
    c=curtainState();
  }
  c.hidden=!!hidden;c.at=at||Date.now();c.revision=revision||c.revision||0;
  if(c.hidden){purgeGuestBoard();if(!wasHidden)toast('O mestre está preparando a próxima cena…')}
  save();renderCurtain();renderDock();refreshAll();
}
function renderCurtain(){
  applyRoleUi();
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
  var waiting=show&&!curtainActive();
  var sig=(show?'1':'0')+'|'+(preview?'1':'0')+'|'+(waiting?'1':'0');
  if(el.dataset.sig!==sig){
    el.dataset.sig=sig;
    el.innerHTML='<div class="fx-curtain-card">'+
      '<svg class="fx-curtain-eye" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+
      '<path d="M3 12s3.2-5.5 9-5.5S21 12 21 12s-3.2 5.5-9 5.5S3 12 3 12Z"/><circle cx="12" cy="12" r="3"/><path d="m4 4 16 16"/></svg>'+
      '<h2>'+(waiting?'Entrando na mesa…':'O mestre está preparando a próxima cena')+'</h2>'+
      '<p>'+(waiting
        ?'A cena liberada aparece aqui assim que a mesa responder. Se demorar, confira o código e se o mestre já abriu a mesa.'
        :'Você não saiu da mesa: o tabuleiro volta já já. Enquanto isso, <b>Dados</b>, <b>Ficha</b> e <b>Chat</b> continuam na barra.')+'</p>'+
      (preview?'<span class="fx-pill warn">Prévia — é isto que os jogadores veem</span>'
        :'<div class="fx-curtain-actions"><button type="button" class="fx-btn small" data-fx-curtain-leave>Sair da mesa</button></div>')+
      '</div>';
  }
  el.classList.toggle('show',show);
  el.setAttribute('aria-hidden',show?'false':'true');
  document.body.classList.toggle('fx-curtain-on',show);
  /* cena principal fora de alcance enquanto a cortina está de pé:
     invisível (CSS) e inerte (teclado/toque), mesmo se alguma
     camada falhar. Dados/Ficha/Chat moram fora da cena e seguem. */
  var stage=document.querySelector('.core-stage');
  if(stage){
    if(show){stage.setAttribute('inert','');stage.setAttribute('aria-hidden','true');
      if(stage.contains(document.activeElement))document.activeElement.blur();}
    else{stage.removeAttribute('inert');stage.removeAttribute('aria-hidden')}
  }
}
/* sair da mesa a partir da cortina (a saída nunca fica coberta) */
document.addEventListener('click',function(e){
  var btn=e.target.closest&&e.target.closest('[data-fx-curtain-leave]');
  if(!btn)return;
  if(typeof coreLeaveTable==='function')coreLeaveTable();
  renderCurtain();
});
/* espectador é leitura: sem rolar, sem mexer em peça, sem salvar
   por cima. A validação de verdade é do servidor; isto é a
   interface não oferecer o que o papel não pode fazer. */
document.addEventListener('click',function(e){
  if(!isSpectator()||!e.target.closest)return;
  var blocked=e.target.closest('[data-act="roll"],[data-act="die-add"],[data-act="die-remove"],'+
    '[data-act="mod-inc"],[data-act="mod-dec"],[data-act="explode"],[data-act="dice-clear"],'+
    '[data-act="curtain-toggle"],[data-core-board="add-token"],'+
    '[data-core-board="fog"],[data-core-board="save"],[data-core-more="save"]');
  /* na peça selecionada, só "Fechar" é leitura; o resto é ação */
  var selBtn=e.target.closest('.core-selected button');
  if(selBtn&&selBtn.textContent.trim()!=='Fechar')blocked=selBtn;
  if(blocked){
    e.preventDefault();e.stopPropagation();
    toast('Você está como espectador: dá para assistir e ler, sem rolar nem mexer na mesa.');
  }
},true);
document.addEventListener('pointerdown',function(e){
  if(!isSpectator()||!e.target.closest)return;
  var tok=e.target.closest('.core-token');
  if(!tok)return;
  /* seleciona para ler, mas não arrasta a peça */
  e.stopPropagation();
  if(typeof CORE!=='undefined'&&CORE&&tok.dataset.token){
    CORE.selectedTokenId=tok.dataset.token;
    if(typeof coreRender==='function')coreRender();
  }
},true);
/* ============================================================
   LEITOR DE LIVRO (Frente 12) — o leitor mora na camada de cima
   (CSS) e aqui cuidamos do foco: entra no leitor ao abrir, fica
   preso nele (Tab circula), acompanha Anterior/Próxima quando a
   página troca e devolve o foco a quem abriu ao fechar. A barra
   de ferramentas dorme enquanto o livro está aberto (CSS via
   body.fx-reader-open), sem precisar recolher nada.
   ============================================================ */
var _readerReturnFocus=null,_readerLastAct='';
function readerFocusables(reader){
  return Array.prototype.slice.call(reader.querySelectorAll(
    'button:not([disabled]),[href],input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])'));
}
function syncReaderUi(){
  var reader=document.getElementById('fx-doc-reader');
  document.body.classList.toggle('fx-reader-open',!!reader);
  if(reader&&!reader.dataset.fxFocus){
    reader.dataset.fxFocus='1';
    if(!_readerReturnFocus&&document.activeElement&&document.activeElement!==document.body)
      _readerReturnFocus=document.activeElement;
    var target=(_readerLastAct&&reader.querySelector('[data-act="'+_readerLastAct+'"]:not([disabled])'))||
      reader.querySelector('[data-act="imm-doc-next"]:not([disabled])')||
      reader.querySelector('[data-act="imm-doc-close"]');
    if(target)target.focus({preventScroll:true});
  }
  if(!reader&&_readerReturnFocus){
    var back=_readerReturnFocus;_readerReturnFocus=null;_readerLastAct='';
    if(back.isConnected)back.focus({preventScroll:true});
  }
}
document.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('#fx-doc-reader [data-act]');
  if(b)_readerLastAct=b.dataset.act;
},true);
document.addEventListener('keydown',function(e){
  var reader=document.getElementById('fx-doc-reader');
  if(!reader)return;
  if(e.key==='Escape'){
    var close=reader.querySelector('[data-act="imm-doc-close"]');
    if(close){e.preventDefault();close.click()}
    return;
  }
  if(e.key!=='Tab')return;
  var items=readerFocusables(reader);
  if(!items.length)return;
  var first=items[0],last=items[items.length-1];
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
  else if(!reader.contains(document.activeElement)){e.preventDefault();first.focus()}
},true);
function watchReader(){
  if(typeof MutationObserver==='undefined'||!document.body)return;
  new MutationObserver(function(){syncReaderUi()})
    .observe(document.body,{childList:true});
  syncReaderUi();
}
if(document.body)watchReader();
else document.addEventListener('DOMContentLoaded',watchReader);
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
      