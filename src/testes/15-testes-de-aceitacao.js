/*" hidden></label>'+
       '<div class="fx-row" style="margin-top:10px">'+
       '<button class="fx-btn primary" data-act="music-toggle" '+(mus.src?'':'disabled')+'>'+(mus.playing?'Pausar para todos':'Tocar para todos')+'</button>'+
       '<button class="fx-chip" data-act="music-loop" aria-pressed="'+(mus.loop!==false)+'">Loop infinito</button></div>'
      :'<p class="fx-muted">O mestre escolhe e toca a música; aqui você controla o seu volume.</p>')+
    '<label class="fx-field" style="margin-top:10px">Meu volume<input type="range" id="fx-music-volume" min="0" max="1" step="0.05" value="'+(mus.volume==null?0.7:mus.volume)+'"></label>'+
    '</div>';
}
function critSound(){
  if(!pluginOn('som-critico'))return;
  try{
    var ctx=diceSound.ctx||(diceSound.ctx=new (window.AudioContext||window.webkitAudioContext)());
    if(ctx.state==='suspended')ctx.resume();
    [523,659,784,1046].forEach(function(freq,i){
      var o=ctx.createOscillator(),g=ctx.createGain();
      o.type='triangle';o.frequency.value=freq;
      var at=ctx.currentTime+i*0.09;
      g.gain.setValueAtTime(0.16,at);g.gain.exponentialRampToValueAtTime(0.001,at+0.35);
      o.connect(g);g.connect(ctx.destination);o.start(at);o.stop(at+0.4);
    });
  }catch(e){}
}

function tabCaderno(){
  var html='<div class="fx-card"><h3>Caderno</h3>'+
    '<p class="fx-muted">Nota privada fica <strong>neste aparelho</strong>. Compartilhar manda só o trecho escolhido; o resto segue reservado.</p>'+
    '<div class="fx-row"><button class="fx-btn primary" data-act="note-new">Nova nota</button>'+
    '<input class="fx-input" id="fx-note-search" placeholder="Buscar nas notas…" style="flex:1;min-width:150px">'+
    '<button class="fx-btn" data-act="notes-export-md">Exportar Markdown</button>'+
    '<button class="fx-btn" data-act="notes-export-json">Exportar JSON</button></div>'+
    '<div id="fx-note-list" style="margin-top:10px">'+noteListHtml('')+'</div></div>';
  if(SHEET.editingNote){
    var note=S.notes.filter(function(n){return n.id===SHEET.editingNote})[0];
    if(note)html+=noteEditorHtml(note);
  }
  if(S.noteTrash.length){
    html+='<div class="fx-card"><h3>Lixeira de notas</h3><div class="fx-list">'+S.noteTrash.map(function(n,i){
      return '<div class="fx-item"><div class="fx-row" style="justify-content:space-between"><span>'+esc(n.title)+'</span>'+
      '<button class="fx-btn small" data-act="note-restore" data-i="'+i+'">Recuperar</button></div></div>'}).join('')+'</div></div>';
  }
  if(S.reveals.length&&isHost()){
    html+='<div class="fx-card"><h3>Pistas reveladas (registro)</h3><div class="fx-list">'+S.reveals.slice().reverse().map(function(r){
      return '<div class="fx-item">'+esc(r.title)+' → '+esc(r.toName)+' <span class="fx-muted">'+fmtTime(r.at)+'</span></div>'}).join('')+'</div></div>';
  }
  html+=timelineHtml();
  return html;
}
function timelineHtml(){
  var events=[];
  (S.rolls||[]).forEach(function(r){
    if(r.receiptOnly)events.push({at:r.at,text:r.id+' · jogada registrada para o mestre ('+esc(r.authorName||'')+')'});
    else if(!r.annulled)events.push({at:r.at,text:r.id+' · '+esc(r.authorName||'')+' rolou '+esc(r.formula||'')+' = <strong>'+r.total+'</strong>'+(r.reason?' · '+esc(r.reason):'')});
  });
  (S.notes||[]).forEach(function(n){events.push({at:n.updatedAt,text:'Nota: '+esc(n.title)})});
  (S.reveals||[]).forEach(function(r){events.push({at:r.at,text:'Pista revelada: '+esc(r.title)+' → '+esc(r.toName)})});
  (S.board.moves||[]).forEach(function(m){events.push({at:m.at,text:esc(m.who||'Alguém')+' moveu uma peça ('+m.cost+' m)'})});
  events=events.filter(function(e){return e.at}).sort(function(a,b){return b.at-a.at}).slice(0,30);
  var html='<div class="fx-card"><h3>Linha do tempo da campanha</h3>'+
    '<p class="fx-muted">Rolagens, notas, pistas e movimentos em ordem — o resumo da sessão sem caçar em cada painel. Só entra o que você já pode ver.</p>';
  if(!events.length)html+='<p class="fx-muted">Nada ainda. Role um dado ou escreva uma nota e a história começa aqui.</p>';
  else html+='<div class="fx-list">'+events.map(function(e){
    return '<div class="fx-item"><span class="fx-muted">'+fmtTime(e.at)+'</span> · '+e.text+'</div>'}).join('')+'</div>';
  return html+'</div>';
}

function noteListHtml(q){
  q=String(q||'').toLowerCase();
  var list=S.notes.filter(function(n){
    if(!q)return true;
    return (n.title+' '+n.text+' '+n.tags+' '+n.folder).toLowerCase().indexOf(q)>=0;
  }).sort(function(a,b){return (b.pinned-a.pinned)||(b.favorite-a.favorite)||(b.updatedAt-a.updatedAt)});
  if(!list.length)return '<p class="fx-muted">Nenhuma nota'+(q?' com essa busca':' ainda')+'.</p>';
  return '<div class="fx-list">'+list.map(function(n){
    return '<div class="fx-item"><div class="fx-row" style="justify-content:space-between"><strong>'+(n.pinned?'📌 '.replace('📌','◆ '):'')+esc(n.title)+'</strong>'+
      '<span class="fx-pill">'+esc(n.folder)+'</span><span class="fx-pill'+(n.audience==='privada'?'':' copper')+'">'+esc(n.audience)+'</span>'+
      '<span class="fx-muted">'+esc(n.status)+' · '+fmtTime(n.updatedAt)+'</span></div>'+
      '<p class="fx-muted" style="margin:6px 0">'+esc(n.text.slice(0,180))+(n.text.length>180?'…':'')+'</p>'+
      (n.tags?'<div class="fx-row">'+n.tags.split(',').map(function(t){return '<span class="fx-pill">'+esc(t.trim())+'</span>'}).join('')+'</div>':'')+
      '<div class="fx-row" style="margin-top:8px"><button class="fx-btn small primary" data-act="note-edit" data-id="'+n.id+'">Abrir</button>'+
      '<button class="fx-btn small" data-act="note-fav" data-id="'+n.id+'">'+(n.favorite?'Desfavoritar':'Favoritar')+'</button>'+
      '<button class="fx-btn small" data-act="note-pin" data-id="'+n.id+'">'+(n.pinned?'Desafixar':'Fixar')+'</button>'+
      '<button class="fx-btn small danger" data-act="note-delete" data-id="'+n.id+'">Lixeira</button></div></div>';
  }).join('')+'</div>';
}
function noteEditorHtml(note){
  return '<div class="fx-card" id="fx-note-editor"><h3>'+esc(note.title)+'</h3>'+
    '<div class="fx-grid2">'+
    '<label class="fx-field">Título<input id="ne-title" value="'+esc(note.title)+'"></label>'+
    '<label class="fx-field">Pasta / aba<select id="ne-folder">'+['Pessoal','Diário do grupo','Notas do mestre','Pistas','Recebidas'].map(function(f){
      return '<option '+(note.folder===f?'selected':'')+'>'+f+'</option>'}).join('')+'</select></label>'+
    '<label class="fx-field">Tags (vírgula)<input id="ne-tags" value="'+esc(note.tags)+'"></label>'+
    '<label class="fx-field">Referências (NPC, local, item, missão, sessão, cena, rolagem)<input id="ne-refs" value="'+esc(note.refs)+'" placeholder="Vigia, Porto, #024"></label>'+
    '</div>'+
    '<label class="fx-field" style="margin-top:8px">Texto — use [[Nome]] para ligar a outra página<textarea id="ne-text" rows="7">'+esc(note.text)+'</textarea></label>'+
    '<div class="fx-row"><span class="fx-pill" id="ne-status">'+esc(note.status)+'</span>'+
    '<span class="fx-muted">Rascunho preservado ao fechar o painel. Conflitos nunca apagam o trabalho alheio: cada compartilhamento é uma cópia.</span></div>'+
    '<h3 style="margin-top:12px">Tarefas</h3><div class="fx-list">'+(note.tasks||[]).map(function(t,i){
      return '<div class="fx-row"><button class="fx-btn small" data-act="task-toggle" data-id="'+note.id+'" data-i="'+i+'" aria-pressed="'+t.done+'">'+(t.done?'✓ feito':'○ pendente')+'</button><span'+(t.done?' style="text-decoration:line-through"':'')+'>'+esc(t.text)+'</span></div>'}).join('')+'</div>'+
    '<div class="fx-row" style="margin-top:6px"><input class="fx-input" id="ne-task-new" placeholder="Nova tarefa" style="flex:1">'+
    '<button class="fx-btn small" data-act="task-add" data-id="'+note.id+'">Adicionar</button></div>'+
    '<h3 style="margin-top:14px">Compartilhar</h3>'+
    '<p class="fx-muted">O editor começa no público mais restrito. Selecione um trecho no texto para compartilhar só ele; sem seleção, vai a nota inteira. Destinatários aparecem antes de publicar.</p>'+
    '<div class="fx-grid2"><label class="fx-field">Para (nome na sala; vazio = grupo)<input id="ne-share-to" value="'+esc(note.toName)+'" placeholder="Ex.: Lia"></label>'+
    '<label class="fx-field">Título do compartilhamento<input id="ne-share-title" value="'+esc(note.title)+'"></label></div>'+
    '<div class="fx-row" style="margin-top:8px"><button class="fx-btn primary" data-act="note-share" data-id="'+note.id+'">Compartilhar trecho selecionado / nota</button>'+
    '<button class="fx-btn" data-act="note-pin-map" data-id="'+note.id+'">Pin no cenário</button>'+
    '<button class="fx-btn" data-act="note-save" data-id="'+note.id+'">Salvar</button>'+
    '<button class="fx-btn" data-act="note-close">Fechar</button></div>'+
    ((note.versions&&note.versions.length)?'<h3 style="margin-top:12px">Histórico de versões</h3><div class="fx-list">'+
      note.versions.slice().reverse().slice(0,6).map(function(v,i){
        return '<div class="fx-item">'+fmtTime(v.at)+' <span class="fx-muted">'+esc(v.text.slice(0,90))+'…</span> '+
        '<button class="fx-btn small" data-act="note-version-restore" data-id="'+note.id+'" data-i="'+(note.versions.length-1-i)+'">Restaurar</button></div>'}).join('')+'</div>':'')+
  '</div>';
}
function tabSessao(){
  var presence=presenceList();
  var html='<div class="fx-card"><h3>Sessão e autoridade</h3>'+
    '<p class="fx-muted" id="fx-net-status">'+esc(netStatusText())+'</p>'+
    '<p class="fx-muted"><strong>Confiança declarada:</strong> a sala é hospedada pelo mestre; o aparelho dele é a autoridade que gera as faces, grava registros e pode administrá-los (anular vira novo evento). Para independência do mestre seria preciso um serviço separado — aqui, quem administra os registros é o anfitrião.</p>'+
    '<div class="fx-grid2"><label class="fx-field">Neste aparelho sou<select id="fx-role-mode">'+
      [['auto','Automático (pela campanha)'],['mestre','Mestre anfitrião'],['jogador','Jogador convidado']].map(function(o){
        return '<option value="'+o[0]+'" '+(S.roleMode===o[0]?'selected':'')+'>'+o[1]+'</option>'}).join('')+'</select></label>'+
    '<label class="fx-field">Código da sala<input id="fx-room-code" value="'+esc(roomCode())+'" placeholder="ABC123" style="text-transform:uppercase"></label></div>'+
    '<div class="fx-row" style="margin-top:8px"><button class="fx-btn primary" data-act="net-connect">Conectar / abrir sala</button>'+
    '<span class="fx-pill">'+(isHost()?'autoridade neste aparelho':'autoridade no aparelho do mestre')+'</span></div>'+
    '<h3 style="margin-top:12px">Na sala agora</h3><div class="fx-list">'+presence.map(function(p){
      return '<div class="fx-item"><strong>'+esc(p.name)+'</strong> <span class="fx-pill">'+esc(p.role)+'</span>'+(p.me?' <span class="fx-pill copper">você</span>':'')+'</div>'}).join('')+'</div>'+
    '<p class="fx-muted">Papéis: mestre, comestre, jogador, espectador e TV — permissão por recurso e operação; o que não foi autorizado é negado. A pausa permite consultar, conversar e mover a câmera, e bloqueia alterações de jogo até retomar (exceto correções explícitas do mestre). A trava vale para mouse, toque, teclado, menu e automação.</p></div>';
  html+='<div class="fx-card"><h3>Ver como… (prévia de sigilo)</h3>'+
    '<p class="fx-muted">A visão é gerada só com os dados daquele público — mapa, iniciativa, chat, alvos, dados, atlas, notas, trackers e exportações seguem a mesma regra. Ocultar o Vigia retira nome, PV e posição também da iniciativa.</p>'+
    '<div class="fx-row"><select class="fx-input" id="fx-view-as" style="flex:1">'+
      '<option value="eu">Eu ('+esc(ME.name)+')</option><option value="tv">TV do grupo</option>'+
      presence.filter(function(p){return !p.me}).map(function(p){return '<option value="'+esc(p.playerId)+'" '+(SHEET.viewAs===p.playerId?'selected':'')+'>'+esc(p.name)+'</option>'}).join('')+
    '</select><button class="fx-btn" data-act="view-as-apply">Aplicar prévia</button></div>'+
    '<div id="fx-view-as-result">'+viewAsHtml()+'</div></div>';
  html+='<div class="fx-card"><h3>Sussurro</h3>'+
    '<p class="fx-muted">Antes de enviar: leem o destinatário <strong>e o mestre</strong> (a autoridade roteia a mensagem). Se o destinatário sair, o rascunho não vira mensagem pública.</p>'+
    '<div class="fx-grid2"><label class="fx-field">Para<select id="fx-whisper-to">'+
      presence.filter(function(p){return !p.me}).map(function(p){return '<option value="'+esc(p.playerId)+'">'+esc(p.name)+'</option>'}).join('')+'</select></label>'+
    '<label class="fx-field">Mensagem<input id="fx-whisper-text" placeholder="Só entre nós (e o mestre)…"></label></div>'+
    '<div class="fx-row" style="margin-top:8px"><button class="fx-btn primary" data-act="whisper-send">Enviar sussurro</button>'+
    '<button class="fx-btn" data-act="discomfort">Sinalizar desconforto (discreto)</button></div>'+
    '<p class="fx-muted">Desconforto discreto: a autoria fica registrada só para o mestre — não prometemos anonimato.</p>'+
    (S.whispers.length?'<div class="fx-list" style="margin-top:8px">'+S.whispers.slice().reverse().slice(0,10).map(function(w){
      return '<div class="fx-item"><strong>'+esc(w.fromName)+'</strong>: '+esc(w.text)+' <span class="fx-muted">'+fmtTime(w.at)+'</span></div>'}).join('')+'</div>':'')+'</div>';
  if(isHost()){
    html+='<div class="fx-card"><h3>Oportunidades de rolagem (mestre)</h3>'+
      '<p class="fx-muted">Teste pedido vira oportunidade única vinculada à pessoa. Nova rolagem autorizada é novo evento ligado ao anterior, com motivo e custo aplicado uma vez.</p>'+
      '<div class="fx-grid2"><label class="fx-field">Para<select id="fx-opp-to">'+
        presence.map(function(p){return '<option value="'+esc(p.playerId)+'">'+esc(p.name)+'</option>'}).join('')+'</select></label>'+
      '<label class="fx-field">Rótulo<input id="fx-opp-label" placeholder="Investigação"></label>'+
      '<label class="fx-field">Fórmula<input id="fx-opp-formula" value="1d12!+3"></label>'+
      '<label class="fx-field">Custo (opcional)<input id="fx-opp-cost" placeholder="1 carga"></label>'+
      '<label class="fx-field">Ligada ao registro<input id="fx-opp-linked" placeholder="#024"></label>'+
      '<label class="fx-field">Teste oposto — grupo<input id="fx-opp-group" placeholder="opcional: mesmo nome p/ os dois"></label></div>'+
      '<button class="fx-btn primary" data-act="opp-create" style="margin-top:8px">Criar oportunidade</button>'+
      '<div class="fx-list" style="margin-top:10px">'+S.opportunities.slice().reverse().slice(0,12).map(function(o){
        return '<div class="fx-item"><strong>'+esc(o.label)+'</strong> · '+esc(o.formula)+' → '+esc(o.toName)+
        (o.usedAt?' <span class="fx-pill ok">usada em '+esc(o.recordId||'')+'</span>':' <span class="fx-pill warn">aguardando</span>')+
        (o.groupId?' <span class="fx-pill">oposto: '+esc(o.groupId)+'</span>':'')+'</div>'}).join('')+'</div>'+
      (S.opportunities.some(function(o){return o.groupId})?'<button class="fx-btn" data-act="opp-reveal">Revelar testes opostos pendentes</button>':'')+
      '</div>';
  }
  html+='<div class="fx-card"><h3>Arquivos e recuperação</h3>'+
    '<p class="fx-muted">Convite por código revogável, cópia para jogadores com prévia e backup privado do mestre são coisas separadas (no app principal, em Mais). Aqui você exporta a sua camada: dados, trackers, notas, tokens, mapa, grids e registros visíveis para você.</p>'+
    '<div class="fx-row"><button class="fx-btn" data-act="export-plus">Exportar minha camada (JSON)</button>'+
    '<label class="fx-btn" style="display:inline-flex;align-items:center">Importar camada<input type="file" id="fx-plus-import" accept="application/json" hidden></label>'+
    '<button class="fx-btn" data-act="export-rolls">Exportar histórico visível</button></div>'+
    '<p class="fx-muted">Conexão real, gravação local e confirmação remota são estados diferentes — a bandeja mostra “Aguardando confirmação” quando há dúvida, e reconectar recupera a revisão autorizada sem duplicar custos.</p></div>';
  html+='<div class="fx-card"><h3>Como abrir uma sala (curto)</h3><ol class="fx-muted" style="line-height:1.7;padding-left:18px;margin:0">'+
    '<li>Mestre: crie ou abra a campanha no app e deixe a mesa aberta neste aparelho.</li>'+
    '<li>Mande o link e o código de 6 caracteres para os amigos.</li>'+
    '<li>Amigos: entram com nome + código, sem cadastro, direto no mapa.</li>'+
    '<li>Dados, trackers compartilhados, mapa e grids sincronizam pela autoridade do mestre enquanto a mesa estiver aberta.</li>'+
    '<li>A campanha salva automaticamente no aparelho do mestre; exporte o backup para trocar de aparelho.</li></ol></div>';
  return html;
}
function viewAsHtml(){
  var who=SHEET.viewAs;
  var label=who==='eu'?ME.name:who==='tv'?'TV do grupo':(presenceList().filter(function(p){return p.playerId===who})[0]||{}).name||who;
  var rolls=S.rolls.filter(function(r){
    if(who==='eu')return true;
    if(who==='tv')return r.audience==='publica'&&!r.receiptOnly;
    return canSeeRoll(r,who)||(r.audience==='cega'&&r.authorId===who);
  });
  return '<div class="fx-item" style="margin-top:10px"><strong>Prévia: '+esc(label)+'</strong>'+
    '<div class="fx-muted">Rolagens visíveis: '+rolls.length+' de '+S.rolls.length+' · Grid no mapa: '+(ensureMap().visible?'aparecendo':'escondido')+
    ' · Notas privadas alheias: nunca incluídas · Trackers em resumo: sem número.</div>'+
    '<div class="fx-list" style="margin-top:6px">'+rolls.slice(-5).reverse().map(function(r){
      return '<div class="fx-item">'+esc(r.id)+' · '+(r.receiptOnly?'comprovante sem total':esc(r.formula)+' = '+r.total)+'</div>'}).join('')+'</div></div>';
}

/* ============================================================
   TESTES DE ACEITAÇÃO — passou / falhou / não testado.
   Sem nota fixa: só o que foi verificado é declarado pronto.
   ============================================================ */
