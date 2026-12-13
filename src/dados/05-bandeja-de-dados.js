/* ============================================================
   SISTEMA ÚNICO DE DADOS — a única porta de rolagem do site.
   Ficha, atributo, combate, iniciativa, macros, compêndio e
   Gênesis chamam window.__frontiersDice.roll: abre a bandeja,
   pede o registro oficial à autoridade, anima na bandeja e
   devolve o registro. Sem autoridade, erro claro — nunca um
   sorteio local disfarçado de oficial.
   ============================================================ */
function normalizeRoll(rec){
  var faces=[],crit=null;
  (rec.faces||[]).forEach(function(f){
    f.chain.forEach(function(v){faces.push(v)});
    if(f.sides===20&&f.chain.length){
      var kept=f.discarded?null:f.chain[0];
      if(kept===20)crit='crit';else if(kept===1&&crit!=='crit')crit='fumble';
    }
  });
  var detail=(rec.faces||[]).map(function(f){
    return 'd'+f.sides+' ['+f.chain.join(', ')+']'+(f.discarded?' (descartado)':'');
  }).join(' ')+(rec.modifier?(rec.modifier>0?' +'+rec.modifier:' '+rec.modifier):'');
  return{id:rec.id,formula:rec.formula,total:rec.total,faces:faces,faceEntries:rec.faces||[],
    modifier:rec.modifier||0,crit:crit,detail:detail,record:rec};
}
function rollFromApp(formula,opts){
  opts=opts||{};
  var audience=(opts.audience==='mestre'||opts.audience==='reservada')?'reservada'
    :(opts.audience==='cega'?'cega':'publica');
  openTray({formula:formula,character:opts.character||'',reason:opts.reason||'',
    origin:opts.origin||'mesa',audience:audience,opportunityId:null});
  var req={requestId:uid('pedido'),formula:formula,character:opts.character||'',
    reason:opts.reason||'',audience:audience,origin:opts.origin||'mesa',
    rule:opts.rule||'Mesa livre'};
  setTrayStatus('','');
  return requestOfficialRoll(req).then(function(rec){
    autoLog('Rolagem '+rec.id+': '+rec.formula+' = '+rec.total+(rec.reason?' ('+rec.reason+')':''));
    showReceipt(rec);
    return normalizeRoll(rec);
  }).catch(function(err){
    setTrayStatus(err.message,'bad');toast(err.message);throw err;
  });
}
window.__frontiersDice={
  roll:function(formula,opts){return rollFromApp(formula,opts)},
  validate:function(formula){try{parseFormula(formula);return true}catch(e){return false}},
  open:function(prefill){openTray(prefill||{})}
};
function annulRoll(recId,reason){
  if(!isHost()){toast('Só a autoridade (mestre anfitrião) anula registros — e a anulação vira um novo evento.');return}
  var rec=S.rolls.filter(function(r){return r.id===recId})[0];if(!rec)return;
  rec.annulled=true;rec.annulReason=reason||'';
  S.seq=(S.seq||0)+1;
  var ev={id:'#'+String(S.seq).padStart(3,'0'),requestId:uid('anulacao'),seq:S.seq,at:Date.now(),authorId:ME.playerId,authorName:ME.name,
    character:'',reason:'Anulação de '+recId+(reason?': '+reason:''),origin:'correção',formula:'—',faces:[],modifier:0,total:null,
    audience:rec.audience,rule:rec.rule,free:false,linkedTo:recId,annulmentOf:recId};
  S.rolls.push(ev);save();distributeRoll(ev);refreshAll();
}

/* ============================================================
   BANDEJA DE DADOS — seleção, área física e recibo separados.
   A animação representa o registro já confirmado; o gesto muda
   só a trajetória visual, nunca a probabilidade.
   ============================================================ */
var TRAY={open:false,counts:{20:1},modifier:0,explode:false,mode:null,audience:'publica',character:'',reason:'',origin:'bandeja',showSettings:false,showHistory:false,
  opportunityId:null,queue:[],animating:false,skip:false,status:'',statusKind:'',sim:false,three:null,
  lastRequest:null,overlayFormula:null,throwVec:null,currentRec:null};
/* Vantagem/desvantagem (Frente 13): vale para a seleção 1d20 e vira a
   fórmula oficial 2d20kh1 / 2d20kl1 — o servidor sorteia os dois dados,
   descarta um e registra os dois; nada é decidido no aparelho. Se a
   seleção deixar de ser 1d20, o modo simplesmente não se aplica. */
function trayModeActive(){
  if(!TRAY.mode)return null;
  var keys=Object.keys(TRAY.counts).filter(function(s){return TRAY.counts[s]>0});
  return (keys.length===1&&keys[0]==='20'&&TRAY.counts[20]===1)?TRAY.mode:null;
}
function trayFormula(){
  var mod=TRAY.modifier?(TRAY.modifier>0?'+'+TRAY.modifier:String(TRAY.modifier)):'';
  var mode=trayModeActive();
  if(mode)return '2d20'+(mode==='vantagem'?'kh1':'kl1')+mod;
  var parts=Object.keys(TRAY.counts).filter(function(s){return TRAY.counts[s]>0}).map(function(s){
    return TRAY.counts[s]+'d'+s+(TRAY.explode?'!':'')});
  if(!parts.length)parts=['1d20'];
  return parts.join('+')+mod;
}
var AUDIENCE_META={
  publica:{label:'Todos veem',short:'Pública',next:'reservada',
    title:'Olho aberto: todo mundo vê o resultado. Toque para reservar.'},
  reservada:{label:'Eu + mestre',short:'Reservada',next:'cega',
    title:'Reservada: só você e o mestre veem. Toque para cega.'},
  cega:{label:'Só o mestre',short:'Cega',next:'publica',
    title:'Cega: só o mestre vê; você recebe o comprovante. Toque para pública.'}};
function eyeSvg(audience){
  var slash=audience==='cega'?'<line x1="4" y1="20" x2="20" y2="4"/>':'';
  var pupil=audience==='publica'?'<circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none"/>'
    :'<circle cx="12" cy="12" r="3.2"/>';
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/>'+pupil+slash+'</svg>';
}
function setTrayStatus(msg,kind){TRAY.status=msg;TRAY.statusKind=kind||'';var el=$('#fx-tray-status');if(el){el.textContent=msg;el.className='fx-pill '+(kind||'');el.style.display=msg?'':'none'}}
function openTray(prefill){
  refreshCamp();
  if(prefill){
    if(prefill.formula){try{var p=parseFormula(prefill.formula);TRAY.counts={};TRAY.mode=null;
      var only=p.terms.length===1?p.terms[0]:null;
      if(only&&only.sides===20&&only.count===2&&only.keepN===1&&(only.keep==='kh'||only.keep==='kl')){
        TRAY.counts={20:1};TRAY.mode=only.keep==='kh'?'vantagem':'desvantagem';TRAY.explode=false;
      }else p.terms.forEach(function(t){TRAY.counts[t.sides]=(TRAY.counts[t.sides]||0)+t.count;if(t.explode)TRAY.explode=true});
      TRAY.modifier=p.modifier}catch(e){}}
    if(prefill.character!=null)TRAY.character=prefill.character;
    if(prefill.reason!=null)TRAY.reason=prefill.reason;
    if(prefill.origin)TRAY.origin=prefill.origin;
    if(prefill.audience)TRAY.audience=prefill.audience;
    if(prefill.opportunityId!==undefined)TRAY.opportunityId=prefill.opportunityId;
    if(prefill.settings)TRAY.showSettings=true;
  }
  /* bandeja acompanha a tela: gaveta embaixo no celular, lateral no PC,
     a menos que a pessoa tenha escolhido a posição nos ajustes */
  if(!S.tray.userSet)S.tray.dock=window.innerWidth<760?'bottom':'right';
  TRAY.open=true;closeSheet();renderTray();
  var el=$('#fx-tray');if(el)el.hidden=false;
}
function closeTray(){TRAY.open=false;var el=$('#fx-tray');if(el)el.hidden=true;
  /* fecha = solta a GPU: contexto WebGL não fica vivo atrás da mesa */
  var stage=$('#fx-stage');
  if(stage&&stage._fxRenderer){try{stage._fxRenderer.dispose()}catch(e){}
    if(stage._fxRenderer.domElement)stage._fxRenderer.domElement.remove();stage._fxRenderer=null}
  renderDock()}
