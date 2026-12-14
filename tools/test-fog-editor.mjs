// Teste do editor de névoa com o código de produção e um Canvas/Dom reduzido.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
const origin = await fs.readFile(new URL('../public/js/mesa.js', import.meta.url), 'utf8');
const src = origin.replace('  window.Mesa =', `  window.FogTest = {
  render: render, enable: setFog, paint: pintarNevoa, finish: concluirNevoa, draw: drawFog, cancel: cancelarRascunhoNevoa,
  shape: (kind) => { fogShape = kind; }, preview: (on) => { fogPreview = on; },
  draft: () => fogDraft, undo: () => undoStack.at(-1)?.desfazer(),
};\n  window.Mesa =`);
assert.notEqual(src, origin);
const log = [];
const ctx = (layer) => new Proxy({}, {
  get(object, name) {
    if (name in object) return object[name];
    if (name === 'getTransform') return () => ({ a: 1 });
    if (name === 'createRadialGradient') return () => ({ addColorStop() {} });
    return (...args) => { if (name === 'fillRect' || name === 'drawImage') log.push([layer, name, object.fillStyle]); };
  },
});
const widgets = new Map();
const element = (props = {}) => ({ classList: { toggle() {} }, setAttribute() {}, ...props });
const canvas = (layer) => ({ width: 0, height: 0, getContext: () => ctx(layer) });
widgets.set('#table', element({ hidden: false }));
widgets.set('#stage', element({ getBoundingClientRect: () => ({width: 500, height: 360}) }));
widgets.set('#fog-canvas', canvas('main'));
const calls = [];
const state = { walls: [], vision: false, map: {grid: {size: 64}}, fog: {on: true, cells: []}, tokens: [] };
let master = true;
const window = { App: { state: () => state, me: () => ({ id: 'test' }), isMaster: () => master,
  api: async (type, payload) => {
    calls.push({type,payload});
    if (type === 'fog.paint') {
      const map = new Map(state.fog.cells.map((c) => [c.join(','), c]));
      for (const cell of payload.cells) {
        if (payload.erase) map.delete(cell.join(',')); else map.set(cell.join(','), cell);
      }
      state.fog.cells = Array.from(map.values()); if (!payload.erase) state.fog.on = true;
    }
    if (type === 'fog.set') state.fog.on = payload.on;
  }, toast() {} } };
vm.runInNewContext(src, {window, document: {querySelector: s => widgets.get(s), querySelectorAll: () => [],
  createElement: () => canvas('manual')}, console});
const fog = window.FogTest;
const paint = (x, y, start) => fog.paint({ x, y }, start);
const settle = () => new Promise((resolve) => setImmediate(resolve));
fog.enable(true);
paint(0, 0, true); paint(640, 0, false); fog.finish(); await settle();
const central = (list) => new Set(list.filter((p) => p[1] === 0).map((p) => p[0]));
assert.equal(central(state.fog.cells).has(320), true, 'pincel rápido não deixa lacunas');
fog.shape('rect'); paint(0, 0, true); paint(192, 192, false); fog.finish(); await settle();
await fog.undo(); await settle();
assert.equal(central(state.fog.cells).has(128), true, 'desfazer preserva a revelação antiga');
assert.equal(state.fog.cells.some((c) => c[0] === 128 && c[1] === 192), false, 'desfazer retira apenas a diferença');
fog.shape('polygon'); paint(0, 128, true); paint(320, 128, true); paint(0, 448, true);
assert.equal(fog.draft().points.length, 3); fog.finish(); await settle();
assert.equal(state.fog.cells.some((c) => c[0] === 64 && c[1] === 192), true, 'polígono cobre o interior');
assert.equal(state.fog.cells.some((c) => c[0] === 256 && c[1] === 384), false, 'polígono deixa o exterior intacto');
fog.preview(true); const antes = calls.length; paint(0, 0, true); fog.finish(); fog.draw();
assert.equal(calls.length, antes, 'prévia local não altera a névoa na mesa');
assert.equal(log.some(([l, action, style]) => l === 'manual' && action === 'fillRect' && style === 'rgb(7,4,18)'), true);
fog.preview(false); master = false; fog.enable(true); paint(0, 0, true); fog.finish();
assert.equal(calls.length, antes, 'jogador não pode ativar a ferramenta');
const drawCount = log.filter(([, op]) => op === 'drawImage').length;
state.fog = {on:true, cells:[]};
fog.render(state, 'fog');
assert.equal(log.filter(([, op]) => op === 'drawImage').length, drawCount + 1, 'evento de névoa repinta sem esperar um quadro');
console.log('PASS pincel, retângulo, polígono, desfazer preciso, prévia local e bloqueio por papel');
