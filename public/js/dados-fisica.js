/* Physics controls appearance only. The authoritative outcome was already supplied
 * by the server. Physical poses are precomputed and a solid's rigid symmetry
 * maps the naturally uppermost face to that outcome before any frame is drawn. */
(function(global){
'use strict';
var C=global.CANNON, G=global.FrontiersDados3D;
if(!C||!G)return;
var W=7.6,H=5,DT=1/120,MAX_FRAMES=510,LIMIT=64, FATOR_MASSA=.92;
var sym=Object.create(null);
var perfis={
  resina:{massa:1,atrito:.49,rebote:.32,giro:.38},
  madeira:{massa:.62,atrito:.67,rebote:.26,giro:.44},
  vidro:{massa:1.68,atrito:.29,rebote:.40,giro:.32},
  pedra:{massa:1.89,atrito:.57,rebote:.18,giro:.49},
  ferro:{massa:3.28,atrito:.46,rebote:.15,giro:.45},
  cobre:{massa:3.56,atrito:.42,rebote:.12,giro:.43}
};
function perfil(id){
  if(id==='zap')return 'resina';
  if(id==='madeira-rustica')return 'madeira';
  if(id==='pedra-granito')return 'pedra';
  if(id==='ferro-forjado')return 'ferro';
  if(id==='cobre-envelhecido')return 'cobre';
  if(/^(vidro|cristal|esmeralda-translucida|ambar-transparente|transparente)/.test(id||''))return 'vidro';
  return 'resina';
}
function mul(a,b){return G.multiplicarMatriz(a,b);}
function transpose(a){return a[0].map(function(_,i){return [a[0][i],a[1][i],a[2][i]];});}
function mat(q){
 var x=q.x,y=q.y,z=q.z,w=q.w;
 return [[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],
 [2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],
 [2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]];
}
function symmetry(sides, from, to){
 var key=[sides,from,to].join(':'); if(sym[key])return sym[key];
 var geo=G.geometria(sides), face=geo.faces.find(function(f){return f.valor===from;});
 var src=G.orientacaoAlvo(sides,from), dst=G.orientacaoAlvo(sides,to);
 for(var i=0;i<face.verts.length;i++){
   var r=mul(transpose(src),mul(G.matrizEuler(0,0,i*2*Math.PI/face.verts.length),dst));
   if(geo.vertices.every(function(v){var p=G.aplicarMatriz(r,v);return geo.vertices.some(function(g){
     return Math.hypot(p[0]-g[0],p[1]-g[1],p[2]-g[2])<1e-5;
   });}))return (sym[key]=r);
 }
 return null;
}
function plane(world,x,y,z,ax,ay,angle,mat){
 var b=new C.Body({mass:0,material:mat});b.addShape(new C.Plane());b.position.set(x,y,z);
 b.quaternion.setFromAxisAngle(new C.Vec3(ax,ay,0),angle);b.feltro=angle===0;world.addBody(b);
}
function top(geo,m){
 var sense=geo.sides===4?-1:1;
 return geo.faces.reduce(function(a,b){return sense*dotZ(m,b.normal)>sense*dotZ(m,a.normal)?b:a;});
}
function dotZ(m,v){return m[2][0]*v[0]+m[2][1]*v[1]+m[2][2]*v[2];}
function limite(v,a,b){return Math.max(a,Math.min(b,v));}
function moldura(w,h){
 var pad=Math.min(16,Math.max(7,Math.min(w,h)*.045));
 var scale=Math.max(.001,Math.min(Math.max(1,w-2*pad)/W,Math.max(1,h-2*pad)/H));
 return {x:(w-W*scale)/2,y:(h-H*scale)/2,w:W*scale,h:H*scale,scale:scale};
}
function gestoSeguro(g){
 if(!g||![g.x,g.y,g.vx,g.vy,g.impulso].every(Number.isFinite))return null;
 var len=Math.hypot(g.vx,g.vy);
 if(len<.001)return null;
 var q=Array.isArray(g.q)&&g.q.length===4&&g.q.every(Number.isFinite)?g.q:null;
 var qn=q?Math.hypot.apply(null,q):0;
 return {x:limite(g.x,0,1),y:limite(g.y,0,1),vx:g.vx/len,vy:g.vy/len,impulso:limite(g.impulso,.1,1),q:qn>.1?q.map(function(v){return v/qn;}):null};
}
function raioFisico(n){return Math.min(n===1?.60:.53,1.56/Math.sqrt(Math.max(1,n)));}
function simularLancamento(id,corpos,gesto){
 var n=corpos.length;
 if(!n||n>LIMIT||!corpos.every(function(c){return c&&c.sides;}))return null;
 var seed=2166136261;
 for(var si=0;si<id.length;si++)seed=Math.imul(seed^id.charCodeAt(si),16777619);
 function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
 var r=raioFisico(n);
 var world=new C.World();world.gravity.set(0,0,-17.8);world.allowSleep=true;
 world.broadphase=new C.SAPBroadphase(world); world.broadphase.useBoundingBoxes=true;
 world.solver.iterations=n>40?6:n>18?8:11;world.solver.tolerance=n>18?.0012:.0007;
 var table=new C.Material('felt'), bumper=new C.Material('bumper'), mats={};
 var kinds=Object.keys(perfis);
 kinds.forEach(function(k){
   mats[k]=new C.Material(k);
   var f=perfis[k];
   world.addContactMaterial(new C.ContactMaterial(table,mats[k],{
     friction:f.atrito*.94,restitution:Math.min(.64,f.rebote+0.285)
   }));
   // The side rail returns more momentum than felt but is less grabby.
   world.addContactMaterial(new C.ContactMaterial(bumper,mats[k],{
     friction:.25+f.atrito*.22,restitution:limite(0.49+f.rebote*.43,.43,.74)
   }));
 });
 kinds.forEach(function(a,i){kinds.slice(i).forEach(function(b){
   world.addContactMaterial(new C.ContactMaterial(mats[a],mats[b],{
     friction:Math.sqrt(perfis[a].atrito*perfis[b].atrito)*.65,
     restitution:Math.min(perfis[a].rebote,perfis[b].rebote)
   }));
 });});
 plane(world,0,0,0,1,0,0,table);
 plane(world,0,0,0,0,1,Math.PI/2,bumper);
 plane(world,W,0,0,0,1,-Math.PI/2,bumper);
 plane(world,0,0,0,1,0,-Math.PI/2,bumper);
 plane(world,0,H,0,1,0,Math.PI/2,bumper);
 // Allow a shallow diagonal off either side; the seed is shared between viewers.
 var rows=Math.ceil(Math.sqrt(n)), contatos=[], frameAtual=0;
 var direction=rnd()<.5?1:-1, bias=(rnd()-.5)*1.35;
 var margin=r+.075, columns=Math.ceil(n/rows);
 var spots=null;
 if(gesto){
   var cols=Math.min(n,Math.ceil(Math.sqrt(n*W/H))), nr=Math.ceil(n/cols), gap=r*2.10;
   var sx=(cols-1)*gap/2, sy=(nr-1)*gap/2;
   var ox=limite(gesto.x*W,margin+sx,W-margin-sx), oy=limite((1-gesto.y)*H,margin+sy,H-margin-sy);
   spots=Array.from({length:n},function(_,i){return [(i%cols-(cols-1)/2)*gap,(Math.floor(i/cols)-(nr-1)/2)*gap];});
   spots.sort(function(a,b){return Math.hypot(a[0],a[1])-Math.hypot(b[0],b[1]);});
   spots=spots.map(function(a){return [ox+a[0],oy+a[1]];});
 }
 var items=corpos.map(function(c,i){
   var geo=G.geometria(c.sides);
   var v=geo.vertices.map(function(p){return new C.Vec3(p[0]*r,p[1]*r,p[2]*r);});
   var f=geo.faces.map(function(face){return face.verts.map(function(p){
     return geo.vertices.findIndex(function(q){return Math.hypot(q[0]-p[0],q[1]-p[1],q[2]-p[2])<1e-8;});
   });});
   var material=perfil(c.coberto?'frontiers':c.skinId), f0=perfis[material];
   var b=new C.Body({mass:f0.massa*FATOR_MASSA,material:mats[material],linearDamping:0.18,angularDamping:f0.giro*.90,
     allowSleep:true,sleepSpeedLimit:.16,sleepTimeLimit:.35});
   b.addShape(new C.ConvexPolyhedron(v,f));
   var column=Math.floor(i/rows), row=i%rows;
   var fromEdge=margin+column*Math.min(r*2.08, (W/2-margin)/Math.max(1,columns-1));
   var lane=(row+.5)*H/rows;
   var jitter=(rnd()-.5)*Math.min(.40,Math.max(0,H/rows-2*r-.04));
   var energy=.86+rnd()*.96;
   b.position.set(direction===1?fromEdge:W-fromEdge,lane+jitter,r+.44+rnd()*.62);
   b.velocity.set(direction*(4.22+energy*2.83),(rnd()-.5)*4.3+bias+(H/2-lane)*.31,.24+rnd()*1.32);
   b.quaternion.setFromEuler(rnd()*6.2,rnd()*6.2,rnd()*6.2);
   b.angularVelocity.set((rnd()-.5)*22,direction*(5.0+rnd()*13.5),(rnd()-.5)*17);
   if(gesto){
     var sp=spots[i], speed=(3.28+gesto.impulso*8.36)*(.92+rnd()*.15), lateral=(rnd()-.5)*1.20;
     var ux=gesto.vx, uy=-gesto.vy;
     if(n===1&&gesto.q)b.quaternion.set(gesto.q[0],gesto.q[1],gesto.q[2],gesto.q[3]);
     b.position.set(sp[0],sp[1],r+.14+gesto.impulso*.28+rnd()*.18);
     b.velocity.set(ux*speed-uy*lateral,uy*speed+ux*lateral,.22+gesto.impulso*1.96);
     b.angularVelocity.set(-uy*(7+speed),ux*(7+speed),(rnd()-.5)*12);
   }
   b.addEventListener('collide',function(ev){
     if(contatos.length>=42 || (ev.body.mass>0 && b.id>ev.body.id))return;
     var velocidade=Math.abs(ev.contact.getImpactVelocityAlongNormal());
     if(!Number.isFinite(velocidade) || velocidade<(ev.body.feltro?.39:.49))return;
     var energia=Math.min(1, Math.sqrt(b.mass)*velocidade*.13), anterior=contatos[contatos.length-1];
     var ct=ev.contact, off=ct.bi===b?ct.ri:ct.rj;
     var ponto={x:limite(b.position.x+off.x,0,W)/W,y:1-limite(b.position.y+off.y,0,H)/H};
     var item={ms:(frameAtual+1)*DT*1000,energia:energia,material:material,
       tipo:ev.body.feltro?'feltro':ev.body.mass===0?'borda':'dado',x:ponto.x,y:ponto.y};
     if(anterior && item.ms-anterior.ms<46){
       if(item.energia>anterior.energia)contatos[contatos.length-1]=item;
     }else contatos.push(item);
   });
   world.addBody(b);return {body:b,geo:geo,frames:new Float64Array((MAX_FRAMES+1)*7)};
 });
 var frames=MAX_FRAMES, quiet=0;
 for(var step=0;step<=MAX_FRAMES;step++){
   items.forEach(function(it){var b=it.body,p=b.position,q=b.quaternion;
     var f=it.frames,j=step*7;
     f[j]=p.x; f[j+1]=p.y; f[j+2]=p.z; f[j+3]=q.x; f[j+4]=q.y; f[j+5]=q.z; f[j+6]=q.w;});
   var stable=items.every(function(it){
     return it.body.sleepState===C.Body.SLEEPING ||
       (it.body.velocity.norm2()<.012 && it.body.angularVelocity.norm2()<.014);
   });
   quiet=stable?quiet+1:0;
   if((step>=72 && quiet>=17)||step===MAX_FRAMES){ frames=step; break; }
   frameAtual=step;world.step(DT);
 }
 var apoiados=0, alinhamento=0;
 for(var i=0;i<n;i++){
   var it=items[i], target=G.faceAlvo(corpos[i]), m=mat(it.body.quaternion), f=top(it.geo,m);
   it.crua=f.valor;it.mapping=symmetry(corpos[i].sides,f.valor,target);
   var nivel=Math.abs(dotZ(m,f.normal));
   if(nivel>.99)apoiados++;
   alinhamento+=nivel;
   // Respect the physically resting angle, including a die leaning on another.
   // The winning label was mapped before playback; no last-frame alignment.
   if(!it.mapping||!it.frames.every(Number.isFinite))return null;
 }
 return {frames:frames, radius:r, contatos:contatos, apoiados:apoiados, alinhamento:alinhamento, tracks:items.map(function(it){
   return {frames:it.frames,mapping:it.mapping,crua:it.crua};
 })};
}
// Prefer an actual naturally settled pose instead of modifying the last
// frames. Only small rolls explore extra trajectories; the server result,
// labels, privacy and animation of the selected throw are all unchanged.
function simulate(id,corpos,lance){
 var gesto=gestoSeguro(lance), best=simularLancamento(id,corpos,gesto);
 if(!best||best.apoiados===corpos.length||corpos.length>8)return best;
 for(var i=1;i<=4;i++){
   var p=simularLancamento(id+'-feltro-'+i,corpos,gesto);
   if(!p)continue;
   if(p.apoiados>best.apoiados || (p.apoiados===best.apoiados&&p.alinhamento>best.alinhamento))best=p;
   if(best.apoiados===corpos.length)break;
 }
 return best;
}
// Predict geometry only. The eventual server result relabels the same solid.
function antecipar(id,corpos,lance){
 if(corpos.length!==1)return null;
 var g=gestoSeguro(lance),p=g&&simularLancamento(id,corpos,g);
 if(!p)return null;
 var t=p.tracks[0];
 return {semValor:replay(Object.assign({},p,{tracks:[Object.assign({},t,{mapping:[[1,0,0],[0,1,0],[0,0,1]]})]})),
    oficial:function(cs){
      if(cs.length!==1||cs[0].sides!==corpos[0].sides)return null;
      var q=symmetry(cs[0].sides,t.crua,G.faceAlvo(cs[0]));
      return q?replay(Object.assign({},p,{tracks:[Object.assign({},t,{mapping:q})]})):null;
    }};
}
function replay(plan){
 var frames=plan.frames,r=plan.radius,contatos=plan.contatos,items=plan.tracks;
 function projetar(ms,cs,width,height){
   var t=ms>=projetar.duracao ? frames : Math.max(0,Math.min(frames,ms/1000/DT)), at=Math.floor(t), mix=t-at;
   var area=moldura(width,height),scale=area.scale;
   items.forEach(function(it,i){
     var c=cs[i],track=it.frames,p=track.subarray(at*7,at*7+7),nx=Math.min(frames,at+1)*7,q=track.subarray(nx,nx+7);
     var sign=p[3]*q[3]+p[4]*q[4]+p[5]*q[5]+p[6]*q[6]<0?-1:1, f=q.map(function(x,j){
       return p[j]+(x*(j>=3?sign:1)-p[j])*mix;
     });
     var s=Math.hypot(f[3],f[4],f[5],f[6]);
     var raw=new C.Quaternion(f[3]/s,f[4]/s,f[5]/s,f[6]/s);
     c.fisicaMatriz=mul(mat(raw),it.mapping);
     // The no-WebGL fallback still receives an equivalent visual rotation.
     var relative=mul(c.fisicaMatriz,transpose(G.orientacaoAlvo(c.sides,G.faceAlvo(c))));
     c.rotY=Math.asin(Math.max(-1,Math.min(1,-relative[2][0])));
     c.rotX=Math.atan2(relative[2][1],relative[2][2]);c.angulo=Math.atan2(relative[1][0],relative[0][0]);
     c.x=width/2+(f[0]-W/2)*scale;c.y=height/2-(f[1]-H/2)*scale;c.r=r*scale;
     c.fisicaAltura=f[2]*scale;
     var floor=G.geometria(c.sides).vertices.reduce(function(z,v){
       return Math.min(z,f[2]+dotZ(c.fisicaMatriz,v)*r);
     },Infinity);
     c.alturaVisual=Math.max(0,floor/r);
     c.fase=t>=frames?'pousado':'voando';
   });
   return t<frames;
 }
 projetar.duracao=frames*DT*1000;projetar.contatos=contatos;return projetar;
}
function create(id,corpos,lance){var p=simulate(id,corpos,lance);return p&&replay(p);}
// Batches 5–8 may compare settle patterns; large ones can be costly alone.
// Use a self-hosted worker for those so Cannon never monopolizes dragging,
// map/initiative rendering or scrolling in the middle of a session.
function workerLaunch(id,corpos,lance){
 if((!lance&&(corpos.length<5||(corpos.length>8&&corpos.length<=18)))||(lance&&corpos.length<2)||!global.Worker)return create(id,corpos,lance);
 if(corpos.length>LIMIT)return null;
 var worker;
 try{worker=new Worker('/js/dados-fisica-worker.js?v=10');}
 catch(_){return create(id,corpos,lance);}
 var real=null, failed=false, start=null, ready=false, forced=false, eventos=null;
 var ttl=setTimeout(function(){ if(!ready) fail(); },12000);
 function dispose(){clearTimeout(ttl);if(worker){worker.terminate();worker=null;}}
 function fail(){dispose();failed=true;ready=true;}
 worker.onerror=fail;
 worker.onmessage=function(ev){
   var plan=ev.data&&ev.data.plan;dispose();
   if(plan){real=replay(plan);ready=true;}else fail();
 };
 worker.postMessage({id:id,lance:gestoSeguro(lance),corpos:corpos.map(function(c){
   return {sides:c.sides,valor:c.valor,parte:c.parte,skinId:c.skinId,coberto:c.coberto};
 })});
 function projected(ms,cs,w,h){
   if(!Number.isFinite(ms)&&!ready){forced=true;dispose();}
   if(forced||failed){
     var columns=Math.ceil(Math.sqrt(cs.length*Math.max(1,w)/Math.max(1,h)));
     columns=Math.max(1,Math.min(cs.length,columns));
     var rows=Math.ceil(cs.length/columns), cell=Math.min(w/columns,h/rows);
     cs.forEach(function(c,i){c.x=w/2+(i%columns+.5-columns/2)*cell;
       c.y=h/2+(Math.floor(i/columns)+.5-rows/2)*cell;c.r=cell*.39;
       c.rotX=c.rotY=c.angulo=c.alturaVisual=0;c.fase='pousado';});
     return false;
   }
   if(!ready){cs.forEach(function(c){c.x=-1000;c.y=-1000;c.fase='voando';});return true;}
   if(!Number.isFinite(ms))return real(real.duracao,cs,w,h);
   if(start===null){
     start=ms;
     eventos=real.contatos.map(function(c){return Object.assign({},c,{ms:start+c.ms});});
   }
   return real(ms-start,cs,w,h);
 }
 Object.defineProperties(projected,{
   duracao:{get:function(){return real&&start!==null?start+real.duracao:Infinity;}},
   pendente:{get:function(){return !ready&&!forced;}},
   contatos:{get:function(){return eventos||[];}}
 });
 return projected;
}
global.FrontiersDadosFisica={create:create,launch:workerLaunch,simulate:simulate,replay:replay,
 antecipar:antecipar,moldura:moldura,raioFisico:raioFisico,symmetry:symmetry,limit:LIMIT,maxDuration:MAX_FRAMES*DT*1000};
})(typeof window!=='undefined'?window:globalThis);


