/* ============================================================
   FOTO VIRA PERSONAGEM — token com imagem própria, recorte,
   molduras e vistas (mapa, ficha, iniciativa, narrativa).
   ============================================================ */
var TOKEN_EDIT=null;
var SUGGESTIONS=['assets/art/retrato-cavaleiro.webp','assets/art/retrato-elfa.webp','assets/art/retrato-mago.webp','assets/art/retrato-cleriga.webp','assets/art/retrato-ladina.webp','assets/art/retrato-barbaro.webp','assets/art/retrato-bardo.webp','assets/art/retrato-anao.webp','assets/art/retrato-orc.webp','assets/art/retrato-draconato.webp','assets/art/retrato-goblin.webp','assets/art/retrato-necromante.webp'];
function newTokenDraft(existing){
  return Object.assign({id:uid('token'),name:'',kind:'heroi',released:true,ownerId:ME.playerId,ownerName:ME.name,
    image:null,original:null,shape:'circulo',frameColor:'#c47b3a',frameWidth:4,sizeHouses:1,direction:0,glow:false,
    indicators:true,hp:41,maxHp:41,crop:{zoom:1,x:0,y:0,rot:0},expressions:{}},existing?JSON.parse(JSON.stringify(existing)):{});
}
function processImageFile(file,cb){
  if(!file)return;
  if(['image/png','image/jpeg','image/webp'].indexOf(file.type)<0){toast('Formato não aceito: envie PNG, JPEG ou WebP. A imagem anterior foi preservada.');return}
  if(file.size>12*1024*1024){toast('Imagem grande demais (máx. 12 MB). A imagem anterior foi preservada.');return}
  var reader=new FileReader();
  reader.onload=function(){
    var img=new Image();
    img.onload=function(){
      if(img.naturalWidth<32||img.naturalHeight<32){toast('Imagem pequena demais para um token legível.');return}
      cb(reader.result,img.naturalWidth,img.naturalHeight);
    };
    img.onerror=function(){toast('Não consegui ler essa imagem. A anterior foi preservada — tente de novo.')};
    img.src=reader.result;
  };
  reader.readAsDataURL(file);
}
function renderCropPreview(){
  var canvas=$('#fx-crop-canvas');if(!canvas||!TOKEN_EDIT||!TOKEN_EDIT.original)return;
  var ctx=canvas.getContext('2d'),size=canvas.width;
  ctx.clearRect(0,0,size,size);
  var img=new Image();
  img.onload=function(){
    var crop=TOKEN_EDIT.crop;
    var scale=Math.max(size/img.naturalWidth,size/img.naturalHeight)*crop.zoom;
    ctx.save();
    ctx.beginPath();
    if(TOKEN_EDIT.shape==='circulo')ctx.arc(size/2,size/2,size/2-4,0,6.29);
    else if(TOKEN_EDIT.shape==='hexagono'){for(var i=0;i<6;i++){var a=Math.PI/6+i/3*Math.PI;var x=size/2+Math.cos(a)*(size/2-4),y=size/2+Math.sin(a)*(size/2-4);i?ctx.lineTo(x,y):ctx.moveTo(x,y)}ctx.closePath()}
    else ctx.rect(4,4,size-8,size-8);
    ctx.clip();
    ctx.translate(size/2+crop.x,size/2+crop.y);ctx.rotate(crop.rot*Math.PI/180);
    ctx.drawImage(img,-img.naturalWidth*scale/2,-img.naturalHeight*scale/2,img.naturalWidth*scale,img.naturalHeight*scale);
    ctx.restore();
    ctx.strokeStyle=TOKEN_EDIT.frameColor;ctx.lineWidth=TOKEN_EDIT.frameWidth;
    ctx.beginPath();
    if(TOKEN_EDIT.shape==='circulo')ctx.arc(size/2,size/2,size/2-4,0,6.29);
    else if(TOKEN_EDIT.shape==='hexagono'){for(var j=0;j<6;j++){var a2=Math.PI/6+j/3*Math.PI;var x2=size/2+Math.cos(a2)*(size/2-4),y2=size/2+Math.sin(a2)*(size/2-4);j?ctx.lineTo(x2,y2):ctx.moveTo(x2,y2)}ctx.closePath()}
    else ctx.rect(4,4,size-8,size-8);
    ctx.stroke();
    TOKEN_EDIT._preview=canvas.toDataURL('image/png');
  };
  img.src=TOKEN_EDIT.original;
}
function saveTokenDraft(){
  if(!TOKEN_EDIT)return;
  if(!TOKEN_EDIT.name.trim()){toast('Dê um nome ao personagem antes de salvar.');return}
  if(TOKEN_EDIT._preview)TOKEN_EDIT.image=TOKEN_EDIT._preview;
  if(!TOKEN_EDIT.image){toast('Escolha uma imagem (sua foto ou uma sugestão) antes de salvar.');return}
  var clean=JSON.parse(JSON.stringify(TOKEN_EDIT));delete clean._preview;
  var i=S.tokens.findIndex(function(t){return t.id===clean.id});
  if(i>=0){clean.hp=S.tokens[i].hp;clean.maxHp=S.tokens[i].maxHp;clean.ownerId=S.tokens[i].ownerId;S.tokens[i]=clean}
  else S.tokens.push(clean);
  save();toast('Token de '+clean.name+' salvo no seu acervo. PV e dono preservados.');
  TOKEN_EDIT=null;renderSheetBody();
}
function tokenViewsHtml(tk){
  var radius=tk.shape==='circulo'?'50%':tk.shape==='hexagono'?'18%':'12%';
  return '<div class="fx-tokenprev">'+
    '<figure><img src="'+esc(tk.image)+'" alt="Token de '+esc(tk.name)+' no mapa" style="width:84px;height:84px;border-radius:'+radius+';border-color:'+esc(tk.frameColor)+'"><figcaption>mapa</figcaption></figure>'+
    '<figure><img src="'+esc(tk.image)+'" alt="Retrato de ficha de '+esc(tk.name)+'" style="width:64px;height:80px;border-radius:10px;border-color:'+esc(tk.frameColor)+'"><figcaption>ficha</figcaption></figure>'+
    '<figure><img src="'+esc(tk.image)+'" alt="Miniatura de iniciativa de '+esc(tk.name)+'" style="width:38px;height:38px;border-radius:50%;border-color:'+esc(tk.frameColor)+'"><figcaption>iniciativa</figcaption></figure>'+
    '<figure><img src="'+esc(tk.image)+'" alt="Arte narrativa de '+esc(tk.name)+'" style="width:110px;height:74px;border-radius:12px;border-color:'+esc(tk.frameColor)+'"><figcaption>narrativa</figcaption></figure></div>';
}
/* ============================================================
   GRID, CENÁRIO E MOVIMENTAÇÃO — criar o cenário no próprio
   VTT: terreno, paredes, portas, objetos, decoração e carimbos
   na grade, com inspetor, calibração e movimento sem surpresas.
   ============================================================ */
