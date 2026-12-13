/* telhado de cima: duas águas com telhas */
    ctx.fillStyle=grad(ctx,-w/2,-h/2,0,h/2,[[0,colorA],[1,colorB]]);
    poly(ctx,[[-w/2,h/2],[-w/2,-h*0.28],[0,-h/2],[0,h/2]]);ctx.fill();
    ctx.fillStyle=grad(ctx,0,-h/2,w/2,h/2,[[0,colorB],[1,colorA]]);
    poly(ctx,[[0,-h/2],[w/2,-h*0.28],[w/2,h/2],[0,h/2]]);ctx.fill();
    ctx.strokeStyle='rgba(0,0,0,0.28)';ctx.lineWidth=Math.max(1,u*0.018);
    for(var i=1;i<5;i++){var yy=-h/2+i*h/5;
      ctx.beginPath();ctx.moveTo(-w/2+ (i<2?w*0.06:0),yy);ctx.lineTo(w/2-(i<2?w*0.06:0),yy);ctx.stroke()}
    ctx.strokeStyle='rgba(255,240,200,0.5)';ctx.lineWidth=Math.max(1.4,u*0.03);
    ctx.beginPath();ctx.moveTo(0,-h/2);ctx.lineTo(0,h/2);ctx.stroke();
    ctx.strokeStyle='rgba(30,16,8,0.65)';ctx.lineWidth=Math.max(1.2,u*0.025);
    poly(ctx,[[-w/2,h/2],[-w/2,-h*0.28],[0,-h/2],[w/2,-h*0.28],[w/2,h/2]]);ctx.stroke();
  }
  function canopy(r,cols){
    for(var i=0;i<14;i++){
      var a=rnd()*6.2832,d=rnd()*r*0.62,x=Math.cos(a)*d,y=Math.sin(a)*d*0.88,rr2=r*(0.34+rnd()*0.3);
      ctx.fillStyle=rgrad(ctx,x,y,rr2,[[0,cols[0]],[0.65,cols[1]],[1,cols[2]]]);
      circ(ctx,x,y,rr2);ctx.fill();
    }
    ctx.fillStyle='rgba(255,255,220,0.20)';
    for(var j=0;j<10;j++){circ(ctx,-r*0.4+rnd()*r*0.7,-r*0.5+rnd()*r*0.6,Math.max(1,u*0.025));ctx.fill()}
  }
  switch(id){
    case 'arvore':
      ctx.fillStyle='#5d3d20';rr(ctx,-u*0.05,u*0.08,u*0.1,u*0.3,3);ctx.fill();
      canopy(u*0.46,['#6fae4e','#3d7a34','#234d24']);
      if(rnd()>0.45){ctx.fillStyle='#d64541';for(var i2=0;i2<6;i2++){circ(ctx,(rnd()-0.5)*u*0.7,(rnd()-0.5)*u*0.6,Math.max(1.4,u*0.032));ctx.fill()}}
      break;
    case 'pinheiro':
      ctx.fillStyle='#4d3319';rr(ctx,-u*0.045,u*0.22,u*0.09,u*0.24,3);ctx.fill();
      for(var t=0;t<4;t++){var w=u*(0.86-t*0.17),y=u*0.34-t*u*0.2;
        ctx.fillStyle=grad(ctx,-w/2,y,w/2,y,[[0,'#1e4d2e'],[0.5,'#35704a'],[1,'#173d24']]);
        poly(ctx,[[-w/2,y],[0,y-u*0.34],[w/2,y],[w*0.28,y-u*0.05],[0,y+u*0.02],[-w*0.28,y-u*0.05]]);ctx.fill();
        ctx.strokeStyle='rgba(10,30,16,0.5)';ctx.lineWidth=1;ctx.stroke()}
      if(rnd()>0.55){ctx.fillStyle='rgba(240,248,255,0.85)';
        poly(ctx,[[-u*0.09,-u*0.42],[0,-u*0.56],[u*0.09,-u*0.42],[0,-u*0.36]]);ctx.fill()}
      break;
    case 'arbusto':
      canopy(u*0.34,['#7fbc5a','#4a8a3c','#2c5c2a']);
      ctx.fillStyle='#e8a7c3';for(var f=0;f<5;f++){circ(ctx,(rnd()-0.5)*u*0.55,(rnd()-0.5)*u*0.45,Math.max(1.3,u*0.03));ctx.fill()}
      break;
    case 'pedra':{
      var pts=[[-0.42,0.3],[-0.34,-0.12],[-0.08,-0.4],[0.24,-0.34],[0.44,0.02],[0.36,0.34],[0.02,0.42]].map(function(p){return[p[0]*u,p[1]*u]});
      ctx.fillStyle=rgrad(ctx,0,0,u*0.5,[[0,'#a8b0ba'],[0.6,'#79828e'],[1,'#4c545e']]);
      poly(ctx,pts);ctx.fill();ctx.strokeStyle='rgba(20,26,32,0.6)';ctx.lineWidth=Math.max(1,u*0.022);ctx.stroke();
      ctx.strokeStyle='rgba(255,255,255,0.35)';ctx.beginPath();ctx.moveTo(-u*0.3,-u*0.08);ctx.lineTo(-u*0.05,-u*0.36);ctx.lineTo(u*0.22,-u*0.3);ctx.stroke();
      ctx.strokeStyle='rgba(0,0,0,0.35)';ctx.beginPath();ctx.moveTo(-u*0.05,-u*0.36);ctx.lineTo(u*0.02,u*0.05);ctx.lineTo(u*0.36,u*0.3);ctx.stroke();
      ctx.fillStyle='rgba(90,140,70,0.65)';ctx.beginPath();ctx.ellipse(-u*0.24,u*0.22,u*0.15,u*0.07,-0.4,0,6.2832);ctx.fill();
      break}
    case 'montanha':{
      ctx.fillStyle=grad(ctx,-u*0.5,u*0.4,0,-u*0.5,[[0,'#5c6672'],[1,'#98a4b2']]);
      poly(ctx,[[-u*0.52,u*0.4],[-u*0.06,-u*0.52],[u*0.12,u*0.4]]);ctx.fill();
      ctx.fillStyle=grad(ctx,0,-u*0.5,u*0.52,u*0.4,[[0,'#7e8a98'],[1,'#454e5a']]);
      poly(ctx,[[-u*0.06,-u*0.52],[u*0.52,u*0.4],[u*0.12,u*0.4]]);ctx.fill();
      ctx.fillStyle='#f4f9fc';
      poly(ctx,[[-u*0.06,-u*0.52],[u*0.1,-u*0.2],[u*0.02,-u*0.26],[-u*0.05,-u*0.17],[-u*0.13,-u*0.27],[-u*0.2,-u*0.2]]);ctx.fill();
      ctx.strokeStyle='rgba(20,28,38,0.5)';ctx.lineWidth=Math.max(1,u*0.02);
      ctx.beginPath();ctx.moveTo(-u*0.06,-u*0.52);ctx.lineTo(u*0.12,u*0.4);ctx.stroke();
      ctx.beginPath();ctx.moveTo(-u*0.3,u*0.05);ctx.lineTo(-u*0.14,u*0.12);ctx.lineTo(-u*0.26,u*0.26);ctx.stroke();
      break}
    case 'cogumelo':
      [[-0.18,0.12,0.3],[0.16,0.2,0.22],[0.02,-0.16,0.38]].forEach(function(m){
        ctx.fillStyle='#e8dcc4';rr(ctx,(m[0]-0.05)*u,(m[1])*u,u*0.1,u*0.22,3);ctx.fill();
        ctx.fillStyle=rgrad(ctx,m[0]*u,m[1]*u,m[2]*u,[[0,'#e05c4a'],[1,'#8f2d24']]);
        ctx.beginPath();ctx.arc(m[0]*u,m[1]*u,m[2]*u,Math.PI,0);ctx.closePath();ctx.fill();
        ctx.fillStyle='rgba(255,246,230,0.9)';
        for(var s=0;s<4;s++){circ(ctx,m[0]*u+(rnd()-0.5)*m[2]*u*1.2,m[1]*u-rnd()*m[2]*u*0.7,Math.max(1.2,u*0.028));ctx.fill()}
      });
      break;
    case 'tronco':
      ctx.save();ctx.rotate(0.5);
      wood(-u*0.46,-u*0.13,u*0.92,u*0.26,'#7d5630');
      ctx.strokeStyle='rgba(50,30,12,0.6)';
      for(var l=0;l<3;l++){ctx.beginPath();ctx.moveTo(-u*0.44,-u*0.06+l*u*0.07);ctx.lineTo(u*0.44,-u*0.08+l*u*0.08);ctx.stroke()}
      ctx.fillStyle='#c9a86e';ctx.beginPath();ctx.ellipse(u*0.46,0,u*0.07,u*0.13,0,0,6.2832);ctx.fill();
      ctx.strokeStyle='#8a6a3a';ctx.beginPath();ctx.ellipse(u*0.46,0,u*0.04,u*0.08,0,0,6.2832);ctx.stroke();
      ctx.fillStyle='rgba(90,150,70,0.8)';ctx.beginPath();ctx.ellipse(-u*0.15,-u*0.13,u*0.2,u*0.06,0,0,6.2832);ctx.fill();
      ctx.restore();break;
    case 'casa':case 'taverna':{
      var big=id==='taverna';
      ctx.fillStyle='#e6d9bd';rr(ctx,-u*0.44,-u*0.3,u*0.88,u*0.72,4);ctx.fill();
      ctx.strokeStyle='rgba(90,64,36,0.7)';ctx.lineWidth=Math.max(1.2,u*0.025);ctx.stroke();
      roof(u*0.96,u*0.78,big?'#8f4a2e':'#a85a34',big?'#5f2f1c':'#6e3a20');
      stone(u*0.22,-u*0.44,u*0.14,u*0.18);
      ctx.fillStyle='rgba(240,240,240,0.55)';circ(ctx,u*0.32,-u*0.52,u*0.07);ctx.fill();circ(ctx,u*0.4,-u*0.62,u*0.09);ctx.fill();
      wood(-u*0.09,u*0.16,u*0.18,u*0.26,'#6d4423');
      ctx.fillStyle='#ffd98a';circ(ctx,u*0.04,u*0.3,Math.max(1.4,u*0.03));ctx.fill();
      [-0.3,0.24].forEach(function(wx){ctx.fillStyle='#ffca6a';rr(ctx,wx*u,u*0.14,u*0.15,u*0.15,2);ctx.fill();
        ctx.strokeStyle='#5d3d20';ctx.lineWidth=Math.max(1,u*0.02);ctx.stroke();
        ctx.beginPath();ctx.moveTo(wx*u+u*0.075,u*0.14);ctx.lineTo(wx*u+u*0.075,u*0.29);ctx.stroke()});
      if(big){wood(-u*0.5,u*0.02,u*0.05,u*0.4,'#5d3d20');
        ctx.fillStyle='#2c4a3a';rr(ctx,-u*0.62,-u*0.06,u*0.2,u*0.16,3);ctx.fill();
        ctx.strokeStyle='#e8b64c';ctx.stroke();ctx.fillStyle='#e8b64c';
        ctx.font='900 '+Math.max(8,u*0.13)+'px Georgia';ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.fillText('✦',-u*0.52,u*0.025)}
      break}
    case 'torre':
      ctx.fillStyle=rgrad(ctx,0,0,u*0.42,[[0,'#aeb6c0'],[0.7,'#79828e'],[1,'#4c545e']]);
      circ(ctx,0,u*0.08,u*0.4);ctx.fill();
      ctx.strokeStyle='rgba(20,26,32,0.55)';ctx.lineWidth=Math.max(1,u*0.022);ctx.stroke();
      for(var b2=0;b2<8;b2++){var aa=b2/8*6.2832;
        ctx.fillStyle='#8b929c';rr(ctx,Math.cos(aa)*u*0.36-u*0.055,u*0.08+Math.sin(aa)*u*0.36-u*0.055,u*0.11,u*0.11,2);ctx.fill();ctx.stroke()}
      ctx.fillStyle=grad(ctx,-u*0.3,-u*0.3,u*0.3,u*0.2,[[0,'#7d3b5e'],[1,'#4a2240']]);
      poly(ctx,[[-u*0.32,u*0.02],[0,-u*0.58],[u*0.32,u*0.02],[0,u*0.14]]);ctx.fill();
      ctx.strokeStyle='rgba(20,8,18,0.6)';ctx.stroke();
      wood(-u*0.015,-u*0.72,u*0.03,u*0.18,'#5d3d20');
      ctx.fillStyle='#c47b3a';poly(ctx,[[0,-u*0.72],[u*0.24,-u*0.65],[0,-u*0.57]]);ctx.fill();
      ctx.fillStyle='#ffca6a';rr(ctx,-u*0.06,u*0.24,u*0.12,u*0.16,5);ctx.fill();
      break;
    case 'moinho':
      ctx.fillStyle='#e0d0ac';poly(ctx,[[-u*0.24,u*0.45],[-u*0.13,-u*0.28],[u*0.13,-u*0.28],[u*0.24,u*0.45]]);ctx.fill();
      ctx.strokeStyle='rgba(90,64,36,0.6)';ctx.stroke();
      roof(u*0.4,u*0.3,'#8f4a2e','#5f2f1c');
      ctx.save();ctx.translate(0,-u*0.18);ctx.rotate(0.6);
      for(var bl=0;bl<4;bl++){ctx.rotate(Math.PI/2);
        ctx.fillStyle='rgba(242,234,216,0.92)';poly(ctx,[[0,0],[u*0.07,-u*0.1],[u*0.07,-u*0.5],[0,-u*0.54]]);ctx.fill();
        ctx.strokeStyle='#8a6a3a';ctx.lineWidth=Math.max(1,u*0.02);ctx.stroke()}
      ctx.restore();
      wood(-u*0.08,u*0.2,u*0.16,u*0.25,'#6d4423');
      break;
    case 'ponte':
      ctx.save();ctx.rotate(0.0);
      for(var pl2=0;pl2<7;pl2++){var bx=-u*0.48+pl2*u*0.16;
        wood(bx,-u*0.3,u*0.13,u*0.6,pl2%2?'#9a6a3a':'#8a5c30')}
      ctx.strokeStyle='#5d3d20';ctx.lineWidth=u*0.07;ctx.lineCap='round';
      [-0.34,0.34].forEach(function(ry){ctx.beginPath();
        ctx.moveTo(-u*0.52,ry*u);ctx.quadraticCurveTo(0,ry*u-u*0.1,u*0.52,ry*u);ctx.stroke()});
      ctx.fillStyle='#4d3319';
      [-0.48,-0.16,0.16,0.48].forEach(function(px2){[-0.34,0.34].forEach(function(py2){circ(ctx,px2*u,py2*u,u*0.045);ctx.fill()})});
      ctx.restore();break;
    case 'poco':
      ctx.fillStyle=rgrad(ctx,0,0,u*0.36,[[0,'#9aa4ae'],[1,'#525a64']]);circ(ctx,0,u*0.1,u*0.36);ctx.fill();
      ctx.strokeStyle='rgba(20,26,32,0.6)';ctx.lineWidth=Math.max(1.2,u*0.025);ctx.stroke();
      for(var st2=0;st2<8;st2++){var sa=st2/8*6.2832;
        ctx.beginPath();ctx.moveTo(Math.cos(sa)*u*0.24,u*0.1+Math.sin(sa)*u*0.24);
        ctx.lineTo(Math.cos(sa)*u*0.36,u*0.1+Math.sin(sa)*u*0.36);ctx.stroke()}
      ctx.fillStyle=rgrad(ctx,0,u*0.1,u*0.24,[[0,'#2e7ba6'],[1,'#123c54']]);circ(ctx,0,u*0.1,u*0.24);ctx.fill();
      ctx.strokeStyle='rgba(190,230,250,0.6)';ctx.beginPath();ctx.arc(0,u*0.1,u*0.14,Math.PI*1.1,Math.PI*1.7);ctx.stroke();
      wood(-u*0.4,-u*0.42,u*0.07,u*0.52,'#6d4826');wood(u*0.33,-u*0.42,u*0.07,u*0.52,'#6d4826');
      roof(u*0.92,u*0.34,'#a85a34','#6e3a20');
      ctx.strokeStyle='#3a2a16';ctx.lineWidth=Math.max(1,u*0.02);
      ctx.beginPath();ctx.moveTo(0,-u*0.28);ctx.lineTo(0,u*0.02);ctx.stroke();
      wood(-u*0.07,u*0.0,u*0.14,u*0.12,'#7d5630');
      break;
    case 'tenda':
      ctx.fillStyle=grad(ctx,-u*0.48,u*0.38,0,-u*0.44,[[0,'#b89b62'],[1,'#8a6f42']]);
      poly(ctx,[[-u*0.5,u*0.4],[0,-u*0.46],[u*0.08,u*0.4]]);ctx.fill();
      ctx.fillStyle=grad(ctx,0,-u*0.46,u*0.5,u*0.4,[[0,'#d3b67e'],[1,'#9a7c50']]);
      poly(ctx,[[0,-u*0.46],[u*0.5,u*0.4],[u*0.08,u*0.4]]);ctx.fill();
      ctx.fillStyle='#2c2012';poly(ctx,[[-u*0.13,u*0.4],[u*0.02,-u*0.05],[u*0.17,u*0.4]]);ctx.fill();
      ctx.strokeStyle='rgba(70,50,24,0.7)';ctx.lineWidth=Math.max(1,u*0.022);
      ctx.beginPath();ctx.moveTo(0,-u*0.46);ctx.lineTo(-u*0.5,u*0.4);ctx.moveTo(0,-u*0.46);ctx.lineTo(u*0.5,u*0.4);ctx.stroke();
      ctx.fillStyle='#c47b3a';poly(ctx,[[0,-u*0.46],[u*0.2,-u*0.4],[0,-u*0.33]]);ctx.fill();
      break;
    case 'cerca':
      [-0.42,-0.14,0.14,0.42].forEach(function(fx){wood((fx-0.045)*u,-u*0.3,u*0.09,u*0.62,'#7d5630');
        ctx.fillStyle='#8a6238';poly(ctx,[[(fx-0.045)*u,-u*0.3],[fx*u,-u*0.42],[(fx+0.045)*u,-u*0.3]]);ctx.fill()});
      wood(-u*0.52,-u*0.18,u*1.04,u*0.09,'#9a6a3a');wood(-u*0.52,u*0.12,u*1.04,u*0.09,'#8a5c30');
      break;
    case 'carroca':
      wood(-u*0.42,-u*0.26,u*0.84,u*0.52,'#8a5c30');
      ctx.strokeStyle='rgba(50,30,12,0.55)';
      for(var cp=1;cp<4;cp++){ctx.beginPath();ctx.moveTo(-u*0.42+cp*u*0.21,-u*0.26);ctx.lineTo(-u*0.42+cp*u*0.21,u*0.26);ctx.stroke()}
      ctx.fillStyle='#c9b083';ctx.beginPath();ctx.ellipse(-u*0.12,-u*0.05,u*0.24,u*0.17,-0.3,0,6.2832);ctx.fill();
      ctx.fillStyle='#a98c52';ctx.beginPath();ctx.ellipse(u*0.18,u*0.06,u*0.2,u*0.15,0.4,0,6.2832);ctx.fill();
      [[-0.34,0.36],[0.34,0.36]].forEach(function(wh){
        ctx.strokeStyle='#4d3319';ctx.lineWidth=u*0.055;circ(ctx,wh[0]*u,wh[1]*u,u*0.15);ctx.stroke();
        ctx.lineWidth=Math.max(1,u*0.025);
        for(var sp=0;sp<4;sp++){var spa=sp*Math.PI/4;ctx.beginPath();
          ctx.moveTo(wh[0]*u-Math.cos(spa)*u*0.14,wh[1]*u-Math.sin(spa)*u*0.14);
          ctx.lineTo(wh[0]*u+Math.cos(spa)*u*0.14,wh[1]*u+Math.sin(spa)*u*0.14);ctx.stroke()}});
      ctx.strokeStyle='#5d3d20';ctx.lineWidth=u*0.05;ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(u*0.42,-u*0.14);ctx.lineTo(u*0.66,-u*0.3);ctx.moveTo(u*0.42,u*0.14);ctx.lineTo(u*0.66,u*0.3);ctx.stroke();
      break;
    case 'mesa':
      wood(-u*0.46,-u*0.3,u*0.92,u*0.6,'#a06a38');
      ctx.strokeStyle='rgba(60,36,14,0.5)';
      for(var mp=1;mp<4;mp++){ctx.beginPath();ctx.moveTo(-u*0.46,-u*0.3+mp*u*0.15);ctx.lineTo(u*0.46,-u*0.3+mp*u*0.15);ctx.stroke()}
      ctx.fillStyle='#efe3c2';rr(ctx,-u*0.2,-u*0.17,u*0.4,u*0.34,3);ctx.fill();
      ctx.strokeStyle='#b89b62';ctx.stroke();
      ctx.strokeStyle='rgba(120,90,50,0.7)';ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(-u*0.14,u*0.08);ctx.quadraticCurveTo(0,-u*0.1,u*0.14,u*0.04);ctx.stroke();
      ctx.fillStyle='#c0392b';circ(ctx,u*0.1,-u*0.05,Math.max(1.4,u*0.03));ctx.fill();
      [[-0.34,-0.16],[0.34,0.14]].forEach(function(cup){
        ctx.fillStyle='#e8e2d4';circ(ctx,cup[0]*u,cup[1]*u,u*0.085);ctx.fill();
        ctx.fillStyle='#7d4a22';circ(ctx,cup[0]*u,cup[1]*u,u*0.058);ctx.fill()});
      ctx.fillStyle='#f2ead8';circ(ctx,u*0.36,-u*0.16,u*0.1);ctx.fill();
      ctx.fillStyle='#d99a35';circ(ctx,u*0.36,-u*0.16,u*0.065);ctx.fill();
      break;
    case 'cadeira':
      wood(-u*0.26,-u*0.26,u*0.52,u*0.52,'#8a5c30');
      wood(-u*0.3,-u*0.44,u*0.6,u*0.16,'#6d4423');
      ctx.fillStyle='rgba(255,230,190,0.18)';rr(ctx,-u*0.18,-u*0.18,u*0.36,u*0.36,4);ctx.fill();
      break;
    case 'barril':
      ctx.fillStyle=rgrad(ctx,0,0,u*0.36,[[0,'#b07c44'],[0.7,'#8a5c30'],[1,'#5f3d1e']]);
      circ(ctx,0,0,u*0.36);ctx.fill();
      ctx.strokeStyle='rgba(50,30,12,0.65)';ctx.lineWidth=Math.max(1,u*0.022);
      [-0.18,0,0.18].forEach(function(off){ctx.beginPath();
        ctx.moveTo(off*u,-Math.sqrt(Math.max(0,0.36*0.36-off*off))*u);
        ctx.lineTo(off*u,Math.sqrt(Math.max(0,0.36*0.36-off*off))*u);ctx.stroke()});
      ctx.strokeStyle='#3c3f4a';ctx.lineWidth=u*0.05;circ(ctx,0,0,u*0.33);ctx.stroke();
      ctx.strokeStyle='rgba(255,255,255,0.25)';ctx.lineWidth=Math.max(1,u*0.02);
      ctx.beginPath();ctx.arc(0,0,u*0.27,Math.PI*1.05,Math.PI*1.55);ctx.stroke();
      break;
    case 'bau':
      wood(-u*0.42,-u*0.28,u*0.84,u*0.56,'#7d4a22');
      ctx.fillStyle=grad(ctx,-u*0.42,-u*0.28,u*0.42,u*0.1,[[0,'#9a6230'],[1,'#6d3f1c']]);
      rr(ctx,-u*0.42,-u*0.34,u*0.84,u*0.3,8);ctx.fill();
      ctx.strokeStyle='rgba(40,22,8,0.65)';ctx.lineWidth=Math.max(1.2,u*0.025);ctx.stroke();
      ctx.fillStyle='#3c3f4a';
      [-0.3,0.22].forEach(function(bx){ctx.fillRect(bx*u,-u*0.34,u*0.09,u*0.62)});
      ctx.fillStyle='#e8b64c';rr(ctx,-u*0.08,-u*0.1,u*0.16,u*0.2,3);ctx.fill();
      ctx.fillStyle='#5d3d20';circ(ctx,0,0,u*0.04);ctx.fill();
      ctx.fillStyle='rgba(255,220,130,0.85)';
      for(var cn=0;cn<5;cn++){circ(ctx,(rnd()-0.5)*u*0.7,u*0.36+rnd()*u*0.08,Math.max(1.4,u*0.032));ctx.fill()}
      break;
    case 'cama':
      wood(-u*0.34,-u*0.48,u*0.68,u*0.96,'#6d4423');
      ctx.fillStyle='#e8e2d4';rr(ctx,-u*0.28,-u*0.42,u*0.56,u*0.24,6);ctx.fill();
      ctx.fillStyle=grad(ctx,-u*0.28,-u*0.16,u*0.28,u*0.42,[[0,'#4a6b8a'],[1,'#2e4a63']]);
      rr(ctx,-u*0.28,-u*0.16,u*0.56,u*0.58,6);ctx.fill();
      ctx.strokeStyle='rgba(255,255,255,0.25)';ctx.lineWidth=Math.max(1,u*0.02);
      for(var bw=0;bw<3;bw++){ctx.beginPath();ctx.moveTo(-u*0.28,-u*0.02+bw*u*0.16);
        ctx.quadraticCurveTo(0,u*0.04+bw*u*0.16,u*0.28,-u*0.02+bw*u*0.16);ctx.stroke()}
      break;
    case 'estante':
      wood(-u*0.46,-u*0.34,u*0.92,u*0.68,'#5f3d1e');
      var bookCols=['#a63d2e','#2e5c7a','#3d7a34','#7d3b5e','#c47b3a','#31556b'];
      for(var shelf=0;shelf<2;shelf++){
        var sy=-u*0.28+shelf*u*0.34,bx2=-u*0.4;
        while(bx2<u*0.34){var bw2=u*(0.06+rnd()*0.05);
          ctx.fillStyle=bookCols[Math.floor(rnd()*bookCols.length)];
          rr(ctx,bx2,sy,bw2,u*0.26,1.5);ctx.fill();
          ctx.fillStyle='rgba(255,240,200,0.55)';ctx.fillRect(bx2+1,sy+u*0.05,bw2-2,1.4);
          bx2+=bw2+u*0.012}
        wood(-u*0.46,sy+u*0.27,u*0.92,u*0.045,'#7d5630');
      }
      break;
    case 'fogueira':case 'lareira':
      if(id==='lareira'){stone(-u*0.44,-u*0.4,u*0.88,u*0.8);
        ctx.fillStyle='#1c1410';rr(ctx,-u*0.3,-u*0.26,u*0.6,u*0.52,10);ctx.fill()}
      for(var fs=0;fs<9;fs++){var fa=fs/9*6.2832;
        ctx.fillStyle=rgrad(ctx,Math.cos(fa)*u*0.34,Math.sin(fa)*u*0.3,u*0.11,[[0,'#9aa4ae'],[1,'#525a64']]);
        circ(ctx,Math.cos(fa)*u*0.34,Math.sin(fa)*u*0.3,u*0.1);ctx.fill()}
      ctx.save();ctx.rotate(0.6);wood(-u*0.3,-u*0.05,u*0.6,u*0.1,'#5f3d1e');ctx.restore();
      ctx.save();ctx.rotate(-0.5);wood(-u*0.3,-u*0.05,u*0.6,u*0.1,'#6d4826');ctx.restore();
      flame(0,-u*0.02,u*0.42);flame(-u*0.14,u*0.08,u*0.28);flame(u*0.15,u*0.1,u*0.24);
      ctx.fillStyle='#ffd98a';for(var em=0;em<6;em++){circ(ctx,(rnd()-0.5)*u*0.5,-u*0.2-rnd()*u*0.3,Math.max(1,u*0.022));ctx.fill()}
      break;
    case 'tocha':
      ctx.save();ctx.rotate(0.35);
      wood(-u*0.05,-u*0.05,u*0.1,u*0.5,'#6d4826');
      ctx.fillStyle='#3c3f4a';rr(ctx,-u*0.09,-u*0.16,u*0.18,u*0.14,3);ctx.fill();
      flame(0,-u*0.3,u*0.34);
      ctx.restore();break;
    case 'altar':
      stone(-u*0.44,-u*0.26,u*0.88,u*0.52);
      ctx.fillStyle='#e8e2d4';rr(ctx,-u*0.38,-u*0.2,u*0.76,u*0.4,4);ctx.fill();
      ctx.strokeStyle='rgba(196,123,58,0.85)';ctx.lineWidth=Math.max(1.2,u*0.025);
      circ(ctx,0,0,u*0.17);ctx.stroke();
      ctx.beginPath();for(var rp=0;rp<5;rp++){var ra=-Math.PI/2+rp*4*Math.PI/5;
        var rpx=Math.cos(ra)*u*0.17,rpy=Math.sin(ra)*u*0.17;rp?ctx.lineTo(rpx,rpy):ctx.moveTo(rpx,rpy)}
      ctx.closePath();ctx.stroke();
      [-0.3,0.3].forEach(function(cxp){ctx.fillStyle='#f2ead8';rr(ctx,cxp*u-u*0.035,-u*0.3,u*0.07,u*0.16,2);ctx.fill();
        flame(cxp*u,-u*0.38,u*0.13)});
      break;
    case 'escada':
      for(var stp=0;stp<6;stp++){
        var sy2=-u*0.45+stp*u*0.15;
        ctx.fillStyle=grad(ctx,-u*0.3,sy2,u*0.3,sy2,[[0,'#8b929c'],[1,'#5c646e']]);
        ctx.fillRect(-u*0.3,sy2,u*0.6,u*0.13);
        ctx.fillStyle='rgba(255,255,255,0.22)';ctx.fillRect(-u*0.3,sy2,u*0.6,2);
        ctx.fillStyle='rgba(0,0,0,0.35)';ctx.fillRect(-u*0.3,sy2+u*0.11,u*0.6,2)}
      ctx.strokeStyle='rgba(20,26,32,0.6)';ctx.strokeRect(-u*0.3,-u*0.45,u*0.6,u*0.9);
      break;
    case 'porta-obj':
      stone(-u*0.36,-u*0.44,u*0.72,u*0.88);
      wood(-u*0.26,-u*0.36,u*0.52,u*0.72,'#7d4a22');
      ctx.strokeStyle='rgba(50,30,12,0.6)';
      [-0.13,0,0.13].forEach(function(off){ctx.beginPath();ctx.moveTo(off*u,-u*0.36);ctx.lineTo(off*u,u*0.36);ctx.stroke()});
      ctx.fillStyle='#3c3f4a';ctx.fillRect(-u*0.26,-u*0.24,u*0.52,u*0.07);ctx.fillRect(-u*0.26,u*0.17,u*0.52,u*0.07);
      ctx.strokeStyle='#e8b64c';ctx.lineWidth=Math.max(1.6,u*0.035);circ(ctx,u*0.15,0,u*0.07);ctx.stroke();
      break;
    case 'caldeirao':
      ctx.fillStyle=rgrad(ctx,0,0,u*0.38,[[0,'#4a4f58'],[0.7,'#2c3038'],[1,'#171a20']]);
      circ(ctx,0,u*0.06,u*0.38);ctx.fill();
      ctx.fillStyle=rgrad(ctx,0,u*0.02,u*0.3,[[0,'#7fd069'],[1,'#2e6b34']]);
      circ(ctx,0,u*0.02,u*0.3);ctx.fill();
      ctx.fillStyle='rgba(220,255,200,0.8)';
      for(var bb=0;bb<6;bb++){circ(ctx,(rnd()-0.5)*u*0.44,(rnd()-0.5)*u*0.4,u*(0.03+rnd()*0.04));ctx.fill()}
      ctx.strokeStyle='#3c3f4a';ctx.lineWidth=u*0.045;
      ctx.beginPath();ctx.arc(0,-u*0.02,u*0.4,Math.PI*1.08,Math.PI*1.92);ctx.stroke();
      flame(-u*0.18,u*0.42,u*0.2);flame(u*0.16,u*0.44,u*0.17);
      break;
    case 'cristal':
      [[-0.16,0.28,0.62,-0.25],[0.05,0.34,0.95,0.08],[0.26,0.3,0.55,0.4]].forEach(function(cr){
        ctx.save();ctx.translate(cr[0]*u,cr[1]*u);ctx.rotate(cr[3]);
        var h=cr[2]*u,w=u*0.17;
        ctx.fillStyle=grad(ctx,-w,0,w,-h,[[0,'#5e3a8a'],[0.55,'#9a6ae0'],[1,'#d9c2ff']]);
        poly(ctx,[[-w,0],[-w*0.7,-h*0.72],[0,-h],[w*0.7,-h*0.72],[w,0]]);ctx.fill();
        ctx.strokeStyle='rgba(40,20,70,0.6)';ctx.lineWidth=Math.max(1,u*0.02);ctx.stroke();
        ctx.strokeStyle='rgba(255,255,255,0.65)';ctx.beginPath();ctx.moveTo(0,-h);ctx.lineTo(0,0);ctx.stroke();
        ctx.restore()});
      ctx.fillStyle='rgba(220,190,255,0.9)';
      for(var sk=0;sk<5;sk++){circ(ctx,(rnd()-0.5)*u*0.8,-rnd()*u*0.6,Math.max(1,u*0.022));ctx.fill()}
      break;
    case 'portal':
      ctx.strokeStyle='#565d66';ctx.lineWidth=u*0.13;ctx.lineCap='round';
      ctx.beginPath();ctx.arc(0,u*0.05,u*0.38,Math.PI*0.95,Math.PI*2.05);ctx.stroke();
      ctx.strokeStyle='#79828e';ctx.lineWidth=u*0.09;
      ctx.beginPath();ctx.arc(0,u*0.05,u*0.38,Math.PI*1.0,Math.PI*2.0);ctx.stroke();
      var pg=ctx.createRadialGradient(0,0,2,0,0,u*0.34);
      pg.addColorStop(0,'rgba(190,240,255,0.95)');pg.addColorStop(0.55,'rgba(90,160,230,0.75)');pg.addColorStop(1,'rgba(60,60,180,0.25)');
      ctx.fillStyle=pg;ctx.beginPath();ctx.ellipse(0,u*0.02,u*0.27,u*0.36,0,0,6.2832);ctx.fill();
      ctx.strokeStyle='rgba(255,255,255,0.8)';ctx.lineWidth=Math.max(1.2,u*0.025);
      ctx.beginPath();ctx.ellipse(0,u*0.02,u*0.17,u*0.26,0.4,Math.PI*0.2,Math.PI*1.3);ctx.stroke();
      ctx.fillStyle='#bfe6ff';for(var ps=0;ps<7;ps++){circ(ctx,(rnd()-0.5)*u*0.7,(rnd()-0.5)*u*0.8,Math.max(1,u*0.024));ctx.fill()}
      break;
    case 'runa':
      ctx.strokeStyle='rgba(124,199,255,0.9)';ctx.lineWidth=Math.max(1.6,u*0.035);
      ctx.shadowColor='#5aa9e6';ctx.shadowBlur=u*0.12;
      circ(ctx,0,0,u*0.4);ctx.stroke();circ(ctx,0,0,u*0.3);ctx.stroke();
      ctx.beginPath();for(var rp2=0;rp2<5;rp2++){var ra2=-Math.PI/2+rp2*4*Math.PI/5;
        var rx=Math.cos(ra2)*u*0.3,ry=Math.sin(ra2)*u*0.3;rp2?ctx.lineTo(rx,ry):ctx.moveTo(rx,ry)}
      ctx.closePath();ctx.stroke();ctx.shadowBlur=0;
      ctx.fillStyle='#bfe6ff';ctx.font='900 '+Math.max(8,u*0.14)+'px Georgia';ctx.textAlign='center';ctx.textBaseline='middle';
      for(var rn=0;rn<6;rn++){var rna=rn/6*6.2832;
        ctx.fillText('ᚱᚨᚾᛖᛊᛏ'[rn],Math.cos(rna)*u*0.35,Math.sin(rna)*u*0.35)}
      break;
    case 'estatua':
      stone(-u*0.3,u*0.24,u*0.6,u*0.2);
      ctx.fillStyle=rgrad(ctx,0,-u*0.05,u*0.34,[[0,'#b8c0ca'],[1,'#626b76']]);
      poly(ctx,[[-u*0.2,u*0.26],[-u*0.13,-u*0.16],[u*0.13,-u*0.16],[u*0.2,u*0.26]]);ctx.fill();
      circ(ctx,0,-u*0.3,u*0.15);ctx.fill();
      ctx.strokeStyle='rgba(20,26,32,0.55)';ctx.lineWidth=Math.max(1,u*0.02);ctx.stroke();
      ctx.strokeStyle='#79828e';ctx.lineWidth=u*0.07;ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(u*0.14,-u*0.08);ctx.lineTo(u*0.34,-u*0.34);ctx.stroke();
      ctx.strokeStyle='#c9d2dc';ctx.lineWidth=u*0.035;
      ctx.beginPath();ctx.moveTo(u*0.34,-u*0.34);ctx.lineTo(u*0.44,-u*0.56);ctx.stroke();
      ctx.fillStyle='rgba(90,140,70,0.6)';ctx.beginPath();ctx.ellipse(-u*0.16,u*0.3,u*0.13,u*0.05,0,0,6.2832);ctx.fill();
      break;
    case 'tumulo':
      ctx.fillStyle=grad(ctx,-u*0.3,-u*0.44,u*0.3,u*0.44,[[0,'#9aa4ae'],[1,'#5c646e']]);
      rr(ctx,-u*0.28,-u*0.46,u*0.56,u*0.92,10);ctx.fill();
      ctx.strokeStyle='rgba(20,26,32,0.6)';ctx.lineWidth=Math.max(1.2,u*0.025);ctx.stroke();
      ctx.strokeStyle='rgba(40,48,58,0.65)';
      ctx.beginPath();ctx.moveTo(0,-u*0.34);ctx.lineTo(0,u*0.3);ctx.moveTo(-u*0.15,-u*0.16);ctx.lineTo(u*0.15,-u*0.16);ctx.stroke();
      ctx.strokeStyle='rgba(0,0,0,0.4)';ctx.beginPath();ctx.moveTo(-u*0.2,u*0.34);ctx.lineTo(-u*0.05,u*0.16);ctx.lineTo(u*0.08,u*0.36);ctx.stroke();
      ctx.fillStyle='rgba(90,140,70,0.55)';ctx.beginPath();ctx.ellipse(u*0.18,u*0.36,u*0.15,u*0.07,0,0,6.2832);ctx.fill();
      break;
    case 'tesouro':
      ctx.fillStyle=rgrad(ctx,0,u*0.12,u*0.46,[[0,'#ffe08a'],[0.6,'#e8b64c'],[1,'#a8761e']]);
      ctx.beginPath();ctx.ellipse(0,u*0.16,u*0.46,u*0.3,0,Math.PI,0);ctx.closePath();ctx.fill();
      for(var tc=0;tc<26;tc++){var tx=(rnd()-0.5)*u*0.8,ty=u*0.16-rnd()*u*0.26*(1-Math.abs(tx)/(u*0.5));
        ctx.fillStyle=rnd()>0.3?'#ffd23e':'#f2c14e';circ(ctx,tx,ty,u*0.045);ctx.fill();
        ctx.strokeStyle='rgba(140,95,20,0.7)';ctx.lineWidth=1;ctx.stroke()}
      [['#e05c4a',-0.2,0.02],['#5aa9e6',0.14,-0.04],['#7fd069',0.28,0.1]].forEach(function(gem){
        ctx.fillStyle=gem[0];poly(ctx,[[gem[1]*u,(gem[2]-0.07)*u],[(gem[1]+0.06)*u,gem[2]*u],[gem[1]*u,(gem[2]+0.09)*u],[(gem[1]-0.06)*u,gem[2]*u]]);ctx.fill();
        ctx.fillStyle='rgba(255,255,255,0.75)';circ(ctx,gem[1]*u-u*0.015,gem[2]*u-u*0.02,Math.max(1,u*0.018));ctx.fill()});
      break;
    case 'armadilha':
      stone(-u*0.42,-u*0.42,u*0.84,u*0.84);
      ctx.fillStyle='#22262e';rr(ctx,-u*0.34,-u*0.34,u*0.68,u*0.68,6);ctx.fill();
      for(var sx=-1;sx<=1;sx++)for(var sy3=-1;sy3<=1;sy3++){
        ctx.fillStyle=grad(ctx,sx*u*0.22-u*0.06,sy3*u*0.22,sx*u*0.22+u*0.06,sy3*u*0.22-u*0.16,[[0,'#79828e'],[1,'#e8eef4']]);
        poly(ctx,[[sx*u*0.22-u*0.065,sy3*u*0.22+u*0.05],[sx*u*0.22,sy3*u*0.22-u*0.17],[sx*u*0.22+u*0.065,sy3*u*0.22+u*0.05]]);ctx.fill();
        ctx.strokeStyle='rgba(20,26,32,0.5)';ctx.lineWidth=1;ctx.stroke()}
      break;
    case 'ruina':
      [[-0.34,-0.42,0.62],[-0.02,-0.3,0.86],[0.3,-0.46,0.5]].forEach(function(col){
        ctx.fillStyle=grad(ctx,col[0]*u,0,(col[0]+0.18)*u,0,[[0,'#aeb6c0'],[0.5,'#e2e8ee'],[1,'#79828e']]);
        rr(ctx,col[0]*u,col[1]*u,u*0.18,col[2]*u,3);ctx.fill();
        ctx.strokeStyle='rgba(20,26,32,0.5)';ctx.lineWidth=Math.max(1,u*0.02);ctx.stroke();
        stone((col[0]-0.03)*u,(col[1]+col[2])*u,u*0.24,u*0.1)});
      ctx.save();ctx.translate(u*0.08,u*0.38);ctx.rotate(0.28);
      ctx.fillStyle='#9aa4ae';rr(ctx,-u*0.3,-u*0.07,u*0.6,u*0.14,6);ctx.fill();
      ctx.strokeStyle='rgba(20,26,32,0.5)';ctx.stroke();ctx.restore();
      ctx.strokeStyle='rgba(70,120,55,0.8)';ctx.lineWidth=Math.max(1.2,u*0.028);
      ctx.beginPath();ctx.moveTo(-u*0.3,-u*0.4);ctx.quadraticCurveTo(-u*0.18,-u*0.05,-u*0.28,u*0.2);ctx.stroke();
      break;
    default:
      ctx.fillStyle=rgrad(ctx,0,0,u*0.36,[[0,'#c47b3a'],[1,'#7d4a22']]);
      circ(ctx,0,0,u*0.34);ctx.fill();
      ctx.fillStyle='#f2ead8';ctx.font='900 '+u*0.4+'px Georgia';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText('✦',0,1);
  }
  ctx.restore();
}
function drawStampPreviews(){
  $$('.fx-stamp-prev').forEach(function(cv){
    var dpr=Math.min(window.devicePixelRatio||1,2),s=64;
    cv.width=s*dpr;cv.height=s*dpr;
    var ctx=cv.getContext('2d');ctx.scale(dpr,dpr);
    var g=ctx.createRadialGradient(s/2,s*0.38,4,s/2,s/2,s*0.72);
    g.addColorStop(0,'#2c4a34');g.addColorStop(1,'#12241a');
    ctx.fillStyle=g;ctx.fillRect(0,0,s,s);
    ctx.strokeStyle='rgba(237,164,94,0.18)';ctx.lineWidth=1;
    ctx.strokeRect(s/2-0.5,0,1,s);ctx.strokeRect(0,s/2-0.5,s,1);
    drawStampPainted(ctx,cv.dataset.stamp,s/2,s/2+2,50,0,cellSeed(3,5,cv.dataset.stamp.length*13));
  });
}