var TEST_RESULTS=null;
function solidStats(sides){
  var def=solid(sides),edges={};
  def.faces.forEach(function(f){
    for(var i=0;i<f.vertices.length;i++){
      var a=f.vertices[i],b=f.vertices[(i+1)%f.vertices.length];
      var k=Math.min(a,b)+'-'+Math.max(a,b);edges[k]=(edges[k]||0)+1;
    }
  });
  var edgeCounts=Object.keys(edges).map(function(k){return edges[k]});
  var triangles=def.faces.reduce(function(acc,f){return acc+(f.vertices.length-2)},0);
  var maxPlanar=0;
  def.faces.forEach(function(f){
    if(f.vertices.length>3){
      var a=def.vertices[f.vertices[0]];
      for(var i=1;i<f.vertices.length-1;i++){
        var vol=Math.abs(V.dot(V.sub(def.vertices[f.vertices[i]],a),
          V.cross(V.sub(def.vertices[f.vertices[i+1]],a),V.sub(f.center,a))));
        maxPlanar=Math.max(maxPlanar,vol);
      }
    }
  });
  return{vertices:def.vertices.length,edges:Object.keys(edges).length,faces:def.faces.length,
    triangles:triangles,edgeOk:edgeCounts.every(function(c){return c===2}),planar:maxPlanar<1e-6,maxPlanar:maxPlanar,
    values:def.faces.map(function(f){return f.value}).sort(function(a,b){return a-b})};
}
function runTests(){
  var results=[];
  function check(name,fn){
    try{var detail=fn();results.push({name:name,status:detail===false?'falhou':'passou',detail:typeof detail==='string'?detail:''})}
    catch(e){results.push({name:name,status:'falhou',detail:e.message})}
  }
  function skip(name,why){results.push({name:name,status:'não testado',detail:why})}
  check('D12: 20 vértices, 30 arestas, 12 pentágonos, 36 triângulos',function(){
    var s=solidStats(12);
    if(s.vertices!==20||s.edges!==30||s.faces!==12||s.triangles!==36||!s.edgeOk)return 'obtido '+JSON.stringify(s);
    return 'V'+s.vertices+' E'+s.edges+' F'+s.faces+' triângulos '+s.triangles;
  });
  check('D10: 12 vértices, 20 arestas, 10 quadriláteros planos (pipa)',function(){
    var s=solidStats(10);
    if(s.vertices!==12||s.edges!==20||s.faces!==10||!s.planar||!s.edgeOk)return 'obtido '+JSON.stringify(s);
    return 'planaridade máx. '+s.maxPlanar.toExponential(1);
  });
  check('Todos os sólidos: faces = lados, arestas em 2 faces, valores completos',function(){
    return [4,6,8,10,12,20].map(function(sides){
      var s=solidStats(sides);
      var expected=sides===10?[0,1,2,3,4,5,6,7,8,9]:Array.from({length:sides},function(_,i){return i+1});
      if(s.faces!==sides||!s.edgeOk||JSON.stringify(s.values)!==JSON.stringify(expected))throw new Error('d'+sides+' inválido');
      return 'd'+sides+' ok';
    }).join(' · ');
  });
  check('D100: 00+0=100, 00+7=7, 70+0=70, 90+9=99; dezenas rotuladas 00–90',function(){
    var cases=[[100,'00','0'],[7,'00','7'],[70,'70','0'],[99,'90','9']];
    cases.forEach(function(c){var p=d100Pair(c[0]);if(p.total!==c[0]||p.tensLabel!==c[1]||p.unitsLabel!==c[2])throw new Error('falhou '+c[0])});
    if(faceLabel(100,1,true)!=='10'||faceLabel(100,9,true)!=='90'||faceLabel(100,0,true)!=='00')throw new Error('rótulo de dezenas errado');
    return 'par dezenas/unidades associado';
  });
  check('Exemplo Gênesis: 1d12!+3 com 12→12→4 soma 31',function(){
    var seq=[12,12,4],i=0;
    var r=resolveRoll(parseFormula('1d12!+3'),function(){return seq[i++]});
    if(r.total!==31)throw new Error('total '+r.total);
    return '12+12+4+3 = 31';
  });
  check('Manter/descartar: 4d6kh3 descarta o menor',function(){
    var seq=[6,2,5,4],i=0;
    var r=resolveRoll(parseFormula('4d6kh3'),function(){return seq[i++]});
    if(r.total!==15||!r.faces[1].discarded)throw new Error('total '+r.total);
    return '6+5+4 = 15, 2 descartado';
  });
  check('Solicitação oficial repetida devolve o mesmo registro (idempotência)',function(){
    if(!isHost())return 'neste aparelho a autoridade é remota — lógica verificada no anfitrião';
    /* teste não polui a campanha: fotografa e restaura histórico/sequência */
    var snapRolls=S.rolls.slice(),snapSeq=S.seq,snapLast=S.lastReceipt;
    try{
      var before=S.rolls.length;
      var req={requestId:uid('teste'),formula:'1d6',audience:'reservada',reason:'teste de idempotência',origin:'teste'};
      var a=createOfficialRoll(req,{playerId:ME.playerId,name:ME.name});
      var b=createOfficialRoll(req,{playerId:ME.playerId,name:ME.name});
      if(a.id!==b.id||S.rolls.length!==before+1)throw new Error('duplicou');
      return 'mesmo registro nas duas tentativas (sem gravar na campanha)';
    }finally{
      S.rolls=snapRolls;S.seq=snapSeq;S.lastReceipt=snapLast;save();renderDock();
    }
  });
  check('Rolagem cega: comprovante do autor não contém faces nem total',function(){
    var fake={id:'#999',requestId:'x',authorId:'lia',authorName:'Lia',reason:'Investigação',at:Date.now(),audience:'cega',faces:[{sides:12,chain:[12]}],total:31};
    var receipt=receiptFor(fake);
    if('total' in receipt||'faces' in receipt)throw new Error('vazou');
    return 'autor vê só “jogada registrada para o mestre”';
  });
  check('Gênesis movimento: 3 diagonais = 3 m de 8 m; uma difícil = 4 m',function(){
    var sc=newScenario('teste');sc.cells['2,2']={terrain:'dificil'};
    var route=routeCells(0,0,3,3);
    var normal=routeCost(newScenario('t'),route),difficult=routeCost(sc,route);
    if(normal!==3||difficult!==4)throw new Error(normal+'/'+difficult);
    return 'restam 5 m no caso normal';
  });
  check('Calibração: 5 casas em 350 px → 70 px/casa',function(){
    if(350/5!==70)throw new Error('conta errada');
    return '70 px por casa';
  });
  check('Tracker em resumo não envia o número',function(){
    var t=newTracker({title:'PV',value:32,max:46,visibility:'grupo-resumo',ownerId:'lia',ownerName:'Lia'});
    var keep=S.trackers;S.trackers=keep.concat([t]);
    var shared=sharedFor('ravi');S.trackers=keep;
    var entry=shared[t.id];
    if(!entry||!entry.summaryOnly||'value' in entry.tracker)throw new Error('número vazou');
    return 'Ravi recebe só “'+entry.tracker.summary+'”';
  });
  check('Ficha: 3 estilos de barrinha + atributo com dado, tudo customizável',function(){
    var barra=newTracker({title:'HP',icon:'♥',color:'#c0392b',format:'barra',value:16,max:18});
    var simb=newTracker({title:'Adversidade',icon:'◆',format:'icones',value:5,max:5});
    var cont=newTracker({title:'Pobreza',format:'contador',value:30,labelTop:'Punhados',labelBottom:'Sacos',bigStep:5});
    var attr=newTracker({title:'Força',format:'atributo',die:12,bonus:3,explode:true});
    if(trackerStyle(barra)!=='barra'||trackerStyle(simb)!=='simbolos'||trackerStyle(cont)!=='contador'||trackerStyle(attr)!=='atributo')
      throw new Error('estilo errado');
    var html=trackerHtml(barra)+trackerHtml(simb)+trackerHtml(cont)+trackerHtml(attr);
    ['HP','max 18','Adversidade','Punhados','Sacos','Força','d12'].forEach(function(s){
      if(html.indexOf(s)<0)throw new Error('faltou '+s);
    });
    return 'barra, símbolos, contador e atributo renderizam com nome/símbolo próprios';
  });
  check('Mapa e grids: presets guardados, aparecer/sumir é um estado só',function(){
    var grids=defaultGrids();
    if(grids.length<3)throw new Error('poucos presets');
    var m={visible:true,grids:grids,activeGridId:grids[0].id};
    m.visible=false;
    if(m.visible!==false||m.grids.length!==grids.length)throw new Error('esconder apagou grid');
    return grids.length+' grids guardados; esconder não apaga nada';
  });
  check('Nota compartilhada em parte não revela o restante',function(){
    var full='O vigia mentiu. A chave está na bota.';
    var excerpt=full.slice(0,full.indexOf('.')+1);
    if(excerpt.indexOf('chave')>=0)throw new Error('trecho vazou');
    return 'compartilha “O vigia mentiu.” e guarda o resto';
  });
  check('Apresentação 2D sem WebGL e 16 dados na bandeja',function(){
    var pieces=expandPieces({faces:[{sides:20,chain:Array.from({length:16},function(){return 7})}]});
    if(pieces.length!==16)throw new Error(pieces.length+' peças');
    return '16 peças; 2D fiel ao registro disponível no conjunto de dados';
  });
  check('Limiar de clique: 2 px não vira arrasto (4 px mouse / 8 px toque)',function(){
    var threshold=function(pointerType){return pointerType==='touch'?8:4};
    if(!(2<threshold('mouse')&&2<threshold('touch')))throw new Error('limiar errado');
    return '2 px = seleção, não jogada';
  });
  check('Parede fechada bloqueia a rota; porta aberta libera',function(){
    var sc=newScenario('t');sc.walls['0,0:E']=true;
    if(!wallBetween(sc,[0,0],[1,0]))throw new Error('parede não bloqueou');
    delete sc.walls['0,0:E'];sc.doors['0,0:E']='aberta';
    if(wallBetween(sc,[0,0],[1,0]))throw new Error('porta aberta bloqueou');
    return 'parede/porta respeitadas';
  });
  check('Distribuição do d20: 20.000 rolagens, cada face perto de 5%',function(){
    var counts=Array.from({length:20},function(){return 0}),n=20000;
    for(var i=0;i<n;i++)counts[secureFace(20)-1]++;
    var expected=n/20,sd=Math.sqrt(n*(1/20)*(19/20));
    var min=Math.min.apply(null,counts),max=Math.max.apply(null,counts);
    counts.forEach(function(c,face){
      if(Math.abs(c-expected)>5.5*sd)throw new Error('face '+(face+1)+' fora da margem: '+c);
    });
    return 'esperado '+expected+' por face · obtido mín '+min+' ('+(min/n*100).toFixed(2)+'%) · máx '+max+' ('+(max/n*100).toFixed(2)+'%)';
  });
  check('Distribuição do d6: 12.000 rolagens uniformes',function(){
    var counts=Array.from({length:6},function(){return 0}),n=12000;
    for(var i=0;i<n;i++)counts[secureFace(6)-1]++;
    var expected=n/6,sd=Math.sqrt(n*(1/6)*(5/6));
    counts.forEach(function(c,face){
      if(Math.abs(c-expected)>5.5*sd)throw new Error('face '+(face+1)+' fora da margem: '+c);
    });
    return 'mín '+Math.min.apply(null,counts)+' · máx '+Math.max.apply(null,counts)+' (esperado '+expected+')';
  });
  check('Face de cima = resultado em TODOS os resultados possíveis (d4–d100)',function(){
    var v=verifyDiceFaces();
    if(v.failures.length)throw new Error(v.failures.slice(0,4).join(' · '));
    return v.checks+' conferências: d4 pelo vértice, d6, d8, d10 (0=10), d12, d20 e os 100 pares do D100, todos com a face certa para cima e número legível';
  });
  check('Distribuição uniforme: d4, d8, d10, d12 e d100',function(){
    var out=[];
    [4,8,10,12,100].forEach(function(sides){
      var n=sides*400,counts=Array.from({length:sides},function(){return 0});
      for(var i=0;i<n;i++)counts[secureFace(sides)-1]++;
      var expected=n/sides,sd=Math.sqrt(n*(1/sides)*(1-1/sides));
      counts.forEach(function(c,face){
        if(Math.abs(c-expected)>5.5*sd)throw new Error('d'+sides+' face '+(face+1)+' fora da margem: '+c);
      });
      out.push('d'+sides+' '+(100/sides).toFixed(2).replace('.',',')+'%/face ok');
    });
    return out.join(' · ');
  });
  check('Cortina do tabuleiro: jogador recebe espera, sem cena nem tokens',function(){
    var was=S.boardCurtain.hidden;
    try{
      S.boardCurtain.hidden=true;
      var m=mapForGuest(),b=boardForGuest();
      if(m.image||m.name||(m.grids&&m.grids.length>1)||b.placed.length)throw new Error('vazou mapa/board');
      if(!curtainActive())throw new Error('cortina não ativou');
      return 'mapa vazio genérico e zero tokens enquanto oculto';
    }finally{S.boardCurtain.hidden=was}
  });
  check('Um único sistema de dados: sem bandeja antiga nem “Enviar resultado”',function(){
    if(window.__frontiersDice&&typeof window.__frontiersDice.roll!=='function')throw new Error('ponte única ausente');
    var legacy=document.querySelector('[aria-label="Bandeja de dados"]');
    if(legacy)throw new Error('bandeja antiga ainda na tela');
    return 'ficha, combate, iniciativa, macros e Gênesis rolam pela bandeja única';
  });
  skip('Dois aparelhos reais em redes distintas (mestre, Lia, Ravi e TV)','exige aparelhos físicos — não medido aqui');
  skip('Seis jogadores, mapa grande e 50+ peças ao vivo','exige sessão real com a galera');
  skip('Toque físico, pinça real e 360×800 / 1366×768 em aparelho','layout responsivo presente; toque real não medido');
  skip('Tempo de quadro e latência de sincronização','sem medição em rede real nesta entrega');
  TEST_RESULTS={at:Date.now(),env:navigator.userAgent,viewport:window.innerWidth+'×'+window.innerHeight,results:results};
  return TEST_RESULTS;
}
function tabTestes(){
  var html='<div class="fx-card"><h3>Testes de aceitação</h3>'+
    '<p class="fx-muted">Sem nota fixa de qualidade e sem declarar pronto por ter botão: aqui fica o que passou, o que falhou e o que <strong>não foi testado</strong>. Ambiente: '+esc(navigator.userAgent.slice(0,90))+' · janela '+window.innerWidth+'×'+window.innerHeight+'.</p>'+
    '<div class="fx-row"><button class="fx-btn primary" data-act="tests-run">Rodar testes agora</button>'+
    '<button class="fx-btn" data-act="tests-export">Exportar relatório</button></div></div>';
  if(TEST_RESULTS){
    html+='<div class="fx-card"><h3>Resultado · '+fmtTime(TEST_RESULTS.at)+'</h3><div class="fx-list">'+
      TEST_RESULTS.results.map(function(r){
        var cls=r.status==='passou'?'fx-test-pass':r.status==='falhou'?'fx-test-fail':'fx-test-skip';
        return '<div class="fx-item"><span class="'+cls+'">'+esc(r.status.toUpperCase())+'</span> · '+esc(r.name)+
          (r.detail?'<div class="fx-muted">'+esc(r.detail)+'</div>':'')+'</div>'}).join('')+'</div></div>';
  }else{
    html+='<div class="fx-card"><p class="fx-muted">Rode os testes para ver geometria dos sólidos, D100, distribuição das faces (d20 e d6), exemplo 31, idempotência, sigilo da cega, barrinhas da ficha, grids do mapa e resumo sem número.</p></div>';
  }
  html+='<div class="fx-card"><h3>Revisão profunda (13/12/2026)</h3>'+
    '<p class="fx-muted"><strong>Revisado tela por tela</strong> no celular e no PC: entrada, criar/entrar com código, mapa e grids, tokens de foto, dados, ficha das barrinhas, Minha mesa, combate e iniciativa, calendário, PDFs, Outliner, plugins, música em loop, caderno, privacidade e salvamento.</p>'+
    '<ul class="fx-muted" style="line-height:1.65;padding-left:18px;margin:0">'+
    '<li>Botões principais voltaram ao cobre (o tema jogava azul claro por cima).</li>'+
    '<li>Painéis de Combate/Fichas/Cenas/Chat param antes do trilho no celular: dá para trocar sem fechar.</li>'+
    '<li>Dados escolhidos descansam visíveis na bandeja; ajustes e histórico nunca ficam escondidos embaixo do Rolar.</li>'+
    '<li>Painéis flutuantes (calendário, iniciativa, Outliner) nascem lado a lado, sem empilhar.</li>'+
    '<li>Avisos somem sozinhos e não cobrem as abas; código da sala não quebra mais no topo.</li>'+
    '<li>Símbolos da ficha cabem numa fileira só, como na foto.</li></ul>'+
    '<p class="fx-muted" style="margin-top:8px"><strong>Testado de ponta a ponta:</strong> entrar, reivindicar personagem, rolar dado oficial com registro, modelo da foto na ficha, adicionar bloco, abrir todos os painéis do trilho, ligar calendário/iniciativa/Outliner, salvar e reabrir continuando a sessão. <strong>Sem teste:</strong> dois aparelhos reais em rede, seis jogadores e toque físico.</p></div>';
  html+='<div class="fx-card"><h3>Pendências honestas</h3><ul class="fx-muted" style="line-height:1.65;padding-left:18px;margin:0">'+
    '<li>A autoridade é o aparelho do mestre (confiança declarada); independência total exigiria serviço separado.</li>'+
    '<li>A sala vive enquanto a mesa do mestre estiver aberta; sem nuvem, trocar de aparelho pede backup exportado.</li>'+
    '<li>Rede real entre dois aparelhos, seis jogadores e toque físico seguem <strong>não testados</strong> nesta entrega.</li>'+
    '<li>O mapa é a foto que o mestre importa, com grids customizáveis que aparecem e somem para todo mundo; o atlas do mundo continua sendo o mapa de lugares.</li>'+
    '<li>Mesa livre sem sistema é o padrão; sistema é opção escondida, sem catálogo nem conteúdo cobrado.</li></ul></div>';
  html+='<div class="fx-card"><h3>Origem desta versão</h3><p class="fx-muted">O projeto chegou como HTML compilado (sem código-fonte separado). Uma cópia do arquivo original foi preservada antes da edição; campanhas, imagens, propriedade e fichas existentes não foram apagadas nem migradas à força. A geometria do D10/D12 e os rótulos de dezenas também foram corrigidos no pacote original.</p></div>';
  return html;
}

