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
 G.aplicarMatriz(die.fisicaMatriz,x.normal)[2]>G.aplicarMatriz(die.fisicaMatriz,y.normal)[2]?x:y);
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
 for(let j=0;j<a.length;j++){assert.equal(a[j].x,2*b[j].x);assert.equal(a[j].y,2*b[j].y);assert.deepEqual(a[j].fisicaMatriz,b[j].fisicaMatriz);}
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
assert.equal(ta.duracao,tb.duracao); assert(ta.duracao>=1000 && ta.duracao<=P.maxDuration);
console.log(n+' settled dice checked; deterministic across viewports; hidden labels remain masked');