/* ============================================================
   GERADOR DE CENÁRIO (Dungeon Alchemist / Dungeondraft),
   CÓDIGO DO CENÁRIO (slab do TaleSpire), CLIMA E LUZ
   (Owlbear Weather / Alchemy), SOUNDPAD (Tabletop Audio)
   e REAÇÕES (emotes do TaleSpire).
   ============================================================ */
function stampCell(sc,x,y,stamp,terrain,scale){
  if(x<0||y<0||x>=sc.cols||y>=sc.rows)return;
  var k=cellKey(x,y),c=sc.cells[k]||{};
  c.stamp=stamp;c.stampSeed=Math.floor(Math.random()*99999);
  c.stampRot=[0,0,0,45,90,180,270][Math.floor(Math.random()*7)];
  c.stampScale=scale||(0.9+Math.random()*0.35);
  if(terrain)c.terrain=terrain;else if(!c.terrain)c.terrain='chao';
  sc.cells[k]=c;
}
function fillRectCells(sc,x0,y0,x1,y1,terrain){
  for(var y=y0;y<=y1;y++)for(var x=x0;x<=x1;x++){
    if(x<0||y<0||x>=sc.cols||y>=sc.rows)continue;
    var k=cellKey(x,y);sc.cells[k]=Object.assign({},sc.cells[k],{terrain:terrain});
  }
}
function wallRect(sc,x0,y0,x1,y1,doorSide){
  var x,y;
  for(x=x0;x<=x1;x++){sc.walls[x+','+y0+':N']=true;sc.walls[x+','+y1+':S']=true}
  for(y=y0;y<=y1;y++){sc.walls[x0+','+y+':W']=true;sc.walls[x1+','+y+':E']=true}
  var dx=Math.floor((x0+x1)/2),dy=Math.floor((y0+y1)/2);
  if(doorSide==='S'){delete sc.walls[dx+','+y1+':S'];sc.doors[dx+','+y1+':S']='fechada'}
  if(doorSide==='N'){delete sc.walls[dx+','+y0+':N'];sc.doors[dx+','+y0+':N']='fechada'}
  if(doorSide==='E'){delete sc.walls[x1+','+dy+':E'];sc.doors[x1+','+dy+':E']='fechada'}
  if(doorSide==='W'){delete sc.walls[x0+','+dy+':W'];sc.doors[x0+','+dy+':W']='fechada'}
}
function scatterStamps(sc,list,count,terrainOk){
  var guard=0,placed=0;
  while(placed<count&&guard++<count*40){
    var x=Math.floor(Math.random()*sc.cols),y=Math.floor(Math.random()*sc.rows);
    var c=sc.cells[cellKey(x,y)];
    if(!c||c.stamp)continue;
    if(terrainOk&&terrainOk.indexOf(c.terrain)<0)continue;
    stampCell(sc,x,y,list[Math.floor(Math.random()*list.length)]);
    placed++;
  }
}
function generateScenario(sc,theme){
  pushUndo(sc);
  sc.cells={};sc.walls={};sc.doors={};
  var W=sc.cols,H=sc.rows,x,y;
  function R(f){return Math.max(1,Math.floor(f))}
  if(theme==='masmorra'){
    fillRectCells(sc,0,0,W-1,H-1,'caverna');
    var rooms=[[1,1,R(W*0.34),R(H*0.4)],[R(W*0.55),1,W-2,R(H*0.36)],[1,R(H*0.58),R(W*0.4),H-2],[R(W*0.6),R(H*0.55),W-2,H-2]];
    rooms.forEach(function(rm,i){
      fillRectCells(sc,rm[0],rm[1],rm[2],rm[3],i%2?'madeira':'pedra');
      wallRect(sc,rm[0],rm[1],rm[2],rm[3],['E','S','N','W'][i]);
    });
    fillRectCells(sc,R(W*0.34),R(H*0.2),R(W*0.58),R(H*0.26),'pedra');
    fillRectCells(sc,R(W*0.42),R(H*0.26),R(W*0.48),R(H*0.62),'pedra');
    fillRectCells(sc,R(W*0.4),R(H*0.7),R(W*0.62),R(H*0.76),'pedra');
    stampCell(sc,2,2,'mesa');stampCell(sc,3,2,'cadeira');stampCell(sc,2,3,'barril');
    stampCell(sc,W-3,2,'bau');stampCell(sc,W-4,2,'tesouro');stampCell(sc,W-3,3,'armadilha');
    stampCell(sc,2,H-3,'altar');stampCell(sc,3,H-3,'tocha');stampCell(sc,2,H-4,'estante');
    stampCell(sc,W-3,H-3,'escada');stampCell(sc,W-4,H-3,'cristal');
    scatterStamps(sc,['tocha','barril','pedra'],6,['pedra','madeira']);
    sc.ambience={light:'noite',weather:'neblina'};
  }else if(theme==='taverna'){
    fillRectCells(sc,0,0,W-1,H-1,'madeira');
    fillRectCells(sc,R(W*0.3),R(H*0.32),R(W*0.7),R(H*0.68),'tapete');
    wallRect(sc,0,0,W-1,H-1,'S');
    stampCell(sc,1,1,'lareira',null,1.25);stampCell(sc,W-2,1,'estante');stampCell(sc,W-3,1,'barril');stampCell(sc,W-2,2,'barril');
    [[0.22,0.3],[0.78,0.3],[0.22,0.72],[0.78,0.72],[0.5,0.5]].forEach(function(p){
      var tx=R(W*p[0]),ty=R(H*p[1]);
      stampCell(sc,tx,ty,'mesa');stampCell(sc,tx-1,ty,'cadeira');stampCell(sc,tx+1,ty,'cadeira');
    });
    stampCell(sc,R(W*0.5),1,'tocha');stampCell(sc,1,H-2,'bau');stampCell(sc,W-2,H-2,'caldeirao');
    scatterStamps(sc,['barril','cadeira'],4,['madeira']);
    sc.ambience={light:'entardecer',weather:'nenhum'};
  }else if(theme==='floresta'){
    fillRectCells(sc,0,0,W-1,H-1,'grama');
    var px2=0,py2=R(H*0.55);
    while(px2<W){fillRectCells(sc,px2,py2,px2,py2,'estrada');
      if(Math.random()>0.55)py2=clamp(py2+(Math.random()>0.5?1:-1),1,H-2);px2++}
    fillRectCells(sc,R(W*0.68),R(H*0.08),R(W*0.88),R(H*0.3),'agua');
    fillRectCells(sc,R(W*0.3),R(H*0.62),R(W*0.44),R(H*0.82),'terra');
    stampCell(sc,R(W*0.37),R(H*0.72),'fogueira',null,1.15);
    stampCell(sc,R(W*0.37)-1,R(H*0.72),'tronco');stampCell(sc,R(W*0.37)+1,R(H*0.72)+1,'tenda');
    scatterStamps(sc,['arvore','arvore','pinheiro','arbusto','pedra','cogumelo'],Math.floor(W*H*0.16),['grama']);
    stampCell(sc,1,1,'ruina');stampCell(sc,W-2,H-2,'cristal');
    sc.ambience={light:'dia',weather:'vagalumes'};
  }else if(theme==='vila'){
    fillRectCells(sc,0,0,W-1,H-1,'grama');
    fillRectCells(sc,0,R(H*0.46),W-1,R(H*0.56),'estrada');
    fillRectCells(sc,R(W*0.46),0,R(W*0.54),H-1,'estrada');
    stampCell(sc,R(W*0.5),R(H*0.5),'poco',null,1.1);
    stampCell(sc,2,2,'casa',null,1.5);stampCell(sc,R(W*0.24),2,'casa',null,1.35);
    stampCell(sc,W-3,2,'taverna',null,1.6);stampCell(sc,2,H-3,'torre',null,1.4);
    stampCell(sc,R(W*0.72),H-3,'moinho',null,1.4);stampCell(sc,R(W*0.3),H-3,'carroca');
    for(x=1;x<W-1;x+=2){if(Math.abs(x-W/2)>2)stampCell(sc,x,R(H*0.4),'cerca')}
    scatterStamps(sc,['arvore','arbusto','barril','cogumelo'],10,['grama']);
    sc.ambience={light:'entardecer',weather:'nenhum'};
  }else{ /* caverna */
    fillRectCells(sc,0,0,W-1,H-1,'caverna');
    var sx=0,sy=R(H*0.3);
    while(sx<W){fillRectCells(sc,sx,sy,sx,sy+1,'agua');
      if(Math.random()>0.6)sy=clamp(sy+(Math.random()>0.5?1:-1),1,H-3);sx++}
    fillRectCells(sc,R(W*0.36),R(H*0.58),R(W*0.64),R(H*0.88),'dificil');
    stampCell(sc,R(W*0.5),R(H*0.72),'portal',null,1.3);
    stampCell(sc,2,H-3,'tesouro');stampCell(sc,3,H-3,'bau');stampCell(sc,W-3,2,'runa',null,1.2);
    scatterStamps(sc,['cristal','pedra','cogumelo','cristal','ruina'],Math.floor(W*H*0.1),['caverna','dificil']);
    sc.ambience={light:'noite',weather:'brasas'};
  }
  sc.updatedAt=Date.now();save();
  return sc;
}
function encodeScenarioCode(sc){
  var payload={frontiersCenario:1,name:sc.name,cols:sc.cols,rows:sc.rows,grid:sc.grid,
    cells:sc.cells,walls:sc.walls,doors:sc.doors,ambience:sc.ambience||null};
  return 'FRONTIERS-CENARIO:'+btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
}
function decodeScenarioCode(code){
  var raw=String(code||'').trim().replace(/^FRONTIERS-CENARIO:/,'');
  var payload=JSON.parse(decodeURIComponent(escape(atob(raw))));
  if(!payload||payload.frontiersCenario!==1)throw new Error('código inválido');
  var sc=newScenario(payload.name||'Cenário importado');
  sc.cols=clamp(payload.cols||16,4,120);sc.rows=clamp(payload.rows||12,4,120);
  if(payload.grid)sc.grid=Object.assign(sc.grid,payload.grid);
  sc.cells=payload.cells||{};sc.walls=payload.walls||{};sc.doors=payload.doors||{};
  if(payload.ambience)sc.ambience=payload.ambience;
  return sc;
}

