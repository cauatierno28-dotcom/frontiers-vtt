/* ---------- painéis do núcleo: Combate, Fichas, Cenas, Chat, Mais ---------- */
/* Frente 12 — iniciativa só pelo registro oficial de rolagem
   (rollFromApp, a mesma porta da bandeja/preparação). Nada de
   sorteio local: cada entrada carrega o id do registro oficial,
   o mesmo que aparece no histórico/fila da bandeja. */
/*PURE-BEGIN*/
function fxInitiativeEntries(tokens,faces,rollId,makeId){
  return (tokens||[]).map(function(t,i){
    return{id:makeId?makeId():('ini-'+t.id),tokenId:t.id,name:t.name,
      value:Number(faces&&faces[i])||1,rollId:rollId||''};
  });
}
function fxInitiativeChunks(tokens,size){
  var out=[],list=tokens||[],n=Math.max(1,size||32);
  for(var i=0;i<list.length;i+=n)out.push(list.slice(i,i+n));
  return out;
}
function fxSortInitiative(ini){
  var current=ini.entries[ini.turn];
  ini.entries.sort(function(a,b){return b.value-a.value});
  if(current){
    var i=ini.entries.indexOf(current);
    if(i>=0)ini.turn=i;
  }
  return ini;
}
/*PURE-END*/
var CORE_INI_ROLLING=false;
function coreRollInitiative(tokens,sceneName){
  if(typeof rollFromApp!=='function'){
    return Promise.reject(new Error('Registro oficial de dados indisponível agora.'));
  }
  var chunks=fxInitiativeChunks(tokens,32);
  var entries=[];
  var chain=Promise.resolve();
  chunks.forEach(function(chunk){
    chain=chain.then(function(){
      return rollFromApp(chunk.length+'d20',
        {reason:'Iniciativa'+(sceneName?' · '+sceneName:''),origin:'iniciativa'})
        .then(function(res){
          entries=entries.concat(fxInitiativeEntries(chunk,res.faces,res.id,
            function(){return coreUid('ini')}));
        });
    });
  });
  return chain.then(function(){return entries});
}
function corePanelHtml(panel){
  if(panel==='Combate')return corePanelCombate();
  if(panel==='Fichas')return corePanelFichas();
  if(panel==='Cenas')return corePanelCenas();
  if(panel==='Chat')return corePanelChat();
  return corePanelMais();
}
function corePanelCombate(){
  var st=CORE.campaign.state,sc=coreSceneNow(),gm=coreIsGm();
  var ini=st.initiative;
  var entries=ini.entries.slice().sort(function(a,b){return b.value-a.value});
  return '<h2>Combate</h2><p class="fx-muted">Rodada '+ini.round+' · '+(ini.active?'combate ativo':'fora de combate')+
    (ini.rollId?' · registro oficial '+esc(ini.rollId):'')+'</p>'+
    (entries.length?entries.map(function(en,i){
      var t=sc?sc.tokens.filter(function(x){return x.id===en.tokenId})[0]:null;
      return '<div class="core-table-row'+(ini.active&&ini.turn===i?' core-turn':'')+'"><span>'+
        (ini.active&&ini.turn===i?'▶ ':'')+'<strong>'+esc(en.name)+'</strong> · iniciativa '+en.value+
        (en.rollId?' <span class="fx-muted">('+esc(en.rollId)+')</span>':'')+
        (t&&t.maxHp>0?' · '+t.hp+'/'+t.maxHp+' PV':'')+'</span>'+
        (gm?'<span class="core-row"><button class="fx-btn small" data-core-ini="dmg" data-id="'+esc(en.tokenId)+'">Dano</button>'+
        '<button class="fx-btn small" data-core-ini="remove" data-id="'+esc(en.id)+'">Sair</button></span>':'')+'</div>';
    }).join(''):'<p class="fx-muted">Ninguém na iniciativa ainda.</p>')+
    (gm?'<div class="core-row"><button class="fx-btn primary" data-core-ini="roll-all"'+(CORE_INI_ROLLING?' disabled':'')+'>'+(CORE_INI_ROLLING?'Rolando no registro oficial…':'Rolar iniciativa de todos (oficial)')+'</button>'+
      '<button class="fx-btn" data-core-ini="next">Próximo turno</button>'+
      '<button class="fx-btn" data-core-ini="end">Encerrar combate</button></div>'+
      '<label class="fx-field">Adicionar peça<select id="core-ini-token">'+
      (sc?sc.tokens.map(function(t){return '<option value="'+esc(t.id)+'">'+esc(t.name)+'</option>'}).join(''):'')+
      '</select></label><button class="fx-btn small" data-core-ini="add"'+(CORE_INI_ROLLING?' disabled':'')+'>Adicionar à iniciativa (rola 1d20 oficial)</button>':
      '<p class="fx-muted">O mestre conduz a iniciativa; sua vez aparece destacada.</p>');
}
function corePanelFichas(){
  var sc=coreSceneNow(),gm=coreIsGm();
  var tokens=sc?sc.tokens.filter(function(t){return gm||!t.hidden}):[];
  var selected=tokens.filter(function(t){return t.id===CORE.selectedTokenId})[0]||null;
  var head='<h2>Fichas</h2>'+
    '<p class="fx-muted">Aqui fica a <strong>ficha da peça</strong> (compartilhada com a mesa: nome, PV, classe e atributos). '+
    'A sua <strong>ficha pessoal</strong> livre, com barrinhas, símbolos e o +, fica em Minha mesa e é só sua até você compartilhar um bloco — uma não apaga a outra.</p>'+
    (selected?'<div class="fx-card"><strong>Peça selecionada: '+esc(selected.name)+'</strong>'+
      '<p class="fx-muted">Compartilhado com a mesa: posição, PV'+(selected.maxHp>0?' ('+selected.hp+'/'+selected.maxHp+')':'')+
      ', condições e a ficha da peça abaixo. Privado: sua ficha pessoal de Minha mesa'+
      (selected.notes&&(gm||selected.ownerId===ME.playerId)?' e as notas desta peça':'')+'.</p>'+
      '<button class="fx-btn small" data-core-sheet="minha-mesa">Abrir minha ficha pessoal</button></div>'
      :'<p class="fx-muted">Toque numa peça do tabuleiro para ligar a ficha pessoal a ela aqui.</p>');
  return head+(tokens.length?tokens.map(function(t){
    var sh=t.sheet||coreSheet({});
    var mine=t.ownerId===ME.playerId,editable=gm||mine;
    return '<article class="fx-card"><h3>'+esc(t.name)+'</h3>'+
      '<p class="fx-muted">'+esc(sh.className||t.kind||'')+' · nível '+(sh.level||1)+
      (t.maxHp>0?' · '+t.hp+'/'+t.maxHp+' PV':'')+(mine?' · sua peça':'')+
      ' · ficha da peça compartilhada'+(t.id===CORE.selectedTokenId?' · selecionada no tabuleiro':'')+'</p>'+
      '<div class="core-attrs">'+['for','des','con','int','sab','car'].map(function(k){
        return '<span>'+k.toUpperCase()+' <strong>'+(sh.attrs[k]||10)+'</strong></span>';
      }).join('')+'</div>'+
      (editable?'<div class="core-row"><button class="fx-btn small" data-core-sheet="edit" data-id="'+esc(t.id)+'">Editar ficha</button>'+
        '<button class="fx-btn small" data-core-sheet="roll-attr" data-id="'+esc(t.id)+'">Rolar atributo</button></div>':'')+
      (!gm&&t.claimable&&!t.ownerId?'<button class="fx-btn small primary" data-core-sheet="claim" data-id="'+esc(t.id)+'">É meu personagem</button>':'')+
      '</article>';
  }).join(''):'<p class="fx-muted">Nenhuma peça nesta cena.</p>')+
  '<p class="fx-muted">Barrinhas, símbolos e atributos com dado ficam em Minha mesa, no trilho.</p>';
}
function corePanelCenas(){
  var st=CORE.campaign.state,gm=coreIsGm();
  var scenes=gm?st.scenes:st.scenes.filter(function(s){return s.id===st.frontiers.liveSceneId});
  var liveScene=st.scenes.filter(function(s){return s.id===st.frontiers.liveSceneId})[0];
  var editingScene=st.scenes.filter(function(s){return s.id===st.activeSceneId})[0];
  var head='<h2>Cenas</h2>'+(gm?
    '<p class="fx-muted"><strong>Rascunho (editando):</strong> '+esc(editingScene?editingScene.name:'—')+
    ' · <strong>Ao vivo / prévia do jogador:</strong> '+esc(liveScene?liveScene.name:'—')+
    (editingScene&&liveScene&&editingScene.id!==liveScene.id
      ?'. Os jogadores veem só a cena ao vivo; o rascunho não vaza até você mostrar.'
      :'. Você está editando a própria cena ao vivo: mudanças valem para a mesa.')+'</p>'
    :'<p class="fx-muted">Você vê a cena ao vivo: '+esc(liveScene?liveScene.name:'—')+'.</p>');
  return head+scenes.map(function(sc){
    var live=st.frontiers.liveSceneId===sc.id,active=st.activeSceneId===sc.id;
    var hiddenCount=sc.tokens.filter(function(t){return t.hidden}).length;
    return '<div class="core-table-row"><span><strong>'+esc(sc.name)+'</strong>'+
      (live?' · ao vivo (prévia do jogador)':' · rascunho')+(active&&gm?' · editando':'')+(sc.secret?' · secreta':'')+
      '<span class="fx-muted"> · '+sc.cols+'×'+sc.rows+' · '+sc.tokens.length+' peças'+
      (gm&&hiddenCount?' · '+hiddenCount+' oculta(s) não aparecem para jogadores':'')+'</span></span>'+
      (gm?'<span class="core-row"><button class="fx-btn small" data-core-scene="edit" data-id="'+esc(sc.id)+'">Editar rascunho</button>'+
      (live?'':'<button class="fx-btn small primary" data-core-scene="live" data-id="'+esc(sc.id)+'">Mostrar “'+esc(sc.name)+'” à mesa'+(hiddenCount?' ('+hiddenCount+' oculta(s) ficam escondidas)':'')+'</button>')+
      '<button class="fx-btn small" data-core-scene="secret" data-id="'+esc(sc.id)+'">'+(sc.secret?'Revelar':'Ocultar')+'</button>'+
      '<button class="fx-btn small danger" data-core-scene="delete" data-id="'+esc(sc.id)+'">Apagar</button></span>':'')+
      '</div>';
  }).join('')+
  (gm?'<label class="fx-field">Nome da nova cena<input id="core-scene-name" value="Nova cena"></label>'+
    '<button class="fx-btn primary" data-core-scene="create">Criar cena</button>'+
    '<h3>Cena em edição</h3>'+
    '<label class="fx-field">Mapa (imagem)<input type="file" accept="image/*" data-core-file="map"></label>'+
    '<div class="core-row"><label class="fx-field">Colunas<input type="number" id="core-scene-cols" value="'+(coreSceneNow()?coreSceneNow().cols:16)+'" min="2" max="80"></label>'+
    '<label class="fx-field">Linhas<input type="number" id="core-scene-rows" value="'+(coreSceneNow()?coreSceneNow().rows:10)+'" min="2" max="80"></label></div>'+
    '<button class="fx-btn small" data-core-scene="resize">Aplicar grade</button>'+
    '<p class="fx-muted">Para preparar a próxima sala sem spoiler, oculte o tabuleiro inteiro no trilho, troque a cena e mostre de uma vez.</p>':
    '<p class="fx-muted">Você vê a cena ao vivo. O mestre troca quando a história anda.</p>');
}
function corePanelChat(){
  var st=CORE.campaign.state;
  var msgs=st.log.slice(-80);
  return '<h2>Chat</h2><div class="core-chat">'+
    (msgs.length?msgs.map(function(m){
      return '<p><strong>'+esc(m.author||'Mesa')+'</strong> '+
        (m.visibility==='mestre'?'<span class="fx-pill warn">só mestre</span> ':'')+esc(m.text||'')+'</p>';
    }).join(''):'<p class="fx-muted">Nenhuma mensagem ainda.</p>')+'</div>'+
    '<label class="fx-field">Mensagem<input id="core-chat-text" placeholder="Mensagem para a mesa…" maxlength="500"></label>'+
    '<div class="core-row"><button class="fx-btn primary" data-core-chat="send">Enviar</button>'+
    '<button class="fx-btn" data-core-chat="gm">Só para o mestre</button></div>';
}
function corePanelMais(){
  var camp=CORE.campaign,st=camp.state,gm=coreIsGm();
  var presence=typeof presenceList==='function'?presenceList():[];
  return '<h2>Mais</h2>'+
    '<h3>Quadro do mestre</h3>'+
    (st.boardCards.length?st.boardCards.filter(function(c){return gm||c.revealed!==false}).map(function(c){
      return '<article class="fx-card"><strong>'+esc(c.title)+'</strong><p>'+esc(c.text||'')+'</p>'+
        (gm?'<button class="fx-btn small" data-core-board-card="toggle" data-id="'+esc(c.id)+'">'+
          (c.revealed===false?'Revelar já':'Esconder')+'</button>':'')+'</article>';
    }).join(''):'<p class="fx-muted">O mestre ainda não colocou nada no quadro.</p>')+
    (gm?'<label class="fx-field">Título do cartão<input id="core-card-title"></label>'+
      '<label class="fx-field">Texto<input id="core-card-text"></label>'+
      '<button class="fx-btn small primary" data-core-board-card="add">Adicionar ao quadro</button>':'')+
    '<h3>Missões</h3>'+
    (st.quests.length?st.quests.map(function(q){
      return '<label class="core-quest"><input type="checkbox" data-core-quest="'+esc(q.id)+'" '+(q.done?'checked':'')+(gm?'':' disabled')+'> '+esc(q.title)+'</label>';
    }).join(''):'<p class="fx-muted">Nenhuma missão registrada.</p>')+
    '<h3>Presença</h3><p class="fx-muted">'+
      (presence.length?presence.map(function(p){return esc(p.name)+' ('+esc(p.role||'jogador')+')'}).join(' · '):'Só você por enquanto.')+'</p>'+
    (gm?'<h3>Convidar</h3><p class="fx-muted">Toque em <b>Copiar link de convite</b> no topo e mande no grupo: quem abrir entra com o nome, sem conta. Código da sala: <b>'+esc(camp.code)+'</b>.</p>':'')+
    (gm&&typeof publicGmHtml==='function'?publicGmHtml():'')+
    '<h3>Relógio do mundo</h3><p>Dia '+st.worldClock.day+' · '+
      String(st.worldClock.hour).padStart(2,'0')+':'+String(st.worldClock.minute).padStart(2,'0')+
      (gm?' <button class="fx-btn small" data-core-clock="advance">+1 hora</button>':'')+'</p>'+
    '<h3>Campanha</h3><div class="core-row">'+
    '<button class="fx-btn small" data-core-more="save">Salvar agora</button>'+
    (gm?'<button class="fx-btn small" data-core-more="export-private">Backup privado do mestre</button>'+
        '<button class="fx-btn small" data-core-more="export-players">Exportar para jogadores</button>':'')+
    '<button class="fx-btn small" data-core-more="leave">Voltar à tela inicial</button></div>'+
    '<p class="fx-muted" id="core-save-state"></p>';
}
document.addEventListener('click',function(e){
  if(!CORE.campaign)return;
  var st=CORE.campaign.state,sc=coreSceneNow(),gm=coreIsGm();
  var iniBtn=e.target.closest&&e.target.closest('[data-core-ini]');
  if(iniBtn&&gm){
    var act=iniBtn.dataset.coreIni,ini=st.initiative;
    if(act==='roll-all'&&sc){
      if(CORE_INI_ROLLING)return;
      var combatants=sc.tokens.filter(function(t){return t.kind!=='objeto'});
      if(!combatants.length){toast('Nenhuma peça de combate nesta cena.');return}
      CORE_INI_ROLLING=true;coreRender();
      coreRollInitiative(combatants,sc.name).then(function(entries){
        CORE_INI_ROLLING=false;
        ini.entries=entries;ini.turn=0;ini.round=1;ini.active=true;
        ini.rollId=entries.length?entries[0].rollId:'';
        fxSortInitiative(ini);ini.turn=0;
        coreChanged();coreRender();
        toast('Iniciativa oficial registrada ('+ini.rollId+') — mesmo registro do histórico da bandeja.');
      }).catch(function(e){
        CORE_INI_ROLLING=false;coreRender();
        toast('Iniciativa não rolou: '+((e&&e.message)||'registro oficial indisponível')+' A fila anterior ficou como estava.');
      });
      return;
    }else if(act==='next'){
      ini.turn++;if(ini.turn>=ini.entries.length){ini.turn=0;ini.round++}
    }else if(act==='end'){ini.active=false;ini.entries=[];ini.turn=0;ini.round=1}
    else if(act==='add'&&sc){
      if(CORE_INI_ROLLING)return;
      var sel=document.getElementById('core-ini-token');
      var t=sc.tokens.filter(function(x){return x.id===(sel&&sel.value)})[0];
      if(!t)return;
      if(ini.entries.some(function(en){return en.tokenId===t.id})){
        toast(t.name+' já está na iniciativa.');return;
      }
      CORE_INI_ROLLING=true;coreRender();
      coreRollInitiative([t],sc.name).then(function(entries){
        CORE_INI_ROLLING=false;
        ini.entries=ini.entries.concat(entries);
        ini.active=true;
        fxSortInitiative(ini);
        coreChanged();coreRender();
        toast(t.name+' entrou com iniciativa '+entries[0].value+' (registro '+entries[0].rollId+').');
      }).catch(function(e){
        CORE_INI_ROLLING=false;coreRender();
        toast('Iniciativa não rolou: '+((e&&e.message)||'registro oficial indisponível'));
      });
      return;
    }else if(act==='remove'){
      ini.entries=ini.entries.filter(function(en){return en.id!==iniBtn.dataset.id});
    }else if(act==='dmg'&&sc){
      var tk=sc.tokens.filter(function(x){return x.id===iniBtn.dataset.id})[0];
      if(tk){tk.hp=Math.max(0,tk.hp-1);toast(tk.name+': '+tk.hp+'/'+tk.maxHp+' PV')}
    }
    coreChanged();coreRender();return;
  }
  var sheetBtn=e.target.closest&&e.target.closest('[data-core-sheet]');
  if(sheetBtn&&sheetBtn.dataset.coreSheet==='minha-mesa'){
    if(typeof openSheet==='function')openSheet('minha-mesa');
    return;
  }
  if(sheetBtn&&sc){
    var tok=sc.tokens.filter(function(x){return x.id===sheetBtn.dataset.id})[0];
    if(!tok)return;
    if(sheetBtn.dataset.coreSheet==='claim'){coreSendAction({type:'claim',tokenId:tok.id});toast('Personagem reivindicado.')}
    else if(sheetBtn.dataset.coreSheet==='roll-attr'){
      if(typeof openTray==='function')openTray();
      toast('Escolha o dado na bandeja oficial para rolar por '+tok.name+'.');
    }else if(sheetBtn.dataset.coreSheet==='edit'){
      var name=prompt('Nome do personagem',tok.name);if(name)tok.name=name.slice(0,60);
      var cls=prompt('Classe / profissão',(tok.sheet&&tok.sheet.className)||'');
      tok.sheet=coreSheet(tok.sheet||{});if(cls!==null)tok.sheet.className=cls.slice(0,60);
      var hp=prompt('PV atual / máximo (ex.: 30/40)',tok.hp+'/'+tok.maxHp);
      if(hp){var parts=hp.split('/');tok.hp=Math.max(0,Number(parts[0])||0);tok.maxHp=Math.max(0,Number(parts[1])||tok.maxHp)}
      if(gm)coreChanged();else coreSendAction({type:'sheet',tokenId:tok.id,name:tok.name,sheet:tok.sheet,hp:tok.hp,maxHp:tok.maxHp});
      coreRender();
    }
    return;
  }
  var sceneBtn=e.target.closest&&e.target.closest('[data-core-scene]');
  if(sceneBtn&&gm){
    var a=sceneBtn.dataset.coreScene,id=sceneBtn.dataset.id;
    var target=st.scenes.filter(function(s){return s.id===id})[0];
    if(a==='create'){
      var ns=coreScene({name:(document.getElementById('core-scene-name').value||'Nova cena').slice(0,60),
        mapUrl:'assets/art/map-masmorra.webp',cols:16,rows:10});
      st.scenes.push(ns);st.activeSceneId=ns.id;
    }else if(a==='edit'&&target)st.activeSceneId=id;
    else if(a==='live'&&target){
      st.activeSceneId=id;st.frontiers.liveSceneId=id;
      if(typeof fxReconcilePlaced==='function')fxReconcilePlaced();
      var hiddenNow=target.tokens.filter(function(t){return t.hidden}).length;
      toast('Cena ao vivo: “'+target.name+'” para toda a mesa'+(hiddenNow?' — '+hiddenNow+' peça(s) oculta(s) continuam escondidas.':'.'));
    }
    else if(a==='secret'&&target)target.secret=!target.secret;
    else if(a==='delete'&&target&&st.scenes.length>1){
      st.scenes=st.scenes.filter(function(s){return s.id!==id});
      if(st.activeSceneId===id)st.activeSceneId=st.scenes[0].id;
      if(st.frontiers.liveSceneId===id)st.frontiers.liveSceneId=st.scenes[0].id;
    }else if(a==='resize'&&sc){
      sc.cols=Math.max(2,Math.min(80,Number(document.getElementById('core-scene-cols').value)||sc.cols));
      sc.rows=Math.max(2,Math.min(80,Number(document.getElementById('core-scene-rows').value)||sc.rows));
    }
    coreChanged();coreRender();return;
  }
  var chatBtn=e.target.closest&&e.target.closest('[data-core-chat]');
  if(chatBtn){
    var input=document.getElementById('core-chat-text');
    var text=(input&&input.value||'').trim().slice(0,500);
    if(!text)return;
    var msg={id:coreUid('msg'),kind:'chat',author:ME.name,authorId:ME.playerId,at:Date.now(),
      text:text,visibility:chatBtn.dataset.coreChat==='gm'?'mestre':'publica'};
    st.log.push(msg);
    if(gm)coreChanged();else coreSendAction({type:'chat',message:msg});
    coreRender();return;
  }
  var cardBtn=e.target.closest&&e.target.closest('[data-core-board-card]');
  if(cardBtn&&gm){
    if(cardBtn.dataset.coreBoardCard==='add'){
      st.boardCards.push({id:coreUid('cartao'),
        title:(document.getElementById('core-card-title').value||'Aviso').slice(0,80),
        text:(document.getElementById('core-card-text').value||'').slice(0,1000),revealed:true});
    }else{
      var card=st.boardCards.filter(function(c){return c.id===cardBtn.dataset.id})[0];
      if(card)card.revealed=card.revealed===false;
    }
    coreChanged();coreRender();return;
  }
  var clockBtn=e.target.closest&&e.target.closest('[data-core-clock]');
  if(clockBtn&&gm){
    st.worldClock.hour++;if(st.worldClock.hour>=24){st.worldClock.hour=0;st.worldClock.day++}
    coreChanged();coreRender();return;
  }
  var moreBtn=e.target.closest&&e.target.closest('[data-core-more]');
  if(moreBtn){
    var m=moreBtn.dataset.coreMore;
    if(m==='save'){corePersist();if(gm&&typeof cloudPushState==='function')cloudPushState();toast('Campanha salva.');coreRender()}
    else if(m==='export-private')coreExport(CORE.campaign,false);
    else if(m==='export-players')coreExport(CORE.campaign,true);
    else if(m==='leave')coreLeaveTable();
  }
});
document.addEventListener('change',function(e){
  if(!CORE.campaign)return;
  var st=CORE.campaign.state,gm=coreIsGm();
  if(e.target.dataset&&e.target.dataset.coreQuest&&gm){
    var q=st.quests.filter(function(x){return x.id===e.target.dataset.coreQuest})[0];
    if(q){q.done=e.target.checked;coreChanged()}
  }
  if(e.target.dataset&&e.target.dataset.coreFile==='map'&&gm){
    var file=e.target.files&&e.target.files[0];var sc=coreSceneNow();
    if(!file||!sc)return;
    var reader=new FileReader();
    reader.onload=function(){sc.mapUrl=String(reader.result);coreChanged();coreRender();toast('Mapa da cena atualizado.')};
    reader.readAsDataURL(file);
  }
});