function myOpportunities(){return S.opportunities.filter(function(o){return o.toId===ME.playerId&&!o.usedAt})}
function dieShapeSvg(sides){
  var pts={4:'12,3 21,20 3,20',6:'4,4 20,4 20,20 4,20',8:'12,2 21,12 12,22 3,12',
    10:'12,2 20,9 16,21 8,21 4,9',12:'12,2 21,9 17.5,20 6.5,20 3,9',
    20:'12,2 20.5,7 20.5,17 12,22 3.5,17 3.5,7',100:'12,2 20,9 16,21 8,21 4,9'}[sides];
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="'+pts+'"/></svg>';
}
function restingDiceHtml(){
  var pieces=[];
  DICE_SIDES.forEach(function(s){
    var n=TRAY.counts[s]||0;
    for(var i=0;i<Math.min(n,8);i++)pieces.push(s);
  });
  if(!pieces.length)return '';
  return '<div class="fx-rest-dice" aria-hidden="true">'+pieces.map(function(s){
    return '<span class="fx-rest-die" style="--die:'+esc(S.dice.color||'#9a5a28')+'">'+dieShapeSvg(s)+'<em>d'+s+'</em></span>';
  }).join('')+'</div>';
}
function renderTray(){
  var el=$('#fx-tray');if(!el)return;
  /* Frente 13: o palco (canvas 3D + dados parados + total grande) é
     PRESERVADO entre renders — tocar num dado da coluna não apaga a
     rolagem anterior nem recria o contexto WebGL. */
  var oldStage=el.querySelector('#fx-stage');
  el.className='dock-'+S.tray.dock+' fx13';
  if(S.tray.dock!=='bottom')el.style.width='min('+Math.max(S.tray.size,520)+'px,100vw)';else el.style.width='';
  var formula=trayFormula();
  var mode=trayModeActive();
  var opps=myOpportunities();
  var opp=TRAY.opportunityId?S.opportunities.filter(function(o){return o.id===TRAY.opportunityId})[0]:null;
  var offline=!isHost()&&NET.status!=='conectado';
  var diceColors=['#20262e','#9a5a28','#c0392b','#2f7d5b','#2b5fc7','#7d3ff2','#e8b64c','#f2ead8'];
  var aud=AUDIENCE_META[TRAY.audience]||AUDIENCE_META.publica;
  el.innerHTML=
  '<div class="fx-tray-top"><div class="fx-row" style="justify-content:space-between;align-items:center;gap:8px">'+
    '<div class="fx-formula">'+esc(opp?opp.formula:formula)+
      (opp?'<span class="fx-tray-reason">Teste do mestre: '+esc(opp.label)+(opp.cost?' · custo '+esc(opp.cost):'')+'</span>'
        :(TRAY.reason?'<span class="fx-tray-reason">'+esc(TRAY.reason)+(TRAY.character?' · '+esc(TRAY.character):'')+'</span>':''))+
    '</div>'+
    '<span class="fx13-topbtns">'+
      '<button type="button" class="fx13-eye aud-'+esc(TRAY.audience)+'" data-act="fx13-eye" aria-label="'+esc(aud.title)+'" title="'+esc(aud.title)+'">'+eyeSvg(TRAY.audience)+'<span>'+esc(aud.short)+'</span></button>'+
      '<button type="button" class="fx-icon-btn" data-act="tray-history" aria-pressed="'+(!!TRAY.showHistory)+'" aria-label="Histórico de rolagens" title="Histórico oficial">↺</button>'+
      '<button type="button" class="fx-icon-btn" data-act="tray-settings" aria-pressed="'+(!!TRAY.showSettings)+'" aria-label="Cor e ajustes dos dados" title="Ajustes">⚙</button>'+
      '<button class="fx-x" data-act="tray-close" aria-label="Fechar dados">×</button>'+
    '</span></div>'+
    (offline?'<div class="fx-pill warn" style="margin-top:4px">Sem conexão com o mestre — rolagem oficial indisponível</div>':'')+
    '<span id="fx-tray-status" class="fx-pill '+esc(TRAY.statusKind)+'" style="'+(TRAY.status?'':'display:none')+'">'+esc(TRAY.status)+'</span>'+
  '</div>'+
  '<div class="fx13-main">'+
    '<div class="fx-stage" id="fx-stage" aria-label="Mesa dos dados">'+
      '<div class="fx-total-overlay" id="fx-total-overlay" aria-hidden="true"></div>'+
      restingDiceHtml()+
      '<div class="fx-stage-hint" id="fx-stage-hint">O dado já vem pronto ('+esc(opp?opp.formula:formula)+') — toque em Rolar</div></div>'+
    '<div class="fx13-rail" role="group" aria-label="Escolher dados: toque para adicionar">'+
      DICE_SIDES.map(function(s){
        var n=TRAY.counts[s]||0;
        return '<span class="fx-die-wrap">'+
          '<button type="button" class="fx-die-tile'+(n?' on':'')+'" data-act="die-add" data-sides="'+s+'" aria-label="Adicionar d'+s+(n?' (já tem '+n+')':'')+'">'+
            dieShapeSvg(s)+'<span>d'+s+'</span>'+(n?'<span class="fx-die-count">×'+n+'</span>':'')+'</button>'+
          (n?'<button type="button" class="fx-die-minus" data-act="die-remove" data-sides="'+s+'" aria-label="Tirar um d'+s+'">−</button>':'')+
          '</span>';
      }).join('')+
    '</div>'+
  '</div>'+
  '<div class="fx-receipt" id="fx-receipt" aria-live="polite">'+receiptHtml(S.lastReceipt)+'</div>'+
  '<div class="fx-tray-actions">'+
    '<span class="fx-mod-stepper" role="group" aria-label="Bônus">'+
      '<button type="button" data-act="mod-dec" aria-label="Bônus menos 1">−</button>'+
      '<span>'+(TRAY.modifier>0?'+':'')+TRAY.modifier+'</span>'+
      '<button type="button" data-act="mod-inc" aria-label="Bônus mais 1">+</button></span>'+
    '<button type="button" class="fx-chip fx13-mode'+(mode==='vantagem'?' on':'')+'" data-act="fx13-adv" aria-pressed="'+(mode==='vantagem')+'" title="Vantagem: rola 2d20 e fica o maior (os dois ficam no registro)">Vantagem</button>'+
    '<button type="button" class="fx-chip fx13-mode'+(mode==='desvantagem'?' on':'')+'" data-act="fx13-dis" aria-pressed="'+(mode==='desvantagem')+'" title="Desvantagem: rola 2d20 e fica o menor (os dois ficam no registro)">Desvantagem</button>'+
    '<button type="button" class="fx-chip" data-act="explode" aria-pressed="'+TRAY.explode+'" title="Dado explosivo: tirou o máximo, rola de novo e soma">Explosivo !</button>'+
    '<button type="button" class="fx-chip" data-act="dice-clear">Limpar</button>'+
  '</div>'+
  (opps.length&&!opp?'<div class="fx-row" style="padding:0 14px 10px;flex-wrap:wrap">'+opps.map(function(o){
      return '<button class="fx-btn small primary" data-act="opp-use" data-id="'+o.id+'">Teste do mestre: '+esc(o.label)+' · '+esc(o.formula)+'</button>'}).join('')+'</div>':'')+
  (TRAY.showSettings?
    '<div class="fx-tray-panel">'+
      '<div class="fx-field">Cor do meu conjunto<div class="fx-sympick">'+
        diceColors.map(function(c){
          return '<button type="button" class="fx-colorpick" data-act="dice-color-pick" data-color="'+c+'" aria-pressed="'+(S.dice.color===c)+'" aria-label="Dados na cor '+c+'" style="background:'+c+'"></button>';
        }).join('')+
        '<input type="color" id="fx-dice-color" value="'+esc(S.dice.color)+'" aria-label="Cor personalizada" style="width:52px;height:40px;padding:2px"></div></div>'+
      '<div class="fx-grid2" style="margin-top:8px">'+
        '<label class="fx-field">Material<select id="fx-dice-material">'+
          ['brilhante','fosco','metal','vidro','gelatina','glitter','pedra'].map(function(m){return '<option '+(S.dice.material===m?'selected':'')+'>'+m+'</option>'}).join('')+'</select></label>'+
        '<label class="fx-field">Quem vê o resultado<select id="fx-audience">'+
          [['publica','Todo mundo'],['reservada','Só eu e o mestre'],['cega','Cega (só o mestre)']].map(function(o){
            return '<option value="'+o[0]+'"'+(TRAY.audience===o[0]?' selected':'')+'>'+o[1]+'</option>'}).join('')+'</select></label>'+
        '<label class="fx-field">Posição<select id="fx-tray-dock">'+
          [['bottom','Embaixo'],['right','Direita'],['left','Esquerda']].map(function(o){return '<option value="'+o[0]+'" '+(S.tray.dock===o[0]?'selected':'')+'>'+o[1]+'</option>'}).join('')+'</select></label>'+
        '<label class="fx-field">Volume<input type="range" id="fx-dice-volume" min="0" max="1" step="0.1" value="'+S.dice.volume+'"></label>'+
      '</div>'+
      '<div class="fx-row" style="margin-top:8px">'+
        '<button class="fx-chip" data-act="dice-2d" aria-pressed="'+S.dice.use2d+'">Dados 2D</button>'+
        '<button class="fx-chip" data-act="dice-reduced" aria-pressed="'+S.dice.reduced+'">Movimento reduzido</button>'+
        '<button class="fx-chip" data-act="roll-sim">Treinar (sem valer)</button>'+
      '</div>'+
      '<p class="fx-muted" style="margin:8px 0 0">Cada número tem a mesma chance: no d20, 5% para cada face. Sem memória, sem piedade — repetiu, foi sorte mesmo.</p>'+
    '</div>':'')+
  (TRAY.showHistory?
    '<div class="fx-tray-panel">'+
      '<label class="fx-field">Buscar no histórico<input id="fx-roll-search" placeholder="nome, motivo, fórmula…"></label>'+
      '<div id="fx-roll-history" style="margin-top:8px">'+rollHistoryHtml('')+'</div>'+
    '</div>':'')+
  '<div class="fx-rollbar">'+
    (TRAY.lastRequest&&!opp?'<button type="button" class="fx-btn fx13-reroll" data-act="fx13-reroll" aria-label="Rerrolar '+esc(TRAY.lastRequest.formula)+' de novo" title="Rerrolar a última fórmula (nova rolagem oficial, a anterior continua no histórico)">↻</button>':'')+
    '<button class="fx-btn primary fx-roll-main" data-act="roll">Rolar '+esc(opp?opp.formula:formula)+'</button></div>';
  /* devolve o palco preservado no lugar do palco novo vazio */
  if(oldStage){
    var fresh=el.querySelector('#fx-stage');
    if(fresh&&fresh!==oldStage)fresh.replaceWith(oldStage);
    var hint=oldStage.querySelector('#fx-stage-hint');
    if(hint&&!TRAY.animating)hint.textContent='O dado já vem pronto ('+(opp?opp.formula:formula)+') — toque em Rolar';
    var rest=oldStage.querySelector('.fx-rest-dice');
    if(rest&&!oldStage.querySelector('canvas'))rest.outerHTML=restingDiceHtml();
    /* total grande some se a seleção mudou depois da rolagem */
    if(!TRAY.animating&&TRAY.overlayFormula&&TRAY.overlayFormula!==formula){
      var ov=oldStage.querySelector('#fx-total-overlay');
      if(ov){ov.textContent='';ov.classList.remove('show')}TRAY.overlayFormula=null;
    }
  }
  bindStage();bindTrayActions(el);
  var search=$('#fx-roll-search');
  if(search)search.addEventListener('input',function(){$('#fx-roll-history').innerHTML=rollHistoryHtml(search.value)});
  var audSel=$('#fx-audience');
  if(audSel)audSel.addEventListener('change',function(){TRAY.audience=audSel.value;renderTray()});
}
/* Ações próprias da bandeja (Frente 13), ligadas uma vez no elemento
   que sobrevive aos renders. Espectador não rola nem muda o olho. */
