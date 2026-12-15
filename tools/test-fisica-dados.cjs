const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const scope=vm.createContext({console});scope.window=scope;
for(const f of ['vendor/cannon.js','js/dados3d.js','js/dados-fisica.js'])
  vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../public',f),'utf8'),scope);
const G=scope.FrontiersDados3D,P=scope.FrontiersDadosFisica;
let n=0;
function run(a,id){
 const t=P.create(id,a);assert.ok(t);assert.equal(t(t.duracao,a,760,500),false);
 for(const die of a){const face=G.geometria(die.sides).faces.reduce((x,y)=>
 (die.sides===4?-1:1)*(G.aplicarMatriz(die.fisicaMatriz,x.normal)[2]-G.aplicarMatriz(die.fisicaMatriz,y.normal)[2])>0?x:y);
 assert.equal(face.valor,G.faceAlvo(die));if(die.coberto)assert.equal(G.textoFace(die,face),'?');n++;}
 return t;
}
for(const d of [4,6,8,10,12,20]){const faces=G.geometria(d).faces;
 for(const a of faces)for(const b of faces)assert.ok(P.symmetry(d,a.valor,b.valor));
 run(faces.map(f=>({sides:d,valor:f.valor===0?10:f.valor})).slice(0,18),'geometry'+d);
 if(d===20)run([{sides:20,valor:19},{sides:20,valor:20}],'last-20');
}
for(let v=1;v<=100;v++)run([{sides:10,parte:'dezenas',valor:v},{sides:10,parte:'unidades',valor:v}],'d100-'+v);
const a=[{sides:20,valor:19},{sides:12,coberto:true}];const b=JSON.parse(JSON.stringify(a)),ta=run(a,'same'),tb=run(b,'same');
for(const t of [0,4,140,239,552,644,1900,2000]){ta(t,a,760,500);tb(t,b,380,250);
 for(let j=0;j<a.length;j++){const A=P.moldura(760,500),B=P.moldura(380,250);assert.ok(Math.abs((a[j].x-A.x)/A.w-(b[j].x-B.x)/B.w)<1e-10);assert.ok(Math.abs((a[j].y-A.y)/A.h-(b[j].y-B.y)/B.h)<1e-10);assert.deepEqual(a[j].fisicaMatriz,b[j].fisicaMatriz);}
}
for(const count of [20,30]){
  const sides=[4,6,8,10,12,20];
  const dice=Array.from({length:count},(_,i)=>({sides:sides[i%6],valor:1+((i*7)%sides[i%6])}));
  run(dice,'mixed-'+count);
  const original=P.simulate('transfer-'+count,dice);
  assert.equal(original.tracks.length,count);
  const transferred=structuredClone(original,{transfer:original.tracks.map(t=>t.frames.buffer)});
  const painted=P.replay(transferred);
  assert.equal(painted(painted.duracao,dice,760,500),false);
  for(const d of dice) assert.ok(Array.isArray(d.fisicaMatriz));
}
assert.equal(P.create('over-limit',Array.from({length:65},()=>({sides:6,valor:6}))),null);
assert.equal(ta.duracao,tb.duracao); assert(ta.duracao>=600 && ta.duracao<=P.maxDuration);
console.log(n+' settled dice checked; deterministic across viewports; hidden labels remain masked');

