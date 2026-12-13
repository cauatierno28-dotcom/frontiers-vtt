/* ---------- tabuleiro (núcleo próprio): mapa, grade, tokens ---------- */
function coreTokenImage(t){
  if(t.image)return t.image;
  if(t.icon&&t.icon.indexOf('portrait:')===0)return 'assets/art/retrato-'+t.icon.slice(9)+'.webp';
  return '';
}
function coreCanMove(t){
  if(coreIsGm())return true;
  if(CORE.guest&&curtainActive())return false;
  return t.ownerId===ME.playerId||(t.claimable&&!t.ownerId);
}
function coreBoardHtml(){
  var camp=CORE.campaign,st=camp.state,sc=coreSceneNow();
  var gm=coreIsGm();
  var tokens=sc?sc.tokens.filter(function(t){return gm||!t.hidden}):[];
  var cell=100/Math.max(sc?sc.cols:16,1);
  var rows=sc?sc.rows:10,cols=sc?sc.cols:16;
  var boardH=rows/cols*100;
  var gridBg='background-size:'+(100/cols)+'% '+(100/rows)+'%;'+
    'background-image:linear-gradient(to right,rgba(242,234,216,'+(sc?sc.gridOpacity:0.3)+') 1px,transparent 1px),'+
    'linear-gradient(to bottom,rgba(242,234,216,'+(sc?sc.gridOpacity:0.3)+') 1px,transparent 1px)';
  var fog='';
  if(sc&&sc.fogEnabled){
    fog='<div class="core-fog" aria-hidden="true">'+(sc.fogShapes||[]).map(function(f){
      return '<span style="left:'+(f.x/cols*100)+'%;top:'+(f.y/rows*100)+'%;width:'+((f.x2-f.x)/cols*100)+'%;height:'+((f.y2-f.y)/rows*100)+'%"></span>';
    }).join('')+'</div>';
  }
  var drawings=sc?(sc.drawings||[]).map(function(d){
    if(d.kind!=='rect')return '';
    return '<span class="core-draw" style="left:'+(d.x/cols*100)+'%;top:'+(d.y/rows*100)+'%;width:'+((d.x2-d.x)/cols*100)+'%;height:'+((d.y2-d.y)/rows*100)+'%;border-color:'+esc(d.color||'#e8b64c')+';background:'+(d.filled?esc(d.color||'#e8b64c')+'33':'transparent')+'"></span>';
  }).join(''):'';
  /* Frente 14: cabeçalho enxuto — nome/código são informação,
     as ações são só símbolos com tooltip (mouse/foco/toque) */
  return '<div class="core-table">'+
    '<header class="core-top"><div class="core-top-info"><strong>'+esc(camp.name)+'</strong>'+
    '<span class="fx-muted"> · '+(gm?'você é o mestre':'jogador')+' · código '+esc(gm?camp.code:CORE.guestCode)+'</span>'+
    '<div class="fx-muted" id="core-save-state"></div></div>'+
    '<div class="core-row core-top-actions">'+
    (gm?'<button type="button" class="fx-icon-btn core-icon-btn" data-core-board="copy-code" aria-label="Copiar link de convite — copia o link da sala para mandar no grupo"'+fxTipAttrs('Copiar link de convite','Quem abrir entra com o nome, sem conta')+'>'+fxIcon('convite')+'</button>':'')+
    '<button type="button" class="fx-icon-btn core-icon-btn primary" id="core-save-btn" data-core-board="save" aria-label="Salvar a campanha agora"'+fxTipAttrs('Salvar')+'>'+fxIcon('salvar')+'</button>'+
    '<button type="button" class="fx-icon-btn core-icon-btn" data-core-board="leave" aria-label="Sair da mesa"'+fxTipAttrs('Sair da mesa')+'>'+fxIcon('sair')+'</button>'+
    '<button type="button" class="fx-icon-btn core-icon-btn fx-help-top" data-act="fx-help" aria-label="Ajuda rápida: onde fica cada coisa"'+fxTipAttrs('Ajuda rápida','Onde fica cada coisa')+'>'+fxIcon('ajuda')+'</button></div></header>'+
    '<nav class="core-panels-nav" aria-label="Painéis da mesa">'+
    [['Combate','combate'],['Fichas','fichas'],['Cenas','cenas'],['Chat','chat'],['Mais','quadro']].map(function(pair){
      var label=pair[0],open=CORE.panel===label;
      return '<button type="button" data-core-panel="'+label+'" aria-label="'+(open?'Fechar ':'Abrir ')+label+
        '" aria-pressed="'+open+'" class="fx-icon-btn'+(open?' active':'')+'"'+fxTipAttrs(label)+'>'+fxIcon(pair[1])+'</button>';
    }).join('')+'</nav>'+
    '<div class="core-stage"><div class="core-viewport" id="core-viewport">'+
    '<div class="core-board" id="core-board" style="aspect-ratio:'+cols+'/'+rows+';transform:translate('+CORE.cam.x+'px,'+CORE.cam.y+'px) scale('+CORE.cam.z+')">'+
    (sc&&sc.mapUrl?'<img class="core-map" src="'+esc(sc.mapUrl)+'" alt="Mapa da cena atual" draggable="false">':
      '<div class="core-map core-map-empty">'+esc(sc?sc.name:'Sem cena')+'</div>')+
    '<div class="core-grid" style="'+gridBg+'"></div>'+drawings+fog+
    tokens.map(function(t){
      var img=coreTokenImage(t);
      var pct=t.maxHp>0?Math.max(0,Math.min(100,t.hp/t.maxHp*100)):0;
      return '<button type="button" class="core-token'+(CORE.selectedTokenId===t.id?' selected':'')+(t.hidden?' hidden-token':'')+'" '+
        'data-token="'+esc(t.id)+'" aria-label="'+esc(t.name)+'" '+
        'style="left:'+(t.x/cols*100)+'%;top:'+(t.y/rows*100)+'%;width:'+(cell*(t.size||1))+'%;--ring:'+esc(t.color||'#b87333')+'">'+
        (img?'<img src="'+esc(img)+'" alt="" draggable="false">':'<span class="core-token-letter">'+esc((t.name||'?').slice(0,1))+'</span>')+
        '<span class="core-token-name">'+esc(t.name)+'</span>'+
        (t.maxHp>0?'<span class="core-token-hp"><i style="width:'+pct+'%"></i></span>':'')+
        (t.conditions&&t.conditions.length?'<span class="core-token-cond">'+esc(t.conditions.join(', '))+'</span>':'')+
        '</button>';
    }).join('')+
    '<div class="core-pings" id="core-pings"></div>'+
    '</div></div>'+
    /* Frente 14: ferramentas flutuam sobre o mapa, só símbolos */
    '<div class="core-tools" role="toolbar" aria-label="Ferramentas do tabuleiro">'+
    '<button type="button" class="fx-icon-btn" data-core-board="zoom-in" aria-label="Aumentar zoom"'+fxTipAttrs('Aumentar zoom')+'><span aria-hidden="true">+</span></button>'+
    '<button type="button" class="fx-icon-btn" data-core-board="zoom-reset" aria-label="Enquadrar o mapa inteiro"'+fxTipAttrs('Enquadrar','O mapa inteiro na tela')+'>'+fxIcon('enquadrar')+'</button>'+
    '<button type="button" class="fx-icon-btn" data-core-board="zoom-out" aria-label="Diminuir zoom"'+fxTipAttrs('Diminuir zoom')+'><span aria-hidden="true">−</span></button>'+
    (gm?'<span class="core-tools-sep" aria-hidden="true"></span>'+
        '<button type="button" class="fx-icon-btn" data-core-board="add-token" aria-label="Novo token na cena"'+fxTipAttrs('Novo token','Uma peça nova no meio da cena')+'>'+fxIcon('novoToken')+'</button>'+
        '<button type="button" class="fx-icon-btn'+(sc&&sc.fogEnabled?' on':'')+'" data-core-board="fog" aria-label="Névoa da cena: '+(sc&&sc.fogEnabled?'ligada, tocar para desligar':'desligada, tocar para ligar')+'" aria-pressed="'+!!(sc&&sc.fogEnabled)+'"'+fxTipAttrs('Névoa',sc&&sc.fogEnabled?'Ligada — tocar desliga':'Desligada — tocar liga')+'>'+fxIcon('nevoa')+'</button>':'')+
    '</div>'+
    '<div class="core-scene-note fx-muted">'+esc(sc?sc.name:'')+
    (sc&&gm?(st.frontiers.liveSceneId===sc.id?' · ao vivo para os jogadores'
      :' · rascunho — jogadores seguem em “'+esc((st.scenes.filter(function(s){return s.id===st.frontiers.liveSceneId})[0]||{}).name||'')+'”'):'')+
    (sc&&gm&&sc.tokens.some(function(t){return t.hidden})?' · '+sc.tokens.filter(function(t){return t.hidden}).length+' peça(s) oculta(s)':'')+
    (CORE.waiting?' · entrando… se demorar, confira o código e se o mestre já abriu a mesa':'')+'</div>'+
    coreSelectedHtml()+
    '</div>'+
    (CORE.panel?'<aside class="core-drawer" aria-label="Painel '+esc(CORE.panel)+'">'+corePanelHtml(CORE.panel)+'</aside>':'')+
    '</div>';
}
function coreSelectedToken(){
  var sc=coreSceneNow();if(!sc)return null;
  return sc.tokens.filter(function(t){return t.id===CORE.selectedTokenId})[0]||null;
}
function coreSelectedHtml(){
  var t=coreSelectedToken();if(!t)return '';
  var gm=coreIsGm(),mine=t.ownerId===ME.playerId;
  return '<div class="core-selected fx-card"><strong>'+esc(t.name)+'</strong>'+
    '<span class="fx-muted"> '+esc(t.kind||'')+(t.maxHp>0?' · '+t.hp+'/'+t.maxHp+' PV':'')+
    (t.conditions&&t.conditions.length?' · '+esc(t.conditions.join(', ')):'')+'</span>'+
    '<div class="core-row core-selected-actions">'+
    ((gm||mine)&&t.maxHp>0?'<button type="button" class="fx-icon-btn core-icon-btn core-hp-btn" data-core-token="hp-1" aria-label="Tirar 1 PV de '+esc(t.name)+'"'+fxTipAttrs('Tirar 1 PV')+'><span aria-hidden="true">−1</span></button>'+
      '<button type="button" class="fx-icon-btn core-icon-btn core-hp-btn" data-core-token="hp+1" aria-label="Curar 1 PV de '+esc(t.name)+'"'+fxTipAttrs('Curar 1 PV')+'><span aria-hidden="true">+1</span></button>':'')+
    (!gm&&t.claimable&&!t.ownerId?'<button type="button" class="fx-icon-btn core-icon-btn primary" data-core-token="claim" aria-label="É meu personagem: reivindicar '+esc(t.name)+'"'+fxTipAttrs('É meu personagem','Reivindicar esta peça')+'>'+fxIcon('reivindicar')+'</button>':'')+
    (gm?'<button type="button" class="fx-icon-btn core-icon-btn" data-core-token="hide" aria-label="'+(t.hidden?'Revelar':'Ocultar')+' a peça '+esc(t.name)+(t.hidden?' para os jogadores':' dos jogadores')+'" aria-pressed="'+!!t.hidden+'"'+fxTipAttrs(t.hidden?'Revelar peça':'Ocultar peça',t.hidden?'Os jogadores voltam a ver':'Some da tela dos jogadores')+'>'+fxIcon(t.hidden?'olho':'olhoCortado')+'</button>'+
        '<button type="button" class="fx-icon-btn core-icon-btn danger" data-core-token="delete" aria-label="Apagar o token '+esc(t.name)+'"'+fxTipAttrs('Apagar token')+'>'+fxIcon('apagar')+'</button>':'')+
    '<button type="button" class="fx-icon-btn core-icon-btn" data-core-token="close" aria-label="Fechar a peça selecionada"'+fxTipAttrs('Fechar')+'>'+fxIcon('fechar')+'</button></div>'+
    (t.notes&&(gm||mine)?'<p class="fx-muted">'+esc(t.notes)+'</p>':'')+
    '<p class="fx-muted">Ficha da peça: em Mais → Fichas das peças. Sua ficha pessoal é o símbolo de ficha no trilho, só sua.</p></div>';
}
function coreBindBoard(){
  coreRenderSaveBits();
  var board=document.getElementById('core-board');
  if(!board)return;
  board.querySelectorAll('.core-token').forEach(function(el){
    el.addEventListener('pointerdown',function(e){
      var sc=coreSceneNow();if(!sc)return;
      var t=sc.tokens.filter(function(x){return x.id===el.dataset.token})[0];
      if(!t)return;
      CORE.selectedTokenId=t.id;
      if(!coreCanMove(t)||t.locked){coreRender();return}
      e.preventDefault();
      var rect=board.getBoundingClientRect();
      var startX=e.clientX,startY=e.clientY,origX=t.x,origY=t.y,moved=false;
      function move(ev){
        var dx=(ev.clientX-startX)/rect.width*sc.cols;
        var dy=(ev.clientY-startY)/rect.height*sc.rows;
        if(Math.abs(dx)+Math.abs(dy)>0.05)moved=true;
        t.x=Math.max(0,Math.min(sc.cols-(t.size||1),origX+dx));
        t.y=Math.max(0,Math.min(sc.rows-(t.size||1),origY+dy));
        el.style.left=(t.x/sc.cols*100)+'%';el.style.top=(t.y/sc.rows*100)+'%';
      }
      function up(){
        document.removeEventListener('pointermove',move);
        document.removeEventListener('pointerup',up);
        if(moved){
          if(sc.snap){t.x=Math.round(t.x);t.y=Math.round(t.y)}
          coreTokenMoved(t);
        }
        coreRender();
      }
      document.addEventListener('pointermove',move);
      document.addEventListener('pointerup',up);
    });
  });
  board.addEventListener('dblclick',function(e){
    var rect=board.getBoundingClientRect();
    var x=(e.clientX-rect.left)/rect.width*100,y=(e.clientY-rect.top)/rect.height*100;
    coreShowPing(x,y,ME.name);
    coreSendAction({type:'ping',x:x,y:y});
  });
  var vp=document.getElementById('core-viewport');
  if(vp)vp.addEventListener('wheel',function(e){
    e.preventDefault();
    CORE.cam.z=Math.max(0.5,Math.min(3,CORE.cam.z*(e.deltaY<0?1.1:0.9)));
    board.style.transform='translate('+CORE.cam.x+'px,'+CORE.cam.y+'px) scale('+CORE.cam.z+')';
  },{passive:false});
}
function coreShowPing(x,y,who){
  var layer=document.getElementById('core-pings');if(!layer)return;
  var el=document.createElement('span');el.className='core-ping';
  el.style.left=x+'%';el.style.top=y+'%';el.title=who||'';
  layer.appendChild(el);setTimeout(function(){el.remove()},1800);
}
function coreTokenMoved(t){
  /* Frente 12: a gaveta de Grids espelha a mesma peça da cena */
  if(typeof fxMirrorPlaced==='function'&&typeof fxPlaceDestination==='function'){
    var dest=fxPlaceDestination(CORE.campaign.state,coreIsGm());
    if(dest&&dest.scene.tokens.indexOf(t)>=0)fxMirrorPlaced(t,null,dest);
    if(typeof save==='function')save();
  }
  if(coreIsGm()){coreChanged();return}
  coreSendAction({type:'move',tokenId:t.id,x:t.x,y:t.y});
  toast(t.name+' movido — o mestre confirma na mesa dele.');
}
document.addEventListener('click',function(e){
  var panelBtn=e.target.closest&&e.target.closest('[data-core-panel]');
  if(panelBtn){
    CORE.panel=CORE.panel===panelBtn.dataset.corePanel?'':panelBtn.dataset.corePanel;
    /* Frente 13: uma gaveta por vez — painel do núcleo fecha
       folha lateral e bandeja de dados */
    if(CORE.panel){
      if(typeof closeSheet==='function')closeSheet();
      if(typeof TRAY!=='undefined'&&TRAY.open&&typeof closeTray==='function')closeTray();
    }
    coreRender();renderDock();return;
  }
  var btn=e.target.closest&&e.target.closest('[data-core-board],[data-core-token]');
  if(!btn||!CORE.campaign)return;
  var sc=coreSceneNow(),gm=coreIsGm();
  if(btn.dataset.coreBoard){
    var act=btn.dataset.coreBoard;
    if(act==='leave')coreLeaveTable();
    else if(act==='save'){corePersist();if(gm&&typeof cloudPushState==='function')cloudPushState();toast('Campanha salva.')}
    else if(act==='copy-code'){
      var link=location.origin+'/sala/'+CORE.campaign.code;
      if(navigator.clipboard)navigator.clipboard.writeText(link);
      toast('Link de convite copiado — mande no grupo. Quem abrir entra com o nome, sem conta. Código: '+CORE.campaign.code);
    }
    else if(act==='zoom-in'){CORE.cam.z=Math.min(3,CORE.cam.z*1.2);coreRender()}
    else if(act==='zoom-out'){CORE.cam.z=Math.max(0.5,CORE.cam.z/1.2);coreRender()}
    else if(act==='zoom-reset'){CORE.cam={x:0,y:0,z:1};coreRender()}
    else if(act==='add-token'&&gm&&sc){
      var t=coreToken({name:'Novo token',kind:'npc',x:Math.floor(sc.cols/2),y:Math.floor(sc.rows/2),
        sheet:coreSheet({})});
      sc.tokens.push(t);CORE.selectedTokenId=t.id;
      if(typeof fxMirrorPlaced==='function')fxMirrorPlaced(t,null,
        {isLive:CORE.campaign.state.frontiers.liveSceneId===sc.id});
      coreChanged();coreRender();
      toast('Novo token na cena “'+sc.name+'”'+(CORE.campaign.state.frontiers.liveSceneId===sc.id?' (ao vivo).':' (rascunho — jogadores ainda não veem).'));
    }
    else if(act==='fog'&&gm&&sc){sc.fogEnabled=!sc.fogEnabled;coreChanged();coreRender()}
    return;
  }
  var t=coreSelectedToken();if(!t)return;
  var a=btn.dataset.coreToken;
  if(a==='close'){CORE.selectedTokenId='';coreRender()}
  else if(a==='hp-1'||a==='hp+1'){
    t.hp=Math.max(0,Math.min(t.maxHp||999,t.hp+(a==='hp+1'?1:-1)));
    if(typeof S!=='undefined'&&S.tokens){
      var photoTk=S.tokens.filter(function(x){return x.id===t.id})[0];
      if(photoTk){photoTk.hp=t.hp;photoTk.maxHp=t.maxHp;if(typeof save==='function')save()}
    }
    if(gm)coreChanged();else coreSendAction({type:'hp',tokenId:t.id,hp:t.hp});
    coreRender();
  }
  else if(a==='claim'){coreSendAction({type:'claim',tokenId:t.id});toast('Personagem reivindicado — aguardando o mestre.')}
  else if(a==='hide'&&gm){
    t.hidden=!t.hidden;
    /* oculta sai do espelho da gaveta na hora (sigilo); revelada volta */
    if(typeof fxMirrorPlaced==='function')fxMirrorPlaced(t,null,
      {isLive:CORE.campaign.state.frontiers.liveSceneId===sc.id});
    if(typeof save==='function')save();
    coreChanged();coreRender();
  }
  else if(a==='delete'&&gm&&sc){
    sc.tokens=sc.tokens.filter(function(x){return x.id!==t.id});
    if(typeof S!=='undefined'&&S.board){
      S.board.placed=S.board.placed.filter(function(pl){return !(pl.coreMirror&&pl.tokenId===t.id)});
      if(typeof save==='function')save();
    }
    CORE.selectedTokenId='';coreChanged();coreRender();
  }
});
