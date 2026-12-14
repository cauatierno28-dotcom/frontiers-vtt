/* Prova visual dos VFX: roda pintarVfx real de mesa.js num canvas de
 * software e gera PNG das 12 famílias (lendário, t=0.55). */
import fs from 'node:fs';
import zlib from 'node:zlib';

const mesa = fs.readFileSync(new URL('../public/js/mesa.js', import.meta.url), 'utf8');
const ini = mesa.indexOf('function vfxRand');
const fim = mesa.indexOf('var vfxAtivos');
if (ini < 0 || fim < 0) throw new Error('pintarVfx não encontrado');
let codigo = mesa.slice(ini, fim)
  .replace("var vfxQualidade = 'normal';", "var vfxQualidade = 'normal';")
  .replace(/try \{ vfxQualidade = localStorage[^}]*\} catch \(e\) \{\}/, '');
const pintarVfx = new Function(codigo + '; return pintarVfx;')();

const W = 1200, H = 900, px = new Uint8Array(W * H * 3);
function set(x, y, r, g, b, a = 1) {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = px[i] * (1 - a) + r * a;
  px[i + 1] = px[i + 1] * (1 - a) + g * a;
  px[i + 2] = px[i + 2] * (1 - a) + b * a;
}
for (let i = 0; i < W * H; i++) { px[i * 3] = 18; px[i * 3 + 1] = 11; px[i * 3 + 2] = 34; }

function hex(c) {
  const m = /^#(..)(..)(..)$/.exec(c || '');
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [255, 255, 255];
}

function makeCtx(ox, oy) {
  let path = [], fill = '#fff', stroke = '#fff', alpha = 1, lw = 2;
  let tx = 0, ty = 0, rot = 0;
  const P = (x, y) => {
    const c = Math.cos(rot), s = Math.sin(rot);
    return [ox + tx + x * c - y * s, oy + ty + x * s + y * c];
  };
  function line(x1, y1, x2, y2, cor, a) {
    const d = Math.max(1, Math.hypot(x2 - x1, y2 - y1));
    for (let i = 0; i <= d; i += 0.7) {
      const x = x1 + (x2 - x1) * i / d, y = y1 + (y2 - y1) * i / d;
      for (let dx = -lw / 2; dx <= lw / 2; dx += 0.8)
        for (let dy = -lw / 2; dy <= lw / 2; dy += 0.8)
          set(x + dx, y + dy, cor[0], cor[1], cor[2], a);
    }
  }
  function polyFill(pts, cor, a) {
    if (pts.length < 3) return;
    const ys = pts.map(p => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) {
      const xs = [];
      for (let i = 0; i < pts.length; i++) {
        const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
        if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y))
          xs.push(x1 + (y - y1) / (y2 - y1) * (x2 - x1));
      }
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2)
        for (let x = xs[i]; x <= xs[i + 1]; x++) set(x, y, cor[0], cor[1], cor[2], a);
    }
  }
  return {
    set fillStyle(v) { fill = v; }, get fillStyle() { return fill; },
    set strokeStyle(v) { stroke = v; }, get strokeStyle() { return stroke; },
    set globalAlpha(v) { alpha = v; }, get globalAlpha() { return alpha; },
    set lineWidth(v) { lw = v; }, get lineWidth() { return lw; },
    shadowColor: '', shadowBlur: 0, font: '', textAlign: '',
    save() {}, restore() { tx = ty = rot = 0; },
    translate(x, y) { tx += x; ty += y; }, rotate(r) { rot += r; },
    beginPath() { path = []; },
    moveTo(x, y) { path.push({ t: 'm', p: P(x, y) }); },
    lineTo(x, y) { path.push({ t: 'l', p: P(x, y) }); },
    quadraticCurveTo(cx, cy, x, y) {
      const ini2 = path.length ? path[path.length - 1].p : P(cx, cy);
      for (let i = 1; i <= 16; i++) {
        const t = i / 16, [ex, ey] = P(x, y), [ccx, ccy] = P(cx, cy);
        path.push({ t: 'l', p: [
          (1 - t) * (1 - t) * ini2[0] + 2 * (1 - t) * t * ccx + t * t * ex,
          (1 - t) * (1 - t) * ini2[1] + 2 * (1 - t) * t * ccy + t * t * ey] });
      }
    },
    arc(x, y, r, a0, a1, ccw) {
      const steps = 40;
      for (let i = 0; i <= steps; i++) {
        const a = a0 + (a1 - a0) * (ccw ? 1 - i / steps : i / steps);
        const p = P(x + Math.cos(a) * r, y + Math.sin(a) * r);
        path.push({ t: i === 0 && !path.length ? 'm' : 'l', p });
      }
    },
    ellipse(x, y, rx, ry, rotE, a0, a1) {
      const steps = 44;
      for (let i = 0; i <= steps; i++) {
        const a = a0 + (a1 - a0) * i / steps;
        const ex = Math.cos(a) * rx, ey = Math.sin(a) * ry;
        const c = Math.cos(rotE || 0), s = Math.sin(rotE || 0);
        path.push({ t: i === 0 && !path.length ? 'm' : 'l',
          p: P(x + ex * c - ey * s, y + ex * s + ey * c) });
      }
    },
    closePath() { if (path.length) path.push({ t: 'l', p: path[0].p }); },
    fill() { polyFill(path.map(s2 => s2.p), hex(fill), Math.min(1, alpha)); },
    stroke() {
      const cor = hex(stroke);
      for (let i = 1; i < path.length; i++)
        if (path[i].t === 'l')
          line(path[i - 1].p[0], path[i - 1].p[1], path[i].p[0], path[i].p[1], cor, Math.min(1, alpha));
    },
    fillRect(x, y, w, h) {
      polyFill([P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)], hex(fill), Math.min(1, alpha));
    },
    strokeRect(x, y, w, h) {
      const cor = hex(stroke), pts = [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h), P(x, y)];
      for (let i = 1; i < pts.length; i++)
        line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], cor, Math.min(1, alpha));
    },
    fillText() {},
  };
}

