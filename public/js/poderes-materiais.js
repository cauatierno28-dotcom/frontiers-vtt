/* Câmara Arcana: materiais e gestos dirigidos, separados das regras do jogo. */
(function (w) {
'use strict';
const PI=Math.PI,T=PI*2,U=(n,a=0,b=1)=>Math.max(a,Math.min(b,n)),mix=(a,b,t)=>a+(b-a)*t;
const E=t=>1-(1-U(t))**3,S=t=>U(t)**2*(3-2*U(t));
const color=(v,a)=>v.length===7?v+Math.round(U(a)*255).toString(16).padStart(2,'0'):v;
const polar=(a,r)=>[Math.cos(a)*r,Math.sin(a)*r];
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const nouns={
 glass:'vidro lapidado',ink:'tinta viva',fire:'brasa e chama',storm:'descarga e vento',stone:'pedra em estratos',water:'água e espuma',ice:'cristal e geada',steel:'metal trabalhado',petal:'fibra e pétala',astral:'poeira sideral',spirit:'ectoplasma',paper:'papel e grafite',digital:'luz digital',light:'luz prismática',void:'sombra e vácuo',aurora:'véu de aurora'
};
// Gesto, geometria e cadência são semânticos, em vez de derivados por número.
const gestures=[
 ['impacto',/soco|punho|impact|martel|pisao|baixar|esmag|colis|pancada|golpe|break/,'shard',.28,1.3],
 ['corte',/cort|l[aâ]mina|fenda|rasga|serra|foice|fati|tesoura|navalh/,'blade',.38,-.81],
 ['arco',/chute|arco|ganch|chicot|curva|volta|gancho|bumerangue/,'fan',.64,1.28],
 ['fecho',/prend|sel[ao]|trava|amar|costur|une|ligar|enxert|enquad|lacre|cerca|fecha/,'lock',.77,-.31],
 ['queda',/chuv|queda|pouso|aterr|meteor|cascata|despen|cair|descer|degelo/,'tear',.52,.31],
 ['rebote',/eco|retorn|reflet|rebater|espelh|resson|segundo|ricoc|rebote/,'echo',.91,-.43],
 ['orbita',/orbita|redem|espira|torvel|giro|rod[ae]|turn[aá]rio|angul/,'spiral',.87,1.51],
 ['alcance',/disparo|proj[eé]til|lanca|arrem|tiro|dardo|flecha|raio|aguilh/,'comet',.43,.12],
 ['broto',/brot|cultiv|plant|flor|seme|germin|cria|nasc|cresc|matur|germ/,'petal',1.08,.57],
 ['muralha',/muralh|barreira|defes|c[oó]pula|escudo|corac|abrig|cobert|manto|casul|proteg/,'crest',1.18,.18],
 ['recolha',/absor|dren|desfaz|apaga|roub|reduz|devolve|retra|encolh|colaps|suga|recuper|murch/,'tear',.89,-1.2],
 ['sopro',/sopr|vent|bafo|baforad|nevoa|fumac|nuvem|exal|halit|gas/,'wing',1.06,.7],
 ['sinal',/segu|rast|passo|pegada|marca|pista|mensag|trilh|caminh|rastro|rumo/,'thread',1.10,.2],
 ['investigacao',/busc|revela|detect|leit|leitura|antev|olh|observ|espi|varr|inspec|foc|perce/,'lens',1.07,-.18],
 ['fragmento',/part[ei]|quebra|mosaico|estilh|multip|c[oó]pia|clon|enxam|dispers|explos/,'diamond',.51,.59],
 ['estacao',/zona|area|estac|terreno|dominio|campo|ancora|recinto|sala|camara|casa/,'grid',1.34,.26],
 ['purifica',/cur[ae]|sarar|vid[ae]|restaura|purif|limp|renov|restit|trata|f[oô]lego|acalm/,'braid',1.12,-.24],
 ['salto',/salt|esquiva|esquiv|troca|dodg|mudanc|atravess|transport|teleport/,'wing',.58,1.36],
 ['chamado',/cham|invoc|apari|manif|conjur|convoc|guarda|surg|avatar|ergu/,'pillar',.99,.38],
 ['pulso',/puls|bat|toque|senti|panico|grit|clam|sussurr|al[ae]r|voz|can[cç]|badal/,'echo',.74,.49],
 ['armazenar',/armazen|reserv|guardar|selad|lacre|canaliz|inv[oó]luc|concent|conten/,'hex',1.21,-.36],
 ['composicao',/forma|estilo|escrev|compoe|imita|colore|desenh|mold|pint|escultur|toma/,'ink',1.14,.72]
];
const patterns=[
 ['warp',/curv|dobra|pression|esmag|distorc|amassa|peso/],['cut',/borda|trinca|fend|rasg|cort|rach/],['spill',/resping|got|derram|escorr|mar[eé]|ping|flu/],
 ['unfold',/encaix|mont|desdobr|brota|nasce|levant|abrem/],['pulse',/batid|ritm|puls|vibr|ondula|estala/],['thread',/tranca|fio|linha|costur|tece|filam|cabo|cintila/],
 ['pass',/passa|avanca|atraves|caminh|desliza|rastro/],['orbit',/orbita|gira|espiral|roda|rotac/],['fade',/apaga|sum|recolh|contrai|dissip|desfaz/],
 ['fracture',/ramif|multip|divide|bifurc|fragment|espalh/],['focus',/central|converg|concentr|mira|alinh/]
];
const formDefault={EU:'muralha',FOCO:'investigacao',TOQUE:'impacto',TIRO:'alcance',ELO:'fecho',PULSO:'pulso',ZONA:'estacao',TRILHA:'sinal',CONE:'sopro',MURO:'muralha',PASSO:'salto',CHUVA:'queda',SER:'chamado'};
function interpret(name,signature,note,form){
 const n=norm(name),s=norm(signature),a=norm(note);
 const byName=gestures.filter(q=>q[1].test(n));
 const pick=byName[0]||gestures.find(x=>x[0]===formDefault[form])||gestures[0];
 const rhythm=patterns.filter(x=>x[1].test(a+' '+s)).map(x=>x[0]);
 const modifiers=patterns.filter(x=>x[1].test(n)).map(x=>x[0]);
 return {gesture:pick[0],edge:pick[2]==='ink'?'braid':pick[2],cadence:pick[3],twist:pick[4],echo:byName[1]?.[2],rhythm:[...new Set(modifiers.concat(rhythm))]};
}
function path(c,pts,closed){
 for(let i=0;i<pts.length;i++){const p=pts[i];(i?c.lineTo:c.moveTo).call(c,p[0],p[1]);}
 if(closed)c.closePath();
}
function sample(k,n,sc,rot=0){
 const pts=[];
 const emit=(at,r,yy=1)=>{
   const [x,y]=polar(at+rot,r*sc);pts.push([x,y*yy]);
 };
 switch(k){
 case 'gear':for(let i=0;i<n*4;i++)emit(T*i/(n*4),i%4<2?.99:.75);return [pts,true];
 case 'star':for(let i=0;i<n*2;i++)emit(T*i/(n*2),i%2?.34:1);return [pts,true];
 case 'hex':for(let i=0;i<6;i++)emit(T*i/6,1);return [pts,true];
 case 'diamond':for(let i=0;i<4;i++)emit(T*i/4,1-.18*(i%2));return [pts,true];
 case 'shard':[[1,0],[-.2,.52],[-.69,.18],[-.6,-.63],[.31,-.35]].forEach(([x,y])=>emit(Math.atan2(y,x),Math.hypot(x,y)));return [pts,true];
 case 'crest':[[1,0],[.45,.58],[-.27,.72],[-.69,.45],[-.71,-.54],[-.1,-.67],[.59,-.52]].forEach(([x,y])=>emit(Math.atan2(y,x),Math.hypot(x,y)));return [pts,true];
 case 'pillar':[[.97,.26],[.49,.57],[-.65,.47],[-.9,.17],[-.88,-.4],[.56,-.49],[.93,-.21]].forEach(([x,y])=>emit(Math.atan2(y,x),Math.hypot(x,y)));return [pts,true];
 case 'mask':[[.94,0],[.2,.58],[-.4,.79],[-.77,.42],[-.38,0],[-.77,-.42],[-.4,-.79],[.2,-.58]].forEach(([x,y])=>emit(Math.atan2(y,x),Math.hypot(x,y)));return [pts,true];
 case 'grid':for(let i=0;i<4;i++)emit(T*i/4+PI/4,1);return [pts,true];
 case 'lock':for(let i=0;i<8;i++)emit(T*i/8,i%2?.76:.91);return [pts,true];
 case 'echo':for(let i=0;i<=20;i++)emit((i/20-.5)*PI*1.19,1-.22*Math.sin(i/20*PI));return [pts,false];
 case 'fan':for(let i=0;i<=20;i++)emit((i/20-.5)*PI*.78,1);pts.push([0,0]);return [pts,true];
 case 'thread':case 'braid':
   for(let i=0;i<=20;i++){const t=i/20,x=t*2-1,y=Math.sin(t*T*(k==='braid'?2:1.16))*.23;emit(Math.atan2(y,x),Math.hypot(x,y));}return [pts,false];
 case 'spiral':for(let i=0;i<=34;i++)emit(i/34*T*1.39,.13+i/34*.87);return [pts,false];
 default:
   for(let i=0;i<32;i++){
     const a=i*T/32;
     const d=k==='petal'?.62+.37*Math.cos(a*n):k==='lens'?.83+.17*Math.cos(a*2):k==='tear'?.7+.29*Math.cos(a):k==='blade'?.67+.28*Math.cos(a-1.17)+.15*Math.cos(a*2):k==='wing'?.68+.23*Math.cos(a*2)-.12*Math.cos(a):k==='flame'?.68+.27*Math.cos(a)+.11*Math.sin(a*3):k==='comet'?.4+.55*Math.max(0,Math.cos(a))+.21*Math.cos(a*2):.77+.15*Math.cos(a*3);
     emit(a,d,k==='lens'?.62:k==='wing'?.76:1);
   }
   return [pts,true];
 }
}
function createStyle(c,f,art,t,mult=1){
 const [warm,deep,core]=f.colors;
 return {c,f,warm,deep,core,t,a:(f.alpha??1)*mult,quality:f.quality,art,light:f.quality==='low',high:f.quality==='high'};
}
function transform(g,p,a,s,fn){
 const c=g.c;c.save();c.translate(p.x,p.y);c.rotate(a);c.scale(s,s);fn(c);c.restore();
}
function line(g,fn,weight,alpha,ink=g.warm,dash=null){
 const c=g.c;c.save();c.globalAlpha*=g.a*alpha;c.lineWidth=weight;c.strokeStyle=ink;if(dash)c.setLineDash(dash);c.beginPath();fn(c);c.stroke();c.restore();
}
function filled(g,fn,brush,alpha=1){
 const c=g.c;c.save();c.globalAlpha*=g.a*alpha;c.fillStyle=brush;c.beginPath();fn(c);c.fill();c.restore();
}
function gleam(g,p,r,amount){
 if(g.light||r<3)return;
 const gr=g.c.createRadialGradient(p.x,p.y,0,p.x,p.y,r);
 gr.addColorStop(0,color(g.warm,.14));gr.addColorStop(.35,color(g.deep,.2));gr.addColorStop(.69,color(g.warm,.061));gr.addColorStop(1,color(g.deep,0));
 filled(g,c=>c.arc(p.x,p.y,r,0,T),gr,amount);
}
function graze(g,c,o,side){
 const white=g.core, mid=g.warm,dark=g.deep, t=g.t;
 const material=g.art[0];
 const ridge=(f,w,a,col,d)=>line(g,f,w,a,col,d);
 switch(material){
   case 'glass':
   case 'ice':
     for(let i=0;i<side;i++){
       const a=i*T/side;const p=polar(a,.94),q=polar(a+T/side*.7,.18);
       ridge(c=>{c.moveTo(0,0);c.lineTo(...q);c.lineTo(...p);},.013,i%2?.5:.85,white);
       if(i%2||material==='ice')ridge(c=>{const m=polar(a+.26,.56);c.moveTo(...p);c.lineTo(...m);c.lineTo(...q);},.011,.48,mid);
     }break;
   case 'ink':
   case 'void':
     for(let i=0;i<side;i++){
       const a=i*T/side; const [x,y]=polar(a,.68+.12*Math.cos(t*8+i));const [x1,y1]=polar(a+.86,.19);
       ridge(c=>{c.moveTo(x*.63,y*.63);c.bezierCurveTo(x,y,x1*.8,y1*1.22,x1,y1)},.042,.8,i%3?dark:white);
     }break;
   case 'fire':
     for(let j=0;j<side;j++){
       const a=j*T/side,s=.18+.09*Math.sin(j*4+t*6),p=polar(a,.24),q=polar(a+.46,.6+s),r=polar(a+.9,.82);
       ridge(c=>{c.moveTo(...p);c.quadraticCurveTo(...q,...r);},.024,.66,j%3?white:mid);
     }break;
   case 'storm':
     for(let i=0;i<side;i++){
       const a=i*T/side;
       ridge(c=>{c.moveTo(0,0);for(let j=1;j<6;j++){const m=a+(j%2?1:-1)*( .09+.06*Math.sin(i+t*5+j));c.lineTo(...polar(m,j/6));}},i%2?.015:.028,.73,i%2?mid:white);
     }break;
   case 'stone':
   case 'steel':
     for(let i=0;i<side;i++){
       const a=i*T/side, l=material==='steel'?.73:.55, p=polar(a,l),q=polar(a+.24,.53),r=polar(a+.62,.24);
       ridge(c=>{c.moveTo(...p);c.lineTo(...q);c.lineTo(...r);},.026,.62,white);
       ridge(c=>{c.moveTo(...p);c.lineTo(...polar(a+.28,.29));},.015,.63,dark);
     }break;
   case 'water':
   case 'aurora':
     for(let i=0;i<side;i++){
       const a=i*T/side+t*.46, rr=.24+i*.06;
       ridge(c=>{c.moveTo(...polar(a,rr*.65));c.bezierCurveTo(...polar(a+.53,rr),...polar(a+1.23,rr*1.34),...polar(a+1.5,rr*.78));},.021+.013*(i%3),.78,i%3?mid:white);
     }break;
   case 'petal':
     for(let i=0;i<side;i++){
       const a=i*T/side;ridge(c=>{c.moveTo(...polar(a,.13));c.quadraticCurveTo(...polar(a-.51,.47),...polar(a,.84));c.quadraticCurveTo(...polar(a+.3,.46),...polar(a,.13));},.016,.71,i%2?mid:white);
     }break;
   case 'paper':
     for(let i=0;i<side+2;i++){
       const y=(i-(side+1)*.5)*.13;
       ridge(c=>{c.moveTo(-.52+Math.abs(y)*.33,y-.11);c.lineTo(.61-Math.abs(y)*.28,y+.06);},.018,i%2?.49:.74,i%2?white:dark);
     }break;
   case 'digital':
     for(let i=0;i<side;i++){
       const a=i*T/side;let [x,y]=polar(a,.59);
       ridge(c=>{c.moveTo(x,y);c.lineTo(x*.46,y);c.lineTo(x*.46,y*.55);c.lineTo(x*.14,y*.55);},.021,.78,i%2?mid:white,[.07,.018]);
     }break;
   case 'astral':
     for(let i=0;i<side;i++){
       const a=i*2.398+t*.55, rr=.20+.64*Math.sqrt(i/side),p=polar(a,rr);
       filled(g,c=>c.arc(p[0],p[1],.026+(i%2)*.014,0,T),i%2?white:mid,.92);
       if(i>0){const q=polar((i-1)*2.398+t*.55,rr*.82);ridge(c=>{c.moveTo(...p);c.lineTo(...q);},.013,.54,mid,[.027,.016]);}
     }break;
   case 'spirit':
   case 'light':
     for(let i=0;i<side;i++){const a=i*T/side;
       ridge(c=>{c.moveTo(...polar(a-.2,.2));c.quadraticCurveTo(...polar(a+.44,.33),...polar(a+.53,.77));},.028,.66,i%3?mid:white);
     }break;
 }
}
function tile(g,p,size,a,outline=g.art[1],opacity=1,complexity=true){
 if(size<2||g.a*opacity<.006)return;
 const h={...g,a:g.a*opacity},n=g.art[2];
 transform(h,p,a,size,c=>{
   const [pts,closed]=sample(outline,n,1);
   if(!h.light&&closed){
     const gr=c.createLinearGradient(-.8,.64,.82,-.59);
     const m=g.art[0];
     gr.addColorStop(0,color(h.deep,m==='void'?.84:.48));gr.addColorStop(.32,color(h.warm,m==='paper'?.52:.21));
     gr.addColorStop(.6,color(h.deep,.32));gr.addColorStop(.87,color(h.warm,.37));gr.addColorStop(1,color(h.core,.63));
     filled(h,c=>path(c,pts,closed),gr,.92);
     if(h.high)line(h,c=>path(c,pts,closed),.095,.14,h.warm);
   }
   line(h,c=>path(c,pts,closed),Math.max(.019,.82/size),.89,h.warm);
   if(size>13){
     const [inside,innerClosed]=sample(outline,n,.72,.045);
     line(h,c=>path(c,inside,innerClosed),Math.max(.009,.47/size),.46,h.core,g.art[0]==='digital'?[.059,.028]:null);
   }
   if(complexity&&size>12)graze(h,c,outline,h.light?Math.min(4,n):Math.min(7,n));
 });
}
function tracer(g,points,r,start,end,offset,phase,alpha,style){
 const len=[0];for(let i=1;i<points.length;i++)len.push(len.at(-1)+Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y));
 const distance=len.at(-1);
 if(distance<1)return ()=>points[0];
 const get=t=>{const pos=U(t)*distance;let i=1;while(i<len.length-1&&pos>len[i])i++;
  const a=points[i-1],b=points[i],u=(pos-len[i-1])/(len[i]-len[i-1]||1);
  const angle=Math.atan2(b.y-a.y,b.x-a.x),d=offset*Math.sin(t*PI)*(.72+.28*Math.sin(t*T*2+phase));
  return {x:mix(a.x,b.x,u)-Math.sin(angle)*d,y:mix(a.y,b.y,u)+Math.cos(angle)*d};
 };
 if(end>start+.015){
   line(g,c=>{const n=g.light?10:18;
    for(let j=0;j<=n;j++){const p=get(mix(start,end,j/n));(j?c.lineTo:c.moveTo).call(c,p.x,p.y);}
   },Math.max(1,r*.022),alpha,style==='carbon'?g.deep:g.warm,style==='dash'?[r*.085,r*.06]:null);
 }
 return get;
}
function flecks(g,p,R,spin,u,dir=0,spread=T,cut=false){
 const count=g.light?4:g.high?g.art[2]+7:g.art[2]+2;
 for(let i=0;i<count;i++){
   const a=dir+spread*(i/count-.5)+spin*(i%2?1:-1)*.24;
   const ramp=(.44+.56*((i*5)%count)/(count||1)),d=R*ramp*(cut?1-.57*u:.28+.7*E(u));
   const x=p.x+Math.cos(a)*d,y=p.y+Math.sin(a)*d*.87;
   if(i%3===0)tile(g,{x,y},R*(.045+.035*ramp),a+.8*u,g.art[0]==='paper'?'pillar':'shard',.61,false);
   else{
      const size=Math.max(.65,R*(.015+.013*ramp));
      line(g,c=>{c.moveTo(x-size,y);c.lineTo(x+size,y);if(i%3===1){c.moveTo(x,y-size);c.lineTo(x,y+size);}},Math.max(.65,R*.015),.76,g.core);
   }
 }
}
function motion(spec,t){
 switch(spec.gesture){
 case 'impacto':return E(t)*.55+t**3*.45;
 case 'arco':return S(t);
 case 'alcance':return .2*t+.8*t**1.32;
 case 'salto':return S(t);
 case 'recolha':return 1-E(1-t);
 case 'queda':return t**1.5;
 case 'muralha':return S(t);
 case 'fecho':return U((1-Math.cos(PI*t))*.5);
 case 'rebote':return t<.62?S(t/.62):1-.24*S((t-.62)/.38);
 default:return mix(S(t),t,.46);
 }
}
const pointsAt=(p,a,r,stretch)=>({x:p.x+Math.cos(a)*r,y:p.y+Math.sin(a)*r*stretch});
function signatureLayer(c,r,f,stage){
 if(!r.art||!f.points.length)return;
 const points=f.points,origin=points[0],end=points.at(-1),anchor=f.angle||0;
 const [material,outline,segments,spin,stretch,scatter]=r.art;
 const {spec}=r;
 const isExit=f.phase==='exit', intro=f.phase==='prep';
 const t=f.reduced&&f.phase==='action'?.69:U(stage.u);
 const u=f.persistent?.96:motion(spec,Math.pow(t,U(.67+.58*spec.cadence,.66,1.42))),R=U(f.radius,8,154),theta=(f.reduced?0:spin*u+spec.twist*t*.57);
 const a=stage.alpha*(f.reduced?.93:1);
 if(a<.006)return;
 const g=createStyle(c,{...f,alpha:a},r.art,u,.96);
 const shape=stage.form;
 const drift=spec.rhythm.includes('warp')?.18:spec.rhythm.includes('orbit')?.32:.1;
 const precision=spec.rhythm.includes('focus')?.75:1;
 // Assinaturas que ganham física própria: malha de campo e deformação,
 // em vez de usar anéis trocados de cor para fenômenos diferentes.
 if(r.powerName==='Magnetismo'||r.powerName==='Gravidade'||r.powerName==='Cura vital'){
   const weight=Math.max(1,R*.012), low=g.light;
   const bipolar=r.powerName==='Magnetismo',medic=r.powerName==='Cura vital';
   const left=points.length>1?origin:pointsAt(origin,anchor+PI,R*.39,1),right=points.length>1?end:pointsAt(origin,anchor,R*.39,1);
   if(bipolar){
     for(let j=1;j<=(low?3:6);j++)for(const sign of [-1,1]){
       const width=R*(.105+j*.118)*sign, a0=Math.atan2(right.y-left.y,right.x-left.x), sx=Math.sin(a0)*width,sy=Math.cos(a0)*width;
       const x1=mix(left.x,right.x,.14)-sx,y1=mix(left.y,right.y,.12)+sy;
       const x2=mix(left.x,right.x,.85)-sx,y2=mix(left.y,right.y,.79)+sy;
       line(g,c=>{c.moveTo(left.x,left.y);c.bezierCurveTo(x1,y1,x2,y2,right.x,right.y);},weight,j%2?.72:.46,j%2?g.warm:g.core,[R*.05,R*.029]);
       if(!intro&&j%2===1){const p=mix(.2,.8,(u*1.61+j*.084)%1),a=1-p;
         const x=a*a*a*left.x+3*a*a*p*x1+3*a*p*p*x2+p*p*p*right.x,y=a*a*a*left.y+3*a*a*p*y1+3*a*p*p*y2+p*p*p*right.y;
         tile(g,{x,y},R*.066,a0+theta,'shard',.87,false);
       }
     }
     tile(g,left,R*.18,anchor+theta,outline,.95);tile(g,right,R*.18,anchor-theta,outline,.95);
   }else if(medic){
     const base=points.length>1?pointsAt(end,anchor+PI,R*.05,1):origin;
     transform(g,base,anchor+.5,R,()=>{
       for(const side of [-1,1]){
         line(g,c=>{for(let j=0;j<=12;j++){const k=j/12,x=k*1.41-.73,y=side*(.045+.24*Math.sin(k*PI)*(1-u))+(j%3-1)*.036;(j?c.lineTo:c.moveTo).call(c,x,y);}},.020,.95,g.core);
       }
       for(let j=0;j<(low?4:9);j++){
         const k=(j+.5)/(low?4:9);if(k>.2+u*.82)continue;
         const x=k*1.29-.65,y=.075+.13*Math.sin(k*PI)*(1-u);
         line(g,c=>{c.moveTo(x-.036,-y);c.quadraticCurveTo(x-.06,0,x+.036,y);},.017,.81,g.warm);
       }
     });
   }else{
     const n=low?4:6, shift=spec.gesture==='queda'?R*.44*Math.sin(anchor):0;
     const pos={x:origin.x+shift*.7,y:origin.y+shift};
     transform(g,pos,anchor*.47,R,()=>{
       for(let j=-n;j<=n;j++){
         const s=j/n*.78;
         for(const flip of [false,true])line(g,c=>{
           for(let i=0;i<=17;i++){const t=i/17,v=t*1.87-.94, pull=1-(.73*u+.11)*Math.exp(-v*v*5), a=flip?s*pull:v,b=flip?v*.83:s*pull*.83;
             (i?c.lineTo:c.moveTo).call(c,a,b);}
         },.012,j%2?.43:.74,j===0?g.core:g.warm);
       }
     });
     if(!intro){flecks(g,pos,R*.55,theta,u,anchor,T,true);tile(g,pos,R*.18,anchor+theta,'spiral',.72,false);}
   }
   return;
 }
 if(['TIRO','PASSO','TOQUE'].includes(shape)){
   const dir=Math.hypot(end.x-origin.x,end.y-origin.y)>.1?Math.atan2(end.y-origin.y,end.x-origin.x):anchor;
   const offset=R*scatter*(spec.gesture==='arco'||spec.gesture==='salto'?1.78:spec.rhythm.includes('spill')?.9:.44);
   if(intro){gleam(g,origin,R*.53,.89);tile(g,origin,R*(.17+.27*E(f.t)),dir-theta*.42,outline,.8);return;}
   const center=tracer(g,points,R,Math.max(0,u-(shape==='TOQUE'?.22:.37)),u,offset,theta,.66,material==='digital'?'dash':material==='void'?'carbon':'beam')(u);
   gleam(g,center,R*.62,1);
   for(let j=3;j>=1;j--){const get=tracer(g,points,R,0,0,offset,theta,0), p=get(u-j*.07);tile(g,p,R*(.32-j*.052),dir+theta-.4*j,outline,.6-j*.1,false);}
   if(!isExit||f.t<.65)tile(g,center,R*(shape==='TOQUE'?.48:.42),dir+theta,outline,.94);
   if(isExit||t>.78){
     const flare=isExit?f.t:U((t-.78)/.22);
     const size=R*(.3+.43*E(flare));
     tile(g,end,size,dir-theta*.3,spec.echo||spec.edge,.76*(1-flare*.43));
     flecks(g,end,R*.78,theta,flare,dir,spec.gesture==='corte'?PI*.69:PI*.7,material==='void');
   }
   return;
 }
 if(['ELO','TRILHA','MURO'].includes(shape)){
   const num=g.light?5:Math.min(12,segments+2), amount=intro?.13+.14*E(f.t):shape==='ELO'||f.persistent?1:.26+.74*u;
   const offset=R*scatter*(shape==='MURO'?.17:shape==='ELO'?.73:1);
   const get=tracer(g,points,R,0,amount,offset,theta,.84,material==='digital'?'dash':null);
   if(shape==='ELO'&&!g.light)tracer(g,points,R,0,amount,-offset*.9,theta+.41,.54,material==='steel'?'dash':null);
   for(let i=0;i<=num;i++){
     const v=i/num;if(v>amount+.02)break;
     const p=get(v), atEnd=i===0||i===num;
     const defaultSize=shape==='MURO'?.31:shape==='ELO'?.19:.21;
     const size=R*(defaultSize+(atEnd?.09:.04*Math.sin(v*PI+theta)));
     if(i%3===0||atEnd)gleam(g,p,size*1.27,.8);
     const type=shape==='MURO'&&i%3===1?spec.edge:atEnd||i%2===0?outline:spec.echo||outline;
     tile(g,p,size,anchor+theta*(i%2?1:-1)+(shape==='MURO'?PI*.5:0),type,atEnd?.97:.82,atEnd||shape==='MURO');
   }
   if(!intro&&shape==='ELO')tile(g,get(spec.gesture==='recolha'?1-u:u),R*.29,anchor+theta,spec.edge,.89);
   return;
 }
 if(shape==='CONE'){
   const a0=(f.arc||1.05)*precision;
   const spread=a0*(intro?.22+.13*f.t:.4+.6*u);
   const tail=R*(intro?.24+.17*f.t:.38+.61*u);
   const n=g.light?4:segments;
   for(let j=1;j<=3;j++){
     const d=tail*j/3;line(g,c=>c.arc(origin.x,origin.y,d,anchor-spread*.53,anchor+spread*.53),Math.max(.8,R*(.009+j*.005)),.44+j*.1,j===2?g.core:g.warm,material==='digital'?[R*.11,R*.043]:null);
   }
   for(let i=0;i<n;i++){
     const k=(i+.5)/n, h=Math.sin(k*PI);
     const a=anchor+(k-.5)*spread+(spec.rhythm.includes('orbit')?Math.sin(t*T+i*.8)*scatter*.25:0);
     const p=pointsAt(origin,a,tail*(.53+h*.43),1);
     if(i%2===0)gleam(g,p,R*.27,.64);
     tile(g,p,R*(.105+.122*h),a+theta,i%3===1?spec.edge:outline,.84,i%2===0);
   }
   return;
 }
 if(shape==='CHUVA'){
   const n=g.light?6:segments+4;
   for(let i=0;i<n;i++){
     const a=i*2.39996+anchor,d=R*Math.sqrt((i+.48)/n)*.92,fall=U((t-i/n*.57)*2.2),p=pointsAt(origin,a,d,stretch);
     if(intro){line(g,c=>c.ellipse(p.x,p.y,R*.081,R*.039,0,0,T),1,.47,g.warm);continue;}
     const high=R*(.82+.28*scatter)*(1-fall)**2;
     const top={x:p.x-high*.34,y:p.y-high};
     if(fall<.98&&!isExit){line(g,c=>{c.moveTo(top.x,top.y);c.lineTo(top.x-high*.22,top.y-high*.71);},Math.max(.7,R*.018),.53,g.warm);tile(g,top,R*.155,a-theta,outline,.89);}
     if(fall>.78){const rr=R*(.1+fall*.13);line(g,c=>c.ellipse(p.x,p.y,rr,rr*.56,a,0,T),Math.max(1,R*.016),.67,g.core);if(i%3===0)flecks(g,p,rr*.91,theta,isExit?f.t:fall,0,T);}
   }
   return;
 }
 const area=['EU','PULSO','ZONA'].includes(shape),pulse=shape==='PULSO';
 if(!area){
   const v=intro?.31+.28*f.t:.54+.4*E(u), center={x:origin.x,y:origin.y+(shape==='SER'?-R*.1:0)};
   gleam(g,center,R*.85,1);
   const invoked=shape==='SER'&&w.FrontiersInvocacoes?.draw(c,r,{...f,points:[center],radius:R*v*1.3},g.a);
   if(!invoked)tile(g,center,R*v,anchor+theta,outline,.88);
   for(let i=0;i<(g.light?3:Math.min(9,segments));i++){
      const a=anchor+i*T/segments+theta, p=pointsAt(center,a,R*(.48+.28*u),stretch);
      tile(g,p,R*.115,a,spec.edge,.71,false);
   }
   if(isExit||t>.73)flecks(g,center,R*.88,theta,isExit?f.t:t,anchor,T,spec.gesture==='recolha');
   return;
 }
 const rr=R*(shape==='EU'?.68:pulse?(spec.gesture==='recolha'?1-u*.7:.17+u*.79):.81);
 gleam(g,origin,rr*.95,shape==='EU'?.36:.85);
 const n=g.light?Math.max(4,Math.ceil(segments*.66)):segments;
 for(let i=0;i<n;i++){
   const v=i/n, az=anchor+v*T+theta;
   const d=rr*(1+scatter*.22*Math.sin(i*2.39+u*PI*2)*drift);
   const pt=pointsAt(origin,az,d,stretch);
   if(shape==='EU'||pulse)line(g,c=>c.ellipse(origin.x,origin.y,Math.max(2,d),Math.max(2,d*stretch),0,az-.19,az+.19+scatter*.32),Math.max(1,R*.017),.65,i%2?g.warm:g.core);
   tile(g,pt,R*(shape==='EU'?.125:.15)*(.88+drift*.35*Math.sin(i+u*6)),az+spec.twist*.39,i%3===0?spec.edge:outline,.84);
 }
 if(shape==='ZONA'){
   const n=g.light?2:Math.ceil(segments*.63);
   for(let i=0;i<n;i++){const az=i*2.399+anchor+theta, d=rr*(.25+.49*Math.sqrt((i+.25)/n));
     tile(g,pointsAt(origin,az,d,stretch),R*(.086+.043*(i%3)),az-theta,spec.echo||outline,.65);
   }
 }
}
// As miniaturas usam o próprio material do efeito, sem ler a ficha nem a cena.
function thumbnail(c,r,W,H){
 if(!r?.art)return false;
 const f={quality:'high',alpha:1,colors:r.colors};
 const g=createStyle(c,f,r.art,.65);
 const p={x:W*.63,y:H*.46};
 gleam(g,p,H*.77,1.3);
 const a=-.28,sz=H*.37;
 tile(g,{x:p.x-W*.17,y:p.y+H*.09},sz*.72,-.67,r.spec.edge,.7);
 tile(g,{x:p.x+W*.16,y:p.y-H*.11},sz*.54,.68,r.art[1],.58);
 tile(g,p,sz,a,r.art[1],.97);
 flecks(g,p,H*.59,.38,.6,.36,T);
 return true;
}
w.FrontiersMateriais={interpret,draw:signatureLayer,thumbnail,nouns};
})(window);
