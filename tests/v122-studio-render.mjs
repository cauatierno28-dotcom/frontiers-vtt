import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {drawStudio} from '../public/js/estudio-render.mjs';
import {readScene} from '../public/js/estudio-cena.mjs';
const require=createRequire(import.meta.url);
globalThis.FrontiersSocoTeste=require('../public/js/estudio-punho.js');
const part=(kind,motion='snap',count=1)=>({kind,motion,count,startMs:0,endMs:1000,width:1,spread:.9,glow:.8});
const scene=(tracks,form='TIRO',material='arcane',palette=['#0000ff','#000033','#0055ff'])=>readScene({version:1,name:'Teste',description:'Teste',form,material,palette,durationMs:1000,tracks});
function context(){
 const c={globalAlpha:1,stack:[],ops:[],gradientColors:[],gradients:0,paths:[],path:[]};
 const finite=(...a)=>{assert(a.every(Number.isFinite),String(a));};
 c.save=()=>c.stack.push(c.globalAlpha);c.restore=()=>{c.globalAlpha=c.stack.pop();};
 c.beginPath=()=>{c.path=[];};
 for(const k of ['moveTo','lineTo','ellipse','arc','bezierCurveTo','quadraticCurveTo','translate','rotate','scale']){
    c[k]=(...a)=>{finite(...a);c.ops.push(k);c.path.push([k,...a]);};
 }
 c.stroke=()=>c.paths.push({kind:'stroke',path:c.path.slice(),style:c.strokeStyle});
 c.fill=()=>c.paths.push({kind:'fill',path:c.path.slice(),style:c.fillStyle});
 c.closePath=()=>{};c.clip=()=>{};
 for(const k of ['createRadialGradient','createLinearGradient']){
    c[k]=(...a)=>{finite(...a);c.gradients++;return {addColorStop:(step,col)=>{assert(step>=0&&step<=1);c.gradientColors.push(col);}}};
 }
 return c;
}
const f={elapsed:500,points:[{x:40,y:60},{x:260,y:60}],radius:44,quality:'normal'};
let p=context();
drawStudio(p,scene([part('strike')],'TOQUE','fire',['#0000ff','#000040','#0088ff']),{...f,points:[{x:40,y:60},{x:110,y:60}]});
assert(p.gradientColors.length>0,'specialized punch emitted gradients');
assert(p.gradientColors.every(x=>x.slice(1,3)==='00'),'custom blue punch must not leak orange/red');
assert.equal(p.stack.length,0);
const fake=globalThis.FrontiersSocoTeste, start={x:30,y:30},end={x:85,y:30};
const smokeless=context(),smoky=context();
fake.render(smokeless,start,end,{time:790,quality:'normal',scale:40,smoke:false,palette:['#00ff00','#004400','#88ff88']});
fake.render(smoky,start,end,{time:790,quality:'normal',scale:40,smoke:true,palette:['#00ff00','#004400','#88ff88']});
assert.ok(smoky.gradients>smokeless.gradients,'disabling smoke removes internal smoke gradients');
assert.equal(smokeless.stack.length,0);
for(const motion of ['snap','sweep','drift']){
 const c=context();drawStudio(c,scene([part('projectile',motion)]),{...f,elapsed:790,quality:'low'});
 const trace=c.paths[0].path.filter(x=>x[0]==='moveTo'||x[0]==='lineTo');
 if(motion==='snap')assert(trace.every(p=>Math.abs(p[2]-60)<1e-7),'straight path');
 else assert(trace.some(p=>Math.abs(p[2]-60)>.5),motion+' deviates visibly');
 assert.equal(c.stack.length,0);
}
for(const count of [1,3,5]){
 const c=context();drawStudio(c,scene([part('shower','snap',count)],'FOCO','stone'),{...f,quality:'low'});
 assert.equal(c.paths.filter(p=>p.kind==='fill').length,count,'one visible falling shard per declared count');
 const r=context();drawStudio(r,scene([part('ring','snap',count)],'FOCO','arcane'),{...f,quality:'low'});
 assert.equal(r.ops.filter(p=>p==='ellipse').length,count,'literal ring quantity');
}
for(const [kind,form] of [['conjure','TIRO'],['strike','TOQUE'],['slash','TOQUE'],['lash','ELO'],['projectile','TIRO'],['ring','FOCO'],['aura','EU'],['barrier','MURO'],['shower','FOCO'],['impact','FOCO'],['smoke','FOCO']]){
 const r=scene([part(kind)],form);
 for(const quality of ['low','normal','high'])for(const elapsed of [0,50,210,500,760,999]){
   const c=context();drawStudio(c,r,{...f,quality,elapsed});assert.equal(c.stack.length,0,kind+' balances context');
 }
}
console.log('PASS studio: palette-aware fire punch, optional internal smoke, path geometry, literal shower and ring quantities, finite and balanced render of 11 track types');
