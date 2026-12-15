/* Toques opcionais da Câmara Arcana. Sem downloads nem ligação com a trilha. */
(function(w){
'use strict';
const AC=w.AudioContext||w.webkitAudioContext, key='fvtt:poderes:som:v1';
let ctx=null,last=-Infinity, pref={enabled:false,volume:.24};
try{
 const d=JSON.parse(localStorage.getItem(key)||'{}');
 pref.enabled=d.enabled===true;
 if(Number.isFinite(d.volume))pref.volume=Math.min(1,Math.max(0,d.volume));
}catch(_){}
const presets={
 glass:[880,.21,'sine',1.49,1.62],ink:[164,.33,'sine',.83,.62],fire:[185,.15,'triangle',2.31,.74],
 storm:[415,.13,'triangle',1.69,1.25],stone:[136,.19,'triangle',1.26,.68],water:[640,.26,'sine',1.29,.61],
 ice:[925,.25,'sine',1.56,1.24],steel:[510,.23,'triangle',1.41,.88],petal:[443,.28,'sine',1.26,1.2],
 astral:[518,.34,'sine',1.5,1.18],spirit:[330,.36,'sine',1.13,1.24],paper:[330,.19,'triangle',1.17,.88],
 digital:[473,.15,'square',1.31,1.01],light:[872,.23,'sine',1.32,1.46],void:[152,.31,'sine',.7,.52],aurora:[590,.34,'sine',1.23,1.12]
};
function set(p){
 if(typeof p.enabled==='boolean')pref.enabled=p.enabled;
 if(Number.isFinite(p.volume))pref.volume=Math.min(1,Math.max(0,p.volume));
 try{localStorage.setItem(key,JSON.stringify(pref));}catch(_){}
 if(pref.enabled&&p.enabled===true)unlock();
}
function unlock(){
 if(!pref.enabled||!pref.volume||!AC)return;
 try{if(!ctx)ctx=new AC();if(ctx.state==='suspended')ctx.resume().catch(()=>{});}catch(_){}
}
function play(r){
 if(!r||!pref.enabled||!pref.volume||!ctx||ctx.state!=='running'||performance.now()-last<115)return;
 const [base,len,wave,harmony,bend]=presets[r.art?.[0]||(r.powerId==='P065'?'fire':r.powerId==='P905'?'spirit':'astral')]||presets.astral;
 const t0=ctx.currentTime;
 last=performance.now();
 for(const [factor,weight,delay] of [[1,.063,0],[harmony,.031,.026]]){
  const o=ctx.createOscillator(),g=ctx.createGain(),start=t0+delay,end=start+len; 
  o.type=wave;o.frequency.setValueAtTime(base*factor,start);o.frequency.exponentialRampToValueAtTime(Math.max(30,base*factor*bend),end);
  g.gain.setValueAtTime(.0001,start);g.gain.exponentialRampToValueAtTime(Math.max(.00011,weight*pref.volume),start+.021);g.gain.exponentialRampToValueAtTime(.0001,end);
  o.connect(g);g.connect(ctx.destination);o.start(start);o.stop(end+.01);o.onended=()=>{o.disconnect();g.disconnect();};
 }
}
w.FrontiersPoderesSom={set,unlock,play,get:()=>({...pref})};
})(window);