function bindTrayActions(el){
  if(el.dataset.fx13Bound)return;el.dataset.fx13Bound='1';
  el.addEventListener('click',function(e){
    var btn=e.target.closest&&e.target.closest('[data-act^="fx13-"]');
    if(!btn)return;
    if(typeof isSpectator==='function'&&isSpectator()){
      toast('Você está como espectador: dá para assistir e ler, sem rolar nem mexer na mesa.');return;
    }
    var act=btn.dataset.act;
    if(TRAY.opportunityId&&(act==='fx13-eye'||act==='fx13-adv'||act==='fx13-dis')){
      toast('Teste do mestre: fórmula e sigilo já vêm definidos. Role ou feche a bandeja.');return;
    }
    if(act==='fx13-eye'){
      TRAY.audience=(AUDIENCE_META[TRAY.audience]||AUDIENCE_META.publica).next;
      renderTray();
    }else if(act==='fx13-adv'||act==='fx13-dis'){
      var want=act==='fx13-adv'?'vantagem':'desvantagem';
      if(trayModeActive()===want){TRAY.mode=null}
      else{TRAY.mode=want;TRAY.counts={20:1};TRAY.explode=false;TRAY.opportunityId=null}
      renderTray();
    }else if(act==='fx13-reroll'){
      rerollLast();
    }
  });
}
function rerollLast(){
  /* 1 toque = mesma fórmula/olho de novo, como NOVA rolagem oficial
     (requestId novo; a anterior continua no histórico). */
  var last=TRAY.lastRequest;if(!last||TRAY.animating||TRAY.pendingRoll)return;
  TRAY.pendingRoll=true;
  var req={requestId:uid('pedido'),formula:last.formula,character:last.character||'',
    reason:last.reason||'',audience:last.audience||TRAY.audience,
    origin:last.origin||'bandeja',opportunityId:null,rule:'Mesa livre'};
  setTrayStatus('','');
  requestOfficialRoll(req).then(function(rec){
    TRAY.pendingRoll=false;
    autoLog('Rolagem '+rec.id+': '+rec.formula+' = '+rec.total+(rec.reason?' ('+rec.reason+')':''));
    showReceipt(rec);
  }).catch(function(err){TRAY.pendingRoll=false;setTrayStatus(err.message,'bad');toast(err.message)});
}
function receiptHtml(rec){
  if(!rec)return '<span class="fx-muted">Sua primeira rolagem aparece aqui, com a face de cima como resultado.</span>';
  if(rec.receiptOnly)return '<strong>'+esc(rec.id)+'</strong> · registrada para o mestre'+(rec.held?' (aguardando revelação)':'');
  if(rec.annulmentOf)return '<strong>'+esc(rec.id)+'</strong> · '+esc(rec.reason);
  var faces=(rec.faces||[]).map(function(f){
    return '<span class="fx-face-pill'+(f.discarded?' discarded':'')+'">d'+f.sides+' '+(f.display||f.chain.join('→'))+'</span>'}).join('');
  return '<span class="fx-total">'+(rec.total==null?'—':rec.total)+'</span>'+
    '<span class="fx-receipt-main"><strong>'+esc(rec.authorName)+'</strong>'+(rec.reason?' · '+esc(rec.reason):'')+
    '<span class="fx-muted"> '+esc(rec.formula)+(rec.simulation?' · treino, não vale':'')+'</span>'+
    '<span class="fx-faces">'+faces+(rec.modifier?'<span class="fx-face-pill bonus">'+(rec.modifier>0?'+':'')+rec.modifier+'</span>':'')+'</span></span>';
}
function showReceipt(rec){
  var el=$('#fx-receipt');
  if(el){
    /* Enquanto os dados ainda estão rolando, o recibo NÃO mostra o total:
       comparar total pronto com dado em movimento foi o que fez parecer
       "6 em cima, resultado 12". O total aparece quando tudo para. */
    if(rec&&TRAY.animating&&TRAY.currentRec&&rec.id===TRAY.currentRec.id&&!rec.receiptOnly){
      el.innerHTML='<span class="fx-muted">Rolando…</span><span class="fx-receipt-main"><strong>'+esc(rec.authorName)+'</strong>'+
        (rec.reason?' · '+esc(rec.reason):'')+'<span class="fx-muted"> '+esc(rec.formula)+'</span></span>';
    }else el.innerHTML=receiptHtml(rec);
  }
  renderDock();
}
function rollHistoryHtml(q){
  q=String(q||'').toLowerCase();
  var list=S.rolls.slice().reverse().filter(function(r){
    if(!q)return true;
    return JSON.stringify(r).toLowerCase().indexOf(q)>=0;
  }).slice(0,40);
  if(!list.length)return '<p class="fx-muted">Nenhum registro visível para você'+(q?' com essa busca':'')+'.</p>';
  return '<div class="fx-list">'+list.map(function(r){
    if(r.receiptOnly)return '<div class="fx-item"><strong>'+esc(r.id)+'</strong> · Jogada registrada para o mestre<div class="fx-muted">'+esc(r.authorName||'')+' · '+fmtTime(r.at)+'</div></div>';
    return '<div class="fx-item"><strong>'+esc(r.id)+'</strong> · '+esc(r.authorName)+(r.character?' / '+esc(r.character):'')+(r.reason?' · '+esc(r.reason):'')+
      '<div class="fx-muted">'+esc(r.formula)+' · total <strong>'+(r.total==null?'—':r.total)+'</strong> · '+esc(r.audience)+' · '+fmtTime(r.at)+(r.annulled?' · anulada':'')+'</div>'+
      '<div class="fx-row" style="margin-top:5px"><button class="fx-btn small" data-act="roll-replay" data-id="'+esc(r.id)+'">Rever animação</button></div></div>';
  }).join('')+'</div>';
}
function doRoll(throwVec){
  if(TRAY.pendingRoll)return;TRAY.pendingRoll=true;
  var charEl=$('#fx-roll-char'),reasonEl=$('#fx-roll-reason');
  if(charEl)TRAY.character=charEl.value;if(reasonEl)TRAY.reason=reasonEl.value;
  var opp=TRAY.opportunityId?S.opportunities.filter(function(o){return o.id===TRAY.opportunityId})[0]:null;
  var req={requestId:uid('pedido'),formula:opp?opp.formula:trayFormula(),character:TRAY.character,reason:opp?opp.label:TRAY.reason,
    audience:TRAY.audience,origin:TRAY.origin,opportunityId:TRAY.opportunityId,rule:'Mesa livre'};
  if(!opp)TRAY.lastRequest={formula:req.formula,character:req.character,reason:req.reason,
    audience:req.audience,origin:req.origin};
  setTrayStatus('','');
  var btn=$('[data-act="roll"]');if(btn)btn.disabled=true;
  requestOfficialRoll(req).then(function(rec){
    TRAY.pendingRoll=false;
    TRAY.opportunityId=null;setTrayStatus('','');autoLog('Rolagem '+rec.id+': '+rec.formula+' = '+rec.total+(rec.reason?' ('+rec.reason+')':''));
    if(throwVec)TRAY.throwVec=throwVec;
    showReceipt(rec);
    var b2=$('[data-act="roll"]');if(b2)b2.disabled=false;
  }).catch(function(err){
    TRAY.pendingRoll=false;
    setTrayStatus(err.message,'bad');toast(err.message);
    var b=$('[data-act="roll"]');if(b)b.disabled=false;
  });
}
function doSimulation(){
  var parsed;try{parsed=parseFormula(trayFormula())}catch(e){toast(e.message);return}
  var resolved=resolveRoll(parsed,secureFace);
  var rec={id:'SIM',requestId:uid('sim'),at:Date.now(),authorId:ME.playerId,authorName:ME.name,character:TRAY.character,
    reason:'Simulação sem valor na mesa',origin:'treino',formula:formulaText(parsed),modifier:parsed.modifier,
    faces:resolved.faces,total:resolved.total,audience:'publica',simulation:true};
  S.simRolls.push(rec);S.simRolls=S.simRolls.slice(-20);S.lastReceipt=rec;save();
  queueAnimation(rec);showReceipt(rec);
  setTrayStatus('Treino — não vale na mesa.','warn');
}
/* gesto de arremesso: soltar fora da bandeja não cria resultado */
function bindStage(){
  var stage=$('#fx-stage');if(!stage||stage.dataset.bound)return;stage.dataset.bound='1';
  var start=null;
  stage.addEventListener('pointerdown',function(e){
    if(TRAY.animating)return;
    start={x:e.clientX,y:e.clientY,t:Date.now(),id:e.pointerId};
    stage.setPointerCapture&&stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointerup',function(e){
    if(!start)return;
    var dx=e.clientX-start.x,dy=e.clientY-start.y,dist=Math.hypot(dx,dy);
    var rect=stage.getBoundingClientRect();
    var inside=e.clientX>=rect.left&&e.clientX<=rect.right&&e.clientY>=rect.top&&e.clientY<=rect.bottom;
    start=null;
    if(dist<8)return; /* clique curto só seleciona/observa */
    if(!inside){setTrayStatus('Fora da mesa — nenhum resultado. Arraste aqui dentro.','warn');return}
    doRoll({x:dx,y:dy});
  });
  stage.addEventListener('pointercancel',function(){start=null});
}