var TERRAINS=[['grama','Grama','#2f6b3a'],['chao','Chão','#3a4a3f'],['terra','Terra','#6d4f30'],['estrada','Estrada','#9a7c50'],
  ['areia','Areia','#b89b62'],['pedra','Pedra','#565b63'],['madeira','Madeira','#7a5230'],['marmore','Mármore','#c9c2ae'],
  ['tapete','Tapete','#7d2430'],['agua','Água','#1d5f7a'],['pantano','Pântano','#3d5c3a'],['lava','Lava','#a83c1d'],
  ['neve','Neve','#d7e4ec'],['caverna','Caverna','#33363f'],['dificil','Difícil (2 m)','#6b5a2a'],['vazio','Vazio','#0a120e']];
var STAMPS=[
  ['arvore','Árvore','♣','Natureza'],['pinheiro','Pinheiro','▲','Natureza'],['arbusto','Arbusto','❀','Natureza'],
  ['pedra','Rocha','◆','Natureza'],['montanha','Montanha','⛰','Natureza'],['cogumelo','Cogumelos','●','Natureza'],
  ['tronco','Tronco caído','═','Natureza'],['cerca','Cerca','╪','Natureza'],
  ['casa','Casa','⌂','Construções'],['taverna','Taverna','⌂','Construções'],['torre','Torre','♜','Construções'],
  ['moinho','Moinho','✳','Construções'],['ponte','Ponte','═','Construções'],['poco','Poço','◎','Construções'],
  ['tenda','Tenda','△','Construções'],['carroca','Carroça','▭','Construções'],['ruina','Ruínas','♖','Construções'],
  ['mesa','Mesa','▭','Interior'],['cadeira','Cadeira','▯','Interior'],['barril','Barril','◎','Interior'],
  ['bau','Baú','▣','Interior'],['cama','Cama','▤','Interior'],['estante','Estante','▦','Interior'],
  ['lareira','Lareira','✺','Interior'],['caldeirao','Caldeirão','●','Interior'],['escada','Escada','≋','Interior'],
  ['porta-obj','Porta','▯','Interior'],
  ['fogueira','Fogueira','✺','Magia e tesouro'],['tocha','Tocha','✦','Magia e tesouro'],['altar','Altar','✚','Magia e tesouro'],
  ['cristal','Cristal','◆','Magia e tesouro'],['portal','Portal','◯','Magia e tesouro'],['runa','Círculo rúnico','◎','Magia e tesouro'],
  ['estatua','Estátua','♟','Magia e tesouro'],['tumulo','Túmulo','✚','Magia e tesouro'],['tesouro','Tesouro','●','Magia e tesouro'],
  ['armadilha','Armadilha','▲','Magia e tesouro']];
