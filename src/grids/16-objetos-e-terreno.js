/* segundo dedo cancela a prévia e assume câmera/pinça */
      BOARD.preview=null;BOARD.painting=false;setMoveStatus('Pinça: prévia cancelada, câmera na mão.');
      var pts=Object.values(pointers);
      pinchStart={dist:Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y),z:BOARD.camera.z,
        cx:(pts[0].x+pts[1].x)/2,cy:(pts[0].y+pts[1].y)/2,camX:BOARD.camera.x,camY:BOARD.camera.y};
      redraw();return;
    }
    var pos=canvasCell(canvas,sc,e);
    BOARD.dragStart={x:e.clientX,y:e.clientY,cell:pos,pointerType:e.pointerType,button:e.button,space:spaceDown,moved:false};
    if(e.button===1||spaceDown||BOARD.tool==='camera'){BOARD.dragStart.camera=true;return}
    if((BOARD.mode==='jogar'||BOARD.tool==='mover')&&BOARD.tool!=='area'){
      var pl=placedAt(sc,pos);
      if(pl){startMovePreview(sc,pl,pos,e);return}
      if(BOARD.preview&&BOARD.preview.placedId){
        BOARD.preview.dest=[clamp(pos.x,0,sc.cols-1),clamp(pos.y,0,sc.rows-1)];
        updatePreviewRoute(sc);redraw();showMoveConfirm(sc);return;
      }
    }
    if(BOARD.tool==='regua'){
      BOARD.ruler={x0:pos.px,y0:pos.py,x1:pos.px,y1:pos.py,label:'0 '+sc.grid.unit,cell0:pos};
      return;
    }
    if(BOARD.tool==='area'){
      BOARD.area={x:clamp(pos.x,0,sc.cols-1),y:clamp(pos.y,0,sc.rows-1),shape:BOARD.areaShape,radius:1,angle:0};
      redraw();return;
    }
    if(BOARD.mode==='editar'){
      pushUndo(sc);BOARD.painting=true;BOARD.rectStart=pos;
      applyTool(sc,pos,e);redraw();
    }
  });
  canvas.addEventListener('pointermove',function(e){
    if(pointers[e.pointerId])pointers[e.pointerId]={x:e.clientX,y:e.clientY,type:e.pointerType};
    if(pinchStart&&Object.keys(pointers).length===2){
      var pts=Object.values(pointers);
      var dist=Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y);
      BOARD.camera.z=clamp(pinchStart.z*dist/Math.max(20,pinchStart.dist),0.35,3);
      BOARD.camera.x=pinchStart.camX+((pts[0].x+pts[1].x)/2-pinchStart.cx);
      BOARD.camera.y=pinchStart.camY+((pts[0].y+pts[1].y)/2-pinchStart.cy);
      redraw();return;
    }
    if(!BOARD.dragStart)return;
    var dx=e.clientX-BOARD.dragStart.x,dy=e.clientY-BOARD.dragStart.y;
    var threshold=BOARD.dragStart.pointerType==='touch'?8:4;
    if(Math.hypot(dx,dy)<threshold&&!BOARD.painting)return;
    BOARD.dragStart.moved=true;
    var pos=canvasCell(canvas,sc,e);
    if(BOARD.dragStart.camera){
      BOARD.camera.x+=dx-(BOARD.dragStart.lastDx||0);BOARD.camera.y+=dy-(BOARD.dragStart.lastDy||0);
      BOARD.dragStart.lastDx=dx;BOARD.dragStart.lastDy=dy;redraw();return;
    }
    if(BOARD.preview&&BOARD.preview.placedId){
      BOARD.snapOff=e.ctrlKey||e.metaKey||BOARD.snapOff&&false;
      BOARD.preview.px=pos.px;BOARD.preview.py=pos.py;
      BOARD.preview.dest=[clamp(pos.x,0,sc.cols-1),clamp(pos.y,0,sc.rows-1)];
      updatePreviewRoute(sc);redraw();showMoveConfirm(sc);return;
    }
    if(BOARD.ruler&&BOARD.tool==='regua'){
      BOARD.ruler.x1=pos.px;BOARD.ruler.y1=pos.py;
      var route=routeCells(BOARD.ruler.cell0.x,BOARD.ruler.cell0.y,clamp(pos.x,0,sc.cols-1),clamp(pos.y,0,sc.rows-1));
      BOARD.ruler.label=routeCost(sc,route)+' '+sc.grid.unit+' · '+(route.length-1)+' passo(s)';
      redraw();return;
    }
    if(BOARD.tool==='area'&&BOARD.area&&BOARD.dragStart){
      var adx=pos.fx-(BOARD.area.x+0.5),ady=pos.fy-(BOARD.area.y+0.5);
      BOARD.area.radius=clamp(Math.round(Math.hypot(adx,ady)*2)/2,0.5,30);
      BOARD.area.angle=Math.atan2(ady,adx);
      redraw();return;
    }
    if(BOARD.painting&&BOARD.mode==='editar'){
      if(BOARD.tool==='retangulo'||BOARD.tool==='linha'){
        redraw();
        var ctx=canvas.getContext('2d');var g=BOARD._geom;
        ctx.strokeStyle='#e8b64c';ctx.lineWidth=2;
        ctx.strokeRect(g.ox+BOARD.rectStart.x*g.cell,g.oy+BOARD.rectStart.y*g.cell,
          (pos.x-BOARD.rectStart.x+1)*g.cell,(pos.y-BOARD.rectStart.y+1)*g.cell);
      }else{applyTool(sc,pos,e);redraw()}
    }
  });
  function endPointer(e,cancelled){
    delete pointers[e.pointerId];
    if(Object.keys(pointers).length<2)pinchStart=null;
    if(cancelled){
      BOARD.preview=null;BOARD.ruler=null;BOARD.painting=false;BOARD.dragStart=null;
      setMoveStatus('Gesto cancelado — prévia descartada, nenhum custo.');redraw();return;
    }
    var pos=canvasCell(canvas,sc,e);
    if(BOARD.painting&&BOARD.mode==='editar'){
      if(BOARD.tool==='retangulo'&&BOARD.rectStart){
        for(var y=Math.min(BOARD.rectStart.y,pos.y);y<=Math.max(BOARD.rectStart.y,pos.y);y++)
          for(var x=Math.min(BOARD.rectStart.x,pos.x);x<=Math.max(BOARD.rectStart.x,pos.x);x++)paintCell(sc,x,y);
      }
      if(BOARD.tool==='linha'&&BOARD.rectStart){
        routeCells(BOARD.rectStart.x,BOARD.rectStart.y,pos.x,pos.y).forEach(function(pt){paintCell(sc,pt[0],pt[1])});
      }
      BOARD.painting=false;sc.updatedAt=Date.now();save();redraw();
    }
    if(BOARD.ruler&&BOARD.tool==='regua'){
      if(BOARD.fixedRulerMode){S.board.fixedRulers.push(Object.assign({},BOARD.ruler));BOARD.fixedRulerMode=false;save();toast('Régua fixada por comando próprio.')}
      BOARD.ruler=null;redraw();
    }
    if(BOARD.preview&&BOARD.preview.placedId&&BOARD.dragStart&&BOARD.dragStart.moved){
      confirmMove(sc);
    }
    BOARD.dragStart=null;
  }
  canvas.addEventListener('pointerup',function(e){endPointer(e,false)});
  canvas.addEventListener('pointercancel',function(e){endPointer(e,true)});
  canvas.addEventListener('lostpointercapture',function(e){if(BOARD.preview){BOARD.preview=null;redraw()}});
}
function placedAt(sc,pos){
  return S.board.placed.filter(function(pl){return pl.x===pos.x&&pl.y===pos.y})[0]||null;
}
function setMoveStatus(msg){var el=$('#fx-move-status');if(el)el.textContent=msg}
function startMovePreview(sc,pl,pos,e){
  var tk=S.tokens.filter(function(t){return t.id===pl.tokenId})[0]||pl.snapshot||{};
  if(S.board.paused&&!isHost()){setMoveStatus('Mesa pausada: consultar e câmera liberados; mover, não.');return}
  if(pl.locked||S.board.locked){setMoveStatus('Peça travada — a trava vale para mouse, toque, teclado e menu.');return}
  BOARD.preview={placedId:pl.id,origin:[pl.x,pl.y],dest:[pl.x,pl.y],route:[[pl.x,pl.y]],px:pos.px,py:pos.py,name:tk.name||'Peça'};
  BOARD.selected=pl.id;
  setMoveStatus('Movendo '+BOARD.preview.name+' — arraste ou toque no destino. Esc descarta.');
  var canvas=$('#fx-board');if(canvas&&canvas._redraw)canvas._redraw();
  showMoveConfirm(sc);
}
function updatePreviewRoute(sc){
  var p=BOARD.preview;if(!p)return;
  p.route=routeCells(p.origin[0],p.origin[1],p.dest[0],p.dest[1]);
  p.cost=routeCost(sc,p.route);
  p.blocked=false;
  for(var i=1;i<p.route.length;i++)if(wallBetween(sc,p.route[i-1],p.route[i]))p.blocked=true;
  var budget=S.board.budget;
  setMoveStatus(p.name+': '+p.cost+' '+sc.grid.unit+' de '+budget+' '+sc.grid.unit+' · restam '+Math.max(0,budget-p.cost)+' '+sc.grid.unit+
    (p.cost>budget?' · acima do movimento!':'')+(p.blocked?' · parede/porta fechada no caminho':''));
}
function showMoveConfirm(sc){
  var el=$('#fx-move-confirm');if(!el||!BOARD.preview)return;
  var p=BOARD.preview;
  el.innerHTML='<div class="fx-row" style="margin-top:8px"><span class="fx-pill copper">'+esc(p.name)+' → casa '+String.fromCharCode(65+p.dest[0])+(p.dest[1]+1)+' · custo '+p.cost+' '+esc(sc.grid.unit)+'</span>'+
    '<button class="fx-btn small primary" data-act="move-confirm">Confirmar movimento</button>'+
    '<button class="fx-btn small" data-act="move-cancel">Descartar prévia</button></div>';
}
function confirmMove(sc){
  var p=BOARD.preview;if(!p)return;
  var pl=S.board.placed.filter(function(x){return x.id===p.placedId})[0];
  if(!pl){BOARD.preview=null;return}
  if(p.blocked){setMoveStatus('Recusado: parede ou porta fechada no caminho. Posição restaurada.');BOARD.preview=null;refreshBoard();return}
  if(S.board.paused&&!isHost()){setMoveStatus('Recusado: mesa pausada.');BOARD.preview=null;refreshBoard();return}
  if(pl.locked||S.board.locked){setMoveStatus('Recusado: peça travada.');BOARD.preview=null;refreshBoard();return}
  var opId=uid('movimento');
  if(S.board.moves.some(function(m){return m.opId===opId}))return;
  pl.x=p.dest[0];pl.y=p.dest[1];
  S.board.moves.push({opId:opId,placedId:pl.id,who:ME.name,x:pl.x,y:pl.y,cost:p.cost,at:Date.now()});
  S.board.moves=S.board.moves.slice(-120);
  BOARD.lastMoveOp=opId;BOARD.preview=null;
  save();
  if(isHost())broadcastBoard();
  else if(NET.hostConn)sendTo(NET.hostConn,{kind:'fx-move',placedId:pl.id,x:pl.x,y:pl.y,opId:opId});
  setMoveStatus('Movimento confirmado uma única vez ('+opId.slice(-6)+'). Custo '+p.cost+' '+sc.grid.unit+'.');
  var el=$('#fx-move-confirm');if(el)el.innerHTML='';
  refreshBoard();
}
function refreshBoard(){var c=$('#fx-board');if(c&&c._redraw)c._redraw();else if(SHEET.open&&(SHEET.tab==='cenario'||SHEET.tab==='preparacao'))renderSheetBody()}
function paintCell(sc,x,y){
  if(x<0||y<0||x>=sc.cols||y>=sc.rows)return;
  var k=cellKey(x,y);
  if(BOARD.tool==='borracha'){delete sc.cells[k];return}
  sc.cells[k]=Object.assign({},sc.cells[k],{terrain:BOARD.terrain});
}
function placeStamp(sc,x,y,scatter){
  if(x<0||y<0||x>=sc.cols||y>=sc.rows)return;
  if(scatter&&Math.random()>0.62)return;
  var k=cellKey(x,y),c=sc.cells[k]||{};
  c.stamp=BOARD.stamp;
  c.stampSeed=Math.floor(Math.random()*99999);
  c.stampRot=BOARD.stampRot+(scatter?[0,0,45,90,180,270][Math.floor(Math.random()*6)]:0);
  c.stampScale=BOARD.stampScale*(scatter?0.8+Math.random()*0.5:1);
  if(!c.terrain)c.terrain='grama';
  sc.cells[k]=c;
}
function applyTool(sc,pos,e){
  if(pos.x<0||pos.y<0||pos.x>=sc.cols||pos.y>=sc.rows)return;
  var k=cellKey(pos.x,pos.y);
  var r=(BOARD.brush||1)-1;
  if(BOARD.tool==='terreno'||BOARD.tool==='borracha'||BOARD.tool==='carimbo'){
    for(var yy=pos.y-r;yy<=pos.y+r;yy++)for(var xx=pos.x-r;xx<=pos.x+r;xx++){
      if(BOARD.tool==='carimbo')placeStamp(sc,xx,yy,r>0);
      else if(BOARD.tool==='borracha'){
        if(e&&e.shiftKey&&xx===pos.x&&yy===pos.y){delete sc.walls[edgeAt(sc,pos)];delete sc.doors[edgeAt(sc,pos)]}
        else if(xx>=0&&yy>=0&&xx<sc.cols&&yy<sc.rows)delete sc.cells[cellKey(xx,yy)];
      }
      else paintCell(sc,xx,yy);
    }
  }
  else if(BOARD.tool==='rotulo'){
    var c=sc.cells[k]||{};
    var text=(BOARD.labelText||'').trim().slice(0,42);
    if(text)c.label=text;else delete c.label;
    if(!c.terrain&&text)c.terrain='chao';
    sc.cells[k]=c;
  }
  else if(BOARD.tool==='parede'){var ek=edgeAt(sc,pos);if(sc.walls[ek])delete sc.walls[ek];else sc.walls[ek]=true}
  else if(BOARD.tool==='porta'){var dk=edgeAt(sc,pos);sc.doors[dk]=sc.doors[dk]==='fechada'?'aberta':sc.doors[dk]==='aberta'?undefined:'fechada';if(!sc.doors[dk])delete sc.doors[dk]}
  else if(BOARD.tool==='balde'){
    var target=(sc.cells[k]&&sc.cells[k].terrain)||null,seen={},queue=[[pos.x,pos.y]];
    while(queue.length){
      var cur=queue.pop(),ck=cellKey(cur[0],cur[1]);
      if(seen[ck]||cur[0]<0||cur[1]<0||cur[0]>=sc.cols||cur[1]>=sc.rows)continue;seen[ck]=1;
      var curTerrain=(sc.cells[ck]&&sc.cells[ck].terrain)||null;
      if(curTerrain!==target)continue;
      sc.cells[ck]=Object.assign({},sc.cells[ck],{terrain:BOARD.terrain});
      queue.push([cur[0]+1,cur[1]],[cur[0]-1,cur[1]],[cur[0],cur[1]+1],[cur[0],cur[1]-1]);
    }
  }
}