/* ---------- animação fiel ao registro (3D com física, 2D sem WebGL) ---------- */
function queueAnimation(rec){
  if(!rec||rec.receiptOnly)return;
  if(!TRAY.open){showReceipt(rec);return}
  TRAY.queue.push(rec);
  if(!TRAY.animating)nextAnimation();
}
function nextAnimation(){
  var rec=TRAY.queue.shift();
  if(!rec){TRAY.animating=false;return}
  TRAY.animating=true;TRAY.skip=false;TRAY.currentRec=rec;
  showReceipt(rec);
  var stage=$('#fx-stage');
  if(!stage){TRAY.animating=false;return}
  var hint=$('#fx-stage-hint');if(hint)hint.textContent=rec.simulation?'Treino — não vale na mesa':'';
  var overlay=$('#fx-total-overlay');if(overlay){overlay.textContent='';overlay.classList.remove('show')}
  var mark=stage.querySelector('.fx-simmark');if(mark)mark.remove();
  if(rec.simulation){var m=document.createElement('div');m.className='fx-simmark';m.textContent='SIMULAÇÃO SEM VALOR NA MESA';stage.appendChild(m)}
  var reduced=S.dice.reduced||S.settings.reducedMotion||window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var pieces=expandPieces(rec);
  var done=function(){TRAY.animating=false;TRAY.currentRec=null;showReceipt(rec);
    /* resultado grande no topo, fica até a próxima rolagem/seleção:
       é o mesmo número da face de cima e do registro oficial */
    var ov=$('#fx-total-overlay');
    if(ov&&rec.total!=null){
      var facesTxt=(rec.faces||[]).map(function(f){
        return (f.display||f.chain.join('→'))+(f.discarded?' (fora)':'')}).join(' + ');
      ov.innerHTML='<span class="fx13-total-num">'+esc(rec.total)+'</span>'+
        '<span class="fx13-total-sub">'+esc(rec.formula)+' · '+esc(facesTxt)+
        (rec.modifier?' · bônus '+(rec.modifier>0?'+':'')+rec.modifier:'')+'</span>';
      ov.classList.add('show');TRAY.overlayFormula=trayFormula();
    }
    renderTray();
    setTimeout(nextAnimation,350)};
  if(reduced||S.dice.use2d){animate2d(stage,pieces,rec,done)}
  else ensureThree().then(function(ok){
    if(!TRAY.open){done();return}
    if(ok&&typeof THREE!=='undefined'){try{animate3d(stage,pieces,rec,done);return}catch(e){}}
    animate2d(stage,pieces,rec,done);
  });
}
function expandPieces(rec){
  var pieces=[];
  (rec.faces||[]).forEach(function(f){
    f.chain.forEach(function(value,ci){
      /* descartado (vantagem/desvantagem/kh/kl) pousa esmaecido: dá para
         ver os dois dados e saber qual contou, sem esconder nenhum */
      var dim=!!f.discarded;
      var crit=!dim&&f.sides===20&&value===20,fumble=!dim&&f.sides===20&&value===1;
      if(f.sides===100){
        var pr=d100Pair(value);
        pieces.push({sides:10,value:pr.tens,tens:true,label:pr.tensLabel,pair:true,discarded:dim});
        pieces.push({sides:10,value:pr.units,tens:false,label:pr.unitsLabel,pair:true,discarded:dim});
      }else if(f.sides===10){
        pieces.push({sides:10,value:value%10,tens:false,label:String(value%10),note:value===10?'0 = 10':'',discarded:dim});
      }else if(f.sides===4){
        pieces.push({sides:4,value:value,label:String(value),discarded:dim});
      }else pieces.push({sides:f.sides,value:value,label:String(value),discarded:dim,crit:crit,fumble:fumble});
    });
  });
  return pieces.slice(0,32);
}
/* Three.js só ao abrir a bandeja (Frente 12) — mas a PRIMEIRA rolagem
   não pode cair no 2D só porque o script ainda está baixando: espera
   um pouco pelo carregamento já disparado, sem baixar duas vezes. */
