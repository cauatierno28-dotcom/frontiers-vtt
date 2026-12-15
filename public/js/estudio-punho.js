/* Soco de Fogo. Um contato curto, sem projétil. Canvas 2D. */
(function(root){
'use strict';
const TAU=2*Math.PI, PI=Math.PI, B=t=>Math.max(0,Math.min(1,t));
const L=(a,b,t)=>a+(b-a)*t, S=t=>B(t)**2*(3-2*B(t)), O=t=>1-(1-B(t))**3;
const rnd=i=>{const s=Math.sin(i*77.233+11.11)*43758.5453123;return s-Math.floor(s);};
const paint=(c,fn,col,a=1)=>{if(a<.004)return;c.save();c.globalAlpha*=a;c.fillStyle=col;c.beginPath();fn(c);c.fill();c.restore();};
const line=(c,fn,col,width,a=1)=>{if(a<.004)return;c.save();c.globalAlpha*=a;c.strokeStyle=col;c.lineWidth=width;c.beginPath();fn(c);c.stroke();c.restore();};
function ellipse(c,x,y,rx,ry){c.ellipse(x,y,Math.max(.01,rx),Math.max(.01,ry),0,0,TAU);}
function aura(c,x,y,R,alpha){
 const g=c.createRadialGradient(x,y,0,x,y,R);
 g.addColorStop(0,'#ffdeb16f');g.addColorStop(.17,'#ff9a3f56');g.addColorStop(.4,'#ff551837');g.addColorStop(.79,'#e5260a12');g.addColorStop(1,'#e9290e00');
 paint(c,c=>ellipse(c,x,y,R,R*.78),g,alpha);
}
function contour(c){
 c.moveTo(-.88,-.27);c.bezierCurveTo(-.63,-.33,-.55,-.33,-.39,-.53);c.quadraticCurveTo(-.29,-.64,-.10,-.58);
 c.quadraticCurveTo(.05,-.71,.23,-.58);c.quadraticCurveTo(.42,-.66,.55,-.51);c.quadraticCurveTo(.73,-.53,.83,-.35);
 c.quadraticCurveTo(.96,-.20,.88,-.077);c.quadraticCurveTo(.98,.08,.85,.21);c.quadraticCurveTo(.86,.4,.67,.46);
 c.quadraticCurveTo(.55,.62,.37,.57);c.quadraticCurveTo(.23,.73,.035,.59);c.quadraticCurveTo(-.17,.66,-.29,.51);
 c.bezierCurveTo(-.46,.62,-.67,.44,-.62,.26);c.lineTo(-.89,.24);c.quadraticCurveTo(-.96,.02,-.88,-.27);c.closePath();
}
function flame(c,sx,sy,l,w,a,seed,alpha){
 if(l<.003||alpha<.006)return;
 c.save();c.translate(sx,sy);c.rotate(a);
 const g=c.createLinearGradient(-l*.93,0,w*.62,0);
 g.addColorStop(0,'#e8290300');g.addColorStop(.22,'#f52e0875');g.addColorStop(.54,'#ff7719dd');g.addColorStop(.82,'#ffd475ee');g.addColorStop(1,'#fff9d2ee');
 const flick=(rnd(seed+1)-.5)*w*1.2,n=rnd(seed+3), m=rnd(seed+4);
 const outline=c=>{c.moveTo(w*.54,-w*.41);c.bezierCurveTo(-l*.16,-w*.88,-l*.55,-w*.34,-l*.97,flick-w*.22);
  c.quadraticCurveTo(-l*.76,flick+w*.48,-l*.53,-w*.13);
  c.bezierCurveTo(-l*(.47-n*.15),w*.7,-l*(.72+m*.26),w*.47,-l*.25,w*.46);
  c.quadraticCurveTo(w*.07,w*.64,w*.54,-w*.41);c.closePath();};
 paint(c,outline,g,alpha);
 line(c,c=>{c.moveTo(w*.34,-w*.25);c.quadraticCurveTo(-l*.15,-w*.39,-l*.55,flick*.65);},'#fff1a6',Math.max(.011,w*.067),alpha*.46);
 c.restore();
}
function fist(c,x,y,s,stretch,alpha,heat,ms,quality){
 c.save();c.translate(x,y);c.scale(s*stretch,s*(1-.11*(stretch-1)));
 aura(c,0,0,1.46,.86*alpha*heat);
 const flames=quality==='low'?7:16;
 for(let j=0;j<flames;j++){
  const theta=j/flames*TAU, vx=Math.cos(theta),vy=Math.sin(theta);
  const life=.6+.4*Math.sin(ms*.039+j*2.41);
  const rear=.38+.62*Math.max(0,-vx);
  const len=(rear*.72+.26*life)*heat;
  flame(c,vx*.7,vy*.51,len,(.08+.13*rnd(j+71))*heat,theta+PI+(life-.5)*.69,j,alpha*(.76+.24*life));
 }
 const hot=c.createLinearGradient(-.87,.43,.83,-.35);
 hot.addColorStop(0,'#351112');hot.addColorStop(.22,'#7c2216');hot.addColorStop(.49,'#d84d19');hot.addColorStop(.73,'#ffab3e');hot.addColorStop(.92,'#ffed9b');hot.addColorStop(1,'#fff8c6');
 paint(c,contour,hot,alpha);
 line(c,contour,'#ff962d',.16,alpha*.15);line(c,contour,'#ffd081',.041,alpha*.92);
 c.save();c.beginPath();contour(c);c.clip();
 for(let j=0;j<4;j++){
   const y=-.39+j*.265, xx=.49+.12*Math.sin(j*1.3);
   const shade=c.createLinearGradient(-.42,y+.28,xx,y-.21);
   shade.addColorStop(0,'#6c211b00');shade.addColorStop(.55,'#ff9d3dbb');shade.addColorStop(1,'#fff2b3');
   paint(c,c=>{c.moveTo(-.48,y+.107);c.bezierCurveTo(-.19,y-.075,.36,y-.137,xx,y-.134);c.quadraticCurveTo(xx+.24,y-.075,xx+.1,y+.061);c.quadraticCurveTo(.3,y+.161,-.48,y+.107);},shade,alpha*.95);
   line(c,c=>{c.moveTo(-.13,y+.137);c.quadraticCurveTo(.2,y+.166,xx+.09,y+.101);},'#4c1918',.027,alpha*.69);
   line(c,c=>{c.moveTo(xx-.105,y-.035);c.quadraticCurveTo(xx+.02,y-.059,xx+.08,y-.045);},'#fffddb',.018,alpha*.92);
 }
 paint(c,c=>{c.moveTo(-.64,.23);c.quadraticCurveTo(-.42,.16,-.34,.21);c.quadraticCurveTo(-.07,.27,-.04,.36);c.quadraticCurveTo(-.07,.51,-.32,.49);c.quadraticCurveTo(-.51,.58,-.65,.38);c.closePath();},'#f17c30',alpha);
 line(c,c=>{c.moveTo(-.57,.261);c.quadraticCurveTo(-.41,.205,-.2,.327);},'#ffe396',.044,alpha*.77);
 const seams=quality==='low'?4:10;
 for(let j=0;j<seams;j++){
  const x=-.83+rnd(j+60)*.63,y=(rnd(j+32)-.51)*.64;
  line(c,c=>{c.moveTo(x-.08,y+.05);c.lineTo(x-.02,y-.023);c.lineTo(x+.071,y+.022);c.lineTo(x+.13,y-.028);},'#ffcc70',.011,alpha*(.32+.51*rnd(j+20)));
 }
 c.restore();c.restore();
}
function ember(c,x,y,a,s,life,brightness){
 if(s<.004||brightness<.006)return;
 const len=s*(1.8+life*1.7), dx=Math.cos(a),dy=Math.sin(a);
 line(c,c=>{c.moveTo(x-dx*len,y-dy*len);c.lineTo(x,y);},'#ff6b23',s*.75,brightness*.64);
 paint(c,c=>{c.moveTo(x+dx*s,y+dy*s);c.lineTo(x-dy*s*.47,y+dx*s*.47);c.lineTo(x-dx*s*.68,y-dy*s*.68);c.lineTo(x+dy*s*.44,y-dx*s*.44);c.closePath();},life>.72?'#ff6d25':'#ffdf83',brightness);
}
function contact(c,x,q,level){
 const t=B(q), a=1-S(t);
 if(a<.004)return;
 const spike=Math.sin(PI*Math.min(.99,.25+t*1.4))*(1-t);
 aura(c,x+.1,0,.65+1.74*O(t),a*.96);
 for(let i=0;i<3;i++){
  const r=.19+1.24*O(t)*(1-i*.22);
  const fade=(1-t)**(2+i*.39);
  line(c,c=>c.ellipse(x,0,r,r*(.56+i*.08),0,-1.3+i*.23,1.42-i*.12),i===0?'#ffa057':i===1?'#ffebbb':'#e85524',.03+i*.008,fade*(.8-i*.15));
 }
 const tongues=level==='low'?6:13;
 for(let j=0;j<tongues;j++){
  const side=j%2?1:-1, v=(j+.5)/tongues, sr=rnd(j+161), aa=(v-.5)*2.76+(sr-.5)*.19;
  const speed=(.76+1.46*rnd(j+964))*(1-.41*Math.abs(aa));
  const radial=.12+speed*O(t);
  const xx=x+Math.cos(aa)*radial+.25*t, yy=Math.sin(aa)*radial*.77+side*.15*t*t;
  const len=(.39+.43*sr)*a+.08, w=(.09+.18*sr)*(1-t*.71);
  flame(c,xx,yy,len,w,aa+(sr-.5)*.47+side*t*.26,j+56,a*.97);
  if(j%2===0&&t<.74)flame(c,xx-.08,yy,w+len*.69,w*.52,aa-.18,j+30,a*.58);
 }
 if(t<.24){
   const core=(1-t/.24)**1.5;
   paint(c,c=>{c.moveTo(x-.29,-.038);c.lineTo(x+.21,-.24*spike);c.lineTo(x+.46,0);c.lineTo(x+.15,.24*spike);c.closePath();},'#fff6ce',core*.94);
   line(c,c=>{c.moveTo(x-.29,-.038);c.lineTo(x+.19,.006);c.lineTo(x+.81,.015);},'#fff6ce',.024,core);
 }
 const shards=level==='low'?18:59;
 for(let j=0;j<shards;j++){
   const angle=(rnd(j+504)-.5)*2.94, speed=.52+2.4*rnd(j+500), drift=(rnd(j+68)-.5)*1.02;
   const range=O(t)*speed, xx=x+Math.cos(angle)*range, yy=Math.sin(angle)*range*.79+drift*t*t;
   const s=(.015+rnd(j+76)*.044)*(1-t*.59);
   const px=x+Math.cos(angle)*O(Math.max(0,t-.043))*speed,py=Math.sin(angle)*O(Math.max(0,t-.043))*speed*.79+drift*(t-.043)**2;
   line(c,c=>{c.moveTo(px,py);c.lineTo(xx,yy);},'#ff6c28',s*.44,a*.57);
   ember(c,xx,yy,angle+t*.17,s,t,a*(.38+.62*rnd(j+912)));
 }
 if(t>.14&&level!=='low'){
  for(let j=0;j<11;j++){
   const jx=x+.16+.99*O(t)*rnd(j+551),jy=(rnd(j+738)-.5)*(.48+t*.73),rr=.12+.26*t*rnd(j+614);
   const gr=c.createRadialGradient(jx,jy,0,jx,jy,rr);gr.addColorStop(0,'#371c2499');gr.addColorStop(.67,'#45232437');gr.addColorStop(1,'#39222800');
   paint(c,c=>ellipse(c,jx,jy,rr,rr*.64),gr,.31*Math.sin(t*PI)*(1-t*.39));
  }
 }
}
const duration=1120;
function render(c,start,target,options={}){
 const {time=0,quality='high',reduced=false,alpha=1,scale=35}=options;
 const d=Math.hypot(target.x-start.x,target.y-start.y);
 const max=Math.min(d,scale*2.72), dist=max/scale;
 if(time<0||time>=duration||!Number.isFinite(dist)||scale<2)return false;
 const ms=reduced?(time<220?305:time<380?570:time):time;
 const charge=B(ms/270), strike=B((ms-270)/143), effect=B((ms-413)/707);
 const a=Math.atan2(target.y-start.y,target.x-start.x);
 c.save();c.translate(start.x,start.y);c.rotate(a);c.scale(scale,scale);c.lineJoin='round';c.lineCap='round';c.globalAlpha*=alpha;
 const atImpact=ms>=413;
 if(!atImpact){
  const hold=1-S(charge), recoil=-.42*charge*(1-strike), s=.23+.36*S(charge);
  const x=ms<270?.18+recoil-.08*hold:L(-.24,dist-.37,strike**2.4), y=-.08*(1-strike)-.15*Math.sin(PI*strike);
  aura(c,x,y,.51+.7*charge,.83*charge);
  if(ms>=270){
   const push=strike**2.4;
   for(let j=0;j<5;j++){
    const lane=(j-2)*.105,taper=1-j*.11;
    const g=c.createLinearGradient(x-1,0,x,0);
    g.addColorStop(0,'#ef3b0d00');g.addColorStop(.66,'#ff6729ba');g.addColorStop(1,'#ffd885ff');
    line(c,c=>{c.moveTo(Math.max(-.28,x-(.26+push*.75)),y+lane*2+.23*(1-strike));c.quadraticCurveTo(x-.35,y+lane*.9,x+.094,y+lane*.42);},g,.025+.036*taper,(push+.18)*.92);
   }
  }else{
   for(let j=0;j<9;j++){
    const a=j*TAU/9+charge*.35, r=(1-S(charge))*.75+.18, ex=x+Math.cos(a)*r,ey=y+Math.sin(a)*r*.67;
    ember(c,ex,ey,a+PI,.022+.019*rnd(j+795),charge,charge*.82);
   }
   line(c,c=>c.ellipse(x,y,.27+.48*(1-S(charge)),.21+.37*(1-S(charge)),0,1.1,6.52),'#ff7a31',.018,charge*.63);
  }
  fist(c,x,y,s,1+.46*strike,.47+.53*S(charge),.3+.7*charge,ms,quality);
 }else{
  if(effect<.43){const rebound=S(effect/.43);fist(c,dist-.37-rebound*.56,-.02+.13*rebound,.59-rebound*.14,1.41-.51*rebound,((1-rebound)**1.25)*.91,1-rebound*.62,ms,quality);}
  contact(c,dist,effect,quality);
 }
 c.restore();return true;
}
const api={render,duration};
if(typeof module==='object')module.exports=api;else root.FrontiersSocoTeste=api;
})(typeof window==='undefined'?globalThis:window);