/* ---------- clima e luz sobre o mapa principal ---------- */
var WEATHER={canvas:null,particles:[],raf:0,last:0};
function ensureWeatherCanvas(){
  if(WEATHER.canvas)return WEATHER.canvas;
  var cv=document.createElement('canvas');cv.id='fx-weather';cv.setAttribute('aria-hidden','true');
  document.body.appendChild(cv);
  var tint=document.createElement('div');tint.id='fx-light-tint';tint.setAttribute('aria-hidden','true');
  document.body.appendChild(tint);
  WEATHER.canvas=cv;return cv;
}
function applyAmbience(broadcast){
  if(!S.ambience)S.ambience={weather:'nenhum',light:'dia'};
  ensureWeatherCanvas();
  /* Frente 13: plugin Clima e luz desligado = tela limpa aqui,
     mesmo que o mestre publique chuva p/ a mesa. */
  var shown=(typeof pluginOn==='function'&&!pluginOn('clima-luz'))
    ?{weather:'nenhum',light:'dia'}:S.ambience;
  var tint=$('#fx-light-tint');
  if(tint)tint.className=shown.light==='noite'?'fx-tint-noite':shown.light==='entardecer'?'fx-tint-entardecer':'';
  seedWeatherParticles(window.innerWidth,window.innerHeight,shown.weather,WEATHER);
  startWeatherLoop();
  if(broadcast&&isHost()&&!curtainActive()){
    broadcastFiltered(function(){return{kind:'fx-ambience',ambience:S.ambience}});
  }
}
function seedWeatherParticles(w,h,kind,store){
  var count=kind==='chuva'?130:kind==='neve'?90:kind==='brasas'?46:kind==='vagalumes'?34:kind==='neblina'?16:0;
  if(window.innerWidth<760)count=Math.floor(count*0.6);
  store.particles=[];
  for(var i=0;i<count;i++)store.particles.push({
    x:Math.random()*w,y:Math.random()*h,
    s:0.5+Math.random(),ph:Math.random()*6.2832,
    vx:(Math.random()-0.5),vy:0.4+Math.random()});
}
function drawWeather(ctx,w,h,kind,particles,t){
  ctx.clearRect(0,0,w,h);
  if(kind==='nenhum'||!kind)return;
  particles.forEach(function(p){
    if(kind==='chuva'){
      p.y+=11*p.s;p.x+=2.2*p.s;
      ctx.strokeStyle='rgba(174,214,240,0.5)';ctx.lineWidth=1.2;
      ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-3,p.y+13*p.s);ctx.stroke();
    }else if(kind==='neve'){
      p.y+=0.9*p.s;p.x+=Math.sin(t/900+p.ph)*0.7;
      ctx.fillStyle='rgba(248,252,255,0.88)';
      circ(ctx,p.x,p.y,1.4+p.s*1.8);ctx.fill();
    }else if(kind==='brasas'){
      p.y-=0.7*p.s;p.x+=Math.sin(t/500+p.ph)*0.9;
      ctx.fillStyle='rgba(255,'+(140+Math.floor(70*Math.sin(t/300+p.ph)))+',50,0.9)';
      ctx.shadowColor='#ff8a2a';ctx.shadowBlur=8;
      circ(ctx,p.x,p.y,1.3+p.s*1.4);ctx.fill();ctx.shadowBlur=0;
    }else if(kind==='vagalumes'){
      p.x+=Math.sin(t/1400+p.ph)*0.6;p.y+=Math.cos(t/1700+p.ph)*0.45;
      var glow=0.35+0.65*Math.abs(Math.sin(t/1100+p.ph));
      ctx.fillStyle='rgba(220,255,150,'+glow+')';
      ctx.shadowColor='#c8ff7a';ctx.shadowBlur=12;
      circ(ctx,p.x,p.y,1.8);ctx.fill();ctx.shadowBlur=0;
    }else if(kind==='neblina'){
      p.x+=0.35*p.s;
      var g=ctx.createRadialGradient(p.x,p.y,4,p.x,p.y,90*p.s+60);
      g.addColorStop(0,'rgba(210,226,222,0.13)');g.addColorStop(1,'rgba(210,226,222,0)');
      ctx.fillStyle=g;circ(ctx,p.x,p.y,90*p.s+60);ctx.fill();
    }
    if(p.y>h+24){p.y=-24;p.x=Math.random()*w}
    if(p.y<-30){p.y=h+24;p.x=Math.random()*w}
    if(p.x>w+160)p.x=-160;
    if(p.x<-170)p.x=w+160;
  });
}
function startWeatherLoop(){
  if(WEATHER.raf)return;
  var reduced=S.settings&&S.settings.reducedMotion;
  function frame(t){
    WEATHER.raf=requestAnimationFrame(frame);
    var cv=WEATHER.canvas;if(!cv)return;
    var kind=(S.ambience&&!(typeof pluginOn==='function'&&!pluginOn('clima-luz')))?S.ambience.weather:'nenhum';
    var landing=document.body.classList.contains('fx-landing');
    if(kind==='nenhum'||landing){cv.style.display='none';cancelAnimationFrame(WEATHER.raf);WEATHER.raf=0;return}
    cv.style.display='block';
    var dpr=Math.min(window.devicePixelRatio||1,1.6);
    var w=window.innerWidth,h=window.innerHeight;
    if(cv.width!==Math.round(w*dpr)||cv.height!==Math.round(h*dpr)){
      cv.width=w*dpr;cv.height=h*dpr;seedWeatherParticles(w,h,kind,WEATHER);
    }
    var ctx=cv.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);
    drawWeather(ctx,w,h,kind,WEATHER.particles,reduced?0:t);
    if(reduced){cancelAnimationFrame(WEATHER.raf);WEATHER.raf=0}
  }
  WEATHER.raf=requestAnimationFrame(frame);
}