function ensureThree(){
  if(typeof THREE!=='undefined')return Promise.resolve(true);
  if(window.__frontiersThreePromise)return window.__frontiersThreePromise;
  window.__frontiersThreePromise=new Promise(function(resolve){
    var existing=document.querySelector('script[src*="three.min.js"]');
    if(!existing){
      var sc=document.createElement('script');sc.src='/assets/three.min.js';sc.async=true;
      sc.onerror=function(){resolve(false)};
      document.head.appendChild(sc);
    }
    var waited=0;
    var iv=setInterval(function(){
      waited+=50;
      if(typeof THREE!=='undefined'){clearInterval(iv);resolve(true)}
      else if(waited>=1800){clearInterval(iv);resolve(false)}
    },50);
  });
  return window.__frontiersThreePromise;
}
function diceSound(strength){
  if(!S.dice.volume)return;
  var nowMs=Date.now();
  if(diceSound.last&&nowMs-diceSound.last<55)return; /* celular: sem metralhadora de osciladores */
  diceSound.last=nowMs;
  try{
    var ctx=diceSound.ctx||(diceSound.ctx=new (window.AudioContext||window.webkitAudioContext)());
    if(ctx.state==='suspended')ctx.resume();
    var o=ctx.createOscillator(),g=ctx.createGain();
    o.type='triangle';o.frequency.value=180+Math.random()*220;
    g.gain.setValueAtTime(S.dice.volume*0.12*(strength||1),ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+0.09);
    o.connect(g);g.connect(ctx.destination);o.start();o.stop(ctx.currentTime+0.1);
  }catch(e){}
}
function animate2d(stage,pieces,rec,done){
  $$('canvas',stage).forEach(function(c){c.remove()});
  var canvas=document.createElement('canvas');stage.appendChild(canvas);
  var dpr=Math.min(window.devicePixelRatio||1,window.innerWidth<760?1.5:2);
  var W=stage.clientWidth||360,H=stage.clientHeight||280;
  canvas.width=W*dpr;canvas.height=H*dpr;
  var ctx=canvas.getContext('2d');ctx.scale(dpr,dpr);
  var cols=Math.ceil(Math.sqrt(pieces.length*(W/H))),rows=Math.ceil(pieces.length/cols);
  var cell=Math.min(W/(cols+0.4),H/(rows+0.4),92);
  var bodies=pieces.map(function(p,i){
    var tx=W/2+(i%cols-(cols-1)/2)*cell,ty=H/2+(Math.floor(i/cols)-(rows-1)/2)*cell;
    return{p:p,x:tx+(Math.random()-0.5)*60,y:-30-Math.random()*80,tx:tx,ty:ty,
      vx:(Math.random()-0.5)*260,vy:60+Math.random()*120,rot:Math.random()*6.28,vr:(Math.random()-0.5)*14,r:cell*0.42,settled:false};
  });
  var start=performance.now(),last=start,speed=S.dice.speed||1;
  function shapePath(sides,r){
    var n=sides===4?3:sides===6?4:sides===8?4:sides===10?5:sides===12?5:6;
    ctx.beginPath();
    for(var i=0;i<n;i++){var a=-Math.PI/2+i/n*Math.PI*2;var x=Math.cos(a)*r,y=Math.sin(a)*r;i?ctx.lineTo(x,y):ctx.moveTo(x,y)}
    ctx.closePath();
  }
  function frame(now){
    var dt=Math.min(0.033,(now-last)/1000)*speed;last=now;
    var elapsed=(now-start)/1000*speed;
    ctx.clearRect(0,0,W,H);
    var allSettled=true;
    bodies.forEach(function(b){
      if(TRAY.skip){b.x=b.tx;b.y=b.ty;b.rot=0;b.settled=true}
      if(!b.settled&&elapsed>2.5){
        /* assentamento guiado: desliza e endireita sem salto */
        var k=1-Math.pow(0.0001,dt);
        b.x+=(b.tx-b.x)*k;b.y+=(b.ty-b.y)*k;
        var targetRot=Math.round(b.rot/(Math.PI*2))*Math.PI*2;
        b.rot+=(targetRot-b.rot)*k;
        if(Math.abs(b.tx-b.x)<0.6&&Math.abs(b.ty-b.y)<0.6&&Math.abs(targetRot-b.rot)<0.02){
          b.x=b.tx;b.y=b.ty;b.rot=0;b.settled=true;
        }
      }
      if(!b.settled&&elapsed<=2.5){
        b.vy+=1500*dt;b.x+=b.vx*dt;b.y+=b.vy*dt;b.rot+=b.vr*dt;
        if(b.x<b.r){b.x=b.r;b.vx*=-0.45;diceSound(0.5)}
        if(b.x>W-b.r){b.x=W-b.r;b.vx*=-0.45;diceSound(0.5)}
        if(b.y>b.ty){b.y=b.ty;
          if(Math.abs(b.vy)>90){b.vy*=-0.42;b.vx*=0.7;b.vr*=0.6;diceSound(0.8)}
          else{
            /* parou de quicar: endireita girando até o número ficar de pé */
            var k2=1-Math.pow(0.001,dt);
            b.x+=(b.tx-b.x)*k2;
            var tr=Math.round(b.rot/(Math.PI*2))*Math.PI*2;
            b.rot+=(tr-b.rot)*k2;b.vr*=0.8;
            if(Math.abs(b.tx-b.x)<0.8&&Math.abs(tr-b.rot)<0.03){b.x=b.tx;b.rot=0;b.settled=true}
          }
        }
      }
      if(!b.settled)allSettled=false;
      ctx.save();ctx.translate(b.x,b.y);
      ctx.fillStyle='rgba(0,0,0,0.35)';ctx.beginPath();ctx.ellipse(0,b.r*0.92,b.r*0.9,b.r*0.28,0,0,6.29);ctx.fill();
      ctx.rotate(b.rot);
      ctx.globalAlpha=S.dice.opacity*(b.p.discarded?0.42:1);
      shapePath(b.p.sides,b.r);
      var grad=ctx.createLinearGradient(-b.r,-b.r,b.r,b.r);
      grad.addColorStop(0,shade(S.dice.color,34));grad.addColorStop(0.55,S.dice.color);grad.addColorStop(1,shade(S.dice.color,-38));
      ctx.fillStyle=grad;ctx.fill();
      ctx.strokeStyle='rgba(0,0,0,0.55)';ctx.lineWidth=2;ctx.stroke();
      ctx.globalAlpha=1;
      ctx.fillStyle=S.dice.ink;ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='900 '+(b.p.label.length>1?b.r*0.72:b.r*0.95)+'px '+S.dice.font+',Georgia,serif';
      if(S.dice.outline){ctx.strokeStyle='rgba(0,0,0,0.65)';ctx.lineWidth=3;ctx.strokeText(b.p.label,0,1)}
      ctx.fillText(b.p.label,0,1);
      if(b.p.label==='6'||b.p.label==='9'){ctx.fillRect(-b.r*0.3,b.r*0.48,b.r*0.6,3)}
      ctx.restore();
      if(b.p.note){ctx.fillStyle='#f2ead8';ctx.font='700 11px system-ui';ctx.textAlign='center';ctx.fillText(b.p.note,b.x,b.y+b.r+13)}
    });
    if(!allSettled&&elapsed<3.6)requestAnimationFrame(frame);
    else done();
  }
  requestAnimationFrame(frame);
}
function shade(hex,amt){
  var n=parseInt(String(hex).replace('#',''),16);if(isNaN(n))return hex;
  var r=clamp((n>>16)+amt,0,255),g=clamp(((n>>8)&255)+amt,0,255),b=clamp((n&255)+amt,0,255);
  return '#'+((r<<16)|(g<<8)|b).toString(16).padStart(6,'0');
}
var DICE_TEXTURE_CACHE={};
function diceTextureCell(){return window.innerWidth<760?160:256}
function diceTexture(def,tens){
  var cell=diceTextureCell(),half=cell/2,k=cell/256;
  var cacheKey=[def.sides,tens?'tens':'units',S.dice.color,S.dice.material,S.dice.ink,S.dice.font,S.dice.outline,cell].join('|');
  if(DICE_TEXTURE_CACHE[cacheKey])return DICE_TEXTURE_CACHE[cacheKey];
  var c=document.createElement('canvas');c.width=cell*5;c.height=cell*4;
  var ctx=c.getContext('2d');
  def.faces.forEach(function(face,i){
    var px=(i%5)*cell,py=Math.floor(i/5)*cell;
    /* corpo escuro com luz no alto e borda funda: volume sem pesar */
    var grad=ctx.createRadialGradient(px+half*0.78,py+half*0.62,cell*0.08,px+half,py+half,cell*0.78);
    grad.addColorStop(0,shade(S.dice.color,38));grad.addColorStop(0.5,S.dice.color);grad.addColorStop(1,shade(S.dice.color,-58));
    ctx.fillStyle=grad;ctx.fillRect(px,py,cell,cell);
    var sheen=ctx.createLinearGradient(px,py,px+cell,py+cell);
    sheen.addColorStop(0,'rgba(255,255,255,0.16)');sheen.addColorStop(0.42,'rgba(255,255,255,0)');
    sheen.addColorStop(1,'rgba(0,0,0,0.30)');
    ctx.fillStyle=sheen;ctx.fillRect(px,py,cell,cell);
    if(S.dice.material==='glitter'){for(var k=0;k<110;k++){ctx.fillStyle='rgba(255,255,255,'+(0.25+Math.random()*0.7)+')';ctx.fillRect(px+Math.random()*cell,py+Math.random()*cell,2.4*k,2.4*k)}}
    if(S.dice.material==='pedra'){for(var k2=0;k2<70;k2++){ctx.fillStyle=Math.random()>0.5?'rgba(255,255,255,0.13)':'rgba(0,0,0,0.2)';ctx.beginPath();ctx.arc(px+Math.random()*cell,py+Math.random()*cell,(2+Math.random()*14)*k,0,6.29);ctx.fill()}}
    if(S.dice.material==='metal'){var mg=ctx.createLinearGradient(px,py,px+cell,py+cell);mg.addColorStop(0,'rgba(255,255,255,0.34)');mg.addColorStop(0.5,'rgba(255,255,255,0)');mg.addColorStop(1,'rgba(0,0,0,0.28)');ctx.fillStyle=mg;ctx.fillRect(px,py,cell,cell)}
    ctx.fillStyle=S.dice.ink;ctx.textAlign='center';ctx.textBaseline='middle';
    if(def.sides===4){
      /* Mesmo número nas três faces junto ao vértice de leitura, desenhado
         na direção REAL de cada vértice no UV da face (a mesma base u/w da
         geometria), com o topo do número apontando para o vértice. */
      face.vertices.forEach(function(vi){
        var rel=V.sub(def.vertices[vi],face.center);
        var du=V.dot(rel,face.u),dw=V.dot(rel,face.w);
        var len=Math.hypot(du,dw)||1;
        var dx=du/len,dy=-dw/len; /* canvas: y cresce para baixo, UV v para cima */
        ctx.save();
        ctx.translate(px+half+dx*64*k,py+half+dy*64*k);
        ctx.rotate(Math.atan2(dy,dx)+Math.PI/2);
        ctx.font='900 '+Math.round(62*k)+'px '+S.dice.font+',Georgia,serif';
        if(S.dice.outline){ctx.strokeStyle='rgba(0,0,0,0.6)';ctx.lineWidth=5*k;ctx.strokeText(String(vi+1),0,0)}
        ctx.fillText(String(vi+1),0,0);
        ctx.restore();
      });
    }else{
      var label=faceLabel(def.sides===10?10:def.sides,face.value,tens);
      ctx.font='900 '+Math.round((label.length>1?104:138)*k)+'px '+S.dice.font+',Georgia,serif';
      /* contorno sempre: número legível em dado escuro ou claro */
      ctx.strokeStyle='rgba(0,0,0,0.72)';ctx.lineWidth=7*k;ctx.strokeText(label,px+half,py+half+2*k);
      ctx.fillText(label,px+half,py+half+2*k);
      if(label==='6'||label==='9')ctx.fillRect(px+half-30*k,py+half+58*k,60*k,8*k);
    }
  });
  var tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;DICE_TEXTURE_CACHE[cacheKey]=tex;return tex;
}
var DICE_GEOMETRY_CACHE={},DICE_EDGES_CACHE={};
function solidEdges(def){
  if(!DICE_EDGES_CACHE[def.sides])DICE_EDGES_CACHE[def.sides]=new THREE.EdgesGeometry(solidGeometry(def));
  return DICE_EDGES_CACHE[def.sides];
}
function solidGeometry(def){
  if(DICE_GEOMETRY_CACHE[def.sides])return DICE_GEOMETRY_CACHE[def.sides];
  var pos=[],nor=[],uv=[];
  def.faces.forEach(function(face,fi){
    var col=fi%5,row=Math.floor(fi/5);
    var u=face.u,w=face.w;
    var pts=face.vertices.map(function(vi){return V.sub(def.vertices[vi],face.center)});
    var maxD=Math.max.apply(null,pts.map(function(p){return Math.hypot(V.dot(p,u),V.dot(p,w))}).concat([0.001]));
    var uvs=pts.map(function(p){return[col/5+0.1+V.dot(p,u)/maxD*0.082,1-(row/4+0.125-V.dot(p,w)/maxD*0.082)]});
    for(var i=1;i<face.vertices.length-1;i++){
      [0,i,i+1].forEach(function(j){
        var v=def.vertices[face.vertices[j]];
        pos.push(v[0],v[1],v[2]);nor.push(face.normal[0],face.normal[1],face.normal[2]);uv.push(uvs[j][0],uvs[j][1]);
      });
    }
  });
  var geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  DICE_GEOMETRY_CACHE[def.sides]=geo;
  return geo;
}
function restingFace(def,piece){
  /* Face que fica para baixo no repouso: no d4 é a oposta ao vértice lido;
     nos demais é a oposta à face do resultado. */
  if(def.sides===4)return def.faces.filter(function(f){return f.value===piece.value})[0]||def.faces[0];
  var top=def.faces.filter(function(f){return f.value===piece.value})[0]||def.faces[0];
  var best=def.faces[0],bd=2;
  def.faces.forEach(function(f){var d=V.dot(f.normal,top.normal);if(d<bd){bd=d;best=f}});
  return best;
}
function topFace(def,piece){
  if(def.sides===4)return null; /* leitura pelo vértice superior */
  return def.faces.filter(function(f){return f.value===piece.value})[0]||def.faces[0];
}
function targetBasis(def,piece){
  /* Rotação final exata, sem torção arbitrária: a face do resultado fica
     para cima E o topo do número aponta para longe da câmera, para ler
     direito. No d4 o vértice do resultado fica para cima e uma face
     lateral encara a câmera. */
  if(def.sides===4){
    var bottom=restingFace(def,piece),nb=bottom.normal;
    var side=def.faces.filter(function(f){return f!==bottom})[0];
    var e1=V.norm(V.sub(side.normal,V.mul(nb,V.dot(side.normal,nb))));
    var f1=V.cross(nb,e1);
    return{local:[e1,f1,nb],world:[[0,0,1],[-1,0,0],[0,-1,0]]};
  }
  var face=topFace(def,piece);
  return{local:[face.u,face.w,face.normal],world:[[1,0,0],[0,0,-1],[0,1,0]]};
}
function applyBasis(basis,vec){
  var out=[0,0,0];
  for(var i=0;i<3;i++){var k=V.dot(vec,basis.local[i]);out=V.add(out,V.mul(basis.world[i],k))}
  return out;
}
function targetQuaternion(def,piece){
  var basis=targetBasis(def,piece);
  var local=new THREE.Matrix4().makeBasis(
    new THREE.Vector3(basis.local[0][0],basis.local[0][1],basis.local[0][2]),
    new THREE.Vector3(basis.local[1][0],basis.local[1][1],basis.local[1][2]),
    new THREE.Vector3(basis.local[2][0],basis.local[2][1],basis.local[2][2]));
  var world=new THREE.Matrix4().makeBasis(
    new THREE.Vector3(basis.world[0][0],basis.world[0][1],basis.world[0][2]),
    new THREE.Vector3(basis.world[1][0],basis.world[1][1],basis.world[1][2]),
    new THREE.Vector3(basis.world[2][0],basis.world[2][1],basis.world[2][2]));
  var rot=world.multiply(local.transpose());
  return new THREE.Quaternion().setFromRotationMatrix(rot);
}
function verifyDiceFaces(){
  /* Para CADA resultado possível de cada dado: a face/vértice de cima na
     orientação final é exatamente o resultado, o rótulo confere e o
     número fica legível (topo para longe da câmera). */
  var checks=0,failures=[];
  function near(a,b,eps){return Math.abs(a-b)<=(eps||1e-6)}
  function vecNear(v,x,y,z){return near(v[0],x,1e-6)&&near(v[1],y,1e-6)&&near(v[2],z,1e-6)}
  [4,6,8,10,12,20].forEach(function(sides){
    var def=solid(sides);
    var values=sides===10?[0,1,2,3,4,5,6,7,8,9]:Array.from({length:sides},function(_,i){return i+1});
    values.forEach(function(value){
      checks++;
      var piece={sides:sides,value:value};
      var basis=targetBasis(def,piece);
      if(sides===4){
        var apex=applyBasis(basis,def.vertices[value-1]);
        var bottom=applyBasis(basis,restingFace(def,piece).normal);
        if(!vecNear(apex,0,1,0))failures.push('d4='+value+' vértice fora do topo: '+apex);
        if(!vecNear(bottom,0,-1,0))failures.push('d4='+value+' face oposta não está embaixo');
        def.faces.forEach(function(f){
          if(f.vertices.indexOf(value-1)>=0&&f.value===value)failures.push('d4 face com o vértice lido marcada como oposta');
        });
      }else{
        var face=topFace(def,piece);
        if(!face||face.value!==value){failures.push('d'+sides+'='+value+' face não encontrada');return}
        var n=applyBasis(basis,face.normal);
        var w=applyBasis(basis,face.w);
        var nq=quatRotate(quatFromBasis(basis),face.normal);
        if(!vecNear(nq,0,1,0))failures.push('d'+sides+'='+value+' quatérnio de pouso fora do topo: '+nq);
        if(!vecNear(n,0,1,0))failures.push('d'+sides+'='+value+' normal de cima errada: '+n);
        if(!vecNear(w,0,0,-1))failures.push('d'+sides+'='+value+' número não fica legível');
        var label=faceLabel(sides,value,false);
        var expected=sides===10?String(value%10):String(value);
        if(label!==expected)failures.push('d'+sides+'='+value+' rótulo '+label);
        if(!(face.support>0.2&&face.support<1))failures.push('d'+sides+' suporte estranho '+face.support);
      }
    });
  });
  /* d10 comum: valor 10 é a face 0 */
  checks++;
  var p10=expandPieces({faces:[{sides:10,chain:[10]}]})[0];
  if(p10.value!==0||p10.label!=='0')failures.push('d10=10 não vira face 0');
  /* D100 inteiro: dezenas e unidades de cada total 1..100 */
  for(var total=1;total<=100;total++){
    checks++;
    var pr=d100Pair(total);
    if(pr.total!==total)failures.push('d100 total '+total+' recompõe '+pr.total);
    var pieces=expandPieces({faces:[{sides:100,chain:[total]}]});
    if(pieces.length!==2||pieces[0].value!==pr.tens||pieces[1].value!==pr.units)
      failures.push('d100='+total+' peças erradas');
    if(pieces[0].label!==pr.tensLabel||pieces[1].label!==pr.unitsLabel)
      failures.push('d100='+total+' rótulos errados');
    [pieces[0],pieces[1]].forEach(function(pc){
      var def=solid(10),face=topFace(def,pc),n=applyBasis(targetBasis(def,pc),face.normal);
      if(face.value!==pc.value||!vecNear(n,0,1,0))failures.push('d100='+total+' face de cima errada');
    });
  }
  return{checks:checks,failures:failures};
}
/* ============================================================
   FÍSICA PURA DOS DADOS (Frente 13) — sem Three.js, sem DOM,
   sem alocação por passo: vetores são arrays [x,y,z] e o
   quatérnio é [x,y,z,w]. O animate3d só copia para a malha.
   A física é só apresentação: o resultado já veio do registro
   oficial e o pouso converge para a orientação desse registro
   (face de cima = resultado, sempre). Testável em Node:
   tools/test-frente13-dados.mjs extrai este trecho.
   ============================================================ */
