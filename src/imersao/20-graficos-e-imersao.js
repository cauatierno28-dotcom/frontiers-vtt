/* ============================================================
   FRENTE 3 — GRÁFICOS E IMERSÃO
   Mapa importado jogável: paredes/portas/janelas/passagens,
   visão dinâmica bloqueada, hora do dia, clima, documentos
   que folheiam, objetos com luz/som, portais, telhado que
   some e câmeras. Tela limpa: tudo mora numa aba só.
   ============================================================ */
/*PURE-BEGIN*/
function immSegIntersect(a,b,c,d){
  var r={x:b.x-a.x,y:b.y-a.y},s={x:d.x-c.x,y:d.y-c.y};
  var den=r.x*s.y-r.y*s.x; if(Math.abs(den)<1e-9)return null;
  var t=((c.x-a.x)*s.y-(c.y-a.y)*s.x)/den;
  var u=((c.x-a.x)*r.y-(c.y-a.y)*r.x)/den;
  if(t<0||t>1||u<0||u>1)return null;
  return{x:a.x+t*r.x,y:a.y+t*r.y,t:t,u:u};
}
function immBlocksSight(seg,isGm){
  if(!seg)return false;
  if(seg.type==='janela')return false;
  if(seg.type==='porta')return !seg.open;
  if(seg.type==='secreta')return !seg.open;
  return true;
}
function immCanSee(from,to,segments,isGm){
  return !(segments||[]).some(function(seg){
    if(!immBlocksSight(seg,isGm))return false;
    var hit=immSegIntersect(from,to,seg.a,seg.b);
    return !!hit&&hit.t>0.001&&hit.t<0.999;
  });
}
function immVisibilityPolygon(origin,radius,segments,isGm){
  var pts=[];
  for(var i=0;i<72;i++){
    var ang=i/72*Math.PI*2;
    var end={x:origin.x+Math.cos(ang)*radius,y:origin.y+Math.sin(ang)*radius};
    var best=end,bestT=1;
    (segments||[]).forEach(function(seg){
      if(!immBlocksSight(seg,isGm))return;
      var hit=immSegIntersect(origin,end,seg.a,seg.b);
      if(hit&&hit.t<bestT){bestT=hit.t;best={x:hit.x,y:hit.y}}
    });
    pts.push(best);
  }
  return pts;
}
/* Frente 12 — estado confirmado da porta/imersão.
   O confirmado vence pelo id (porta aberta na resposta = aberta na
   lista e na visão), mas item que só o mestre tem e uma cópia
   filtrada não traria (passagem secreta, objeto/portal secreto,
   documento guardado ou de outra pessoa) nunca some no merge. */
