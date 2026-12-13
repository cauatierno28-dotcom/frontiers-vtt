/* sussurro entre jogadores: o mestre lê, e isso é declarado antes do envio */
    var entry=Object.assign({},whisper,{at:Date.now()});
    S.whispers.push(entry);save();
    broadcastFiltered(function(identity){
      if(identity.playerId===whisper.toId)return{kind:'fx-whisper',whisper:entry};
      return null;
    });
    if(whisper.toId===ME.playerId)toast('Sussurro de '+whisper.fromName+': '+whisper.text);
    refreshAll();return;
  }
  S.whispers.push(whisper);save();
  toast('Sussurro de '+whisper.fromName+': '+whisper.text);
  refreshAll();
}
function receiveDiscomfort(who){
  S.whispers.push({id:uid('desconforto'),fromName:who.name,toId:ME.playerId,text:'⚠ Desconforto discreto sinalizado. A autoria fica registrada só para o mestre.',at:Date.now(),discomfort:true});
  save();toast('Um jogador sinalizou desconforto (discreto). Veja em Sessão.');
  refreshAll();
}
function receiveRerollAsk(msg,who){
  S.whispers.push({id:uid('reroll'),fromName:who.name,toId:ME.playerId,recordId:msg.recordId,
    text:'Pediu nova rolagem ligada a '+msg.recordId+(msg.reason?': '+msg.reason:''),at:Date.now(),rerollAsk:true});
  save();toast(who.name+' pediu nova rolagem de '+msg.recordId+'. Autorize em Sessão → Oportunidades.');
  refreshAll();
}
function receiveSuggestion(sug){
  if(!sug)return;
  toast('O mestre sugeriu um painel: '+sug.title+'. Adicionar à sua mesa? (não reorganiza nada sozinho)',[
    {label:'Adicionar',primary:true,fn:function(){addPanel(sug.type,{title:sug.title})}},
    {label:'Ignorar',fn:function(){}}
  ]);
}
function exportDownload(filename,content,type){
  var blob=new Blob([content],{type:type||'text/plain;charset=utf-8'});
  var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;
  document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},400);
}

/* ============================================================
   INTERFACE — folha lateral com abas + doca de atalhos
   ============================================================ */
var SHEET={open:false,tab:'minha-mesa',editingTracker:null,editingCard:null,editingNote:null,viewAs:'eu',addMenu:false,adding:null,panelMenu:null};
/* Frente 13: TABS virou só o dicionário de títulos (e os atalhos
   Alt+1..9). A barra de 11 abas saiu da gaveta: navega-se pelos
   5 destinos e pelo hub de Mais, com seta-símbolo para voltar. */