/*F13-PHYSICS-BEGIN*/
function quatFromBasis(basis){
  /* R = W·Lᵀ (colunas de W/L são world/local); R·local[i]=world[i] */
  var L=basis.local,W=basis.world,R=[[0,0,0],[0,0,0],[0,0,0]];
  for(var r=0;r<3;r++)for(var c=0;c<3;c++)
    R[r][c]=W[0][r]*L[0][c]+W[1][r]*L[1][c]+W[2][r]*L[2][c];
  var tr=R[0][0]+R[1][1]+R[2][2],x,y,z,w;
  if(tr>0){var s=Math.sqrt(tr+1)*2;w=0.25*s;x=(R[2][1]-R[1][2])/s;y=(R[0][2]-R[2][0])/s;z=(R[1][0]-R[0][1])/s}
  else if(R[0][0]>R[1][1]&&R[0][0]>R[2][2]){var s1=Math.sqrt(1+R[0][0]-R[1][1]-R[2][2])*2;w=(R[2][1]-R[1][2])/s1;x=0.25*s1;y=(R[0][1]+R[1][0])/s1;z=(R[0][2]+R[2][0])/s1}
  else if(R[1][1]>R[2][2]){var s2=Math.sqrt(1+R[1][1]-R[0][0]-R[2][2])*2;w=(R[0][2]-R[2][0])/s2;x=(R[0][1]+R[1][0])/s2;y=0.25*s2;z=(R[1][2]+R[2][1])/s2}
  else{var s3=Math.sqrt(1+R[2][2]-R[0][0]-R[1][1])*2;w=(R[1][0]-R[0][1])/s3;x=(R[0][2]+R[2][0])/s3;y=(R[1][2]+R[2][1])/s3;z=0.25*s3}
  var n=Math.hypot(x,y,z,w)||1;return[x/n,y/n,z/n,w/n];
}
function quatRotate(q,v){
  var x=q[0],y=q[1],z=q[2],w=q[3];
  var tx=2*(y*v[2]-z*v[1]),ty=2*(z*v[0]-x*v[2]),tz=2*(x*v[1]-y*v[0]);
  return[v[0]+w*tx+(y*tz-z*ty),v[1]+w*ty+(z*tx-x*tz),v[2]+w*tz+(x*ty-y*tx)];
}
function quatAngleTo(a,b){
  var d=Math.min(1,Math.abs(a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3]));
  return 2*Math.acos(d);
}
function quatSlerpInPlace(q,target,k){
  var dot=q[0]*target[0]+q[1]*target[1]+q[2]*target[2]+q[3]*target[3];
  var sign=dot<0?-1:1;
  for(var i=0;i<4;i++)q[i]+=(sign*target[i]-q[i])*k;
  var n=Math.hypot(q[0],q[1],q[2],q[3])||1;
  for(var j=0;j<4;j++)q[j]/=n;
}
/* corpo: {p,v,q,w(vel. angular),restY,tx,tz,targetQ,radius,settled,settleT,delay}
   opts: {bounds:{x,z},rng,allowUnsettle} · devolve impactos p/ som */
