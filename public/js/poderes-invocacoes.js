/* Silhuetas auxiliares para as invocações. São desenho, não peças da mesa. */
(() => {
'use strict';
const PI=Math.PI,T=2*PI,clamp=t=>Math.max(0,Math.min(1,t));
const clr=(v,a)=>v+Math.round(clamp(a)*255).toString(16).padStart(2,'0');
const names=[
 ['dragao',/dragao/],['golem',/golem|argila|escultura/],['origami',/papel|brinquedo|desenhos/],['genio',/genio|nuvens|sombra autonoma/],['leviata',/leviata/],['ente',/ente da|plantas carnivoras/],['fada',/fada|coro celestial/],['automato',/sentinela de relogio|automatos|drones|inteligencia auxiliar/],['hidra',/hidra/],['cavalo',/cavalo|fosseis/],['slime',/slime|fogo-fatuo|magia de tinta/],['pantera',/porcelana/],['arquivista',/bibliotecario|contacao|barqueiro/],['olho',/olho sentinela|constelacao|constelacoes|avatar/],['mimico',/mimico/],['espirito',/necrom|imaginacao/]
];
function draw(c,r,f,alpha){
 if(r.form!=='SER'||!r.art||!f.points.length)return false;
 const name=r.powerName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const k=names.find(x=>x[1].test(name))?.[0];if(!k)return false;
 const size=Math.max(8,Math.min(100,f.radius*.86)),p=f.points[0],t=f.reduced?.62:f.t;
 const pose=f.reduced?0:Math.sin(f.elapsed*.006)*.15;
 const [face,deep,shine]=f.colors;
 c.save();
 c.globalAlpha*=alpha;
 c.translate(p.x,p.y+(f.reduced?0:pose*size*.23));c.rotate(f.angle||0);c.scale(size,size);
 c.lineJoin='round';c.lineCap='round';c.lineWidth=Math.max(.009,.9/size);
 const gr=c.createLinearGradient(-.9,.64,.82,-.59);
 gr.addColorStop(0,clr(deep,.83));gr.addColorStop(.38,clr(face,.31));gr.addColorStop(.64,clr(deep,.52));gr.addColorStop(1,clr(shine,.66));
 c.strokeStyle=face;c.fillStyle=gr;
 const draw=(path,filled=true)=>{c.beginPath();path(c);if(filled)c.fill();c.stroke();};
 const oval=(x,y,rx,ry,a=0,filled=true)=>draw(c=>c.ellipse(x,y,Math.max(.005,rx),Math.max(.005,ry),a,0,T),filled);
 const crystal=(x,y,s,ang=0)=>{
   c.save();c.translate(x,y);c.rotate(ang);draw(c=>{c.moveTo(s,0);c.lineTo(-s*.2,-s*.65);c.lineTo(-s*.65,-s*.29);c.lineTo(-s*.42,s*.61);c.closePath();});c.restore();
 };
 const pupil=(x,y,sz)=>{
   c.save();c.fillStyle=shine;c.shadowColor=face;c.shadowBlur=f.quality==='low'?0:6;
   c.beginPath();c.arc(x,y,sz,0,T);c.fill();c.restore();
 };
 const band=(x,y,a,s)=>{
   c.save();c.translate(x,y);c.rotate(a);draw(c=>{c.moveTo(-s*.84,-s*.32);c.lineTo(s*.53,-s*.35);c.lineTo(s*.86,-s*.09);c.lineTo(s*.62,s*.51);c.lineTo(-s*.68,s*.45);c.lineTo(-s*.94,s*.13);c.closePath();});
   draw(c=>{c.moveTo(-.67*s,-.15*s);c.lineTo(.56*s,-.19*s);},false);c.restore();
 };
 const wing=(side,a,scale=1)=>{
   c.save();c.scale(1,side);c.rotate(a);c.scale(scale,scale);
   draw(c=>{c.moveTo(-.24,.08);c.lineTo(-.49,.48);c.quadraticCurveTo(-.69,.79,-.98,.79);c.lineTo(-.89,.39);c.lineTo(-.63,.51);
     c.quadraticCurveTo(-.63,.33,-.38,.3);c.lineTo(-.48,.12);c.closePath();});c.restore();
 };
 if(k==='dragao'){
   wing(1,pose);wing(-1,pose);
   draw(c=>{c.moveTo(-.98,-.07);c.quadraticCurveTo(-.52,-.28,-.12,-.22);c.quadraticCurveTo(.12,-.1,.44,-.09);c.lineTo(.52,-.23);c.lineTo(.65,-.13);c.lineTo(.83,-.12);c.lineTo(.97,.04);c.lineTo(.79,.14);c.lineTo(.62,.13);c.lineTo(.51,.23);c.lineTo(.43,.11);c.quadraticCurveTo(.12,.1,-.15,.24);c.quadraticCurveTo(-.53,.13,-.98,.07);c.lineTo(-1.08,.02);c.closePath();});
   for(let i=0;i<5;i++)crystal(-.61+i*.17,0,.065,i*.18);
   pupil(.76,-.062,.043);pupil(.76,.061,.043);
 }else if(k==='golem'){
   for(const side of [-1,1]){band(-.38,side*.21,.24*side,.28);band(.18,side*.42+pose*side,side*.51,.43);band(.47,side*.53,side*.67,.26);}
   band(.03,0,0,.60);band(.53,0,0,.29);pupil(.61,-.08,.05);pupil(.61,.08,.05);
   crystal(.03,0,.16,.38);
 }else if(k==='origami'){
   for(const side of [-1,1]){c.save();c.scale(1,side);c.rotate(pose);draw(c=>{c.moveTo(-.42,0);c.lineTo(-.87,.68);c.lineTo(.1,.36);c.lineTo(.22,.13);c.closePath();});draw(c=>{c.moveTo(-.87,.68);c.lineTo(-.18,.18);c.lineTo(.08,.37);},false);c.restore();}
   draw(c=>{c.moveTo(-.74,0);c.lineTo(-.36,-.16);c.lineTo(.48,-.12);c.lineTo(.81,0);c.lineTo(.51,.1);c.lineTo(-.36,.16);c.closePath();});pupil(.52,0,.032);
 }else if(k==='genio'||k==='espirito'){
   draw(c=>{c.moveTo(-.92,.09);c.bezierCurveTo(-.41,-.15,-.58,-.44,-.14,-.55);c.quadraticCurveTo(.23,-.61,.35,-.25);c.quadraticCurveTo(.71,-.31,.83,-.08);c.quadraticCurveTo(.94,.26,.55,.33);c.quadraticCurveTo(.31,.37,.31,.24);c.quadraticCurveTo(.04,.56,-.36,.33);c.quadraticCurveTo(-.61,.17,-.92,.09);c.closePath();});
   oval(.53,.028,.23,.18,.1);pupil(.61,-.04,.036);pupil(.62,.12,.037);
   for(const side of [-1,1])draw(c=>{c.moveTo(-.27,side*.2);c.quadraticCurveTo(.09,side*.56,.47,side*.46);},false);
 }else if(k==='leviata'){
   draw(c=>{c.moveTo(-1.09,-.07);c.bezierCurveTo(-.83,-.62,-.73,.36,-.4,.22);c.bezierCurveTo(-.03,.18,-.18,-.4,.19,-.32);c.bezierCurveTo(.48,-.25,.78,-.26,.98,-.08);c.lineTo(1.03,.05);c.quadraticCurveTo(.62,.31,.26,.05);c.bezierCurveTo(-.3,-.1,-.14,.61,-.59,.43);c.quadraticCurveTo(-.86,.29,-1.09,-.07);c.closePath();});
   pupil(.73,-.098,.05);pupil(.78,.066,.036);
   for(let i=0;i<3;i++)oval(.25-i*.3,i===1?.24:.06,.25+pose*.5,.11+i*.035,.28,false);
 }else if(k==='ente'){
   for(let j=0;j<7;j++){const angle=j*T/7; c.save();c.rotate(angle);draw(c=>{c.moveTo(.22,-.21);c.lineTo(.58,-.09);c.lineTo(.81,-.22);c.lineTo(.73,.05);c.lineTo(.96,.2);c.lineTo(.68,.22);c.lineTo(.48,.13);c.lineTo(.21,.18);c.closePath();});c.restore();}
   oval(.04,0,.47,.35,.3);pupil(.23,-.115,.041);pupil(.28,.112,.041);
 }else if(k==='fada'){
   for(const side of [-1,1]){c.save();c.scale(1,side);c.rotate(pose);draw(c=>{c.moveTo(.12,.06);c.quadraticCurveTo(.4,.61,-.08,.82);c.quadraticCurveTo(-.46,.58,-.31,.26);c.quadraticCurveTo(-.14,.08,.12,.06);c.closePath();});draw(c=>{c.moveTo(.06,.15);c.quadraticCurveTo(.03,.63,-.2,.69);},false);c.restore();}
   oval(.11,0,.39,.14,.03);oval(.45,0,.16,.15);pupil(.5,0,.046);
 }else if(k==='automato'){
   for(const side of [-1,1]){band(.03,side*.38,side*.24,.31);crystal(.51,side*.41,.13,side*.41);}
   band(.04,0,0,.7);oval(.29,0,.28,.25);pupil(.34,-.09,.055);pupil(.34,.1,.055);
   draw(c=>{c.moveTo(-.61,0);c.lineTo(-.86,0);c.lineTo(-.92,-.18);c.lineTo(-.92,.18);},false);
 }else if(k==='hidra'){
   oval(-.42,0,.4,.41);
   for(let i=-2;i<=2;i++){c.save();c.rotate(i*(.31+pose*.35));const y=i*.085;
    draw(c=>{c.moveTo(-.44,y-.08);c.bezierCurveTo(.02,y-.22,.15,y+.12,.52,y-.06);c.lineTo(.61,y-.13);c.lineTo(.84,y-.12);c.lineTo(.96,y);c.lineTo(.84,y+.105);c.lineTo(.58,y+.11);c.quadraticCurveTo(.22,y+.37,-.46,y+.105);c.closePath();});
    pupil(.81,y-.039,.033);c.restore();
   }
 }else if(k==='cavalo'||k==='pantera'){
   for(const side of [-1,1])for(const j of [-1,1]){
    const a=j*.4,b=side*.22, step=pose*side*j;draw(c=>{c.moveTo(a-.11,b);c.quadraticCurveTo(a+step*2,side*.48,a+step*3+j*.1,side*.57);c.lineTo(a+step*3+j*.19,side*.59);},false);
   }
   oval(-.14,0,.61,.25); 
   draw(c=>{c.moveTo(.18,-.26);c.lineTo(.48,-.17);c.lineTo(.63,-.27);c.lineTo(.69,-.15);c.lineTo(.89,-.13);c.lineTo(.98,0);c.lineTo(.89,.12);c.lineTo(.7,.15);c.lineTo(.63,.27);c.lineTo(.48,.16);c.lineTo(.23,.24);c.closePath();});
   draw(c=>{c.moveTo(-.67,0);c.quadraticCurveTo(-.99,-.13,-1.05,.3);},false);pupil(.82,-.07,.047);pupil(.82,.07,.047);
 }else if(k==='slime'){
   const s=1+pose*.65;
   draw(c=>{c.moveTo(-.79,.09);c.bezierCurveTo(-.59,-.82*s,.67,-.71*s,.85,.04);c.bezierCurveTo(.91,.75*s,-.77,.74*s,-.79,.09);c.closePath();});
   oval(.01,-.13,.47,.36,0,false);pupil(.34,-.19,.061);pupil(.33,.20,.061);
 }else if(k==='arquivista'){
   draw(c=>{c.moveTo(-.84,-.55);c.quadraticCurveTo(-.66,-.12,-.95,.51);c.quadraticCurveTo(-.29,.43,.42,.37);c.lineTo(.6,.1);c.lineTo(.48,-.29);c.quadraticCurveTo(-.19,-.61,-.84,-.55);c.closePath();});
   oval(.44,0,.2,.21);for(const side of [-1,1])band(.23,side*(.39+pose),side*.46,.29);
   draw(c=>{c.moveTo(.52,-.32);c.quadraticCurveTo(.8,-.33,.91,-.11);c.lineTo(.8,0);c.lineTo(.91,.11);c.quadraticCurveTo(.8,.31,.52,.32);c.lineTo(.63,0);c.closePath();});
 }else if(k==='olho'){
   for(let j=0;j<3;j++){c.save();c.rotate(j*.56+pose);oval(0,0,.64+j*.12,.39+j*.09,0,false);c.restore();}
   draw(c=>{c.moveTo(-.55,0);c.quadraticCurveTo(0,-.64,.55,0);c.quadraticCurveTo(0,.58,-.55,0);c.closePath();});oval(.11,0,.18,.29);pupil(.14,-.08,.056);
 }else if(k==='mimico'){
   band(-.2,0,-.04,.71);band(.15,0,pose+.08,.53);
   draw(c=>{c.moveTo(.21,-.43);c.quadraticCurveTo(.63,-.25,.63,.27);c.lineTo(.19,.4);c.quadraticCurveTo(.4,.05,.21,-.43);c.closePath();});
   for(const side of [-1,1])for(let j=0;j<4;j++)crystal(.41+pose+j*.065,side*(.23+j*.047),.062,-side*.44);
   draw(c=>{c.moveTo(.46,-.12);c.quadraticCurveTo(.88,-.16,1.04,.18);c.quadraticCurveTo(.89,.29,.82,.12);c.lineTo(.46,.06);c.closePath();});
 }
 if(t>.17){for(let j=0;j<(f.quality==='low'?3:6);j++){const a=j*T/6+pose*2,rad=.83+j*.047;crystal(Math.cos(a)*rad,Math.sin(a)*rad*.81,.053,a+t*.41);}}
 c.restore();return true;
}
window.FrontiersInvocacoes={draw};
})();