/* ============================================================
   OBJETOS PINTADOS + TERRENO TEXTURIZADO (estilo Inkarnate)
   Cada carimbo é desenhado em canvas com sombra, gradiente,
   detalhe e variação por semente — nada de glifo chapado.
   ============================================================ */
function fxRng(seed){
  var a=(seed>>>0)||1;
  return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
}
function cellSeed(x,y,extra){return (Math.imul(x+1,73856093)^Math.imul(y+1,19349663)^Math.imul((extra||0)+7,83492791))>>>0}
function rr(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath()}
function poly(ctx,pts){ctx.beginPath();pts.forEach(function(p,i){i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1])});ctx.closePath()}
function circ(ctx,x,y,r){ctx.beginPath();ctx.arc(x,y,r,0,6.2832)}
function grad(ctx,x0,y0,x1,y1,stops){var g=ctx.createLinearGradient(x0,y0,x1,y1);stops.forEach(function(s){g.addColorStop(s[0],s[1])});return g}
function rgrad(ctx,x,y,r,stops){var g=ctx.createRadialGradient(x-r*0.35,y-r*0.4,r*0.1,x,y,r);stops.forEach(function(s){g.addColorStop(s[0],s[1])});return g}

function paintTerrain(ctx,terrain,px,py,cell,seed){
  var rnd=fxRng(seed),u=cell;
  ctx.save();ctx.beginPath();ctx.rect(px,py,cell,cell);ctx.clip();
  var base={chao:['#41543c','#2e4030'],pedra:['#6a7078','#4c5158'],madeira:['#8a5f36','#6d4826'],
    agua:['#256d8f','#14425e'],lava:['#3a2018','#241210'],grama:['#3d7a3c','#2a5c2e'],
    areia:['#c9ab6e','#a98c52'],dificil:['#6e5a33','#524324'],vazio:['#0d1512','#070d0a'],
    terra:['#6d4f30','#513a22'],estrada:['#9a7c50','#7d633c'],neve:['#e8f0f4','#c3d4de'],
    pantano:['#3d5c3a','#263d2c'],marmore:['#d8d2c4','#b3ab98'],tapete:['#7d2430','#5c1822'],
    caverna:['#3c3f4a','#262833']}[terrain]||['#3a4a3f','#2c3a30'];
  ctx.fillStyle=grad(ctx,px,py,px+u,py+u,[[0,base[0]],[1,base[1]]]);
  ctx.fillRect(px,py,cell,cell);
  /* manchas orgânicas que quebram o bloco chapado */
  for(var i=0;i<7;i++){
    ctx.fillStyle=rnd()>0.5?'rgba(255,255,255,0.05)':'rgba(0,0,0,0.09)';
    ctx.beginPath();ctx.ellipse(px+rnd()*u,py+rnd()*u,u*(0.14+rnd()*0.3),u*(0.08+rnd()*0.18),rnd()*3,0,6.2832);ctx.fill();
  }
  var j,k,x,y;
  if(terrain==='pedra'||terrain==='marmore'){
    var n=2,s=u/n;
    for(var a=0;a<n;a++)for(var b=0;b<n;b++){
      var tone=rnd()*0.16-0.08;
      ctx.fillStyle=terrain==='marmore'?'rgba(255,252,240,'+(0.25+tone)+')':'rgba(255,255,255,'+(0.10+tone)+')';
      rr(ctx,px+a*s+1.5,py+b*s+1.5,s-3,s-3,3);ctx.fill();
      ctx.strokeStyle='rgba(0,0,0,0.35)';ctx.lineWidth=1;ctx.stroke();
      ctx.strokeStyle='rgba(255,255,255,0.20)';ctx.beginPath();
      ctx.moveTo(px+a*s+3,py+b*s+2.5);ctx.lineTo(px+(a+1)*s-3,py+b*s+2.5);ctx.stroke();
    }
    if(terrain==='marmore'){ctx.strokeStyle='rgba(120,110,90,0.5)';for(j=0;j<3;j++){ctx.beginPath();x=px+rnd()*u;y=py;ctx.moveTo(x,y);for(k=0;k<4;k++){x+=(rnd()-0.5)*u*0.3;y+=u/4;ctx.lineTo(x,y)}ctx.stroke()}}
    else{ctx.strokeStyle='rgba(0,0,0,0.4)';for(j=0;j<2;j++){ctx.beginPath();x=px+rnd()*u;y=py+rnd()*u;ctx.moveTo(x,y);ctx.lineTo(x+(rnd()-0.5)*u*0.5,y+(rnd()-0.5)*u*0.5);ctx.stroke()}}
  }
  if(terrain==='madeira'){
    var planks=4,ph=u/planks;
    for(var p=0;p<planks;p++){
      ctx.fillStyle='rgba('+(rnd()>0.5?'255,220,170':'0,0,0')+','+(0.05+rnd()*0.08)+')';
      ctx.fillRect(px,py+p*ph,cell,ph);
      ctx.fillStyle='rgba(30,16,6,0.65)';ctx.fillRect(px,py+p*ph,cell,1.4);
      ctx.strokeStyle='rgba(60,36,14,0.55)';ctx.lineWidth=1;
      for(j=0;j<3;j++){ctx.beginPath();var gy=py+p*ph+ph*(0.25+rnd()*0.5);ctx.moveTo(px,gy);
        ctx.bezierCurveTo(px+u*0.3,gy+(rnd()-0.5)*3,px+u*0.7,gy+(rnd()-0.5)*3,px+u,gy);ctx.stroke()}
      ctx.fillStyle='rgba(20,12,6,0.8)';
      circ(ctx,px+u*0.08,py+p*ph+ph/2,1.4);ctx.fill();circ(ctx,px+u*0.92,py+p*ph+ph/2,1.4);ctx.fill();
      var joint=px+u*(0.3+rnd()*0.4);ctx.fillStyle='rgba(30,16,6,0.5)';ctx.fillRect(joint,py+p*ph,1.4,ph);
    }
  }
  if(terrain==='agua'||terrain==='pantano'){
    ctx.strokeStyle=terrain==='agua'?'rgba(190,230,250,0.55)':'rgba(170,220,170,0.35)';
    ctx.lineWidth=Math.max(1,u*0.025);
    for(j=0;j<5;j++){y=py+u*(0.12+rnd()*0.8);x=px+rnd()*u*0.5;
      ctx.beginPath();ctx.arc(x,y,u*0.14,Math.PI*1.08,Math.PI*1.92);ctx.stroke();
      ctx.beginPath();ctx.arc(x+u*0.28,y,u*0.14,Math.PI*1.08,Math.PI*1.92);ctx.stroke()}
    if(terrain==='pantano'){for(j=0;j<3;j++){x=px+rnd()*u;y=py+rnd()*u;
      ctx.fillStyle='#4d7d3d';circ(ctx,x,y,u*0.09);ctx.fill();
      ctx.fillStyle=base[1];poly(ctx,[[x,y],[x+u*0.09,y-u*0.03],[x+u*0.09,y+u*0.04]]);ctx.fill();
      if(rnd()>0.6){ctx.fillStyle='#e8a7c3';circ(ctx,x,y,u*0.03);ctx.fill()}}}
    else{ctx.fillStyle='rgba(255,255,255,0.5)';for(j=0;j<8;j++){circ(ctx,px+rnd()*u,py+rnd()*u,1);ctx.fill()}}
  }
  if(terrain==='lava'){
    ctx.shadowColor='#ff7a26';ctx.shadowBlur=u*0.12;
    ctx.strokeStyle='#ff8a2a';ctx.lineWidth=Math.max(1.4,u*0.035);
    for(j=0;j<4;j++){ctx.beginPath();x=px+rnd()*u;y=py;ctx.moveTo(x,y);
      for(k=0;k<4;k++){x+=(rnd()-0.5)*u*0.45;y+=u/4;ctx.lineTo(x,y)}ctx.stroke()}
    ctx.shadowBlur=0;ctx.strokeStyle='#ffd23e';ctx.lineWidth=1;
    for(j=0;j<3;j++){ctx.beginPath();x=px+rnd()*u;y=py+rnd()*u;ctx.moveTo(x,y);ctx.lineTo(x+(rnd()-0.5)*u*0.6,y+(rnd()-0.5)*u*0.6);ctx.stroke()}
    for(j=0;j<5;j++){ctx.fillStyle='rgba(20,10,8,0.85)';ctx.beginPath();
      ctx.ellipse(px+rnd()*u,py+rnd()*u,u*0.16,u*0.1,rnd()*3,0,6.2832);ctx.fill()}
  }
  if(terrain==='grama'||terrain==='chao'){
    ctx.lineWidth=Math.max(1,u*0.022);
    for(j=0;j<42;j++){x=px+rnd()*u;y=py+rnd()*u;var h=u*(0.08+rnd()*0.13);
      ctx.strokeStyle=rnd()>0.4?'rgba(140,220,120,0.55)':'rgba(30,70,30,0.7)';
      ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+(rnd()-0.5)*4,y-h*0.6,x+(rnd()-0.5)*6,y-h);ctx.stroke()}
    if(terrain==='grama'&&rnd()>0.45){for(j=0;j<3;j++){ctx.fillStyle=['#f2e6a2','#e8a7c3','#ffffff'][j%3];
      circ(ctx,px+rnd()*u,py+rnd()*u,Math.max(1.2,u*0.028));ctx.fill()}}
  }
  if(terrain==='areia'||terrain==='neve'||terrain==='estrada'||terrain==='terra'){
    ctx.strokeStyle=terrain==='neve'?'rgba(255,255,255,0.8)':'rgba(0,0,0,0.18)';
    ctx.lineWidth=Math.max(1,u*0.03);
    for(j=0;j<4;j++){y=py+u*(0.15+j*0.24+rnd()*0.08);ctx.beginPath();
      ctx.moveTo(px,y);ctx.bezierCurveTo(px+u*0.3,y-u*0.07,px+u*0.7,y+u*0.07,px+u,y);ctx.stroke()}
    if(terrain==='estrada'){ctx.strokeStyle='rgba(70,50,26,0.55)';ctx.lineWidth=u*0.07;
      [0.3,0.7].forEach(function(f){ctx.beginPath();ctx.moveTo(px+u*f,py);ctx.lineTo(px+u*f,py+u);ctx.stroke()})}
    for(j=0;j<16;j++){ctx.fillStyle=terrain==='neve'?'rgba(255,255,255,0.9)':'rgba(60,42,20,0.35)';
      circ(ctx,px+rnd()*u,py+rnd()*u,Math.max(0.8,u*0.02));ctx.fill()}
  }
  if(terrain==='dificil'||terrain==='caverna'){
    for(j=0;j<9;j++){x=px+rnd()*u;y=py+rnd()*u;var r=u*(0.05+rnd()*0.09);
      ctx.fillStyle=rgrad(ctx,x,y,r,[[0,'#9aa0a8'],[1,'#4c5158']]);
      poly(ctx,[[x-r,y+r*0.6],[x-r*0.4,y-r*0.7],[x+r*0.5,y-r],[x+r,y+r*0.5],[x+r*0.2,y+r*0.8]]);ctx.fill();
      ctx.strokeStyle='rgba(0,0,0,0.4)';ctx.lineWidth=1;ctx.stroke()}
    if(terrain==='dificil'){ctx.fillStyle='rgba(10,16,12,0.72)';rr(ctx,px+u*0.34,py+u*0.38,u*0.32,u*0.24,4);ctx.fill();
      ctx.fillStyle='#ffd98a';ctx.font='900 '+Math.max(9,u*0.17)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText('2m',px+u/2,py+u/2+0.5)}
  }
  if(terrain==='tapete'){
    ctx.strokeStyle='rgba(232,182,76,0.85)';ctx.lineWidth=Math.max(1.4,u*0.035);
    ctx.strokeRect(px+u*0.07,py+u*0.07,u*0.86,u*0.86);
    ctx.strokeStyle='rgba(232,182,76,0.45)';ctx.lineWidth=1;
    ctx.strokeRect(px+u*0.15,py+u*0.15,u*0.7,u*0.7);
    ctx.save();ctx.translate(px+u/2,py+u/2);ctx.rotate(Math.PI/4);
    ctx.strokeStyle='rgba(240,200,110,0.8)';ctx.strokeRect(-u*0.16,-u*0.16,u*0.32,u*0.32);ctx.restore();
    for(j=0;j<4;j++){ctx.fillStyle='rgba(240,200,110,0.75)';
      circ(ctx,px+u*(j%2?0.85:0.15),py+u*(j<2?0.15:0.85),Math.max(1.4,u*0.03));ctx.fill()}
  }
  if(terrain==='vazio'){
    ctx.fillStyle='rgba(200,225,255,0.5)';
    for(j=0;j<6;j++){circ(ctx,px+rnd()*u,py+rnd()*u,0.9);ctx.fill()}
  }
  /* luz de cima + sombra de baixo: profundidade sem custo */
  ctx.fillStyle=grad(ctx,px,py,px,py+u,[[0,'rgba(255,244,214,0.07)'],[0.5,'rgba(255,244,214,0)'],[1,'rgba(0,0,0,0.14)']]);
  ctx.fillRect(px,py,cell,cell);
  ctx.restore();
}

