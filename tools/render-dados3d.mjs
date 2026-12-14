/* Render de prova dos dados 3D: rasterizador de software usando a MESMA
 * geometria/orientação de public/js/dados3d.js. Gera PNG pra inspeção
 * visual (face de cima = valor oficial, volume, luz/sombra). */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import zlib from 'node:zlib';

const aqui = dirname(fileURLToPath(import.meta.url));
const sandbox = { console, Math, Array, Object, Error, WeakMap, Float32Array };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(readFileSync(join(aqui, '..', 'public', 'js', 'dados3d.js'), 'utf8'), sandbox);
const D3 = sandbox.FrontiersDados3D;

const W = 1100, H = 620;
const pixels = new Uint8Array(W * H * 3);
const zbuf = new Float32Array(W * H).fill(-1e9);
function porPixel(x, y, r, g, b) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  pixels[i] = r; pixels[i + 1] = g; pixels[i + 2] = b;
}
/* feltro roxo escuro com vinheta */
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const d = Math.hypot(x - W / 2, y - H * 0.42) / (W * 0.72);
  const t = Math.min(1, d);
  porPixel(x, y, Math.round(26 - 14 * t), Math.round(19 - 10 * t), Math.round(40 - 22 * t));
}
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const FONTE = {
  0: ['111', '101', '101', '101', '111'], 1: ['010', '110', '010', '010', '111'],
  2: ['111', '001', '111', '100', '111'], 3: ['111', '001', '111', '001', '111'],
  4: ['101', '101', '111', '001', '001'], 5: ['111', '100', '111', '001', '111'],
  6: ['111', '100', '111', '101', '111'], 7: ['111', '001', '010', '010', '010'],
  8: ['111', '101', '111', '101', '111'], 9: ['111', '101', '111', '001', '111'],
};
function desenharNumero(cx, cy, texto, escala, cor) {
  const larguraChar = 4 * escala;
  let x0 = cx - (texto.length * larguraChar - escala) / 2;
  for (const ch of texto) {
    const glifo = FONTE[ch];
    if (glifo) for (let gy = 0; gy < 5; gy++) for (let gx = 0; gx < 3; gx++) {
      if (glifo[gy][gx] !== '1') continue;
      for (let dy = 0; dy < escala; dy++) for (let dx = 0; dx < escala; dx++)
        porPixel(Math.round(x0 + gx * escala + dx), Math.round(cy - 2.5 * escala + gy * escala + dy),
          cor[0], cor[1], cor[2]);
    }
    x0 += larguraChar;
  }
}
function triangulo(p0, p1, p2, cor) {
  const minX = Math.max(0, Math.floor(Math.min(p0[0], p1[0], p2[0])));
  const maxX = Math.min(W - 1, Math.ceil(Math.max(p0[0], p1[0], p2[0])));
  const minY = Math.max(0, Math.floor(Math.min(p0[1], p1[1], p2[1])));
  const maxY = Math.min(H - 1, Math.ceil(Math.max(p0[1], p1[1], p2[1])));
  const area = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p2[0] - p0[0]) * (p1[1] - p0[1]);
  if (!area) return;
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    const w0 = ((p1[0] - x) * (p2[1] - y) - (p2[0] - x) * (p1[1] - y)) / area;
    const w1 = ((p2[0] - x) * (p0[1] - y) - (p0[0] - x) * (p2[1] - y)) / area;
    const w2 = 1 - w0 - w1;
    if (w0 < 0 || w1 < 0 || w2 < 0) continue;
    const z = w0 * p0[2] + w1 * p1[2] + w2 * p2[2];
    const idx = y * W + x;
    if (z <= zbuf[idx]) continue;
    zbuf[idx] = z;
    porPixel(x, y, cor[0], cor[1], cor[2]);
  }
}
const LUZ = (() => { const v = [-0.45, 0.75, 0.85]; const l = Math.hypot(...v); return v.map((c) => c / l); })();
function desenharDado({ sides, valor, rotulo, x, y, r, skin, giro }) {
  /* sombra */
  for (let dy = -r * 0.3; dy < r * 0.3; dy++) for (let dx = -r; dx < r; dx++) {
    if ((dx / r) ** 2 + (dy / (r * 0.3)) ** 2 < 1) {
      const px = Math.round(x + dx + 8), py = Math.round(y + r * 0.88 + dy);
      if (px >= 0 && py >= 0 && px < W && py < H) {
        const i = (py * W + px) * 3;
        pixels[i] *= 0.35; pixels[i + 1] *= 0.35; pixels[i + 2] *= 0.4;
      }
    }
  }
  const geo = D3.geometria(sides);
  const alvo = D3.orientacaoAlvo(sides, valor);
  const vista = D3.matrizEuler(-0.46, 0.38, 0);
  const rot = D3.multiplicarMatriz(vista, giro
    ? D3.multiplicarMatriz(D3.matrizEuler(giro[0], giro[1], giro[2]), alvo)
    : alvo);
  const base = hex(skin.base), luzCor = hex(skin.luz);
  const numeros = [];
  for (const face of geo.faces) {
    const n = D3.aplicarMatriz(rot, face.normal);
    if (n[2] <= 0.02) continue; // face de trás
    const difusa = Math.max(0, n[0] * LUZ[0] + n[1] * LUZ[1] + n[2] * LUZ[2]);
    const sombreamento = 0.34 + difusa * 0.85;
    const cor = base.map((c, i) => Math.min(255, Math.round(
      (c + (luzCor[i] - c) * difusa * 0.55) * sombreamento + difusa * difusa * 26)));
    const pontos = face.verts.map((v) => {
      const p = D3.aplicarMatriz(rot, v);
      return [x + p[0] * r, y - p[1] * r, p[2]];
    });
    for (let i = 1; i + 1 < pontos.length; i++)
      triangulo(pontos[0], pontos[i], pontos[i + 1], cor);
    /* arestas */
    for (let i = 0; i < pontos.length; i++) {
      const a = pontos[i], b = pontos[(i + 1) % pontos.length];
      const passos = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]));
      for (let s = 0; s <= passos; s++)
        porPixel(Math.round(a[0] + (b[0] - a[0]) * s / passos),
          Math.round(a[1] + (b[1] - a[1]) * s / passos), 12, 8, 24);
    }
    if (n[2] > 0.45) {
      const c = D3.aplicarMatriz(rot, face.centro);
      numeros.push({ x: x + c[0] * r, y: y - c[1] * r, z: n[2],
        texto: face.valor === valor && rotulo ? rotulo : String(face.valor) });
    }
  }
  numeros.sort((a, b) => a.z - b.z).forEach((n) => {
    const escala = Math.max(2, Math.round(r * 0.065 * n.z));
    desenharNumero(n.x + 2, n.y + 2, n.texto, escala, [10, 6, 20]);
    desenharNumero(n.x, n.y, n.texto, escala, hex(skin.numero === '#ffffff' ? '#ffffff' : skin.numero));
  });
}
const SKINS = {
  galaxia: { base: '#241a52', luz: '#5a46b8', numero: '#ffffff' },
  frontiers: { base: '#2a1650', luz: '#6d4bd8', numero: '#ffffff' },
  vermelho: { base: '#7d1220', luz: '#c22a3a', numero: '#ffffff' },
  dourado: { base: '#8a6414', luz: '#f2c94c', numero: '#2a1d00' },
  verde: { base: '#123d2a', luz: '#2e7d55', numero: '#ffffff' },
  azul: { base: '#102a5e', luz: '#2e5fc2', numero: '#ffffff' },
};
desenharDado({ sides: 20, valor: 20, x: 240, y: 250, r: 165, skin: SKINS.galaxia });
desenharDado({ sides: 8, valor: 8, x: 520, y: 215, r: 120, skin: SKINS.frontiers });
desenharDado({ sides: 6, valor: 6, x: 760, y: 235, r: 105, skin: SKINS.vermelho });
desenharDado({ sides: 12, valor: 12, x: 965, y: 225, r: 118, skin: SKINS.dourado });
desenharDado({ sides: 4, valor: 4, x: 330, y: 500, r: 95, skin: SKINS.verde });
desenharDado({ sides: 10, valor: 7, rotulo: '70', x: 600, y: 495, r: 105, skin: SKINS.azul });
desenharDado({ sides: 20, valor: 13, x: 880, y: 490, r: 110, skin: SKINS.galaxia, giro: [0.9, 0.7, 0.4] });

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
const linhas = [];
for (let y = 0; y < H; y++) {
  linhas.push(Buffer.from([0]));
  linhas.push(Buffer.from(pixels.buffer, y * W * 3, W * 3));
}
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(Buffer.concat(linhas), { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);
const destino = process.argv[2] || join(aqui, '..', 'dados3d-prova.png');
mkdirSync(dirname(destino), { recursive: true });
writeFileSync(destino, png);
console.log('render de prova:', destino, png.length, 'bytes');
