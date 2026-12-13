/* ============================================================
   PREPARAÇÃO DO MESTRE (Frente 6)
   Ferramenta de preparação, não narrativa pronta: editor de
   mapas, atlas aninhado, biblioteca da conta, encontros,
   ferramentas de cena, caderno por trecho e Universal VTT.
   Sigilo: S.prep é só do mestre; o servidor remove essa parte
   de tudo que jogador/espectador recebe. O que a mesa pode ver
   mora em S.sceneToolsPublic e S.sharedNotebook, filtrados
   por destinatário no servidor.
   ============================================================ */

/* ---------- parte pura (testável sem navegador) ---------- */
/*PURE-BEGIN*/
var PREP_TAROT=[
  ['O Louco','começo, risco e salto no escuro'],['O Mago','vontade, recurso e truque bem usado'],
  ['A Sacerdotisa','segredo, intuição e o que não foi dito'],['A Imperatriz','crescimento, cuidado e abundância'],
  ['O Imperador','ordem, autoridade e limite'],['O Hierofante','tradição, ensino e regra antiga'],
  ['Os Enamorados','escolha, vínculo e consequência'],['O Carro','avanço, direção e controle'],
  ['A Força','paciência, coragem calma e domínio'],['O Eremita','busca solitária e luz própria'],
  ['A Roda da Fortuna','virada, sorte e ciclo'],['A Justiça','causa, efeito e acerto de contas'],
  ['O Enforcado','pausa, sacrifício e outro ponto de vista'],['A Morte','fim necessário e transformação'],
  ['A Temperança','mistura, medida e tempo certo'],['O Diabo','desejo, prisão e preço escondido'],
  ['A Torre','queda brusca e verdade exposta'],['A Estrela','esperança, guia e recuperação'],
  ['A Lua','ilusão, medo e caminho incerto'],['O Sol','clareza, vitória e energia'],
  ['O Julgamento','chamado, despertar e decisão final'],['O Mundo','conclusão, viagem completa e novo ciclo']
];
var PREP_TABLES={
  rumor:['Dizem que a ponte cobra pedágio em memórias.','Um sino tocou três vezes sem ninguém na torre.',
    'A taverna troca o nome toda lua cheia.','Alguém anda comprando mapas velhos por preço alto.',
    'O rio devolveu uma chave que ninguém perdeu.','Uma criança desenhou a masmorra antes de ela ser aberta.'],
  tesouro:['Uma moeda que sempre cai do mesmo lado.','Um mapa costurado dentro de uma capa.',
    'Uma pedra que esquenta perto de mentiras.','Um frasco com luz de vaga-lume que nunca apaga.',
    'Uma chave sem fechadura conhecida.','Um anel com o brasão de uma casa extinta.'],
  encontro:['Um viajante pede ajuda para atravessar.','Pegadas recentes cruzam o caminho e somem.',
    'Um animal ferido guarda uma bolsa.','Dois guardas discutem sobre uma ordem estranha.',
    'Uma fogueira acesa, sem ninguém por perto.','Um mensageiro sem fôlego procura o grupo.'],
  clima:['Névoa baixa até o meio-dia.','Vento forte vindo do rio.','Chuva fina e constante.',
    'Céu limpo, lua enorme.','Calor pesado antes da tempestade.','Geada fora de época.'],
  complicacao:['A porta abre, mas faz barulho demais.','Alguém reconhece um dos personagens.',
    'O item importante está do outro lado.','A testemunha muda a versão.',
    'O tempo aperta: passos se aproximam.','A solução funciona, mas deixa marca.']
};
function prepDefault(){
  return{section:'editor',atlas:[],selectedAtlasId:null,encounters:[],libraryObjects:[],
    notebook:[],sceneTools:{boss:{name:'',phase:1,total:3,visible:false,notes:''},
      clocks:[],rumors:[],tarotDrawn:[],lastName:'',lastTable:''},revision:0};
}
function prepNormalize(raw){
  var p=(raw&&typeof raw==='object')?raw:{};
  var d=prepDefault();
  d.section=['editor','atlas','biblioteca','encontros','cena','caderno'].indexOf(p.section)>=0?p.section:'editor';
  ['atlas','encounters','libraryObjects','notebook'].forEach(function(k){d[k]=Array.isArray(p[k])?p[k]:[]});
  d.selectedAtlasId=p.selectedAtlasId||null;
  if(p.sceneTools&&typeof p.sceneTools==='object'){
    d.sceneTools=Object.assign(d.sceneTools,p.sceneTools);
    d.sceneTools.boss=Object.assign(prepDefault().sceneTools.boss,p.sceneTools.boss||{});
    ['clocks','rumors','tarotDrawn'].forEach(function(k){
      d.sceneTools[k]=Array.isArray(p.sceneTools[k])?p.sceneTools[k]:[];
    });
  }
  d.revision=Number(p.revision)||0;
  return d;
}
function prepAtlasChildren(atlas,parentId){
  return (atlas||[]).filter(function(n){return (n.parentId||null)===(parentId||null)});
}
function prepAtlasPath(atlas,id){
  var byId={},out=[],seen={},cur=null;
  (atlas||[]).forEach(function(n){byId[n.id]=n});
  cur=byId[id]||null;
  while(cur&&!seen[cur.id]){seen[cur.id]=1;out.unshift(cur);cur=cur.parentId?byId[cur.parentId]:null}
  return out;
}
function prepAtlasDescendants(atlas,id){
  var out=[],queue=[id],seen={};
  while(queue.length){
    var cur=queue.shift();
    (atlas||[]).forEach(function(n){
      if(n.parentId===cur&&!seen[n.id]){seen[n.id]=1;out.push(n.id);queue.push(n.id)}
    });
  }
  return out;
}
function prepSpawnPositions(count,cols,rows,occupied,origin){
  cols=Math.max(1,cols||16);rows=Math.max(1,rows||12);
  origin=origin||{x:Math.floor(cols/2),y:Math.floor(rows/2)};
  var taken={};
  (occupied||[]).forEach(function(p){taken[p.x+','+p.y]=1});
  var candidates=[];
  for(var y=0;y<rows;y++)for(var x=0;x<cols;x++){
    candidates.push({x:x,y:y,d:Math.abs(x-origin.x)+Math.abs(y-origin.y)});
  }
  candidates.sort(function(a,b){return a.d-b.d||a.y-b.y||a.x-b.x});
  var out=[];
  for(var i=0;i<candidates.length&&out.length<count;i++){
    var c=candidates[i];
    if(!taken[c.x+','+c.y]){out.push({x:c.x,y:c.y});taken[c.x+','+c.y]=1}
  }
  return out;
}
function prepPick(list,rng){
  if(!list||!list.length)return null;
  var r=typeof rng==='function'?rng():Math.random();
  return list[Math.min(list.length-1,Math.floor(r*list.length))];
}
function prepGenerateName(kind,rng){
  var parts={
    pessoa:[['Ca','Li','Ma','Ra','Ta','Ve','An','Do'],['uã','ra','el','mi','na','to','vi','sa'],['','r','n','s','l']],
    lugar:[['Porto','Monte','Vale','Torre','Rio','Casa','Ponte','Campo'],[' das Bombas',' do Vento',' Velho',' Alto',' Baixo',' das Névoas',' do Sino',' Perdido']],
    taverna:[['Caneca','Sino','Gato','Dragão','Lua','Ponte','Barril','Vela'],[' Torta',' Dourada',' Sonolenta',' do Porto',' Quebrada',' Cheia',' Escondida',' Cantante']]
  };
  var set=parts[kind]||parts.pessoa;
  return set.map(function(p){return prepPick(p,rng)}).join('');
}
function prepDrawTarot(rng,already){
  var used={};
  (already||[]).forEach(function(c){used[c.name]=1});
  var deck=PREP_TAROT.filter(function(c){return !used[c[0]]});
  if(!deck.length)deck=PREP_TAROT;
  var card=prepPick(deck,rng);
  var reversed=(typeof rng==='function'?rng():Math.random())<0.25;
  return{name:card[0],meaning:card[1],reversed:reversed,
    reading:card[0]+(reversed?' (invertida)':'')+': '+card[1]+(reversed?' — pelo avesso, travado ou em excesso.':'.')};
}
function prepVisibleSegments(note,viewer){
  viewer=viewer||{};
  return ((note&&note.segments)||[]).filter(function(seg){
    if(viewer.isGm)return true;
    return seg.audience==='todos'||seg.audience===viewer.playerId;
  });
}
function prepEdgeSegment(key,cols,rows){
  var m=String(key||'').match(/^(\d+),(\d+):([NESW])$/);
  if(!m)return null;
  var x=Number(m[1]),y=Number(m[2]),e=m[3];
  var a,b;
  if(e==='N'){a={x:x,y:y};b={x:x+1,y:y}}
  else if(e==='S'){a={x:x,y:y+1};b={x:x+1,y:y+1}}
  else if(e==='W'){a={x:x,y:y};b={x:x,y:y+1}}
  else{a={x:x+1,y:y};b={x:x+1,y:y+1}}
  return{a:{x:a.x/Math.max(1,cols),y:a.y/Math.max(1,rows)},
         b:{x:b.x/Math.max(1,cols),y:b.y/Math.max(1,rows)}};
}
function prepScenarioSegments(sc){
  var out=[],seen={};
  function add(key,type,open){
    var seg=prepEdgeSegment(key,sc.cols,sc.rows);
    if(!seg)return;
    var sig=[seg.a.x,seg.a.y,seg.b.x,seg.b.y,type].join('|');
    if(seen[sig])return;seen[sig]=1;
    out.push({id:'trecho-'+out.length+'-'+key.replace(/[^A-Za-z0-9]/g,''),type:type,
      a:seg.a,b:seg.b,open:!!open,revealed:type!=='secreta'});
  }
  Object.keys(sc.walls||{}).forEach(function(k){add(k,'parede',false)});
  Object.keys(sc.doors||{}).forEach(function(k){add(k,'porta',sc.doors[k]==='aberta')});
  return out;
}
/* Universal VTT (.dd2vtt / .uvtt): formato aberto de troca entre
   editores. Lê paredes, portas, luzes, grade e imagem embutida. */