var STAMP_GLOW={tocha:1,fogueira:1,cristal:1,altar:1,portal:1,lareira:1,caldeirao:1,runa:1};
function drawStampPainted(ctx,id,cx,cy,size,rot,seed){
  var rnd=fxRng(seed||1),u=size;
  ctx.save();ctx.translate(cx,cy);if(rot)ctx.rotate(rot*Math.PI/180);
  /* sombra de contato */
  ctx.fillStyle='rgba(0,0,0,0.38)';
  ctx.beginPath();ctx.ellipse(u*0.05,u*0.34,u*0.42,u*0.15,0,0,6.2832);ctx.fill();
  if(STAMP_GLOW[id]){
    var glow=ctx.createRadialGradient(0,0,u*0.05,0,0,u*0.85);
    glow.addColorStop(0,'rgba(255,176,66,0.42)');glow.addColorStop(1,'rgba(255,176,66,0)');
    ctx.fillStyle=glow;circ(ctx,0,0,u*0.85);ctx.fill();
  }
  function wood(x,y,w,h,base){ctx.fillStyle=grad(ctx,x,y,x,y+h,[[0,base||'#9a6a3a'],[1,'#6d4826']]);rr(ctx,x,y,w,h,Math.min(4,w*0.12));ctx.fill();
    ctx.strokeStyle='rgba(40,22,8,0.6)';ctx.lineWidth=Math.max(1,u*0.02);ctx.stroke()}
  function stone(x,y,w,h){ctx.fillStyle=grad(ctx,x,y,x,y+h,[[0,'#8b929c'],[1,'#565d66']]);rr(ctx,x,y,w,h,3);ctx.fill();
    ctx.strokeStyle='rgba(20,24,30,0.55)';ctx.lineWidth=Math.max(1,u*0.02);ctx.stroke()}
  function flame(x,y,s){
    ctx.save();ctx.translate(x,y);
    var cols=[['#ff7a26',1],['#ffb03e',0.72],['#ffe08a',0.45]];
    cols.forEach(function(c){ctx.fillStyle=c[0];ctx.beginPath();
      ctx.moveTo(0,-s*c[1]);ctx.bezierCurveTo(s*0.42*c[1],-s*0.25*c[1],s*0.3*c[1],s*0.42*c[1],0,s*0.5*c[1]);
      ctx.bezierCurveTo(-s*0.3*c[1],s*0.42*c[1],-s*0.42*c[1],-s*0.25*c[1],0,-s*c[1]);ctx.fill()});
    ctx.restore();
  }
  function roof(w,h,colorA,colorB){
    