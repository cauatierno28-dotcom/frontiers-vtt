/* se o aparelho segurar o rAF, o dado ainda pousa na face do registro */
  setTimeout(function(){
    if(finished)return;
    finished=true;
    bodies.forEach(function(b){b.settled=true;b.quat.copy(b.target);b.pos.set(b.tx,b.restY,b.tz);
      b.mesh.position.copy(b.pos);b.mesh.quaternion.copy(b.quat)});
    try{renderer.render(scene,camera)}catch(e){}
    stage._fxRenderer=renderer;
    done();
  },3800);
}

/* ============================================================
   MINHA MESA — ficha opcional, painéis e trackers por pessoa.
   Mapa limpo por padrão: nada aparece até a pessoa adicionar.
   "Quem pode ver", "quem pode editar" e "onde aparece para mim"
   são coisas separadas. Remover da tela não apaga o recurso.
   ============================================================ */
var PANEL_TYPES=[
  ['barra','Barra'],['simbolos','Fileira de símbolos'],['contador','Contador central'],['atributo','Atributo com dado'],
  ['ficha-livre','Ficha livre (em branco)'],['ficha','Ficha de sistema (opcional)'],['ficha-compacta','Ficha compacta (opcional)'],
  ['relogio','Relógio'],['rolagem','Rolagem / macro'],['inventario','Inventário'],['notas','Notas rápidas'],
  ['imagem','Imagem'],['turno','Turno'],['atalhos','Atalhos'],['condicoes','Condições'],
  ['linhas','Conjunto de linhas'],['iniciativa','Iniciativa'],['nomes','Gerador de nomes'],
  ['tabelas','Tabelas aleatórias'],['temporizador','Temporizador'],['ataque','Arma / magia (ataque e dano)'],
  ['magias','Magias e habilidades'],
  ['calendario','Calendário do mundo'],['outliner','Outliner']];
