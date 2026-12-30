import assert from 'node:assert/strict';
import {createVfxLocally as quick,validateVfxPromptConstraints as verify} from '../lib/vfx-local.mjs';
import {studioAvailability,generateStudio} from '../lib/vfx-ia.mjs';
import {readScene,fitCastToBoard} from '../public/js/estudio-cena.mjs';

const track=(r,k)=>r.tracks.find(t=>t.kind===k);
const count=(r,k)=>track(r,k)?.count;
const none=(r,k)=>assert.equal(track(r,k),undefined,k+' should be absent');
function scene(prompt){const r=quick(prompt);assert.deepEqual(r,readScene(r));return r;}
function rejects(prompt,pattern){assert.throws(()=>quick(prompt),e=>e.status===422&&e.code==='studio_needs_details'&&pattern.test(e.message),prompt);}
let r=scene('Raio elétrico azul no inimigo, em linha reta.');
assert.equal(r.material,'electric');assert.equal(r.form,'TIRO');assert.equal(r.palette[0],'#397fff');
assert.equal(track(r,'projectile').motion,'snap');
r=scene('Disparo de fogo vermelho com núcleo azul e contorno preto.');
assert.equal(r.material,'fire');assert.deepEqual(r.palette, ['#f04452','#171220','#397fff']);
r=scene('Dois longos chicotes elétricos roxos, sem fumaça.');
assert.equal(r.form,'ELO');assert.equal(r.material,'electric');assert.equal(count(r,'lash'),2);assert.equal(r.palette[0],'#a66bff');none(r,'smoke');
r=scene('Dois chicotes elétricos roxos acertam o inimigo, sem fumaça, núcleo azul.');
assert.equal(count(r,'lash'),2);none(r,'smoke');assert.equal(r.palette[2],'#397fff');
r=scene('Two purple lightning whips, without smoke.');
assert.equal(r.material,'electric');assert.equal(count(r,'lash'),2);none(r,'smoke');
r=scene('Minha arma espectral aparece e dispara três projéteis azuis no inimigo, com faíscas no impacto.');
assert.equal(r.form,'TIRO');assert.equal(r.material,'spirit');assert.equal(count(r,'projectile'),3);
assert(track(r,'conjure').startMs<track(r,'projectile').startMs);assert.equal(track(r,'impact').startMs,track(r,'projectile').endMs);
assert(track(r,'shower'));const fitted=fitCastToBoard(r,{x:0,y:0},{x:400,y:0},100);assert.equal(track(fitted,'impact').startMs,track(fitted,'projectile').endMs);
r=scene('Soco de fogo vermelho #F00 no inimigo sem fumaça.');
assert.equal(r.form,'TOQUE');assert.equal(r.material,'fire');assert.equal(r.palette[0],'#ff0000');assert.equal(count(r,'strike'),1);none(r,'projectile');none(r,'smoke');
r=scene('Fire projectile #ed3412 with blue core (#1122ff) and black outline');assert.deepEqual(r.palette,['#ed3412','#171220','#1122ff']);
r=scene('Três projéteis elétricos de cor azul #0055FF, contorno preto e núcleo #AAFFE0, em arco, duração 2 segundos.');
assert.deepEqual(r.palette,['#0055ff','#171220','#aaffe0']);assert.equal(count(r,'projectile'),3);assert.equal(track(r,'projectile').motion,'sweep');assert.equal(r.durationMs,2000);assert.equal(track(r,'impact').startMs,track(r,'projectile').endMs);
r=scene('Cinco projéteis de gelo verde em zigue-zague, sem fumaça, explosão ou impacto.');assert.equal(count(r,'projectile'),5);assert.equal(track(r,'projectile').motion,'drift');none(r,'smoke');none(r,'impact');
r=scene('Disparo em arco verde neon, sem fumaça, com faíscas.');none(r,'smoke');assert(track(r,'shower'));assert.equal(track(r,'projectile').motion,'sweep');
r=scene('Chuva de três pedras cor laranja.');assert.equal(r.form,'FOCO');assert.equal(count(r,'shower'),3);assert.equal(r.palette[0],'#fc841c');
r=scene('Escudo de gelo no alvo');assert.equal(r.form,'FOCO');
r=scene('Escudo de gelo envolve meu token');assert.equal(r.form,'EU');
r=scene('Chicotes elétricos azuis: 2');assert.equal(count(r,'lash'),2);
r=scene('Uma arma espectral dispara 3 vezes');assert.equal(count(r,'projectile'),3);
r=scene('Blue lightning');assert.equal(r.material,'electric');assert.equal(r.form,'TIRO');
r=scene('Duas bolas de fogo');assert.equal(count(r,'projectile'),2);
r=scene('Dois relâmpagos azuis');assert.equal(count(r,'projectile'),2);
r=scene('Chicotes duplos elétricos');assert.equal(count(r,'lash'),2);
r=scene('explosão de luz dourada, duração 1,5 segundos');assert.equal(r.durationMs,1500);
r=scene('Disparo de sombra roxo');assert.equal(r.material,'shadow');assert.equal(r.palette[0],'#a66bff');
r=scene('Rajada elétrica sem rastro de fumaça');none(r,'smoke');
// Existing presets must keep working, including natural materials, shape and title.
for(const p of [
 'Minha arma espectral aparece e dispara dois projéteis azuis no inimigo, com faíscas no impacto.',
 'Dois chicotes elétricos roxos acertam o inimigo, sem fumaça.',
 'Uma espada dá um corte de fogo vermelho no inimigo, com brasas no impacto.',
 'Um escudo de gelo azul envolve meu token.',
 'Uma chuva de pedras cai no ponto marcado, com estilhaços.'
])scene(p);
// Reject rather than silently substituting unsupported or contradictory details.
rejects('Dois ou três chicotes roxos',/quantidade/);
rejects('Seis projéteis azuis',/1 e 5/);
rejects('Dois socos de fogo',/por vez/);
rejects('Três disparos e dois chicotes no inimigo',/mais de um gesto/);
rejects('Disparo de fogo e gelo',/mais de um material/);
rejects('Disparo em espiral roxo',/trajetória/);
rejects('Cone de fogo com rajada',/cone/);
rejects('Disparo azul sem rastro',/rastro/);
rejects('Soco de fogo sem impacto',/contato embutido/);
rejects('Disparo vermelho sem vermelho',/pedida e proibida/);
rejects('Um disparo com cor principal #GGGGGG',/hexadecimal/);
rejects('Disparo vermelho com núcleo azul e núcleo verde',/mesma parte/);
rejects('Disparo duração 4 segundos',/duração/);
rejects('Disparo azul sem som',/individual/);
rejects('Dois chicotes, um roxo e outro vermelho',/paleta/);
rejects('Vários disparos roxos',/quantos/);
// Optional AI provider does not automatically enable or make a network request.
// Only test validation and deny with an explicit stub.
assert.equal(studioAvailability('ABCD',{}).available,false);
await assert.rejects(()=>generateStudio('dois chicotes',{room:'ABCD',actor:'a',master:true,env:{},fetchImpl:()=>{throw Error('unexpected network');}}),e=>e.status===503);
const ai=scene('2 projéteis #0011ee reto, núcleo #ffffff, sem fumaça');
assert.equal(verify('2 projéteis #0011ee reto, núcleo #ffffff, sem fumaça',ai),ai);
assert.throws(()=>verify('dois projéteis #0011ee', {...ai,palette:['#ff0000',ai.palette[1],ai.palette[2]]}),e=>e.status===422);
assert.throws(()=>verify('dois projéteis azuis', {...ai,palette:['#ff0000',ai.palette[1],ai.palette[2]]}),e=>e.status===422);
assert.throws(()=>verify('dois projéteis', {...ai,tracks:ai.tracks.map(t=>t.kind==='projectile'?{...t,count:1}:t)}),e=>e.status===422);
assert.throws(()=>verify('dois projéteis sem fumaça',scene('dois projéteis')),e=>e.status===422);
console.log('VFX v122: PT/EN, palette roles and HEX, gestures, timing, negatives, counts, unsupported inputs, AI disabled/validation: OK');
