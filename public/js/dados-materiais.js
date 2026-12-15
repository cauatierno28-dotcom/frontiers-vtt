/* Materiais procedurais e algarismos vetoriais. Sem downloads de fontes/arte. */
(function (global) {
  'use strict';
  var classicos = global.FrontiersDadosClassicos || {skins:[]};
  var especiais = global.FrontiersDadosEspeciais || {skins:[]};
  var extras = [
    {id:'zap',nome:'Zap',base:'#0bbf63',luz:'#94ffc0',sombra:'#083b28',numero:'#f3fff6',borda:'#85eeb1',padrao:'colecao',grupo:'especiais',nucleo:'zap',energia:'#24ee87'},
    {id:'gosma-anomala',nome:'Gosma Anômala',base:'#18191f',luz:'#565862',sombra:'#0a0a0e',numero:'#f2ebfa',borda:'#a49eb4',padrao:'colecao',grupo:'especiais',nucleo:'gosma',energia:'#736985'},
    {id:'tinta-viva',nome:'Tinta Viva',base:'#223e53',luz:'#64939b',sombra:'#0c1527',numero:'#fff0bd',borda:'#91c7b6',padrao:'colecao',grupo:'especiais',nucleo:'tinta',energia:'#77d9bb'}
  ];
  var mapas = [
    'M9 0 Q3 0 3 7 L3 17 Q3 24 9 24 Q15 24 15 17 L15 7 Q15 0 9 0Z',
    'M5 5 L11 0 L11 24',
    'M3 5 Q4 0 9 0 Q16 0 15 7 Q14 10 10 13 Q4 17 3 24 L16 24',
    'M4 1 Q15 -2 15 6 Q15 11 9 11 Q16 11 16 17 Q16 25 4 23',
    'M13 24 L13 0 L2 17 L17 17',
    'M15 0 L4 0 L3 11 Q6 10 9 10 Q16 10 16 17 Q16 25 4 23',
    'M14 1 Q5 -2 3 9 L3 17 Q3 24 9 24 Q15 24 15 17 Q15 10 9 10 Q4 10 3 14',
    'M2 0 L16 0 Q9 11 7 24',
    'M9 11 Q3 11 3 5 Q3 0 9 0 Q15 0 15 5 Q15 11 9 11 Q2 11 2 17 Q2 24 9 24 Q16 24 16 17 Q16 11 9 11Z',
    'M4 23 Q13 26 15 15 L15 7 Q15 0 9 0 Q3 0 3 7 Q3 14 9 14 Q14 14 15 10'
  ];
  var trilhos;
  function gravar(ctx, texto, x, y, altura, largura, cor) {
    texto = String(texto);
    if (!/^\d{1,3}$/.test(texto) || typeof global.Path2D !== 'function') return false;
    if (!trilhos) trilhos = mapas.map(function (d) { return new global.Path2D(d); });
    var larguraUn = 18 + (texto.length - 1) * 19;
    var escala = Math.min(altura / 26.7, largura / (larguraUn+2.7));
    ctx.save(); ctx.translate(x, y); ctx.scale(escala, escala);ctx.translate(-larguraUn/2,-12);
    ctx.lineCap='round'; ctx.lineJoin='round';
    for (var i=0;i<texto.length;i++) {
      ctx.save();ctx.translate(i*19,0);
      ctx.strokeStyle='rgba(8,7,17,.92)';ctx.lineWidth=4.8;ctx.stroke(trilhos[+texto[i]]);
      ctx.strokeStyle=cor;ctx.lineWidth=2.9;ctx.stroke(trilhos[+texto[i]]);
      ctx.restore();
    }
    if (/^(6|9|60|90)$/.test(texto)) {
      ctx.beginPath();ctx.moveTo(larguraUn/2-3.5,28);ctx.lineTo(larguraUn/2+3.5,28);
      ctx.strokeStyle='rgba(8,7,17,.92)';ctx.lineWidth=3.4;ctx.stroke();
      ctx.strokeStyle=cor;ctx.lineWidth=1.65;ctx.stroke();
    }
    ctx.restore();return true;
  }
  // Bolhas de resina preta na camada de baixo: só escapam além da silhueta.
  function aura(ctx,corpos,segundos) {
    var animando=Number.isFinite(segundos) && segundos>0;
    corpos.forEach(function(c,i) {
      if(c.skinId!=='gosma-anomala'||c.coberto||!(c.r>0))return;
      var r=c.r*(1+(c.alturaVisual||0)*.18), x=c.x, y=c.y;
      ctx.save();ctx.globalAlpha*=c.dropped ? .38 : 1;
      var sombra=ctx.createRadialGradient(x,y,r*.57,x,y,r*1.63);
      sombra.addColorStop(0,'rgba(2,2,5,.0)');sombra.addColorStop(.54,'rgba(12,9,17,.43)');
      sombra.addColorStop(1,'rgba(16,12,24,0)');
      ctx.fillStyle=sombra;ctx.fillRect(x-r*1.65,y-r*1.65,r*3.3,r*3.3);
      for(var j=0,n=animando?8:4;j<n;j++){
        var a=(j*2.39996+i*.91), p=animando?(segundos*(.72+j*.043)+j*.235)%1: .26+j*.105;
        var raio=r*(.77+.79*p), bx=x+Math.cos(a+.30*p)*raio, by=y+Math.sin(a+.30*p)*raio-r*.25*p;
        var bolha=Math.max(1.4,r*(.045+.065*(j%4)/3)*(.48+.82*Math.sin(Math.PI*p)));
        var contraste=Math.sin(p*Math.PI)*(animando?.74:.50);
        ctx.beginPath();ctx.ellipse(bx,by,bolha,bolha*(.72+.29*p),a,0,Math.PI*2);
        ctx.fillStyle='rgba(4,3,8,'+(.53+.4*contraste)+')';ctx.fill();
        ctx.strokeStyle='rgba(156,142,178,'+contraste*.52+')';ctx.lineWidth=Math.max(.65,r*.012);ctx.stroke();
        ctx.beginPath();ctx.ellipse(bx-bolha*.26,by-bolha*.31,bolha*.29,bolha*.116,-.58,0,Math.PI*2);
        ctx.fillStyle='rgba(203,197,216,'+contraste*.59+')';ctx.fill();
      }
      ctx.restore();
    });
  }
  function paint(ctx,skin,rnd, fallback) {
    if (skin.grupo==='classicos' && classicos.paint) classicos.paint(ctx,skin,rnd);
    else if (skin.id==='gosma-anomala') {
      for(var j=0;j<13;j++) {
        var x=rnd()*254, y=rnd()*255;
        ctx.strokeStyle=j%3 ? 'rgba(7,6,12,.67)' : 'rgba(145,131,157,.24)';
        ctx.lineWidth=2+rnd()*8;
        ctx.beginPath();ctx.moveTo(x-45,y+28);ctx.bezierCurveTo(x+44,y-45,x-25,y+67,x+91,y-20);ctx.stroke();
      }
    } else if(skin.id==='zap'){
      for(var p=0;p<18;p++){
        ctx.beginPath();ctx.arc(rnd()*256,rnd()*256,.7+rnd()*1.7,0,Math.PI*2);
        ctx.fillStyle='rgba(165,255,195,.25)';ctx.fill();
      }
    } else if (skin.id==='tinta-viva') {
      ctx.strokeStyle='rgba(12,21,34,.52)';ctx.lineWidth=1.5;
      for(var k=0;k<9;k++){var z=rnd()*252;ctx.beginPath();ctx.moveTo(z,-3);ctx.bezierCurveTo(z-103,96,z+86,175,z-16,263);ctx.stroke();}
    } else if (especiais.paint) especiais.paint(ctx,skin,rnd);
  }
  // White WhatsApp mark path, sourced from the Simple Icons brand collection.
  var marcaZapPath="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z", marcaZap;
  function desenharMarcaZap(ctx,x,y,tamanho){
    if(typeof global.Path2D!=='function')return;
    if(!marcaZap)marcaZap=new global.Path2D(marcaZapPath);
    ctx.save();ctx.translate(x-tamanho/2,y-tamanho/2);ctx.scale(tamanho/24,tamanho/24);
    ctx.fillStyle='#f7fff9';ctx.fill(marcaZap);ctx.restore();
  }
  var tipos={zap:16,gema:1,anel:2,nuvem:3,raio:4,chama:5,folha:6,ampulheta:7,glitch:8,olho:9,gosma:10,tinta:14};
  function tipo(s){return s.id==='buraco-negro'?11:s.id==='supernova'?12:s.id==='eclipse-solar'?13:tipos[s.nucleo]||(s.cristal?15:0);}
  var shader = [
   'vec2 q=vPos.xy-n.xy*(.13+.08*vPos.z);',
   'float t=fase; float r=length(q); float a=atan(q.y,q.x+.0001);',
   'float halo=exp(-5.8*dot(q,q))*(.86+.14*sin(t+1.0));',
   'vec3 base=mix(casco*.63,casco*.93+energia*.19,difusa);',
   'base+=energia*(.30*halo+brilho*.27)+espec*.44;',
   'float luzCore=0.0; float sombraCore=0.0;',
   'if(cristal<1.5){vec2 p=mat2(.94,-.34,.34,.94)*(q-vec2(.08*sin(t),.03*cos(t)));float d=abs(p.x)/.32+abs(p.y)/.54;luzCore=(1.0-smoothstep(.90,1.04,d))*(.52+.42*max(0.0,1.0-d));}',
   'else if(cristal<2.5){float z=length(vec2(q.x,q.y*1.85));luzCore=exp(-76.0*abs(z-.38))*(.63+.27*sin(a*3.0-t));}',
   'else if(cristal<3.5){float w=sin(q.x*12.0+t)*cos(q.y*10.0-q.x*5.0-t*.44);luzCore=max(0.0,w+.12)*halo*.96;}',
   'else if(cristal<4.5){float f=q.x+.09*sin(q.y*23.0+t)+.03*sin(q.y*55.0-t*2.0);luzCore=exp(-57.0*abs(f))*(1.0-smoothstep(.14,.57,abs(q.y)));}',
   'else if(cristal<5.5){float f=q.x-.11*sin(q.y*8.0-t);float w=(.55-q.y)*.25;luzCore=exp(-1.45*abs(f)/max(.025,w))*(1.0-smoothstep(.17,.57,abs(q.y)))*(.75+.2*sin(q.y*20.0+t));}',
   'else if(cristal<6.5){float b=a+t*.62;float f=sin(b*3.0);luzCore=(1.0-smoothstep(.034,.065,abs(r-(.19+.12*f))))*halo;}',
   'else if(cristal<7.5){float f=abs(q.x)-(.025+.50*abs(q.y));luzCore=(exp(-42.0*abs(f))*.64+exp(-102.0*abs(q.x))*(1.0-smoothstep(.10,.46,abs(q.y)))*.44)*(1.0-smoothstep(.39,.50,abs(q.y)));}',
   'else if(cristal<8.5){vec2 p=fract(vec2(q.x*10.0,q.y*12.0+t*.75));luzCore=step(.47,p.x)*step(.48,p.y)*halo*(.22+.61*step(.05,sin(floor(q.x*10.0)*29.0+floor(q.y*12.0+t*.75)*9.7)));}',
   'else if(cristal<9.5){float z=length(vec2(q.x,q.y*1.84));luzCore=exp(-57.0*abs(z-.29));sombraCore=(1.0-smoothstep(.066,.11,abs(q.x-.035*sin(t))))*(1.0-smoothstep(.15,.26,abs(q.y)));}',
   'else if(cristal<10.5){',
   'float f=sin(13.0*q.x+7.0*q.y+t*.72)+sin(11.0*q.y-8.0*q.x-t*.54);',
   'float oleo=pow(max(0.0,.49*f+.02),7.0)*halo;',
   'base=mix(vec3(.013,.011,.022),vec3(.08,.074,.11),difusa);',
   'base+=vec3(.32,.31,.38)*espec+vec3(.32,.28,.42)*brilho*.64;',
   'base+=vec3(.25,.21,.31)*oleo+vec3(.055,.046,.073)*halo;',
   'luzCore=.11*exp(-55.0*abs(q.x+.07*sin(q.y*14.0-t*.7)))*halo;',
   '}else if(cristal<11.5){float z=length(vec2(q.x,q.y*1.65));luzCore=exp(-35.0*abs(z-.36))*(.60+.31*sin(2.0*a-t));sombraCore=1.0-smoothstep(.16,.24,r);}',
   'else if(cristal<12.5){float rad=.27+.06*sin(t*1.2);luzCore=exp(-22.0*abs(r-rad))*.61+pow(max(0.0,cos(a*7.0-t)),12.0)*(1.0-smoothstep(.04,.56,r))*.79+exp(-33.0*r)*.85;}',
   'else if(cristal<13.5){luzCore=exp(-37.0*abs(r-(.31+.025*sin(a*6.0-t))))*(.85+.12*sin(a*3.0+t));sombraCore=1.0-smoothstep(.235,.285,r);}',
   'else{float f=q.x+.11*sin(13.0*q.y+t);sombraCore=exp(-22.0*abs(f))*halo;luzCore=exp(-39.0*abs(f-.11))*halo*.70;}',
   'base=mix(base,casco*.18,sombraCore*.95);',
   'base+=energia*luzCore*.71+vec3(.22,.25,.28)*luzCore*luzCore;',
   'gl_FragColor=vec4(mix(base,cor.rgb,cor.a),alfa);'
  ].join('\n');
  global.FrontiersDadosMateriais={skins:classicos.skins.concat(especiais.skins,extras),gravar:gravar,paint:paint,tipo:tipo,desenharMarcaZap:desenharMarcaZap,shader:shader,aura:aura};
})(typeof window==='undefined'?globalThis:window);