/* ---------- SoundPad: ambientes gerados, misturáveis ---------- */
var SOUNDPAD={ctx:null,layers:{}};
var SOUND_LAYERS=[['chuva','Chuva'],['vento','Vento'],['fogueira','Fogueira'],['rio','Rio / mar'],
  ['floresta','Floresta'],['masmorra','Masmorra'],['taverna','Taverna']];
function soundCtx(){
  if(!SOUNDPAD.ctx)SOUNDPAD.ctx=new (window.AudioContext||window.webkitAudioContext)();
  if(SOUNDPAD.ctx.state==='suspended')SOUNDPAD.ctx.resume();
  return SOUNDPAD.ctx;
}
function noiseSource(ctx){
  var len=ctx.sampleRate*2,buf=ctx.createBuffer(1,len,ctx.sampleRate),data=buf.getChannelData(0);
  for(var i=0;i<len;i++)data[i]=Math.random()*2-1;
  var src=ctx.createBufferSource();src.buffer=buf;src.loop=true;return src;
}
function startSoundLayer(id,volume){
  var ctx=soundCtx();
  stopSoundLayer(id);
  var gain=ctx.createGain();gain.gain.value=0;gain.connect(ctx.destination);
  gain.gain.linearRampToValueAtTime(volume*0.16,ctx.currentTime+0.8);
  var nodes=[gain],timers=[];
  function noiseChain(type,freq,q){
    var src=noiseSource(ctx),filter=ctx.createBiquadFilter();
    filter.type=type;filter.frequency.value=freq;filter.Q.value=q||0.6;
    src.connect(filter);filter.connect(gain);src.start();
    nodes.push(src,filter);return filter;
  }
  function lfo(param,rate,depth,base){
    var osc=ctx.createOscillator(),og=ctx.createGain();
    osc.frequency.value=rate;og.gain.value=depth;
    osc.connect(og);og.connect(param);osc.start();nodes.push(osc,og);
  }
  function blip(freq0,freq1,dur,vol,type){
    var osc=ctx.createOscillator(),og=ctx.createGain();
    osc.type=type||'sine';osc.frequency.setValueAtTime(freq0,ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30,freq1),ctx.currentTime+dur);
    og.gain.setValueAtTime(vol,ctx.currentTime);
    og.gain.exponentialRampToValueAtTime(0.0001,ctx.currentTime+dur);
    osc.connect(og);og.connect(gain);osc.start();osc.stop(ctx.currentTime+dur+0.05);
  }
  if(id==='chuva'){noiseChain('lowpass',1400);noiseChain('highpass',500)}
  else if(id==='vento'){var f=noiseChain('bandpass',480,1.4);lfo(f.frequency,0.07,260)}
  else if(id==='rio'){var f2=noiseChain('lowpass',700);lfo(f2.frequency,0.16,220)}
  else if(id==='fogueira'){
    noiseChain('lowpass',420);
    timers.push(setInterval(function(){
      if(Math.random()>0.45)blip(900+Math.random()*1600,300,0.05,0.12,'triangle');
    },260));
  }
  else if(id==='floresta'){
    noiseChain('highpass',2400);
    timers.push(setInterval(function(){
      if(Math.random()>0.5){var base=2200+Math.random()*1400;
        blip(base,base*1.35,0.16,0.05);setTimeout(function(){blip(base*1.2,base*0.9,0.13,0.04)},190)}
    },1700));
  }
  else if(id==='masmorra'){
    noiseChain('lowpass',160);
    timers.push(setInterval(function(){
      if(Math.random()>0.4)blip(1150+Math.random()*500,420,0.22,0.09);
    },2300));
  }
  else if(id==='taverna'){
    var f3=noiseChain('bandpass',620,0.8);lfo(f3.frequency,0.11,180);
    timers.push(setInterval(function(){
      if(Math.random()>0.55)blip(2600+Math.random()*1200,2400,0.07,0.035,'triangle');
    },3100));
  }
  SOUNDPAD.layers[id]={gain:gain,nodes:nodes,timers:timers,volume:volume};
}
function stopSoundLayer(id){
  var layer=SOUNDPAD.layers[id];if(!layer)return;
  layer.timers.forEach(clearInterval);
  try{
    var ctx=SOUNDPAD.ctx;
    layer.gain.gain.linearRampToValueAtTime(0,ctx.currentTime+0.4);
    setTimeout(function(){layer.nodes.forEach(function(n){try{n.stop&&n.stop()}catch(e){}try{n.disconnect()}catch(e){}})},500);
  }catch(e){}
  delete SOUNDPAD.layers[id];
}
function stopAllSounds(){Object.keys(SOUNDPAD.layers).forEach(stopSoundLayer)}