function newScenario(name){
  return{id:uid('cenario'),name:name||'Novo cenário',atlasPath:'',cols:16,rows:12,
    grid:{type:'quadrada',cell:56,originX:0,originY:0,rotation:0,color:'#c47b3a',width:1,opacity:0.35,dash:'solida',coords:false,scale:1,unit:'m',diagonal:'euclidiana',showLines:true,snap:true,measure:true},
    cells:{},walls:{},doors:{},bgImage:null,bgProfile:null,updatedAt:Date.now()};
}
function activeScenario(){
  var sc=S.scenarios.filter(function(x){return x.id===S.activeScenarioId})[0];
  if(!sc){sc=S.scenarios[0]||newScenario('Cenário da mesa');if(!S.scenarios.length)S.scenarios.push(sc);S.activeScenarioId=sc.id}
  return sc;
}
var BOARD={tool:'terreno',terrain:'grama',stamp:'arvore',stampCat:'Natureza',brush:1,stampScale:1,stampRot:0,
  layers:{terreno:true,objetos:true,paredes:true,rotulos:true},area:null,areaShape:'circulo',labelText:'',
  mode:'editar',undo:[],redo:[],preview:null,selected:null,
  ruler:null,fixedRulerMode:false,snapOff:false,camera:{x:0,y:0,z:1},dragStart:null,painting:false,rectStart:null,lastMoveOp:null};