function newTracker(over){
  return Object.assign({id:uid('trk'),title:'Novo recurso',icon:'◆',color:'#c47b3a',color2:'',labelTop:'',labelBottom:'',bigStep:5,die:12,bonus:0,explode:false,showMax:true,value:10,max:10,min:0,step:1,
    decimals:0,segments:6,format:'barra',ownerType:'personagem',ownerName:'',visibility:'privado',editableBy:'dono',
    zeroBehavior:'travar',allowOverflow:false,advancePerTurn:0,resetTo:null,alertAt:null,sound:false,
    automation:false,log:[],undoStack:[]},over||{});
}
function trackerById(id){return S.trackers.filter(function(t){return t.id===id})[0]||(S.shared[id]&&S.shared[id].tracker)||null}
function summaryFor(t){
  var ratio=t.max>t.min?(t.value-t.min)/(t.max-t.min):0;
  if(t.value<=t.min)return'Caído';if(ratio<=0.25)return'Grave';if(ratio<=0.5)return'Ferido';if(ratio<1)return'Arranhado';return'Íntegro';
}
function sharedFor(playerId){
  var out={};
  S.trackers.forEach(function(t){
    if(t.visibility==='privado')return;
    if(t.visibility==='mestre'&&playerId!==ME.playerId)return;
    if(t.visibility==='grupo-resumo'&&t.ownerId!==playerId){
      out[t.id]={tracker:{id:t.id,title:t.title,icon:t.icon,color:t.color,format:t.format,summary:summaryFor(t),ownerId:t.ownerId,ownerName:t.ownerName,visibility:t.visibility},summaryOnly:true};
    }else{
      out[t.id]={tracker:JSON.parse(JSON.stringify(t)),summaryOnly:false};
    }
  });
  return out;
}
function publishShared(){
  if(isHost())broadcastFiltered(function(identity){return{kind:'fx-shared',shared:sharedFor(identity.playerId)}});
}
function hostAcceptTracker(msg,who){
  var t=msg.tracker;if(!t||!t.id)return;
  var existing=S.trackers.filter(function(x){return x.id===t.id})[0];
  if(existing){
    if(existing.ownerId!==who.playerId&&existing.editableBy!=='grupo'){return}
    var from=existing.value;
    Object.assign(existing,t,{ownerId:existing.ownerId});
    existing.log=(existing.log||[]).concat([{who:who.name,from:from,to:t.value,at:Date.now()}]).slice(-30);
  }else{
    t.ownerId=who.playerId;t.ownerName=who.name;S.trackers.push(t);
  }
  save();publishShared();renderWidgets();renderSheetBody();
}
function syncTracker(t){
  if(t.visibility==='privado')return;
  /* Frente 13: na nuvem, o servidor é a autoridade do contador
     compartilhado (dono ou grupo edita, valor preso no min/max). */
  if(typeof CLOUD!=='undefined'&&CLOUD.on){
    cloudApi('POST','/api/rooms/'+CLOUD.code+'/core-action',
      {action:{type:'tracker',tracker:JSON.parse(JSON.stringify(t))}})
      .catch(function(e){toast('Não consegui sincronizar '+t.title+': '+e.message)});
    return;
  }
  if(isHost())publishShared();
  else if(NET.hostConn&&NET.status==='conectado')sendTo(NET.hostConn,{kind:'fx-tracker',tracker:t});
  else toast('Tracker compartilhado salvo aqui; ele sincroniza quando a autoridade conectar.');
}
function setTrackerValue(t,newValue,whoName){
  var old=t.value;
  var v=Number(newValue);if(isNaN(v))return;
  var f=Math.pow(10,t.decimals||0);v=Math.round(v*f)/f;
  if(!t.allowOverflow)v=clamp(v,t.min,t.max);else v=Math.max(t.min,v);
  if(t.zeroBehavior==='travar')v=Math.max(t.min,v);
  t.undoStack=(t.undoStack||[]).concat([old]).slice(-20);
  t.value=v;
  t.log=(t.log||[]).concat([{who:whoName||ME.name,from:old,to:v,at:Date.now()}]).slice(-30);
  if(t.alertAt!=null&&old>t.alertAt&&v<=t.alertAt)toast('Alerta: '+t.title+' chegou a '+v+'.');
  if(t.sound)diceSound(0.7);
  save();syncTracker(t);renderWidgets();
}
function addPanel(type,over){
  var panel=Object.assign({id:uid('painel'),type:type,title:(PANEL_TYPES.filter(function(p){return p[0]===type})[0]||['','Painel'])[1],
    trackerId:null,data:{}},over||{});
  if(['barra','simbolos','contador','atributo','recurso','relogio','icones','caixas','contagem','linhas'].indexOf(type)>=0&&!panel.trackerId){
    var fmt={barra:'barra',simbolos:'icones',contador:'contador',atributo:'atributo',recurso:'barra',relogio:'relogio',icones:'icones',caixas:'caixas',contagem:'contagem',linhas:'linhas'}[type];
    var preset={ownerId:ME.playerId,ownerName:ME.name,format:fmt};
    if(type==='barra')Object.assign(preset,{title:'HP',icon:'♥',color:'#c0392b',value:16,max:18});
    if(type==='simbolos')Object.assign(preset,{title:'Adversidade',icon:'◆',color:'#7d3ff2',value:5,max:5});
    if(type==='contador')Object.assign(preset,{title:'Pobreza',icon:'¤',color:'#a8742c',value:30,max:999,labelTop:'Punhados',labelBottom:'Sacos',bigStep:5,allowOverflow:true});
    if(type==='atributo')Object.assign(preset,{title:'Força',icon:'◆',color:'#2f7d5b',die:12,bonus:0,explode:true,value:0,max:0});
    if(type==='relogio')Object.assign(preset,{value:0,max:6,segments:6});
    if(over&&over.title)preset.title=over.title;
    var t=newTracker(preset);
    S.trackers.push(t);panel.trackerId=t.id;panel.title=t.title;
  }
  if(type==='iniciativa')panel.data=Object.assign({order:[],turn:0,round:1},panel.data);
  if(type==='nomes')panel.data=Object.assign({kind:'pessoa',last:''},panel.data);
  if(type==='tabelas')panel.data=Object.assign({table:'tesouro',last:''},panel.data);
  if(type==='temporizador')panel.data=Object.assign({seconds:60,left:null,endsAt:null},panel.data);
  if(type==='ataque')panel.data=Object.assign({nome:'Espada longa',ataque:'1d20+5',dano:'1d8+3'},panel.data);
  if(type==='outliner')panel.data=Object.assign({q:''},panel.data);
  if(type==='ficha'||type==='ficha-compacta'){
    panel.data=Object.assign({nome:'',povo:'',classe:'',caminho:'',nivel:1,defesa:4,perigo:0,bonus:3,
      attrs:{'Força':8,'Agilidade':10,'Vigor':8,'Intelecto':12,'Vontade':10,'Presença':8}},panel.data);
    if(!panel.trackerId){
      var pv=newTracker({title:'Pontos de Vida',format:'barra',value:41,max:46,color:'#2f7d5b',ownerId:ME.playerId,ownerName:ME.name});
      S.trackers.push(pv);panel.trackerId=pv.id;
    }
  }
  if(type==='inventario')panel.data={items:panel.data.items||[]};
  if(type==='condicoes')panel.data={active:panel.data.active||[]};
  if(type==='rolagem')panel.data=Object.assign({formula:'1d12!+3',label:'Teste'},panel.data);
  if(type==='notas')panel.data=Object.assign({text:''},panel.data);
  if(type==='turno')panel.data=Object.assign({current:'',round:1},panel.data);
  S.panels.push(panel);
  var layout=S.layouts[S.profile];
  var visiveis=S.panels.filter(function(p){var l=layout[p.id];return p.id!==panel.id&&(!l||!l.hidden)}).length;
  var vw=window.innerWidth||1024;
  var colW=292,cols=Math.max(1,Math.floor((vw-170)/colW));
  var col=visiveis%cols,row=Math.floor(visiveis/cols);
  var px=vw<760?8:68+col*colW;
  var py=76+row*44+(vw<760?(visiveis%4)*36:0);
  layout[panel.id]={x:px,y:py,w:Math.min(280,Math.max(220,vw-84)),h:0,collapsed:vw<760&&['barra','simbolos','contador','atributo'].indexOf(type)<0,
    hidden:['barra','simbolos','contador','atributo'].indexOf(type)>=0};
  save();renderWidgets();return panel;
}
function applyTemplate(name){
  if(typeof freeTemplate==='function'&&freeTemplate(name))return;
  if(name==='vazio'){toast('Começando vazio: adicione só o que você usar.');return}
  if(name==='genesis-combate'){addPanel('ficha');addPanel('condicoes');addPanel('rolagem',{title:'Ataque',data:{formula:'1d12!+3',label:'Ataque'}})}
  if(name==='exploracao'){addPanel('relogio',{title:'Relógio da missão'});addPanel('notas');addPanel('inventario')}
  if(name==='foto'){
    var hp=addPanel('barra');var hpT=trackerById(hp.trackerId);
    var det=addPanel('barra',{title:'Determinação'});var detT=trackerById(det.trackerId);
    if(detT){detT.title='Determinação';detT.icon='🜂';detT.color='#d9a441';detT.value=9;detT.max=9;det.title='Determinação'}
    addPanel('simbolos');addPanel('contador');
    save();renderWidgets();
  }
  toast('Modelo aplicado à sua ficha (só na sua tela).');
}
function widgetHtml(panel){
  var t=panel.trackerId?trackerById(panel.trackerId):null;
  var body='';
  if(panel.type==='ficha'||panel.type==='ficha-compacta'){
    var d=panel.data;
    body='<div class="fx-grid2">'+
      '<label class="fx-field">Nome<input data-panel-field="nome" data-panel="'+panel.id+'" value="'+esc(d.nome)+'"></label>'+
      '<label class="fx-field">Povo<input data-panel-field="povo" data-panel="'+panel.id+'" value="'+esc(d.povo)+'"></label>'+
      (panel.type==='ficha'?'<label class="fx-field">Classe<input data-panel-field="classe" data-panel="'+panel.id+'" value="'+esc(d.classe)+'"></label>'+
      '<label class="fx-field">Caminho<input data-panel-field="caminho" data-panel="'+panel.id+'" value="'+esc(d.caminho)+'"></label>':'')+
      '<label class="fx-field">Nível<input type="number" data-panel-field="nivel" data-panel="'+panel.id+'" value="'+esc(d.nivel)+'"></label>'+
      '<label class="fx-field">Defesa usual<input type="number" data-panel-field="defesa" data-panel="'+panel.id+'" value="'+esc(d.defesa)+'"></label>'+
      '<label class="fx-field">Perigo<input type="number" data-panel-field="perigo" data-panel="'+panel.id+'" value="'+esc(d.perigo)+'"></label>'+
      '<label class="fx-field">Bônus (uma vez)<input type="number" data-panel-field="bonus" data-panel="'+panel.id+'" value="'+esc(d.bonus)+'"></label></div>';
    if(t)body+=trackerHtml(t,panel);
    body+='<div class="fx-muted" style="margin:6px 0">Atributos da ficha de sistema — dado de cada um, explosão, bônus uma única vez:</div>'+
      Object.keys(d.attrs).map(function(attr){
        return '<div class="fx-row" style="justify-content:space-between;margin:3px 0"><span>'+esc(attr)+'</span><span class="fx-row">'+
        '<label class="fx-field" style="flex-direction:row;align-items:center">d<input type="number" style="width:58px" data-attr-die="'+esc(attr)+'" data-panel="'+panel.id+'" value="'+d.attrs[attr]+'"></label>'+
        '<button class="fx-btn small primary" data-act="attr-roll" data-panel="'+panel.id+'" data-attr="'+esc(attr)+'">Rolar</button></span></div>';
      }).join('');
  }
  else if(panel.type==='ficha-livre'){
    body='<label class="fx-field">Ficha livre<textarea data-panel-field="text" data-panel="'+panel.id+'" placeholder="Escreva do seu jeito…">'+esc(panel.data.text||'')+'</textarea></label>'+
      '<div class="fx-list" style="margin-top:8px">'+(panel.data.fields||[]).map(function(f,i){
        return '<div class="fx-row"><input class="fx-input" style="flex:1" data-free-field="'+i+'" data-panel="'+panel.id+'" value="'+esc(f)+'"><button class="fx-btn small" data-act="free-field-roll" data-panel="'+panel.id+'" data-i="'+i+'">Rolar</button></div>'}).join('')+'</div>'+
      '<button class="fx-btn small" data-act="free-field-add" data-panel="'+panel.id+'" style="margin-top:8px">+ campo / rolagem</button>';
  }
  else if(t){body=trackerHtml(t,panel)}
  else if(panel.type==='rolagem'){
    body='<label class="fx-field">Rótulo<input data-panel-field="label" data-panel="'+panel.id+'" value="'+esc(panel.data.label)+'"></label>'+
      '<label class="fx-field" style="margin-top:6px">Fórmula<input data-panel-field="formula" data-panel="'+panel.id+'" value="'+esc(panel.data.formula)+'"></label>'+
      '<button class="fx-btn primary" data-act="macro-roll" data-panel="'+panel.id+'" style="margin-top:8px;width:100%">Rolar '+esc(panel.data.formula)+'</button>';
  }
  else if(panel.type==='inventario'){
    body='<div class="fx-list">'+(panel.data.items||[]).map(function(it,i){
      return '<div class="fx-row" style="justify-content:space-between"><span>'+esc(it.name)+' × '+it.qty+'</span><span class="fx-row">'+
      '<button class="fx-btn small" data-act="inv-dec" data-panel="'+panel.id+'" data-i="'+i+'">−</button>'+
      '<button class="fx-btn small" data-act="inv-inc" data-panel="'+panel.id+'" data-i="'+i+'">+</button>'+
      '<button class="fx-btn small" data-act="inv-use" data-panel="'+panel.id+'" data-i="'+i+'">Usar</button></span></div>'}).join('')+'</div>'+
      '<div class="fx-row" style="margin-top:8px"><input class="fx-input" id="inv-new-'+panel.id+'" placeholder="Novo item" style="flex:1">'+
      '<button class="fx-btn small primary" data-act="inv-add" data-panel="'+panel.id+'">Adicionar</button></div>';
  }
  else if(panel.type==='notas'){
    body='<label class="fx-field">Nota rápida (só sua)<textarea data-panel-field="text" data-panel="'+panel.id+'" placeholder="Anote sem sair da cena…">'+esc(panel.data.text||'')+'</textarea></label>'+
      '<button class="fx-btn small" data-act="note-to-caderno" data-panel="'+panel.id+'" style="margin-top:6px">Guardar no caderno</button>';
  }
  else if(panel.type==='imagem'){
    body=(panel.data.src?'<img src="'+esc(panel.data.src)+'" alt="Imagem do painel" style="width:100%;border-radius:12px">':'<p class="fx-muted">Nenhuma imagem. Escolha um token seu ou envie uma foto.</p>')+
      '<div class="fx-row" style="margin-top:8px;flex-wrap:wrap">'+S.tokens.map(function(tk){
        return '<button class="fx-btn small" data-act="panel-image-token" data-panel="'+panel.id+'" data-id="'+tk.id+'">'+esc(tk.name)+'</button>'}).join('')+
      '<button class="fx-btn small primary" data-act="open-token-studio">Criar token com minha imagem</button></div>';
  }
  else if(panel.type==='turno'){
    body='<label class="fx-field">Vez de<input data-panel-field="current" data-panel="'+panel.id+'" value="'+esc(panel.data.current)+'"></label>'+
      '<div class="fx-row" style="margin-top:8px"><span class="fx-pill copper">Rodada '+panel.data.round+'</span>'+
      '<button class="fx-btn small" data-act="turn-next" data-panel="'+panel.id+'">Avançar rodada</button></div>'+
      '<p class="fx-muted">Avançar aplica relógios e trackers com automação ligada (com prévia).</p>';
  }
  else if(panel.type==='atalhos'){
    body='<div class="fx-grid2">'+
      '<button class="fx-btn" data-act="open-tray">Dados</button><button class="fx-btn" data-act="open-sheet" data-tab="minha-mesa">Minha ficha</button>'+
      '<button class="fx-btn" data-act="open-sheet" data-tab="mapa">Mapa e grids</button><button class="fx-btn" data-act="open-sheet" data-tab="tokens">Tokens</button></div>';
  }
  else if(panel.type==='iniciativa'){
    var ord=panel.data.order||[];
    body='<div class="fx-row" style="justify-content:space-between"><strong style="font-size:16px">Iniciativa</strong>'+
      '<button class="fx-btn small primary" data-act="init-next" data-panel="'+panel.id+'" aria-label="Próximo turno">▶|</button></div>'+
      '<div class="fx-init-list">'+(ord.length?ord.map(function(o,i){
        return '<div class="fx-init-row'+(i===panel.data.turn?' current':'')+'"><span>'+esc(o.name)+'</span>'+
        '<span class="fx-init-num">'+o.init+'</span></div>';
      }).join(''):'<p class="fx-muted">Coloque tokens no mapa e toque em “Montar ordem”.</p>')+'</div>'+
      '<div class="fx-row" style="margin-top:8px"><span class="fx-pill">Rodada '+(panel.data.round||1)+'</span>'+
      '<button class="fx-btn small" data-act="init-build" data-panel="'+panel.id+'">Montar ordem (d20)</button>'+
      '<button class="fx-btn small" data-act="init-add" data-panel="'+panel.id+'">+ combatente</button></div>';
  }
  else if(panel.type==='magias'){
    body=(typeof magiasPanelHtml==='function')?magiasPanelHtml(panel)
      :'<p class="fx-muted">Biblioteca de magias indisponível nesta cópia.</p>';
  }
  else if(panel.type==='calendario'){body=calendarHtml(panel)}
  else if(panel.type==='outliner'){body=outlinerHtml(panel)}
  else if(panel.type==='ataque'){
    body='<label class="fx-field">Arma / magia<input data-panel-field="nome" data-panel="'+panel.id+'" value="'+esc(panel.data.nome)+'"></label>'+
      '<div class="fx-grid2" style="margin-top:6px">'+
      '<label class="fx-field">Ataque<input data-panel-field="ataque" data-panel="'+panel.id+'" value="'+esc(panel.data.ataque)+'"></label>'+
      '<label class="fx-field">Dano<input data-panel-field="dano" data-panel="'+panel.id+'" value="'+esc(panel.data.dano)+'"></label></div>'+
      '<div class="fx-row" style="margin-top:9px">'+
      '<button class="fx-btn primary" data-act="ataque-roll" data-panel="'+panel.id+'" style="flex:1">Rolar ataque</button>'+
      '<button class="fx-btn" data-act="dano-roll" data-panel="'+panel.id+'" style="flex:1">Rolar dano</button></div>'+
      '<p class="fx-muted" style="margin:7px 0 0">O resultado sai na hora para todo mundo, sem enviar nada.</p>';
  }
  else if(panel.type==='nomes'){
    body='<div class="fx-row">'+[['pessoa','Pessoa'],['lugar','Lugar'],['taverna','Taverna']].map(function(k){
        return '<button class="fx-chip" data-act="name-kind" data-panel="'+panel.id+'" data-kind="'+k[0]+'" aria-pressed="'+(panel.data.kind===k[0])+'">'+k[1]+'</button>';
      }).join('')+'</div>'+
      '<p style="font-size:19px;font-weight:850;margin:12px 0">'+esc(panel.data.last||'—')+'</p>'+
      '<button class="fx-btn primary" data-act="name-gen" data-panel="'+panel.id+'" style="width:100%">Gerar nome</button>';
  }
  else if(panel.type==='tabelas'){
    body='<div class="fx-row">'+[['tesouro','Tesouro'],['encontro','Encontro'],['clima','Clima'],['rumor','Rumor']].map(function(k){
        return '<button class="fx-chip" data-act="table-kind" data-panel="'+panel.id+'" data-kind="'+k[0]+'" aria-pressed="'+(panel.data.table===k[0])+'">'+k[1]+'</button>';
      }).join('')+'</div>'+
      '<p style="font-size:16px;font-weight:750;margin:12px 0;line-height:1.45">'+esc(panel.data.last||'—')+'</p>'+
      '<button class="fx-btn primary" data-act="table-roll" data-panel="'+panel.id+'" style="width:100%">Rolar na tabela</button>';
  }
  else if(panel.type==='temporizador'){
    var left=panel.data.endsAt?Math.max(0,Math.round((panel.data.endsAt-Date.now())/1000)):panel.data.seconds;
    body='<div style="text-align:center;font-family:Cinzel,Georgia,serif;font-size:44px;font-weight:900" data-timer-left="'+panel.id+'">'+
      Math.floor(left/60)+':'+String(left%60).padStart(2,'0')+'</div>'+
      '<div class="fx-row" style="justify-content:center">'+
      [30,60,120].map(function(s){return '<button class="fx-chip" data-act="timer-set" data-panel="'+panel.id+'" data-seconds="'+s+'" aria-pressed="'+(panel.data.seconds===s)+'">'+s+'s</button>'}).join('')+
      '</div><div class="fx-row" style="margin-top:8px">'+
      '<button class="fx-btn primary" data-act="timer-start" data-panel="'+panel.id+'" style="flex:1">Começar</button>'+
      '<button class="fx-btn" data-act="timer-stop" data-panel="'+panel.id+'">Parar</button></div>';
  }
  else if(panel.type==='condicoes'){
    var conds=['Envenenado','Atordoado','Caído','Invisível','Queimando','Agarrado','Cego','Surdo','Exausto','Abençoado'];
    body='<div class="fx-row">'+conds.map(function(c){
      var on=(panel.data.active||[]).indexOf(c)>=0;
      return '<button class="fx-chip" data-act="cond-toggle" data-panel="'+panel.id+'" data-cond="'+c+'" aria-pressed="'+on+'">'+c+'</button>'}).join('')+'</div>';
  }
  var layout=S.layouts[S.profile][panel.id]||{x:16,y:80,w:260};
  return '<section class="fx-widget'+(layout.collapsed?' collapsed':'')+'" data-widget="'+panel.id+'" '+
    'style="left:'+layout.x+'px;top:'+layout.y+'px;width:'+(layout.w||260)+'px'+(layout.h?';height:'+layout.h+'px':'')+'" aria-label="'+esc(panel.title)+'">'+
    '<div class="fx-whead" data-drag="'+panel.id+'"><span aria-hidden="true">⠿</span><strong>'+(t?'':esc(panel.title))+'</strong>'+
    '<button type="button" class="fx-icon-btn" data-act="panel-collapse" data-id="'+panel.id+'" aria-label="'+(layout.collapsed?'Expandir':'Recolher')+' painel '+esc(panel.title)+'" data-fx-tip="'+(layout.collapsed?'Expandir painel':'Recolher painel')+'"><span aria-hidden="true">'+(layout.collapsed?'▸':'▾')+'</span></button>'+
    '<button type="button" class="fx-icon-btn" data-act="panel-hide" data-id="'+panel.id+'" aria-label="Remover '+esc(panel.title)+' da minha tela (não apaga)" data-fx-tip="Tirar da minha tela" data-fx-tip-desc="Não apaga o bloco"><span aria-hidden="true">×</span></button></div>'+
    '<div class="fx-wbody">'+body+'</div></section>';
}
var SYMBOL_PICK=['♥','🜂','◆','★','✦','⬟','⬢','●','☠','⚔','♜','⚡','❄','☾','☀','♣','¤','♟','✚','⚜','♠','♦','◎','☯'];
var COLOR_PICK=['#c0392b','#e35d6a','#d9a441','#2f7d5b','#1d7a8c','#2b5fc7','#7d3ff2','#b03a8c','#8a5a2b','#5b6570','#e8b64c','#3fae6a'];
function trackerStyle(t){
  if(t.format==='atributo')return 'atributo';
  if(t.format==='contador')return 'contador';
  if(t.format==='icones'||t.format==='caixas'||t.format==='relogio')return 'simbolos';
  if(t.format==='linhas')return 'linhas';
  return 'barra';
}
function blockHead(t,canEdit){
  var vis=t.visibility&&t.visibility!=='privado'
    ?'<span class="fx-pill copper" style="font-size:10.5px;padding:1px 7px">'+({ 'grupo-numero':'grupo vê','grupo-resumo':'grupo: resumo','mestre':'eu + mestre'}[t.visibility]||t.visibility)+'</span>':'';
  return '<div class="fx-block-head"><strong>'+esc(t.title)+'</strong>'+vis+
    (canEdit?'<button type="button" class="fx-dots" data-act="tracker-edit" data-id="'+t.id+'" aria-label="Editar '+esc(t.title)+' (nome, símbolo, cor e valores)" data-fx-tip="Editar bloco"><span aria-hidden="true">•••</span></button>':'')+'</div>';
}
function trackerHtml(t,panel){
  var sharedEntry=S.shared[t.id];
  if(sharedEntry&&sharedEntry.summaryOnly&&t.ownerId!==ME.playerId){
    return '<div class="fx-block"><div class="fx-block-head"><strong>'+esc(t.title)+'</strong>'+
      '<span class="fx-pill warn">'+esc(sharedEntry.tracker.summary)+'</span></div>'+
      '<p class="fx-muted" style="margin:2px 0 0">Você vê só o estado resumido.</p></div>';
  }
  var canEdit=t.ownerId===ME.playerId||t.editableBy==='grupo'||isHost();
  var style=trackerStyle(t);
  var ratio=t.max>t.min?clamp((t.value-t.min)/(t.max-t.min),0,1):0;
  var color=t.color||'#c47b3a',color2=t.color2||shade(color,-42);
  var body='';
  if(style==='atributo'){
    var die=t.die||12,bonus=t.bonus||0;
    body='<button type="button" class="fx-attr" data-act="atributo-roll" data-id="'+t.id+'" aria-label="Rolar '+esc(t.title)+': 1d'+die+(t.explode?' explosivo':'')+(bonus?(bonus>0?' +':' ')+bonus:'')+'">'+
      '<span class="fx-attr-sym" style="background:radial-gradient(circle at 35% 30%,'+esc(shade(color,36))+','+esc(color2)+')">'+esc(t.icon||'◆')+'</span>'+
      '<span class="fx-attr-main"><span class="fx-attr-name">'+esc(t.title)+'</span>'+
      '<span class="fx-attr-sub">toque para rolar</span></span>'+
      '<span class="fx-die-badge" style="border-color:'+esc(color)+'">d'+die+(t.explode?'!':'')+'</span>'+
      (bonus?'<span class="fx-pill copper">'+(bonus>0?'+':'')+bonus+'</span>':'')+
      '</button>';
    return '<div class="fx-block fx-block-attr">'+body+
      (canEdit?'<button type="button" class="fx-dots fx-dots-abs" data-act="tracker-edit" data-id="'+t.id+'" aria-label="Editar atributo '+esc(t.title)+'" data-fx-tip="Editar atributo"><span aria-hidden="true">•••</span></button>':'')+'</div>';
  }
  if(style==='barra'){
    body='<div class="fx-barwrap" data-bar="'+t.id+'" role="slider" tabindex="0" aria-label="'+esc(t.title)+': '+t.value+' de '+t.max+'. Arraste ou toque para ajustar." aria-valuemin="'+t.min+'" aria-valuemax="'+t.max+'" aria-valuenow="'+t.value+'">'+
      '<div class="fx-barfill" style="width:'+(ratio*100)+'%;background:linear-gradient(180deg,'+esc(shade(color,30))+','+esc(color)+' 55%,'+esc(color2)+')"></div>'+
      '<span class="fx-bar-icon" style="background:radial-gradient(circle at 35% 30%,'+esc(shade(color,44))+','+esc(color2)+');border-color:'+esc(shade(color,52))+'">'+esc(t.icon||'♥')+'</span>'+
      (canEdit?'<button type="button" class="fx-bar-step" style="left:58px" data-act="trk-add" data-id="'+t.id+'" data-amount="-1" aria-label="Diminuir '+esc(t.title)+'">−</button>':'')+
      '<span class="fx-bar-val">'+t.value+'</span>'+
      (canEdit?'<button type="button" class="fx-bar-step" style="right:'+(t.showMax===false?10:64)+'px" data-act="trk-add" data-id="'+t.id+'" data-amount="1" aria-label="Aumentar '+esc(t.title)+'">+</button>':'')+
      (t.showMax===false?'':'<span class="fx-bar-max">max '+t.max+'</span>')+
      '</div>';
  }else if(style==='simbolos'){
    if(t.format==='relogio'){
      var seg=t.segments||t.max||6,r=34,cx=42,cy=42,paths='';
      for(var i=0;i<seg;i++){
        var a0=-Math.PI/2+i/seg*Math.PI*2,a1=-Math.PI/2+(i+0.92)/seg*Math.PI*2;
        paths+='<path class="fx-clockseg" data-act="clock-seg" data-id="'+t.id+'" data-seg="'+(i+1)+'" d="M'+cx+' '+cy+' L'+(cx+Math.cos(a0)*r)+' '+(cy+Math.sin(a0)*r)+' A'+r+' '+r+' 0 0 1 '+(cx+Math.cos(a1)*r)+' '+(cy+Math.sin(a1)*r)+' Z" fill="'+(i<t.value?color:'#0a1712')+'" stroke="#35543f"/>';
      }
      body='<div class="fx-symrow" style="justify-content:center"><svg width="92" height="92" viewBox="0 0 84 84" role="img" aria-label="'+esc(t.title)+' '+t.value+' de '+seg+'">'+paths+'</svg>'+
        '<span class="fx-bar-val" style="position:static">'+t.value+'<span class="fx-muted" style="font-size:14px"> / '+seg+'</span></span></div>';
    }else{
      var n=clamp(Math.round(t.max)||5,1,24);
      body='<div class="fx-symrow" role="group" aria-label="'+esc(t.title)+': '+t.value+' de '+n+'">'+
        Array.from({length:n},function(_,i){
          var on=i<t.value;
          return '<button type="button" class="fx-sym'+(on?' on':'')+'" data-act="clock-seg" data-id="'+t.id+'" data-seg="'+(i+1)+'" aria-pressed="'+on+'" aria-label="'+esc(t.title)+' '+(i+1)+' de '+n+'" '+(canEdit?'':'disabled')+
            ' style="'+(on?'background:linear-gradient(145deg,'+esc(shade(color,42))+','+esc(color)+' 55%,'+esc(color2)+');border-color:'+esc(shade(color,60))+';box-shadow:0 4px 14px '+esc(color)+'66':'')+'"><span>'+esc(t.icon||'◆')+'</span></button>';
        }).join('')+'</div>';
    }
  }else if(style==='contador'){
    var big=t.bigStep||5;
    body=(t.labelTop?'<div class="fx-counter-label">'+esc(t.labelTop)+'</div>':'')+
      '<div class="fx-counter" style="background:linear-gradient(180deg,'+esc(shade(color,-6))+','+esc(color2)+')">'+
      (canEdit?'<button type="button" data-act="trk-add" data-id="'+t.id+'" data-amount="'+(-big)+'" aria-label="Diminuir '+big+'">-'+big+'</button>'+
      '<button type="button" data-act="trk-add" data-id="'+t.id+'" data-amount="-1" aria-label="Diminuir 1">−</button>':'<span></span><span></span>')+
      '<span class="fx-counter-circle" style="border-color:'+esc(shade(color,56))+'">'+t.value+'</span>'+
      (canEdit?'<button type="button" data-act="trk-add" data-id="'+t.id+'" data-amount="1" aria-label="Aumentar 1">+</button>'+
      '<button type="button" data-act="trk-add" data-id="'+t.id+'" data-amount="'+big+'" aria-label="Aumentar '+big+'">+'+big+'</button>':'<span></span><span></span>')+
      '</div>'+
      (t.labelBottom?'<div class="fx-counter-label">'+esc(t.labelBottom)+'</div>':'');
  }else{
    /* Frente 13: linhas eram só leitura — agora cada linha tem
       −/+ de verdade (data-act tratado no módulo de ferramentas). */
    body='<div class="fx-list">'+(t.lines||['Linha 1','Linha 2']).map(function(l,i){
      var v=(t.lineValues&&t.lineValues[i]!=null?t.lineValues[i]:0);
      return '<div class="fx-row" style="justify-content:space-between"><span>'+esc(l)+'</span><span class="fx-row">'+
        (canEdit?'<button type="button" class="fx-btn small" data-act="trk-line" data-id="'+t.id+'" data-i="'+i+'" data-amount="-1" aria-label="Diminuir '+esc(l)+'">−</button>':'')+
        '<span class="fx-pill">'+v+'</span>'+
        (canEdit?'<button type="button" class="fx-btn small" data-act="trk-line" data-id="'+t.id+'" data-i="'+i+'" data-amount="1" aria-label="Aumentar '+esc(l)+'">+</button>':'')+
        '</span></div>'}).join('')+'</div>';
  }
  var undo=(canEdit&&t.undoStack&&t.undoStack.length)
    ?'<button type="button" class="fx-undo" data-act="trk-undo" data-id="'+t.id+'" aria-label="Desfazer última alteração de '+esc(t.title)+'">↩ desfazer</button>':'';
  return '<div class="fx-block">'+blockHead(t,canEdit)+body+undo+'</div>';
}
function renderWidgets(){
  var layer=$('#fx-widgets');if(!layer)return;
  var layout=S.layouts[S.profile]||{};
  var visible=S.panels.filter(function(p){var l=layout[p.id];return !l||!l.hidden});
  