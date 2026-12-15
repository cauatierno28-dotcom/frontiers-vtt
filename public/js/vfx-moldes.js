/* Frontiers: oito coreografias de mesa, independentes da escola de VFX. */
(function(global){
  'use strict';
  var TAU = Math.PI * 2;
  var modes = Object.freeze([
    {id:'impacto',label:'Impacto',help:'Um ponto ou token; a energia aperta e se solta.'},
    {id:'disparo',label:'Disparo',help:'Viaja da origem ao destino com um rastro curto.'},
    {id:'feixe',label:'Feixe',help:'Traça uma linha de energia e termina num foco brilhante.'},
    {id:'cone',label:'Cone',help:'Abre três leques na direção escolhida.'},
    {id:'onda',label:'Onda',help:'Frente circular que cresce e se desfaz para fora.'},
    {id:'aura',label:'Aura',help:'Três núcleos orbitam o ponto selecionado.'},
    {id:'barreira',label:'Barreira',help:'Quatro focos erguem um painel transversal.'},
    {id:'varredura',label:'Varredura',help:'Uma meia-lua corta a frente em sequência.'}
  ].map(Object.freeze));
  var palette = Object.freeze([
    {id:'original',label:'Original',hue:0},{id:'rubra',label:'Rubra',hue:12},
    {id:'glacial',label:'Glacial',hue:196},{id:'esmeralda',label:'Esmeralda',hue:149},
    {id:'violeta',label:'Violeta',hue:280},{id:'dourada',label:'Dourada',hue:45}
  ].map(Object.freeze));
  function own(list,id){return list.find(function(m){return m.id===id;})||list[0];}
  function valid(o){
    o=o||{};
    var n=function(n,lo,hi,otherwise){return Number.isFinite(n)?Math.min(hi,Math.max(lo,n)):otherwise;};
    return {layout:own(modes,o.layout).id,tint:own(palette,o.tint).id,
      scale:n(o.scale,.55,1.8,1), angle:n(o.angle,0,359.999,0), reach:n(o.reach,.8,4,2.7)};
  }
  function phase(t,a,b){
    return Math.max(0,Math.min(1,(t-a)/(b-a)));
  }
  function trail(ctx,x,y,X,Y,color,amount,width){
    if(amount<=0)return;
    ctx.save();
    try{
      ctx.globalAlpha*=Math.min(1,amount);
      ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);
      ctx.strokeStyle='hsl('+color+' 85% 52% / .30)';ctx.lineWidth=width*2.8;ctx.stroke();
      ctx.strokeStyle='hsl('+color+' 95% 84%)';ctx.lineWidth=width;ctx.stroke();
    }finally{ctx.restore();}
  }
  function render(ctx, effect, x,y,size,t,options,style,destination){
    var engine=global.FrontiersVfx;
    if(!engine)return;
    if(!style){engine.paint(ctx,effect,x,y,size,t,options);return;}
    var v=valid(style);options=options||{};
    var pal=own(palette,v.tint);
    var color=v.tint==='original'?(effect.baseHue||257):pal.hue;
    var effectColored=v.tint==='original'?effect:Object.assign({},effect,{castHue:pal.hue});
    var a=v.angle/180*Math.PI, z=size*v.scale, D=size*v.reach;
    var exact=false, span=0;
    if (destination && Number.isFinite(destination.x) && Number.isFinite(destination.y) &&
        ['disparo','feixe','cone','barreira','varredura'].indexOf(v.layout)>=0) {
      var dx=destination.x-x,dy=destination.y-y;
      span=Math.hypot(dx,dy);
      if (span>.01) {
        exact=true; a=Math.atan2(dy,dx); D=span;
        if(v.layout==='barreira'){ x+=dx/2;y+=dy/2;a-=Math.PI/2;D=span/.8; }
        if(v.layout==='varredura')D=span/.60;
      }
    }
    var fade=1-phase(t,.72,1);
    function place(px,py,s,f,tag,opacity){
      if(f<0||f>=1||s<=0||opacity<=0)return;
      ctx.save();
      try{
        ctx.globalAlpha*=opacity;
        engine.paint(ctx,effectColored,x+px*Math.cos(a)-py*Math.sin(a),
          y+px*Math.sin(a)+py*Math.cos(a),s,f,
          Object.assign({},options,{seed:(options.seed||0)+tag*.733,
            reducedQuality:options.reducedQuality||v.layout!=='impacto'}));
      }finally{ctx.restore();}
    }
    function beam(px,py,xx,yy,alpha,width){
      var U=function(x,y){return x*Math.cos(a)-y*Math.sin(a);};
      var V=function(x,y){return x*Math.sin(a)+y*Math.cos(a);};
      trail(ctx,x+U(px,py),y+V(px,py),x+U(xx,yy),y+V(xx,yy),color,alpha,width);
    }
    if(options.reducedMotion) {
      place(0,0,z*.82,.33,0,.9);
      if(exact && v.layout==='barreira'){
        beam(0,-D*.4,0,D*.4,fade*.64,Math.max(1,1.3*v.scale));
        place(0,-D*.4,z*.44,.33,1,.82);place(0,D*.4,z*.44,.33,2,.82);
      }else if(exact && ['feixe','disparo','cone','varredura'].indexOf(v.layout)>=0){
        var end=v.layout==='varredura'?D*.60:D;
        beam(0,0,end,0,fade*.58,Math.max(1,1.3*v.scale));
        place(end,0,z*.51,.33,1,.82);
      }else if(v.layout==='feixe'||v.layout==='disparo'||v.layout==='barreira')
        beam(0,0,D*.7,0,fade*.54,Math.max(1,1.3*v.scale));
      return;
    }
    if(v.layout==='impacto'){place(0,0,z,t,0,1);return;}
    if(v.layout==='disparo'){
      var f=phase(t,.05,.73), f0=phase(t-.1,.05,.73);
      if(f>0&&f<1)beam(D*f0,0,D*f,0,.82,Math.max(1,2.4*v.scale));
      place(D*f,0,z*.39,.25+f*.42,2,fade);
      place(D,0,z*.8,(t-.63)/.37,3,fade);
      return;
    }
    if(v.layout==='feixe'){
      var ray=phase(t,.10,.37), envelope=ray*(1-phase(t,.55,.94));
      beam(0,0,D*ray,0,envelope,Math.max(1,2*v.scale));
      place(0,0,z*.53,t,0,.8);
      place(D*ray,0,z*.53,(t-.17)/.82,1,fade);
      return;
    }
    if(v.layout==='cone'){
      var spread=phase(t,.09,.73);
      [-.55,0,.55].forEach(function(g,i){
        var r=D*spread*(i===1?1:.89);
        place(r*Math.cos(g),r*Math.sin(g),z*(i===1?.52:.43),(t-i*.04)/.90,i,.88);
      });
      return;
    }
    if(v.layout==='onda'){
      var radius=D*(.08+.55*phase(t,.06,.65)), streaks=options.reducedQuality?4:6;
      for(var j=0;j<streaks;j++){
        var wave=j*TAU/streaks;
        place(radius*Math.cos(wave),radius*Math.sin(wave),z*.35,(t-.06)/.91,j,.82);
      }
      return;
    }
    if(v.layout==='aura'){
      for(var k=0;k<3;k++){
        var arc=k*TAU/3+t*TAU*.72,r0=z*(.52+.22*phase(t,0,.4));
        place(r0*Math.cos(arc),r0*Math.sin(arc)*.73,z*.39,(t-k*.05)/.90,k,.89);
      }
      place(0,0,z*.50,t,4,.54);
      return;
    }
    if(v.layout==='barreira'){
      for(var b=0;b<4;b++){
        var offset=(b-1.5)*D*(exact ? .8/3 : .25), age=(t-b*.063)/.78;
        place(0,offset,z*.51,age,b,.84);
      }
      beam(0,-D*.40,0,D*.40,phase(t,.13,.4)*fade*.60,2*v.scale);
      return;
    }
    for(var n=0;n<5;n++){
      var th=-1.24+n*.62, dist=D*.60, air=(t-n*.075)/.63;
      place(Math.cos(th)*dist,Math.sin(th)*dist,z*.45,air,n,.82);
      if(air>.10&&air<.57)beam(Math.cos(th-.15)*dist,Math.sin(th-.15)*dist,Math.cos(th)*dist,Math.sin(th)*dist,.72,1.6*v.scale);
    }
  }
  var recipes=Object.freeze([
  {
    "id": "1",
    "label": "Rastro de Âmbar",
    "group": "Percepção",
    "effect": "rastros-1",
    "layout": "cone",
    "tint": "dourada",
    "scale": 1,
    "examples": "Faro sobrenatural; inspeção de pistas; leitura de rastros de magia."
  },
  {
    "id": "2",
    "label": "Eco das Juntas",
    "group": "Percepção",
    "effect": "sonar-1",
    "layout": "varredura",
    "tint": "violeta",
    "scale": 1,
    "examples": "Sonar sobre uma parede; escaneamento steampunk; vistoria de runas."
  },
  {
    "id": "3",
    "label": "Recado de Papel",
    "group": "Mensageiros",
    "effect": "origami-1",
    "layout": "disparo",
    "tint": "original",
    "scale": 0.65,
    "examples": "Mensagem sussurrada; partícula de luz enviada; sinal entre aliados."
  },
  {
    "id": "4",
    "label": "Passarela de Sal",
    "group": "Travessia",
    "effect": "vidro-1",
    "layout": "feixe",
    "tint": "glacial",
    "scale": 1,
    "examples": "Ponte espectral; passagem sobre água; piso temporário de gelo."
  },
  {
    "id": "5",
    "label": "Bolha de Veludo",
    "group": "Infiltração",
    "effect": "nevoeiro-1",
    "layout": "onda",
    "tint": "violeta",
    "scale": 1.5,
    "examples": "Silêncio; disfarce de rua; redoma de névoa."
  },
  {
    "id": "6",
    "label": "Selo de Desvio",
    "group": "Proteção",
    "effect": "escudo-1",
    "layout": "impacto",
    "tint": "glacial",
    "scale": 1,
    "examples": "Escudo breve; colisão com barreira; impacto absorvido por armadura."
  },
  {
    "id": "7",
    "label": "Anel de Maré",
    "group": "Controle",
    "effect": "agua-1",
    "layout": "aura",
    "tint": "original",
    "scale": 1.5,
    "examples": "Aura marítima; área de contenção; contorno vivo de um portal."
  },
  {
    "id": "8",
    "label": "Fio de Sutura",
    "group": "Restauração",
    "effect": "fitas-1",
    "layout": "feixe",
    "tint": "esmeralda",
    "scale": 0.65,
    "examples": "Cura; reparo de objeto; fechamento de fissura planar."
  },
  {
    "id": "9",
    "label": "Mão de Oficina",
    "group": "Ofício",
    "effect": "engrenagem-1",
    "layout": "impacto",
    "tint": "dourada",
    "scale": 1,
    "examples": "Telecinese; ajuste de máquina; montagem arcana."
  },
  {
    "id": "10",
    "label": "Abrigo de Vidro Frio",
    "group": "Proteção",
    "effect": "vidro-1",
    "layout": "barreira",
    "tint": "glacial",
    "scale": 1.5,
    "examples": "Barreira de chuva; parede de gelo; vitral encantado."
  },
  {
    "id": "11",
    "label": "Farol da Volta",
    "group": "Orientação",
    "effect": "luz-1",
    "layout": "aura",
    "tint": "dourada",
    "scale": 1,
    "examples": "Marcação de saída; alvo prioritário; retorno a um marco da cena."
  },
  {
    "id": "12",
    "label": "Salão das Sombras",
    "group": "Ritual",
    "effect": "sombra-1",
    "layout": "onda",
    "tint": "original",
    "scale": 1.8,
    "examples": "Reconstituição visual; visão do passado; eco de duplicatas."
  }
].map(Object.freeze));
  global.FrontiersVfxMoldes=Object.freeze({modes:modes,palette:palette,recipes:recipes,valid:valid,render:render});
})(typeof window==='object'?window:globalThis);
