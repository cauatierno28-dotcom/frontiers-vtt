import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Script, createContext } from 'node:vm';

const sandbox = createContext({});
new Script(readFileSync(new URL('../public/js/efeitos-visuais.js', import.meta.url), 'utf8')).runInContext(sandbox);
const fx = sandbox.FrontiersVfx;
const families = ['fogo', 'gelo', 'raio', 'cura', 'escudo', 'veneno', 'explosao', 'portal', 'flechas', 'sombra', 'luz', 'terra', 'visao', 'sonar', 'rastros', 'pressentir', 'teleporte', 'correntes', 'nevoeiro', 'corte', 'agua', 'vendaval', 'gravidade', 'selo', 'fuligem', 'sinos', 'fitas', 'vidro', 'flora', 'engrenagem', 'origami', 'plasma'];
const variants = [[1, 0], [1.5, 18], [.7, -18], [1.25, 36], [1.8, -36], [2.2, 54]];
const times = [0, .05, .12, .24, .45, .66, .85, .99, 1];

function probe() {
  const stack = [], ops = [];
  let peak = 0;
  const target = { globalAlpha: 1 };
  const record = (name, args = []) => {
    for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a), name + ' finite');
    ops.push([name, ...args]);
  };
  const ctx = new Proxy(target, {
    set(o, name, val) { o[name] = val; record(name, [typeof val === 'object' ? '<gradient>' : val]); return true; },
    get(o, name) {
      if (name === 'save') return () => { stack.push({ ...o }); peak = Math.max(peak, stack.length); record(name); };
      if (name === 'restore') return () => { assert.ok(stack.length, 'restore is balanced'); const state = stack.pop(); for (const k of Object.keys(o)) delete o[k]; Object.assign(o, state); record(name); };
      if (name in o) return o[name];
      return (...args) => {
        record(name, args);
        if (name === 'arc') assert.ok(args[2] > 0, 'arc radius positive');
        if (name === 'ellipse') assert.ok(args[2] > 0 && args[3] > 0, 'ellipse radii positive');
        if (name === 'createRadialGradient') assert.ok(args[2] >= 0 && args[5] > 0, 'gradient radii valid');
        if (name === 'createLinearGradient' || name === 'createRadialGradient') return {
          addColorStop(stop, color) {
            assert.ok(stop >= 0 && stop <= 1);
            assert.match(color, /^hsla\(-?[\d.]+,[\d.]+%,[\d.]+%,[\d.]+\)$/);
            record('addColorStop', [stop, color]);
          }
        };
      };
    },
  });
  return {
    ctx, ops, finish() {
      assert.equal(stack.length, 0);
      assert.deepEqual(target, { globalAlpha: 1 });
      assert.ok(peak < 5);
      return createHash('sha256').update(JSON.stringify(ops)).digest('hex');
    },
  };
}

const mids = new Set();
let checked = 0, normalOps = 0, reducedOps = 0;
for (const family of families) {
  assert.ok(fx.duration(family, false) >= 800);
  assert.equal(fx.duration(family, true), 625);
  const variantsAtMidpoint = new Set();
  for (const [power, hue] of variants) {
    const effect = { family, power, hue, icon: '✦' };
    for (const t of times) {
      for (const options of [{ seed: 13 }, { seed: 13, reducedQuality: true }, { seed: 13, reducedMotion: true }]) {
        const p = probe();
        fx.paint(p.ctx, effect, 320, 260, 84, t, options);
        const fingerprint = p.finish();
        checked++;
        assert.ok(p.ops.length < 1100, family + ' draw budget');
        if (options.reducedMotion) {
          assert.ok(p.ops.some(([n]) => n === 'fillText'), 'reduced motion has a fixed icon');
          assert.ok(!p.ops.some(([n]) => n === 'createRadialGradient' || n === 'bezierCurveTo'), 'no animated bursts in static mode');
        } else if (options.reducedQuality) reducedOps += p.ops.length;
        else {
          normalOps += p.ops.length;
          if (t === .24) {
            variantsAtMidpoint.add(fingerprint);
            if (hue === 0) mids.add(fingerprint);
            const duplicate = probe();
            fx.paint(duplicate.ctx, effect, 320, 260, 84, t, options);
            assert.equal(duplicate.finish(), fingerprint, 'same seed gives identical draw calls');
          }
        }
      }
    }
  }
  assert.equal(variantsAtMidpoint.size, 6, family + ' six distinctive variants');
}
assert.equal(mids.size, families.length, 'distinctive family choreographies');
assert.ok(reducedOps < normalOps * .75, 'reduced quality materially reduces draw operations');
assert.equal(fx.duration('constructor', false), fx.duration('fogo', false));
const badInput = probe();
fx.paint(badInput.ctx, { family: 'fogo' }, NaN, 0, 1, 0);
fx.paint(badInput.ctx, { family: 'fogo' }, 0, 0, -1, 0);
assert.equal(badInput.ops.length, 0);
console.log(checked + ' quadros VFX verificados; qualidade reduzida: ' + Math.round(reducedOps / normalOps * 100) + '% das operações de desenho.');

new Script(readFileSync(new URL('../public/js/vfx-moldes.js', import.meta.url), 'utf8')).runInContext(sandbox);
const molds = sandbox.FrontiersVfxMoldes;
assert.equal(molds.modes.length,8);
assert.equal(molds.recipes.length,12);
assert.equal(new Set(molds.recipes.map(r=>r.id)).size,12);
let compositions=0;
for (const family of families) {
  const tracks = new Set();
  for (const {id:layout} of molds.modes) {
    const keyframes = [];
    for (const t of [.28,.51,.75]) {
      const p=probe();
      molds.render(p.ctx,{family,power:1,hue:0},160,120,44,t,{seed:9},
        {layout,tint:'violeta',scale:1.5,angle:45,reach:2.3});
      keyframes.push(p.finish());
      assert.ok(p.ops.some(([op])=>['arc','ellipse','stroke','fill'].includes(op)));
    }
    tracks.add(keyframes.join(','));
    compositions++;
  }
  assert.equal(tracks.size,8);
}
const style=molds.valid({layout:'constructor',tint:'x',scale:40,angle:900,reach:0});
assert.equal(style.layout,'impacto');assert.equal(style.scale,1.8);assert.equal(style.reach,.8);
console.log(compositions + ' bases × moldes verificadas com 3 quadros por combinação; 12 receitas válidas.');
