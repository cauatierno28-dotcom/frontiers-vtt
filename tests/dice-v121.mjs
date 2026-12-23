// Isolated server/renderer regression. No production requests or real campaign data.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {criticalFaces} from '../lib/criticos.mjs';
const require=createRequire(import.meta.url);
const dice=require('../public/js/dados.js');
const dir=await mkdtemp('/tmp/fvtt-dice-v121-'), rng=dir+'/rng.json';
let seq=0, child;
try {
 await writeFile(rng,'[]');
 child=spawn(process.execPath,['--import','./tests/dice-rng-fixture.mjs','server.mjs'],{cwd:new URL('../',import.meta.url),env:{...process.env,HOST:'127.0.0.1',PORT:'0',DATA_DIR:dir,DICE_QA_QUEUE:rng,VFX_AI_ENABLE:'0'},stdio:['ignore','pipe','inherit']});
 const port=await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(new Error('no server')),6000);child.once('exit',reject);child.stdout.on('data',d=>{const x=String(d).match(/http:\/\/127\.0\.0\.1:(\d+)/);if(x){clearTimeout(t);resolve(x[1]);}})});
 const base='http://127.0.0.1:'+port;
 async function req(path,body,cookie){const r=await fetch(base+path,{...(body?{method:'POST',body:JSON.stringify(body)}:{}),headers:{...(body?{'content-type':'application/json'}:{}),...(cookie?{cookie}:{})}});const j=await r.json();assert(r.ok,JSON.stringify(j));return {j,cookie:r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ')};}
 const created=await req('/api/rooms',{name:'Dice QA',memberName:'GM'});
 const gm={memberId:created.j.memberId,cookie:created.cookie};
 const room='/api/rooms/'+created.j.code;
 const seats=await Promise.all(['P1','P2'].map(async name=>{let j=await req(room+'/join',{name});return {memberId:j.j.memberId,cookie:j.cookie}}));
 const [p,s]=seats;
 async function state(seat){return (await req(room+'/state?format=compact&member='+seat.memberId,null,seat.cookie)).j.state;}
 async function act(seat,type,payload){return (await req(room+'/action',{memberId:seat.memberId,type,payload,boardEpoch:(await state(seat)).boardEpoch,clientId:'dice-reg-'+(++seq)},seat.cookie)).j;}
 async function roll(values,payload){await writeFile(rng,JSON.stringify(values));const r=(await act(p,'roll',{mode:'publica',...payload})).roll;assert.deepEqual(JSON.parse(await readFile(rng,'utf8')),[],'check expected random calls');return r;}
 const mixed=[4,6,8,10,12,20,100].map(sides=>({sides,count:1}));
 let z=await roll([4,3,2,1,6,20,100,8,2,5],{dice:mixed,modifier:-2,advantage:'desvantagem',exploding:true});
 assert.equal(z.advantageGroupIndex,5);
 assert.deepEqual(z.advantageRolls,[20,8]);
 assert.deepEqual(z.dice[5].results,[8]);
 assert.equal(z.total,129); // d4 4+2, d100 100+5, d20 kept 8 plus other dice and -2
 assert.equal(dice.verificarConsistencia(z).ok,true);
 assert.deepEqual(dice.normalizarDadosRegistro(z).filter(d=>d.dropped),[{sides:20,value:20,dropped:true}]);
 assert.deepEqual(criticalFaces(z),{critical:0,fumble:0});
 assert.equal(dice.zapCritico({...z,skinId:'zap'}),false);
 assert.match(dice.formulaDeRolagem(z),/1d20/);assert.match(dice.formulaDeRolagem(z),/1d100/);
 z=await roll([2,13,20,20,1],{dice:[{sides:4,count:1},{sides:20,count:1}],modifier:3,advantage:'vantagem',exploding:true});
 assert.deepEqual(z.dice[1].results,[20,20,1]);assert.equal(z.total,46);
 assert.deepEqual(criticalFaces(z),{critical:1,fumble:0});assert.equal(dice.verificarConsistencia(z).ok,true);
 assert.equal(dice.zapCritico({...z,skinId:'zap'}),true);
 assert.deepEqual(dice.normalizarDadosRegistro(z).filter(d=>d.exploded).map(d=>d.value),[20,1]);
 let hist=(await state(s)).rolls.find(r=>r.id===z.id);assert.equal(hist.total,46);
 z=await roll([20,1],{dice:[{sides:20,count:1}],advantage:'desvantagem',exploding:true,mode:'reservada'});
 assert.deepEqual(criticalFaces(z),{critical:0,fumble:1});assert.equal(z.total,1);
 assert(!(await state(s)).rolls.find(r=>r.id===z.id));assert.equal((await state(gm)).rolls.find(r=>r.id===z.id).total,1);
 z=await roll([10,20,3],{dice:[{sides:20,count:1}],advantage:'vantagem',exploding:true,mode:'cega'});
 assert.equal(z.total,undefined);assert.equal(z.advantageRolls,undefined);assert.equal(z.dice,undefined);assert.equal(z.advantageGroupIndex,undefined);
 assert.equal((await state(gm)).rolls.find(r=>r.id===z.id).total,23);
 assert(!(await state(s)).rolls.find(r=>r.id===z.id));
 const legacy={dice:[{sides:4,count:1,results:[3]},{sides:20,count:1,results:[12]}],modifier:0,total:15,advantageRolls:[3,1],advantage:'vantagem'};
 assert.equal(dice.verificarConsistencia(legacy).ok,true);assert.deepEqual(dice.normalizarDadosRegistro(legacy).filter(d=>d.dropped),[{sides:4,value:1,dropped:true}]);
 console.log('PASS: deterministic server roll, mixed D4-D100, discarded maximum no explosion, kept maximum explosion chain, base criticals, public/reserved/blind privacy, legacy rendering');
}finally{if(child&&child.exitCode===null){child.kill();await once(child,'exit')}await rm(dir,{recursive:true,force:true});}