function stepDicePhysics(bodies,dt,opts){
  var bounds=opts.bounds,rng=opts.rng||Math.random,impacts=[];
  var GRAV=26;
  for(var bi=0;bi<bodies.length;bi++){
    var b=bodies[bi];
    if(b.delay>0){b.delay-=dt;continue}
    if(b.settled)continue;
    b.v[1]-=GRAV*dt;
    b.p[0]+=b.v[0]*dt;b.p[1]+=b.v[1]*dt;b.p[2]+=b.v[2]*dt;
    /* girar: dq = ½·ω⊗q */
    var wx=b.w[0],wy=b.w[1],wz=b.w[2];
    var qx=b.q[0],qy=b.q[1],qz=b.q[2],qw=b.q[3];
    b.q[0]+=0.5*dt*(wx*qw+wy*qz-wz*qy);
    b.q[1]+=0.5*dt*(wy*qw+wz*qx-wx*qz);
    b.q[2]+=0.5*dt*(wz*qw+wx*qy-wy*qx);
    b.q[3]+=0.5*dt*(-wx*qx-wy*qy-wz*qz);
    var qn=Math.hypot(b.q[0],b.q[1],b.q[2],b.q[3])||1;
    b.q[0]/=qn;b.q[1]/=qn;b.q[2]/=qn;b.q[3]/=qn;
    if(b.p[1]<b.restY){
      b.p[1]=b.restY;
      if(b.v[1]<-1.25){
        /* quique: perde energia, atrito tangencial, giro muda no impacto */
        impacts.push(Math.min(1,Math.abs(b.v[1])/8));
        b.v[1]*=-0.38;b.v[0]*=0.72;b.v[2]*=0.72;
        b.w[0]=b.w[0]*0.55+(rng()-0.5)*7+b.v[2]*1.4;
        b.w[1]*=0.5;
        b.w[2]=b.w[2]*0.55+(rng()-0.5)*7-b.v[0]*1.4;
        b.settleT=0;
      }else{
        /* rolando no feltro: atrito freia e o giro vira rolamento */
        b.v[1]=0;
        var fr=Math.pow(0.06,dt);b.v[0]*=fr;b.v[2]*=fr;
        var rollX=b.v[2]/Math.max(b.radius,0.2),rollZ=-b.v[0]/Math.max(b.radius,0.2);
        var mix=1-Math.pow(0.001,dt);
        b.w[0]+=(rollX-b.w[0])*mix;b.w[2]+=(rollZ-b.w[2])*mix;
        b.w[1]*=Math.pow(0.02,dt);
        var speed=Math.hypot(b.v[0],b.v[2]),spin=Math.hypot(b.w[0],b.w[1],b.w[2]);
        if(speed<2.1&&spin<8.5){
          /* pouso: converge para a face do registro, sem salto */
          b.settleT+=dt;
          var firm=1-Math.pow(b.settleT>0.4?0.00001:0.0008,dt);
          quatSlerpInPlace(b.q,b.targetQ,firm);
          var pull=1-Math.pow(0.008,dt);
          b.p[0]+=(b.tx-b.p[0])*pull;b.p[2]+=(b.tz-b.p[2])*pull;
          b.w[0]*=0.8;b.w[1]*=0.8;b.w[2]*=0.8;
          if(quatAngleTo(b.q,b.targetQ)<0.03&&Math.hypot(b.tx-b.p[0],b.tz-b.p[2])<0.09&&speed<0.35){
            b.settled=true;
            b.q[0]=b.targetQ[0];b.q[1]=b.targetQ[1];b.q[2]=b.targetQ[2];b.q[3]=b.targetQ[3];
            b.p[0]=b.tx;b.p[1]=b.restY;b.p[2]=b.tz;
            b.v[0]=b.v[1]=b.v[2]=0;b.w[0]=b.w[1]=b.w[2]=0;
          }
        }else b.settleT=0;
      }
    }
    /* paredes da bandeja */
    if(b.p[0]<-bounds.x){b.p[0]=-bounds.x;if(b.v[0]<0){impacts.push(Math.min(1,Math.abs(b.v[0])/7));b.v[0]*=-0.55;b.w[1]+=(rng()-0.5)*5;b.w[2]*=0.6}}
    if(b.p[0]>bounds.x){b.p[0]=bounds.x;if(b.v[0]>0){impacts.push(Math.min(1,Math.abs(b.v[0])/7));b.v[0]*=-0.55;b.w[1]+=(rng()-0.5)*5;b.w[2]*=0.6}}
    if(b.p[2]<-bounds.z){b.p[2]=-bounds.z;if(b.v[2]<0){impacts.push(Math.min(1,Math.abs(b.v[2])/7));b.v[2]*=-0.55;b.w[1]+=(rng()-0.5)*5;b.w[0]*=0.6}}
    if(b.p[2]>bounds.z){b.p[2]=bounds.z;if(b.v[2]>0){impacts.push(Math.min(1,Math.abs(b.v[2])/7));b.v[2]*=-0.55;b.w[1]+=(rng()-0.5)*5;b.w[0]*=0.6}}
  }
  /* colisão dado–dado: impulso com restituição + separação posicional */
  for(var i=0;i<bodies.length;i++)for(var j=i+1;j<bodies.length;j++){
    var a=bodies[i],c=bodies[j];
    if(a.delay>0||c.delay>0)continue;
    var dx=c.p[0]-a.p[0],dy=(c.p[1]-a.p[1])*0.35,dz=c.p[2]-a.p[2];
    var min=(a.radius+c.radius)*0.92;
    var d2=dx*dx+dy*dy+dz*dz;
    if(d2>=min*min||d2<1e-8)continue;
    var dist=Math.sqrt(d2),nx=dx/dist,ny=dy/dist,nz=dz/dist;
    var overlap=(min-dist)/2;
    if(!a.settled){a.p[0]-=nx*overlap;a.p[2]-=nz*overlap}
    if(!c.settled){c.p[0]+=nx*overlap;c.p[2]+=nz*overlap}
    var rvn=(c.v[0]-a.v[0])*nx+(c.v[1]-a.v[1])*ny+(c.v[2]-a.v[2])*nz;
    if(rvn<0){
      var imp=-rvn*0.72; /* restituição ~0,44 no par */
      if(!a.settled){a.v[0]-=nx*imp;a.v[1]-=ny*imp*0.5;a.v[2]-=nz*imp;
        a.w[0]+=(rng()-0.5)*imp*2.2;a.w[2]+=(rng()-0.5)*imp*2.2;a.settleT=0}
      if(!c.settled){c.v[0]+=nx*imp;c.v[1]+=ny*imp*0.5;c.v[2]+=nz*imp;
        c.w[0]+=(rng()-0.5)*imp*2.2;c.w[2]+=(rng()-0.5)*imp*2.2;c.settleT=0}
      /* batida forte acorda dado já pousado (ele repouza na mesma face) */
      if(opts.allowUnsettle&&imp>1.6){
        if(a.settled){a.settled=false;a.v[0]-=nx*imp*0.5;a.v[2]-=nz*imp*0.5;a.v[1]=1.1}
        if(c.settled){c.settled=false;c.v[0]+=nx*imp*0.5;c.v[2]+=nz*imp*0.5;c.v[1]=1.1}
      }
      impacts.push(Math.min(1,imp/5));
    }
  }
  return impacts;
}
/*F13-PHYSICS-END*/
function animate3d(stage,pieces,rec,done){
  /* Renderer reaproveitado enquanto a bandeja está aberta: criar
     contexto WebGL a cada rolagem é o custo mais caro no celular.
     Fecha a bandeja, o closeTray solta a GPU. */
  var mobile=window.innerWidth<760;
  var renderer=stage._fxRenderer;
  if(renderer&&renderer.domElement&&renderer.domElement.parentNode!==stage){
    stage.appendChild(renderer.domElement);
  }
  $$('canvas',stage).forEach(function(c){if(!renderer||c!==renderer.domElement)c.remove()});
  if(!renderer){
    renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    stage.appendChild(renderer.domElement);
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,mobile?1.5:1.75));
  var W=stage.clientWidth||360,H=stage.clientHeight||280;
  renderer.setSize(W,H);
  var scene=new THREE.Scene();
  var camera=new THREE.PerspectiveCamera(42,W/H,0.1,80);
  camera.position.set(0,10.8,7.3);camera.lookAt(0,0,-0.25);
  scene.add(new THREE.HemisphereLight(0xfff2d8,0x14301f,0.8));
  var sun=new THREE.DirectionalLight(0xffffff,2.1);
  sun.position.set(4.5,10,5);sun.castShadow=true;
  var shadowSize=mobile?512:1024;
  sun.shadow.mapSize.set(shadowSize,shadowSize);
  sun.shadow.camera.left=-9;sun.shadow.camera.right=9;
  sun.shadow.camera.top=9;sun.shadow.camera.bottom=-9;sun.shadow.radius=4;
  scene.add(sun);
  var rim=new THREE.DirectionalLight(0xbfd8ff,0.55);
  rim.position.set(-6,4,-7);scene.add(rim);
  var disposables=[];
  var floorGeo=new THREE.PlaneGeometry(16,12),floorMat=new THREE.ShadowMaterial({opacity:0.42});
  disposables.push(floorGeo,floorMat);
  var floor=new THREE.Mesh(floorGeo,floorMat);
  floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
  /* bordas reais da bandeja */
  var wallMat=new THREE.MeshStandardMaterial({color:0x4a3421,roughness:0.85});
  disposables.push(wallMat);
  [[0,-5.4,16,0.7],[0,5.4,16,0.7],[-7.4,0,0.7,11.5],[7.4,0,0.7,11.5]].forEach(function(w){
    var g=new THREE.BoxGeometry(w[2],0.55,w[3]);disposables.push(g);
    var wall=new THREE.Mesh(g,wallMat);
    wall.position.set(w[0],0.27,w[1]);wall.castShadow=true;wall.receiveShadow=true;scene.add(wall);
  });
  var bounds={x:6.1,z:4.1};
  var cols=Math.ceil(Math.sqrt(pieces.length*1.35)),rows=Math.ceil(pieces.length/cols);
  var spacing=Math.min(2.7,cols>1?10.6/(cols-1):2.7,rows>1?6.9/(rows-1):2.7);
  var dieScale=clamp(spacing/2.55,0.5,1);
  var throwVec=TRAY.throwVec||{x:120,y:-80};TRAY.throwVec=null;
  /* material compartilhado por tipo de peça nesta rolagem */
  var matCache={},edgeMat=new THREE.LineBasicMaterial({color:0x000000,transparent:true,opacity:0.38});
  disposables.push(edgeMat);
  function materialFor(p,def){
    var key=[p.sides,p.tens?'t':'u',p.discarded?'d':'k',p.crit?'c':p.fumble?'f':'-'].join('|');
    if(matCache[key])return matCache[key];
    var glassy=S.dice.material==='vidro'||S.dice.material==='gelatina';
    var params={map:diceTexture(def,p.tens),
      roughness:S.dice.material==='fosco'?0.78:0.3,
      metalness:S.dice.material==='metal'?0.85:0.08,
      flatShading:true,
      color:p.discarded?0x8f8f8f:0xffffff,
      transparent:!!p.discarded||S.dice.opacity<1||glassy,
      opacity:p.discarded?0.45:(S.dice.material==='vidro'?Math.min(S.dice.opacity,0.55):S.dice.opacity),
      emissive:p.crit?0x8a5a00:(p.fumble?0x4a0d0d:0x000000),
      emissiveIntensity:p.crit?0.55:0.4};
    var mat=glassy?new THREE.MeshPhysicalMaterial(Object.assign(params,{clearcoat:0.7}))
      :new THREE.MeshStandardMaterial(params);
    matCache[key]=mat;disposables.push(mat);return mat;
  }
  var bodies=pieces.map(function(p,i){
    var def=solid(p.sides);
    var mesh=new THREE.Mesh(solidGeometry(def),materialFor(p,def));
    mesh.castShadow=true;mesh.receiveShadow=true;mesh.scale.setScalar(dieScale);
    mesh.add(new THREE.LineSegments(solidEdges(def),edgeMat));
    scene.add(mesh);
    var tx=(i%cols-(cols-1)/2)*spacing,tz=(Math.floor(i/cols)-(rows-1)/2)*spacing;
    var targetQ=quatFromBasis(targetBasis(def,p));
    /* arremesso da borda de baixo para dentro da bandeja, um dado
       logo atrás do outro — trajetória muda, resultado não */
    var startX=clamp(tx*0.55+(Math.random()-0.5)*1.6,-bounds.x,bounds.x);
    return{p:p,def:def,mesh:mesh,tx:tx,tz:tz,
      pos:new THREE.Vector3(startX,2.6+Math.random()*1.4,bounds.z-0.4),
      quat:new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random()*6,Math.random()*6,Math.random()*6)),
      target:new THREE.Quaternion(targetQ[0],targetQ[1],targetQ[2],targetQ[3]),
      restY:restingFace(def,p).support*dieScale,settled:false,
      phys:{p:[startX,2.6+Math.random()*1.4,bounds.z-0.4],
        v:[clamp(throwVec.x,-260,260)/110+(tx-startX)*0.55+(Math.random()-0.5)*1.6,
           2.4+Math.random()*1.2,
           clamp(throwVec.y,-260,260)/130-4.6-Math.random()*1.4],
        q:[0,0,0,1],
        w:[(Math.random()-0.5)*16,(Math.random()-0.5)*10,(Math.random()-0.5)*16],
        restY:restingFace(def,p).support*dieScale,tx:tx,tz:tz,
        targetQ:targetQ,radius:dieScale,settled:false,settleT:0,delay:i*0.045}};
  });
  bodies.forEach(function(b){
    b.phys.q=[b.quat.x,b.quat.y,b.quat.z,b.quat.w];
    b.phys.p=[b.pos.x,b.pos.y,b.pos.z];
  });
  var physBodies=bodies.map(function(b){return b.phys});
  var speed=S.dice.speed||1,acc=0,last=performance.now(),elapsed=0,finished=false;
  var STEP=1/90; /* passo fixo: 90 Hz basta e poupa bateria */
  function syncMeshes(){
    bodies.forEach(function(b){
      b.pos.set(b.phys.p[0],b.phys.p[1],b.phys.p[2]);
      b.quat.set(b.phys.q[0],b.phys.q[1],b.phys.q[2],b.phys.q[3]);
      b.settled=b.phys.settled;
      b.mesh.position.copy(b.pos);b.mesh.quaternion.copy(b.quat);
      b.mesh.visible=b.phys.delay<=0;
    });
  }
  function finishNow(){
    if(finished)return;finished=true;
    /* garantia final: nenhum dado termina fora da orientação do registro */
    bodies.forEach(function(b){
      b.settled=true;b.phys.settled=true;b.phys.delay=0;
      b.quat.copy(b.target);b.pos.set(b.tx,b.restY,b.tz);
      b.phys.q=[b.target.x,b.target.y,b.target.z,b.target.w];
      b.phys.p=[b.tx,b.restY,b.tz];
      b.mesh.visible=true;
      b.mesh.position.copy(b.pos);b.mesh.quaternion.copy(b.quat);
    });
    try{renderer.render(scene,camera)}catch(e){}
    stage._fxRenderer=renderer;
    /* materiais/geometrias desta rolagem só são liberados na próxima:
       os dados pousados continuam visíveis até lá */
    if(stage._fxDisposables)stage._fxDisposables.forEach(function(d){try{d.dispose()}catch(e){}});
    stage._fxDisposables=disposables;
    setTimeout(done,380);
  }
  function frame(now){
    if(finished)return;
    var dt=Math.min(0.05,(now-last)/1000)*speed;last=now;elapsed+=dt;
    if(TRAY.skip||!TRAY.open||document.hidden){finishNow();return}
    if(elapsed>2.6){
      /* assentamento guiado final: converge rápido e suave para o alvo */
      bodies.forEach(function(b){
        var ph=b.phys;if(ph.settled)return;ph.delay=0;
        var k=1-Math.pow(0.00001,dt);
        quatSlerpInPlace(ph.q,ph.targetQ,k);
        ph.p[0]+=(ph.tx-ph.p[0])*k;ph.p[2]+=(ph.tz-ph.p[2])*k;
        ph.p[1]+=(ph.restY-ph.p[1])*k;
        if(quatAngleTo(ph.q,ph.targetQ)<0.02&&Math.hypot(ph.tx-ph.p[0],ph.tz-ph.p[2])<0.06){
          ph.settled=true;ph.q=ph.targetQ.slice();ph.p=[ph.tx,ph.restY,ph.tz];
        }
      });
    }else{
      acc+=dt;var guard=0,impacts=[];
      while(acc>=STEP&&guard++<10){
        impacts=stepDicePhysics(physBodies,STEP,
          {bounds:bounds,allowUnsettle:elapsed<2.0});
        acc-=STEP;
      }
      if(acc>STEP)acc=0; /* aparelho lento: descarta atraso, não acelera */
      if(impacts.length)diceSound(Math.max.apply(null,impacts));
    }
    syncMeshes();
    renderer.render(scene,camera);
    if(bodies.every(function(b){return b.phys.settled})||elapsed>3.4){finishNow();return}
    requestAnimationFrame(frame);
  }
  syncMeshes();
  requestAnimationFrame(frame);