const FAMILIAS = [
  ['fogo', '#ff7a3c', '🔥'], ['gelo', '#7fd4ff', '❄️'], ['raio', '#ffe45e', '⚡'],
  ['cura', '#62e39a', '💚'], ['escudo', '#8fb7ff', '🛡'], ['veneno', '#9be15d', '☠'],
  ['explosao', '#ff9f43', '💥'], ['portal', '#b388ff', '🌀'], ['flechas', '#ffd28f', '🏹'],
  ['sombra', '#8e7cc3', '🌑'], ['luz', '#fff3b0', '✨'], ['terra', '#c9a06c', '🪨'],
];
FAMILIAS.forEach(([family, color, icon], i) => {
  const cx = (i % 4) * 300 + 150, cy = Math.floor(i / 4) * 300 + 170;
  const ctx = makeCtx(0, 0);
  pintarVfx(ctx, { v: { family, color, icon, power: 2.2 }, seed: 7 + i * 13 },
    cx, cy, 62, 0.55, false);
});

/* PNG */
function crc32(buf) {
  let tabela = crc32.tabela;
  if (!tabela) {
    tabela = crc32.tabela = [];
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      tabela[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (const b of buf) crc = tabela[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(tipo, dados) {
  const len = Buffer.alloc(4); len.writeUInt32BE(dados.length);
  const corpo = Buffer.concat([Buffer.from(tipo), dados]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(corpo));
  return Buffer.concat([len, corpo, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; ihdr[9] = 2;
const raw = Buffer.alloc(H * (1 + W * 3));
for (let y = 0; y < H; y++)
  Buffer.from(px.buffer, y * W * 3, W * 3).copy(raw, y * (1 + W * 3) + 1);
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw)),
  chunk('IEND', Buffer.alloc(0)),
]);
const destino = new URL('../vfx-prova.png', import.meta.url);
fs.writeFileSync(destino, png);
console.log('vfx-prova.png', png.length, 'bytes');
