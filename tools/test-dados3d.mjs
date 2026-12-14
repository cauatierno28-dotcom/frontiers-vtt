/* Geometria real dos dados 3D: faces, opostas e face oficial de frente. */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const aqui = dirname(fileURLToPath(import.meta.url));
const fonte = readFileSync(join(aqui, '..', 'public', 'js', 'dados3d.js'), 'utf8');
const sandbox = { console, Math, Array, Object, Error, WeakMap, Float32Array };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fonte, sandbox, { filename: 'dados3d.js' });
const D3 = sandbox.FrontiersDados3D;
assert.ok(D3 && D3.geometria && D3.render, 'FrontiersDados3D exposto');
let passou = 0;
const teste = (nome, fn) => { fn(); passou++; console.log('ok -', nome); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

teste('poliedros reais: D4/D6/D8/D10/D12/D20 com faces certas', () => {
  for (const sides of [4, 6, 8, 10, 12, 20]) {
    const geo = D3.geometria(sides);
    assert.equal(geo.faces.length, sides, `d${sides} faces`);
    const valores = geo.faces.map((f) => f.valor).sort((a, b) => a - b);
    const esperado = sides === 10
      ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
      : Array.from({ length: sides }, (_, i) => i + 1);
    assert.deepEqual(JSON.parse(JSON.stringify(valores)), esperado, `d${sides} valores`);
    for (const face of geo.faces) {
      assert.ok(face.verts.length >= 3);
      assert.ok(Math.abs(Math.hypot(...face.normal) - 1) < 1e-6, 'normal unitária');
      assert.ok(dot(face.normal, face.centro) > 0, 'normal pra fora');
    }
  }
});

teste('faces opostas somam sides+1 (d10 soma 9)', () => {
  for (const sides of [6, 8, 10, 12, 20]) {
    const geo = D3.geometria(sides);
    for (const face of geo.faces) {
      const oposta = geo.faces.find((o) => dot(o.normal, face.normal) < -0.9);
      assert.ok(oposta, `d${sides} tem oposta`);
      assert.equal(face.valor + oposta.valor, sides === 10 ? 9 : sides + 1);
    }
  }
});

teste('face de cima = valor oficial, de frente e em pé, todo valor', () => {
  for (const sides of [4, 6, 8, 10, 12, 20]) {
    const geo = D3.geometria(sides);
    for (const face of geo.faces) {
      const rot = D3.orientacaoAlvo(sides, face.valor);
      const n = D3.aplicarMatriz(rot, face.normal);
      assert.ok(Math.abs(n[0]) < 1e-6 && Math.abs(n[1]) < 1e-6 && Math.abs(n[2] - 1) < 1e-6,
        `d${sides}=${face.valor} de frente: ${n}`);
    }
  }
});

teste('WebGL próprio sem biblioteca, com luz e textura de skin', () => {
  assert.ok(fonte.includes("getContext('webgl'"));
  assert.ok(fonte.includes('espec') && fonte.includes('texturaFace'));
  assert.ok(!/three|babylon/i.test(fonte), 'sem biblioteca pesada');
});

console.log(`\n${passou} testes de dados 3D passaram.`);
