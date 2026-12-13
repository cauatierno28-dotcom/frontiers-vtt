/* ============================================================
   MAPA DO MESTRE + GRIDS — o mestre importa a foto do mapa,
   os jogadores veem ao vivo. Todos os grids ficam guardados
   aqui: um toque aplica, um botão faz aparecer/sumir para
   todo mundo, e cada grid é customizável sobre a foto.
   ============================================================ */
function newGridPreset(name,over){
  return Object.assign({id:uid('grid'),name:name||'Novo grid',type:'quadrada',cols:16,
    offsetX:0,offsetY:0,color:'#ffffff',width:1.2,opacity:0.4,dash:'solida',
    coords:false,snap:true},over||{});
}
function defaultGrids(){
  return [
    newGridPreset('Quadrado clássico',{type:'quadrada',cols:16,color:'#ffffff',opacity:0.4}),
    newGridPreset('Hexagonal',{type:'hex-ponta',cols:14,color:'#ffd98a',opacity:0.45}),
    newGridPreset('Grade fina (masmorra)',{type:'quadrada',cols:24,color:'#7cc7ff',opacity:0.35,dash:'tracejada'}),
    newGridPreset('Sem grade',{type:'livre',cols:16,opacity:0})
  ];
}
function ensureMap(){
  if(!S.map||typeof S.map!=='object')S.map={image:null,name:'',w:0,h:0,visible:true,activeGridId:null,grids:[],pins:[]};
  if(!Array.isArray(S.map.grids)||!S.map.grids.length)S.map.grids=defaultGrids();
  if(!S.map.grids.some(function(g){return g.id===S.map.activeGridId}))S.map.activeGridId=S.map.grids[0].id;
  if(!Array.isArray(S.map.pins))S.map.pins=[];
  return S.map;
}
function activeGrid(){
  var m=ensureMap();
  return m.grids.filter(function(g){return g.id===m.activeGridId})[0]||m.grids[0];
}
function broadcastMap(){
  if(!isHost())return;
  if(curtainActive())return; /* preparando em segredo: nada do próximo mapa viaja */
  var m=ensureMap();
  broadcastFiltered(function(){return{kind:'fx-map',map:m}});
}
function receiveMap(map){
  if(!map||isHost())return;
  S.map=map;ensureMap();save();
  if(SHEET.open&&SHEET.tab==='mapa')renderSheetBody();
  else toast('O mestre atualizou o mapa'+(S.map.visible?' (grid visível)':' (grid escondido)')+'.');
}
function processMapFile(file){
  if(!file)return;
  if(['image/png','image/jpeg','image/webp'].indexOf(file.type)<0){toast('Envie uma imagem PNG, JPEG ou WebP do mapa.');return}
  if(file.size>20*1024*1024){toast('Mapa grande demais (máx. 20 MB).');return}
  var reader=new FileReader();
  reader.onload=function(){
    var img=new Image();
    img.onload=function(){
      var max=1600,scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));
      var w=Math.round(img.naturalWidth*scale),h=Math.round(img.naturalHeight*scale);
      var canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
      canvas.getContext('2d').drawImage(img,0,0,w,h);
      var m=ensureMap();
      m.image=canvas.toDataURL('image/jpeg',0.82);
      m.w=w;m.h=h;
      m.name=String(file.name||'Mapa do mestre').replace(/\.[^.]+$/,'').slice(0,60)||'Mapa do mestre';
      save();broadcastMap();renderSheetBody();
      toast(isHost()?(curtainActive()?'Mapa preparado em segredo — os jogadores só veem quando você mostrar o tabuleiro.':'Mapa publicado — os jogadores já estão vendo. Ajuste o grid aqui embaixo.'):'Mapa carregado nesta tela.');
      if(!curtainActive())autoLog('Mapa importado: '+m.name);
    };
    img.onerror=function(){toast('Não consegui ler essa imagem de mapa.')};
    img.src=reader.result;
  };
  reader.readAsDataURL(file);
}
var MAPUI={align:false,tool:'mover',area:null,ruler:null,drag:null};
function mapGeom(canvas){
  var m=ensureMap(),g=activeGrid();
  var W=canvas.clientWidth||720;
  var aspect=m.w&&m.h?m.h/m.w:0.625;
  var H=Math.round(clamp(W*aspect,240,Math.round(window.innerHeight*0.72)));
  var cell=W/Math.max(4,g.cols||16);
  return{W:W,H:H,cell:cell,ox:(g.offsetX||0)*cell,oy:(g.offsetY||0)*cell,rows:H/cell};
}
function drawMapCanvas(){
  var canvas=$('#fx-map-canvas');if(!canvas)return;
  var m=ensureMap(),g=activeGrid();
  var dpr=Math.min(window.devicePixelRatio||1,2);
  var geom=mapGeom(canvas);
  canvas.style.height=geom.H+'px';
  canvas.width=geom.W*dpr;canvas.height=geom.H*dpr;
  var ctx=canvas.getContext('2d');ctx.scale(dpr,dpr);
  ctx.fillStyle='#0a1712';ctx.fillRect(0,0,geom.W,geom.H);
  function finish(){
    /* grid por cima da foto */
    if(m.visible&&g.type!=='livre'&&(g.opacity==null||g.opacity>0)){
      ctx.save();
      ctx.globalAlpha=g.opacity==null?0.4:g.opacity;
      ctx.strokeStyle=g.color||'#ffffff';ctx.lineWidth=g.width||1.2;
      ctx.setLineDash(g.dash==='tracejada'?[7,5]:g.dash==='pontilhada'?[1.5,5]:[]);
      if(g.type==='hex-ponta'||g.type==='hex-lado'){
        var pointy=g.type==='hex-ponta';
        var r=geom.cell/(pointy?Math.sqrt(3):2)*1.02;
        var hw=pointy?Math.sqrt(3)*r:2*r,hh=pointy?2*r:Math.sqrt(3)*r;
        var cols=Math.ceil(geom.W/(pointy?hw:hw*0.75))+2,rows=Math.ceil(geom.H/(pointy?hh*0.75:hh))+2;
        for(var hy=-1;hy<rows;hy++)for(var hx=-1;hx<cols;hx++){
          var cx=geom.ox+(pointy?hw*(hx+0.5*(hy&1)):hw*0.75*hx);
          var cy=geom.oy+(pointy?hh*0.75*hy:hh*(hy+0.5*(hx&1)));
          hexPath(ctx,cx,cy,r,pointy);ctx.stroke();
        }
      }else{
        ctx.beginPath();
        for(var x=geom.ox%geom.cell;x<=geom.W;x+=geom.cell){ctx.moveTo(x,0);ctx.lineTo(x,geom.H)}
        for(var y=geom.oy%geom.cell;y<=geom.H;y+=geom.cell){ctx.moveTo(0,y);ctx.lineTo(geom.W,y)}
        ctx.stroke();
        if(g.coords){
          ctx.setLineDash([]);ctx.globalAlpha=Math.min(1,(g.opacity||0.4)+0.35);
          ctx.fillStyle=g.color||'#fff';ctx.font='700 10px system-ui';ctx.textAlign='left';ctx.textBaseline='top';
          var ci=0;
          for(var cx2=geom.ox%geom.cell;cx2<geom.W;cx2+=geom.cell,ci++){
            var ri=0;
            for(var cy2=geom.oy%geom.cell;cy2<geom.H;cy2+=geom.cell,ri++){
              ctx.fillText(String.fromCharCode(65+(ci%26))+(ri+1),cx2+3,cy2+2);
            }
          }
        }
      }
      ctx.restore();
    }
    /* camada interativa: telhado/copa por cima do mapa (plugin) */
    if(pluginOn('camadas')&&m.overlay&&m.overlay.image&&m.overlay.visible){
      var ovImg=drawMapCanvas._overlay;
      if(!ovImg||ovImg.src!==m.overlay.image){
        ovImg=new Image();ovImg.src=m.overlay.image;
        ovImg.onload=function(){drawMapCanvas()};
        drawMapCanvas._overlay=ovImg;
      }
      if(ovImg.complete&&ovImg.naturalWidth){
        ctx.save();ctx.globalAlpha=m.overlay.opacity==null?0.92:m.overlay.opacity;
        ctx.drawImage(ovImg,0,0,geom.W,geom.H);ctx.restore();
      }
    }
    /* iluminação dinâmica (plugin): escuro com luz por token */
    if(pluginOn('iluminacao')&&m.image){
      ctx.save();
      ctx.fillStyle='rgba(3,6,16,0.82)';
      ctx.beginPath();ctx.rect(0,0,geom.W,geom.H);
      S.board.placed.forEach(function(pl){
        var px=geom.ox+(pl.x+0.5)*geom.cell,py=geom.oy+(pl.y+0.5)*geom.cell;
        ctx.moveTo(px+geom.cell*3.2,py);
        ctx.arc(px,py,geom.cell*3.2,0,6.2832,true);
      });
      ctx.fill('evenodd');
      S.board.placed.forEach(function(pl){
        var px=geom.ox+(pl.x+0.5)*geom.cell,py=geom.oy+(pl.y+0.5)*geom.cell;
        var glow=ctx.createRadialGradient(px,py,0,px,py,geom.cell*3.2);
        glow.addColorStop(0,'rgba(255,190,90,0.20)');glow.addColorStop(1,'rgba(255,190,90,0)');
        ctx.fillStyle=glow;ctx.beginPath();ctx.arc(px,py,geom.cell*3.2,0,6.2832);ctx.fill();
      });
      ctx.restore();
    }
    /* névoa de guerra (plugin): escurece longe dos tokens */
    if(pluginOn('nevoa')&&m.image){
      ctx.save();
      ctx.fillStyle='rgba(4,8,14,0.78)';
      ctx.beginPath();ctx.rect(0,0,geom.W,geom.H);
      S.board.placed.forEach(function(pl){
        var px=geom.ox+(pl.x+0.5)*geom.cell,py=geom.oy+(pl.y+0.5)*geom.cell;
        ctx.moveTo(px+geom.cell*2.6,py);
        ctx.arc(px,py,geom.cell*2.6,0,6.2832,true);
      });
      ctx.fill('evenodd');ctx.restore();
    }
    /* área de efeito / régua (plugins) */
    if(MAPUI.area){
      var a=MAPUI.area;
      ctx.save();ctx.fillStyle='rgba(224,154,84,0.22)';ctx.strokeStyle='#eda45e';ctx.lineWidth=2.2;ctx.setLineDash([8,5]);
      ctx.beginPath();
      if(a.shape==='cone'){ctx.moveTo(a.x,a.y);ctx.arc(a.x,a.y,a.r,a.ang-Math.PI/6,a.ang+Math.PI/6);ctx.closePath()}
      else if(a.shape==='linha'){ctx.translate(a.x,a.y);ctx.rotate(a.ang);ctx.rect(0,-geom.cell/2,a.r,geom.cell)}
      else ctx.arc(a.x,a.y,a.r,0,6.2832);
      ctx.fill();ctx.stroke();ctx.setLineDash([]);
      ctx.fillStyle='#ffd98a';ctx.font='800 13px system-ui';ctx.textAlign='center';
      ctx.fillText((a.r/geom.cell).toFixed(1).replace('.',',')+' casas',a.x,a.y-a.r-8);
      ctx.restore();
    }
    if(MAPUI.ruler){
      var ru=MAPUI.ruler;
      ctx.save();ctx.strokeStyle='#7cc7ff';ctx.lineWidth=3;ctx.setLineDash([7,5]);
      ctx.beginPath();ctx.moveTo(ru.x0,ru.y0);ctx.lineTo(ru.x1,ru.y1);ctx.stroke();ctx.setLineDash([]);
      var dist=Math.hypot(ru.x1-ru.x0,ru.y1-ru.y0)/geom.cell;
      ctx.fillStyle='#bfe6ff';ctx.font='800 13px system-ui';ctx.textAlign='center';
      ctx.fillText(dist.toFixed(1).replace('.',',')+' casas',(ru.x0+ru.x1)/2,(ru.y0+ru.y1)/2-8);
      ctx.restore();
    }
    /* notas adesivas (plugin) */
    if(pluginOn('notas-adesivas')){
      (m.pins||[]).forEach(function(pin){
        var px=geom.ox+(pin.x+0.5)*geom.cell,py=geom.oy+(pin.y+0.5)*geom.cell;
        ctx.save();
        ctx.fillStyle=pin.color||'#e8b64c';
        ctx.beginPath();ctx.arc(px,py,11,0,6.2832);ctx.fill();
        ctx.strokeStyle='rgba(0,0,0,0.5)';ctx.stroke();
        ctx.fillStyle='#1d1005';ctx.font='900 12px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.fillText('!',px,py+0.5);
        if(pin.text){
          ctx.font='700 11.5px system-ui';
          var tw=ctx.measureText(pin.text).width+14;
          ctx.fillStyle='rgba(10,23,18,0.92)';rr(ctx,px-tw/2,py+14,tw,20,7);ctx.fill();
          ctx.fillStyle='#f2ead8';ctx.fillText(pin.text,px,py+24.5);
        }
        ctx.restore();
      });
    }
    /* tokens (fotos importadas) — espelho oculto nunca desenha
       para jogador (sigilo), mesmo se sobrar de uma versão antiga */
    S.board.placed.forEach(function(pl){
      if(pl.hidden&&!isHost())return;
      var tk=S.tokens.filter(function(t){return t.id===pl.tokenId})[0]||pl.snapshot||{};
      var px=geom.ox+(pl.x+0.5)*geom.cell,py=geom.oy+(pl.y+0.5)*geom.cell;
      var rad=geom.cell*0.44*(tk.sizeHouses||1);
      ctx.save();
      ctx.shadowColor='rgba(0,0,0,0.6)';ctx.shadowBlur=10;ctx.shadowOffsetY=4;
      ctx.beginPath();ctx.arc(px,py,rad,0,6.2832);ctx.fillStyle='#10231b';ctx.fill();
      ctx.shadowBlur=0;ctx.shadowOffsetY=0;
      if(tk.image){
        var im=drawMapCanvas._imgs&&drawMapCanvas._imgs[tk.id];
        if(!im||im.src!==tk.image){
          im=new Image();im.src=tk.image;
          im.onload=function(){drawMapCanvas()};
          drawMapCanvas._imgs=drawMapCanvas._imgs||{};drawMapCanvas._imgs[tk.id]=im;
        }
        if(im.complete&&im.naturalWidth){
          ctx.save();ctx.beginPath();ctx.arc(px,py,rad,0,6.2832);ctx.clip();
          ctx.drawImage(im,px-rad,py-rad,rad*2,rad*2);ctx.restore();
        }
      }else{
        ctx.fillStyle='#f2ead8';ctx.font='900 '+Math.round(rad)+'px Georgia,serif';
        ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.fillText(String(tk.name||'?').slice(0,1).toUpperCase(),px,py+1);
      }
      ctx.beginPath();ctx.arc(px,py,rad,0,6.2832);
      ctx.strokeStyle=tk.frameColor||'#c47b3a';ctx.lineWidth=Math.max(2,tk.frameWidth||3);ctx.stroke();
      if(pl.locked){ctx.fillStyle='#ffd98a';ctx.font='12px system-ui';ctx.textAlign='center';ctx.fillText('trava',px,py-rad-6)}
      /* barra de vida sobre o token (plugin) */
      if(pluginOn('barras-vida')&&tk.maxHp){
        var bw=rad*1.7,bx=px-bw/2,by=py+rad+4;
        ctx.fillStyle='rgba(0,0,0,0.65)';rr(ctx,bx-1,by-1,bw+2,8,4);ctx.fill();
        var ratio=clamp((tk.hp||0)/tk.maxHp,0,1);
        ctx.fillStyle=ratio>0.5?'#3fae6a':ratio>0.25?'#e8b64c':'#e05c4a';
        if(ratio>0){rr(ctx,bx,by,bw*ratio,6,3);ctx.fill()}
      }
      if(tk.name){
        ctx.font='800 11.5px system-ui';ctx.textAlign='center';
        var nw=ctx.measureText(tk.name).width+12;
        ctx.fillStyle='rgba(10,23,18,0.88)';rr(ctx,px-nw/2,py+rad+(pluginOn('barras-vida')&&tk.maxHp?14:5),nw,17,6);ctx.fill();
        ctx.fillStyle='#f2ead8';ctx.textBaseline='middle';
        ctx.fillText(tk.name,px,py+rad+(pluginOn('barras-vida')&&tk.maxHp?22.5:13.5));
      }
      ctx.restore();
    });
    canvas._geom=geom;
  }
  if(m.image){
    var img=drawMapCanvas._img;
    if(!img||img.src!==m.image){
      img=new Image();img.src=m.image;
      img.onload=function(){drawMapCanvas()};
      drawMapCanvas._img=img;
      ctx.fillStyle='#a9bfae';ctx.font='700 14px system-ui';ctx.textAlign='center';
      ctx.fillText('Carregando o mapa…',geom.W/2,geom.H/2);
    }else if(img.complete&&img.naturalWidth){
      ctx.drawImage(img,0,0,geom.W,geom.H);
    }
  }else{
    ctx.strokeStyle='rgba(237,164,94,0.35)';ctx.setLineDash([8,7]);ctx.lineWidth=1.6;
    rr(ctx,14,14,geom.W-28,geom.H-28,16);ctx.stroke();ctx.setLineDash([]);
    ctx.fillStyle='#a9bfae';ctx.font='700 15px system-ui';ctx.textAlign='center';
    ctx.fillText(isHost()?'Importe a foto do mapa ↑':'Aguardando o mapa do mestre…',geom.W/2,geom.H/2);
  }
  finish();
}
function bindMapCanvas(){
  var canvas=$('#fx-map-canvas');if(!canvas||canvas.dataset.bound)return;
  canvas.dataset.bound='1';
  drawMapCanvas();
  function pos(e){
    var rect=canvas.getBoundingClientRect();
    return{x:e.clientX-rect.left,y:e.clientY-rect.top};
  }
  function cellAt(p){
    var geom=canvas._geom||mapGeom(canvas);
    return{x:(p.x-geom.ox)/geom.cell-0.5,y:(p.y-geom.oy)/geom.cell-0.5,geom:geom};
  }
  canvas.addEventListener('pointerdown',function(e){
    var p=pos(e),geom=canvas._geom||mapGeom(canvas),m=ensureMap(),g=activeGrid();
    canvas.setPointerCapture&&canvas.setPointerCapture(e.pointerId);
    if(MAPUI.tool==='area'&&pluginOn('area-efeito')){
      MAPUI.drag={kind:'area',x:p.x,y:p.y};
      MAPUI.area={x:p.x,y:p.y,r:0,ang:0,shape:MAPUI.areaShape||'circulo'};
      return;
    }
    if(MAPUI.tool==='regua'&&pluginOn('regua')){
      MAPUI.drag={kind:'regua'};
      MAPUI.ruler={x0:p.x,y0:p.y,x1:p.x,y1:p.y};
      return;
    }
    if(MAPUI.tool==='pin'&&pluginOn('notas-adesivas')&&isHost()){
      var c=cellAt(p);
      var textEl=$('#fx-pin-text');
      m.pins.push({id:uid('pin'),x:Math.round(c.x),y:Math.round(c.y),
        text:textEl?textEl.value.trim().slice(0,60):'',color:'#e8b64c'});
      if(textEl)textEl.value='';
      save();broadcastMap();drawMapCanvas();renderSheetBody();
      return;
    }
    /* token sob o dedo? */
    var hit=null;
    S.board.placed.forEach(function(pl){
      var px=geom.ox+(pl.x+0.5)*geom.cell,py=geom.oy+(pl.y+0.5)*geom.cell;
      if(Math.hypot(p.x-px,p.y-py)<=geom.cell*0.55)hit=pl;
    });
    if(hit&&!MAPUI.align){
      if(S.board.paused&&!isHost()){toast('Mesa pausada pelo mestre.');return}
      if(hit.locked||S.board.locked){toast('Peça travada.');return}
      if(!isHost()&&hit.ownerId&&hit.ownerId!==ME.playerId){toast('Esse token é de outra pessoa.');return}
      MAPUI.drag={kind:'token',pl:hit,dx:p.x-(geom.ox+(hit.x+0.5)*geom.cell),dy:p.y-(geom.oy+(hit.y+0.5)*geom.cell),moved:false};
      return;
    }
    if(MAPUI.align&&isHost()){
      MAPUI.drag={kind:'align',startX:p.x,startY:p.y,ox:g.offsetX||0,oy:g.offsetY||0};
    }
  });
  canvas.addEventListener('pointermove',function(e){
    if(!MAPUI.drag)return;
    var p=pos(e),geom=canvas._geom||mapGeom(canvas),g=activeGrid();
    var d=MAPUI.drag;
    if(d.kind==='token'){
      var c=cellAt({x:p.x-d.dx,y:p.y-d.dy});
      d.pl.x=c.x;d.pl.y=c.y;d.moved=true;
      drawMapCanvas();
    }else if(d.kind==='align'){
      g.offsetX=clamp(d.ox+(p.x-d.startX)/geom.cell,-2,2);
      g.offsetY=clamp(d.oy+(p.y-d.startY)/geom.cell,-2,2);
      drawMapCanvas();
      var oxEl=$('#gr-offset-x'),oyEl=$('#gr-offset-y');
      if(oxEl)oxEl.value=Math.round(g.offsetX*100);
      if(oyEl)oyEl.value=Math.round(g.offsetY*100);
    }else if(d.kind==='area'&&MAPUI.area){
      MAPUI.area.r=Math.hypot(p.x-d.x,p.y-d.y);
      MAPUI.area.ang=Math.atan2(p.y-d.y,p.x-d.x);
      drawMapCanvas();
    }else if(d.kind==='regua'&&MAPUI.ruler){
      MAPUI.ruler.x1=p.x;MAPUI.ruler.y1=p.y;
      drawMapCanvas();
    }
  });
  function endDrag(){
    var d=MAPUI.drag;MAPUI.drag=null;
    if(!d)return;
    var g=activeGrid();
    if(d.kind==='token'&&d.moved){
      if(g.snap&&g.type!=='livre'){d.pl.x=Math.round(d.pl.x);d.pl.y=Math.round(d.pl.y)}
      save();drawMapCanvas();
      if(isHost())broadcastBoard();
      else if(NET.hostConn)sendTo(NET.hostConn,{kind:'fx-move',placedId:d.pl.id,x:d.pl.x,y:d.pl.y,opId:uid('movimento')});
      /* Frente 12: mover na gaveta move a MESMA peça da cena */
      if(d.pl.coreMirror&&typeof fxCoreReady==='function'&&fxCoreReady()){
        var liveScene=fxLiveScene(CORE.campaign.state);
        var piece=liveScene&&(liveScene.tokens||[]).filter(function(t){return t.id===d.pl.tokenId})[0];
        if(piece){
          piece.x=Math.max(0,Math.min(liveScene.cols-(piece.size||1),d.pl.x));
          piece.y=Math.max(0,Math.min(liveScene.rows-(piece.size||1),d.pl.y));
          d.pl.x=piece.x;d.pl.y=piece.y;
          if(coreIsGm()){coreChanged();coreRender()}
          else coreSendAction({type:'move',tokenId:piece.id,x:piece.x,y:piece.y});
        }
      }
      autoLog('Token movido no mapa');
    }
    if(d.kind==='align'){save();broadcastMap();toast('Grid alinhado sobre a foto — já vale para todo mundo.')}
  }
  canvas.addEventListener('pointerup',endDrag);
  canvas.addEventListener('pointercancel',endDrag);
}
function tabMapa(){
  if(playerSeesCurtain()){
    return '<div class="fx-card" style="text-align:center;padding:34px 18px">'+
      '<h3>O mestre está preparando a próxima cena</h3>'+
      '<p class="fx-muted">O tabuleiro inteiro está oculto por enquanto — sem mapa, sem tokens, sem spoiler. '+
      'Quando o mestre mostrar, a nova cena aparece de uma vez.</p></div>';
  }
  var m=ensureMap(),g=activeGrid(),host=isHost();
  /* Frente 12: a gaveta edita mapa/grid, mas cena e peças são as
     mesmas do tabuleiro principal — destino sempre nomeado. */
  var dest=(typeof fxCoreReady==='function'&&fxCoreReady())
    ?fxPlaceDestination(CORE.campaign.state,coreIsGm()):null;
  if(dest&&typeof fxReconcilePlaced==='function')fxReconcilePlaced();
  var html='<div class="fx-card"><h3>'+(m.image?esc(m.name||'Mapa do mestre'):'Mapa do mestre')+'</h3>';
  if(dest){
    var hiddenCount=dest.scene.tokens.filter(function(t){return t.hidden}).length;
    html+='<p class="fx-muted">Você está editando o mapa e o grid da <strong>'+esc(dest.label)+'</strong> · grade da cena '+
      dest.scene.cols+'×'+dest.scene.rows+' · '+dest.scene.tokens.length+' peça(s)'+
      (host&&hiddenCount?' · '+hiddenCount+' oculta(s) dos jogadores':'')+
      '. As peças abaixo são as mesmas do tabuleiro principal.</p>';
  }
  if(host){
    html+='<label class="fx-dropzone" id="fx-map-dropzone">'+
      '<span class="fx-dropzone-plus" aria-hidden="true">+</span>'+
      '<strong>'+(m.image?'Trocar a foto do mapa':'Importar a foto do meu mapa')+'</strong>'+
      '<span class="fx-muted">os jogadores veem na hora, ao vivo</span>'+
      '<input type="file" id="fx-map-file" accept="image/png,image/jpeg,image/webp" hidden></label>';
  }else{
    html+='<p class="fx-muted">'+(m.image?'Mapa publicado pelo mestre — você vê o mesmo grid que ele.':'Quando o mestre importar o mapa, ele aparece aqui para você.')+'</p>';
  }
  html+='<div class="fx-mapwrap" style="margin-top:10px"><canvas id="fx-map-canvas" tabindex="0" aria-label="Mapa com grid e tokens"></canvas></div>';
  if(host){
    /* TABULEIRO INTEIRO (cortina) — separado das linhas do grid */
    html+='<div class="fx-curtain-box'+(curtainActive()?' on':'')+'">'+
      '<strong>Tabuleiro inteiro</strong>'+
      '<p class="fx-muted" style="margin:4px 0 10px">'+
        (curtainActive()
          ?'Oculto dos jogadores: eles veem a tela de espera, sem mapa, tokens ou spoiler. Troque a cena, o mapa e os tokens com calma — nada chega neles até você mostrar.'
          :'Visível para todo mundo. Oculte para preparar a próxima sala em segredo: os jogadores veem uma tela de espera e você continua vendo tudo.')+
      '</p>'+
      '<button type="button" class="fx-icon-btn fx-curtain-icon-btn'+(curtainActive()?' on':'')+'" data-act="curtain-toggle" aria-pressed="'+curtainActive()+'" aria-label="'+(curtainActive()?'Mostrar tabuleiro aos jogadores':'Ocultar tabuleiro dos jogadores')+'"'+fxTipAttrs(curtainActive()?'Mostrar tabuleiro':'Ocultar tabuleiro',curtainActive()?'Os jogadores voltam a ver a cena':'Esconde o tabuleiro inteiro, sem spoiler')+'>'+fxIcon(curtainActive()?'olho':'olhoCortado')+'</button></div>';
  }
  /* linhas do grid — aparecer / sumir (só as linhas, não o tabuleiro) */
  html+='<div class="fx-row" style="margin-top:10px;align-items:center">'+
    '<button type="button" class="fx-icon-btn fx-grid-toggle '+(m.visible?'on':'off')+'" data-act="map-grid-toggle" '+(host?'':'disabled')+
    ' aria-pressed="'+m.visible+'" aria-label="Linhas do grid '+(m.visible?'aparecendo — tocar para sumir':'escondidas — tocar para aparecer')+'"'+
    fxTipAttrs('Linhas do grid',m.visible?'Aparecendo — tocar some só as linhas':'Escondidas — tocar mostra as linhas')+'>'+fxIcon('grids')+'</button>'+
    '<span class="fx-muted">'+(m.visible?'Linhas do grid aparecendo':'Linhas do grid escondidas')+'</span></div>';
  if(!host)html+='<p class="fx-muted" style="text-align:center;margin:6px 0 0">Quem mostra e esconde as linhas do grid é o mestre.</p>';
  /* ferramentas do mapa (plugins) */
  var tools=[['mover','Mover tokens','mover']];
  if(pluginOn('regua'))tools.push(['regua','Régua','regua']);
  if(pluginOn('area-efeito'))tools.push(['area','Área de efeito','area']);
  if(pluginOn('notas-adesivas')&&host)tools.push(['pin','Nota adesiva','pin']);
  if(tools.length>1||host){
    html+='<div class="fx-row fx-map-tools" style="margin-top:10px" role="toolbar" aria-label="Ferramentas do mapa">'+
      tools.map(function(t){
        return '<button type="button" class="fx-icon-btn fx-tool-btn'+(MAPUI.tool===t[0]?' on':'')+'" data-act="map-tool" data-tool="'+t[0]+'" aria-pressed="'+(MAPUI.tool===t[0])+'" aria-label="Ferramenta: '+t[1]+'"'+fxTipAttrs(t[1])+'>'+fxIcon(t[2])+'</button>';
      }).join('')+
      (MAPUI.tool==='area'
        ?'<span class="core-tools-sep" aria-hidden="true"></span>'+
          [['circulo','Área em círculo'],['cone','Área em cone'],['linha','Área em linha']].map(function(s){
            return '<button type="button" class="fx-icon-btn fx-tool-btn'+((MAPUI.areaShape||'circulo')===s[0]?' on':'')+'" data-act="map-area-shape" data-shape="'+s[0]+'" aria-pressed="'+((MAPUI.areaShape||'circulo')===s[0])+'" aria-label="'+s[1]+'"'+fxTipAttrs(s[1])+'>'+fxIcon(s[0])+'</button>';
          }).join('')+
          '<button type="button" class="fx-icon-btn fx-tool-btn" data-act="map-area-clear" aria-label="Limpar área e régua do mapa"'+fxTipAttrs('Limpar área')+'>'+fxIcon('limpar')+'</button>':'')+
      '</div>';
    if(MAPUI.tool==='pin'){
      html+='<div class="fx-row" style="margin-top:8px"><input class="fx-input" id="fx-pin-text" placeholder="Texto da nota (ex.: armadilha aqui)" style="flex:1">'+
        '<span class="fx-muted">e toque no mapa</span></div>';
    }
  }
  if(dest){
    var scenePieces=dest.scene.tokens.filter(function(t){return host||!t.hidden});
    html+='<div class="fx-list" style="margin-top:10px">'+(scenePieces.length?scenePieces.map(function(t){
      return '<div class="fx-item"><div class="fx-row" style="justify-content:space-between"><span><strong>'+esc(t.name)+'</strong> '+
      '<span class="fx-muted">casa '+String.fromCharCode(65+Math.max(0,Math.round(t.x)))+(Math.round(t.y)+1)+
      (t.maxHp>0?' · '+t.hp+'/'+t.maxHp+' PV':'')+(t.hidden?' · oculta dos jogadores':'')+
      (dest.isLive?' · ao vivo':' · rascunho')+'</span></span></div></div>';
    }).join(''):'<p class="fx-muted">Nenhuma peça nesta cena ainda. Importe a foto do personagem em <button class="fx-btn small" data-act="open-sheet" data-tab="tokens">Tokens</button> e toque em “'+esc(dest.buttonLabel)+'”.</p>')+'</div>';
  }else if(S.board.placed.length){
    html+='<div class="fx-list" style="margin-top:10px">'+S.board.placed.map(function(pl){
      var tk=S.tokens.filter(function(t){return t.id===pl.tokenId})[0]||pl.snapshot||{};
      return '<div class="fx-item"><div class="fx-row" style="justify-content:space-between"><span><strong>'+esc(tk.name||'Peça')+'</strong> <span class="fx-muted">casa '+String.fromCharCode(65+Math.max(0,Math.round(pl.x)))+(Math.round(pl.y)+1)+'</span></span>'+
      '<span class="fx-row"><button class="fx-btn small" data-act="placed-hp" data-id="'+pl.id+'" data-amount="-5" aria-label="Tirar 5 de PV">−5 PV</button>'+
      '<button class="fx-btn small" data-act="placed-hp" data-id="'+pl.id+'" data-amount="-1" aria-label="Tirar 1 de PV">−1</button>'+
      '<button class="fx-btn small" data-act="placed-hp" data-id="'+pl.id+'" data-amount="1" aria-label="Curar 1 de PV">+1</button></span>'+
      (host?'<span class="fx-row">'+
      '<button type="button" class="fx-icon-btn fx-tool-btn" data-act="placed-lock" data-id="'+pl.id+'" aria-pressed="'+!!pl.locked+'" aria-label="'+(pl.locked?'Destravar':'Travar')+' a peça '+esc(tk.name||'token')+'"'+fxTipAttrs(pl.locked?'Destravar peça':'Travar peça')+'>'+fxIcon(pl.locked?'cadeadoAberto':'cadeado')+'</button>'+
      '<button type="button" class="fx-icon-btn fx-tool-btn danger" data-act="placed-remove" data-id="'+pl.id+'" aria-label="Retirar a peça '+esc(tk.name||'token')+' do mapa"'+fxTipAttrs('Retirar do mapa')+'>'+fxIcon('apagar')+'</button></span>':'')+'</div></div>';
    }).join('')+'</div>';
  }else{
    html+='<p class="fx-muted" style="margin-top:10px">Nenhum token no mapa. Importe a foto do personagem em <button class="fx-btn small" data-act="open-sheet" data-tab="tokens">Tokens</button> e toque em “Colocar no mapa”.</p>';
  }
  html+='</div>';
  