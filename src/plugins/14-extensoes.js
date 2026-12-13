/* ============================================================
   PLUGINS — central simples de ligar/desligar com um toque.
   Só o que ajuda na sessão; desligado, some da tela.
   ============================================================ */
var PLUGINS=[
  ['iniciativa','Iniciativa automática','Ordem dos turnos a partir dos tokens no mapa, com próximo turno num toque.','panel'],
  ['barras-vida','Barras de vida nos tokens','Vida visível sobre cada token no mapa.','mapa'],
  ['condicoes','Condições e status','Marcadores rápidos: envenenado, caído, invisível e companhia.','panel'],
  ['regua','Régua e medição','Meça distâncias no mapa em casas.','mapa'],
  ['nevoa','Névoa de guerra','O mapa escurece longe dos tokens.','mapa'],
  ['clima-luz','Clima e luz','Chuva, neblina, noite e afins sobre a mesa.','mesa'],
  ['soundpad','SoundPad de ambiente','Misture chuva, vento, fogueira e taverna.','mesa'],
  ['reacoes','Reações da mesa','Bravo, perigo, amei — flutuando para todo mundo.','mesa'],
  ['relogios','Relógios de ameaça','Contagem visual de perigo subindo, segmento a segmento.','panel'],
  ['notas-adesivas','Notas adesivas no mapa','Pins com texto direto sobre o mapa do mestre.','mapa'],
  ['area-efeito','Área de efeito','Círculo, cone e linha medidos no mapa.','mapa'],
  ['contadores','Contadores compartilhados','Um contador que todo mundo vê e pode mexer.','acao'],
  ['nomes','Gerador de nomes','Nomes de NPC e lugar na hora, sem travar a cena.','panel'],
  ['tabelas','Tabelas aleatórias','Tesouro, encontro, clima e rumor num toque.','panel'],
  ['temporizador','Temporizador de turno','Contagem regressiva para ninguém travar o turno.','panel'],
  ['lembrete-vez','Lembrete de sua vez','Aviso com som quando chegar a sua vez na iniciativa.','mesa'],
  ['tv','Modo TV / espectador','Tela limpa só com o mapa, para a TV da sala.','acao'],
  ['diario','Diário automático','A sessão se registra sozinha: rolagens, mapa e turnos.','mesa'],
  ['resumo','Exportar resumo','Baixa o resumo da sessão em texto.','acao'],
  ['calendario','Calendário do mundo','Ano, lua, mês e relógio da campanha — o mestre avança para todos.','panel'],
  ['pdf','PDFs na mesa','Fichas em PDF editáveis, várias abertas ao mesmo tempo.','acao'],
  ['outliner','Outliner','Ache qualquer coisa da cena por categoria, sem caçar no mapa.','panel'],
  ['ataque','Ataque e dano num clique','Arma ou magia na ficha: rola ataque e dano direto.','panel'],
  ['magias','Magias e habilidades','Biblioteca por personagem: usar posta o cartão no chat, gasta o recurso da ficha e rola pelo registro oficial.','acao'],
  ['iluminacao','Iluminação dinâmica','Escuridão com luz ao redor de cada token.','mapa'],
  ['som-critico','Som de crítico','Fanfarra quando alguém tira o máximo no dado.','mesa'],
  ['musica','Música em loop infinito','A música de vocês repetindo, sincronizada para o grupo.','mesa'],
  ['camadas','Camada interativa (telhado/copa)','Imagem por cima do mapa que some com um toque.','mapa']
];
function pluginOn(id){
  if(!S.plugins)S.plugins={};
  if(id in S.plugins)return !!S.plugins[id];
  return ['barras-vida','reacoes','diario','magias'].indexOf(id)>=0;
}
function autoLog(text){
  if(!pluginOn('diario'))return;
  S.autoLog=S.autoLog||[];
  S.autoLog.push({at:Date.now(),text:text});
  S.autoLog=S.autoLog.slice(-200);
  save();
}
var PLUGIN_PANELS={iniciativa:'iniciativa',condicoes:'condicoes',relogios:'relogio',nomes:'nomes',tabelas:'tabelas',temporizador:'temporizador',calendario:'calendario',outliner:'outliner',ataque:'ataque'};
function setPlugin(id,on){
  S.plugins=S.plugins||{};
  S.plugins[id]=!!on;
  var panelType=PLUGIN_PANELS[id];
  if(panelType){
    var existing=S.panels.filter(function(p){return p.type===panelType})[0];
    if(on&&!existing)addPanel(panelType);
    if(existing){
      var l=S.layouts[S.profile][existing.id]||(S.layouts[S.profile][existing.id]={x:16,y:80,w:260});
      l.hidden=!on;
    }
  }
  if(id==='tv'){
    /* Frente 13: TV de verdade — tela limpa só com o mapa e um
       botão flutuante p/ sair (antes, fechar a gaveta prendia a
       pessoa sem dock e sem caminho de volta). */
    document.body.classList.toggle('fx-tv',!!on);
    var exitBtn=document.getElementById('fx-tv-exit');
    if(on){
      openSheet('mapa');
      if(!exitBtn){
        exitBtn=document.createElement('button');
        exitBtn.id='fx-tv-exit';exitBtn.type='button';exitBtn.className='fx-tv-exit';
        exitBtn.textContent='Sair da TV';
        exitBtn.setAttribute('aria-label','Sair do modo TV e voltar à mesa');
        exitBtn.addEventListener('click',function(){setPlugin('tv',false)});
        document.body.appendChild(exitBtn);
      }
      exitBtn.hidden=false;
      toast('Modo TV: só o mapa. Toque em “Sair da TV” para voltar.');
    }else if(exitBtn){
      exitBtn.hidden=true;
      toast('Modo TV desligado.');
    }
  }
  if(id==='contadores'){
    /* Frente 13: reusar o contador do grupo que já existe — ligar
       de novo não cria outro nem zera o valor; desligar só esconde. */
    var existingPanel=S.panels.filter(function(p){
      var tt=p.trackerId?trackerById(p.trackerId):null;
      return p.type==='contador'&&tt&&tt.title==='Contador do grupo';
    })[0];
    if(on&&!existingPanel){
      var panel=addPanel('contador',{title:'Contador do grupo'});
      var t=trackerById(panel.trackerId);
      if(t){t.title='Contador do grupo';t.icon='◆';t.color='#2b5fc7';t.value=0;t.labelTop='';t.labelBottom='';
        t.visibility='grupo-numero';t.editableBy='grupo';syncTracker(t)}
      toast('Contador compartilhado criado na sua ficha — o grupo vê e pode mexer.');
    }else if(existingPanel){
      var l2=S.layouts[S.profile][existingPanel.id]||(S.layouts[S.profile][existingPanel.id]={x:16,y:80,w:260});
      l2.hidden=!on;
      if(on)toast('Contador do grupo de volta à tela, com o valor que estava.');
    }
  }
  if(id==='magias'){
    if(on){openSheet('magias')}
    else{
      S.panels.filter(function(p){return p.type==='magias'}).forEach(function(p){
        var l3=S.layouts[S.profile][p.id]||(S.layouts[S.profile][p.id]={x:16,y:80,w:260});
        l3.hidden=true;
      });
      toast('Magias escondidas da tela. A biblioteca continua guardada.');
    }
  }
  if(id==='soundpad'&&!on&&typeof stopAllSounds==='function')stopAllSounds();
  if(id==='clima-luz'&&!on&&typeof applyAmbience==='function'){
    /* desligar o plugin limpa o clima/luz da minha tela */
    S.ambience={weather:'nenhum',light:'dia'};applyAmbience(false);
  }
  if(id==='musica'&&!on&&typeof applyMusic==='function'){
    if(S.music)S.music.playing=false;
    applyMusic(false);
  }
  if(id==='pdf'&&on){openSheet('pdf')}
  if(id==='resumo'&&on){
    exportSessionSummary();
    S.plugins[id]=false;
  }
  save();renderWidgets();
  if(SHEET.open)renderSheetBody();
  if(SHEET.tab==='mapa')drawMapCanvas();
}
function exportSessionSummary(){
  var lines=['# Resumo da sessão — Frontiers VTT Amigos','',
    'Exportado em '+new Date().toLocaleString('pt-BR'),''];
  if(S.map&&S.map.name)lines.push('Mapa: '+S.map.name,'');
  lines.push('## Rolagens','');
  S.rolls.slice(-60).forEach(function(r){
    if(r.receiptOnly)lines.push('- '+r.id+' · '+r.authorName+' · registrada para o mestre');
    else if(r.total!=null)lines.push('- '+r.id+' · '+r.authorName+(r.reason?' · '+r.reason:'')+' · '+r.formula+' = '+r.total);
  });
  if(S.autoLog&&S.autoLog.length){
    lines.push('','## Diário automático','');
    S.autoLog.slice(-80).forEach(function(e){
      lines.push('- '+new Date(e.at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+' · '+e.text);
    });
  }
  if(S.notes.length){
    lines.push('','## Minhas notas','');
    S.notes.forEach(function(n){lines.push('### '+n.title,'',n.text,'')});
  }
  exportDownload('resumo-da-sessao.md',lines.join('\n'),'text/markdown');
  toast('Resumo da sessão baixado.');
}
function tabPlugins(){
  var html='<div class="fx-card"><h3>Plugins</h3>'+
    '<p class="fx-muted">Ligue só o que ajuda na sua sessão. Desligado, some da tela — nada fica poluindo o mapa.</p>'+
    '<div class="fx-plugin-list">'+
    PLUGINS.map(function(p){
      var on=pluginOn(p[0]);
      return '<div class="fx-plugin"><div class="fx-plugin-main"><strong>'+p[1]+'</strong>'+
        '<span class="fx-muted">'+p[2]+'</span></div>'+
        '<button type="button" class="fx-switch'+(on?' on':'')+'" data-act="plugin-toggle" data-id="'+p[0]+'" aria-pressed="'+on+'" aria-label="'+(on?'Desligar':'Ligar')+' '+p[1]+'"><span></span></button></div>';
    }).join('')+'</div></div>';
  if(pluginOn('musica'))html+=musicCardHtml();
  if(pluginOn('pdf'))html+='<div class="fx-card"><h3>PDFs</h3><button class="fx-btn primary" data-act="open-sheet" data-tab="pdf">Abrir PDFs na mesa</button></div>';
  if(pluginOn('diario')&&S.autoLog&&S.autoLog.length){
    html+='<div class="fx-card"><h3>Diário automático</h3><div class="fx-list">'+
      S.autoLog.slice().reverse().slice(0,20).map(function(e){
        return '<div class="fx-item">'+esc(e.text)+' <span class="fx-muted">'+fmtTime(e.at)+'</span></div>';
      }).join('')+'</div></div>';
  }
  return html;
}
var NAME_PARTS={
  pessoa:[['Ka','Bran','Tor','Mi','Sel','Ara','Fen','Lio','Cas','Val','Ny','Or','Tha','El','Ru'],
          ['el','a','or','ia','an','is','ek','ara','on','une','ith','os'],
          [', o Errante',', a Sombria',', Punho de Ferro',', Olhos de Rio',', o Calado',', a Tecelã','']],
  lugar:[['Porto','Torre','Vale','Ponte','Mina','Floresta','Ruína','Vila','Farol','Cripta'],
         [' das Bombas',' do Eco',' Cinzenta',' dos Sinos',' do Último Rei',' das Marés',' Quebrada',' do Silêncio',' das Brasas',' do Vigia']],
  taverna:[['O Javali','A Âncora','O Dado','A Raposa','O Caldeirão','A Sereia'],
           [' Dourado',' Torto',' de Pedra',' Bêbada',' Fumegante',' Cega']]
};
function randPick(arr){return arr[secureFace(arr.length)-1]}
function generateName(kind){
  var parts=NAME_PARTS[kind]||NAME_PARTS.pessoa;
  return parts.map(randPick).join('');
}
var RANDOM_TABLES={
  tesouro:['50 moedas de prata num saquinho de couro','Uma poção de cura menor','Um mapa rasgado com um X','Uma chave de latão sem fechadura conhecida','Um anel que esquenta perto de magia','3 gemas pequenas (10 po cada)','Uma carta lacrada com selo desconhecido','Um frasco de óleo de lâmpada eterna'],
  encontro:['2d4 ratos gigantes famintos','Um mercador perdido pedindo escolta','Pegadas frescas cruzando o caminho','Um corvo que repete uma palavra','Uma armadilha antiga já disparada','Vozes discutindo atrás da porta','Um cachorro com uma coleira de prata','Chuva de cinzas por 1 minuto'],
  clima:['Chuva fina e vento frio','Neblina baixa até os joelhos','Sol forte, céu sem nuvens','Trovões ao longe, sem chuva','Neve começando a cair','Calor abafado, ar parado'],
  rumor:['Dizem que o sino da torre tocou sozinho','O ferreiro esconde algo no porão','Uma caravana sumiu na estrada velha','O rio baixou e revelou uma porta','Alguém paga bem por olhos de coruja','A guarda dobrou as rondas à noite']
};

/* ============================================================
   EXTENSÕES estilo Owlbear — calendário, PDFs, Outliner,
   automação, imersão e música em loop. Tudo ligável em
   Plugins; desligado, não polui a tela.
   ============================================================ */
function ensureCalendar(){
  if(!S.calendar)S.calendar={year:2026,month:0,day:27,hour:16,minute:30,daysPerMonth:30,
    months:['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'],
    weekdays:['Dia 1','Dia 2','Dia 3','Dia 4','Dia 5','Dia 6','Dia 7']};
  return S.calendar;
}
function moonPhase(cal){
  var dayOfYear=cal.month*cal.daysPerMonth+cal.day;
  var cycle=29.53,age=((dayOfYear%cycle)+cycle)%cycle,ratio=age/cycle;
  var names=['Lua nova','Crescente inicial','Quarto crescente','Crescente gibosa','Lua cheia','Minguante gibosa','Quarto minguante','Minguante final'];
  return{ratio:ratio,name:names[Math.floor(ratio*8)%8]};
}
function calendarHtml(panel){
  var cal=ensureCalendar(),moon=moonPhase(cal);
  var shadowX=(moon.ratio<0.5?1:-1)*Math.abs(0.5-moon.ratio)*2*34;
  var days='';
  for(var d=1;d<=cal.daysPerMonth;d++){
    days+='<button type="button" class="fx-cal-day'+(d===cal.day?' today':'')+'" data-act="cal-day" data-panel="'+panel.id+'" data-day="'+d+'" aria-pressed="'+(d===cal.day)+'">'+d+'</button>';
  }
  return '<div class="fx-cal">'+
    '<input class="fx-cal-year" id="cal-year-'+panel.id+'" type="number" value="'+cal.year+'" aria-label="Ano da campanha" '+(isHost()?'':'disabled')+'>'+
    '<div class="fx-cal-moon-name">'+moon.name+'</div>'+
    '<svg class="fx-cal-moon" viewBox="0 0 80 80" aria-hidden="true">'+
      '<defs><clipPath id="moonclip-'+panel.id+'"><circle cx="40" cy="40" r="30"/></clipPath></defs>'+
      '<circle cx="40" cy="40" r="30" fill="#cfd6e4"/>'+
      '<g clip-path="url(#moonclip-'+panel.id+')"><ellipse cx="'+(40+shadowX)+'" cy="40" rx="30" ry="30" fill="#141824"/></g>'+
      '<circle cx="40" cy="40" r="30" fill="none" stroke="rgba(255,255,255,.25)"/></svg>'+
    '<div class="fx-cal-month"><button type="button" data-act="cal-month" data-panel="'+panel.id+'" data-dir="-1" aria-label="Mês anterior" '+(isHost()?'':'disabled')+'>◀</button>'+
      '<strong>'+esc(cal.months[cal.month]||('Mês '+(cal.month+1)))+'</strong>'+
      '<button type="button" data-act="cal-month" data-panel="'+panel.id+'" data-dir="1" aria-label="Próximo mês" '+(isHost()?'':'disabled')+'>▶</button></div>'+
    '<div class="fx-cal-week">'+cal.weekdays.map(function(w){return '<span>'+esc(w)+'</span>'}).join('')+'</div>'+
    '<div class="fx-cal-grid">'+days+'</div>'+
    '<div class="fx-cal-clock">'+String(cal.hour).padStart(2,'0')+':'+String(cal.minute).padStart(2,'0')+'</div>'+
    (isHost()
      ?'<div class="fx-row" style="justify-content:center"><button class="fx-btn small" data-act="cal-advance" data-panel="'+panel.id+'" data-hours="1">+1 hora</button>'+
       '<button class="fx-btn small primary" data-act="cal-advance" data-panel="'+panel.id+'" data-hours="24">+1 dia</button></div>'+
       '<details class="fx-det" style="margin-top:8px"><summary>Customizar calendário</summary>'+
       '<label class="fx-field" style="margin-top:8px">Meses (separados por vírgula)<input id="cal-months-'+panel.id+'" value="'+esc(cal.months.join(', '))+'"></label>'+
       '<label class="fx-field">Dias da semana<input id="cal-weekdays-'+panel.id+'" value="'+esc(cal.weekdays.join(', '))+'"></label>'+
       '<div class="fx-grid2"><label class="fx-field">Dias por mês<input type="number" id="cal-dpm-'+panel.id+'" value="'+cal.daysPerMonth+'" min="7" max="60"></label>'+
       '<label class="fx-field">Hora<input type="time" id="cal-time-'+panel.id+'" value="'+String(cal.hour).padStart(2,'0')+':'+String(cal.minute).padStart(2,'0')+'"></label></div>'+
       '<button class="fx-btn small primary" data-act="cal-save" data-panel="'+panel.id+'" style="margin-top:8px">Salvar e sincronizar</button></details>'
      :'<p class="fx-muted" style="text-align:center;margin:4px 0 0">O mestre avança o tempo para todo mundo.</p>')+
    '</div>';
}
function broadcastCalendar(){
  if(!isHost())return;
  broadcastFiltered(function(){return{kind:'fx-calendar',calendar:ensureCalendar()}});
}
function advanceCalendar(hours){
  var cal=ensureCalendar();
  cal.hour+=hours;
  while(cal.hour>=24){cal.hour-=24;cal.day++;
    if(cal.day>cal.daysPerMonth){cal.day=1;cal.month++;
      if(cal.month>=cal.months.length){cal.month=0;cal.year++}}}
  save();broadcastCalendar();renderWidgets();
  autoLog('Tempo avançou: '+cal.day+' de '+(cal.months[cal.month]||'')+' de '+cal.year);
}
/* ---------- PDFs na mesa ---------- */
function tabPdfs(){
  S.pdfs=S.pdfs||[];
  var open=S.pdfs.filter(function(p){return p.open});
  var html='<div class="fx-card"><h3>PDFs na mesa</h3>'+
    '<p class="fx-muted">Abra fichas em PDF, vários ao mesmo tempo. Campos editáveis do PDF dá para preencher aqui; para guardar as alterações, use o botão de baixar de cada PDF (o visualizador salva a cópia preenchida).</p>'+
    '<label class="fx-dropzone"><span class="fx-dropzone-plus" aria-hidden="true">+</span>'+
    '<strong>Adicionar PDF</strong><span class="fx-muted">pode escolher vários de uma vez</span>'+
    '<input type="file" id="fx-pdf-file" accept="application/pdf" multiple hidden></label>';
  if(S.pdfs.length){
    html+='<div class="fx-list" style="margin-top:10px">'+S.pdfs.map(function(p){
      return '<div class="fx-item"><div class="fx-row" style="justify-content:space-between"><strong>'+esc(p.name)+'</strong>'+
        '<span class="fx-row"><button class="fx-btn small '+(p.open?'':'primary')+'" data-act="pdf-toggle" data-id="'+p.id+'">'+(p.open?'Fechar':'Abrir')+'</button>'+
        '<a class="fx-btn small" href="'+p.dataUrl+'" download="'+esc(p.name)+'" style="text-decoration:none;display:inline-flex;align-items:center">Baixar / salvar</a>'+
        '<button class="fx-btn small danger" data-act="pdf-remove" data-id="'+p.id+'">Excluir</button></span></div></div>';
    }).join('')+'</div>';
  }
  html+='</div>';
  open.forEach(function(p){
    html+='<div class="fx-card"><h3>'+esc(p.name)+'</h3>'+
      '<iframe class="fx-pdf-frame" src="'+p.dataUrl+'" title="PDF '+esc(p.name)+'"></iframe></div>';
  });
  return html;
}
function addPdfFiles(files){
  S.pdfs=S.pdfs||[];
  Array.prototype.forEach.call(files||[],function(file){
    if(file.type!=='application/pdf'){toast(file.name+' não é PDF.');return}
    if(file.size>6*1024*1024){toast(file.name+' é grande demais para guardar aqui (máx. 6 MB).');return}
    var reader=new FileReader();
    reader.onload=function(){
      S.pdfs.push({id:uid('pdf'),name:file.name,dataUrl:reader.result,open:true});
      save();renderSheetBody();
      toast('PDF “'+file.name+'” aberto na mesa.');
    };
    reader.readAsDataURL(file);
  });
}
/* ---------- Outliner ---------- */
function outlinerHtml(panel){
  var m=ensureMap();
  var q=(panel.data.q||'').toLowerCase();
  function match(s){return !q||String(s).toLowerCase().indexOf(q)>=0}
  var cats=[
    ['Ponteiros',(m.pins||[]).map(function(p){return{label:p.text||'Pin no mapa',act:'out-open-mapa'}})],
    ['Réguas',(S.board.fixedRulers||[]).map(function(r){return{label:r.label||'Régua fixada',act:'out-open-mapa'}})],
    ['Texto',(m.pins||[]).filter(function(p){return p.text}).map(function(p){return{label:p.text,act:'out-open-mapa'}})],
    ['Notas',S.notes.map(function(n){return{label:n.title,act:'out-open-nota',id:n.id}})],
    ['Anexos',(S.pdfs||[]).map(function(p){return{label:p.name,act:'out-open-pdf',id:p.id}})],
    ['Personagens',S.board.placed.filter(function(pl){var tk=pl.snapshot||{};return tk.kind!=='objeto'}).map(function(pl){
      return{label:(pl.snapshot||{}).name||'Personagem',act:'out-open-mapa'}})],
    ['Montarias',S.tokens.filter(function(t){return /montaria|cavalo/i.test(t.kind+' '+t.name)}).map(function(t){
      return{label:t.name,act:'out-open-tokens'}})],
    ['Objetos',S.board.placed.filter(function(pl){return (pl.snapshot||{}).kind==='objeto'}).map(function(pl){
      return{label:(pl.snapshot||{}).name||'Objeto',act:'out-open-mapa'}})],
    /* Frente 13: "Desenhos" era categoria sempre vazia (botão morto)
       e grid clicável p/ jogador não fazia nada. Sai a morta, grid
       só p/ quem pode trocar, e entram as magias da biblioteca. */
    ['Magias e habilidades',(S.spells||[]).map(function(sp){
      return{label:(sp.characterName?sp.characterName+' · ':'')+sp.name,act:'out-open-magias',id:sp.id}})],
    ['Mapas',[{label:m.name||'Mapa do mestre',act:'out-open-mapa'}].concat(
      isHost()?m.grids.map(function(g){return{label:'Grid: '+g.name,act:'grid-apply-preset',id:g.id}}):[])]
  ];
  return '<input class="fx-input" placeholder="Buscar na cena…" value="'+esc(panel.data.q||'')+'" data-outliner-search="'+panel.id+'" aria-label="Buscar no Outliner">'+
    '<div class="fx-outliner">'+cats.map(function(cat){
      var items=cat[1].filter(function(it){return match(it.label)});
      if(q&&!items.length)return '';
      return '<details class="fx-out-cat" '+(q?'open':'')+'><summary>'+cat[0]+
        '<span class="fx-muted"> '+cat[1].length+'</span></summary>'+
        (items.length?items.map(function(it){
          return '<button type="button" class="fx-out-item" data-act="'+it.act+'"'+(it.id?' data-id="'+it.id+'"':'')+'>'+esc(it.label)+'</button>';
        }).join(''):'<p class="fx-muted" style="margin:4px 0 8px 10px">Nada aqui ainda.</p>')+
        '</details>';
    }).join('')+'</div>';
}
/* ---------- música própria em loop, sincronizada ---------- */
var MUSIC_EL=null;
function ensureMusic(){
  if(!S.music)S.music={src:null,name:'',loop:true,playing:false,volume:0.7};
  return S.music;
}
function musicElement(){
  if(!MUSIC_EL){MUSIC_EL=document.createElement('audio');MUSIC_EL.preload='auto';document.body.appendChild(MUSIC_EL)}
  return MUSIC_EL;
}
function applyMusic(fromHost){
  var mus=ensureMusic(),el=musicElement();
  el.loop=mus.loop!==false;
  el.volume=mus.volume==null?0.7:mus.volume;
  if(mus.src&&el.src!==mus.src)el.src=mus.src;
  if(mus.playing&&mus.src){
    try{
      var p=el.play();
      if(p&&p.catch)p.catch(function(){toast('Toque em qualquer botão para liberar o som neste aparelho.')});
    }catch(e){}
  }else{try{el.pause()}catch(e){}}
  if(SHEET.open&&SHEET.tab==='plugins')renderSheetBody();
}
function broadcastMusic(){
  if(!isHost()||curtainActive())return;
  var mus=ensureMusic();
  broadcastFiltered(function(){return{kind:'fx-music',music:{src:mus.src,name:mus.name,loop:mus.loop,playing:mus.playing}}});
}
function musicCardHtml(){
  var mus=ensureMusic();
  return '<div class="fx-card"><h3>Música da mesa (loop infinito)</h3>'+
    '<p class="fx-muted">Adicione a música de vocês: ela repete sem parar e toca sincronizada para o grupo. O volume é de cada pessoa.</p>'+
    (mus.name?'<p style="margin:6px 0"><strong>'+esc(mus.name)+'</strong> '+(mus.playing?'<span class="fx-pill ok">tocando</span>':'<span class="fx-pill">pausada</span>')+'</p>':'')+
    (isHost()
      ?'<label class="fx-dropzone" style="padding:16px"><strong>'+(mus.src?'Trocar a música':'Adicionar música (arquivo de áudio)')+'</strong>'+
       '<span class="fx-muted">mp3, ogg ou wav até 8 MB</span>'+
       '<input type="file" id="fx-music-file" accept="audio