var TABS=[['minha-mesa','Ficha'],['tokens','Tokens'],['mapa','Mapa e grids'],['imersao','Imersão'],['caderno','Caderno'],['plugins','Plugins'],['sessao','Sessão e presença'],['testes','Testes de aceitação'],['mais','Mais']];
function openSheet(tab){
  refreshCamp();
  /* Frente 14: preparação/cenário/narrativa saíram — qualquer pedido
     antigo dessas abas cai num destino vivo, nunca numa tela vazia. */
  if(tab==='cenario'||tab==='preparacao')tab='mapa';
  if(tab==='narrativa')tab='minha-mesa';
  SHEET.open=true;if(tab)SHEET.tab=tab;
  var el=$('#fx-sheet');if(el){el.hidden=false;el.dataset.tab=SHEET.tab;el.className='fx-sheet'+((SHEET.tab==='mapa'||SHEET.tab==='imersao')?' wide':'')}
  renderSheet();
}
function closeSheet(){SHEET.open=false;var el=$('#fx-sheet');if(el)el.hidden=true}
function renderSheet(){
  var el=$('#fx-sheet');if(!el||!SHEET.open)return;
  el.dataset.tab=SHEET.tab;el.className='fx-sheet'+((SHEET.tab==='mapa'||SHEET.tab==='imersao')?' wide':'');
  var _secondary=SHEET.tab!=='minha-mesa'&&SHEET.tab!=='mais';
  /* Frente 14: voltar/fechar são só símbolos com tooltip;
     o título da gaveta fica (diz onde você está, igual painel) */
  var _ico=function(n){return typeof fxIcon==='function'?fxIcon(n):''};
  var _tip=function(n){return typeof fxTipAttrs==='function'?fxTipAttrs(n):''};
  el.innerHTML='<div class="fx-head">'+
    (_secondary?'<button type="button" class="fx-back fx-icon-btn" data-act="nav-mais" aria-label="Voltar para Mais"'+_tip('Voltar para Mais')+'>'+_ico('voltar')+'</button>':'')+
    '<div class="fx-head-title"><h2>'+esc((TABS.filter(function(t){return t[0]===SHEET.tab})[0]||['',SHEET.tab==='pdf'?'PDFs':'Frontiers'])[1])+'</h2>'+
    '<div class="fx-sub">'+(isHost()?'Você é o mestre':'Jogador')+(roomCode()?' · sala '+esc(roomCode()):'')+' · <span id="fx-save-state">'+esc(saveState)+'</span></div></div>'+
    '<button type="button" class="fx-x fx-icon-btn" data-act="sheet-close" aria-label="Fechar gaveta"'+_tip('Fechar')+'>'+_ico('fechar')+'</button></div>'+
    '<div class="fx-body" id="fx-sheet-body"></div>';
  renderSheetBody();
}
function renderSheetBody(){
  var body=$('#fx-sheet-body');if(!body||!SHEET.open)return;
  var html='';
  if(SHEET.tab==='mais')html=tabMaisHub();
  else if(SHEET.tab==='minha-mesa')html=tabMinhaMesa();
  else if(SHEET.tab==='tokens')html=tabTokens();
  else if(SHEET.tab==='mapa')html=tabMapa();
  else if(SHEET.tab==='imersao')html=tabImersao();
  else if(SHEET.tab==='plugins')html=tabPlugins();
  else if(SHEET.tab==='pdf')html=tabPdfs();
  else if(SHEET.tab==='caderno')html=tabCaderno();
  else if(SHEET.tab==='sessao')html=tabSessao();
  else if(SHEET.tab==='testes')html=tabTestes();
  var keepScroll=(SHEET._lastTab===SHEET.tab)?body.scrollTop:0;
  SHEET._lastTab=SHEET.tab;
  body.innerHTML=html;
  if(keepScroll)body.scrollTop=keepScroll;
  if(SHEET.tab==='mapa')bindMapCanvas();
  if(SHEET.tab==='tokens')renderCropPreview();
}
function refreshAll(){renderDock();renderWidgets();if(SHEET.open)renderSheet();if(TRAY.open&&!TRAY.animating)renderTray()}
function renderNetBits(){renderDock();var el=$('#fx-net-status');if(el)el.textContent=netStatusText()}
function addFormHtml(){
  var a=SHEET.adding;if(!a)return '';
  var type=a.type;
  var titles={barra:'Nova barra',simbolos:'Nova fileira de símbolos',contador:'Novo contador',atributo:'Novo atributo com dado'};
  var defaults={barra:'HP',simbolos:'Adversidade',contador:'Pobreza',atributo:'Força'};
  var extra='';
  if(type==='barra'){
    extra='<label class="fx-field">Valor atual<input type="number" id="add-value" value="16"></label>'+
      '<label class="fx-field">Máximo<input type="number" id="add-max" value="18"></label>';
  }else if(type==='simbolos'){
    extra='<label class="fx-field">Quantos símbolos<input type="number" id="add-max" value="5" min="1" max="24"></label>'+
      '<label class="fx-field">Acesos agora<input type="number" id="add-value" value="5" min="0" max="24"></label>';
  }else if(type==='contador'){
    extra='<label class="fx-field">Valor<input type="number" id="add-value" value="30"></label>'+
      '<label class="fx-field">Passo grande (±)<input type="number" id="add-big" value="5" min="1"></label>'+
      '<label class="fx-field">Rótulo de cima<input id="add-label-top" value="Punhados"></label>'+
      '<label class="fx-field">Rótulo de baixo<input id="add-label-bottom" value="Sacos"></label>';
  }else if(type==='atributo'){
    extra='<label class="fx-field">Dado do atributo<select id="add-die">'+
      [4,6,8,10,12,20,100].map(function(d){return '<option value="'+d+'"'+(d===12?' selected':'')+'>d'+d+'</option>'}).join('')+'</select></label>'+
      '<label class="fx-field">Bônus (opcional)<input type="number" id="add-bonus" value="0"></label>'+
      '<label class="fx-field" style="justify-content:flex-end"><span><input type="checkbox" id="add-explode" checked style="width:auto;min-height:0"> Dado explosivo (!)</span></label>';
  }
  return '<div class="fx-card fx-addform" id="fx-addform"><h3>'+titles[type]+'</h3>'+
    '<div class="fx-grid2">'+
    '<label class="fx-field">'+(type==='atributo'?'Nome do atributo':'Nome')+'<input id="add-name" value="'+defaults[type]+'" placeholder="Ex.: '+(type==='atributo'?'Força':'HP')+'"></label>'+
    extra+'</div>'+
    '<p class="fx-muted">Depois dá para trocar nome, símbolo e cor no ••• do bloco.</p>'+
    '<div class="fx-row"><button class="fx-btn primary" data-act="ficha-add-confirm">Adicionar à ficha</button>'+
    '<button class="fx-btn" data-act="ficha-add-cancel">Cancelar</button></div></div>';
}
function addMenuHtml(){
  if(!SHEET.addMenu)return '';
  var styles=[
    ['barra','Barra','♥ HP 16 · max 18','linear-gradient(90deg,#e35d6a,#8e2434)'],
    ['simbolos','Símbolos','◆ ◆ ◆ ◆ ◆','linear-gradient(90deg,#9a5cff,#5b21b6)'],
    ['contador','Contador','-5 − 30 + +5','linear-gradient(90deg,#a8742c,#6d4826)'],
    ['atributo','Atributo + dado','Força · d12','linear-gradient(90deg,#2f7d5b,#123c2a)']
  ];
  var others=PANEL_TYPES.filter(function(p){
    return ['barra','simbolos','contador','atributo','recurso','icones','caixas','contagem'].indexOf(p[0])<0;
  });
  return '<div class="fx-addmenu" id="fx-addmenu" role="group" aria-label="Adicionar bloco à ficha">'+
    '<div class="fx-addgrid">'+styles.map(function(s){
      return '<button type="button" class="fx-addstyle" data-act="ficha-add-type" data-type="'+s[0]+'">'+
        '<span class="fx-addstyle-prev" style="background:'+s[3]+'">'+s[2]+'</span>'+
        '<strong>'+s[1]+'</strong></button>';
    }).join('')+'</div>'+
    '<div class="fx-row" style="margin-top:10px"><span class="fx-muted">Outros blocos:</span>'+
    others.map(function(p){return '<button class="fx-chip" data-act="panel-add" data-type="'+p[0]+'">+ '+p[1]+'</button>'}).join('')+
    '</div></div>';
}
function tabMinhaMesa(){
  var layout=S.layouts[S.profile]||{};
  var sharedList=Object.keys(S.shared).map(function(id){return S.shared[id]});
  var fichaPanels=S.panels.filter(function(p){return p.trackerId});
  var otherPanels=S.panels.filter(function(p){return !p.trackerId});
  var html='<div class="fx-ficha-top">'+
    '<div class="fx-row" role="group" aria-label="Perfil da minha mesa">'+
      [['exploracao','Exploração'],['combate','Combate']].map(function(p){
        return '<button class="fx-chip" data-act="profile" data-profile="'+p[0]+'" aria-pressed="'+(S.profile===p[0])+'">'+p[1]+'</button>'}).join('')+
      '<span class="fx-muted" style="margin-left:auto;font-size:12px">'+esc(saveState)+'</span>'+
    '</div>'+
    '<p class="fx-muted" style="margin:8px 0 0">Sua ficha, só na sua tela. Toque no <strong>+</strong> para adicionar blocos.</p>'+
    '</div>';
  html+='<div class="fx-ficha-stack" aria-label="Minha ficha">';
  if(!fichaPanels.length&&!otherPanels.length){
    html+='<div class="fx-block" style="text-align:center;padding:22px 16px"><strong style="font-size:16px">Ficha vazia, mapa limpo</strong>'+
      '<p class="fx-muted">Sem sistema e sem regra pronta. Comece por um modelo simples ou monte bloco a bloco com o <b>+</b> aqui embaixo.</p>'+
      '<div class="fx-row" style="justify-content:center"><button class="fx-btn primary" data-act="template" data-name="livre-personagem">Personagem simples</button>'+
      '<button class="fx-btn" data-act="template" data-name="livre-vazia">Continuar vazia</button></div></div>';
  }
  fichaPanels.forEach(function(p){
    var t=trackerById(p.trackerId);
    if(t)html+=trackerHtml(t,p);
  });
  otherPanels.forEach(function(p){
    var l=layout[p.id]||{};
    html+='<div class="fx-block"><div class="fx-block-head"><strong>'+esc(p.title)+'</strong>'+
      '<span class="fx-pill">'+(l.hidden?'oculto no mapa':'no mapa')+'</span>'+
      '<button type="button" class="fx-dots" data-act="panel-menu" data-id="'+p.id+'" aria-label="Opções de '+esc(p.title)+'" data-fx-tip="Opções do bloco"><span aria-hidden="true">•••</span></button></div>'+
      (SHEET.panelMenu===p.id
        ?'<div class="fx-row"><button class="fx-btn small" data-act="'+(l.hidden?'panel-show':'panel-hide')+'" data-id="'+p.id+'">'+(l.hidden?'Mostrar no mapa':'Tirar do mapa')+'</button>'+
         '<button class="fx-btn small" data-act="panel-duplicate" data-id="'+p.id+'">Duplicar</button>'+
         '<button class="fx-btn small danger" data-act="panel-delete" data-id="'+p.id+'">Excluir</button></div>'
        :'<p class="fx-muted" style="margin:0">Bloco flutuante sobre o mapa — arraste pelo título para posicionar.</p>')+
      '</div>';
  });
  sharedList.forEach(function(entry){
    var t=entry.tracker;var l=layout['shared-'+t.id]||{};
    html+='<div class="fx-block"><div class="fx-block-head"><strong>'+esc(t.title)+'</strong>'+
      '<span class="fx-muted">de '+esc(t.ownerName||'')+'</span>'+
      '<button class="fx-btn small" data-act="'+((l.hidden||!layout['shared-'+t.id])?'shared-pin':'shared-unpin')+'" data-id="'+t.id+'">'+
      ((l.hidden||!layout['shared-'+t.id])?'Fixar no mapa':'Tirar do mapa')+'</button></div>'+
      '<p class="fx-muted" style="margin:0">'+(entry.summaryOnly?'Estado: '+esc(t.summary):t.value+' / '+t.max)+'</p></div>';
  });
  html+='</div>';
  html+='<div class="fx-plus-row"><button type="button" class="fx-plus-big" data-act="ficha-add-toggle" aria-expanded="'+(!!SHEET.addMenu)+'" aria-label="Adicionar bloco à ficha">+</button>'+
    '<span class="fx-muted">Adicionar bloco: barra, símbolos, contador ou atributo com dado</span></div>';
  html+=addMenuHtml();
  html+=addFormHtml();
  if(SHEET.editingTracker){
    var et=trackerById(SHEET.editingTracker);
    if(et)html+=trackerEditorHtml(et);
  }
  html+='<details class="fx-det" style="margin-top:14px"><summary>Modelos prontos</summary>'+
    '<div class="fx-row" style="margin-top:8px">'+
    '<button class="fx-btn small" data-act="template" data-name="livre-personagem">Personagem simples (livre)</button>'+
    '<button class="fx-btn small" data-act="template" data-name="livre-criatura">Criatura simples (livre)</button>'+
    '<button class="fx-btn small" data-act="template" data-name="livre-vazia">Mesa vazia</button>'+
    '<button class="fx-btn small" data-act="template" data-name="foto">Modelo da foto (HP · Determinação · Adversidade · Pobreza)</button>'+
    '<button class="fx-btn small" data-act="template" data-name="exploracao">Exploração</button></div>'+
    '<details class="fx-det" style="margin-top:8px"><summary>Sistema (opcional)</summary>'+
    '<div class="fx-row" style="margin-top:8px">'+
    '<button class="fx-btn small" data-act="template" data-name="genesis-combate">Gênesis combate</button>'+
    '</div></details></details>';
  if(S.trash.length){
    html+='<details class="fx-det"><summary>Lixeira ('+S.trash.length+') — dá para recuperar</summary><div class="fx-list" style="margin-top:8px">'+
      S.trash.map(function(item,i){
        return '<div class="fx-item"><div class="fx-row" style="justify-content:space-between"><span>'+esc(item.panel.title)+'</span>'+
        '<button class="fx-btn small" data-act="trash-restore" data-i="'+i+'">Restaurar</button></div></div>'}).join('')+'</div></details>';
  }
  html+='<details class="fx-det"><summary>Clima, som e reações da mesa</summary><div style="margin-top:8px">'+ambienteCardHtml()+'</div></details>';
  if(isHost()){
    html+='<details class="fx-det"><summary>Mestre: pausa, trava, rodada e sugestões</summary>'+
      '<p class="fx-muted" style="margin-top:8px">Sugerir um bloco não reorganiza a tela de ninguém — cada pessoa decide.</p>'+
      '<div class="fx-row"><select class="fx-input" id="fx-suggest-type" style="flex:1">'+PANEL_TYPES.map(function(p){return '<option value="'+p[0]+'">'+p[1]+'</option>'}).join('')+'</select>'+
      '<input class="fx-input" id="fx-suggest-title" placeholder="Título sugerido" style="flex:1">'+
      '<button class="fx-btn primary" data-act="suggest-send">Sugerir ao grupo</button></div>'+
      '<div class="fx-row" style="margin-top:10px"><button class="fx-btn" data-act="pause-toggle">'+(S.board.paused?'Retomar a mesa':'Pausar a mesa')+'</button>'+
      '<button class="fx-btn" data-act="lock-toggle">'+(S.board.locked?'Destravar peças':'Travar peças')+'</button>'+
      '<button class="fx-btn" data-act="round-advance">Avançar rodada</button></div></details>';
  }
  return html;
}
function trackerEditorHtml(t){
  var style=trackerStyle(t);
  var viewers=t.visibility==='privado'?'Só você vê nome e valor.':
    t.visibility==='mestre'?'Você e o mestre veem nome e valor.':
    t.visibility==='grupo-resumo'?'O grupo vê nome e estado resumido ('+summaryFor(t)+'); o número fica com você.':
    'Todo o grupo vê nome e valor.';
  var styleFields='';
  if(style==='atributo'){
    styleFields='<label class="fx-field">Dado<select id="te-die">'+[4,6,8,10,12,20,100].map(function(d){
        return '<option value="'+d+'"'+((t.die||12)===d?' selected':'')+'>d'+d+'</option>'}).join('')+'</select></label>'+
      '<label class="fx-field">Bônus<input type="number" id="te-bonus" value="'+(t.bonus||0)+'"></label>'+
      '<label class="fx-field" style="justify-content:flex-end"><span><input type="checkbox" id="te-explode" '+(t.explode?'checked':'')+' style="width:auto;min-height:0"> Explosivo (!)</span></label>';
  }else if(style==='contador'){
    styleFields='<label class="fx-field">Valor<input type="number" id="te-value" value="'+t.value+'"></label>'+
      '<label class="fx-field">Passo grande (±)<input type="number" id="te-big" value="'+(t.bigStep||5)+'" min="1"></label>'+
      '<label class="fx-field">Rótulo de cima<input id="te-label-top" value="'+esc(t.labelTop||'')+'"></label>'+
      '<label class="fx-field">Rótulo de baixo<input id="te-label-bottom" value="'+esc(t.labelBottom||'')+'"></label>'+
      '<label class="fx-field">Mínimo<input type="number" id="te-min" value="'+t.min+'"></label>'+
      '<label class="fx-field">Máximo<input type="number" id="te-max" value="'+t.max+'"></label>';
  }else{
    styleFields='<label class="fx-field">Valor<input type="number" id="te-value" value="'+t.value+'"></label>'+
      '<label class="fx-field">'+(style==='simbolos'?'Quantidade de símbolos':'Máximo')+'<input type="number" id="te-max" value="'+t.max+'" min="1" max="999"></label>'+
      '<label class="fx-field">Mínimo<input type="number" id="te-min" value="'+t.min+'"></label>';
  }
  return '<div class="fx-card" id="fx-tracker-editor"><h3>Editar: '+esc(t.title)+'</h3>'+
    '<div class="fx-grid2">'+
    '<label class="fx-field">Nome<input id="te-title" value="'+esc(t.title)+'"></label>'+
    '<label class="fx-field">Estilo<select id="te-format">'+
      [['barra','Barra'],['icones','Fileira de símbolos'],['contador','Contador central'],['atributo','Atributo com dado'],['relogio','Relógio'],['linhas','Conjunto de linhas']].map(function(o){
        return '<option value="'+o[0]+'"'+(t.format===o[0]?' selected':'')+'>'+o[1]+'</option>'}).join('')+'</select></label>'+
    styleFields+'</div>'+
    '<div class="fx-field" style="margin-top:10px">Símbolo'+
      '<div class="fx-sympick" role="group" aria-label="Escolher símbolo">'+
      SYMBOL_PICK.map(function(s){
        return '<button type="button" data-act="te-symbol" data-symbol="'+s+'" aria-pressed="'+(t.icon===s)+'" aria-label="Símbolo '+s+'">'+s+'</button>';
      }).join('')+
      '<input id="te-icon" value="'+esc(t.icon||'')+'" maxlength="3" aria-label="Símbolo personalizado" style="width:56px;text-align:center"></div></div>'+
    '<div class="fx-field" style="margin-top:10px">Cor'+
      '<div class="fx-sympick" role="group" aria-label="Escolher cor">'+
      COLOR_PICK.map(function(c){
        return '<button type="button" class="fx-colorpick" data-act="te-color-pick" data-color="'+c+'" aria-pressed="'+(t.color===c)+'" aria-label="Cor '+c+'" style="background:'+c+'"></button>';
      }).join('')+
      '<input type="color" id="te-color" value="'+esc(t.color||'#c47b3a')+'" aria-label="Cor personalizada" style="width:52px;height:40px;padding:2px"></div></div>'+
    '<details class="fx-det" style="margin-top:12px"><summary>Quem vê, quem edita e automações</summary>'+
    '<div class="fx-grid2" style="margin-top:8px">'+
    '<label class="fx-field">Quem pode ver<select id="te-visibility">'+
      [['privado','Só eu'],['mestre','Eu + mestre'],['grupo-resumo','Grupo (resumo)'],['grupo-numero','Grupo (número)']].map(function(o){
        return '<option value="'+o[0]+'" '+(t.visibility===o[0]?'selected':'')+'>'+o[1]+'</option>'}).join('')+'</select></label>'+
    '<label class="fx-field">Quem pode editar<select id="te-editable">'+
      [['dono','Só o dono'],['grupo','O grupo']].map(function(o){
        return '<option value="'+o[0]+'" '+(t.editableBy===o[0]?'selected':'')+'>'+o[1]+'</option>'}).join('')+'</select></label>'+
    '<label class="fx-field">Pertence a<select id="te-owner-type">'+['pessoa','personagem','token','grupo','cena','campanha'].map(function(o){
      return '<option '+(t.ownerType===o?'selected':'')+'>'+o+'</option>'}).join('')+'</select></label>'+
    '<label class="fx-field">Passo<input type="number" id="te-step" value="'+t.step+'" step="0.5"></label>'+
    '<label class="fx-field">Avanço por rodada<input type="number" id="te-advance" value="'+t.advancePerTurn+'"></label>'+
    '<label class="fx-field">Alerta ao chegar em<input type="number" id="te-alert" value="'+(t.alertAt==null?'':t.alertAt)+'" placeholder="—"></label>'+
    '</div>'+
    '<div class="fx-row" style="margin:10px 0">'+
      '<button class="fx-chip" data-act="te-overflow" aria-pressed="'+t.allowOverflow+'">Permitir passar do máximo</button>'+
      '<button class="fx-chip" data-act="te-automation" aria-pressed="'+t.automation+'">Automação por rodada</button>'+
      '<button class="fx-chip" data-act="te-sound" aria-pressed="'+t.sound+'">Som ao mudar</button></div>'+
    '<p class="fx-muted"><strong>Quem vê:</strong> '+esc(viewers)+'</p></details>'+
    '<div class="fx-row" style="margin-top:10px"><button class="fx-btn primary" data-act="te-save" data-id="'+t.id+'">Salvar</button>'+
    '<button class="fx-btn" data-act="te-close">Fechar</button>'+
    '<button class="fx-btn danger" data-act="tracker-delete" data-id="'+t.id+'" style="margin-left:auto">Excluir bloco</button></div>'+
    ((t.log&&t.log.length)?'<details class="fx-det" style="margin-top:10px"><summary>Quem alterou</summary><div class="fx-list" style="margin-top:8px">'+t.log.slice().reverse().slice(0,8).map(function(l){
      return '<div class="fx-item">'+esc(l.who)+': '+l.from+' → '+l.to+' <span class="fx-muted">'+fmtTime(l.at)+'</span></div>'}).join('')+'</div></details>':'')+
  '</div>';
}
function squareCropDataUrl(dataUrl,cb){
  var img=new Image();
  img.onload=function(){
    var size=512,canvas=document.createElement('canvas');
    canvas.width=size;canvas.height=size;
    var ctx=canvas.getContext('2d');
    var scale=Math.max(size/img.naturalWidth,size/img.naturalHeight);
    ctx.drawImage(img,(size-img.naturalWidth*scale)/2,(size-img.naturalHeight*scale)/2,
      img.naturalWidth*scale,img.naturalHeight*scale);
    cb(canvas.toDataURL('image/png'));
  };
  img.onerror=function(){cb(dataUrl)};
  img.src=dataUrl;
}
function quickTokenFromFile(file){
  if(!file)return;
  processImageFile(file,function(dataUrl){
    squareCropDataUrl(dataUrl,function(cropped){
      var base=String(file.name||'').replace(/\.[^.]+$/,'').replace(/[-_]+/g,' ').trim();
      var tk=newTokenDraft();
      tk.name=base&&base.length>1?base.slice(0,40):'Meu personagem';
      tk.image=cropped;tk.original=dataUrl;tk.hp=20;tk.maxHp=20;
      S.tokens.push(tk);save();renderSheetBody();
      toast('Token de '+tk.name+' criado da sua foto. Toque em “Colocar no mapa” — nome, PV e moldura dá para ajustar no •••.');
    });
  });
}
function tabTokens(){
  var html='<div class="fx-card"><h3>Token = a foto que você importa</h3>'+
    '<p class="fx-muted">Escolha a foto do personagem e pronto: ela vira o token na hora. Depois é só colocar no mapa e arrastar.</p>'+
    '<label class="fx-dropzone" id="fx-token-dropzone">'+
      '<span class="fx-dropzone-plus" aria-hidden="true">+</span>'+
      '<strong>Importar foto do personagem</strong>'+
      '<span class="fx-muted">toque para escolher, arraste a imagem ou cole com Ctrl+V</span>'+
      '<input type="file" id="fx-token-quick-file" accept="image/png,image/jpeg,image/webp" hidden>'+
    '</label>'+
    '<div class="fx-row" style="margin-top:8px"><button class="fx-btn small" data-act="rail-proxy" data-proxy="Tokens">Tokens da campanha (mesa principal)</button></div>'+
    '</div>';
  if(TOKEN_EDIT){
    var d=TOKEN_EDIT;
    html+='<div class="fx-card" id="fx-token-studio"><h3>Ajustar token</h3>'+
    '<div class="fx-grid2"><div>'+
      '<label class="fx-field">Trocar a foto<input type="file" id="fx-token-file" accept="image/png,image/jpeg,image/webp"></label>'+
      '<div id="fx-token-drop" style="border:2px dashed var(--fx-line);border-radius:14px;padding:14px;text-align:center;margin-top:8px" tabindex="0">Arraste a foto aqui ou cole com Ctrl+V</div>'+
      '<canvas id="fx-crop-canvas" width="260" height="260" style="width:260px;max-width:100%;margin-top:10px;background:#08130e;border-radius:16px" aria-label="Prévia do corte do token"></canvas>'+
      '<div class="fx-grid2" style="margin-top:8px">'+
        '<label class="fx-field">Zoom<input type="range" id="crop-zoom" min="0.6" max="3" step="0.05" value="'+d.crop.zoom+'"></label>'+
        '<label class="fx-field">Girar<input type="range" id="crop-rot" min="-180" max="180" step="1" value="'+d.crop.rot+'"></label>'+
        '<label class="fx-field">Mover X<input type="range" id="crop-x" min="-120" max="120" step="1" value="'+d.crop.x+'"></label>'+
        '<label class="fx-field">Mover Y<input type="range" id="crop-y" min="-120" max="120" step="1" value="'+d.crop.y+'"></label>'+
      '</div><button class="fx-btn small" data-act="crop-reset">Desfazer ajuste</button></div>'+
    '<div><div class="fx-grid2">'+
      '<label class="fx-field">Nome<input id="tk-name" value="'+esc(d.name)+'" placeholder="Nome do personagem"></label>'+
      '<label class="fx-field">Tipo<select id="tk-kind">'+[['heroi','Herói'],['npc','NPC'],['objeto','Objeto'],['efeito','Efeito'],['marcador','Marcador']].map(function(o){
        return '<option value="'+o[0]+'" '+(d.kind===o[0]?'selected':'')+'>'+o[1]+'</option>'}).join('')+'</select></label>'+
      '<label class="fx-field">Forma<select id="tk-shape">'+[['circulo','Círculo'],['quadrado','Quadrado'],['hexagono','Hexágono'],['livre','Silhueta livre']].map(function(o){
        return '<option value="'+o[0]+'" '+(d.shape===o[0]?'selected':'')+'>'+o[1]+'</option>'}).join('')+'</select></label>'+
      '<label class="fx-field">Cor da moldura<input type="color" id="tk-frame" value="'+esc(d.frameColor)+'"></label>'+
      '<label class="fx-field">Espessura<input type="range" id="tk-frame-w" min="0" max="10" value="'+d.frameWidth+'"></label>'+
      '<label class="fx-field">Tamanho (casas)<input type="number" id="tk-size" min="0.5" max="4" step="0.5" value="'+d.sizeHouses+'"></label>'+
      '<label class="fx-field">PV<input type="number" id="tk-hp" value="'+d.hp+'"></label>'+
      '<label class="fx-field">PV máx.<input type="number" id="tk-maxhp" value="'+d.maxHp+'"></label>'+
      '</div>'+
      '<div class="fx-row" style="margin:10px 0"><button class="fx-chip" data-act="tk-released" aria-pressed="'+d.released+'">Liberado para escolher</button>'+
      '<button class="fx-chip" data-act="tk-glow" aria-pressed="'+d.glow+'">Brilho</button>'+
      '<button class="fx-chip" data-act="tk-indicators" aria-pressed="'+d.indicators+'">Indicadores (PV)</button></div>'+
      '<div class="fx-row"><button class="fx-btn primary" data-act="token-save">Salvar token</button>'+
      '<button class="fx-btn" data-act="token-cancel">Cancelar</button></div>'+
      '</div></div></div>';
  }
  html+='<div class="fx-card"><h3>Meus tokens ('+S.tokens.length+')</h3>';
  if(!S.tokens.length)html+='<p class="fx-muted">Nenhum token ainda. Importe a primeira foto aqui em cima.</p>';
  html+='<div class="fx-token-grid">'+S.tokens.map(function(tk){
    var radius=tk.shape==='circulo'?'50%':tk.shape==='hexagono'?'18%':'14%';
    var placed=S.board.placed.some(function(pl){return pl.tokenId===tk.id});
    return '<div class="fx-token-card">'+
      '<img src="'+esc(tk.image)+'" alt="Token de '+esc(tk.name)+'" style="border-radius:'+radius+';border-color:'+esc(tk.frameColor)+'">'+
      '<strong>'+esc(tk.name)+'</strong>'+
      '<span class="fx-muted">'+esc(tk.kind)+' · '+tk.hp+'/'+tk.maxHp+' PV'+(placed?' · no mapa':'')+'</span>'+
      '<button class="fx-btn small primary" data-act="token-place" data-id="'+tk.id+'">Colocar no mapa</button>'+
      '<div class="fx-row" style="justify-content:center">'+
      '<button class="fx-btn small" data-act="token-edit" data-id="'+tk.id+'" aria-label="Ajustar '+esc(tk.name)+'">••• Ajustar</button>'+
      '<button class="fx-btn small danger" data-act="token-delete" data-id="'+tk.id+'" aria-label="Excluir '+esc(tk.name)+'">Excluir</button></div></div>';
  }).join('')+'</div></div>';
  html+='<details class="fx-det"><summary>Sem foto? Retratos do site (sugestão)</summary>'+
    '<p class="fx-muted" style="margin-top:8px">Só se você quiser — sua foto nunca é trocada por um retrato do site.</p>'+
    '<div class="fx-row">'+SUGGESTIONS.map(function(src){
      return '<button data-act="token-suggest-quick" data-src="'+src+'" style="border:none;background:none;cursor:pointer;padding:0" aria-label="Usar retrato sugerido"><img src="'+src+'" alt="" style="width:56px;height:56px;border-radius:50%;object-fit:cover"></button>'}).join('')+
    '</div></details>';
  if(CAMP.characters.length){
    html+='<details class="fx-det"><summary>Personagens da campanha</summary><div class="fx-list" style="margin-top:8px">'+
      CAMP.characters.map(function(c){
        return '<div class="fx-item"><strong>'+esc(c.name)+'</strong> <span class="fx-pill">'+esc(c.kind)+'</span>'+
        (c.kind==='heroi'&&c.claimable&&!c.hidden?'<span class="fx-pill ok">escolhível</span>':'<span class="fx-pill warn">não escolhível</span>')+
        '<span class="fx-muted">'+(c.maxHp?' '+c.hp+'/'+c.maxHp+' PV':'')+'</span></div>'}).join('')+'</div></details>';
  }
  return html;
}