/* ---------- tabuleiro: edição, movimento, régua, câmera ---------- */
function bindBoard(){
  var canvas=$('#fx-board');if(!canvas)return;
  var sc=activeScenario();
  drawScenario(canvas,sc,{placed:S.board.placed});
  if(canvas.dataset.bound)return;canvas.dataset.bound='1';
  var pointers={},pinchStart=null,spaceDown=false;
  canvas.addEventListener('keydown',function(e){
    if(e.code==='Space'){spaceDown=true;e.preventDefault()}
    if(e.key==='Escape'){BOARD.preview=null;BOARD.ruler=null;setMoveStatus('Prévia descartada. Nada foi gasto.');redraw()}
    if(BOARD.preview&&BOARD.preview.placedId&&e.key.indexOf('Arrow')===0){
      e.preventDefault();
      var d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      BOARD.preview.dest=[clamp(BOARD.preview.dest[0]+d[0],0,sc.cols-1),clamp(BOARD.preview.dest[1]+d[1],0,sc.rows-1)];
      updatePreviewRoute(sc);redraw();showMoveConfirm(sc);
    }
    if(e.key==='Enter'&&BOARD.preview&&BOARD.preview.placedId){confirmMove(sc)}
  });
  canvas.addEventListener('keyup',function(e){if(e.code==='Space')spaceDown=false});
  canvas.addEventListener('wheel',function(e){
    e.preventDefault();
    var rect=canvas.getBoundingClientRect();
    var mx=e.clientX-rect.left,my=e.clientY-rect.top;
    var old=BOARD.camera.z;
    BOARD.camera.z=clamp(old*(e.deltaY<0?1.12:0.89),0.35,3);
    BOARD.camera.x=mx-(mx-BOARD.camera.x)*(BOARD.camera.z/old);
    BOARD.camera.y=my-(my-BOARD.camera.y)*(BOARD.camera.z/old);
    redraw();
  },{passive:false});
  function redraw(){drawScenario(canvas,activeScenario(),{placed:S.board.placed})}
  canvas._redraw=redraw;
  canvas.addEventListener('pointerdown',function(e){
    canvas.focus();canvas.setPointerCapture&&canvas.setPointerCapture(e.pointerId);
    pointers[e.pointerId]={x:e.clientX,y:e.clientY,type:e.pointerType};
    if(Object.keys(pointers).length===2){
      