/* ---------- reações da mesa ---------- */
var EMOTES=[['✦','Bravo!'],['♥','Amei'],['⚔','Ataque!'],['☠','Perigo!'],['?','E agora?'],['!','Isso!'],['♪','Música'],['☾','Descanso']];
function showEmote(symbol,name){
  var el=document.createElement('div');el.className='fx-emote';
  el.style.left=(38+Math.random()*24)+'%';
  el.innerHTML='<span class="fx-emote-sym">'+esc(symbol)+'</span><span class="fx-emote-name">'+esc(name)+'</span>';
  document.body.appendChild(el);
  setTimeout(function(){el.remove()},2600);
}
function sendEmote(symbol,label){
  if(typeof isSpectator==='function'&&isSpectator()){toast('Espectador assiste: reações são de quem está jogando.');return}
  if(!pluginOn('reacoes')){toast('Reações estão desligadas nos Plugins.');return}
  showEmote(symbol,ME.name);
  /* Frente 13: na nuvem a reação viaja pelo servidor (antes só
     andava no aparelho do mestre e ninguém mais via). */
  if(typeof CLOUD!=='undefined'&&CLOUD.on){
    cloudRelay('emote',{symbol:symbol,label:label})
      .catch(function(e){toast('Reação não chegou à mesa: '+e.message)});
    return;
  }
  var msg={kind:'fx-emote',symbol:symbol,label:label,fromName:ME.name,fromId:ME.playerId};
  if(isHost())broadcastFiltered(function(){return msg});
  else if(NET.hostConn)sendTo(NET.hostConn,msg);
  else toast('Reação só na sua tela: sem conexão com a mesa agora.');
}
function ambienteCardHtml(){
  if(!S.ambience)S.ambience={weather:'nenhum',light:'dia'};
  if(!pluginOn('clima-luz')&&!pluginOn('soundpad')&&!pluginOn('reacoes')){
    return '<div class="fx-card"><p class="fx-muted" style="margin:0">Clima, SoundPad e reações estão desligados. Ligue em <button class="fx-btn small" data-act="open-sheet" data-tab="plugins">Plugins</button> quando quiser.</p></div>';
  }
  var weathers=[['nenhum','Limpo'],['chuva','Chuva'],['neve','Neve'],['neblina','Neblina'],['brasas','Brasas'],['vagalumes','Vaga-lumes']];
  var lights=[['dia','Dia'],['entardecer','Entardecer'],['noite','Noite']];
  /* Frente 13: cada seção atrás do seu plugin — desligado some,
     em vez de mostrar as três porque uma estava ligada. */
  var html='<div class="fx-card"><h3>Ambiente da mesa</h3>';
  if(pluginOn('clima-luz')){
    html+='<p class="fx-muted">Clima e luz sobre o mapa'+(isHost()?' — como mestre, você publica para todo mundo':' — na sua tela; o mestre pode publicar para a mesa')+'.</p>'+
    '<div class="fx-row" role="group" aria-label="Clima">'+weathers.map(function(w){
      return '<button class="fx-chip" data-act="weather-set" data-weather="'+w[0]+'" aria-pressed="'+(S.ambience.weather===w[0])+'">'+w[1]+'</button>'}).join('')+'</div>'+
    '<div class="fx-row" style="margin-top:6px" role="group" aria-label="Luz">'+lights.map(function(l){
      return '<button class="fx-chip" data-act="light-set" data-light="'+l[0]+'" aria-pressed="'+(S.ambience.light===l[0])+'">'+l[1]+'</button>'}).join('')+'</div>';
  }
  if(pluginOn('soundpad')){
    html+='<h3 style="margin-top:14px">SoundPad — misture os ambientes</h3>'+
    '<p class="fx-muted">Ambientes gerados na hora, sem arquivo nenhum. O som é só na sua tela.</p><div class="fx-list">'+
    SOUND_LAYERS.map(function(layer){
      var on=!!SOUNDPAD.layers[layer[0]];
      var vol=SOUNDPAD.layers[layer[0]]?SOUNDPAD.layers[layer[0]].volume:0.6;
      return '<div class="fx-item fx-sound-row"><button class="fx-btn small'+(on?' primary':'')+'" data-act="sound-toggle" data-sound="'+layer[0]+'" aria-pressed="'+on+'">'+(on?'■ ':'▶ ')+layer[1]+'</button>'+
        '<input type="range" min="0.05" max="1" step="0.05" value="'+vol+'" data-sound-vol="'+layer[0]+'" aria-label="Volume de '+layer[1]+'"></div>';
    }).join('')+'</div>'+
    '<div class="fx-row" style="margin-top:8px"><button class="fx-btn small" data-act="sound-stop">Silenciar tudo</button></div>';
  }
  if(pluginOn('reacoes')){
    html+='<h3 style="margin-top:14px">Reações</h3>'+
    '<p class="fx-muted">Aparecem flutuando para a galera.</p><div class="fx-row">'+
    EMOTES.map(function(e){return '<button class="fx-chip fx-emote-btn" data-act="emote" data-symbol="'+e[0]+'" data-label="'+e[1]+'" title="'+e[1]+'">'+e[0]+' '+e[1]+'</button>'}).join('')+
    '</div>';
  }
  return html+'</div>';
}