function immMergeConfirmed(local,incoming){
  var base=local&&typeof local==='object'?local:{};
  var inc=incoming&&typeof incoming==='object'?incoming:{};
  var out=Object.assign({},base,inc);
  function mergeList(key,keepLocalOnly){
    var incList=Array.isArray(inc[key])?inc[key]:[];
    var incIds={};
    incList.forEach(function(x){if(x&&x.id)incIds[x.id]=true});
    var kept=(Array.isArray(base[key])?base[key]:[]).filter(function(x){
      return x&&x.id&&!incIds[x.id]&&keepLocalOnly(x);
    });
    out[key]=incList.concat(kept);
  }
  mergeList('segments',function(s){return s.type==='secreta'&&!s.revealed});
  mergeList('objects',function(o){return !!o.secret});
  mergeList('portals',function(o){return !!o.secret});
  mergeList('documents',function(d){return !d.delivered||d.audience!=='todos'});
  out.revision=Math.max(Number(base.revision)||0,Number(inc.revision)||0);
  return out;
}
function immDoorState(im,id){
  var seg=((im&&im.segments)||[]).filter(function(s){return s.id===id})[0];
  return seg?!!seg.open:null;
}
/*PURE-END*/
function defaultImmersion(){return{
  timeOfDay:'tarde',weather:'nenhum',camera:'cima',vision:true,
  segments:[],objects:[],documents:[],portals:[],roofAuto:true,revision:0
}}
function ensureImmersion(){
  if(!S.immersion||typeof S.immersion!=='object')S.immersion=defaultImmersion();
  var im=S.immersion;
  ['segments','objects','documents','portals'].forEach(function(k){if(!Array.isArray(im[k]))im[k]=[]});
  if(!im.timeOfDay)im.timeOfDay='tarde';
  if(!im.weather)im.weather='nenhum';
  /* Frente 13: só 2D. Aérea/isométrica inclinavam o desenho e o
     clique deixava de bater com a parede — câmera é de cima. */
  im.camera='cima';
  if(im.vision===undefined)im.vision=true;
  if(im.roofAuto===undefined)im.roofAuto=true;
  return im;
}
var IMM={tool:'mover',draft:null,placing:null,docId:null,page:0,raf:0,particles:[],last:0,pendingImmAction:null};
function immForRecipient(identity){
  var im=JSON.parse(JSON.stringify(ensureImmersion()));
  var isGm=identity&&identity.playerId===ME.playerId&&isHost();
  if(!isGm){
    im.segments=im.segments.filter(function(s){return s.type!=='secreta'||s.revealed});
    im.objects=im.objects.filter(function(o){return !o.secret});
    im.portals=im.portals.filter(function(o){return !o.secret});
    im.documents=im.documents.filter(function(d){
      return d.delivered&&(d.audience==='todos'||d.audience===identity.playerId);
    });
  }
  return im;
}
function broadcastImmersion(){
  if(curtainActive()&&isHost())return;
  broadcastFiltered(function(identity){return{kind:'fx-immersion',immersion:immForRecipient(identity)}});
}
function immChanged(){
  ensureImmersion().revision=(ensureImmersion().revision||0)+1;
  save();broadcastImmersion();drawImmersionOverlay();
  if(SHEET.open&&(SHEET.tab==='imersao'||SHEET.tab==='mapa'))renderSheetBody();
}
function receiveImmersion(im,confirmed){
  if(!im)return;
  /* Frente 12: o mestre NÃO descarta mais o estado confirmado pelo
     servidor — era isso que deixava "Porta aberta" no aviso e
     "Porta fechada/Abrir" na lista. Broadcast de jogador continua
     sem sobrescrever o mestre: só o confirmado da própria ação
     (ou a visão buscada de novo) entra, com merge que preserva
     segredos que uma cópia filtrada não traria. */
  if(isHost()&&!confirmed)return;
  S.immersion=isHost()
    ?Object.assign(defaultImmersion(),immMergeConfirmed(ensureImmersion(),im))
    :Object.assign(defaultImmersion(),im);
  S.ambience={weather:S.immersion.weather,light:S.immersion.timeOfDay==='noite'?'noite':S.immersion.timeOfDay==='tarde'?'entardecer':'dia'};
  save();applyAmbience(false);drawImmersionOverlay();
  if(SHEET.open)renderSheetBody();
}
function immFriendlyError(e){
  var msg=String((e&&e.message)||'');
  /* erro de gravação/servidor não vaza caminho interno nem código:
     vira aviso recuperável, com a lista como estava. */
  if(!msg||msg.length>90||/[\/\\]|Error|ENOENT|EACCES|persist|servidor respondeu 5/i.test(msg)){
    return 'Não consegui confirmar com o servidor — nada mudou na lista. Tente de novo.';
  }
  return msg;
}
function immAction(action,desiredOpen){
  if(action&&action.type==='door-toggle'&&desiredOpen===undefined){
    var now=immDoorState(ensureImmersion(),action.id);
    desiredOpen=now===null?undefined:!now;
  }
  if(typeof CLOUD!=='undefined'&&CLOUD.on){
    cloudApi('POST','/api/rooms/'+CLOUD.code+'/immersion/action',action).then(function(out){
      IMM.pendingImmAction=null;
      if(out&&out.immersion){
        receiveImmersion(out.immersion,true);
        if(out.message)toast(out.message);
      }else{
        /* resposta sem estado: busca a visão confirmada em vez de
           anunciar sucesso com a lista velha */
        return cloudApi('GET','/api/rooms/'+CLOUD.code+'/state').then(function(view){
          var im=view&&view.state&&view.state.plus&&view.state.plus.immersion;
          if(im)receiveImmersion(im,true);
          toast((out&&out.message)||'Estado confirmado pelo servidor.');
        });
      }
    }).catch(function(e){
      IMM.pendingImmAction={action:action,desiredOpen:desiredOpen};
      if(SHEET.open&&SHEET.tab==='imersao')renderSheetBody();
      toast(immFriendlyError(e),[{label:'Tentar de novo',primary:true,fn:function(){immRetryPending()}}]);
    });
    return;
  }
  if(isHost()){applyImmAction(action,ME);return}
  if(NET.hostConn)sendTo(NET.hostConn,{kind:'fx-imm-action',action:action});
  else toast('Sem conexão com o mestre para essa ação.');
}
function immRetryPending(){
  var pending=IMM.pendingImmAction;
  if(!pending)return;
  /* Se a gravação falhou depois de o servidor já ter virado a
     porta, repetir o toggle fecharia de novo. Confere o estado
     confirmado antes: já está como queria? só aplica e avisa. */
  if(pending.action.type==='door-toggle'&&typeof CLOUD!=='undefined'&&CLOUD.on){
    cloudApi('GET','/api/rooms/'+CLOUD.code+'/state').then(function(view){
      var im=view&&view.state&&view.state.plus&&view.state.plus.immersion;
      if(im&&immDoorState(im,pending.action.id)===pending.desiredOpen){
        IMM.pendingImmAction=null;
        receiveImmersion(im,true);
        toast(pending.desiredOpen?'Porta aberta.':'Porta fechada.');
        return;
      }
      immAction(pending.action,pending.desiredOpen);
    }).catch(function(e){
      toast(immFriendlyError(e),[{label:'Tentar de novo',primary:true,fn:function(){immRetryPending()}}]);
    });
    return;
  }
  immAction(pending.action,pending.desiredOpen);
}
function applyImmAction(action,who){
  var im=ensureImmersion();
  if(action.type==='door-toggle'){
    var seg=im.segments.filter(function(s){return s.id===action.id})[0];
    if(!seg||(seg.type!=='porta'&&!(seg.type==='secreta'&&seg.revealed)))return;
    seg.open=!seg.open;immChanged();
    toast(seg.open?'Porta aberta.':'Porta fechada.');
  }
  if(action.type==='portal-use'){
    var portal=im.portals.filter(function(p){return p.id===action.id})[0];
    if(!portal)return;
    var mine=S.board.placed.filter(function(pl){return pl.ownerId===who.playerId})[0]||
      S.board.placed.filter(function(pl){return isHost()})[0];
    if(mine&&portal.to){mine.x=portal.to.x;mine.y=portal.to.y;save();broadcastBoard();drawMapCanvas()}
    toast('Portal: '+(portal.name||'passagem')+(portal.destName?' → '+portal.destName:''));
    immChanged();
  }
}
var _handleGuestImm=handleGuestMessage;
handleGuestMessage=function(msg){
  if(msg&&msg.kind==='fx-immersion'){receiveImmersion(msg.immersion);return}
  _handleGuestImm(msg);
};
var _handleHostImm=handleHostMessage;
handleHostMessage=function(entry,msg){
  if(msg&&msg.kind==='fx-imm-action'&&entry.identity&&!curtainActive()){
    applyImmAction(msg.action,entry.identity);return;
  }
  _handleHostImm(entry,msg);
  if(msg&&msg.kind==='fx-hello'&&entry.identity&&!curtainActive()){
    sendTo(entry.conn,{kind:'fx-immersion',immersion:immForRecipient(entry.identity)});
  }
};
/* ---------- aba Imersão ---------- */
function immChip(act,value,label,current,disabled){
  return '<button class="fx-chip" data-act="'+act+'" data-value="'+value+'" aria-pressed="'+(current===value)+'"'+(disabled?' disabled':'')+'>'+label+'</button>';
}
function tabImersao(){
  var im=ensureImmersion(),host=isHost();
  if(playerSeesCurtain())return '<div class="fx-card" style="text-align:center;padding:34px 18px"><h3>O mestre está preparando a próxima cena</h3><p class="fx-muted">Sem spoiler: mapa, luz e documentos voltam quando ele mostrar o tabuleiro.</p></div>';
  var html='<div class="fx-card fx-imm-hero"><h3>Imersão</h3><p class="fx-muted">O mapa do mestre vira cena viva: paredes que bloqueiam a visão, luz do dia mudando, clima, documentos para folhear e objetos que iluminam. Tudo sincronizado, sem poluir a mesa.</p>'+
    '<div class="fx-row"><button class="fx-btn primary" data-act="open-sheet" data-tab="mapa">Abrir o mapa</button>'+
    '<span class="fx-pill">'+({manha:'Manhã',tarde:'Tarde',noite:'Noite'}[im.timeOfDay]||im.timeOfDay)+' · '+esc(im.weather)+'</span></div></div>';
  if(IMM.pendingImmAction){
    html+='<div class="fx-card"><h3>Ação não confirmada</h3>'+
      '<p class="fx-muted">O servidor não confirmou a última ação (porta/portal). A lista abaixo mostra o último estado confirmado — nada foi anunciado como feito sem confirmação.</p>'+
      '<button class="fx-btn primary" data-act="imm-retry">Tentar de novo</button></div>';
  }
  /* Frente 13: p/ jogador, hora/clima/visão são leitura do estado
     (botões desligados, não mortos); câmera é só 2D de cima. */
  html+='<div class="fx-card"><h3>Hora do dia e clima</h3><div class="fx-row" role="group" aria-label="Hora do dia">'+
    [['manha','Manhã'],['tarde','Tarde'],['noite','Noite']].map(function(x){return immChip('imm-time',x[0],x[1],im.timeOfDay,!host)}).join('')+'</div>'+
    '<div class="fx-row" style="margin-top:8px" role="group" aria-label="Clima">'+
    [['nenhum','Limpo'],['chuva','Chuva'],['neblina','Névoa'],['neve','Neve']].map(function(x){return immChip('imm-weather',x[0],x[1],im.weather,!host)}).join('')+'</div>'+
    '<div class="fx-row" style="margin-top:10px"><button class="fx-chip" data-act="imm-vision" aria-pressed="'+!!im.vision+'"'+(host?'':' disabled')+'>Visão dinâmica '+(im.vision?'ligada':'desligada')+'</button>'+
    '<button class="fx-chip" data-act="imm-roof" aria-pressed="'+!!im.roofAuto+'"'+(host?'':' disabled')+'>Telhado some ao passar '+(im.roofAuto?'ligado':'desligado')+'</button></div>'+
    '<p class="fx-muted">Visão 2D de cima, sempre — o clique bate com o desenho.'+
    (host?'':' O mestre controla hora, clima e visão para a mesa.')+'</p></div>';
  if(!host){
    /* portas e portais que o jogador pode usar de verdade */
    var doors=im.segments.filter(function(s){return s.type==='porta'||(s.type==='secreta'&&s.revealed)});
    var portals=im.portals.filter(function(p){return !p.secret});
    if(doors.length||portals.length){
      html+='<div class="fx-card"><h3>Portas e portais da cena</h3><div class="fx-list">'+
        doors.map(function(s){
          return '<div class="fx-item"><div class="fx-row" style="justify-content:space-between"><span><strong>'+(s.type==='secreta'?'Passagem secreta':'Porta')+'</strong> <span class="fx-muted">'+(s.open?'aberta':'fechada')+'</span></span>'+
          '<button class="fx-btn small" data-act="imm-door" data-id="'+s.id+'">'+(s.open?'Fechar':'Abrir')+'</button></div></div>';
        }).join('')+
        portals.map(function(p){
          return '<div class="fx-item"><div class="fx-row" style="justify-content:space-between"><span><strong>Portal: '+esc(p.name)+'</strong> <span class="fx-muted">→ '+esc(p.destName||'outro ponto')+'</span></span>'+
          '<button class="fx-btn small" data-act="imm-portal-use" data-id="'+p.id+'">Usar</button></div></div>';
        }).join('')+'</div></div>';
    }
  }
  if(host){
    html+='<div class="fx-card"><h3>Desenhar sobre o mapa importado</h3>'+
      '<p class="fx-muted">Escolha a ferramenta e arraste sobre a foto do mapa. Porta fechada bloqueia visão; janela deixa ver; passagem secreta só você enxerga até revelar.</p>'+
      '<div class="fx-row" role="group" aria-label="Ferramenta de desenho">'+
      [['mover','Mover'],['parede','Parede'],['porta','Porta'],['janela','Janela'],['secreta','Passagem secreta'],['apagar','Apagar']].map(function(x){
        return '<button class="fx-chip" data-act="imm-tool" data-value="'+x[0]+'" aria-pressed="'+(IMM.tool===x[0])+'">'+x[1]+'</button>'}).join('')+'</div>'+
      '<div class="fx-list" style="margin-top:10px">'+(im.segments.length?im.segments.map(function(s){
        return '<div class="fx-item"><div class="fx-row" style="justify-content:space-between"><span><strong>'+esc({parede:'Parede',porta:'Porta',janela:'Janela',secreta:'Passagem secreta'}[s.type]||s.type)+'</strong> <span class="fx-muted">'+(s.type==='porta'||s.type==='secreta'?(s.open?'aberta':'fechada'):'')+(s.type==='secreta'?(s.revealed?' · revelada':' · escondida'):'')+'</span></span>'+
        '<span class="fx-row">'+((s.type==='porta'||s.type==='secreta')?'<button class="fx-btn small" data-act="imm-door" data-id="'+s.id+'">'+(s.open?'Fechar':'Abrir')+'</button>':'')+
        (s.type==='secreta'?'<button class="fx-btn small" data-act="imm-reveal" data-id="'+s.id+'">'+(s.revealed?'Esconder':'Revelar')+'</button>':'')+
        '<button class="fx-btn small danger" data-act="imm-seg-del" data-id="'+s.id+'">Apagar</button></span></div></div>';
      }).join(''):'<p class="fx-muted">Nenhuma parede ainda. Importe o mapa em Grids e desenhe aqui.</p>')+'</div></div>';
    html+='<div class="fx-card"><h3>Objetos vivos e portais</h3>'+
      '<p class="fx-muted">Toque em colocar e depois toque no mapa. Fogueira e lanterna iluminam; objetos com som ganham alcance.</p>'+
      '<div class="fx-row">'+[['fogueira','Fogueira'],['lanterna','Lanterna'],['portal','Portal'],['telhado','Telhado/copa']].map(function(x){
        return '<button class="fx-chip" data-act="imm-place" data-value="'+x[0]+'" aria-pressed="'+(IMM.placing===x[0])+'">Colocar '+x[1]+'</button>'}).join('')+'</div>'+
      '<div class="fx-list" style="margin-top:10px">'+
      im.objects.map(function(o){return '<div class="fx-item"><div class="fx-row" style="justify-content:space-between"><span><strong>'+esc(o.name)+'</strong> <span class="fx-muted">luz '+o.light+' · som '+esc(o.sound||'nenhum')+'</span></span><button class="fx-btn small danger" data-act="imm-obj-del" data-id="'+o.id+'">Apagar</button></div></div>'}).join('')+
      im.portals.map(function(p){return '<div class="fx-item"><div class="fx-row" style="justify-content:space-between"><span><strong>Portal: '+esc(p.name)+'</strong> <span class="fx-muted">→ '+esc(p.destName||'outro ponto')+'</span></span><span class="fx-row"><button class="fx-btn small" data-act="imm-portal-use" data-id="'+p.id+'">Usar</button><button class="fx-btn small danger" data-act="imm-portal-del" data-id="'+p.id+'">Apagar</button></span></div></div>'}).join('')+
      '</div></div>';
  }
  html+=immDocumentsHtml(im,host);
  return html;
}
function immDocumentsHtml(im,host){
  var docs=im.documents.filter(function(d){return host||(d.delivered&&(d.audience==='todos'||d.audience===ME.playerId))});
  var html='<div class="fx-card"><h3>Documentos para folhear</h3>'+
    '<p class="fx-muted">Livro, carta ou pergaminho entregue pelo mestre. Quem não recebeu, não vê nem o título.</p>';
  if(host){
    var people=presenceList().filter(function(p){return p.playerId!==ME.playerId});
    html+='<div class="fx-grid2"><label class="fx-field">Título<input id="imm-doc-title" placeholder="Diário do vigia"></label>'+
      '<label class="fx-field">Formato<select id="imm-doc-kind"><option value="livro">Livro com capa</option><option value="carta">Carta</option><option value="pergaminho">Pergaminho</option></select></label>'+
      '<label class="fx-field">Entregar para<select id="imm-doc-audience"><option value="todos">Toda a mesa</option>'+
      people.map(function(p){return '<option value="'+esc(p.playerId)+'">Só '+esc(p.name)+'</option>'}).join('')+'</select></label></div>'+
      '<label class="fx-field">Páginas — separe com uma linha só com ---<textarea id="imm-doc-pages" rows="5" placeholder="Primeira página…\n---\nSegunda página…"></textarea></label>'+
      '<button class="fx-btn primary" data-act="imm-doc-create">Criar documento</button>';
  }
  html+='<div class="fx-list" style="margin-top:12px">'+(docs.length?docs.map(function(d){
    return '<div class="fx-item fx-doc-item"><div class="fx-doc-cover '+esc(d.kind)+'"><span>'+esc(d.title)+'</span></div>'+
      '<div class="fx-row" style="justify-content:space-between"><span><strong>'+esc(d.title)+'</strong> <span class="fx-muted">'+esc(d.kind)+' · '+d.pages.length+' página(s)'+(host?(d.delivered?' · entregue':' · guardado'):'')+'</span></span>'+
      '<span class="fx-row"><button class="fx-btn small primary" data-act="imm-doc-open" data-id="'+d.id+'">Folhear</button>'+
      (host?'<button class="fx-btn small" data-act="imm-doc-deliver" data-id="'+d.id+'">'+(d.delivered?'Recolher':'Entregar')+'</button><button class="fx-btn small danger" data-act="imm-doc-del" data-id="'+d.id+'">Apagar</button>':'')+
      '</span></div></div>';
  }).join(''):'<p class="fx-muted">Nenhum documento entregue ainda.</p>')+'</div></div>';
  return html;
}
function openImmDocument(id){
  var im=ensureImmersion(),doc=im.documents.filter(function(d){return d.id===id})[0];
  if(!doc)return;
  if(!isHost()&&!(doc.delivered&&(doc.audience==='todos'||doc.audience===ME.playerId))){toast('Esse documento não foi entregue para você.');return}
  IMM.docId=id;IMM.page=0;renderImmReader();
}
function renderImmReader(){
  var old=$('#fx-doc-reader');if(old)old.remove();
  var doc=ensureImmersion().documents.filter(function(d){return d.id===IMM.docId})[0];
  if(!doc)return;
  var page=clamp(IMM.page,0,doc.pages.length-1);IMM.page=page;
  var el=document.createElement('div');el.id='fx-doc-reader';el.className='fx-doc-reader';
  el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label',doc.title);
  el.innerHTML='<div class="fx-doc-book '+esc(doc.kind)+'"><button type="button" class="fx-x fx-icon-btn" data-act="imm-doc-close" aria-label="Fechar documento" data-fx-tip="Fechar documento">'+fxIcon('fechar')+'</button>'+
    '<div class="fx-doc-kicker">'+esc(doc.kind)+'</div><h2>'+esc(doc.title)+'</h2>'+
    '<div class="fx-doc-page">'+esc(doc.pages[page]).replace(/\n/g,'<br>')+'</div>'+
    '<div class="fx-row" style="justify-content:space-between"><button class="fx-btn" data-act="imm-doc-prev" '+(page===0?'disabled':'')+'>← Anterior</button>'+
    '<span class="fx-muted">Página '+(page+1)+' de '+doc.pages.length+'</span>'+
    '<button class="fx-btn primary" data-act="imm-doc-next" '+(page>=doc.pages.length-1?'disabled':'')+'>Próxima →</button></div></div>';
  document.body.appendChild(el);
}
/* ---------- overlay sobre o mapa importado ---------- */
function immOverlay(){
  var wrap=document.querySelector('.fx-mapwrap');if(!wrap)return null;
  var base=$('#fx-map-canvas');if(!base)return null;
  var cv=$('#fx-immersion-canvas');
  if(!cv){cv=document.createElement('canvas');cv.id='fx-immersion-canvas';cv.setAttribute('aria-label','Paredes, luz e clima sobre o mapa');wrap.appendChild(cv)}
  var rect=base.getBoundingClientRect(),wrect=wrap.getBoundingClientRect();
  cv.style.left=(rect.left-wrect.left+wrap.scrollLeft)+'px';
  cv.style.top=(rect.top-wrect.top+wrap.scrollTop)+'px';
  cv.style.width=rect.width+'px';cv.style.height=rect.height+'px';
  var dpr=Math.min(window.devicePixelRatio||1,2);
  if(cv.width!==Math.round(rect.width*dpr)||cv.height!==Math.round(rect.height*dpr)){
    cv.width=rect.width*dpr;cv.height=rect.height*dpr;
  }
  /* só 2D: sem inclinação de câmera sobre o mapa */
  wrap.classList.remove('fx-cam-aerea','fx-cam-iso');
  bindImmersionCanvas(cv);
  return cv;
}
function immPoint(e,cv){
  var r=cv.getBoundingClientRect();
  return{x:clamp((e.clientX-r.left)/r.width,0,1),y:clamp((e.clientY-r.top)/r.height,0,1)};
}
function bindImmersionCanvas(cv){
  if(cv.dataset.bound)return;cv.dataset.bound='1';
  cv.addEventListener('pointerdown',function(e){
    var p=immPoint(e,cv),im=ensureImmersion();
    if(isHost()&&IMM.placing){
      if(IMM.placing==='portal'){
        var name=prompt('Nome do portal','Passagem');if(name===null)return;
        var dest=prompt('Ele leva para onde? (nome do destino)','Outro lado');if(dest===null)return;
        im.portals.push({id:uid('portal'),name:name.slice(0,50),destName:dest.slice(0,50),x:p.x,y:p.y,to:{x:2,y:2},secret:false});
      }else{
        var names={fogueira:'Fogueira',lanterna:'Lanterna',telhado:'Telhado'};
        im.objects.push({id:uid('objeto'),kind:IMM.placing,name:names[IMM.placing]||IMM.placing,x:p.x,y:p.y,
          light:IMM.placing==='telhado'?0:3.2,sound:IMM.placing==='fogueira'?'fogueira':'nenhum',range:3,secret:false});
      }
      IMM.placing=null;immChanged();return;
    }
    if(isHost()&&['parede','porta','janela','secreta'].indexOf(IMM.tool)>=0){
      IMM.draft={type:IMM.tool,a:p,b:p,open:false,revealed:false};cv.setPointerCapture&&cv.setPointerCapture(e.pointerId);return;
    }
    if(isHost()&&IMM.tool==='apagar'){
      var before=im.segments.length;
      im.segments=im.segments.filter(function(s){
        var mx=(s.a.x+s.b.x)/2,my=(s.a.y+s.b.y)/2;
        return Math.hypot(mx-p.x,my-p.y)>0.045;
      });
      if(im.segments.length!==before)immChanged();
      return;
    }
    var portal=im.portals.filter(function(o){return Math.hypot(o.x-p.x,o.y-p.y)<0.045})[0];
    if(portal){immAction({type:'portal-use',id:portal.id});return}
    var door=im.segments.filter(function(s){return (s.type==='porta'||(s.type==='secreta'&&s.revealed))&&Math.hypot((s.a.x+s.b.x)/2-p.x,(s.a.y+s.b.y)/2-p.y)<0.045})[0];
    if(door)immAction({type:'door-toggle',id:door.id});
  });
  cv.addEventListener('pointermove',function(e){
    if(!IMM.draft)return;IMM.draft.b=immPoint(e,cv);drawImmersionOverlay();
  });
  function finish(){
    if(!IMM.draft)return;
    var d=IMM.draft;IMM.draft=null;
    if(Math.hypot(d.b.x-d.a.x,d.b.y-d.a.y)>0.012){
      d.id=uid('trecho');ensureImmersion().segments.push(d);immChanged();
    }else drawImmersionOverlay();
  }
  cv.addEventListener('pointerup',finish);cv.addEventListener('pointercancel',finish);
}
function tokenNormPos(pl){
  var g=activeGrid();
  return{x:((g.offsetX||0)+pl.x+0.5)/Math.max(4,g.cols||16),
         y:((g.offsetY||0)+pl.y+0.5)/Math.max(4,(g.cols||16)*0.625)};
}
function drawImmersionOverlay(){
  var cv=immOverlay();if(!cv)return;
  var im=ensureImmersion(),ctx=cv.getContext('2d');
  var W=cv.clientWidth,H=cv.clientHeight,dpr=Math.min(window.devicePixelRatio||1,2);
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);
  if(playerSeesCurtain())return;
  var tint={manha:'rgba(255,214,150,0.10)',tarde:'rgba(255,150,70,0.13)',noite:'rgba(5,10,38,0.42)'}[im.timeOfDay];
  if(tint){ctx.fillStyle=tint;ctx.fillRect(0,0,W,H)}
  var segs=im.segments.filter(function(s){return isHost()||s.type!=='secreta'||s.revealed});
  /* visão dinâmica: escuro fora do que os tokens e luzes alcançam */
  if(im.vision&&S.map&&S.map.image){
    var dark=document.createElement('canvas');dark.width=W;dark.height=H;
    var dctx=dark.getContext('2d');
    dctx.fillStyle=isHost()?'rgba(3,8,18,0.34)':'rgba(3,8,18,0.86)';
    dctx.fillRect(0,0,W,H);dctx.globalCompositeOperation='destination-out';
    var sources=S.board.placed.map(function(pl){var p=tokenNormPos(pl);return{x:p.x*W,y:p.y*H,r:Math.min(W,H)*0.34}});
    im.objects.filter(function(o){return o.light>0}).forEach(function(o){sources.push({x:o.x*W,y:o.y*H,r:Math.min(W,H)*0.11*o.light})});
    if(!sources.length)sources.push({x:W/2,y:H/2,r:Math.min(W,H)*0.3});
    var normSegs=segs.map(function(s){return{type:s.type,open:s.open,a:{x:s.a.x*W,y:s.a.y*H},b:{x:s.b.x*W,y:s.b.y*H}}});
    sources.forEach(function(src){
      var poly=immVisibilityPolygon(src,src.r,normSegs,isHost());
      var grad=dctx.createRadialGradient(src.x,src.y,0,src.x,src.y,src.r);
      grad.addColorStop(0,'rgba(0,0,0,1)');grad.addColorStop(0.72,'rgba(0,0,0,0.92)');grad.addColorStop(1,'rgba(0,0,0,0)');
      dctx.fillStyle=grad;dctx.beginPath();
      poly.forEach(function(p,i){if(i===0)dctx.moveTo(p.x,p.y);else dctx.lineTo(p.x,p.y)});
      dctx.closePath();dctx.fill();
    });
    ctx.drawImage(dark,0,0,W,H);
  }
  /* luz quente dos objetos */
  im.objects.forEach(function(o){
    if(o.light>0){
      var r=Math.min(W,H)*0.11*o.light;
      var g=ctx.createRadialGradient(o.x*W,o.y*H,0,o.x*W,o.y*H,r);
      g.addColorStop(0,'rgba(255,176,82,0.34)');g.addColorStop(1,'rgba(255,176,82,0)');
      ctx.fillStyle=g;ctx.beginPath();ctx.arc(o.x*W,o.y*H,r,0,6.2832);ctx.fill();
    }
    ctx.font='20px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText({fogueira:'🔥',lanterna:'🏮',telhado:'⌂'}[o.kind]||'◆',o.x*W,o.y*H);
    ctx.font='700 11px system-ui';ctx.fillStyle='#f2ead8';ctx.fillText(o.name,o.x*W,o.y*H+18);
  });
  /* telhado/copa some quando um token passa embaixo */
  var roof=im.objects.filter(function(o){return o.kind==='telhado'})[0];
  if(roof&&im.roofAuto&&S.map&&S.map.overlay&&S.map.overlay.image){
    var under=S.board.placed.some(function(pl){var p=tokenNormPos(pl);return Math.hypot(p.x-roof.x,p.y-roof.y)<0.16});
    if(under&&S.map.overlay.visible){S.map.overlay.visible=false;drawMapCanvas()}
    if(!under&&!S.map.overlay.visible){S.map.overlay.visible=true;drawMapCanvas()}
  }
  im.portals.forEach(function(p){
    ctx.save();ctx.strokeStyle='#b18cff';ctx.lineWidth=3;ctx.shadowColor='#8b5cf6';ctx.shadowBlur=14;
    ctx.beginPath();ctx.ellipse(p.x*W,p.y*H,16,24,0,0,6.2832);ctx.stroke();ctx.restore();
    ctx.font='700 11px system-ui';ctx.textAlign='center';ctx.fillStyle='#e7dcff';
    ctx.fillText(p.name,p.x*W,p.y*H+34);
  });
  segs.forEach(function(s){
    ctx.save();
    ctx.strokeStyle={parede:'#f0d7ae',porta:s.open?'#7ee2a0':'#e8a34c',janela:'#8fd4ff',secreta:'#c084fc'}[s.type]||'#fff';
    ctx.lineWidth=s.type==='parede'?5:4;ctx.lineCap='round';
    if(s.type==='secreta')ctx.setLineDash([7,6]);
    if(s.type==='janela')ctx.setLineDash([12,5]);
    ctx.beginPath();ctx.moveTo(s.a.x*W,s.a.y*H);ctx.lineTo(s.b.x*W,s.b.y*H);ctx.stroke();ctx.restore();
  });
  if(IMM.draft){
    ctx.save();ctx.strokeStyle='#ffd98a';ctx.lineWidth=4;ctx.setLineDash([8,6]);
    ctx.beginPath();ctx.moveTo(IMM.draft.a.x*W,IMM.draft.a.y*H);ctx.lineTo(IMM.draft.b.x*W,IMM.draft.b.y*H);ctx.stroke();ctx.restore();
  }
  drawImmWeather(ctx,W,H);
  updateObjectSound();
}
function drawImmWeather(ctx,W,H){
  var kind=ensureImmersion().weather;
  if(kind==='nenhum'||(S.settings&&S.settings.reducedMotion))return;
  var count=kind==='chuva'?90:kind==='neve'?70:26;
  if(W<520)count=Math.floor(count*0.6);
  if(IMM.particles.length!==count){
    IMM.particles=[];for(var i=0;i<count;i++)IMM.particles.push({x:Math.random()*W,y:Math.random()*H,s:0.5+Math.random(),ph:Math.random()*6.28});
  }
  var t=Date.now();
  IMM.particles.forEach(function(p){
    if(kind==='chuva'){p.y+=9*p.s;p.x+=2*p.s;ctx.strokeStyle='rgba(174,214,240,0.55)';ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-3,p.y+12*p.s);ctx.stroke()}
    else if(kind==='neve'){p.y+=0.8*p.s;p.x+=Math.sin(t/900+p.ph)*0.6;ctx.fillStyle='rgba(250,252,255,0.9)';ctx.beginPath();ctx.arc(p.x,p.y,1.5+p.s*1.6,0,6.2832);ctx.fill()}
    else{p.x+=0.35*p.s;var g=ctx.createRadialGradient(p.x,p.y,2,p.x,p.y,80*p.s+50);g.addColorStop(0,'rgba(214,230,226,0.14)');g.addColorStop(1,'rgba(214,230,226,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(p.x,p.y,80*p.s+50,0,6.2832);ctx.fill()}
    if(p.y>H+20){p.y=-20;p.x=Math.random()*W}if(p.x>W+160)p.x=-160;
  });
  if(!IMM.raf){
    IMM.raf=requestAnimationFrame(function(){IMM.raf=0;if(SHEET.open&&SHEET.tab==='mapa')drawImmersionOverlay()});
  }
}
function updateObjectSound(){
  var im=ensureImmersion();
  var mine=S.board.placed.filter(function(pl){return pl.ownerId===ME.playerId})[0];
  im.objects.filter(function(o){return o.sound&&o.sound!=='nenhum'}).forEach(function(o){
    var id='obj-'+o.id;
    var vol=0.45;
    if(mine){var p=tokenNormPos(mine);var dist=Math.hypot(p.x-o.x,p.y-o.y);vol=clamp(0.65-dist*1.4,0,0.65)}
    if(vol>0.03&&!SOUNDPAD.layers[id]){
      /* reaproveita a camada fogueira do SoundPad com volume por distância */
      try{startSoundLayer(o.sound,vol);SOUNDPAD.layers[id]=SOUNDPAD.layers[o.sound];delete SOUNDPAD.layers[o.sound]}catch(e){}
    }else if(SOUNDPAD.layers[id]&&SOUNDPAD.ctx){
      SOUNDPAD.layers[id].volume=vol;
      SOUNDPAD.layers[id].gain.gain.linearRampToValueAtTime(vol*0.16,SOUNDPAD.ctx.currentTime+0.2);
      if(vol<=0.03)stopSoundLayer(id);
    }
  });
}
/* ações da aba */
document.addEventListener('click',function(e){
  var btn=e.target.closest&&e.target.closest('[data-act^="imm-"]');if(!btn)return;
  var act=btn.dataset.act,id=btn.dataset.id,im=ensureImmersion();
  if(act==='imm-time'&&isHost()){im.timeOfDay=btn.dataset.value;S.ambience.light=im.timeOfDay==='noite'?'noite':im.timeOfDay==='tarde'?'entardecer':'dia';applyAmbience(true);immChanged()}
  else if(act==='imm-weather'&&isHost()){im.weather=btn.dataset.value;S.ambience.weather=im.weather;applyAmbience(true);immChanged()}
  else if(act==='imm-camera'){im.camera='cima';save();drawImmersionOverlay();renderSheetBody()}
  else if(act==='imm-vision'&&isHost()){im.vision=!im.vision;immChanged()}
  else if(act==='imm-roof'&&isHost()){im.roofAuto=!im.roofAuto;immChanged()}
  else if(act==='imm-tool'){IMM.tool=btn.dataset.value;IMM.placing=null;renderSheetBody();if(IMM.tool!=='mover')openSheet('mapa')}
  else if(act==='imm-place'){IMM.placing=btn.dataset.value;renderSheetBody();openSheet('mapa');toast('Toque no mapa para colocar.')}
  else if(act==='imm-door')immAction({type:'door-toggle',id:id});
  else if(act==='imm-retry')immRetryPending();
  else if(act==='imm-reveal'&&isHost()){var s=im.segments.filter(function(x){return x.id===id})[0];if(s){s.revealed=!s.revealed;immChanged()}}
  else if(act==='imm-seg-del'&&isHost()){im.segments=im.segments.filter(function(x){return x.id!==id});immChanged()}
  else if(act==='imm-obj-del'&&isHost()){im.objects=im.objects.filter(function(x){return x.id!==id});immChanged()}
  else if(act==='imm-portal-del'&&isHost()){im.portals=im.portals.filter(function(x){return x.id!==id});immChanged()}
  else if(act==='imm-portal-use')immAction({type:'portal-use',id:id});
  else if(act==='imm-doc-create'&&isHost()){
    var title=($('#imm-doc-title')||{}).value||'Documento sem título';
    var pages=String(($('#imm-doc-pages')||{}).value||'').split(/\n---\n/).map(function(x){return x.trim()}).filter(Boolean);
    if(!pages.length){toast('Escreva pelo menos uma página.');return}
    im.documents.push({id:uid('doc'),title:title.slice(0,70),kind:($('#imm-doc-kind')||{}).value||'livro',
      audience:($('#imm-doc-audience')||{}).value||'todos',pages:pages,delivered:false,at:Date.now()});
    immChanged();toast('Documento guardado. Entregue quando quiser revelar.');
  }
  else if(act==='imm-doc-deliver'&&isHost()){var d=im.documents.filter(function(x){return x.id===id})[0];if(d){d.delivered=!d.delivered;immChanged();toast(d.delivered?'Documento entregue.':'Documento recolhido.')}}
  else if(act==='imm-doc-del'&&isHost()){im.documents=im.documents.filter(function(x){return x.id!==id});immChanged()}
  else if(act==='imm-doc-open')openImmDocument(id);
  else if(act==='imm-doc-close'){var r=$('#fx-doc-reader');if(r)r.remove();IMM.docId=null}
  else if(act==='imm-doc-next'){IMM.page++;renderImmReader()}
  else if(act==='imm-doc-prev'){IMM.page--;renderImmReader()}
});
var _drawMapImm=drawMapCanvas;
drawMapCanvas=function(){_drawMapImm();requestAnimationFrame(drawImmersionOverlay)};
var _renderSheetBodyImm=renderSheetBody;
renderSheetBody=function(){_renderSheetBodyImm();if(SHEET.open&&SHEET.tab==='mapa')requestAnimationFrame(drawImmersionOverlay)};
ensureImmersion();