function prepParseUvtt(obj){
  if(!obj||typeof obj!=='object')throw new Error('Arquivo Universal VTT inválido.');
  var res=obj.resolution||{};
  var size=res.map_size||{};
  var cols=Math.max(1,Math.round(size.x||obj.map_size&&obj.map_size.x||16));
  var rows=Math.max(1,Math.round(size.y||obj.map_size&&obj.map_size.y||12));
  var origin=res.map_origin||{x:0,y:0};
  function norm(p){
    return{x:Math.max(0,Math.min(1,((p.x||0)-(origin.x||0))/cols)),
           y:Math.max(0,Math.min(1,((p.y||0)-(origin.y||0))/rows))};
  }
  var segments=[];
  function addLines(lines,type){
    (lines||[]).forEach(function(line){
      if(!Array.isArray(line))return;
      for(var i=0;i<line.length-1;i++){
        segments.push({id:'uvtt-'+segments.length,type:type,a:norm(line[i]),b:norm(line[i+1]),
          open:false,revealed:true});
      }
    });
  }
  addLines(obj.line_of_sight,'parede');
  addLines(obj.objects_line_of_sight,'parede');
  (obj.portals||[]).forEach(function(portal){
    var bounds=portal.bounds||[];
    if(bounds.length>=2){
      segments.push({id:'uvtt-porta-'+segments.length,type:'porta',
        a:norm(bounds[0]),b:norm(bounds[1]),open:!portal.closed,revealed:true});
    }else if(portal.position){
      var c=norm(portal.position),r=0.5/Math.max(cols,rows);
      segments.push({id:'uvtt-porta-'+segments.length,type:'porta',
        a:{x:c.x-r,y:c.y},b:{x:c.x+r,y:c.y},open:!portal.closed,revealed:true});
    }
  });
  var objects=(obj.lights||[]).map(function(light,i){
    var p=norm(light.position||{x:0,y:0});
    return{id:'uvtt-luz-'+i,kind:'lanterna',name:'Luz importada',x:p.x,y:p.y,
      light:Math.max(0.6,Math.min(6,Number(light.range)||3)),sound:'nenhum',range:3,secret:false};
  });
  var image=null;
  if(typeof obj.image==='string'&&obj.image.length>40){
    image=obj.image.indexOf('data:')===0?obj.image:'data:image/png;base64,'+obj.image;
  }
  return{cols:cols,rows:rows,pixelsPerGrid:Number(res.pixels_per_grid)||70,
    segments:segments,objects:objects,image:image,
    ambient:obj.environment&&obj.environment.ambient_light||null};
}

