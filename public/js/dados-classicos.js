(function(g){
'use strict';
var skins=[
['plastico-vermelho','Plástico Sólido Vermelho','#a50d24','#fd4a59','#450515','#fff9f4','#ffa3a5'],
['marinho-fosco','Azul Marinho Fosco','#172947','#395473','#08101f','#e1edff','#7796b2'],
['esmeralda-translucida','Verde Esmeralda Translúcido','#087754','#6bf4af','#044535','#e8fff3','#79efaf'],
['branco-perola','Branco Pérola','#c8c5d7','#fff9ee','#83829d','#252343','#f9edff'],
['preto-dourado','Preto Clássico com Números Dourados','#242227','#60575c','#0c0b10','#f8d477','#b29652'],
['madeira-rustica','Madeira Rústica','#805135','#c79265','#40261b','#fff0c9','#ceaa78'],
['pedra-granito','Pedra Granito','#65646a','#a5a1a2','#303238','#fbf7ee','#c6c1c3'],
['cobre-envelhecido','Cobre Envelhecido','#7e493a','#cf9070','#322b27','#ffead1','#cf9b76'],
['ferro-forjado','Ferro Forjado','#444951','#828994','#1d2229','#f4f4f4','#a4abb7'],
['ambar-transparente','Âmbar Transparente','#ac5c12','#f9bf4e','#683409','#fff5cf','#fdd785']
].map(function(a){return {id:a[0],nome:a[1],base:a[2],luz:a[3],sombra:a[4],numero:a[5],borda:a[6],padrao:'colecao',grupo:'classicos'};});
function dots(c,r,n,colors,min,max){
  for(var i=0;i<n;i++){
    var x=r()*256,y=r()*256,s=min+r()*(max-min);
    c.fillStyle=colors[i%colors.length];c.beginPath();
    c.ellipse(x,y,s,s*(.5+r()*.5),r()*Math.PI,0,Math.PI*2);c.fill();
  }
}
function grain(c,r,n,colors,width,angle){
  c.save();c.translate(128,128);c.rotate(angle);c.translate(-128,-128);
  for(var i=0;i<n;i++){
    var y=r()*410-77,w=(.25+r()*.75)*width,d=(r()-.5)*90;
    c.strokeStyle=colors[i%colors.length];c.lineWidth=w;
    c.beginPath();c.moveTo(-90,y);c.bezierCurveTo(20,y+d,120,y-d,195,y+d*.33);
    c.quadraticCurveTo(270,y+d*.7,350,y-d*.2);c.stroke();
  }
  c.restore();
}
function glass(c,r,amber){
  grain(c,r,7,amber?['#ffe4a437','#6e3b1425']:['#dafdec34','#133e382b'],17,-.54);
  var shine=c.createLinearGradient(16,15,217,189);
  shine.addColorStop(0,'#fff0');shine.addColorStop(.24,'#fff0');
  shine.addColorStop(.28,amber?'#fff8ce4a':'#e7fff34a');
  shine.addColorStop(.35,'#fff0');shine.addColorStop(1,'#fff0');
  c.fillStyle=shine;c.fillRect(0,0,256,256);
  for(var i=0;i<13;i++){
    var x=r()*250,y=r()*250,s=.6+r()*3;
    c.strokeStyle=amber?'#fff3ad50':'#d0ffeb50';c.lineWidth=.6;
    c.beginPath();c.arc(x,y,s,0,Math.PI*2);c.stroke();
  }
  if(amber)dots(c,r,19,['#582b1669','#ffde8d45'],.3,1.5);
}
function paint(c,skin,r){
  switch(skin.id){
    case 'plastico-vermelho':
      grain(c,r,3,['#fff3ea26','#fa657f20'],27,-.5);break;
    case 'marinho-fosco':
      dots(c,r,500,['#e1f1ff12','#040d2824'],.25,.9);break;
    case 'esmeralda-translucida':glass(c,r,false);break;
    case 'ambar-transparente':glass(c,r,true);break;
    case 'branco-perola':
      grain(c,r,24,['#fdf0ff4d','#b8dbee32','#eab9c827','#ffffff56'],13,-.37);
      dots(c,r,150,['#fffaff45','#a9a1bc26'],.3,1.2);break;
    case 'preto-dourado':
      grain(c,r,13,['#c2b2b315','#0008','#92828d18','#efe3e816'],17,-.55);
      dots(c,r,28,['#efd48630','#f8d47722'],.22,.9);break;
    case 'madeira-rustica':
      grain(c,r,85,['#361b123e','#efb0772d','#52240e4f','#f4d2a828'],4,.19);
      c.save();c.translate(66,89);c.rotate(.19);
      for(var j=1;j<8;j++){
        c.strokeStyle=j%2?'#36201177':'#e7c29d47';c.lineWidth=1.1;c.beginPath();
        c.ellipse(0,0,3+j*4,1+j*1.25,0,0,Math.PI*2);c.stroke();
      }
      c.restore();break;
    case 'pedra-granito':
      dots(c,r,640,['#1c1c2278','#f1e5d17a','#71636b9a','#ccc9c955','#6c4a4b50'],.4,2.5);
      dots(c,r,38,['#171a1f74','#efe2d155'],1.9,4.4);break;
    case 'cobre-envelhecido':
      for(var i=0;i<29;i++){
        var x=r()*256,y=r()*256,s=8+r()*34;
        var pat=c.createRadialGradient(x,y,0,x,y,s);
        pat.addColorStop(0,i%2?'#2e9882ad':'#35696091');pat.addColorStop(1,'#39816d00');
        c.fillStyle=pat;c.fillRect(x-s,y-s,s*2,s*2);
      }
      dots(c,r,320,['#132c2956','#e7aa7559','#260e104e'],.4,1.5);break;
    case 'ferro-forjado':
      for(var k=0;k<160;k++){
        var fx=r()*256,fy=r()*256,fr=1+r()*4;
        c.fillStyle='#15192255';c.beginPath();c.ellipse(fx,fy,fr,fr*.7,.2,0,Math.PI*2);c.fill();
        c.strokeStyle='#d3d9db2b';c.lineWidth=.7;c.beginPath();
        c.ellipse(fx,fy,fr,fr*.7,.2,.25,Math.PI*.8);c.stroke();
      }
      grain(c,r,7,['#d8e0ef1c','#171a2030'],9,.47);break;
  }
}
g.FrontiersDadosClassicos={skins:skins,paint:paint};
})(typeof window!=='undefined'?window:globalThis);