function cellKey(x,y){return x+','+y}
function pushUndo(sc){
  BOARD.undo.push(JSON.stringify({cells:sc.cells,walls:sc.walls,doors:sc.doors}));
  if(BOARD.undo.length>60)BOARD.undo.shift();BOARD.redo=[];
}
function drawScenario(canvas,sc,opts){
  opts=opts||{};
  var dpr=Math.min(window.devicePixelRatio||1,2);
  var W=canvas.clientWidth||720,H=Math.round(W*0.66);
  canvas.style.height=H+'px';canvas.width=W*dpr;canvas.height=H*dpr;
  var ctx=canvas.getContext('2d');ctx.scale(dpr,dpr);
  /* fundo: mesa de madeira escura em volta do mapa */
  ctx.fillStyle=grad(ctx,0,0,W,H,[[0,'#132a1e'],[0.55,'#0a1a12'],[1,'#060f0a']]);
  ctx.fillRect(0,0,W,H);
  var cam=BOARD.camera;
  var cell=sc.grid.cell*cam.z;
  var ox=24+sc.grid.originX+cam.x,oy=24+sc.grid.originY+cam.y;
  function cellXY(x,y){
    if(sc.grid.type==='hex-ponta'){var w=Math.sqrt(3)*cell;return[ox+w*(x+0.5*(y&1)),oy+cell*1.5*y]}
    if(sc.grid.type==='hex-lado'){var h=Math.sqrt(3)*cell;return[ox+cell*1.5*x,oy+h*(y+0.5*(x&1))]}
    return[ox+x*cell,oy+y*cell];
  }
  BOARD._geom={ox:ox,oy:oy,cell:cell,W:W,H:H};
  var layers=BOARD.layers||{terreno:true,objetos:true,paredes:true,rotulos:true};
  /* moldura do mapa */
  ctx.save();
  ctx.shadowColor='rgba(0,0,0,0.65)';ctx.shadowBlur=26;ctx.shadowOffsetY=10;
  ctx.fillStyle='#0d2018';ctx.fillRect(ox-6,oy-6,sc.cols*cell+12,sc.rows*cell+12);
  ctx.restore();
  ctx.strokeStyle='rgba(237,164,94,0.5)';ctx.lineWidth=1.4;
  ctx.strokeRect(ox-6,oy-6,sc.cols*cell+12,sc.rows*cell+12);
  if(sc.bgImage){
    var img=drawScenario._img;
    if(!img||img.src!==sc.bgImage){img=new Image();img.src=sc.bgImage;img.onload=function(){drawScenario(canvas,sc,opts)};drawScenario._img=img}
    else if(img.complete)ctx.drawImage(img,ox,oy,sc.cols*cell,sc.rows*cell);
  }
  ctx.save();
  if(sc.grid.rotation){ctx.translate(W/2,H/2);ctx.rotate(sc.grid.rotation*Math.PI/180);ctx.translate(-W/2,-H/2)}
  /* terreno texturizado */
  if(layers.terreno){
    for(var y=0;y<sc.rows;y++)for(var x=0;x<sc.cols;x++){
      var c=sc.cells[cellKey(x,y)];if(!c||!c.terrain)continue;
      var p=cellXY(x,y);
      if(sc.grid.type.indexOf('hex')===0){
        ctx.save();hexPath(ctx,p[0]+cell/2,p[1]+cell/2,cell*0.58,sc.grid.type==='hex-ponta');ctx.clip();
        paintTerrain(ctx,c.terrain,p[0]-cell*0.1,p[1]-cell*0.1,cell*1.2,cellSeed(x,y,1));
        ctx.restore();
      }else{
        paintTerrain(ctx,c.terrain,p[0],p[1],cell,cellSeed(x,y,1));
      }
    }
  }
  /* grade */
  if(sc.grid.showLines){
    ctx.strokeStyle=sc.grid.color;ctx.globalAlpha=sc.grid.opacity;ctx.lineWidth=sc.grid.width;
    ctx.setLineDash(sc.grid.dash==='tracejada'?[6,5]:sc.grid.dash==='pontilhada'?[2,5]:[]);
    for(var gy=0;gy<sc.rows;gy++)for(var gx=0;gx<sc.cols;gx++){
      var gp=cellXY(gx,gy);
      if(sc.grid.type.indexOf('hex')===0){hexPath(ctx,gp[0]+cell/2,gp[1]+cell/2,cell*0.58,sc.grid.type==='hex-ponta');ctx.stroke()}
      else ctx.strokeRect(gp[0],gp[1],cell,cell);
    }
    ctx.setLineDash([]);ctx.globalAlpha=1;
  }
  /* objetos pintados (ordenados de cima para baixo: profundidade) */
  if(layers.objetos){
    for(var oy2=0;oy2<sc.rows;oy2++)for(var ox2=0;ox2<sc.cols;ox2++){
      var c2=sc.cells[cellKey(ox2,oy2)];if(!c2||!c2.stamp)continue;
      var p2=cellXY(ox2,oy2);
      var scale=c2.stampScale||1;
      drawStampPainted(ctx,c2.stamp,p2[0]+cell/2,p2[1]+cell/2,cell*1.08*scale,
        c2.stampRot||0,c2.stampSeed||cellSeed(ox2,oy2,9));
    }
  }
  /* rótulos do mapa */
  if(layers.rotulos){
    for(var ly=0;ly<sc.rows;ly++)for(var lx=0;lx<sc.cols;lx++){
      var c3=sc.cells[cellKey(lx,ly)];if(!c3||!c3.label)continue;
      var lp=cellXY(lx,ly);
      ctx.font='700 '+Math.max(11,cell*0.3)+'px Cinzel,Georgia,serif';
      var tw=ctx.measureText(c3.label).width+16;
      ctx.fillStyle='rgba(16,30,22,0.82)';
      rr(ctx,lp[0]+cell/2-tw/2,lp[1]+cell/2-cell*0.24,tw,cell*0.48,7);ctx.fill();
      ctx.strokeStyle='rgba(237,164,94,0.65)';ctx.lineWidth=1;ctx.stroke();
      ctx.fillStyle='#f2ead8';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.shadowColor='rgba(0,0,0,0.8)';ctx.shadowBlur=4;
      ctx.fillText(c3.label,lp[0]+cell/2,lp[1]+cell/2+1);ctx.shadowBlur=0;
    }
  }
  if(sc.grid.coords&&cell>=30){
    ctx.fillStyle='rgba(242,234,216,0.55)';ctx.font='600 9px system-ui';ctx.textAlign='left';ctx.textBaseline='alphabetic';
    for(var cy=0;cy<sc.rows;cy++)for(var cx=0;cx<sc.cols;cx++){
      var cp=cellXY(cx,cy);ctx.fillText(String.fromCharCode(65+cx)+(cy+1),cp[0]+3,cp[1]+10);
    }
  }
  /* paredes e portas com volume */
  if(layers.paredes){
    Object.keys(sc.walls).forEach(function(k){
      drawEdge(ctx,sc,k,cellXY,cell,'rgba(0,0,0,0.55)',Math.max(5,cell*0.13),2);
      drawEdge(ctx,sc,k,cellXY,cell,'#e8e2d4',Math.max(3,cell*0.085),0);
      drawEdge(ctx,sc,k,cellXY,cell,'rgba(120,100,70,0.8)',Math.max(1,cell*0.03),0);
    });
    Object.keys(sc.doors).forEach(function(k){
      drawEdge(ctx,sc,k,cellXY,cell,'rgba(0,0,0,0.55)',Math.max(5,cell*0.13),2);
      drawEdge(ctx,sc,k,cellXY,cell,sc.doors[k]==='aberta'?'#8fe0b6':'#e09a54',Math.max(3,cell*0.085),0);
    });
  }
  ctx.restore();
  /* peças colocadas */
  (opts.placed||[]).forEach(function(pl){
    var tk=S.tokens.filter(function(t){return t.id===pl.tokenId})[0]||pl.snapshot;
    if(!tk)return;
    var p=cellXY(pl.x,pl.y);var r=cell*0.44*(tk.sizeHouses||1);
    var cx=p[0]+cell/2,cy=p[1]+cell/2;
    if(BOARD.preview&&BOARD.preview.placedId===pl.id){cx=BOARD.preview.px;cy=BOARD.preview.py}
    ctx.save();
    ctx.fillStyle='rgba(0,0,0,0.4)';ctx.beginPath();ctx.ellipse(cx,cy+r*0.85,r*0.9,r*0.3,0,0,6.29);ctx.fill();
    if(tk.glow){ctx.shadowColor=tk.frameColor;ctx.shadowBlur=18}
    ctx.beginPath();ctx.arc(cx,cy,r,0,6.29);ctx.clip();
    var img2=drawScenario._tokenImgs=drawScenario._tokenImgs||{};
    if(tk.image){
      if(!img2[tk.id]||img2[tk.id].src!==tk.image){var im=new Image();im.src=tk.image;im.onload=function(){drawScenario(canvas,sc,opts)};img2[tk.id]=im}
      else if(img2[tk.id].complete)ctx.drawImage(img2[tk.id],cx-r,cy-r,r*2,r*2);
    }else{ctx.fillStyle='#163025';ctx.fillRect(cx-r,cy-r,r*2,r*2)}
    ctx.restore();
    ctx.strokeStyle=tk.frameColor||'#c47b3a';ctx.lineWidth=tk.frameWidth||3;
    ctx.beginPath();ctx.arc(cx,cy,r,0,6.29);ctx.stroke();
    if(pl.locked){ctx.fillStyle='#ffd28a';ctx.font='900 13px system-ui';ctx.textAlign='center';ctx.fillText('▣',cx+r*0.7,cy-r*0.7)}
    ctx.fillStyle='#f2ead8';ctx.font='800 11px system-ui';ctx.textAlign='center';
    ctx.shadowColor='rgba(0,0,0,0.8)';ctx.shadowBlur=4;
    ctx.fillText(tk.name,cx,cy+r+13);ctx.shadowBlur=0;
    if(tk.indicators&&tk.maxHp){
      var ratio=clamp(tk.hp/tk.maxHp,0,1);
      ctx.fillStyle='#08130e';ctx.fillRect(cx-r,cy+r+16,r*2,5);
      ctx.fillStyle=ratio>0.5?'#2f7d5b':ratio>0.25?'#e8b64c':'#e05c4a';ctx.fillRect(cx-r,cy+r+16,r*2*ratio,5);
    }
  });
  /* área de efeito (template) */
  if(BOARD.area){
    var ap=cellXY(BOARD.area.x,BOARD.area.y);
    var acx=ap[0]+cell/2,acy=ap[1]+cell/2,ar=BOARD.area.radius*cell;
    ctx.save();
    ctx.fillStyle='rgba(224,154,84,0.20)';ctx.strokeStyle='#eda45e';ctx.lineWidth=2.4;
    ctx.setLineDash([8,5]);
    ctx.beginPath();
    if(BOARD.area.shape==='cone'){
      var ang=BOARD.area.angle||0;
      ctx.moveTo(acx,acy);ctx.arc(acx,acy,ar,ang-Math.PI/6,ang+Math.PI/6);ctx.closePath();
    }else if(BOARD.area.shape==='linha'){
      var ang2=BOARD.area.angle||0;
      ctx.save();ctx.translate(acx,acy);ctx.rotate(ang2);
      ctx.rect(0,-cell/2,ar,cell);ctx.restore();
      ctx.beginPath();ctx.save();ctx.translate(acx,acy);ctx.rotate(ang2);
      ctx.rect(0,-cell/2,ar,cell);ctx.restore();
    }else{
      ctx.arc(acx,acy,ar,0,6.2832);
    }
    ctx.fill();ctx.stroke();ctx.setLineDash([]);
    ctx.fillStyle='#eda45e';circ(ctx,acx,acy,4);ctx.fill();
    var alabel=(BOARD.area.shape==='circulo'?'raio ':BOARD.area.shape==='cone'?'cone ':'linha ')+
      (BOARD.area.radius*sc.grid.scale)+' '+sc.grid.unit;
    ctx.font='800 13px system-ui';var atw=ctx.measureText(alabel).width+16;
    ctx.fillStyle='rgba(10,23,18,0.92)';rr(ctx,acx-atw/2,acy-ar-28,atw,22,7);ctx.fill();
    ctx.fillStyle='#ffd98a';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(alabel,acx,acy-ar-16);
    ctx.restore();
  }
  if(BOARD.preview&&BOARD.preview.route){
    ctx.strokeStyle='#e8b64c';ctx.lineWidth=3;ctx.setLineDash([7,5]);ctx.beginPath();
    BOARD.preview.route.forEach(function(pt,i){var p=cellXY(pt[0],pt[1]);var cx2=p[0]+cell/2,cy2=p[1]+cell/2;i?ctx.lineTo(cx2,cy2):ctx.moveTo(cx2,cy2)});
    ctx.stroke();ctx.setLineDash([]);
    var dest=BOARD.preview.route[BOARD.preview.route.length-1];var dp=cellXY(dest[0],dest[1]);
    ctx.strokeStyle='#8fe0b6';ctx.lineWidth=3;ctx.strokeRect(dp[0]+2,dp[1]+2,cell-4,cell-4);
  }
  if(BOARD.ruler){
    ctx.strokeStyle='#7cc7ff';ctx.lineWidth=3;ctx.beginPath();
    ctx.moveTo(BOARD.ruler.x0,BOARD.ruler.y0);ctx.lineTo(BOARD.ruler.x1,BOARD.ruler.y1);ctx.stroke();
    ctx.fillStyle='#0a1712';var label=BOARD.ruler.label;
    ctx.font='800 13px system-ui';var tw2=ctx.measureText(label).width+16;
    ctx.fillRect((BOARD.ruler.x0+BOARD.ruler.x1)/2-tw2/2,(BOARD.ruler.y0+BOARD.ruler.y1)/2-24,tw2,22);
    ctx.fillStyle='#bfe6ff';ctx.textAlign='center';ctx.fillText(label,(BOARD.ruler.x0+BOARD.ruler.x1)/2,(BOARD.ruler.y0+BOARD.ruler.y1)/2-9);
  }
  (S.board.fixedRulers||[]).forEach(function(r){
    ctx.strokeStyle='rgba(124,199,255,0.7)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(r.x0,r.y0);ctx.lineTo(r.x1,r.y1);ctx.stroke();
    ctx.fillStyle='#bfe6ff';ctx.font='700 12px system-ui';ctx.textAlign='center';ctx.fillText(r.label,(r.x0+r.x1)/2,(r.y0+r.y1)/2-6);
  });
  /* luz e clima do cenário */
  var amb=sc.ambience||{light:'dia',weather:'nenhum'};
  if(amb.light==='entardecer'||amb.light==='noite'){
    ctx.fillStyle=amb.light==='noite'?'rgba(8,14,38,0.42)':'rgba(190,90,30,0.20)';
    ctx.fillRect(0,0,W,H);
    var vg=ctx.createRadialGradient(W/2,H/2,Math.min(W,H)*0.32,W/2,H/2,Math.max(W,H)*0.72);
    vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(0,0,0,0.5)');
    ctx.fillStyle=vg;ctx.fillRect(0,0,W,H);
  }
  if(amb.weather&&amb.weather!=='nenhum'){
    if(!BOARD._wx||BOARD._wxKind!==amb.weather||BOARD._wxW!==W){
      BOARD._wx={particles:[]};BOARD._wxKind=amb.weather;BOARD._wxW=W;
      seedWeatherParticles(W,H,amb.weather,BOARD._wx);
    }
    drawWeather(ctx,W,H,amb.weather,BOARD._wx.particles,Date.now());
  }
}
function hexPath(ctx,cx,cy,r,pointy){
  ctx.beginPath();
  for(var i=0;i<6;i++){var a=(pointy?-Math.PI/2:0)+i/3*Math.PI;var x=cx+Math.cos(a)*r,y=cy+Math.sin(a)*r;i?ctx.lineTo(x,y):ctx.moveTo(x,y)}
  ctx.closePath();
}
function drawEdge(ctx,sc,key,cellXY,cell,color,width,dyOff){
  var parts=key.split(':');var xy=parts[0].split(',').map(Number),edge=parts[1];
  var p=cellXY(xy[0],xy[1]);p=[p[0],p[1]+(dyOff||0)];
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.beginPath();
  if(edge==='N'){ctx.moveTo(p[0],p[1]);ctx.lineTo(p[0]+cell,p[1])}
  if(edge==='S'){ctx.moveTo(p[0],p[1]+cell);ctx.lineTo(p[0]+cell,p[1]+cell)}
  if(edge==='W'){ctx.moveTo(p[0],p[1]);ctx.lineTo(p[0],p[1]+cell)}
  if(edge==='E'){ctx.moveTo(p[0]+cell,p[1]);ctx.lineTo(p[0]+cell,p[1]+cell)}
  ctx.stroke();
}
function canvasCell(canvas,sc,e){
  var rect=canvas.getBoundingClientRect();
  var px=e.clientX-rect.left,py=e.clientY-rect.top;
  var g=BOARD._geom||{ox:24,oy:24,cell:sc.grid.cell};
  var x=Math.floor((px-g.ox)/g.cell),y=Math.floor((py-g.oy)/g.cell);
  return{x:x,y:y,px:px,py:py,fx:(px-g.ox)/g.cell,fy:(py-g.oy)/g.cell};
}
function edgeAt(sc,cellPos){
  var fx=cellPos.fx-cellPos.x,fy=cellPos.fy-cellPos.y;
  var dists=[['W',fx],['E',1-fx],['N',fy],['S',1-fy]].sort(function(a,b){return a[1]-b[1]});
  return cellPos.x+','+cellPos.y+':'+dists[0][0];
}
function routeCells(x0,y0,x1,y1){
  var route=[],x=x0,y=y0,guard=0;
  route.push([x,y]);
  while((x!==x1||y!==y1)&&guard++<200){
    if(x!==x1)x+=Math.sign(x1-x);
    if(y!==y1)y+=Math.sign(y1-y);
    route.push([x,y]);
  }
  return route;
}
function routeCost(sc,route){
  var cost=0;
  for(var i=1;i<route.length;i++){
    var c=sc.cells[cellKey(route[i][0],route[i][1])];
    cost+=(c&&c.terrain==='dificil')?2*sc.grid.scale:1*sc.grid.scale;
  }
  return cost;
}
function wallBetween(sc,a,b){
  var dx=b[0]-a[0],dy=b[1]-a[1];
  var edges=[];
  if(dx===1)edges.push(a[0]+','+a[1]+':E',b[0]+','+b[1]+':W');
  if(dx===-1)edges.push(a[0]+','+a[1]+':W',b[0]+','+b[1]+':E');
  if(dy===1)edges.push(a[0]+','+a[1]+':S',b[0]+','+b[1]+':N');
  if(dy===-1)edges.push(a[0]+','+a[1]+':N',b[0]+','+b[1]+':S');
  if(dx&&dy){ /* diagonal: bloqueia se os dois lados estiverem fechados */
    var e1=dx===1?a[0]+','+a[1]+':E':a[0]+','+a[1]+':W';
    var e2=dy===1?a[0]+','+a[1]+':S':a[0]+','+a[1]+':N';
    return (sc.walls[e1]||sc.doors[e1]==='fechada')&&(sc.walls[e2]||sc.doors[e2]==='fechada');
  }
  return edges.some(function(e){return sc.walls[e]||sc.doors[e]==='fechada'});
}
function publishedScenario(){
  var sc=S.scenarios.filter(function(x){return x.published})[0];
  return sc?JSON.parse(JSON.stringify(sc)):null;
}
function receiveScenario(sc){
  