/*PURE-END*/
/* ---------- navegador ---------- */
if(typeof document!=='undefined'){
var PREP_UI={library:null,libraryError:'',libraryLoading:false,locks:null,locksError:'',
  selectedEncounterId:null,selectedNoteId:null,atlasImageFor:null};
function ensurePrep(){
  S.prep=prepNormalize(S.prep);
  if(!Array.isArray(S.sharedNotebook))S.sharedNotebook=[];
  if(!S.sceneToolsPublic||typeof S.sceneToolsPublic!=='object'){
    S.sceneToolsPublic={boss:null,clocks:[],rumors:[],tarot:[]};
  }
  return S.prep;
}
function prepChanged(){
  var p=ensurePrep();p.revision=(p.revision||0)+1;
  save();
  if(SHEET.open&&SHEET.tab==='preparacao')renderSheetBody();
}
function prepSyncPublic(){
  var p=ensurePrep(),tools=p.sceneTools;
  S.sceneToolsPublic={
    boss:tools.boss.visible?{name:tools.boss.name||'Chefe',phase:tools.boss.phase,total:tools.boss.total}:null,
    clocks:tools.clocks.filter(function(c){return c.visible}).map(function(c){
      return{id:c.id,label:c.label,value:c.value,max:c.max}}),
    rumors:tools.rumors.filter(function(r){return r.revealed}).map(function(r){
      return{id:r.id,text:r.text}}),
    tarot:tools.tarotDrawn.filter(function(c){return c.revealed}).map(function(c){
      return{id:c.id,name:c.name,reversed:!!c.reversed,reading:c.reading}})
  };
}
function prepSectionBtn(id,label,current){
  return '<button type="button" class="fx-chip" data-prep="section" data-value="'+id+'" aria-pressed="'+(current===id)+'">'+label+'</button>';
}
function tabPreparacao(){
  var host=isHost();
  if(!host)return prepPlayerHtml();
  var p=ensurePrep();
  var html='<div class="fx-card fx-prep-hero"><h3>Preparação do mestre</h3>'+
    '<p class="fx-muted">Ferramenta de preparação, sem narrativa pronta e sem spoiler: tudo aqui é só seu até você publicar, entregar ou revelar. '+
    (curtainActive()?'<strong>Tabuleiro oculto:</strong> prepare a próxima sala com calma.':'Oculte o tabuleiro no trilho para preparar a próxima sala em segredo.')+'</p>'+
    '<div class="fx-row" role="group" aria-label="Área de preparação">'+
    [['editor','Editor de mapas'],['atlas','Atlas'],['biblioteca','Biblioteca'],['encontros','Encontros'],['cena','Ferramentas de cena'],['caderno','Caderno do mestre']]
      .map(function(x){return prepSectionBtn(x[0],x[1],p.section)}).join('')+'</div>'+
    '<details class="fx-det" style="margin-top:10px"><summary>Como funciona</summary><p class="fx-muted">'+esc(FX5_HELP.preparacao.body)+'</p></details></div>';
  if(p.section==='editor')html+=prepEditorHtml();
  else if(p.section==='atlas')html+=prepAtlasHtml();
  else if(p.section==='biblioteca')html+=prepLibraryHtml();
  else if(p.section==='encontros')html+=prepEncountersHtml();
  else if(p.section==='cena')html+=prepSceneToolsHtml();
  else if(p.section==='caderno')html+=prepNotebookHtml();
  return html;
}
function prepPlayerHtml(){
  ensurePrep();
  var pub=S.sceneToolsPublic||{boss:null,clocks:[],rumors:[],tarot:[]};
  var shared=(S.sharedNotebook||[]).filter(function(x){
    return x.audience==='todos'||x.audience===ME.playerId});
  var html='<div class="fx-card"><h3>Ferramentas da cena</h3>'+
    '<p class="fx-muted">Só aparece aqui o que o mestre revelou para a mesa. Preparação secreta não viaja para o seu aparelho.</p></div>';
  if(pub.boss){
    html+='<div class="fx-card"><h3>'+esc(pub.boss.name)+'</h3>'+
      '<p class="fx-muted">Fase '+pub.boss.phase+' de '+pub.boss.total+'</p>'+
      '<div class="fx-prep-phases" aria-label="Fases do chefe">'+
      Array.from({length:pub.boss.total},function(_,i){
        return '<span class="'+(i<pub.boss.phase?'on':'')+'">'+(i+1)+'</span>'}).join('')+'</div></div>';
  }
  if((pub.clocks||[]).length){
    html+='<div class="fx-card"><h3>Relógios</h3>'+pub.clocks.map(function(c){
      return '<div class="fx-item"><strong>'+esc(c.label)+'</strong> <span class="fx-muted">'+c.value+'/'+c.max+'</span>'+
        '<div class="fx-prep-clock">'+Array.from({length:c.max},function(_,i){
          return '<i class="'+(i<c.value?'on':'')+'"></i>'}).join('')+'</div></div>'}).join('')+'</div>';
  }
  if((pub.rumors||[]).length){
    html+='<div class="fx-card"><h3>Rumores ouvidos</h3><div class="fx-list">'+
      pub.rumors.map(function(r){return '<div class="fx-item">'+esc(r.text)+'</div>'}).join('')+'</div></div>';
  }
  if((pub.tarot||[]).length){
    html+='<div class="fx-card"><h3>Tarô revelado</h3><div class="fx-prep-tarot-grid">'+
      pub.tarot.map(function(c){return '<div class="fx-prep-tarot"><strong>'+esc(c.name)+(c.reversed?' · invertida':'')+'</strong><p>'+esc(c.reading)+'</p></div>'}).join('')+
      '</div></div>';
  }
  html+=prepLocksHtml(false);
  if(shared.length){
    html+='<div class="fx-card"><h3>Trechos compartilhados</h3><div class="fx-list">'+
      shared.map(function(x){return '<div class="fx-item"><strong>'+esc(x.title)+'</strong><p>'+esc(x.text).replace(/\n/g,'<br>')+'</p></div>'}).join('')+
      '</div></div>';
  }
  if(!pub.boss&&!(pub.clocks||[]).length&&!(pub.rumors||[]).length&&!(pub.tarot||[]).length&&!shared.length){
    html+='<div class="fx-card"><p class="fx-muted">Nada revelado ainda. Quando o mestre mostrar um relógio, rumor, carta ou trecho, aparece aqui.</p></div>';
  }
  return html;
}

/* ----- editor de mapas ----- */
function prepEditorHtml(){
  var sc=activeScenario();
  var html='<div class="fx-card"><h3>Mapa jogável em um toque</h3>'+
    '<p class="fx-muted">Pinte embaixo com terrenos texturizados e objetos com variação, escala e rotação. Depois salve como mapa jogável: a arte vira o mapa da mesa, a grade acompanha e paredes/portas entram na visão dinâmica da Imersão.</p>'+
    '<div class="fx-row"><button type="button" class="fx-btn primary" data-prep="map-playable">Salvar como mapa jogável</button>'+
    '<button type="button" class="fx-btn" data-prep="library-save-map">Guardar na biblioteca</button>'+
    '<label class="fx-btn" style="display:inline-flex;align-items:center">Importar Universal VTT<input type="file" id="prep-uvtt-file" accept=".dd2vtt,.uvtt,.json,application/json" hidden></label></div>'+
    '<div class="fx-row" style="margin-top:10px" role="group" aria-label="Pincéis rápidos">'+
    '<span class="fx-muted">Pincel rápido:</span>'+
    '<button type="button" class="fx-chip" data-prep="brush-forest">Floresta</button>'+
    '<button type="button" class="fx-chip" data-prep="brush-water">Água</button>'+
    '<button type="button" class="fx-chip" data-prep="brush-path">Caminho</button>'+
    '<button type="button" class="fx-chip" data-prep="brush-grass">Grama</button></div>'+
    '<p class="fx-muted">Mapa atual: <strong>'+esc(sc.name)+'</strong> · '+sc.cols+'×'+sc.rows+' casas · '+
    Object.keys(sc.walls||{}).length+' parede(s) · '+Object.keys(sc.doors||{}).length+' porta(s). '+
    'Camadas, grade customizável, inspetor e calibração ficam logo abaixo, no editor.</p></div>';
  html+=tabCenario();
  return html;
}
function prepPublishPlayableMap(){
  var sc=activeScenario();
  var canvas=document.createElement('canvas');
  canvas.style.width='1280px';canvas.style.position='fixed';canvas.style.left='-10000px';canvas.style.top='0';
  document.body.appendChild(canvas);
  var oldCam=JSON.parse(JSON.stringify(BOARD.camera||{x:0,y:0,z:1}));
  BOARD.camera={x:0,y:0,z:Math.max(0.35,Math.min(1.4,1180/Math.max(1,sc.cols*(sc.grid.cell||56))))};
  try{
    drawScenario(canvas,sc,{placed:[]});
    var image=canvas.toDataURL('image/jpeg',0.86);
    var m=ensureMap();
    m.image=image;m.name=sc.name;m.w=canvas.width;m.h=canvas.height;m.visible=true;
    var grid=activeGrid();
    grid.cols=sc.cols;grid.type=sc.grid.type==='livre'?'livre':sc.grid.type;
    grid.color=sc.grid.color;grid.width=sc.grid.width;grid.opacity=sc.grid.opacity;
    grid.dash=sc.grid.dash;grid.coords=!!sc.grid.coords;grid.snap=sc.grid.snap!==false;
    grid.offsetX=0;grid.offsetY=0;
    var im=ensureImmersion();
    im.segments=prepScenarioSegments(sc);
    var lights=[];
    Object.keys(sc.cells||{}).forEach(function(k){
      var c=sc.cells[k];
      if(!c||['fogueira','tocha','lareira','cristal','altar'].indexOf(c.stamp)<0)return;
      var xy=k.split(',').map(Number);
      lights.push({id:uid('luz'),kind:c.stamp==='fogueira'?'fogueira':'lanterna',
        name:c.stamp,x:(xy[0]+0.5)/sc.cols,y:(xy[1]+0.5)/sc.rows,
        light:3.2,sound:c.stamp==='fogueira'?'fogueira':'nenhum',range:3,secret:false});
    });
    im.objects=lights;
    sc.published=true;sc.updatedAt=Date.now();
    save();broadcastMap();broadcastBoard();
    if(typeof broadcastImmersion==='function')broadcastImmersion();
    drawMapCanvas();
    toast(curtainActive()
      ?'Mapa jogável preparado em segredo. Mostre o tabuleiro quando quiser revelar.'
      :'Mapa jogável publicado, com grade, paredes e portas na visão dinâmica.');
  }finally{
    BOARD.camera=oldCam;canvas.remove();
  }
}
function prepImportUvttFile(file){
  if(!file)return;
  if(file.size>20*1024*1024){toast('Arquivo Universal VTT grande demais (máx. 20 MB).');return}
  var reader=new FileReader();
  reader.onload=function(){
    try{
      var parsed=prepParseUvtt(JSON.parse(String(reader.result||'')));
      var sc=newScenario(String(file.name||'Mapa importado').replace(/\.[^.]+$/,'').slice(0,60)||'Mapa importado');
      sc.cols=parsed.cols;sc.rows=parsed.rows;sc.bgImage=parsed.image;
      sc.grid.cell=Math.max(24,Math.min(96,parsed.pixelsPerGrid||56));
      S.scenarios.push(sc);S.activeScenarioId=sc.id;
      if(parsed.image){
        var m=ensureMap();
        m.image=parsed.image;m.name=sc.name;m.visible=true;
        var img=new Image();
        img.onload=function(){m.w=img.naturalWidth;m.h=img.naturalHeight;save();drawMapCanvas()};
        img.src=parsed.image;
        activeGrid().cols=parsed.cols;
      }
      var im=ensureImmersion();
      im.segments=parsed.segments;im.objects=parsed.objects;
      save();broadcastMap();
      if(typeof broadcastImmersion==='function')broadcastImmersion();
      renderSheetBody();
      toast('Universal VTT importado: '+parsed.segments.length+' trecho(s) de parede/porta e '+
        parsed.objects.length+' luz(es), grade '+parsed.cols+'×'+parsed.rows+'.');
    }catch(e){toast('Não consegui importar esse Universal VTT: '+e.message)}
  };
  reader.onerror=function(){toast('Não consegui ler o arquivo Universal VTT.')};
  reader.readAsText(file);
}

/* ----- atlas aninhado ----- */
function prepAtlasHtml(){
  var p=ensurePrep();
  var selected=p.atlas.filter(function(n){return n.id===p.selectedAtlasId})[0]||null;
  var parentId=selected?selected.id:null;
  var children=prepAtlasChildren(p.atlas,parentId);
  var path=selected?prepAtlasPath(p.atlas,selected.id):[];
  var html='<div class="fx-card"><h3>Atlas do mestre</h3>'+
    '<p class="fx-muted">Império, cidade, taverna, masmorra: cada lugar guarda imagem, notas secretas e o mapa ligado. Só o mestre vê o atlas.</p>'+
    '<nav class="fx-prep-crumbs" aria-label="Caminho do atlas">'+
    '<button type="button" data-prep="atlas-open" data-id="">Atlas</button>'+
    path.map(function(n){return '<span aria-hidden="true">›</span><button type="button" data-prep="atlas-open" data-id="'+n.id+'">'+esc(n.name)+'</button>'}).join('')+
    '</nav>';
  if(selected){
    html+='<div class="fx-prep-atlas-hero">'+
      (selected.image?'<img src="'+esc(selected.image)+'" alt="Imagem de '+esc(selected.name)+'">':'<div class="fx-prep-atlas-empty">Sem imagem ainda</div>')+
      '<div><h3>'+esc(selected.name)+'</h3><p class="fx-muted">'+esc(selected.kind||'Lugar')+
      (selected.secret?' · secreto':'')+'</p>'+
      (selected.notes?'<p>'+esc(selected.notes).replace(/\n/g,'<br>')+'</p>':'')+
      '<div class="fx-row">'+
      (selected.scenarioId?'<button type="button" class="fx-btn primary" data-prep="atlas-map" data-id="'+selected.id+'">Abrir mapa ligado</button>':'')+
      '<button type="button" class="fx-btn" data-prep="atlas-link-map" data-id="'+selected.id+'">Ligar mapa atual</button>'+
      '<label class="fx-btn" style="display:inline-flex;align-items:center">Imagem do lugar<input type="file" id="prep-atlas-image" accept="image/png,image/jpeg,image/webp" hidden></label>'+
      '<button type="button" class="fx-btn danger" data-prep="atlas-delete" data-id="'+selected.id+'">Apagar lugar</button>'+
      '</div></div></div>';
  }
  html+='<h3 style="margin-top:14px">'+(selected?'Dentro de '+esc(selected.name):'Lugares principais')+'</h3>'+
    '<div class="fx-prep-atlas-grid">'+
    (children.length?children.map(function(n){
      var count=prepAtlasChildren(p.atlas,n.id).length;
      return '<button type="button" class="fx-prep-atlas-card" data-prep="atlas-open" data-id="'+n.id+'">'+
        (n.image?'<img src="'+esc(n.image)+'" alt="">':'<span class="fx-prep-atlas-empty">◆</span>')+
        '<strong>'+esc(n.name)+'</strong><span>'+esc(n.kind||'Lugar')+' · '+count+' dentro</span></button>';
    }).join(''):'<p class="fx-muted">Nenhum lugar aqui ainda. Crie o primeiro aqui embaixo.</p>')+'</div>'+
    '<div class="fx-grid2" style="margin-top:12px">'+
    '<label class="fx-field">Nome do lugar<input id="prep-atlas-name" placeholder="Ex.: Império Central"></label>'+
    '<label class="fx-field">Tipo<select id="prep-atlas-kind">'+
    ['Império','Reino','Cidade','Vila','Taverna','Masmorra','Casa','Floresta','Porto','Outro'].map(function(k){
      return '<option>'+k+'</option>'}).join('')+'</select></label></div>'+
    '<label class="fx-field">Notas secretas do mestre<textarea id="prep-atlas-notes" rows="3" placeholder="Só você vê."></textarea></label>'+
    '<div class="fx-row"><button type="button" class="fx-btn primary" data-prep="atlas-create">'+
    (selected?'Criar dentro de '+esc(selected.name):'Criar lugar principal')+'</button>'+
    '<button type="button" class="fx-btn" data-prep="library-save-atlas">Guardar atlas na biblioteca</button></div></div>';
  return html;
}

/* ----- biblioteca da conta ----- */
function prepLibraryHtml(){
  var logged=typeof ACCOUNT!=='undefined'&&ACCOUNT.user;
  var html='<div class="fx-card"><h3>Biblioteca da sua conta</h3>'+
    '<p class="fx-muted">Mapas, tokens, documentos, encontros, objetos, atlas e caderno guardados na sua conta para reaproveitar em outra mesa. Só você lê a sua biblioteca.</p>';
  if(!logged){
    html+='<p class="fx-muted">Entre na sua conta pelo botão no canto para usar a biblioteca entre mesas.</p></div>';
    return html;
  }
  html+='<div class="fx-row"><button type="button" class="fx-btn" data-prep="library-refresh">Atualizar biblioteca</button>'+
    '<span class="fx-muted">'+esc(ACCOUNT.user.name)+'</span></div>';
  if(PREP_UI.libraryLoading)html+='<p class="fx-muted">Carregando…</p>';
  if(PREP_UI.libraryError)html+='<p class="fx-muted">'+esc(PREP_UI.libraryError)+'</p>';
  var items=PREP_UI.library||[];
  html+='<div class="fx-list" style="margin-top:10px">'+
    (items.length?items.map(function(item){
      return '<div class="fx-item"><div class="fx-row" style="justify-content:space-between">'+
        '<span><strong>'+esc(item.name)+'</strong> <span class="fx-pill">'+esc(item.kind)+'</span> '+
        '<span class="fx-muted">'+fmtTime(item.updatedAt)+'</span></span>'+
        '<span class="fx-row"><button type="button" class="fx-btn small primary" data-prep="library-apply" data-id="'+item.id+'">Usar nesta mesa</button>'+
        '<button type="button" class="fx-btn small danger" data-prep="library-delete" data-id="'+item.id+'">Apagar</button></span></div></div>';
    }).join(''):'<p class="fx-muted">Biblioteca vazia. Guarde o mapa atual no Editor, um encontro em Encontros ou o atlas em Atlas.</p>')+
    '</div>'+
    '<h3 style="margin-top:14px">Guardar da mesa atual</h3><div class="fx-row">'+
    '<button type="button" class="fx-btn small" data-prep="library-save-map">Mapa atual</button>'+
    '<button type="button" class="fx-btn small" data-prep="library-save-token">Primeiro token</button>'+
    '<button type="button" class="fx-btn small" data-prep="library-save-document">Primeiro documento</button>'+
    '<button type="button" class="fx-btn small" data-prep="library-save-object">Objetos de luz</button>'+
    '<button type="button" class="fx-btn small" data-prep="library-save-notebook">Caderno do mestre</button>'+
    '</div></div>';
  return html;
}
function prepLibraryRefresh(){
  if(typeof ACCOUNT==='undefined'||!ACCOUNT.user)return;
  PREP_UI.libraryLoading=true;PREP_UI.libraryError='';
  if(SHEET.open&&SHEET.tab==='preparacao')renderSheetBody();
  accountApi('GET','/api/me/library').then(function(out){
    PREP_UI.library=out.items||[];PREP_UI.libraryLoading=false;
    if(SHEET.open&&SHEET.tab==='preparacao')renderSheetBody();
  }).catch(function(e){
    PREP_UI.libraryLoading=false;PREP_UI.libraryError=e.message;
    if(SHEET.open&&SHEET.tab==='preparacao')renderSheetBody();
  });
}
function prepLibrarySave(kind,name,data){
  if(typeof ACCOUNT==='undefined'||!ACCOUNT.user){toast('Entre na sua conta para guardar na biblioteca.');return}
  accountApi('POST','/api/me/library',{kind:kind,name:name,data:data}).then(function(){
    toast('Guardado na sua biblioteca: '+name);
    prepLibraryRefresh();
  }).catch(function(e){toast(e.message)});
}
function prepApplyLibraryLocal(item){
  var data=JSON.parse(JSON.stringify(item.data||{}));
  var p=ensurePrep();
  if(item.kind==='mapa'){
    if(data.scenario){
      var i=S.scenarios.findIndex(function(x){return x.id===data.scenario.id});
      if(i>=0)S.scenarios[i]=data.scenario;else S.scenarios.push(data.scenario);
      S.activeScenarioId=data.scenario.id;
    }
    if(data.map)S.map=data.map;
    if(data.immersion)S.immersion=data.immersion;
    if(data.board)S.board=data.board;
  }else if(item.kind==='token'){
    var tk=data.token||data;tk.id=uid('token');S.tokens.push(tk);
  }else if(item.kind==='documento'){
    var doc=data.document||data;doc.id=uid('doc');doc.delivered=false;
    ensureImmersion().documents.push(doc);
  }else if(item.kind==='encontro'){
    var enc=data.encounter||data;enc.id=uid('encontro');p.encounters.push(enc);
    PREP_UI.selectedEncounterId=enc.id;
  }else if(item.kind==='objeto'){
    var obj=data.object||data;obj.id=uid('objeto');p.libraryObjects.push(obj);
    if(obj.immersionObject){
      var io=Object.assign({},obj.immersionObject);io.id=uid('objeto');
      ensureImmersion().objects.push(io);
    }
  }else if(item.kind==='atlas'){
    var nodes=data.atlas||data.nodes||[],map={};
    nodes.forEach(function(n){map[n.id]=uid('atlas')});
    nodes.forEach(function(n){
      var copy=JSON.parse(JSON.stringify(n));copy.id=map[n.id];
      copy.parentId=n.parentId?map[n.parentId]||null:null;p.atlas.push(copy);
    });
  }else if(item.kind==='caderno'){
    (data.notebook||[]).forEach(function(n){
      var copy=JSON.parse(JSON.stringify(n));copy.id=uid('nota');p.notebook.push(copy);
    });
  }
  ensureMap();ensureImmersion();prepChanged();broadcastMap();broadcastBoard();
  if(typeof broadcastImmersion==='function')broadcastImmersion();
}
function prepLibraryApply(item){
  var done=function(){prepApplyLibraryLocal(item);toast('Aplicado nesta mesa: '+item.name)};
  if(typeof CLOUD!=='undefined'&&CLOUD.on&&CLOUD.code){
    accountApi('POST','/api/rooms/'+CLOUD.code+'/library/'+item.id+'/apply',{})
      .then(done).catch(function(e){toast(e.message)});
  }else done();
}

/* ----- encontros ----- */
function prepEncountersHtml(){
  var p=ensurePrep();
  var selected=p.encounters.filter(function(e){return e.id===PREP_UI.selectedEncounterId})[0]||p.encounters[0]||null;
  if(selected)PREP_UI.selectedEncounterId=selected.id;
  var html='<div class="fx-card"><h3>Construtor de encontros</h3>'+
    '<p class="fx-muted">Monte o grupo de criaturas uma vez, coloque todo mundo no mapa em lote e a iniciativa nasce da rolagem oficial. Cada criatura entra com token, PV e ficha ligados.</p>'+
    '<div class="fx-row"><input class="fx-input" id="prep-enc-name" placeholder="Nome do encontro (ex.: Emboscada no porto)" style="flex:1;min-width:180px">'+
    '<button type="button" class="fx-btn primary" data-prep="enc-create">Criar encontro</button></div>'+
    '<div class="fx-row" style="margin-top:10px" role="group" aria-label="Encontros salvos">'+
    (p.encounters.length?p.encounters.map(function(e){
      return '<button type="button" class="fx-chip" data-prep="enc-open" data-id="'+e.id+'" aria-pressed="'+(selected&&selected.id===e.id)+'">'+esc(e.name)+'</button>';
    }).join(''):'<span class="fx-muted">Nenhum encontro ainda.</span>')+'</div></div>';
  if(!selected)return html;
  var total=selected.creatures.reduce(function(a,c){return a+(Number(c.qty)||1)},0);
  html+='<div class="fx-card"><h3>'+esc(selected.name)+'</h3>'+
    '<p class="fx-muted">'+total+' criatura(s) ao colocar no mapa.</p>'+
    '<div class="fx-list">'+
    (selected.creatures.length?selected.creatures.map(function(c){
      return '<div class="fx-item"><div class="fx-row" style="justify-content:space-between">'+
        '<span><strong>'+esc(c.name)+'</strong> ×'+c.qty+' <span class="fx-muted">PV '+c.hp+' · defesa '+c.defense+
        ' · ataque d'+c.attackDie+(c.attackBonus?'+'+c.attackBonus:'')+' · iniciativa '+(c.initiativeBonus>=0?'+':'')+c.initiativeBonus+'</span></span>'+
        '<button type="button" class="fx-btn small danger" data-prep="enc-creature-delete" data-id="'+c.id+'">Tirar</button></div></div>';
    }).join(''):'<p class="fx-muted">Adicione a primeira criatura aqui embaixo.</p>')+'</div>'+
    '<div class="fx-grid3" style="margin-top:12px">'+
    '<label class="fx-field">Criatura<input id="prep-creature-name" placeholder="Ex.: Vigia"></label>'+
    '<label class="fx-field">Quantidade<input type="number" id="prep-creature-qty" value="3" min="1" max="24"></label>'+
    '<label class="fx-field">PV<input type="number" id="prep-creature-hp" value="18" min="1"></label>'+
    '<label class="fx-field">Defesa<input type="number" id="prep-creature-defense" value="12"></label>'+
    '<label class="fx-field">Dado de ataque<select id="prep-creature-die">'+
    [4,6,8,10,12,20].map(function(d){return '<option value="'+d+'"'+(d===12?' selected':'')+'>d'+d+'</option>'}).join('')+'</select></label>'+
    '<label class="fx-field">Bônus de ataque<input type="number" id="prep-creature-attack" value="3"></label>'+
    '<label class="fx-field">Bônus de iniciativa<input type="number" id="prep-creature-init" value="2"></label>'+
    '<label class="fx-field">Imagem (opcional)<input type="file" id="prep-creature-image" accept="image/png,image/jpeg,image/webp"></label>'+
    '</div>'+
    '<div class="fx-row" style="margin-top:10px">'+
    '<button type="button" class="fx-btn" data-prep="enc-creature-add">Adicionar criatura</button>'+
    '<button type="button" class="fx-btn primary" data-prep="enc-spawn" '+(total?'':'disabled')+'>Colocar no mapa + iniciativa oficial</button>'+
    '<button type="button" class="fx-btn" data-prep="library-save-encounter">Guardar na biblioteca</button>'+
    '<button type="button" class="fx-btn danger" data-prep="enc-delete">Apagar encontro</button></div></div>';
  return html;
}
function prepSpawnEncounter(enc){
  var flat=[];
  enc.creatures.forEach(function(c){
    for(var i=0;i<(Number(c.qty)||1);i++)flat.push({creature:c,index:i+1});
  });
  if(!flat.length){toast('Adicione criaturas antes de colocar no mapa.');return}
  if(flat.length>32){toast('Máximo de 32 criaturas por encontro, para a iniciativa oficial caber numa rolagem.');return}
  var grid=activeGrid();
  var positions=prepSpawnPositions(flat.length,grid.cols||16,Math.ceil((grid.cols||16)*0.625),
    S.board.placed.map(function(pl){return{x:Math.round(pl.x),y:Math.round(pl.y)}}));
  var placedNow=[];
  flat.forEach(function(entry,i){
    var c=entry.creature;
    var name=(Number(c.qty)||1)>1?c.name+' '+entry.index:c.name;
    var tk=newTokenDraft({name:name,kind:'npc',released:true,ownerId:ME.playerId,ownerName:ME.name,
      image:c.image||'assets/art/retrato-goblin.webp',original:c.image||null,
      hp:c.hp,maxHp:c.hp,frameColor:'#e05c4a'});
    S.tokens.push(tk);
    var tracker=newTracker({title:name+' · PV',icon:'♥',color:'#c0392b',format:'barra',
      value:c.hp,max:c.hp,ownerType:'token',ownerId:ME.playerId,ownerName:ME.name,visibility:'mestre'});
    S.trackers.push(tracker);
    var pl={id:uid('peca'),tokenId:tk.id,snapshot:JSON.parse(JSON.stringify(tk)),
      x:positions[i].x,y:positions[i].y,locked:false,ownerId:ME.playerId,
      encounterId:enc.id,creatureId:c.id,
      sheet:{name:name,hp:c.hp,maxHp:c.hp,defense:c.defense,attackDie:c.attackDie,
        attackBonus:c.attackBonus,initiativeBonus:c.initiativeBonus,trackerId:tracker.id}};
    tracker.ownerId=pl.id;
    S.board.placed.push(pl);placedNow.push(pl);
  });
  save();broadcastBoard();drawMapCanvas();renderWidgets();
  toast(placedNow.length+' criatura(s) no mapa. Rolando a iniciativa oficial…');
  rollFromApp(placedNow.length+'d20',{reason:'Iniciativa · '+enc.name,origin:'encontro'}).then(function(res){
    var panel=S.panels.filter(function(p){return p.type==='iniciativa'})[0]||addPanel('iniciativa');
    var existing=(panel.data.order||[]).filter(function(o){
      return !placedNow.some(function(pl){return pl.id===o.placedId})});
    var fresh=placedNow.map(function(pl,i){
      var bonus=Number(pl.sheet.initiativeBonus)||0;
      return{name:pl.sheet.name,init:(res.faces[i]||1)+bonus,ownerId:pl.ownerId,
        placedId:pl.id,tokenId:pl.tokenId,trackerId:pl.sheet.trackerId,encounterId:enc.id};
    });
    panel.data.order=existing.concat(fresh).sort(function(a,b){return b.init-a.init});
    panel.data.turn=0;panel.data.round=1;
    save();renderWidgets();renderSheetBody();
    toast('Iniciativa oficial montada para '+enc.name+'.');
  }).catch(function(){toast('Criaturas colocadas; a iniciativa oficial não rolou agora. Tente pelo painel de iniciativa.')});
}

/* ----- ferramentas de cena ----- */
function prepLocksHtml(host){
  var locks=PREP_UI.locks;
  var html='<div class="fx-card"><h3>Cadeado com senha</h3>'+
    '<p class="fx-muted">A senha fica só no servidor, protegida. Jogador tenta aqui; acertou, abre só para ele e revela o conteúdo guardado.</p>';
  if(host){
    html+='<div class="fx-grid2"><label class="fx-field">Nome<input id="prep-lock-name" placeholder="Ex.: Cofre do vigia"></label>'+
      '<label class="fx-field">Senha<input id="prep-lock-password" type="password" autocomplete="new-password"></label>'+
      '<label class="fx-field">Dica (pública)<input id="prep-lock-hint" placeholder="Ex.: ano da fundação"></label>'+
      '<label class="fx-field">Conteúdo ao abrir<input id="prep-lock-reward" placeholder="Ex.: Dentro há uma chave de cobre."></label></div>'+
      '<button type="button" class="fx-btn primary" data-prep="lock-create">Criar cadeado</button> '+
      '<button type="button" class="fx-btn" data-prep="locks-refresh">Atualizar</button>';
  }
  if(!host)html+='<div class="fx-row"><button type="button" class="fx-btn small" data-prep="locks-refresh">Atualizar cadeados</button></div>';
  if(PREP_UI.locksError)html+='<p class="fx-muted">'+esc(PREP_UI.locksError)+'</p>';
  if(locks===null)html+='<p class="fx-muted">Carregando cadeados…</p>';
  else if(!locks.length)html+='<p class="fx-muted">Nenhum cadeado nesta mesa.</p>';
  else html+='<div class="fx-list" style="margin-top:10px">'+locks.map(function(lock){
    return '<div class="fx-item"><strong>'+(lock.unlocked?'🔓':'🔒')+' '+esc(lock.name)+'</strong>'+
      (lock.hint?' <span class="fx-muted">Dica: '+esc(lock.hint)+'</span>':'')+
      (lock.unlocked&&lock.reward?'<p>'+esc(lock.reward)+'</p>':'')+
      (!lock.unlocked?'<div class="fx-row" style="margin-top:8px"><input class="fx-input" type="password" id="prep-lock-try-'+lock.id+'" placeholder="Senha" style="flex:1;min-width:140px">'+
        '<button type="button" class="fx-btn primary" data-prep="lock-try" data-id="'+lock.id+'">Tentar abrir</button></div>':'')+
      (host?'<div class="fx-row" style="margin-top:8px"><button type="button" class="fx-btn small danger" data-prep="lock-delete" data-id="'+lock.id+'">Apagar cadeado</button></div>':'')+
      '</div>';
  }).join('')+'</div>';
  return html+'</div>';
}
function prepLocksRefresh(){
  if(typeof CLOUD==='undefined'||!CLOUD.on||!CLOUD.code){
    PREP_UI.locks=[];PREP_UI.locksError='Cadeado com senha precisa do servidor da mesa (nuvem).';
    if(SHEET.open&&SHEET.tab==='preparacao')renderSheetBody();
    return;
  }
  cloudApi('GET','/api/rooms/'+CLOUD.code+'/locks').then(function(out){
    PREP_UI.locks=out.locks||[];PREP_UI.locksError='';
    if(SHEET.open&&SHEET.tab==='preparacao')renderSheetBody();
  }).catch(function(e){
    PREP_UI.locks=[];PREP_UI.locksError=e.message;
    if(SHEET.open&&SHEET.tab==='preparacao')renderSheetBody();
  });
}
function prepSceneToolsHtml(){
  var p=ensurePrep(),tools=p.sceneTools,boss=tools.boss;
  var html='<div class="fx-card"><h3>Fases até o boss</h3>'+
    '<div class="fx-grid3"><label class="fx-field">Nome<input id="prep-boss-name" value="'+esc(boss.name)+'" placeholder="Ex.: Guardião da caldeira"></label>'+
    '<label class="fx-field">Fase atual<input type="number" id="prep-boss-phase" value="'+boss.phase+'" min="1" max="12"></label>'+
    '<label class="fx-field">Total de fases<input type="number" id="prep-boss-total" value="'+boss.total+'" min="1" max="12"></label></div>'+
    '<label class="fx-field">Notas secretas das fases<textarea id="prep-boss-notes" rows="3" placeholder="Só o mestre vê.">'+esc(boss.notes||'')+'</textarea></label>'+
    '<div class="fx-prep-phases" aria-label="Fases do chefe">'+
    Array.from({length:Math.max(1,boss.total)},function(_,i){
      return '<span class="'+(i<boss.phase?'on':'')+'">'+(i+1)+'</span>'}).join('')+'</div>'+
    '<div class="fx-row" style="margin-top:10px"><button type="button" class="fx-btn primary" data-prep="boss-save">Salvar fases</button>'+
    '<button type="button" class="fx-btn" data-prep="boss-next">Avançar fase</button>'+
    '<button type="button" class="fx-chip" data-prep="boss-visible" aria-pressed="'+!!boss.visible+'">'+
    (boss.visible?'Visível para a mesa':'Escondido da mesa')+'</button></div></div>';
  html+='<div class="fx-card"><h3>Relógios de progresso</h3>'+
    '<div class="fx-grid3"><label class="fx-field">Nome<input id="prep-clock-label" placeholder="Ex.: Pressão da caldeira"></label>'+
    '<label class="fx-field">Segmentos<input type="number" id="prep-clock-max" value="6" min="2" max="24"></label></div>'+
    '<button type="button" class="fx-btn primary" data-prep="clock-create">Criar relógio</button>'+
    '<div class="fx-list" style="margin-top:10px">'+
    (tools.clocks.length?tools.clocks.map(function(c){
      return '<div class="fx-item"><div class="fx-row" style="justify-content:space-between"><span><strong>'+esc(c.label)+'</strong> '+c.value+'/'+c.max+
        ' <span class="fx-muted">'+(c.visible?'visível':'secreto')+'</span></span>'+
        '<span class="fx-row"><button type="button" class="fx-btn small" data-prep="clock-dec" data-id="'+c.id+'">−</button>'+
        '<button type="button" class="fx-btn small" data-prep="clock-inc" data-id="'+c.id+'">+</button>'+
        '<button type="button" class="fx-btn small" data-prep="clock-visible" data-id="'+c.id+'">'+(c.visible?'Esconder':'Revelar')+'</button>'+
        '<button type="button" class="fx-btn small danger" data-prep="clock-delete" data-id="'+c.id+'">Apagar</button></span></div>'+
        '<div class="fx-prep-clock">'+Array.from({length:c.max},function(_,i){
          return '<i class="'+(i<c.value?'on':'')+'"></i>'}).join('')+'</div></div>';
    }).join(''):'<p class="fx-muted">Nenhum relógio ainda.</p>')+'</div></div>';
  html+='<div class="fx-card"><h3>Rumores</h3>'+
    '<div class="fx-row"><input class="fx-input" id="prep-rumor-text" placeholder="Escreva um rumor…" style="flex:1;min-width:180px">'+
    '<button type="button" class="fx-btn" data-prep="rumor-create">Guardar rumor</button>'+
    '<button type="button" class="fx-btn" data-prep="rumor-generate">Gerar rumor</button></div>'+
    '<div class="fx-list" style="margin-top:10px">'+
    (tools.rumors.length?tools.rumors.map(function(r){
      return '<div class="fx-item"><div class="fx-row" style="justify-content:space-between"><span>'+esc(r.text)+
        ' <span class="fx-muted">'+(r.revealed?'ouvido pela mesa':'guardado')+'</span></span>'+
        '<span class="fx-row"><button type="button" class="fx-btn small" data-prep="rumor-reveal" data-id="'+r.id+'">'+(r.revealed?'Recolher':'Espalhar')+'</button>'+
        '<button type="button" class="fx-btn small danger" data-prep="rumor-delete" data-id="'+r.id+'">Apagar</button></span></div></div>';
    }).join(''):'<p class="fx-muted">Nenhum rumor guardado.</p>')+'</div></div>';
  html+='<div class="fx-card"><h3>Tarô</h3>'+
    '<p class="fx-muted">Saque uma carta para inspirar a cena. Ela nasce secreta; revele só se quiser que a mesa veja.</p>'+
    '<div class="fx-row"><button type="button" class="fx-btn primary" data-prep="tarot-draw">Sacar carta</button>'+
    '<button type="button" class="fx-btn" data-prep="tarot-clear">Embaralhar de volta</button></div>'+
    '<div class="fx-prep-tarot-grid" style="margin-top:10px">'+
    (tools.tarotDrawn.length?tools.tarotDrawn.map(function(c){
      return '<div class="fx-prep-tarot"><strong>'+esc(c.name)+(c.reversed?' · invertida':'')+'</strong>'+
        '<p>'+esc(c.reading)+'</p><span class="fx-muted">'+(c.revealed?'revelada':'secreta')+'</span>'+
        '<div class="fx-row" style="margin-top:8px"><button type="button" class="fx-btn small" data-prep="tarot-reveal" data-id="'+c.id+'">'+(c.revealed?'Esconder':'Revelar')+'</button></div></div>';
    }).join(''):'<p class="fx-muted">Nenhuma carta sacada.</p>')+'</div></div>';
  html+='<div class="fx-card"><h3>Nomes e tabelas aleatórias</h3>'+
    '<div class="fx-row" role="group" aria-label="Gerador de nomes">'+
    [['pessoa','Nome de pessoa'],['lugar','Nome de lugar'],['taverna','Nome de taverna']].map(function(x){
      return '<button type="button" class="fx-btn" data-prep="name-generate" data-kind="'+x[0]+'">'+x[1]+'</button>'}).join('')+'</div>'+
    (tools.lastName?'<p class="fx-prep-result">'+esc(tools.lastName)+'</p>':'')+
    '<div class="fx-row" style="margin-top:10px" role="group" aria-label="Tabelas aleatórias">'+
    [['rumor','Rumor'],['tesouro','Tesouro'],['encontro','Encontro'],['clima','Clima'],['complicacao','Complicação']].map(function(x){
      return '<button type="button" class="fx-chip" data-prep="table-roll" data-kind="'+x[0]+'">'+x[1]+'</button>'}).join('')+'</div>'+
    (tools.lastTable?'<p class="fx-prep-result">'+esc(tools.lastTable)+'</p>':'')+
    '<p class="fx-muted">Gerador de cenário pronto continua no Editor de mapas, com masmorra, taverna, floresta, vila e caverna em um toque.</p></div>';
  html+=prepLocksHtml(true);
  return html;
}

/* ----- caderno do mestre por trecho ----- */
function prepNotebookHtml(){
  var p=ensurePrep();
  var selected=p.notebook.filter(function(n){return n.id===PREP_UI.selectedNoteId})[0]||p.notebook[0]||null;
  if(selected)PREP_UI.selectedNoteId=selected.id;
  var people=presenceList().filter(function(x){return !x.me});
  var html='<div class="fx-card"><h3>Caderno do mestre</h3>'+
    '<p class="fx-muted">Cada trecho tem privacidade própria: privado, toda a mesa ou só uma pessoa. Compartilhar manda só aquele trecho; o resto da nota continua secreto.</p>'+
    '<div class="fx-row"><input class="fx-input" id="prep-note-title" placeholder="Título da nota" style="flex:1;min-width:160px">'+
    '<button type="button" class="fx-btn primary" data-prep="note-create">Nova nota</button>'+
    '<button type="button" class="fx-btn" data-prep="library-save-notebook">Guardar caderno na biblioteca</button></div>'+
    '<div class="fx-row" style="margin-top:10px" role="group" aria-label="Notas do mestre">'+
    (p.notebook.length?p.notebook.map(function(n){
      return '<button type="button" class="fx-chip" data-prep="note-open" data-id="'+n.id+'" aria-pressed="'+(selected&&selected.id===n.id)+'">'+esc(n.title)+'</button>';
    }).join(''):'<span class="fx-muted">Nenhuma nota ainda.</span>')+'</div></div>';
  if(!selected)return html;
  html+='<div class="fx-card"><h3>'+esc(selected.title)+'</h3>'+
    '<div class="fx-list">'+
    (selected.segments.length?selected.segments.map(function(seg){
      var audience=seg.audience==='privado'?'privado':seg.audience==='todos'?'toda a mesa':'só uma pessoa';
      return '<div class="fx-item"><strong>'+esc(seg.title||'Trecho')+'</strong> <span class="fx-pill">'+audience+'</span>'+
        '<p>'+esc(seg.text).replace(/\n/g,'<br>')+'</p>'+
        '<div class="fx-row"><button type="button" class="fx-btn small primary" data-prep="note-share" data-id="'+seg.id+'">Compartilhar trecho</button>'+
        '<button type="button" class="fx-btn small danger" data-prep="note-segment-delete" data-id="'+seg.id+'">Apagar trecho</button></div></div>';
    }).join(''):'<p class="fx-muted">Nenhum trecho ainda.</p>')+'</div>'+
    '<div class="fx-grid2" style="margin-top:12px">'+
    '<label class="fx-field">Título do trecho<input id="prep-segment-title" placeholder="Ex.: O que o vigia sabe"></label>'+
    '<label class="fx-field">Quem pode ver<select id="prep-segment-audience">'+
    '<option value="privado">Privado — só o mestre</option><option value="todos">Toda a mesa</option>'+
    people.map(function(person){return '<option value="'+esc(person.playerId)+'">Só '+esc(person.name)+'</option>'}).join('')+
    '</select></label></div>'+
    '<label class="fx-field">Texto<textarea id="prep-segment-text" rows="4" placeholder="Escreva o trecho…"></textarea></label>'+
    '<div class="fx-row"><button type="button" class="fx-btn primary" data-prep="note-segment-add">Adicionar trecho</button>'+
    '<button type="button" class="fx-btn danger" data-prep="note-delete">Apagar nota</button></div></div>';
  return html;
}
function prepShareSegment(note,seg){
  if(seg.audience==='privado'){toast('Trecho privado: mude a privacidade dele antes de compartilhar.');return}
  S.sharedNotebook=(S.sharedNotebook||[]).filter(function(x){return x.id!==seg.id});
  S.sharedNotebook.push({id:seg.id,title:note.title+' · '+(seg.title||'Trecho'),
    text:seg.text,audience:seg.audience,at:Date.now()});
  save();
  if(typeof deliverNoteShare==='function'){
    var person=presenceList().filter(function(x){return x.playerId===seg.audience})[0];
    deliverNoteShare({id:seg.id,title:note.title+' · '+(seg.title||'Trecho'),text:seg.text,
      toName:seg.audience==='todos'?'':(person?person.name:''),fromName:ME.name,at:Date.now()},
      {playerId:ME.playerId,name:ME.name});
  }
  toast(seg.audience==='todos'?'Trecho compartilhado com toda a mesa.':'Trecho compartilhado só com a pessoa escolhida.');
}

/* ----- integração com trilho, abas e ajuda ----- */
TABS.splice(4,0,['preparacao','Preparação']);
if(typeof FX5_HELP!=='undefined'){
  FX5_HELP.preparacao={title:'Preparação do mestre',
    body:'Editor de mapas, atlas, biblioteca da conta, encontros, ferramentas de cena e caderno por trecho. Tudo nasce secreto: só aparece para a mesa quando você publica, entrega ou revela. Exemplo: oculte o tabuleiro, prepare a próxima sala e mostre de uma vez.'};
}
var _renderDockPrep=renderDock;
renderDock=function(){
  _renderDockPrep();
  var dock=$('#fx-dock');if(!dock||dock.querySelector('[data-tab="preparacao"]'))return;
  var btn=document.createElement('button');
  btn.type='button';btn.className='fx-rail-btn';btn.dataset.act='open-sheet';btn.dataset.tab='preparacao';
  btn.setAttribute('aria-label',isHost()
    ?'Preparação do mestre — editor, atlas, biblioteca, encontros e caderno secreto'
    :'Ferramentas da cena — só o que o mestre revelou');
  btn.title=btn.getAttribute('aria-label');
  btn.innerHTML=railIcon('quadro')+'<span class="fx-rail-label">'+(isHost()?'Preparar':'Cena')+'</span>';
  var sep=dock.querySelector('.fx-rail-sep');
  if(sep)dock.insertBefore(btn,sep);else dock.appendChild(btn);
  btn.classList.toggle('fx-rail-active',!!(SHEET.open&&SHEET.tab==='preparacao'));
  btn.setAttribute('aria-pressed',String(!!(SHEET.open&&SHEET.tab==='preparacao')));
};
var _renderSheetBodyPrep=renderSheetBody;
renderSheetBody=function(){
  if(SHEET.open&&SHEET.tab==='preparacao'){
    var el=document.getElementById('fx-sheet');
    var body=document.getElementById('fx-sheet-body');
    if(el){el.dataset.tab='preparacao';el.className='fx-sheet wide fx-drawer'}
    if(body){
      body.innerHTML=tabPreparacao();
      var head=document.querySelector('#fx-sheet .fx-head h2');
      if(head)head.textContent=isHost()?'Preparação do mestre':'Ferramentas da cena';
      if(isHost()&&ensurePrep().section==='editor'){
        if(typeof bindBoard==='function')bindBoard();
        if(typeof drawStampPreviews==='function')drawStampPreviews();
      }
      if(isHost()&&ensurePrep().section==='biblioteca'&&PREP_UI.library===null&&!PREP_UI.libraryLoading){
        setTimeout(prepLibraryRefresh,0);
      }
      if((!isHost()||ensurePrep().section==='cena')&&PREP_UI.locks===null){
        setTimeout(prepLocksRefresh,0);
      }
    }
    return;
  }
  _renderSheetBodyPrep();
};
document.addEventListener('change',function(e){
  if(e.target.id==='prep-uvtt-file')prepImportUvttFile(e.target.files&&e.target.files[0]);
  if(e.target.id==='prep-atlas-image'&&e.target.files&&e.target.files[0]){
    var p=ensurePrep();
    var node=p.atlas.filter(function(n){return n.id===p.selectedAtlasId})[0];
    if(!node)return;
    processImageFile(e.target.files[0],function(dataUrl){
      var img=new Image();
      img.onload=function(){
        var max=900,scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));
        var canvas=document.createElement('canvas');
        canvas.width=Math.round(img.naturalWidth*scale);canvas.height=Math.round(img.naturalHeight*scale);
        canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
        node.image=canvas.toDataURL('image/jpeg',0.82);prepChanged();
        toast('Imagem guardada em '+node.name+'.');
      };
      img.src=dataUrl;
    });
  }
});
document.addEventListener('click',function(e){
  var btn=e.target.closest&&e.target.closest('[data-prep]');
  if(!btn)return;
  var act=btn.dataset.prep,id=btn.dataset.id,p=ensurePrep(),tools=p.sceneTools;
  function val(sel){var el=$(sel);return el?el.value:''}
  if(act==='section'){
    p.section=btn.dataset.value;save();renderSheetBody();
    if(p.section==='biblioteca'&&PREP_UI.library===null)prepLibraryRefresh();
    if(p.section==='cena'&&PREP_UI.locks===null)prepLocksRefresh();
  }
  else if(act==='brush-forest'){BOARD.tool='carimbo';BOARD.stamp='arvore';BOARD.stampCat='Natureza';BOARD.brush=3;BOARD.terrain='grama';renderSheetBody();toast('Pincel de floresta: arraste no mapa para espalhar árvores.')}
  else if(act==='brush-water'){BOARD.tool='terreno';BOARD.terrain='agua';BOARD.brush=2;renderSheetBody()}
  else if(act==='brush-path'){BOARD.tool='terreno';BOARD.terrain='estrada';BOARD.brush=1;renderSheetBody()}
  else if(act==='brush-grass'){BOARD.tool='terreno';BOARD.terrain='grama';BOARD.brush=3;renderSheetBody()}
  else if(act==='map-playable')prepPublishPlayableMap();
  else if(act==='atlas-open'){p.selectedAtlasId=id||null;save();renderSheetBody()}
  else if(act==='atlas-create'){
    var name=val('#prep-atlas-name').trim();
    if(!name){toast('Dê um nome ao lugar.');return}
    var node={id:uid('atlas'),name:name.slice(0,70),kind:val('#prep-atlas-kind')||'Lugar',
      parentId:p.selectedAtlasId||null,image:'',notes:val('#prep-atlas-notes').slice(0,2000),
      secret:true,scenarioId:null,createdAt:Date.now()};
    p.atlas.push(node);p.selectedAtlasId=node.id;prepChanged();
    toast('Lugar criado no atlas: '+node.name);
  }
  else if(act==='atlas-link-map'){
    var n1=p.atlas.filter(function(n){return n.id===id})[0];
    if(n1){n1.scenarioId=activeScenario().id;prepChanged();toast('Mapa atual ligado a '+n1.name+'.')}
  }
  else if(act==='atlas-map'){
    var n2=p.atlas.filter(function(n){return n.id===id})[0];
    if(n2&&n2.scenarioId&&S.scenarios.some(function(sc){return sc.id===n2.scenarioId})){
      S.activeScenarioId=n2.scenarioId;p.section='editor';prepChanged();
    }else toast('O mapa ligado não está mais nesta mesa.');
  }
  else if(act==='atlas-delete'){
    var n3=p.atlas.filter(function(n){return n.id===id})[0];
    if(n3&&fxConfirmOnce('atlas-'+id,'Apagar '+n3.name+' e tudo dentro dele?')){
      var remove={};remove[id]=1;
      prepAtlasDescendants(p.atlas,id).forEach(function(x){remove[x]=1});
      p.atlas=p.atlas.filter(function(n){return !remove[n.id]});
      p.selectedAtlasId=n3.parentId||null;prepChanged();
    }
  }
  else if(act==='library-refresh')prepLibraryRefresh();
  else if(act==='library-save-map'){
    var sc=activeScenario();
    prepLibrarySave('mapa',sc.name,{scenario:JSON.parse(JSON.stringify(sc)),
      map:JSON.parse(JSON.stringify(ensureMap())),
      immersion:JSON.parse(JSON.stringify(ensureImmersion())),
      board:JSON.parse(JSON.stringify(S.board))});
  }
  else if(act==='library-save-token'){
    if(!S.tokens.length){toast('Crie um token com foto primeiro.');return}
    prepLibrarySave('token',S.tokens[0].name,{token:JSON.parse(JSON.stringify(S.tokens[0]))});
  }
  else if(act==='library-save-document'){
    var docs=ensureImmersion().documents;
    if(!docs.length){toast('Crie um documento na Imersão primeiro.');return}
    prepLibrarySave('documento',docs[0].title,{document:JSON.parse(JSON.stringify(docs[0]))});
  }
  else if(act==='library-save-object'){
    var objs=ensureImmersion().objects;
    if(!objs.length){toast('Coloque um objeto de luz na Imersão primeiro.');return}
    prepLibrarySave('objeto',objs[0].name||'Objeto de luz',
      {object:{name:objs[0].name||'Objeto de luz',immersionObject:JSON.parse(JSON.stringify(objs[0]))}});
  }
  else if(act==='library-save-atlas'){
    if(!p.atlas.length){toast('Crie um lugar no atlas primeiro.');return}
    prepLibrarySave('atlas','Atlas da campanha',{atlas:JSON.parse(JSON.stringify(p.atlas))});
  }
  else if(act==='library-save-encounter'){
    var enc1=p.encounters.filter(function(x){return x.id===PREP_UI.selectedEncounterId})[0];
    if(enc1)prepLibrarySave('encontro',enc1.name,{encounter:JSON.parse(JSON.stringify(enc1))});
  }
  else if(act==='library-save-notebook'){
    if(!p.notebook.length){toast('Escreva uma nota no caderno do mestre primeiro.');return}
    prepLibrarySave('caderno','Caderno do mestre',{notebook:JSON.parse(JSON.stringify(p.notebook))});
  }
  else if(act==='library-apply'){
    var item=(PREP_UI.library||[]).filter(function(x){return x.id===id})[0];
    if(item)prepLibraryApply(item);
  }
  else if(act==='library-delete'){
    if(fxConfirmOnce('bib-'+id,'Apagar esse item da sua biblioteca?')){
      accountApi('DELETE','/api/me/library/'+id).then(function(){
        toast('Item apagado da biblioteca.');prepLibraryRefresh();
      }).catch(function(err){toast(err.message)});
    }
  }
  else if(act==='enc-create'){
    var encName=val('#prep-enc-name').trim()||'Novo encontro';
    var enc={id:uid('encontro'),name:encName.slice(0,70),creatures:[],createdAt:Date.now()};
    p.encounters.push(enc);PREP_UI.selectedEncounterId=enc.id;prepChanged();
  }
  else if(act==='enc-open'){PREP_UI.selectedEncounterId=id;renderSheetBody()}
  else if(act==='enc-delete'){
    if(fxConfirmOnce('enc-'+id,'Apagar este encontro?')){
      p.encounters=p.encounters.filter(function(x){return x.id!==id});
      PREP_UI.selectedEncounterId=null;prepChanged();
    }
  }
  else if(act==='enc-creature-add'){
    var enc2=p.encounters.filter(function(x){return x.id===PREP_UI.selectedEncounterId})[0];
    if(!enc2)return;
    var creatureName=val('#prep-creature-name').trim();
    if(!creatureName){toast('Dê um nome à criatura.');return}
    var fileEl=$('#prep-creature-image');
    var addCreature=function(image){
      enc2.creatures.push({id:uid('criatura'),name:creatureName.slice(0,50),
        qty:clamp(Number(val('#prep-creature-qty'))||1,1,24),
        hp:Math.max(1,Number(val('#prep-creature-hp'))||10),
        defense:Number(val('#prep-creature-defense'))||10,
        attackDie:Number(val('#prep-creature-die'))||12,
        attackBonus:Number(val('#prep-creature-attack'))||0,
        initiativeBonus:Number(val('#prep-creature-init'))||0,image:image||''});
      prepChanged();toast('Criatura adicionada ao encontro.');
    };
    if(fileEl&&fileEl.files&&fileEl.files[0]){
      processImageFile(fileEl.files[0],function(dataUrl){
        squareCropDataUrl(dataUrl,addCreature);
      });
    }else addCreature('');
  }
  else if(act==='enc-creature-delete'){
    var enc3=p.encounters.filter(function(x){return x.id===PREP_UI.selectedEncounterId})[0];
    if(enc3){enc3.creatures=enc3.creatures.filter(function(c){return c.id!==id});prepChanged()}
  }
  else if(act==='enc-spawn'){
    var enc4=p.encounters.filter(function(x){return x.id===PREP_UI.selectedEncounterId})[0];
    if(enc4)prepSpawnEncounter(enc4);
  }
  else if(act==='boss-save'||act==='boss-next'||act==='boss-visible'){
    tools.boss.name=val('#prep-boss-name').slice(0,70);
    tools.boss.total=clamp(Number(val('#prep-boss-total'))||3,1,12);
    tools.boss.phase=clamp(Number(val('#prep-boss-phase'))||1,1,tools.boss.total);
    tools.boss.notes=val('#prep-boss-notes').slice(0,2000);
    if(act==='boss-next')tools.boss.phase=Math.min(tools.boss.total,tools.boss.phase+1);
    if(act==='boss-visible')tools.boss.visible=!tools.boss.visible;
    prepSyncPublic();prepChanged();
    toast(tools.boss.visible?'Fases do boss visíveis para a mesa (sem as notas).':'Fases do boss salvas em segredo.');
  }
  else if(act==='clock-create'){
    var label=val('#prep-clock-label').trim();
    if(!label){toast('Dê um nome ao relógio.');return}
    tools.clocks.push({id:uid('relogio'),label:label.slice(0,60),value:0,
      max:clamp(Number(val('#prep-clock-max'))||6,2,24),visible:false});
    prepSyncPublic();prepChanged();
  }
  else if(act==='clock-inc'||act==='clock-dec'||act==='clock-visible'||act==='clock-delete'){
    var clock=tools.clocks.filter(function(c){return c.id===id})[0];
    if(act==='clock-delete')tools.clocks=tools.clocks.filter(function(c){return c.id!==id});
    else if(clock){
      if(act==='clock-inc')clock.value=Math.min(clock.max,clock.value+1);
      if(act==='clock-dec')clock.value=Math.max(0,clock.value-1);
      if(act==='clock-visible')clock.visible=!clock.visible;
    }
    prepSyncPublic();prepChanged();
  }
  else if(act==='rumor-create'||act==='rumor-generate'){
    var rumorText=act==='rumor-generate'?prepPick(PREP_TABLES.rumor):val('#prep-rumor-text').trim();
    if(!rumorText){toast('Escreva o rumor ou gere um.');return}
    tools.rumors.push({id:uid('rumor'),text:rumorText.slice(0,240),revealed:false});
    prepSyncPublic();prepChanged();
  }
  else if(act==='rumor-reveal'||act==='rumor-delete'){
    var rumor=tools.rumors.filter(function(r){return r.id===id})[0];
    if(act==='rumor-delete')tools.rumors=tools.rumors.filter(function(r){return r.id!==id});
    else if(rumor)rumor.revealed=!rumor.revealed;
    prepSyncPublic();prepChanged();
  }
  else if(act==='tarot-draw'){
    var card=prepDrawTarot(null,tools.tarotDrawn);
    card.id=uid('tarot');card.revealed=false;card.at=Date.now();
    tools.tarotDrawn.push(card);prepSyncPublic();prepChanged();
    toast('Carta sacada em segredo: '+card.name);
  }
  else if(act==='tarot-clear'){tools.tarotDrawn=[];prepSyncPublic();prepChanged()}
  else if(act==='tarot-reveal'){
    var drawn=tools.tarotDrawn.filter(function(c){return c.id===id})[0];
    if(drawn)drawn.revealed=!drawn.revealed;
    prepSyncPublic();prepChanged();
  }
  else if(act==='name-generate'){
    tools.lastName=prepGenerateName(btn.dataset.kind);prepChanged();
  }
  else if(act==='table-roll'){
    tools.lastTable=prepPick(PREP_TABLES[btn.dataset.kind]||PREP_TABLES.rumor);prepChanged();
  }
  else if(act==='locks-refresh')prepLocksRefresh();
  else if(act==='lock-create'){
    if(typeof CLOUD==='undefined'||!CLOUD.on){toast('Cadeado com senha precisa do servidor da mesa (nuvem).');return}
    cloudApi('POST','/api/rooms/'+CLOUD.code+'/locks',{
      name:val('#prep-lock-name'),password:val('#prep-lock-password'),
      hint:val('#prep-lock-hint'),reward:val('#prep-lock-reward')
    }).then(function(){toast('Cadeado criado. A senha ficou só no servidor.');prepLocksRefresh()})
      .catch(function(err){toast(err.message)});
  }
  else if(act==='lock-try'){
    cloudApi('POST','/api/rooms/'+CLOUD.code+'/locks/'+id+'/attempt',
      {password:val('#prep-lock-try-'+id)})
      .then(function(out){
        toast('Cadeado aberto!'+(out.lock&&out.lock.reward?' '+out.lock.reward:''));
        prepLocksRefresh();
      }).catch(function(err){toast(err.message)});
  }
  else if(act==='lock-delete'){
    if(fxConfirmOnce('cadeado-'+id,'Apagar este cadeado?')){
      cloudApi('DELETE','/api/rooms/'+CLOUD.code+'/locks/'+id)
        .then(function(){toast('Cadeado apagado.');prepLocksRefresh()})
        .catch(function(err){toast(err.message)});
    }
  }
  else if(act==='note-create'){
    var note={id:uid('nota'),title:(val('#prep-note-title').trim()||'Nova nota').slice(0,70),
      segments:[],createdAt:Date.now(),updatedAt:Date.now()};
    p.notebook.push(note);PREP_UI.selectedNoteId=note.id;prepChanged();
  }
  else if(act==='note-open'){PREP_UI.selectedNoteId=id;renderSheetBody()}
  else if(act==='note-delete'){
    if(fxConfirmOnce('nota-'+id,'Apagar esta nota inteira?')){
      p.notebook=p.notebook.filter(function(n){return n.id!==id});
      PREP_UI.selectedNoteId=null;prepChanged();
    }
  }
  else if(act==='note-segment-add'){
    var note2=p.notebook.filter(function(n){return n.id===PREP_UI.selectedNoteId})[0];
    if(!note2)return;
    var text=val('#prep-segment-text').trim();
    if(!text){toast('Escreva o trecho antes de adicionar.');return}
    note2.segments.push({id:uid('trecho'),title:val('#prep-segment-title').slice(0,70),
      text:text.slice(0,4000),audience:val('#prep-segment-audience')||'privado',at:Date.now()});
    note2.updatedAt=Date.now();prepChanged();
  }
  else if(act==='note-segment-delete'){
    var note3=p.notebook.filter(function(n){return n.id===PREP_UI.selectedNoteId})[0];
    if(note3){note3.segments=note3.segments.filter(function(s){return s.id!==id});prepChanged()}
  }
  else if(act==='note-share'){
    var note4=p.notebook.filter(function(n){return n.id===PREP_UI.selectedNoteId})[0];
    var seg=note4&&note4.segments.filter(function(s){return s.id===id})[0];
    if(note4&&seg)prepShareSegment(note4,seg);
  }
});
ensurePrep();
prepSyncPublic();
renderDock();
}
/* A camada Plus continua no módulo 24 (sistemas e conteúdo);
   o fechamento do escopo fica no último módulo. */
