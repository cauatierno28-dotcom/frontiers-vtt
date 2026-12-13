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
var TABS=[['minha-mesa','Minha mesa'],['tokens','Tokens'],['mapa','Mapa e grids'],['imersao','Imersão'],['caderno','Caderno'],['plugins','Plugins'],['sessao','Sessão'],['testes','Testes']];
function openSheet(tab){
  refreshCamp();
  if(tab==='cenario')tab='mapa';
  if(tab==='narrativa')tab='minha-mesa';
  SHEET.open=true;if(tab)SHEET.tab=tab;
  var el=$('#fx-sheet');if(el){el.hidden=false;el.dataset.tab=SHEET.tab;el.className='fx-sheet'+((SHEET.tab==='mapa'||SHEET.tab==='imersao')?' wide':'')}
  renderSheet();
}
function closeSheet(){SHEET.open=false;var el=$('#fx-sheet');if(el)el.hidden=true}
function renderSheet(){
  var el=$('#fx-sheet');if(!el||!SHEET.open)return;
  el.dataset.tab=SHEET.tab;el.className='fx-sheet'+((SHEET.tab==='mapa'||SHEET.tab==='imersao')?' wide':'');
  el.innerHTML='<div class="fx-head"><div><h2>'+esc((TABS.filter(function(t){return t[0]===SHEET.tab})[0]||['',SHEET.tab==='pdf'?'PDFs':'Frontiers'])[1])+'</h2>'+
    '<div class="fx-sub">'+(isHost()?'Você é o mestre':'Jogador')+(roomCode()?' · sala '+esc(roomCode()):'')+' · <span id="fx-save-state">'+esc(saveState)+'</span></div></div>'+
    '<button class="fx-x" data-act="sheet-close" aria-label="Fechar">×</button></div>'+
    '<nav class="fx-tabs" aria-label="Áreas">'+TABS.map(function(t){
      return '<button data-act="sheet-tab" data-tab="'+t[0]+'" aria-pressed="'+(SHEET.tab===t[0])+'">'+t[1]+'</button>'}).join('')+'</nav>'+
    '<div class="fx-body" id="fx-sheet-body"></div>';
  renderSheetBody();
}
function renderSheetBody(){
  var body=$('#fx-sheet-body');if(!body||!SHEET.open)return;
  var html='';
  if(SHEET.tab==='minha-mesa')html=tabMinhaMesa();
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
  var tabsNav=document.querySelector('#fx-sheet .fx-tabs');
  var activeTab=tabsNav&&tabsNav.querySelector('button[aria-pressed="true"]');
  if(tabsNav&&activeTab){
    var target=activeTab.offsetLeft-(tabsNav.clientWidth-activeTab.offsetWidth)/2;
    tabsNav.scrollLeft=Math.max(0,target);
  }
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
      '<button type="button" class="fx-dots" data-act="panel-menu" data-id="'+p.id+'" aria-label="Opções de '+esc(p.title)+'">•••</button></div>'+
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

function tabCenario(){
  var sc=activeScenario(),g=sc.grid;
  if(!sc.ambience)sc.ambience={light:'dia',weather:'nenhum'};
  var tools=[['terreno','Terreno'],['carimbo','Objetos'],['retangulo','Retângulo'],['linha','Linha'],['balde','Balde'],
    ['parede','Parede'],['porta','Porta'],['rotulo','Rótulo'],['area','Área de efeito'],['borracha','Borracha'],
    ['mover','Mover peça'],['regua','Régua'],['camera','Câmera']];
  var cats=['Natureza','Construções','Interior','Magia e tesouro'];
  var stampsShown=STAMPS.filter(function(s){return s[3]===BOARD.stampCat});
  var html='<div class="fx-card"><h3>Criar o cenário no próprio VTT</h3>'+
    '<p class="fx-muted">Pinte o terreno, carimbe objetos pintados, levante paredes e portas — ou gere um cenário pronto em um toque e ajuste do seu jeito. Depois publique na mesa herdando escala e paredes.</p>'+
    '<div class="fx-row"><select class="fx-input" id="fx-scenario-select" style="flex:1">'+
      S.scenarios.map(function(x){return '<option value="'+x.id+'" '+(x.id===sc.id?'selected':'')+'>'+esc(x.name)+(x.published?' · publicado':'')+'</option>'}).join('')+'</select>'+
      '<button class="fx-btn" data-act="scenario-new">Novo cenário</button>'+
      '<button class="fx-btn" data-act="scenario-duplicate">Duplicar</button></div>'+
    '<div class="fx-grid2" style="margin-top:8px">'+
      '<label class="fx-field">Nome<input id="sc-name" value="'+esc(sc.name)+'"></label>'+
      '<label class="fx-field">Atlas (império / cidade / local)<input id="sc-atlas" value="'+esc(sc.atlasPath)+'" placeholder="Ex.: Império Central / Porto / Casa das bombas"></label></div>'+
    '<div class="fx-gen-row" role="group" aria-label="Gerar cenário pronto">'+
      '<span class="fx-gen-label">Gerar pronto:</span>'+
      [['masmorra','Masmorra'],['taverna','Taverna'],['floresta','Floresta'],['vila','Vila'],['caverna','Caverna']].map(function(t){
        return '<button class="fx-chip fx-gen-btn" data-act="gen-scenario" data-theme="'+t[0]+'">'+t[1]+'</button>'}).join('')+
    '</div>'+
    '<div class="fx-row" style="margin:10px 0" role="group" aria-label="Modo">'+
      '<button class="fx-chip" data-act="board-mode" data-mode="editar" aria-pressed="'+(BOARD.mode==='editar')+'">Editar cenário</button>'+
      '<button class="fx-chip" data-act="board-mode" data-mode="jogar" aria-pressed="'+(BOARD.mode==='jogar')+'">Usar na mesa (mover peças)</button>'+
      (S.board.paused?'<span class="fx-pill warn">mesa pausada</span>':'')+(S.board.locked?'<span class="fx-pill warn">peças travadas</span>':'')+'</div>'+
    '<div class="fx-tools" role="group" aria-label="Ferramentas">'+tools.map(function(t){
      return '<button data-act="board-tool" data-tool="'+t[0]+'" aria-pressed="'+(BOARD.tool===t[0])+'">'+t[1]+'</button>'}).join('')+'</div>'+
    '<div class="fx-row" style="margin:0 0 8px" role="group" aria-label="Pincel e camadas">'+
      '<span class="fx-muted">Pincel:</span>'+
      [1,2,3].map(function(b){return '<button class="fx-chip" data-act="brush" data-brush="'+b+'" aria-pressed="'+(BOARD.brush===b)+'">'+(b===1?'1 casa':b+'×'+b)+'</button>'}).join('')+
      '<span class="fx-muted" style="margin-left:6px">Camadas:</span>'+
      [['terreno','Terreno'],['objetos','Objetos'],['paredes','Paredes'],['rotulos','Rótulos']].map(function(l){
        return '<button class="fx-chip" data-act="layer-toggle" data-layer="'+l[0]+'" aria-pressed="'+BOARD.layers[l[0]]+'">'+l[1]+'</button>'}).join('')+
    '</div>'+
    '<div class="fx-swatches" aria-label="Terrenos">'+TERRAINS.map(function(t){
      return '<button data-act="board-terrain" data-terrain="'+t[0]+'" aria-pressed="'+(BOARD.terrain===t[0])+'" style="background:'+t[2]+'" title="'+t[1]+'">'+t[1].split(' ')[0]+'</button>'}).join('')+'</div>'+
    '<div class="fx-row" style="margin:10px 0 6px" role="group" aria-label="Categorias de objetos">'+
      cats.map(function(c){return '<button class="fx-chip" data-act="stamp-cat" data-cat="'+c+'" aria-pressed="'+(BOARD.stampCat===c)+'">'+c+'</button>'}).join('')+
    '</div>'+
    '<div class="fx-stamp-grid" aria-label="Objetos pintados">'+stampsShown.map(function(s){
      return '<button class="fx-stamp-btn" data-act="board-stamp" data-stamp="'+s[0]+'" aria-pressed="'+(BOARD.stamp===s[0])+'" title="'+s[1]+'">'+
        '<canvas class="fx-stamp-prev" data-stamp="'+s[0]+'" width="64" height="64" aria-hidden="true"></canvas>'+
        '<span>'+s[1]+'</span></button>'}).join('')+'</div>'+
    '<div class="fx-row" style="margin:8px 0" role="group" aria-label="Ajuste do objeto">'+
      '<label class="fx-field" style="flex:1;min-width:150px">Tamanho do objeto<input type="range" id="fx-stamp-scale" min="0.6" max="2.4" step="0.1" value="'+BOARD.stampScale+'"></label>'+
      '<button class="fx-btn small" data-act="stamp-rot">Girar 45° ('+BOARD.stampRot+'°)</button>'+
      '<span class="fx-muted">Cada carimbo nasce com variação própria; pincel maior espalha objetos como floresta.</span></div>';
  if(BOARD.tool==='rotulo'){
    html+='<div class="fx-row" style="margin:0 0 8px"><input class="fx-input" id="fx-label-text" placeholder="Nome do lugar (ex.: Porto das Bombas)" value="'+esc(BOARD.labelText||'')+'" style="flex:1">'+
      '<span class="fx-muted">Clique numa casa para colocar o rótulo; texto vazio apaga.</span></div>';
  }
  if(BOARD.tool==='area'){
    html+='<div class="fx-row" style="margin:0 0 8px" role="group" aria-label="Forma da área">'+
      [['circulo','Círculo'],['cone','Cone'],['linha','Linha']].map(function(s){
        return '<button class="fx-chip" data-act="area-shape" data-shape="'+s[0]+'" aria-pressed="'+(BOARD.areaShape===s[0])+'">'+s[1]+'</button>'}).join('')+
      '<button class="fx-btn small" data-act="area-clear">Limpar área</button>'+
      '<span class="fx-muted">Clique na origem e arraste: o tamanho sai em '+esc(g.unit)+' da cena.</span></div>';
  }
  html+='<div class="fx-boardwrap"><canvas id="fx-board" tabindex="0" aria-label="Grade do cenário '+esc(sc.name)+'"></canvas></div>'+
    '<div class="fx-row" style="margin-top:8px"><span id="fx-move-status" class="fx-pill copper">Mesa livre: movimento sem regra imposta — ajuste a grade do seu jeito</span>'+
    '<button class="fx-btn small" data-act="board-undo">Desfazer</button><button class="fx-btn small" data-act="board-redo">Refazer</button>'+
    '<button class="fx-btn small" data-act="ruler-fix">Fixar régua</button>'+
    '<button class="fx-btn small" data-act="snap-toggle" aria-pressed="'+BOARD.snapOff+'">Sem encaixe (Ctrl)</button></div>'+
    '<div class="fx-row" style="margin-top:10px" role="group" aria-label="Luz e clima do cenário">'+
      '<span class="fx-muted">Luz:</span>'+
      [['dia','Dia'],['entardecer','Entardecer'],['noite','Noite']].map(function(l){
        return '<button class="fx-chip" data-act="amb-light" data-light="'+l[0]+'" aria-pressed="'+(sc.ambience.light===l[0])+'">'+l[1]+'</button>'}).join('')+
      '<span class="fx-muted" style="margin-left:6px">Clima:</span>'+
      [['nenhum','Limpo'],['chuva','Chuva'],['neve','Neve'],['neblina','Neblina'],['brasas','Brasas'],['vagalumes','Vaga-lumes']].map(function(w){
        return '<button class="fx-chip" data-act="amb-weather" data-weather="'+w[0]+'" aria-pressed="'+(sc.ambience.weather===w[0])+'">'+w[1]+'</button>'}).join('')+
    '</div>'+
    '<p class="fx-muted">Clique seleciona (limiar de 4 px no mouse, 8 px no toque). Arrastar mostra origem, destino, rota, custo e saldo; só a soltura válida confirma. <span class="fx-kbd">Esc</span> descarta a prévia — testar o percurso não abre névoa, não aciona armadilha e não gasta movimento. Botão do meio ou <span class="fx-kbd">Espaço</span>+arrasto move a câmera; dois dedos cancelam a prévia e assumem a pinça; roda do mouse dá zoom no cursor. Sem arrastar: toque na peça, toque no destino e confirme. Setas + <span class="fx-kbd">Enter</span>/<span class="fx-kbd">Esc</span> também funcionam.</p>'+
    '<div id="fx-move-confirm"></div>'+
    '<div class="fx-row" style="margin-top:6px">'+
      '<button class="fx-btn primary" data-act="scenario-publish">'+(isHost()?'Publicar na mesa (amigos veem)':'Pedir publicação ao mestre')+'</button>'+
      '<button class="fx-btn" data-act="scenario-png">Exportar PNG</button>'+
      '<button class="fx-btn" data-act="scenario-json">Exportar JSON</button>'+
      '<label class="fx-btn" style="display:inline-flex;align-items:center">Importar mapa<input type="file" id="fx-map-import" accept="image/png,image/jpeg,image/webp" hidden></label>'+
    '</div>'+
    '<details class="fx-det" style="margin-top:10px"><summary>Código do cenário — copiar e colar (compartilhar com a galera)</summary>'+
      '<p class="fx-muted">Copie o código e mande no chat: quem colar aqui recria o cenário inteiro, com objetos, paredes e clima.</p>'+
      '<div class="fx-row"><button class="fx-btn small primary" data-act="slab-copy">Copiar código deste cenário</button></div>'+
      '<textarea class="fx-input" id="fx-slab-input" rows="3" placeholder="Cole aqui um código FRONTIERS-CENARIO:…" style="margin-top:8px"></textarea>'+
      '<div class="fx-row" style="margin-top:8px"><button class="fx-btn small" data-act="slab-import">Colar e criar cenário</button></div>'+
    '</details></div>';
  html+='<div class="fx-card"><h3>Inspetor da grade</h3><div class="fx-grid3">'+
    '<label class="fx-field">Formato<select id="gr-type">'+[['quadrada','Quadrada'],['hex-ponta','Hexagonal (ponta p/ cima)'],['hex-lado','Hexagonal (lado p/ cima)'],['livre','Livre (sem encaixe)']].map(function(o){
      return '<option value="'+o[0]+'" '+(g.type===o[0]?'selected':'')+'>'+o[1]+'</option>'}).join('')+'</select></label>'+
    '<label class="fx-field">Colunas<input type="number" id="gr-cols" min="4" max="120" value="'+sc.cols+'"></label>'+
    '<label class="fx-field">Linhas<input type="number" id="gr-rows" min="4" max="120" value="'+sc.rows+'"></label>'+
    '<label class="fx-field">Tamanho da casa (px)<input type="number" id="gr-cell" min="18" max="160" value="'+g.cell+'"></label>'+
    '<label class="fx-field">Origem X<input type="number" id="gr-ox" value="'+g.originX+'"></label>'+
    '<label class="fx-field">Origem Y<input type="number" id="gr-oy" value="'+g.originY+'"></label>'+
    '<label class="fx-field">Rotação (°)<input type="number" id="gr-rot" value="'+g.rotation+'"></label>'+
    '<label class="fx-field">Cor das linhas<input type="color" id="gr-color" value="'+esc(g.color)+'"></label>'+
    '<label class="fx-field">Espessura<input type="range" id="gr-width" min="0.5" max="4" step="0.5" value="'+g.width+'"></label>'+
    '<label class="fx-field">Transparência<input type="range" id="gr-opacity" min="0" max="1" step="0.05" value="'+g.opacity+'"></label>'+
    '<label class="fx-field">Traço<select id="gr-dash">'+['solida','tracejada','pontilhada'].map(function(o){return '<option '+(g.dash===o?'selected':'')+'>'+o+'</option>'}).join('')+'</select></label>'+
    '<label class="fx-field">Escala (por casa)<input type="number" id="gr-scale" step="0.5" value="'+g.scale+'"></label>'+
    '<label class="fx-field">Unidade<input id="gr-unit" value="'+esc(g.unit)+'"></label>'+
    '<label class="fx-field">Regra de diagonais<select id="gr-diagonal">'+[['euclidiana','Euclidiana (livre)'],['alternada','Alternada 1/2'],['genesis','Sistema opcional: diagonal = 1 passo']].map(function(o){
      return '<option value="'+o[0]+'" '+(g.diagonal===o[0]?'selected':'')+'>'+o[1]+'</option>'}).join('')+'</select></label>'+
    '<label class="fx-field">Movimento por turno ('+esc(g.unit)+')<input type="number" id="gr-budget" value="'+S.board.budget+'"></label>'+
    '</div>'+
    '<div class="fx-row" style="margin:10px 0">'+
      '<button class="fx-chip" data-act="gr-toggle" data-key="showLines" aria-pressed="'+g.showLines+'">Mostrar linhas</button>'+
      '<button class="fx-chip" data-act="gr-toggle" data-key="snap" aria-pressed="'+g.snap+'">Encaixe na grade</button>'+
      '<button class="fx-chip" data-act="gr-toggle" data-key="measure" aria-pressed="'+g.measure+'">Calcular distância</button>'+
      '<button class="fx-chip" data-act="gr-toggle" data-key="coords" aria-pressed="'+g.coords+'">Coordenadas</button></div>'+
    '<p class="fx-muted">Linhas, encaixe e distância são independentes: ocultar as linhas não desliga o encaixe. Limite documentado: até 120×120 casas (testado em 50+ peças); acima disso a grade continua, mas o desenho fica mais pesado em celular fraco.</p>'+
    '<button class="fx-btn primary" data-act="grid-apply">Aplicar grade</button></div>';
  html+='<div class="fx-card"><h3>Calibrar mapa importado</h3>'+
    '<p class="fx-muted">Marque dois pontos sobre uma linha conhecida e informe quantas casas os separam. Ex.: 5 casas em 350 px → 70 px por casa. A calibração move a <strong>grade</strong> sobre a arte; peças já colocadas mantêm suas casas.</p>'+
    '<div class="fx-grid3">'+
    '<label class="fx-field">Distância entre pontos (px)<input type="number" id="cal-px" value="350"></label>'+
    '<label class="fx-field">Casas entre os pontos<input type="number" id="cal-houses" value="5"></label>'+
    '<label class="fx-field">Terceira referência — outro eixo (px)<input type="number" id="cal-px2" placeholder="opcional"></label></div>'+
    '<div class="fx-row" style="margin-top:8px"><span id="cal-result" class="fx-pill copper">70 px por casa</span>'+
    '<button class="fx-btn small" data-act="cal-calc">Calcular</button>'+
    '<button class="fx-btn small primary" data-act="cal-apply">Aplicar e salvar perfil da imagem</button>'+
    '<button class="fx-btn small" data-act="cal-undo">Desfazer calibração</button></div>'+
    (sc.bgProfile?'<p class="fx-muted">Perfil salvo: '+esc(JSON.stringify(sc.bgProfile))+'</p>':'')+'</div>';
  html+='<div class="fx-card"><h3>Peças na cena</h3>'+
    (S.board.placed.length?'<div class="fx-list">'+S.board.placed.map(function(pl){
      var tk=S.tokens.filter(function(t){return t.id===pl.tokenId})[0]||pl.snapshot||{};
      return '<div class="fx-item"><div class="fx-row" style="justify-content:space-between"><span><strong>'+esc(tk.name||'Peça')+'</strong> <span class="fx-muted">casa '+String.fromCharCode(65+pl.x)+(pl.y+1)+'</span></span>'+
      '<span class="fx-row"><button class="fx-btn small" data-act="placed-lock" data-id="'+pl.id+'">'+(pl.locked?'Destravar':'Travar')+'</button>'+
      '<button class="fx-btn small danger" data-act="placed-remove" data-id="'+pl.id+'">Retirar</button></span></div></div>'}).join('')+'</div>'
    :'<p class="fx-muted">Nenhuma peça. Crie um token com sua foto e use “Colocar na cena”.</p>')+
    '<div class="fx-row" style="margin-top:8px"><button class="fx-btn primary" data-act="open-token-studio">Criar token com minha imagem</button></div></div>';
  return html;
}
function tabNarrativa(){
  var cards=narrativeCards();
  var html='<div class="fx-card"><h3>Direção de cena</h3>'+
    '<p class="fx-muted">Funciona até sem nenhuma peça no mapa. Nada entra no palco só por existir na cena: objeto ou vilão secreto nunca aparece sem o mestre escolher. Preparação privada e apresentação ao vivo são separadas — reordenar o roteiro não altera o que está no ar.</p>'+
    '<div class="fx-grid2"><div class="fx-item"><strong>No ar</strong><div class="fx-muted">'+esc(S.narrative.stage?S.narrative.stage.title:'palco apagado')+'</div></div>'+
    '<div class="fx-item"><strong>A seguir</strong><div class="fx-muted">'+esc((cards.filter(function(c){return c.id===S.narrative.nextId})[0]||{}).title||'—')+'</div></div></div>'+
    '<div class="fx-row" style="margin-top:10px"><button class="fx-btn" data-act="card-new">Novo cartão</button>'+
    '<button class="fx-btn" data-act="stage-tv">TV do grupo (só público)</button>'+
    '<button class="fx-btn" data-act="stage-clear">Apagar palco</button>'+
    '<button class="fx-btn" data-act="stage-rehearse">Ensaiar (só nesta tela)</button></div></div>';
  html+='<div class="fx-list">'+cards.map(function(card,i){
    return '<div class="fx-card"><div class="fx-row" style="justify-content:space-between"><strong>'+(i+1)+'. '+esc(card.title)+'</strong>'+
      '<span class="fx-pill">'+esc((NARR_TYPES.filter(function(t){return t[0]===card.type})[0]||['',''])[1])+'</span>'+
      (S.narrative.liveId===card.id?'<span class="fx-pill ok">no ar</span>':'')+'</div>'+
      (card.line?'<p style="margin:6px 0">'+esc(card.line)+'</p>':'')+
      (card.caption?'<p class="fx-muted">'+esc(card.caption)+'</p>':'')+
      '<p class="fx-muted">Elenco: '+((card.cast||[]).map(function(c){return esc(c.publicName||c.name)}).join(', ')||'ninguém (palco limpo)')+
      (card.clockPublic?' · relógio público '+card.clockPublic.value+'/'+card.clockPublic.max:'')+
      (isHost()&&card.clockSecret?' · <strong>secreto</strong> '+esc(card.clockSecret.label)+' '+card.clockSecret.value+'/'+card.clockSecret.max:'')+'</p>'+
      (isHost()&&card.gmNotes?'<p class="fx-muted">Roteiro reservado: '+esc(card.gmNotes)+'</p>':'')+
      '<div class="fx-row"><button class="fx-btn small primary" data-act="card-publish" data-id="'+card.id+'">Publicar</button>'+
      '<button class="fx-btn small" data-act="card-next" data-id="'+card.id+'">Marcar “a seguir”</button>'+
      '<button class="fx-btn small" data-act="card-edit" data-id="'+card.id+'">Editar</button>'+
      '<button class="fx-btn small" data-act="card-up" data-id="'+card.id+'">↑</button>'+
      '<button class="fx-btn small" data-act="card-down" data-id="'+card.id+'">↓</button>'+
      '<button class="fx-btn small danger" data-act="card-delete" data-id="'+card.id+'">Excluir</button></div></div>';
  }).join('')+'</div>';
  if(SHEET.editingCard){
    var card=cards.filter(function(c){return c.id===SHEET.editingCard})[0];
    if(card)html+=cardEditorHtml(card);
  }
  html+='<div class="fx-card"><h3>Exemplo jogável — A casa das bombas</h3><p class="fx-muted">Os quatro cartões acima já vêm como modelo editável: Porto sob chuva sem ficha e causa privada; a testemunha com fala destacada e bilhete para Lia; pressão pública 2/6 sem revelar o relógio secreto; Galeria preservando 41 PV, dona e bilhete. Ao voltar ao mapa, zoom, peças, turno, névoa e saldo são restaurados.</p></div>';
  return html;
}
function cardEditorHtml(card){
  return '<div class="fx-card" id="fx-card-editor"><h3>Editar cartão</h3><div class="fx-grid2">'+
    '<label class="fx-field">Título<input id="ce-title" value="'+esc(card.title)+'"></label>'+
    '<label class="fx-field">Modelo<select id="ce-type">'+NARR_TYPES.map(function(t){return '<option value="'+t[0]+'" '+(card.type===t[0]?'selected':'')+'>'+t[1]+'</option>'}).join('')+'</select></label>'+
    '<label class="fx-field">Fundo<select id="ce-bg">'+NARR_BGS.map(function(b){return '<option value="'+b[0]+'" '+(card.bg===b[0]?'selected':'')+'>'+b[1]+'</option>'}).join('')+'</select></label>'+
    '<label class="fx-field">Áudio ambiente<select id="ce-ambient">'+[['silencio','Silêncio'],['chuva','Chuva'],['taverna','Taverna'],['caldeira','Caldeira']].map(function(o){
      return '<option value="'+o[0]+'" '+(card.ambient===o[0]?'selected':'')+'>'+o[1]+'</option>'}).join('')+'</select></label>'+
    '<label class="fx-field">Fala em destaque<input id="ce-line" value="'+esc(card.line)+'"></label>'+
    '<label class="fx-field">Legenda<input id="ce-caption" value="'+esc(card.caption)+'"></label>'+
    '<label class="fx-field">Relógio público (rótulo)<input id="ce-clock-label" value="'+esc(card.clockPublic?card.clockPublic.label:'')+'"></label>'+
    '<label class="fx-field">Relógio público (valor/máx)<input id="ce-clock-value" value="'+(card.clockPublic?card.clockPublic.value+'/'+card.clockPublic.max:'')+'" placeholder="2/6"></label>'+
    '<label class="fx-field">Relógio secreto (só mestre)<input id="ce-secret" value="'+(card.clockSecret?esc(card.clockSecret.label)+' '+card.clockSecret.value+'/'+card.clockSecret.max:'')+'" placeholder="Sabotagem 1/4"></label>'+
    '<label class="fx-field">Pista para (nome)<input id="ce-clue-to" value="'+esc(card.clue?card.clue.toName:'')+'"></label>'+
    '<label class="fx-field">Texto da pista<input id="ce-clue-text" value="'+esc(card.clue?card.clue.text:'')+'"></label>'+
    '<label class="fx-field">Transição<select id="ce-transition">'+['fade','corte','deslizar'].map(function(o){return '<option '+(card.transition===o?'selected':'')+'>'+o+'</option>'}).join('')+'</select></label>'+
    '</div>'+
    '<label class="fx-field" style="margin-top:8px">Roteiro reservado (nunca vai para jogadores/TV)<textarea id="ce-gm">'+esc(card.gmNotes)+'</textarea></label>'+
    '<h3 style="margin-top:12px">Elenco (escolha explícita)</h3>'+
    '<div class="fx-list">'+(card.cast||[]).map(function(c,i){
      return '<div class="fx-item"><div class="fx-row" style="justify-content:space-between"><span><strong>'+esc(c.publicName||c.name)+'</strong> <span class="fx-muted">'+esc(c.position)+' · '+esc(c.expression||'')+' · ordem '+c.order+'</span></span>'+
      '<button class="fx-btn small danger" data-act="cast-remove" data-id="'+card.id+'" data-i="'+i+'">Tirar do palco</button></div></div>'}).join('')+'</div>'+
    '<div class="fx-row" style="margin-top:8px;flex-wrap:wrap">'+S.tokens.map(function(tk){
      return '<button class="fx-btn small" data-act="cast-add-token" data-id="'+card.id+'" data-token="'+tk.id+'">+ '+esc(tk.name)+'</button>'}).join('')+
      '<button class="fx-btn small" data-act="cast-add-npc" data-id="'+card.id+'">+ NPC com retrato</button></div>'+
    '<div class="fx-row" style="margin-top:12px"><button class="fx-btn primary" data-act="card-save" data-id="'+card.id+'">Salvar cartão</button>'+
    '<button class="fx-btn" data-act="card-edit-close">Fechar</button></div></div>';
}

