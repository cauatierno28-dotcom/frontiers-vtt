/* Frontiers • Direção manual das 24 variações de Kaito e Fogo.
 * Coordenadas da câmera já projetadas. Canvas puro, sem mover tokens,
 * revelar mapa, reproduzir áudio ou guardar estado. */
(function(g){
  'use strict';
  var PI=Math.PI,T=2*PI;
  function clamp(v,l,h){return Math.max(l,Math.min(h,v));}
  function sat(v){return clamp(v,0,1);}
  function ease(t){return t*t*(3-2*t);}
  function out(t){return 1-Math.pow(1-t,3);}
  function lerp(a,b,t){return a+(b-a)*t;}
  function point(x,y){return {x:x,y:y};}
  function polar(o,r,th,sy){return point(o.x+Math.cos(th)*r,o.y+Math.sin(th)*r*(sy||1));}
  function at(a,b,f){return point(lerp(a.x,b.x,f),lerp(a.y,b.y,f));}
  function rgba(hex,a){
    var n=parseInt(hex.slice(1),16);
    return 'rgba('+((n>>16)&255)+','+((n>>8)&255)+','+(n&255)+','+sat(a)+')';
  }
  function color(v,base){return typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:base;}
  function rnd(seed,i){var a=Math.sin(seed*127.173+(i+1)*311.79)*43758.5453;return a-Math.floor(a);}
  function line(x,pts,c,w,close,fill){
    if(pts.length<2)return;
    x.beginPath();x.moveTo(pts[0].x,pts[0].y);
    for(var i=1;i<pts.length;i++)x.lineTo(pts[i].x,pts[i].y);
    if(close)x.closePath();
    if(fill){x.fillStyle=fill;x.fill();}
    if(w>0){x.strokeStyle=c;x.lineWidth=w;x.stroke();}
  }
  function arc(x,p,r,sy,a,b,c,w,rot){
    if(!(r>.01))return;
    x.beginPath();x.ellipse(p.x,p.y,r,r*sy,rot||0,a,b);
    x.strokeStyle=c;x.lineWidth=w;x.stroke();
  }
  function dot(x,p,r,c){
    if(!(r>.01))return;
    x.beginPath();x.arc(p.x,p.y,r,0,T);x.fillStyle=c;x.fill();
  }
  function halo(x,p,r,c,a){
    if(r<2||a<.014)return;
    var z=x.createRadialGradient(p.x,p.y,0,p.x,p.y,r);
    z.addColorStop(0,rgba(c,a));z.addColorStop(.37,rgba(c,a*.50));z.addColorStop(1,rgba(c,0));
    dot(x,p,r,z);
  }
  function lens(x,p,r,h,c,a){
    h=Math.max(.035,h);var cy=r*h;
    x.beginPath();x.moveTo(p.x-r,p.y);
    x.quadraticCurveTo(p.x,p.y-cy*2,p.x+r,p.y);
    x.quadraticCurveTo(p.x,p.y+cy*2,p.x-r,p.y);x.closePath();
    x.strokeStyle=rgba(c,a);x.lineWidth=1.15;x.stroke();
  }
  function diamond(x,p,r,th,c,a,fill){
    line(x,[polar(p,r,th),polar(p,r*.53,th+PI*.5),polar(p,r,th+PI),polar(p,r*.53,th+PI*1.5)],
      rgba(c,a),.82,true,fill?rgba(c,a*.40):null);
  }
  function dash(x,a,b,col,alpha,width){
    line(x,[a,b],rgba(col,alpha*.20),width*3.7);
    line(x,[a,b],rgba(col,alpha),width);
  }
  function route(pts){
    var sum=0,seg=[];
    for(var i=1;i<pts.length;i++){
      var a=pts[i-1],b=pts[i],l=Math.hypot(b.x-a.x,b.y-a.y);
      if(l>.001){sum+=l;seg.push({a:a,b:b,l:l,end:sum,ang:Math.atan2(b.y-a.y,b.x-a.x)});}
    }
    return {length:sum,s:function(t){
      if(!seg.length)return {x:pts[0].x,y:pts[0].y,ang:0};
      var d=sat(t)*sum,j=0;
      while(j<seg.length-1&&d>seg[j].end)j++;
      var s=seg[j],q=at(s.a,s.b,sat((d-s.end+s.l)/s.l));q.ang=s.ang;return q;
    }};
  }
  function glowTrace(x,pts,primary,light,a,width){
    if(pts.length<2||a<.007)return;
    line(x,pts,rgba(primary,a*.18),width*5);
    line(x,pts,rgba(primary,a*.58),width*2.4);
    line(x,pts,rgba(light,a),Math.max(.65,width));
  }
  function eyelids(c,p,r,open,alpha){
    var x=c.x;
    halo(x,point(p.x,p.y-r*.06),r*1.17,c.p,alpha*.16*open);
    lens(x,p,r*1.04,.32*open,c.s,alpha*.80);
    lens(x,p,r,.25*open,c.p,alpha*.86);
    lens(x,point(p.x,p.y-r*.032),r*.84,.22*open,c.h,alpha*.47);
    if(open>.17){
      arc(x,p,r*.27*open,1,0,T,rgba(c.p,alpha*.92),1.2);
      diamond(x,p,r*.14*open,PI*.5,c.h,alpha*.92,true);
    }
  }
  function ticks(c,p,r,n,a,plus,turn){
    for(var i=0;i<n;i++){
      var b=(turn||0)+i*T/n, f=plus?ease(sat((plus-i*.10)/.53)):1;
      var d=lerp(.035,.34,f);
      arc(c.x,p,r,1,b-d,b+d,rgba(f>.94?c.h:c.p,a*f),f>.94?1.8:1.1);
      if(f>.35)diamond(c.x,polar(p,r+4,b),2.5,b,c.p,a*f*.65,true);
    }
  }
  function whisper(c,p,r,t,a,ang,sector){
    if(r<.05)return;
    var y=c.x;
    arc(y,p,r,sector?.92:1,sector?ang-.56:0,sector?ang+.56:T,rgba(c.s,a*.52),3.9);
    arc(y,p,r,sector?.92:1,sector?ang-.56:0,sector?ang+.56:T,rgba(c.p,a*.84),1.22);
    if(sector){
      for(var j=0;j<9;j++){
        var th=ang-.45+j*.111, len=(.15+.85*Math.abs(Math.sin(j*1.18+t*12)))*8;
        line(y,[polar(p,r+1,th,.92),polar(p,r+2+len,th,.92)],rgba(c.h,a*.82),.9);
      }
    }else for(var k=0;k<8;k++){
      var beta=k*T/8;
      dot(y,polar(p,r,beta),1.15,rgba(c.h,a*.63));
    }
  }
  function particles(c,p,r,t,n,a,angle,spread,gravity){
    var x=c.x;
    for(var i=0;i<Math.min(n,c.count);i++){
      var q=rnd(c.seed,i+351),th=(angle||0)+(rnd(c.seed,i+169)-.5)*(spread||T);
      var d=r*(.2+q*.97)*out(t), v=polar(p,d,th,.69);
      v.y+=(gravity?gravity*r*t*t:0);
      var tail=polar(v,(3+q*11)*(1-t*.6),th+PI,.72);
      dash(x,tail,v,i%4===0?c.h:c.p,a*(.47+q*.53),.7+q*.6);
    }
  }
  function flame(c,o,h,wide,lean,phase,a){
    if(h<.1||a<.006)return;
    var x=c.x,hot=x.createLinearGradient(o.x,o.y+wide*.1,o.x+lean,o.y-h);
    hot.addColorStop(0,rgba(c.h,a*.86));hot.addColorStop(.26,rgba(c.p,a*.86));
    hot.addColorStop(.66,rgba(c.s,a*.69));hot.addColorStop(1,rgba(c.s,a*.04));
    var w=Math.sin(phase*6.6)*wide*.59, end=point(o.x+lean+w*.43,o.y-h);
    x.beginPath();x.moveTo(o.x-wide*.46,o.y+wide*.14);
    x.bezierCurveTo(o.x-wide*.97,o.y-h*.18,o.x+lean+w-wide*.05,o.y-h*.61,end.x,end.y);
    x.bezierCurveTo(o.x+lean+w+wide*.48,o.y-h*.66,o.x+wide*.85,o.y-h*.28,o.x+wide*.49,o.y+wide*.12);
    x.quadraticCurveTo(o.x,o.y+wide*.25,o.x-wide*.46,o.y+wide*.14);x.fillStyle=hot;x.fill();
    x.beginPath();x.moveTo(o.x-wide*.17,o.y+.4);
    x.quadraticCurveTo(o.x-wide*.24,o.y-h*.23,o.x+lean*.46+w*.29,o.y-h*.53);
    x.quadraticCurveTo(o.x+wide*.52,o.y-h*.17,o.x+wide*.22,o.y+.3);
    x.fillStyle=rgba(c.h,a*.48);x.fill();
  }
  function shards(c,p,r,u,th,a){
    var x=c.x;
    for(var j=0;j<Math.min(13,c.count);j++){
      var d=r*(.16+rnd(c.seed,j+984)*.79)*out(u), f=th+(rnd(c.seed,j+94)-.5)*2.03;
      var q=polar(p,d,f,.74);
      diamond(x,q,2.4+(1-u)*rnd(c.seed,j+59)*6,f,c.p,a*(.32+rnd(c.seed,j+21)*.63),true);
    }
  }
  // Kaito: all effects are visual cues, not genuine detection. No scene lookup.
  var kaito=[
    function(c){ // 01 - an awakening iris and five synchronising segments.
      var e=c.phase==='prep'?ease(c.t):c.phase==='exit'?1-ease(c.t):1;
      var beat=c.phase==='action'?Math.exp(-Math.pow((c.t-.61)*15,2)):0;
      eyelids(c,c.a,c.r*.42,e,c.a0*.93);
      ticks(c,c.a,c.r*(.81+beat*.055),5,c.a0*(.45+beat*.37),c.phase==='action'?Math.min(1.4,c.t*1.5):e,c.dir);
      if(beat>.04) whisper(c,c.a,c.r*(.9+c.t*.17),c.t,beat*.34,0,false);
    },
    function(c){ // 02 - paired lenses close the borders of a clear cone.
      var p=c.a,x=c.x, L=c.dest ? c.len : c.R*1.8;
      var f=c.phase==='prep'?ease(c.t)*.26:c.phase==='exit'?1:lerp(.26,1,out(c.t));
      var sweep=c.arc*lerp(.68,.19,c.phase==='exit'?1:ease(c.t));
      var v=polar(p,L*f,c.dir),edge=Math.max(7,L*f*Math.sin(sweep));
      var near=polar(p,c.r*.22,c.dir);
      [1,-1].forEach(function(sign){
        var end=polar(v,edge*.60,c.dir+sign*PI/2), q=polar(at(near,end,.55),edge*.14,c.dir+sign*PI/2);
        glowTrace(x,[near,q,end],c.p,c.h,c.a0*.69,1.25);
        arc(x,v,Math.max(3,edge*.61),.61,c.dir+sign*.24,c.dir+sign*1.32,rgba(c.p,c.a0*.65),1.03);
      });
      arc(x,polar(p,c.r*.18,c.dir),c.r*.32,.62,0,T,rgba(c.p,c.a0*.56),1,c.dir);
      arc(x,polar(p,c.r*.55,c.dir),c.r*.27,.62,0,T,rgba(c.h,c.a0*.53),1,c.dir);
    },
    function(c){ // 03 - staggered outgoing echoes plus one return.
      var t=c.phase==='prep'?0:c.phase==='exit'?1:c.t;
      for(var i=0;i<3;i++){
        var f=sat((t-i*.105)/(.57-i*.045));
        whisper(c,c.a,c.r*.24+c.R*f*(.86+i*.055),t,c.a0*(1-f)*(.55-i*.10),0,false);
      }
      if(t>.47){
        var z=sat((t-.47)/.53);
        whisper(c,c.a,lerp(c.R*.98,c.r*.27,ease(z)),t,c.a0*Math.sin(z*PI*.94)*.91,c.dir,c.dest||c.manual);
      }
    },
    function(c){ // 04 - three independent scented filaments along authored waypoints.
      var f=c.phase==='prep'?c.t*.12:c.phase==='exit'?1:lerp(.12,1,out(c.t));
      for(var j=0;j<3;j++){
        var pts=[], wave=c.phase==='exit'?c.t*.32:0;
        for(var i=0;i<=c.samples;i++){
          var t=f*i/c.samples,q=c.path.s(t),off=(j-1)*c.r*.12;
          off+=Math.sin(t*16+c.T*(j===1?-3:2)+j*1.6)*c.r*.085;
          if(t>=wave)pts.push(polar(q,off,q.ang+PI/2));
        }
        glowTrace(c.x,pts,c.p,j===1?c.h:c.s,c.a0*(j===1?.79:.45),j===1?1.2:.82);
      }
      if(f>.84){
        [1,-1].forEach(function(sig){
          var q=c.path.s(f),end=polar(q,c.r*.31,c.dir+.62*sig);
          dash(c.x,q,end,c.p,c.a0*.64,1.1);
        });
      }
    },
    function(c){ // 05 - individual ridges of a fingerprint, then directional emboss.
      var p=c.b, f=c.phase==='prep'?c.t*.18:c.phase==='exit'?1:lerp(.18,1,ease(c.t));
      var x=c.x, r=c.r;
      for(var i=0;i<8;i++){
        var rise=sat(f*1.42-i*.074);
        if(rise<.013)continue;
        var rad=r*(.11+i*.058);
        arc(x,p,rad,.73,PI*.57,PI*.57+T*.84*rise,rgba(i%3===0?c.h:c.p,c.a0*(.53+i*.025)),.9,c.dir+.54);
      }
      if(f>.62){
        var q=polar(p,r*.26*ease((f-.62)/.38),c.dir+PI);
        arc(x,q,r*.50,.73,PI*.72,PI*1.65,rgba(c.s,c.a0*.53),2,c.dir+.54);
      }
      if(c.phase==='exit')particles(c,p,r*.71,c.t,12,c.a0*.73,c.dir+PI,1.2,0);
    },
    function(c){ // 06 - exact line, two ECG spikes travel from the target to Kaito.
      var x=c.x, f=c.phase==='prep'?ease(c.t)*.20:c.phase==='exit'?1:lerp(.20,1,ease(c.t));
      var a=c.a,b=c.b,q=at(a,b,f);
      dash(x,a,q,c.s,c.a0*.60,.85);
      var arrivals=0;
      if(c.phase!=='prep')for(var j=0;j<2;j++){
        var v=c.phase==='action'?sat((c.t-j*.32)/.46):1;
        var w=Math.min(16,c.len*.070)*(1-Math.max(0,v-.82)*2),m=at(b,a,v);
        if(v>.02&&v<.985){
          var points=[polar(m,w,c.dir+PI),polar(m,w*.44,c.dir+PI),polar(m,w*.66,c.dir-PI/2),
            polar(m,w*.31,c.dir+PI/2),polar(m,w*.88,c.dir),polar(m,w*1.65,c.dir)];
          glowTrace(x,points,c.p,c.h,c.a0*.94,1.17);
        }
        if(v>.78&&v<1)arrivals+=Math.sin(sat((v-.78)/.22)*PI);
      }
      eyelids(c,a,c.r*.27,Math.max(.16,1-arrivals*.72),c.a0*.8);
      arc(x,b,c.r*.12,1,0,T,rgba(c.p,c.a0*.71),1);
    },
    function(c){ // 07 - anticipation silhouette, instead of altering a token.
      var x=c.x,t=c.phase==='prep'?c.t*.18:c.phase==='exit'?1:lerp(.18,1,out(c.t));
      var a=c.a,p=polar(a,c.r*.47*t,c.dir),r=c.r,k=c.a0*(.64+.35*Math.sin(t*PI));
      for(var i=0;i<4;i++){
        var th=c.dir-.84+i*.53;
        arc(x,a,r*(.73+t*.14),.92,th-.16*(1-t),th+.23*(1-t)+.095,rgba(i%2?c.p:c.h,k),1.46);
      }
      var hat=point(p.x,p.y-r*.44),hips=point(a.x+(p.x-a.x)*.36,a.y+r*.07);
      line(x,[polar(hat,r*.105,.35),point(hat.x+5,hat.y+4),point(p.x+r*.26,p.y-r*.15),point(hips.x+r*.16,hips.y+r*.35),
        point(hips.x-r*.11,hips.y+r*.35),point(p.x-r*.18,p.y-r*.09),point(hat.x-4,hat.y+3)],
        rgba(c.h,k*.59),1.05,true,rgba(c.s,k*.25));
      arc(x,hat,r*.11,.87,0,T,rgba(c.p,k*.66),1.05);
    },
    function(c){ // 08 - six independent blind sectors with no target echoes.
      var x=c.x,r=c.r,t=c.phase==='prep'?c.t*.12:c.phase==='exit'?1:lerp(.12,1,c.t);
      for(var i=0;i<6;i++){
        var th=i*T/6+c.dir, f=sat(t*1.46-(i%2)*.35-(i%3)*.067);
        var p=polar(c.a,r*.78,th), a=c.a0*ease(f);
        if(c.phase!=='exit'){
          eyelids(c,p,r*.135,Math.max(.04,Math.sin(Math.max(.15,f)*PI*.84)),a*.80);
          arc(x,c.a,r*(.82+f*.43),1,th-.40,th-.40+f*.80,rgba(c.p,a*.63),1.1);
          arc(x,c.a,r*(.88+f*.43),1,th-.23,th+.08,rgba(c.s,a*.58),2.4);
        }else dot(x,polar(c.a,lerp(r*.79,r*.44,c.t),th),Math.max(.55,2.4*(1-c.t)),rgba(c.h,c.a0*.76));
      }
    },
    function(c){ // 09 - layered desynchronisation; deliberately no full-screen flash.
      var x=c.x,p=c.a,r=c.r,t=c.T;
      if(c.phase==='exit'){
        var a=polar(p,r*.60*(1-c.t),c.dir+PI), b=polar(p,r*.60*(1-c.t),c.dir);
        var pts=[];for(var i=0;i<9;i++){var q=at(a,b,i/8);q.y+=Math.sin(i*3.8+t*13)*r*.045*(1-c.t);pts.push(q);}
        glowTrace(x,pts,c.p,c.h,c.a0*.81,.9);return;
      }
      for(var j=0;j<5;j++){
        var th=j*T/5+t*(j%2?-1.9:2.6),rad=r*(.68+Math.sin(t*13+j*3)*.11);
        arc(x,p,rad,1,th-.23,th+.24,rgba(j%2?c.h:c.p,c.a0*.68),1.41);
        dash(x,polar(p,rad*.91,th),polar(p,r*.16,th+Math.sin(t*8+j)*1.38),c.s,c.a0*.55,.7);
      }
      eyelids(c,point(p.x+Math.sin(t*14)*r*.14,p.y+Math.cos(t*9)*r*.12),r*.35,.79,c.a0*.79);
      eyelids(c,point(p.x-Math.sin(t*11)*r*.16,p.y-Math.cos(t*7)*r*.13),r*.49,.65,c.a0*.55);
    },
    function(c){ // 10 - three courier motifs orbit a single moving axis.
      var f=c.phase==='prep'?0:c.phase==='exit'?1:sat(c.t/.85),x=c.x;
      if(f<.99){
        for(var j=0;j<3;j++){
          var pts=[], q0=null;
          for(var k=0;k<=c.samples;k++){
            var v=Math.max(0,f-k*.17/c.samples),q=c.path.s(v),angle=v*13+j*T/3;
            q=polar(q,Math.sin(angle)*c.r*.27,q.ang+PI/2);pts.push(q);
            if(k===0)q0=q;
          }
          glowTrace(x,pts,c.p,j===1?c.h:c.p,c.a0*.79,1.05);
          if(j===0)eyelids(c,q0,c.r*.105,.86,c.a0*.79);
          if(j===1)arc(x,q0,c.r*.083,.72,.1,PI*1.35,rgba(c.h,c.a0*.81),1.2);
          if(j===2)diamond(x,q0,c.r*.10,PI/2,c.h,c.a0*.91,true);
        }
      }
      if(f>.83||c.phase==='prep'){
        var open=c.phase==='exit'?1-ease(c.t):c.phase==='prep'?ease(c.t)*.55:ease(sat((f-.83)/.17));
        eyelids(c,c.a,c.r*.29,open,c.a0*.87);eyelids(c,c.b,c.r*.29,open,c.a0*.87);
      }
    },
    function(c){ // 11 - chaotic incoming waves; a straight quiet outgoing signal.
      var x=c.x,p=c.a,r=c.r,v=c.dir, f=c.phase==='prep'?c.t*.16:c.phase==='exit'?1:lerp(.16,1,c.t);
      if(c.phase!=='exit')for(var j=0;j<4;j++){
        var pts=[];
        for(var i=0;i<=c.samples;i++){
          var u=i/c.samples, q=polar(p,r*(-1.29+u*1.26),v);
          pts.push(polar(q,Math.sin(u*12.6+c.T*7+j*1.7)*r*.13*(1-u),v+PI/2));
        }
        glowTrace(x,pts,c.p,j%2?c.h:c.s,c.a0*(.20+f*.31),.7);
      }
      eyelids(c,p,r*.26,.67,c.a0*.86);
      if(f>.23)glowTrace(x,[polar(p,r*.20,v),polar(p,r*(.28+ease(f)*1.02),v)],c.p,c.h,c.a0*.92,1.13);
    },
    function(c){ // 12 - extinguishes the depicted instance; actual pin removal is elsewhere.
      var x=c.x,r=c.r,f=c.phase==='prep'?c.t*.10:c.phase==='exit'?lerp(.8,1,c.t):lerp(.1,.8,c.t);
      for(var i=0;i<5;i++){
        var th=c.dir+i*T/5, a=sat((1-f-i*.097)*2.23);
        if(a>.01)arc(x,c.a,r*.85,1,th-.27*a,th+.27*a,rgba(c.p,c.a0*a),1.45);
      }
      if(f>.39)whisper(c,c.a,lerp(r*.87,r*.16,ease(sat((f-.39)/.61))),f,c.a0*.63,0,false);
      eyelids(c,c.a,r*.40,Math.max(.035,1-ease(f)),c.a0*.88);
    }
  ];
  var fogo=[
    function(c){ // 01 - brilliant leading drop, exact arrival, backward sparks.
      var x=c.x,p=c.a,f=c.phase==='prep'?0:c.phase==='exit'?1:out(c.t);
      if(c.phase==='prep'){
        var s=ease(c.t);
        halo(x,p,c.r*(.29+s*.14),c.p,c.a0*.45);
        diamond(x,p,2+s*c.r*.13,c.dir,c.h,c.a0*.90,true);return;
      }
      if(c.phase==='action'){
        var q=c.path.s(f), w=Math.min(14,c.r*.22), n=c.samples, upper=[],lower=[];
        for(var i=0;i<=n;i++){
          var u=i/n, prev=c.path.s(Math.max(0,f-u*.29));
          var d=w*(1-u)*(.48+.27*Math.sin(i*1.21+c.T*18));
          upper.push(polar(prev,d,prev.ang+PI/2));lower.push(polar(prev,d*.65,prev.ang-PI/2));
        }
        var tail=c.path.s(Math.max(0,f-.31));
        var gr=x.createLinearGradient(tail.x,tail.y,q.x+Math.cos(q.ang),q.y+Math.sin(q.ang));
        gr.addColorStop(0,rgba(c.s,0));gr.addColorStop(.59,rgba(c.s,c.a0*.59));
        gr.addColorStop(.84,rgba(c.p,c.a0*.89));gr.addColorStop(1,rgba(c.h,c.a0*.98));
        line(x,upper.concat(lower.reverse()),null,0,true,gr);
        var tip=polar(q,w*.54,q.ang);
        halo(x,q,w*2.2,c.p,c.a0*.39);
        line(x,[tip,polar(q,w*.49,q.ang+PI/2),polar(q,w*.72,q.ang+PI),polar(q,w*.49,q.ang-PI/2)],
          rgba(c.h,c.a0*.98),.7,true,rgba(c.h,c.a0*.79));
      }else{
        var a=c.a0,r=c.r*(.19+.66*out(c.t)),ang=c.dir+PI;
        arc(x,c.b,r,.60,ang-1.02,ang+1.02,rgba(c.p,a*.85),2.7);
        arc(x,c.b,r*.91,.60,ang-.76,ang+.76,rgba(c.h,a*.72),.92);
        halo(x,c.b,c.r*.65,c.p,a*.30);
        shards(c,c.b,c.r*1.30,c.t,ang,a*.82);
        for(var j=0;j<3;j++){
          var p0=point(c.b.x+(j-1)*c.r*.17*(1+c.t),c.b.y-c.t*c.r*(.43+j*.15));
          dash(x,point(p0.x-(j-1)*3,p0.y+7),p0,c.h,a*.84,1.6);
        }
      }
    },
    function(c){ // 02 - fist silhouette and impact fan; never a travelling sphere.
      var x=c.x,r=c.r,o=c.a,n=c.dir,L=Math.min(c.dest?c.len:r*.72,r*1.16);
      var m=c.phase==='prep'?.10*ease(c.t):c.phase==='exit'?1:.16+.84*out(c.t);
      var p=polar(o,r*.19+L*m,n);
      if(c.phase!=='exit'){
        x.save();x.translate(p.x,p.y);x.rotate(n);
        var nodes=[point(-r*.24,-r*.14),point(-r*.03,-r*.28),point(r*.14,-r*.25),point(r*.27,-r*.13),
          point(r*.25,r*.11),point(r*.14,r*.26),point(-r*.13,r*.22),point(-r*.29,r*.10)];
        line(x,nodes,rgba(c.p,c.a0*.91),1.65,true,rgba(c.s,c.a0*.69));
        for(var i=0;i<3;i++){
          var y=r*(i-1)*.127;
          dash(x,point(-r*.08,y*.9),point(r*.22,y),c.h,c.a0*.74,1.22);
        }
        x.restore();
        halo(x,p,r*.43,c.p,c.a0*.30);
      }else{
        for(var j=0;j<5;j++){
          var v=n+(j-2)*.21,d=r*(.23+.72*out(c.t)), a=polar(p,d*.24,v),b=polar(p,d,v);
          glowTrace(x,[a,polar(at(a,b,.56),r*.070,v+PI/2),b],c.p,c.h,c.a0*.71,2.27);
        }
        particles(c,p,r*1.15,c.t,16,c.a0,n,1.22,.41);
      }
    },
    function(c){ // 03 - ankle-height sweep ending in tangential flame and debris.
      var x=c.x,r=c.r,n=c.dir,p=point(c.a.x,c.a.y+r*.24);
      var f=c.phase==='prep'?ease(c.t)*.13:c.phase==='exit'?1:lerp(.13,1,out(c.t));
      var begin=n-1.65,end=begin+f*2.15;
      arc(x,p,r*.94,.46,begin,end,rgba(c.s,c.a0*.55),6.3);
      arc(x,p,r*.99,.46,begin,end,rgba(c.p,c.a0*.92),2.36);
      arc(x,p,r*.94,.46,begin+f*.47,end,rgba(c.h,c.a0*.87),1.35);
      var q=polar(p,r*.93,end,.46);
      if(f>.64){
        flame(c,q,r*(.38+.34*f),r*.19,r*.25*Math.cos(end+PI/2),c.T,c.a0*.82);
        halo(x,q,r*.39,c.p,c.a0*.30);
      }
      if(c.phase==='exit')particles(c,q,r*.91,c.t,12,c.a0,end+PI/2,.76,.34);
    },
    function(c){ // 04 - central tongue first, side tongues curl inward.
      var x=c.x,o=c.a,r=c.r,L=c.dest?c.len:c.R*1.6;
      var f=c.phase==='prep'?.18*ease(c.t):c.phase==='exit'?1:lerp(.18,1,out(c.t)),spread=c.arc*.79;
      [0,1,-1].forEach(function(sign){
        var a=c.a0*(sign?.68:.93),l=L*f*(sign?.78:1),up=[],down=[],tip;
        for(var i=0;i<=c.samples;i++){
          var u=i/c.samples, roll=(c.phase==='exit'?c.t:0),
            v=c.dir+sign*spread*ease(u)*(1-roll*.42)+Math.sin(u*9-c.T*11+sign)*.095*u;
          var q=polar(o,l*u,v),d=r*(u*.19+.016)*Math.sin(PI*clamp(u,.09,.97))*1.4;
          up.push(polar(q,d,v+PI/2));down.push(polar(q,d*.74,v-PI/2));
          if(i===c.samples)tip=q;
        }
        var gr=x.createLinearGradient(o.x,o.y,tip.x+Math.cos(c.dir),tip.y+Math.sin(c.dir));
        gr.addColorStop(0,rgba(c.h,a));gr.addColorStop(.44,rgba(c.p,a*.87));gr.addColorStop(1,rgba(c.s,a*.11));
        line(x,up.concat(down.reverse()),rgba(c.p,a*.57),.8,true,gr);
      });
      halo(x,o,r*.48,c.p,c.a0*.27);
    },
    function(c){ // 05 - two counter-phase ribbons anchored to both endpoints.
      var x=c.x,r=c.r,grow=c.phase==='prep'?ease(c.t)*.30:c.phase==='exit'?1:Math.min(1,.30+c.t*3.3);
      var cut=c.phase==='exit'?ease(c.t):0;
      [1,-1].forEach(function(sig){
        var pts=[];
        for(var i=0;i<=c.samples*2;i++){
          var u=lerp(cut,grow,i/(c.samples*2));
          if(cut>grow)continue;
          var q=c.path.s(u),a=Math.sin(u*16.8-c.T*17+sig*PI*.50)*r*.15*Math.sin(u*PI);
          pts.push(polar(q,a,q.ang+PI/2));
        }
        glowTrace(x,pts,c.p,sig>0?c.h:c.p,c.a0*(sig>0?.90:.68),sig>0?2.2:1.43);
      });
      if(grow>.71){
        var p=c.path.s(grow);
        flame(c,p,r*.33,r*.15,r*.18*Math.cos(c.dir),c.T,c.a0*.78);
        particles(c,p,r*.27,(c.T*2)%1,6,c.a0*.60,c.dir,1.55,0);
      }
    },
    function(c){ // 06 - fractures at target, vertical stem, blossoming crown.
      var x=c.x,r=c.r,p=c.b,f=c.phase==='prep'?0:c.phase==='exit'?1:out(c.t);
      for(var i=0;i<6;i++){
        var th=i*T/6+rnd(c.seed,i+49)*.35,a=polar(p,r*(.31+f*.30),th,.51),
          q=polar(p,r*.19,th+.14,.55);
        glowTrace(x,[a,q,p],c.s,c.p,c.a0*(.91-f*.45),1.06);
      }
      if(c.phase!=='prep'){
        var height=r*(.70+f*.86), top=point(p.x,p.y-height*.76);
        halo(x,top,r*.54,c.p,c.a0*.39);
        flame(c,p,height,r*(.29+.18*f),r*.10,c.T,c.a0*.89);
        for(var j=0;j<5;j++){
          var side=j-2,q=point(top.x+side*r*.15*f,top.y+Math.abs(side)*r*.05);
          flame(c,q,height*(.16+f*.14),r*.18,side*r*.19,c.T+j*.63,c.a0*.80);
        }
        if(c.phase==='exit')particles(c,p,r*.65,c.t,13,c.a0*.39,PI,2.0,.59);
      }
    },
    function(c){ // 07 - irregular expanding front; center stays legible.
      var x=c.x,p=c.a,r=c.R;
      if(c.phase==='prep'){
        for(var k=0;k<c.count;k++){
          var q=polar(p,lerp(r*.8,r*.19,ease(c.t))*(.51+rnd(c.seed,k+61)*.48),k*T/c.count);
          dash(x,polar(q,7,k*T/c.count),q,c.p,c.a0*.68,1.16);
        }return;
      }
      var u=c.phase==='exit'?1:out(c.t),d=r*(.18+.82*u),pts=[];
      for(var i=0;i<24;i++){
        var th=i*T/24, l=d*(.92+rnd(c.seed,i+22)*.14);
        pts.push(polar(p,l,th,.77));
      }
      line(x,pts,rgba(c.s,c.a0*.43),6.7,true,null);
      line(x,pts,rgba(c.p,c.a0*.86),2.15,true,null);
      if(c.phase==='exit'){
        shards(c,p,r*1.2,c.t,PI,c.a0*.81);
        particles(c,p,r*1.18,c.t,15,c.a0*.78,0,T,.31);
        for(var j=0;j<7;j++)halo(x,polar(p,d*.84,j*T/7,.75),r*.20,c.s,c.a0*.12);
      }
    },
    function(c){ // 08 - a fuse ignites successive individual uprights.
      var x=c.x,r=c.r, f=c.phase==='prep'?ease(c.t)*.18:c.phase==='exit'?1:lerp(.18,1,out(c.t*.88));
      var n=clamp(Math.ceil(c.len/22),4,c.quality==='high'?27:c.quality==='low'?10:19), pts=[];
      for(var j=0;j<=n;j++){
        var v=j/n,q=c.path.s(v);
        if(v<=f+.027)pts.push(q);
        var active=c.phase==='exit'?1-sat(c.t*1.42-v*.40):ease(sat((f-v)*4.0+.07));
        if(active>.015){
          var h=r*(.40+rnd(c.seed,j+11)*.80)*active*(.82+.17*Math.sin(c.T*17+j*3.1)),
            wide=Math.max(4,Math.min(r*.31,c.len/n*.61));
          flame(c,q,h,wide,(rnd(c.seed,j+349)-.5)*wide*.87,c.T+j*.72,c.a0*.89);
          if(j%3===0)halo(x,q,r*.33,c.p,active*c.a0*.32);
        }
      }
      if(pts.length>1)glowTrace(x,pts,c.p,c.h,c.a0*.62,1.32);
      if(c.phase==='exit')for(var k=0;k<Math.min(n,c.count);k++){
        var p0=c.path.s(k/Math.max(1,n-1));
        dot(x,point(p0.x+rnd(c.seed,k+310)*c.t*15,p0.y-c.t*(13+19*rnd(c.seed,k+21))),1.33,rgba(c.p,c.a0*.73));
      }
    },
    function(c){ // 09 - accelerating phantom body and fading footprints: no token mutation.
      var x=c.x,t=c.phase==='prep'?0:c.phase==='exit'?1:c.t*c.t,r=c.r,q=c.path.s(t);
      if(c.phase==='prep')arc(x,c.a,r*.32,.42,0,T,rgba(c.h,c.a0*.70),1.35);
      for(var i=0;i<10;i++){
        var step=(i+1)/12;
        if(step>t)continue;
        var age=c.phase==='exit'?sat(c.t+(1-step)*.53):sat((t-step)*.93);
        if(age>=.99)continue;
        var p=polar(c.path.s(step),(i%2?1:-1)*r*.10,c.dir+PI/2);
        x.beginPath();x.ellipse(p.x,p.y,r*.092,r*.041,c.dir,i%2?.10:.02,T);
        x.fillStyle=rgba(c.p,c.a0*(1-age)*.82);x.fill();
      }
      if(c.phase!=='prep'){
        var head=point(q.x+r*.08*Math.cos(c.dir),q.y-r*.48),base=point(q.x,q.y+r*.18);
        var aa=polar(base,r*.30,c.dir+PI),bb=polar(base,r*.26,c.dir);
        line(x,[head,point(head.x+r*.13,head.y+r*.19),point(bb.x,bb.y-r*.07),bb,aa,
          point(aa.x,aa.y-r*.16),point(head.x-r*.13,head.y+r*.13)],
          rgba(c.p,c.a0*.88),1.3,true,rgba(c.s,c.a0*.42));
        arc(x,head,r*.103,1,0,T,rgba(c.h,c.a0*.69),1.22);
        flame(c,aa,r*.51,r*.19,-Math.cos(c.dir)*r*.23,c.T,c.a0*.72);
      }
    },
    function(c){ // 10 - short mantle flames at the edges, portrait stays clear.
      var x=c.x,r=c.r,p=c.a;
      var progress=c.phase==='prep'?ease(c.t):c.phase==='exit'?1-ease(c.t):1;
      [-1,1].forEach(function(side){
        for(var j=0;j<3;j++){
          var q=point(p.x+side*r*(.62+j*.12),p.y+r*(.51-j*.21)),beat=.67+.31*Math.sin(c.T*9+j*2+side*2);
          flame(c,q,r*(.32+.21*beat)*progress,r*.17,-side*r*.16,c.T+j*.71,c.a0*.82);
        }
      });
      var crest=(.5+.5*Math.sin(c.T*7.1));
      if(crest>.65){
        var pts=[point(p.x-r*.69,p.y-r*.35),point(p.x-r*.39,p.y-r*.67),point(p.x,p.y-r*.78),
          point(p.x+r*.39,p.y-r*.67),point(p.x+r*.69,p.y-r*.35)];
        glowTrace(x,pts,c.p,c.h,c.a0*(crest-.64)*1.7,1.27);
      }
      arc(x,p,r*.74,.48,.39,2.75,rgba(c.p,c.a0*.38),1.23);
    },
    function(c){ // 11 - two opposing border fronts, then breathable islands.
      var x=c.x,p=c.a,r=c.R,f=c.phase==='prep'?c.t*.27:c.phase==='exit'?1:lerp(.27,1,ease(c.t));
      for(var h=0;h<2;h++){
        var g=h*PI+c.dir;
        var end=g+PI*f, a=c.a0;
        arc(x,p,r,.76,g,end,rgba(c.phase==='exit'?c.s:c.p,a*.72),2.85);
        arc(x,p,r*.98,.76,g+.04,end-.04,rgba(c.phase==='exit'?c.p:c.h,a*.59),1.03);
        if(c.phase!=='exit')flame(c,polar(p,r,end,.76),c.r*.49,c.r*.20,0,c.T+h,a*.88);
      }
      for(var j=0;j<Math.min(c.count,9);j++){
        var q=polar(p,r*(.56+rnd(c.seed,j+62)*.26),j*T/9,.71);
        var beat=.27+.23*Math.sin(c.T*7+j*2.96);
        dot(x,q,1.35,rgba(c.s,c.a0*.57));
        if(c.phase!=='exit')flame(c,q,c.r*beat,c.r*.13,c.r*.07,c.T+j,c.a0*.76);
      }
    },
    function(c){ // 12 - staggered diagonal drops, every impact has its own ring.
      var x=c.x,n=c.quality==='low'?5:c.quality==='high'?10:8,r=c.R,u=c.phase==='prep'?0:c.phase==='exit'?1:c.t;
      for(var i=0;i<n;i++){
        var th=rnd(c.seed,i+150)*T,radius=r*(.11+.83*Math.sqrt(rnd(c.seed,i+91)));
        var p=polar(c.a,radius,th),lag=.03+rnd(c.seed,i+55)*.56;
        var step=(u-lag)/.28;
        if(step<0||c.phase==='prep'){
          arc(x,p,Math.max(3,c.r*.097),.67,0,T,rgba(c.s,c.a0*.66),1.1);
        }else if(step<1&&c.phase!=='exit'){
          var side=(rnd(c.seed,i+65)-.5)*c.r;
          var q=point(p.x+side*(1-step),p.y-(1-step)*(c.r*.86+rnd(c.seed,i+155)*c.r*.69));
          glowTrace(x,[point(q.x+side*.17,q.y-c.r*.28),q],c.p,c.h,c.a0*.81,2.35);
          halo(x,q,c.r*.21,c.p,c.a0*.58);
        }else{
          var fade=c.phase==='exit'?1-sat(c.t+(1-lag)*.62):1-sat((step-1)*.42);
          var d=c.r*(.058+.24*(1-fade));
          if(fade>.016){
            arc(x,p,d,.59,0,T,rgba(c.p,c.a0*fade*.81),1.47);
            if(c.quality!=='low')halo(x,p,c.r*.22,c.p,c.a0*fade*.29);
            dot(x,p,1.45,rgba(c.h,c.a0*fade*.70));
          }
        }
      }
    }
  ];
  function fallback(c){
    // A calm fixed sign uses authored anchors. Never follows a live time curve.
    var x=c.x,v=c.recipe.form,p=v==='FOCO'?c.b:c.a, n=c.index;
    var r=c.r*(.22+(n%4)*.052),a=c.a0*.82;
    if(['TIRO','ELO','MURO','TRILHA','PASSO'].indexOf(v)>=0&&c.dest){
      glowTrace(x,c.points,c.p,c.h,a,.91);
      if(c.family===0)eyelids(c,c.b,r,.72,a*.80);
      else diamond(x,c.b,r*.46,c.dir,c.h,a*.88,true);
    }else if(v==='CONE'){
      var reach=c.dest?c.len:c.R*1.6;
      var one=polar(p,reach,c.dir-c.arc*.49),two=polar(p,reach,c.dir+c.arc*.49);
      line(x,[one,p,two],rgba(c.p,a),1.1);
      arc(x,p,reach,1,c.dir-c.arc*.49,c.dir+c.arc*.49,rgba(c.p,a*.65),1.05);
    }else if(v==='ZONA'||v==='CHUVA'||v==='PULSO'){
      arc(x,p,c.R,.79,0,T,rgba(c.p,a*.68),1.36);
      arc(x,p,c.R*.83,.79,0,T,rgba(c.s,a*.53),.83);
      if(v==='CHUVA')for(var i=0;i<6;i++)diamond(x,polar(p,c.R*(.45+.12*(i%3)),i*T/6),3.18,PI/2,c.h,a*.69,false);
    }else if(c.family===0){
      eyelids(c,p,r,.85,a);ticks(c,p,r*1.42,3+n%4,a*.65,1,c.dir);
    }else{
      arc(x,p,r*1.66,.66,0,T,rgba(c.p,a*.65),1.18);
      for(var j=0;j<3;j++)diamond(x,polar(p,r*1.53,j*T/3+c.dir,.66),3.65,c.dir,c.h,a*.88,true);
    }
  }
  function draw(ctx,recipe,frame){
    if(!ctx||!recipe||!frame||typeof recipe.id!=='string')return false;
    var hit=/^(P001|P065)\.(0[1-9]|1[012])$/i.exec(recipe.id);
    if(!hit)return false;
    var raw=Array.isArray(frame.points)?frame.points:[];
    var pts=raw.filter(function(p){return p&&Number.isFinite(p.x)&&Number.isFinite(p.y);});
    if(!pts.length)return true;
    var e=hit[1].toUpperCase()==='P001'?0:1, i=Number(hit[2])-1;
    var j=pts.length-1, a=pts[0], b=pts[j],len=Math.hypot(b.x-a.x,b.y-a.y),r=Number.isFinite(frame.radius)?clamp(frame.radius,4,2400):70;
    var size=clamp(r,16,105);
    var dir=Number.isFinite(frame.angle)?frame.angle:0;
    if(len>.01&&recipe.form!=='CONE')dir=Math.atan2(b.y-a.y,b.x-a.x);
    var tint=Array.isArray(frame.colors)?frame.colors:[];
    var f={recipe:recipe,x:ctx,index:i,family:e,a:a,b:b,points:pts,dest:j>0&&len>.01,
      manual:frame.directional===true,r:size,R:r,len:len,path:route(pts),dir:dir,
      arc:Number.isFinite(frame.arc)?clamp(frame.arc*.5,.10,PI*.88):.42,
      t:Number.isFinite(frame.t)?sat(frame.t):0,T:Number.isFinite(frame.elapsed)?frame.elapsed/1000:0,
      seed:Number.isFinite(frame.seed)?frame.seed:0,phase:frame.phase||'action',
      a0:Number.isFinite(frame.alpha)?sat(frame.alpha):1,quality:frame.quality||'normal',
      count:frame.quality==='low'?8:frame.quality==='high'?25:15,samples:frame.quality==='low'?9:frame.quality==='high'?20:14,
      p:color(tint[0],e?'#ff8c26':'#8ceaff'),s:color(tint[1],e?'#bc2917':'#286da4'),h:color(tint[2],e?'#fff3ac':'#f0ffff')};
    if(!frame.reduced&&!frame.persistent){
      // Envelope final separado da coreografia: não deixa uma marca acesa
      // no último quadro da saída, mesmo se o chamador usa alpha constante.
      if(f.phase==='exit')f.a0*=1-ease(f.t);
      else if(f.phase==='prep')f.a0*=.23+.77*ease(f.t);
    }
    ctx.save();
    try{
      ctx.lineJoin='round';ctx.lineCap='round';
      if(frame.reduced||frame.persistent)fallback(f);
      else (e?fogo:kaito)[i](f);
    }finally{ctx.restore();}
    return true;
  }
  g.FrontiersVfxDirigidos=Object.freeze({draw:draw});
})(typeof window==='object'?window:globalThis);