var BOARD_WX_TIMER=null;
function startBoardWeather(){
  if(BOARD_WX_TIMER)clearInterval(BOARD_WX_TIMER);
  BOARD_WX_TIMER=setInterval(function(){
    if(!SHEET.open||(SHEET.tab!=='cenario'&&SHEET.tab!=='preparacao')){clearInterval(BOARD_WX_TIMER);BOARD_WX_TIMER=null;return}
    var sc=activeScenario();
    if(sc.ambience&&sc.ambience.weather&&sc.ambience.weather!=='nenhum'&&
       !(S.settings&&S.settings.reducedMotion))refreshBoard();
  },150);
}

/* ---------- ações (delegação) ---------- */
function panelById(id){return S.panels.filter(function(p){return p.id===id})[0]}
function tickTimers(){
  var changed=false;
  S.panels.forEach(function(p){
    if(p.type!=='temporizador'||!p.data.endsAt)return;
    var left=Math.max(0,Math.round((p.data.endsAt-Date.now())/1000));
    var el=document.querySelector('[data-timer-left="'+p.id+'"]');
    if(el){var txt=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');if(el.textContent!==txt)el.textContent=txt}
    if(left<=0){p.data.endsAt=null;changed=true;diceSound(1);toast('Tempo esgotado!');autoLog('Temporizador esgotado')}
  });
  if(changed){save();renderWidgets()}
}
