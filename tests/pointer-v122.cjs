const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const code=fs.readFileSync('public/js/mesa.js','utf8');
const pointer=code.slice(code.indexOf('  function pingScope()'),code.indexOf('  function setPing(on)'));
const place=code.slice(code.indexOf('  function placeEl('),code.indexOf('  function animateElTo('));
let now=1000, ids=0, job=new Map, raf=new Map, scope={code:'test',me:{id:'me',name:'GM'},state:{boardEpoch:1},gm:true,hidden:false},calls=[];
function dom(){
 const classes=new Set(), name={textContent:''};
 return {style:{setProperty(k,v){this[k]=v}},classList:{toggle(k,v){v?classes.add(k):classes.delete(k)},remove(k){classes.delete(k)},add(k){classes.add(k)},contains(k){return classes.has(k)}},querySelector(){return name},remove(){this.removed=true}};
}
const host={appendChild(){}};
let ctx=vm.createContext({Math,Number,String,Object,AbortController,console,performance:{now:()=>now},$:s=>s==='#table'?{hidden:scope.hidden}:host,App:{roomCode:()=>scope.code,api(t,p,o){calls.push({t,p,at:now,signal:o?.signal});return Promise.resolve({})}},me:()=>scope.me,S:()=>scope.state,isMaster:()=>scope.gm,reducedMotion:()=>false,setTimeout(f,n){job.set(++ids,{f,at:now+n});return ids},clearTimeout(i){job.delete(i)},requestAnimationFrame(f){raf.set(++ids,f);return ids},cancelAnimationFrame(i){raf.delete(i)},document:{createElement:dom}});
vm.runInContext(`var pingEls=Object.create(null),pingFrame=null,pingVisual=null,pingPending=null,pingTimer=null,pingFlight=null,pingLast=-Infinity,PING_GAP=250,PING_LINGER=2600,pingDrag=false,activeLayer='public';`+place+pointer,ctx);
const r=(s)=>vm.runInContext(s,ctx);
async function step(ms=16.666){
 now+=ms;
 const queued=[...job];for(const [i,j] of queued)if(j.at<=now){job.delete(i);j.f();}
 const fns=[...raf.values()];raf.clear();for(const f of fns)f(now);
 for(let i=0;i<5;i++)await Promise.resolve();
}
(async()=>{
 r('enviarPing({x:100,y:200})');await step();assert.equal(r('pingEls.me._pos.x'),100);
 assert.equal(calls.length,1);
 for(let i=0;i<60;i++){r(`enviarPing({x:${101+i},y:200})`);await step();}
 assert.equal(r('pingEls.me._pos.x'),160); assert(calls.length<=5,calls.length);
 assert(calls.slice(1).every((c,i)=>c.at-calls[i].at>=249.9));
 r('mostrarPing({authorId:"me",authorName:"GM",x:11,y:12,layer:"publica"})');await step();
 assert.equal(r('pingEls.me._pos.x'),160);
 r('mostrarPing({authorId:"other",authorName:"other",x:100,y:200,layer:"publica"})');
 await step(250);
 r('mostrarPing({authorId:"other",authorName:"other",x:250,y:200,layer:"publica"})');
 await step(16);assert(r('pingEls.other._pos.x')>100 && r('pingEls.other._pos.x')<250);
 await step(270);assert.equal(r('pingEls.other._pos.x'),250);
 scope.gm=false;
 r('mostrarPing({authorId:"hidden",authorName:"hidden",x:1,y:2,layer:"secreta"})');
 assert.equal(r('pingEls.hidden'),undefined);
 r('enviarPing({x:111,y:222});enviarPing({x:112,y:222})'); let before=calls.length;
 scope.state.boardEpoch=2; await step(300);assert.equal(calls.length,before);
 r('limparPings()');assert.equal(r('Object.keys(pingEls).length'),0);assert.equal(r('pingPending'),null);assert.equal(r('pingTimer'),null);
 scope.state.curtain=true;r('enviarPing({x:1,y:2})');await step(300);assert.equal(calls.length,before);
 console.log('PASS pointer 60 samples/s simulated, '+calls.length+' total calls incl later tests, local immediate, interpolation, own echo, superseded room, secret/cortina cleanup');
})();
