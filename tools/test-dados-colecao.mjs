import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const ctx=vm.createContext({});
const dir=new URL('../public/js/',import.meta.url);
for (const f of ['dados-classicos.js','dados-especiais.js','dados-materiais.js','dados.js']) vm.runInContext(fs.readFileSync(new URL(f,dir),'utf8'),ctx,{filename:f});
const m=ctx.FrontiersDadosMateriais;
const ids=m.skins.map(s=>s.id);
assert.equal(ids.length,29);
assert.equal(new Set(ids).size,29);
assert.equal(m.skins.filter(s=>s.grupo==='classicos').length,10);
assert.equal(m.skins.filter(s=>s.grupo==='especiais').length,19);
const server=fs.readFileSync(new URL('../server.mjs',import.meta.url),'utf8');
const permitidas=new Set(JSON.parse(server.match(/const DICE_SKINS = new Set\((\[[\s\S]*?\])\)/)[1]));
for (const s of m.skins) {
  assert.match(s.id,/^[a-z]+(?:-[a-z]+)*$/); assert.ok(s.nome);
  for (const k of ['base','luz','sombra','numero','borda']) assert.match(s[k],/^#[0-9a-f]{6}$/i,s.id+' '+k);
  assert.ok(permitidas.has(s.id));assert.equal(ctx.DadosLogica.skinPorId(s.id).id,s.id);
  if(s.nucleo)assert.ok(m.tipo(s)>0,s.id);
}
assert.equal(ctx.DadosLogica.skinPorId('gosma-anomala').nome,'Gosma Anômala');
assert.equal(m.tipo(ctx.DadosLogica.skinPorId('buraco-negro')),11);
assert.equal(m.tipo(ctx.DadosLogica.skinPorId('supernova')),12);
assert.equal(m.tipo(ctx.DadosLogica.skinPorId('eclipse-solar')),13);
console.log('PASS: 29 materiais únicos, filtros e IDs oficiais de rolagem.');
