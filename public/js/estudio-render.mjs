/* Motor procedural compartilhado pelo palco privado e pela mesa. */
const T=Math.PI*2, P=Math.PI, U=(t,a=0,b=1)=>Math.max(a,Math.min(b,t)),mix=(a,b,t)=>a+(b-a)*t;
const S=t=>U(t)**2*(3-2*U(t)),E=t=>1-(1-U(t))**3;
// Material controls silhouette, timing and residue independently of color.
const surfaces={
 electric:[.44,.13,1.12,'branch'],fire:[.54,.31,1.23,'ember'],ice:[.59,.18,.83,'shard'],
 shadow:[.65,.37,.95,'mist'],water:[.59,.29,1,'wave'],spirit:[.63,.26,.82,'mist'],
 light:[.48,.19,1.08,'flare'],arcane:[.54,.22,1,'flare'],stone:[.63,.40,.9,'shard'],nature:[.62,.31,.9,'ember']
};
const curveOf=(kind,t)=>kind==='snap'?t**2.5:kind==='sweep'?S(t):kind==='gather'?t**1.7:E(t);
const rand=i=>{const r=Math.sin(i*57.441+13.204)*41827.835;return r-Math.floor(r)};
const rgba=(hex,opacity)=>hex+Math.round(U(opacity)*255).toString(16).padStart(2,'0');
function stroke(c,fn,style,width,opacity){
 if(opacity<.004)return;c.save();c.strokeStyle=style;c.lineWidth=Math.max(.45,width);c.globalAlpha*=U(opacity);c.beginPath();fn(c);c.stroke();c.restore();
}
function fill(c,fn,style,opacity){
 if(opacity<.004)return;c.save();c.fillStyle=style;c.globalAlpha*=U(opacity);c.beginPath();fn(c);c.fill();c.restore();
}
const line=(c,a,b)=>{c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);};
const p=(x,y)=>({x,y});
function lens(c,center,r,colors,opacity,q){
 if(q==='low'||r<2)return;
 const g=c.createRadialGradient(center.x,center.y,0,center.x,center.y,r);
 g.addColorStop(0,rgba(colors[0],.31));g.addColorStop(.26,rgba(colors[1],.36));g.addColorStop(.58,rgba(colors[0],.09));g.addColorStop(1,rgba(colors[0],0));
 fill(c,c=>c.arc(center.x,center.y,r,0,T),g,opacity);
}
function faceted(c,p,r,a,main,core,opacity){
 fill(c,c=>{c.moveTo(p.x+Math.cos(a)*r,p.y+Math.sin(a)*r);c.lineTo(p.x-Math.sin(a)*r*.49,p.y+Math.cos(a)*r*.49);c.lineTo(p.x-Math.cos(a)*r*.79,p.y-Math.sin(a)*r*.79);c.lineTo(p.x+Math.sin(a)*r*.34,p.y-Math.cos(a)*r*.34);c.closePath();},main,opacity);
 stroke(c,c=>{c.moveTo(p.x-Math.cos(a)*r*.31,p.y-Math.sin(a)*r*.31);c.lineTo(p.x+Math.cos(a)*r*.55,p.y+Math.sin(a)*r*.55);},core,Math.max(.55,r*.16),opacity*.78);
}
function trace(c,at,n,a,b){
 for(let i=0;i<=n;i++){
   const z=at(mix(a,b,i/n));(i?c.lineTo:c.moveTo).call(c,z.x,z.y);
 }
}
function radial(c,at,R,colors,u,angle,spread,weight,q,number=1){
 const f=1-S(u);
 lens(c,at,R*(.35+.74*E(u)),colors,f*.92,q);
 for(let k=0;k<number;k++){
  const rr=R*(.16+.78*E(u))*(1-k*.18);
  stroke(c,c=>c.ellipse(at.x,at.y,Math.max(1,rr),Math.max(1,rr*.67),0,angle-spread*.6+k*.13,angle+spread*.6-k*.12),k%2?colors[2]:colors[0],R*(.018+k*.005)*weight,f*(.86-.19*k));
 }
 const count=q==='low'?5:14;
 for(let i=0;i<count;i++){
   const an=angle+(rand(i+371)-.5)*spread,dist=R*(.26+rand(i+489)*.89)*E(u);
   const x=at.x+Math.cos(an)*dist,y=at.y+Math.sin(an)*dist*.72+R*.12*u*u;
   const gl=R*(.018+.038*rand(i+17));
   stroke(c,c=>line(c,p(x-Math.cos(an)*gl*3.1,y-Math.sin(an)*gl*2.8),p(x,y)),colors[0],gl*.37,f*(.31+rand(i+853)*.61));
   if(q!=='low'&&i%3===0)faceted(c,{x,y},gl,an+u,colors[0],colors[2],.84*f);
 }
}
// Small, local light pool: the map never flashes and no asset needs loading.
function scattering(c,o,r,colors,strength){
 const g=c.createRadialGradient(o.x,o.y,0,o.x,o.y,r);
 g.addColorStop(0,rgba(colors[0],.26));g.addColorStop(.28,rgba(colors[0],.12));g.addColorStop(1,rgba(colors[0],0));
 fill(c,c=>c.ellipse(o.x,o.y,r,r*.63,0,0,T),g,strength);
}
function prism(c,x,y,size,a,pal,alpha){
 const si=Math.sin(a),co=Math.cos(a);
 const A=p(x+co*size,y+si*size),B=p(x-si*size*.38,y+co*size*.38);
 const C=p(x-co*size*.6,y-si*size*.6),D=p(x+si*size*.24,y-co*size*.24),H=p(x+size*.07,y-size*.045);
 const tri=(a,b,d,col,k)=>fill(c,c=>{c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.lineTo(d.x,d.y);c.closePath();},col,alpha*k);
 tri(A,B,H,pal[2],.83);tri(B,C,H,pal[1],.96);tri(C,D,H,pal[0],.88);tri(D,A,H,pal[0],.95);
 stroke(c,c=>line(c,D,A),pal[2],.72,alpha*.78);
}
function ember(c,x,y,d,a,pal,alpha){
 const dx=Math.cos(a),dy=Math.sin(a),tx=x-dx*d*2.7,ty=y-dy*d*2.7;
 fill(c,c=>{c.moveTo(tx,ty);c.quadraticCurveTo(x-dy*d*.64,y+dx*d*.64,x,y);c.quadraticCurveTo(x+dy*d*.25,y-dx*d*.25,tx,ty);},pal[0],alpha*.9);
 fill(c,c=>c.ellipse(x,y,d*.4,d*.18,a,0,T),pal[2],alpha*.92);
}
function chargeAlong(c,shape,end,u,r,thick,pal,alpha,n){
 // Two pulses chase the leading edge. Every sample follows the same path as the core.
 for(let j=0;j<2;j++){
  const to=end*(.5+((u*2.5+j*.44)%1)*.48);
  const from=Math.max(0,to-(j===0?.17:.1));
  const a=shape(from),b=shape(to),g=c.createLinearGradient(a.x,a.y,b.x,b.y);
  g.addColorStop(0,rgba(pal[1],0));g.addColorStop(.62,rgba(pal[0],.78));g.addColorStop(1,rgba(pal[2],.94));
  stroke(c,c=>trace(c,shape,n,from,to),g,thick*(j===0?1.9:1.1),alpha*.9);
  lens(c,b,r*.11,pal,alpha*.66,'high');
 }
}
function contact(c,at,r,colors,t,angle,q,style,heavy){
 const life=1-S(t),d=Math.max(1,r);
 if(q!=='low'&&style!=='mist')scattering(c,at,d*(1.4+t*.69),colors,life*(heavy?.92:.58));
 if(style==='wave'||style==='mist'||style==='flare')
  radial(c,at,d,colors,t,angle,style==='wave'?2.9:2.25,.8,q,heavy?2:1);
 else {
  lens(c,at,d*(.55+t*.56),colors,life*(heavy?.96:.68),q);
  const n=q==='low'?4:heavy?12:8;
  for(let i=0;i<n;i++){
   const seed=740+i*47, ar=angle+(rand(seed)-.5)*(heavy?3.1:1.9);
   const travel=d*E(t)*(.37+.91*rand(seed+2)), yRatio=style==='ember'?.48:.62;
   const x=at.x+Math.cos(ar)*travel, y=at.y+Math.sin(ar)*travel*yRatio+d*.18*t*t;
   const size=d*(.03+.08*rand(seed+4))*(1-t*.37);
   const col=i%3===0?colors[0]:colors[2];
   if(style==='shard'&&q!=='low')prism(c,x,y,size*1.5,ar+t,colors,life*.95);
   else if(style==='ember'&&q!=='low')ember(c,x,y,size,ar,colors,life*.96);
   else stroke(c,c=>{c.moveTo(x-Math.cos(ar)*size*2.3,y-Math.sin(ar)*size);
   c.lineTo(x,y);if(style==='branch'&&i%2===0)c.lineTo(x-size*.47,y+size*.52);},col,size*(heavy?.35:.27),life*.85);
  }
 }
 if(style==='branch'&&heavy&&q!=='low'){
  const rr=d*(.29+.85*E(t));
  stroke(c,c=>c.ellipse(at.x,at.y,rr,rr*.41,angle*.15,angle-.6,angle+T-.82),colors[0],1.35,life*.67);
  for(let i=0;i<4;i++){
   const aa=angle+i*1.61+t*.47,px=at.x+Math.cos(aa)*rr,py=at.y+Math.sin(aa)*rr*.42;
   stroke(c,c=>{c.moveTo(px,py);c.lineTo(px+Math.cos(aa+.8)*d*.08,py+Math.sin(aa+.8)*d*.08);c.lineTo(px+Math.cos(aa)*d*.13,py+Math.sin(aa)*d*.09);},colors[2],.82,life*.76);
  }
 }
 if(t<.25&&q!=='low'){
  const dash=d*(heavy?.37:.23)*(1+t*3);
  stroke(c,c=>{c.moveTo(at.x-dash,at.y);c.lineTo(at.x+dash,at.y);c.moveTo(at.x,at.y-dash*.66);c.lineTo(at.x,at.y+dash*.66);},colors[2],heavy?1.8:1.05,(1-t*4)*.8);
 }
}
function lashes(c,f,t,r,a,b,ms,colors){
 const angle=Math.atan2(b.y-a.y,b.x-a.x), dx=Math.cos(angle),dy=Math.sin(angle),mag=Math.max(1,Math.hypot(b.x-a.x,b.y-a.y));
 const [snap,residue,reach,style]=surfaces[f.material]||surfaces.arcane;
 const q=f.quality, low=q==='low', full=q==='high', n=low?15:full?38:27;
 for(let i=0;i<t.count;i++){
   const separation=t.count===1?0:i/(t.count-1)-.5, lane=i%2?-1:1;
   const window=t.endMs-t.startMs, offset=i*Math.min(142,window*.16);
   const u=f.reduced?.65:U((ms-t.startMs-offset)/(window-offset*.61));
   if(!f.reduced&&(ms<t.startMs+offset||u>=1))continue;
   const heavy=i%2===1, hit=U(snap+(heavy?.045:0),.39,.72), approach=U(u/hit);
   const extent=f.reduced?1:u<hit?curveOf(t.motion,approach):1-.76*S((u-hit)/(1-hit));
   const grip=separation*r*.23, gripX=a.x-dy*grip,gripY=a.y+dx*grip;
   const side=(t.count===1?1:Math.sign(separation)||lane);
   const openness=(t.motion==='sweep'?.34:t.motion==='orbit'?.58:1);
   const amplitude=(r*.57+mag*.16)*t.spread*(t.count===1?.73:.9+Math.abs(separation)*.84)*openness*reach*(heavy?1.12:.8);
   const fade=f.reduced?.84:Math.min(1,u*11+.3)*(1-S((u-.72)/.28));
   const zap=f.reduced?0:ms*.012;
   const shape=(at)=>{
    const curve=Math.sin(P*at)**.76, bend=side*amplitude*curve*(f.reduced?1:.77+.25*Math.sin(u*5+at*3+i*.8));
    const kink=Math.sin(at*T*(t.motion==='snap'?1.8:1.25)+zap+i*.91)*r*.105*curve*U(u*2.5);
    const x=mix(gripX,b.x,at)-dy*(bend+kink), y=mix(gripY,b.y,at)+dx*(bend+kink);
    return {x,y};
   };
   const thick=r*.045*t.width*(heavy?1.04:.74);
   const sheen=c.createLinearGradient(gripX,gripY,b.x+dx*.01,b.y+dy*.01);sheen.addColorStop(0,colors[1]);sheen.addColorStop(.43,colors[0]);sheen.addColorStop(1,colors[2]);
   if(!low){
    stroke(c,c=>trace(c,shape,n,0,extent),colors[1],Math.max(3,thick*(3.7+t.glow*2.7)),fade*(.19+t.glow*.19));
    stroke(c,c=>trace(c,shape,n,0,extent),colors[0],thick*2.65,fade*.42);
   }
   stroke(c,c=>trace(c,shape,n,0,extent),sheen,thick*1.53,fade*.97);
   stroke(c,c=>trace(c,shape,n,extent*.54,extent),colors[2],thick*.47,fade*.94);
   if(t.glow>0&&style==='branch'&&!low&&!f.reduced&&extent>.12)chargeAlong(c,shape,extent,u,r,thick,colors,fade,full?9:6);
   const activeFine=t.particles!==false&&extent>.17?(style==='branch'?(low?2:full?7:4):(low?0:3)):0;
   for(let k=0;k<activeFine;k++){
    const u2=extent*(.21+k/activeFine*.73), start=shape(u2), branch=shape(U(u2+.082)), t2=side*(.7+rand(k+48)*.3);
    const middle={x:mix(start.x,branch.x,.62)-dy*r*.118*t2,y:mix(start.y,branch.y,.62)+dx*r*.118*t2};
    const end={x:branch.x-dy*r*.21*t2,y:branch.y+dx*r*.21*t2};
    if(k%2===0||!f.reduced)stroke(c,c=>{c.moveTo(start.x,start.y);c.lineTo(middle.x,middle.y);c.lineTo(end.x,end.y);},k%2?colors[0]:colors[2],Math.max(.64,thick*.4),fade*.69);
    if(style==='branch'&&k%2===0&&!low&&extent>.29){
     const fork=p(middle.x-dy*r*.075*t2+dx*r*.044,middle.y+dx*r*.075*t2+dy*r*.044);
     stroke(c,c=>{c.moveTo(middle.x,middle.y);c.lineTo(fork.x,fork.y);},colors[0],Math.max(.6,thick*.23),fade*.6);
    }
    if(k%3===0&&!low)faceted(c,end,r*.032,angle+t2,colors[0],colors[2],fade*.66);
   }
   const tip=shape(extent);
   if(t.glow>0)lens(c,tip,r*.24,colors,fade*.81,q);
   if(t.particles!==false&&!f.reduced&&u>=hit&&u<hit+residue+.21)contact(c,b,r*(heavy?.72:.44),colors,U((u-hit)/(residue+.21)),angle+side*.39,q,style,heavy);
 }
}
function focusMuzzle(a,b,r){
 const angle=Math.atan2(b.y-a.y,b.x-a.x),d=Math.min(r*.62,Math.hypot(b.x-a.x,b.y-a.y)*.26);
 return p(a.x+Math.cos(angle)*d,a.y+Math.sin(angle)*d);
}
function sigil(c,x,y,r,colors,opacity,time){
 if(r<2||opacity<.004)return;
 stroke(c,c=>c.arc(x,y,r,time,time+T),colors[0],.75,opacity*.62);
 for(let i=0;i<4;i++){
  const a=time+i*P*.5,dx=Math.cos(a),dy=Math.sin(a);
  stroke(c,c=>{c.moveTo(x+dx*r*.8,y+dy*r*.8);c.lineTo(x+dx*r*1.21,y+dy*r*1.21);},colors[2],.85,opacity*.78);
 }
}
function conjuredFocus(c,origin,end,R,colors,t,elapsed,chargeAt,shotAt,q,reduced){
 const start=focusMuzzle(origin,end,R),angle=Math.atan2(end.y-origin.y,end.x-origin.x),live=U((elapsed-t.startMs)/Math.max(1,chargeAt-t.startMs)),
 flash=U(1-Math.abs(elapsed-shotAt)/100),tail=1-S(U((elapsed-shotAt+12)/Math.max(70,t.endMs-shotAt))),
 alpha=(reduced?.82:(.09+.91*S(live))*tail),r=Math.min(R*.66,52);
 if(alpha<.005)return;
 const retreat=flash*r*.12;
 c.save();c.translate(origin.x-Math.cos(angle)*retreat,origin.y-Math.sin(angle)*retreat);c.rotate(angle);
 const shell=c.createLinearGradient(-r*.53,r*.45,r*.96,-r*.19);
 shell.addColorStop(0,rgba(colors[1],.93));shell.addColorStop(.48,rgba(colors[0],.66));shell.addColorStop(1,rgba(colors[2],.82));
 const outline=c=>{
  c.moveTo(-r*.82,-r*.11);c.lineTo(-r*.59,-r*.27);c.lineTo(-r*.18,-r*.31);
  c.lineTo(r*.1,-r*.19);c.lineTo(r*.73,-r*.17);c.lineTo(r*.9,-r*.1);c.lineTo(r*.9,r*.10);
  c.lineTo(r*.53,r*.16);c.lineTo(r*.06,r*.15);c.lineTo(-r*.06,r*.23);c.lineTo(-r*.28,r*.24);
  c.lineTo(-r*.42,r*.47);c.lineTo(-r*.71,r*.42);c.lineTo(-r*.55,r*.14);c.lineTo(-r*.8,r*.1);c.closePath();
 };
 if(q!=='low')stroke(c,outline,colors[0],r*.12,alpha*.24);
 fill(c,outline,shell,alpha*.72);stroke(c,outline,colors[2],Math.max(.9,r*.025),alpha*.92);
 stroke(c,c=>{c.moveTo(-r*.62,-r*.12);c.quadraticCurveTo(-r*.32,-r*.25,r*.05,-r*.1);c.lineTo(r*.76,-r*.09);},colors[0],r*.044,alpha);
 stroke(c,c=>{c.moveTo(-r*.34,r*.14);c.lineTo(-r*.11,r*.045);c.lineTo(r*.62,r*.045);},colors[2],r*.026,alpha*.76);
 sigil(c,-r*.28,-r*.038,r*.139,colors,alpha,reduced?0:elapsed*.004);
 if(q!=='low'&&!reduced){
  if(t.glow>0)lens(c,p(.54*r,0),r*.72,colors,alpha*(.22+.66*live),q);
  for(let j=0;j<(t.particles===false?0:9);j++){
   const theta=elapsed*.006+j*T/9,rad=r*(.12+.64*(1-live))* (.65+rand(j+360)*.52);
   const x=r*.61+Math.cos(theta)*rad,y=Math.sin(theta)*rad*.55;
   faceted(c,p(x,y),r*(.022+rand(j+301)*.025),theta,colors[0],colors[2],alpha*.62);
  }
 }
 c.restore();
 if(flash>.02&&!reduced&&t.glow>0){
  lens(c,start,r*(.5+flash*.52),colors,flash*.92,q);
  sigil(c,start.x,start.y,r*(.1+.34*(1-flash)),colors,flash*.72,angle);
 }
}
function projectileTrail(c,a,b,R,t,ms,colors,f,restruck){
 const q=f.quality,low=q==='low',angle=Math.atan2(b.y-a.y,b.x-a.x),dx=Math.cos(angle),dy=Math.sin(angle);
 const length=Math.max(1,Math.hypot(b.x-a.x,b.y-a.y));
 const span=t.endMs-t.startMs, gap=t.count>1?Math.min(48,span*.27/(t.count-1)):0;
 const base=span-gap*(t.count-1);
 for(let j=0;j<t.count;j++){
  const age=ms-t.startMs-j*gap;if(age<0||age>base)continue;
  const u=f.reduced?.92:U(age/base),offset=(j-(t.count-1)/2)*R*.26*t.spread;
  const tail=Math.min(.64,Math.max(.08,(R*(restruck?2.01:1.52))/length)),begin=Math.max(0,u-tail);
  const path=v=>{
   // Long- and short-range geometry is deterministic for every client. A
   // straight shot does not wiggle with time; separated lanes converge on the
   // same destination. Sweep is an arc, drift two bounded zigzag turns.
   const w=Math.sin(P*v), amplitude=Math.min(R*1.12,length*.24)*t.spread;
   let bend=0;
   if(t.motion==='sweep')bend=w*amplitude;
   else if(t.motion==='drift'){const leg=v*6,tri=1-4*Math.abs(leg-Math.floor(leg)-.5);bend=tri*w*amplitude*.46;}
   else if(t.motion==='orbit')bend=Math.sin(T*v*(f.composed?2.5:1))*w*amplitude*(f.composed?.88:.57);
   else if(t.motion==='gather')bend=w*amplitude*.3;
   const d=offset*w+bend;
   return p(mix(a.x,b.x,v)-dy*d,mix(a.y,b.y,v)+dx*d);
  };
  const head=path(u),back=path(begin),gradient=c.createLinearGradient(back.x,back.y,head.x+dx*.01,head.y+dy*.01);
  gradient.addColorStop(0,rgba(colors[1],0));gradient.addColorStop(.38,rgba(colors[0],.31));
  gradient.addColorStop(.76,rgba(colors[0],.94));gradient.addColorStop(1,rgba(colors[2],1));
  if(t.trail!==false){
   if(!low&&(t.glow>0||!f.composed))stroke(c,c=>trace(c,path,13,begin,u),gradient,R*.18*t.width,.39);
   stroke(c,c=>trace(c,path,low?6:14,begin,u),gradient,R*.083*t.width,.91);
   stroke(c,c=>trace(c,path,low?4:10,mix(begin,u,.38),u),colors[2],R*.022*t.width,.86);
  }
  const tangent=path(Math.max(0,u-.02)),direction=Math.atan2(head.y-tangent.y,head.x-tangent.x);
  if(t.glow>0||!f.composed)lens(c,head,R*(restruck?.31:.23)*t.width,colors,.89,q);
  if(f.composed&&t.shape!=='classic')symbol(c,head,R*.22*t.width,direction,colors,.98,t.shape,q,t.glow,u);
  else faceted(c,head,R*.107*t.width,angle,colors[0],colors[2],.95);
  if(t.particles!==false&&!low&&!f.reduced&&u>.03){
   for(let i=0;i<(q==='high'?7:4);i++){
    const v=mix(begin,u,(i+.5)/(q==='high'?7:4)),o=path(v);
    const side=i%2?-1:1,d=R*(.018+rand(i+807)*.18)*side*Math.sin(ms*.014+i*.91);
    stroke(c,c=>line(c,p(o.x-dy*d-dx*R*.075,o.y+dx*d-dy*R*.075),p(o.x-dy*d,o.y+dx*d)),colors[i%3?0:2],.65,.26+rand(i+746)*.46);
   }
  }
 }
}
function sweepSlash(c,a,b,r,colors,u,q,material,reduced){
 const angle=Math.atan2(b.y-a.y,b.x-a.x);
 const reach=Math.min(Math.hypot(b.x-a.x,b.y-a.y),r*1.27);
 const center=p(a.x+Math.cos(angle)*reach*.38,a.y+Math.sin(angle)*reach*.38);
 const s=u<.55?S(u/.55):1,fade=(1-S(U((u-.48)/.52)))*Math.min(1,u*8+.16);
 const radius=Math.max(6,reach*.55+r*.39);
 const start=angle-1.54,end=start+Math.max(.06,3.08*s);
 const a0=Math.max(start,end-1.82);
 const head=p(center.x+Math.cos(end)*radius,center.y+Math.sin(end)*radius);
 const back=p(center.x+Math.cos(a0)*radius,center.y+Math.sin(a0)*radius);
 const gradient=c.createLinearGradient(back.x,back.y,head.x,head.y);
 gradient.addColorStop(0,rgba(colors[1],0));gradient.addColorStop(.42,rgba(colors[0],.70));gradient.addColorStop(1,rgba(colors[2],.97));
 if(q!=='low'){
  stroke(c,c=>c.arc(center.x,center.y,radius,a0,end),colors[1],r*.21,fade*.45);
  stroke(c,c=>c.arc(center.x,center.y,radius*.91,a0,end),gradient,r*.1,fade*.66);
  lens(c,head,r*.32,colors,fade*.72,q);
 }
 stroke(c,c=>c.arc(center.x,center.y,radius,a0,end),gradient,r*.098,fade*.95);
 stroke(c,c=>c.arc(center.x,center.y,radius*1.015,a0+(end-a0)*.44,end),colors[2],r*.023,fade*.89);
 if(!reduced&&u>.42&&u<.86){
  const hit=p(a.x+Math.cos(angle)*reach,a.y+Math.sin(angle)*reach);
  contact(c,hit,r*.69,colors,U((u-.42)/.44),angle,q,material,true);
 }
}
// Original, analytic geometry. The new director builds a timeline from these
// primitives; a shape does not look up a stock animation or image.
function poly(c,r,n,rotation=0,inner=1){
 for(let i=0;i<n;i++){const a=rotation+i*T/n,rr=r*(i%2?inner:1);(i?c.lineTo:c.moveTo).call(c,Math.cos(a)*rr,Math.sin(a)*rr);}c.closePath();
}
function symbol(c,at,r,a,colors,opacity,kind,q,glow=0,time=0){
 r=Math.max(1,r);if(opacity<.004)return;
 if(glow>0)lens(c,at,r*2.15,colors,opacity*glow*.72,q);
 c.save();c.translate(at.x,at.y);c.rotate(a);
 const body=fn=>{
  let surface=colors[0];
  if(q!=='low'){surface=c.createLinearGradient(-r,-r*.75,r,r*.73);surface.addColorStop(0,colors[1]);surface.addColorStop(.32,colors[0]);surface.addColorStop(.65,colors[2]);surface.addColorStop(.86,colors[0]);surface.addColorStop(1,colors[1]);}
  fill(c,fn,surface,opacity*.91);stroke(c,fn,colors[2],Math.max(.65,r*.065),opacity*.92);
 };
 const detail=(fn,size=.07)=>stroke(c,fn,colors[1],Math.max(.65,r*size),opacity*.84);
 if(kind==='orb'||kind==='circle'){
  const g=c.createRadialGradient(-r*.22,-r*.28,0,0,0,r);
  g.addColorStop(0,colors[2]);g.addColorStop(.43,colors[0]);g.addColorStop(1,colors[1]);
  fill(c,c=>c.arc(0,0,r,0,T),g,opacity);
  stroke(c,c=>c.arc(0,0,r*.91,-2.4,-.58),colors[2],Math.max(.6,r*.09),opacity*.94);
 }else if(kind==='spear'){
  body(c=>{c.moveTo(r*1.9,0);c.lineTo(-r*.28,-r*.42);c.lineTo(-r*.08,-r*.13);c.lineTo(-r*1.58,-r*.10);c.lineTo(-r*1.58,r*.10);c.lineTo(-r*.08,r*.13);c.lineTo(-r*.28,r*.42);c.closePath();});
  stroke(c,c=>line(c,p(-r*1.5,0),p(r*1.72,0)),colors[2],Math.max(.7,r*.055),opacity);
 }else if(kind==='crescent'){
  body(c=>{c.moveTo(r*.65,-r*.91);c.bezierCurveTo(-r*1.33,-r*.87,-r*1.33,r*.87,r*.65,r*.91);c.bezierCurveTo(-r*.13,r*.3,-r*.13,-r*.3,r*.65,-r*.91);c.closePath();});
 }else if(kind==='star'||kind==='rune'||kind==='hex'){
  const n=kind==='star'?10:kind==='hex'?6:8;
  body(c=>poly(c,r,n,-P/2,kind==='star'?.38:kind==='rune'?.52:1));
  detail(c=>poly(c,r*.48,kind==='hex'?3:4,P/4));
 }else if(kind==='petal'||kind==='feather'){
  body(c=>{c.moveTo(r,0);c.bezierCurveTo(r*.13,-r*.88,-r*.96,-r*.55,-r,0);c.bezierCurveTo(-r*.96,r*.55,r*.13,r*.88,r,0);c.closePath();});
  detail(c=>{line(c,p(-r*.78,0),p(r*.76,0));if(kind==='feather')for(let i=0;i<4;i++){const x=-r*.55+i*r*.32;line(c,p(x,0),p(x+r*.22,-r*.32));line(c,p(x,0),p(x+r*.22,r*.32));}});
 }else if(kind==='butterfly'||kind==='wing'){
  const flap=.72+.28*Math.cos(time*T*3);
  const sides=kind==='wing'?[1]:[-1,1];
  for(const side of sides){
    const x=side*r*flap;
    body(c=>{c.moveTo(0,0);c.bezierCurveTo(x*.35,-r*1.25,x*1.6,-r*1.18,x*1.16,-r*.18);c.bezierCurveTo(x*1.45,r*.75,x*.62,r*.97,0,0);c.closePath();});
    detail(c=>{c.moveTo(0,0);c.quadraticCurveTo(x*.48,-r*.81,x*1.02,-r*.68);c.moveTo(0,0);c.quadraticCurveTo(x*.56,r*.36,x*.95,r*.36);});
  }
  if(kind==='butterfly')stroke(c,c=>line(c,p(0,-r*.55),p(0,r*.60)),colors[2],Math.max(.65,r*.12),opacity);
 }else if(kind==='eye'){
  body(c=>{c.moveTo(-r,0);c.quadraticCurveTo(0,-r*1.16,r,0);c.quadraticCurveTo(0,r*1.16,-r,0);c.closePath();});
  fill(c,c=>c.ellipse(0,0,r*.28,r*.43,0,0,T),colors[1],opacity);
  fill(c,c=>c.arc(-r*.09,-r*.12,r*.09,0,T),colors[2],opacity);
 }else if(kind==='skull'){
  body(c=>{c.moveTo(-r*.55,r*.32);c.bezierCurveTo(-r*1.12,-r*.20,-r*.75,-r,r*0,-r);c.bezierCurveTo(r*.92,-r,r*1.1,-r*.26,r*.57,r*.32);c.lineTo(r*.40,r*.76);c.lineTo(-r*.40,r*.76);c.closePath();});
  for(const side of [-1,1])fill(c,c=>c.ellipse(side*r*.37,-r*.14,r*.21,r*.25,0,0,T),colors[1],opacity);
  detail(c=>{line(c,p(-r*.38,r*.48),p(r*.38,r*.48));for(const x of [-.18,0,.18])line(c,p(x*r,r*.42),p(x*r,r*.73));});
 }else if(kind==='flame'){
  body(c=>{c.moveTo(r*1.12,0);c.bezierCurveTo(-r*.28,-r*.26,-r*.36,-r*.88,-r*.73,-r*.49);c.bezierCurveTo(-r*.45,-r*.12,-r*1.28,-r*.12,-r*.70,r*.46);c.bezierCurveTo(-r*.14,r*.89,r*.51,r*.35,r*1.12,0);c.closePath();});
  fill(c,c=>{c.moveTo(r*.75,0);c.quadraticCurveTo(-r*.30,-r*.28,-r*.52,0);c.quadraticCurveTo(-r*.12,r*.36,r*.75,0);},colors[2],opacity*.89);
 }else{
  body(c=>poly(c,r,4,0));detail(c=>line(c,p(-r*.74,0),p(r*.74,0)));
 }
 c.restore();
}
function composedLayer(c,recipe,t,a,b,R,ms,colors,frame){
 const q=frame.quality||'normal',low=q==='low',reduced=frame.reduced,u=reduced?.58:U((ms-t.startMs)/(t.endMs-t.startMs));
 const fade=Math.min(1,u*7+.10)*(1-S((u-.76)/.24)),r=R*t.width,angle=Math.atan2(b.y-a.y,b.x-a.x);
 const dx=Math.cos(angle),dy=Math.sin(angle),center=t.anchor==='origin'?a:t.anchor==='line'?p((a.x+b.x)/2,(a.y+b.y)/2):b;
 const deco=(kind,at,n,rr,aa=0)=>symbol(c,at,rr,aa,colors,fade,kind,q,t.glow,u);
 const shape=t.shape==='classic'?'diamond':t.shape;
 if(t.kind==='projectile'){projectileTrail(c,a,b,R,t,ms,colors,{...frame,composed:true},false);return true;}
 if(t.kind==='beam'){
  const end=p(mix(a.x,b.x,E(Math.min(1,u*3))),mix(a.y,b.y,E(Math.min(1,u*3))));
  for(let j=0;j<t.count;j++){
   const off=(j-(t.count-1)/2)*r*.16,pa=p(a.x-dy*off,a.y+dx*off),pb=p(end.x-dy*off,end.y+dx*off);
   const path=v=>p(mix(pa.x,pb.x,v)-dy*Math.sin(T*v*3+u*T)*Math.sin(P*v)*r*.045*t.spread,mix(pa.y,pb.y,v)+dx*Math.sin(T*v*3+u*T)*Math.sin(P*v)*r*.045*t.spread);
   if(!low&&t.glow>0)stroke(c,c=>trace(c,path,20,0,1),colors[1],r*.46*t.glow,fade*.4);
   stroke(c,c=>trace(c,path,low?8:24,0,1),colors[0],r*.12,fade*.91);
   stroke(c,c=>trace(c,path,low?8:24,0,1),colors[2],r*.027,fade);
   if(t.particles&&!reduced)for(let i=0;i<(low?3:8);i++){const at=path((i*.13+u)%1);deco(shape,at,i,r*.04,angle);}
  }return true;
 }
 if(t.kind==='cone'){
  const reach=Math.min(Math.max(R*.55,Math.hypot(b.x-a.x,b.y-a.y)),R*7)*(.14+.86*E(u)),spread=.32+.45*t.spread;
  const fan=c=>{c.moveTo(a.x,a.y);c.arc(a.x,a.y,reach,angle-spread,angle+spread);c.closePath();};
  const g=c.createRadialGradient(a.x,a.y,0,a.x,a.y,Math.max(2,reach));g.addColorStop(0,rgba(colors[2],.8));g.addColorStop(.35,rgba(colors[0],.45));g.addColorStop(1,rgba(colors[1],.05));
  fill(c,fan,g,fade*(.5+t.glow*.5));stroke(c,fan,colors[0],Math.max(.7,r*.022),fade*.6);
  const n=low?5:12;
  for(let i=0;i<n;i++){
   const v=(i+.5)/n,aa=angle-spread+2*spread*v,dd=reach*(.48+.52*Math.sin(P*v));
   stroke(c,c=>{c.moveTo(a.x,a.y);c.quadraticCurveTo(a.x+Math.cos(aa+.11)*dd*.55,a.y+Math.sin(aa+.11)*dd*.55,a.x+Math.cos(aa)*dd,a.y+Math.sin(aa)*dd);},i%3?colors[0]:colors[2],r*.026,fade*.66);
   if(t.particles){const at=p(a.x+Math.cos(aa)*dd*(.6+.32*rand(i+45)),a.y+Math.sin(aa)*dd*(.6+.32*rand(i+45)));deco(t.shape==='classic'?'flame':shape,at,i,r*.09,aa);}
  }return true;
 }
 if(t.kind==='glyph'){
  const rr=r*(.55+.42*E(u))/Math.sqrt(t.count),spin=reduced?0:u*P*.65;
  for(let gi=0;gi<t.count;gi++){
    const aa=gi*T/t.count+spin, cc=t.count===1?center:p(center.x+Math.cos(aa)*r*.5,center.y+Math.sin(aa)*r*.5);
    if(t.glow>0)lens(c,cc,rr*1.45,colors,fade*t.glow,q);
    c.save();c.translate(cc.x,cc.y);c.rotate(spin);
    for(const k of [.71,.88,1])stroke(c,c=>c.arc(0,0,rr*k,0,T),k===.88?colors[1]:colors[0],Math.max(.55,rr*.018),fade*.8);
    stroke(c,c=>poly(c,rr*.69,6,-P/2),colors[2],Math.max(.55,rr*.021),fade*.85);
    stroke(c,c=>poly(c,rr*.69,3,P/2),colors[2],Math.max(.55,rr*.018),fade*.8);
    const ticks=low||t.count>4?4:8;
    for(let i=0;i<ticks;i++){const an=i*T/ticks;const at=p(Math.cos(an)*rr*.81,Math.sin(an)*rr*.81);if(t.particles&&t.count<=4)symbol(c,at,rr*.07,an,colors,fade,shape==='diamond'?'rune':shape,q,0,u);else stroke(c,c=>line(c,at,p(Math.cos(an)*rr*.92,Math.sin(an)*rr*.92)),colors[2],.8,fade);}
    c.restore();
  }return true;
 }
 if(t.kind==='vortex'){
  const arms=Math.min(5,Math.max(2,t.count+1)),spin=reduced?0:u*T*1.25;
  for(let j=0;j<arms;j++){
   const path=v=>{const rr=r*(.1+.88*v)*E(Math.min(1,u*3)),an=spin+j*T/arms+v*T*.94;return p(center.x+Math.cos(an)*rr,center.y+Math.sin(an)*rr*.84);};
   if(t.glow>0&&!low)stroke(c,c=>trace(c,path,24,0,1),colors[1],r*.16,fade*.4);
   stroke(c,c=>trace(c,path,low?12:32,0,1),colors[0],r*.075,fade*.78);stroke(c,c=>trace(c,path,20,.32,.95),colors[2],r*.02,fade*.86);
   if(t.particles)deco(shape,path(.81),j,r*.075,spin);
  }return true;
 }
 if(t.kind==='portal'){
  const rr=r*(.30+.63*E(Math.min(1,u*2.4))),spin=reduced?0:u*T;
  if(t.glow>0)lens(c,center,rr*1.77,colors,fade*t.glow,q);
  const portalPath=c=>c.ellipse(center.x,center.y,rr,rr*.68,0,0,T);
  if(!low){
   const g=c.createRadialGradient(center.x,center.y,0,center.x,center.y,rr);
   g.addColorStop(0,rgba(colors[1],.14));g.addColorStop(.51,rgba(colors[1],.65));g.addColorStop(.83,rgba(colors[0],.30));g.addColorStop(1,rgba(colors[1],.3));
   fill(c,portalPath,g,fade);
   for(let j=0;j<3;j++)stroke(c,c=>c.ellipse(center.x,center.y,rr*(.92+j*.045),rr*.68*(.92+j*.045),0,spin*(j%2?1:-1)+j*.7,spin*(j%2?1:-1)+j*.7+T*.68),colors[j%2?2:0],Math.max(.6,r*(.10-j*.026)),fade*(.15+j*.08)*t.glow);
  }else fill(c,portalPath,colors[1],fade*.42);
  for(const k of [.84,1,1.07])stroke(c,c=>c.ellipse(center.x,center.y,rr*k,rr*.68*k,0,spin,spin+T*.90),k===1?colors[2]:colors[0],Math.max(.7,r*(k===1?.055:.023)),fade*.89);
  if(t.particles)for(let i=0;i<(low?5:10);i++){const aa=spin+i*T/(low?5:10),d=rr*(1.04+.16*rand(i+19));const at=p(center.x+Math.cos(aa)*d,center.y+Math.sin(aa)*d*.68);if(t.trail&&!low)stroke(c,c=>line(c,p(center.x+Math.cos(aa-.13)*d*.96,center.y+Math.sin(aa-.13)*d*.66),at),colors[0],r*.015,fade*.64);deco(shape,at,i,r*.038,aa);}
  return true;
 }
 if(t.kind==='orbit'||t.kind==='scatter'||t.kind==='figure'){
  const n=t.count;
  for(let i=0;i<n;i++){
   const aa=i*T/n+(reduced?0:t.kind==='orbit'?u*T*1.03:t.kind==='scatter'?i*.15:u*.24);
   const dist=t.kind==='orbit'?r*(.57+.25*E(u))*t.spread:t.kind==='scatter'?r*(t.motion==='gather'?1-E(u):E(u))*(.48+.52*rand(i+631))*t.spread:n===1?0:r*.38*Math.min(1,n/2);
   let at=p(center.x+Math.cos(aa)*dist,center.y+Math.sin(aa)*dist*.82);
   if(t.kind==='figure'&&t.shape==='wing'&&n===2){at=p(center.x+(i===0?-1:1)*r*.44,center.y-r*.14);}
   const size=t.kind==='figure'?r*(n===1?.45:n===2?.37:.23):t.kind==='scatter'?r*.11:r*.16;
   const direction=t.kind==='figure'?(t.shape==='wing'&&i===0?P:0):aa+(t.kind==='orbit'?P*.5:0);
   if(t.trail&&t.kind!=='figure'&&!reduced)stroke(c,c=>{const prev=aa-.38;c.moveTo(center.x+Math.cos(prev)*dist*.85,center.y+Math.sin(prev)*dist*.7);c.lineTo(at.x,at.y);},colors[0],r*.025,fade*.42);
   if(t.kind==='figure'||t.kind==='orbit'||t.particles)symbol(c,at,size,direction,colors,fade,shape,q,t.glow,u);
  }return true;
 }
 // New composition can deliberately omit the particles or glow of auxiliary
 // legacy tracks. In normal use the original, detailed punch/whip remain.
 if((!t.particles||t.glow===0)&&['ring','aura','impact','shower','barrier'].includes(t.kind)){
  if(t.kind==='barrier'){stroke(c,c=>line(c,a,b),colors[0],r*.075,fade);return true;}
  if(t.kind==='shower'&&!t.particles)return true;
  stroke(c,c=>c.ellipse(center.x,center.y,r*(.28+.65*E(u)),r*(.28+.65*E(u))*.72,0,0,T),colors[0],r*.035,fade);return true;
 }
 return false;
}
function tracks(c,recipe,f){
 const ms=f.elapsed, pts=f.points||[];
 if(!pts.length||ms<0||ms>=recipe.durationMs)return false;
 if(!pts.every(o=>Number.isFinite(o.x)&&Number.isFinite(o.y)))return false;
 const a=pts[0],b=pts.at(-1),R=U(f.radius||65,12,175),angle=Math.atan2(b.y-a.y,b.x-a.x),q=f.quality||'normal';
 const firstShot=recipe.tracks.find(x=>x.kind==='projectile');
 const summoned=recipe.tracks.some(x=>x.kind==='conjure');
 c.save();c.globalAlpha*=U(f.alpha??1);c.lineCap='round';c.lineJoin='round';
 for(const t of recipe.tracks){
   if(ms<t.startMs||ms>=t.endMs)continue;
   const material=t.material||recipe.material,colors=t.palette||recipe.palette,frame={...f,material,composed:recipe.version===2};
   const [snap,residue,reach,style]=surfaces[material]||surfaces.arcane;
   if(recipe.version===2&&t.kind!=='projectile'&&composedLayer(c,recipe,t,a,b,R,ms,colors,frame))continue;
   const u=f.reduced?.58:U((ms-t.startMs)/(t.endMs-t.startMs)), opacity=Math.min(1,u*7+.12)*(1-S((u-.71)/.29));
   const main=R*t.width, centerAt=recipe.version===2?t.anchor==='origin'?a:t.anchor==='line'?p((a.x+b.x)/2,(a.y+b.y)/2):b:b;
   if(t.kind==='conjure'){const shotAt=firstShot?.startMs??(t.startMs+(t.endMs-t.startMs)*.64);conjuredFocus(c,recipe.version===2?centerAt:a,b,R,colors,t,ms,shotAt,shotAt,q,f.reduced);continue;}
   if(t.kind==='lash'){lashes(c,frame,t,main,a,b,ms,colors);continue;}
   if(t.kind==='slash'){sweepSlash(c,a,b,main,colors,u,q,style,f.reduced);continue;}
   if(t.kind==='strike'){
     const punch=globalThis.FrontiersSocoTeste;
     const max=main*1.93,distance=Math.max(1,Math.hypot(b.x-a.x,b.y-a.y));
     const hit=p(mix(a.x,b.x,Math.min(1,max/distance)),mix(a.y,b.y,Math.min(1,max/distance)));
     if(punch&&material==='fire'){
       punch.render(c,a,hit,{time:u*punch.duration,scale:main*.6,quality:q,reduced:f.reduced,alpha:t.glow,palette:colors,smoke:recipe.tracks.some(t=>t.kind==='smoke')});
     }else{
       const blow=U(snap,.42,.63),v=u<blow?S(u/blow):1-.45*S((u-blow)/(1-blow)),head=p(mix(a.x,hit.x,v),mix(a.y,hit.y,v)); 
       const prev=p(mix(a.x,hit.x,Math.max(0,v-.37)),mix(a.y,hit.y,Math.max(0,v-.37)));
       stroke(c,c=>line(c,prev,head),colors[0],main*.18,opacity*.48);lens(c,head,main*.63,colors,opacity,q);
       faceted(c,head,main*.23,angle,colors[0],colors[2],opacity);
       if(u>=blow&&!f.reduced)contact(c,hit,main*.72*reach,colors,U((u-blow)/(1-blow)),angle,q,style,true);
     }
     continue;
   }
   if(t.kind==='impact'){contact(c,centerAt,main*.88*reach,colors,u,angle,q,style,t.count>1);continue;}
   if(t.kind==='ring'){radial(c,recipe.version===2?centerAt:recipe.form==='EU'?a:b,main,colors,u,angle,t.kind==='ring'?T:1.94*t.spread,t.glow,q,t.count);continue;}
   if(t.kind==='projectile'){
      projectileTrail(c,summoned?focusMuzzle(a,b,R):a,b,R,t,ms,colors,frame,summoned);
      continue;
   }
   if(t.kind==='aura'){
    const center=recipe.version===2?centerAt:recipe.form==='FOCO'?b:a;
    const radius=main*(t.motion==='gather'?mix(1.1,.58,S(u)):mix(.52,.98,E(u)));
    lens(c,center,radius*1.38,colors,opacity*t.glow,q);
    for(let i=0;i<2+t.count;i++){
      const an=i*T/(t.count+2)+(f.reduced?0:u*.63);
      stroke(c,c=>c.ellipse(center.x,center.y,radius,radius*.72,0,an,an+.46+t.spread*.26),colors[i%2?0:2],main*.024,opacity*.78);
      if(q!=='low')faceted(c,p(center.x+Math.cos(an)*radius,center.y+Math.sin(an)*radius*.72),main*.044,an+1,colors[0],colors[2],opacity*.86);
    }
    continue;
   }
   if(t.kind==='barrier'){
     const n=q==='low'?6:10;
     for(let i=0;i<n;i++){
       const v=i/(n-1);if(v>.25+.75*E(u)&&!f.reduced)continue;
       const px=mix(a.x,b.x,v),py=mix(a.y,b.y,v);
       lens(c,p(px,py),main*.29,colors,opacity*.52,q);
       faceted(c,p(px,py),main*(.17+.09*Math.sin(i*2.24)),angle+P*.5,colors[0],colors[2],opacity*.82);
     }
     continue;
   }
   const n=t.kind==='shower'?t.count:Math.min(q==='low'?5:12,2+t.count*2);
   for(let i=0;i<n;i++){
     const k=(i+.5)/n, an=i*2.399+a.x*.0008,rn=main*Math.sqrt(k)*t.spread;
     const x=centerAt.x+Math.cos(an)*rn,y=centerAt.y+Math.sin(an)*rn*.73;
     if(t.kind==='shower'){
       const k2=U((u-k*.48)*1.94),y2=y-main*(1-k2)**2*1.3;
       stroke(c,c=>line(c,p(x-main*.06,y2-main*.28),p(x,y2)),colors[0],main*.025,opacity*.69);
       faceted(c,p(x,y2),main*(.078+.069*k2),an,colors[0],colors[2],opacity);
       if(k2>.79)stroke(c,c=>c.ellipse(x,y,main*.13,main*.056,0,0,T),colors[2],1,opacity*.64);
     }else if(q!=='low'){
       const center=p(x+main*.22*u,y-main*.13*u);
       const radius=main*(.16+.39*E(u)), grad=c.createRadialGradient(center.x,center.y,0,center.x,center.y,radius);
       grad.addColorStop(0,rgba(colors[1],.29));grad.addColorStop(1,rgba(colors[1],0));
       fill(c,c=>c.ellipse(center.x,center.y,radius,radius*.72,0,0,T),grad,opacity*.65);
     }
   }
 }
 c.restore();return true;
}
export const drawStudio=tracks;
