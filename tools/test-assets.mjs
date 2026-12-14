/* Testes do pacote de assets de mesa — sem DOM. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const aqui = dirname(fileURLToPath(import.meta.url));
const fonte = readFileSync(join(aqui, '..', 'public', 'js', 'assets.js'), 'utf8');
const sandbox = { module: { exports: {} }, console };
vm.runInNewContext(fonte, sandbox, { filename: 'assets.js' });
const A = sandbox.module.exports;
assert.ok(A && A.ICONES, 'assets exportados');

let passaram = 0;
const teste = (nome, fn) => { fn(); passaram++; console.log('ok -', nome); };

teste('ícones de condição/magia presentes', () => {
  const ids = A.ICONES.map((p) => p.id);
  for (const id of ['fogo', 'gelo', 'raio', 'cura', 'veneno', 'sono', 'invisivel', 'caido', 'escudo'])
    assert.ok(ids.includes(id), 'faltou ícone ' + id);
});

teste('todo asset renderiza SVG válido sem NaN/undefined', () => {
  for (const p of A.ICONES) {
    const svg = A.svgIcone(p.id);
    assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'), p.id);
    assert.ok(!/NaN|undefined/.test(svg), p.id);
  }
  assert.equal(A.svgIcone('nao-existe'), '');
});

teste('dataUrl pronta para token', () => {
  const url = A.dataUrl(A.svgIcone('fogo'));
  assert.ok(url.startsWith('data:image/svg+xml;charset=utf-8,'));
  assert.ok(url.length < 900000, 'cabe no teto do servidor');
});

teste('props: 8 objetos nos dois estilos, SVG válido', () => {
  assert.equal(A.PROPS.map((p) => p.id).join(','),
    'bau,fogueira,mesa,barril,arvore,pedra,porta,armadilha');
  assert.equal(A.ESTILOS_PROP.map((e) => e.id).join(','), 'medieval,cartoon');
  for (const prop of A.PROPS) {
    for (const estilo of ['medieval', 'cartoon']) {
      const svg = A.svgProp(prop.id, estilo);
      assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'), prop.id + '/' + estilo);
      assert.ok(!/NaN|undefined/.test(svg), prop.id + '/' + estilo);
      assert.ok(svg.length > 400, prop.id + '/' + estilo + ' tem arte de verdade');
    }
    assert.notEqual(A.svgProp(prop.id, 'medieval'), A.svgProp(prop.id, 'cartoon'),
      prop.id + ' muda de verdade entre estilos');
  }
  assert.equal(A.svgProp('nao-existe', 'medieval'), '');
});

console.log('\n' + passaram + ' testes de assets passaram.');