// Orthographic pose must match geometry/track; no offset lift or final snap.
let flatter=0, near=0, measured=0, lowest=1;
for(let i=0;i<50;i++){
 const sides=[4,6,8,10,12,20], a=sides.map((d,j)=>({sides:d,valor:1+((i*7+j)%d),
   skinId:['madeira-rustica','ferro-forjado','cristal-arcano','pedra-granito','frontiers','cobre-envelhecido'][j]}));
 const plan=P.simulate('feltro-'+i,a), view=P.replay(plan);
 assert.ok(plan);assert.ok(plan.contatos.length>0);
 view(0,a,760,500);
 for(let j=0;j<a.length;j++){
   const f=plan.tracks[j].frames;
   assert.ok(f[0]>plan.radius&&f[0]<7.6-plan.radius);
   assert.ok(f[1]>plan.radius&&f[1]<5-plan.radius);
   assert.ok(Math.abs(a[j].y-(P.moldura(760,500).y+(5-f[1])*P.moldura(760,500).scale))<1e-9);
   assert.ok(a[j].alturaVisual>0);
 }
 view(view.duracao,a,760,500);
 for(let j=0;j<a.length;j++){
   const track=plan.tracks[j], k=plan.frames*7, [x,y,z,w]=track.frames.slice(k+3,k+7);
   const raw=[[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],
     [2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]];
   const expected=G.multiplicarMatriz(raw,track.mapping);
   assert.ok(a[j].fisicaMatriz.every((row,r)=>row.every((v,c)=>Math.abs(v-expected[r][c])<1e-7)));
   const faces=G.geometria(a[j].sides).faces;
   const sense=a[j].sides===4?-1:1;
   const upper=faces.reduce((best,f)=>sense*(G.aplicarMatriz(a[j].fisicaMatriz,f.normal)[2] -
      G.aplicarMatriz(a[j].fisicaMatriz,best.normal)[2]) > 0 ? f:best);
   assert.equal(upper.valor,G.faceAlvo(a[j]));
   const flat=sense*G.aplicarMatriz(a[j].fisicaMatriz,upper.normal)[2];
   if(a[j].sides===4){
     const apex=G.geometria(4).vertices.find(v=>!upper.verts.includes(v));
     assert.equal(G.rotuloVertice4(apex,false),String(a[j].valor));
     assert.equal(G.rotuloVertice4(apex,true),'?');
   }
   if(flat>.99)flatter++; if(flat>.95)near++;
   lowest=Math.min(flat,lowest);measured++;
 }
}
assert.ok(flatter/measured > .90 && near/measured > .97,'pousos apoiados: '+flatter+'/'+measured+' (mín. '+lowest.toFixed(3)+')');
console.log(`PASS projeção, base do D4, lançamento e pouso sem correção; ${flatter}/${measured} abaixo de 8,1°, ${near}/${measured} abaixo de 18,2°.`);
const size=P.moldura(760,500);
const aim={x:.24,y:.69,vx:2,vy:-1,impulso:.95};
const projectedDie=[{sides:20,valor:14}], throwPlan=P.simulate('flick-QA',projectedDie,aim), thrown=P.replay(throwPlan);
thrown(0,projectedDie,760,500);
assert.ok(Math.abs((projectedDie[0].x-size.x)/size.w-aim.x)<.001);
assert.ok(Math.abs((projectedDie[0].y-size.y)/size.h-aim.y)<.001);
assert.ok(projectedDie[0].r<=size.scale*.60);
const ox=projectedDie[0].x,oy=projectedDie[0].y;
thrown(80,projectedDie,760,500);assert.ok(projectedDie[0].x>ox&&projectedDie[0].y<oy);
thrown(thrown.duracao,projectedDie,760,500);
assert.ok(projectedDie[0].x>size.x&&projectedDie[0].x<size.x+size.w);
const upper=G.geometria(20).faces.reduce((a,b)=>G.aplicarMatriz(projectedDie[0].fisicaMatriz,b.normal)[2]>G.aplicarMatriz(projectedDie[0].fisicaMatriz,a.normal)[2]?b:a);
assert.equal(upper.valor,14);
console.log('PASS gesto controla a origem, direção e força, sem alterar a face oficial');
assert.ok(throwPlan.contatos.some(c=>c.tipo==='feltro'&&c.energia>.20),'o impacto forte do feltro é registrado');
for(const c of throwPlan.contatos){
 assert.ok(c.x>=0&&c.x<=1&&c.y>=0&&c.y<=1);
 assert.ok(['feltro','borda','dado'].includes(c.tipo));
 assert.ok(c.ms>0&&c.ms<=thrown.duracao);
}
console.log('PASS contato localizado e categorizado, sem efeito no sorteio');
const ante=P.antecipar('gesto-fisica-sem-rede', [{sides:20,previa:true}], {x:.36,y:.53,vx:2,vy:-1,impulso:.84,q:[0,0,0,1]});
assert.ok(ante);
const live=[{sides:20,previa:true,rotulo:'·'}], resultado=[{sides:20,valor:17}];
const confirmada=ante.oficial(resultado);
for(const ms of [0,16,84,138,300,600,1000,1800,confirmada.duracao]){
  ante.semValor(ms,live,760,500);confirmada(ms,resultado,760,500);
  for(const k of ['x','y','r','fisicaAltura','alturaVisual'])assert.ok(Math.abs(live[0][k]-resultado[0][k])<1e-8);
  assert.equal(G.textoFace(live[0],{valor:17}),'·');
}
confirmada(confirmada.duracao,resultado,760,500);
const final=G.geometria(20).faces.reduce((a,b)=>G.aplicarMatriz(resultado[0].fisicaMatriz,b.normal)[2]>G.aplicarMatriz(resultado[0].fisicaMatriz,a.normal)[2]?b:a);
assert.equal(final.valor,17);
console.log('PASS trajetória do mesmo corpo antes e depois da resposta sem revelar a face antecipadamente');

// Reproduce a variety of joystick-free throws. Compare real upper faces, not
// textures or a cosmetic rotation. Values still come from the server fixture.
let trocasBandeja=0, contatosBandeja=0, duracaoBandeja=0;
const normaisD20=G.geometria(20).faces;
for(let i=0;i<48;i++){
 const g={x:.24+(i%4)*.16,y:.26+(i%3)*.17,vx:Math.cos(i*1.17),vy:Math.sin(i*1.17),impulso:.40+(i%5)*.14};
 const dice=[{sides:20,valor:17,skinId:'frontiers'}], plano=P.simulate('zoom-'+i,dice,g), proj=P.replay(plano);
 let anterior=null;
 for(let t=0;t<=proj.duracao;t+=16.6667){
   proj(t,dice,760,500);const z=dice[0].fisicaMatriz[2];
   const [best,other]=normaisD20.map(f=>({v:f.valor,n:z.reduce((r,d,j)=>r+d*f.normal[j],0)})).sort((a,b)=>b.n-a.n);
   if(best.n-other.n<.042)continue;
   if(anterior&&anterior!==best.v)trocasBandeja++;
   anterior=best.v;
 }
 proj(proj.duracao,dice,760,500);
 contatosBandeja+=proj.contatos.length;duracaoBandeja+=proj.duracao;
 assert.equal(normaisD20.reduce((a,b)=>G.aplicarMatriz(dice[0].fisicaMatriz,b.normal)[2]>
    G.aplicarMatriz(dice[0].fisicaMatriz,a.normal)[2]?b:a).valor,17);
}
assert.ok(trocasBandeja/48>=11 && contatosBandeja/48>=12.2 && duracaoBandeja/48<3100);
console.log('PASS D20: '+(trocasBandeja/48).toFixed(2)+' trocas de face, '+(contatosBandeja/48).toFixed(2)+' contatos e '+(duracaoBandeja/48/1000).toFixed(2)+' s em média.');
