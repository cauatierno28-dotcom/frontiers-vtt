/* Testes do QR próprio: decodifica a matriz de volta (formato, máscara,
 * zigue-zague, payload) e confere a síndrome Reed-Solomon = zero. */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const aqui = dirname(fileURLToPath(import.meta.url));
const fonte = readFileSync(join(aqui, '..', 'public', 'js', 'qr.js'), 'utf8');
const sandbox = { console, TextEncoder, Uint8Array, Array, Math, Error };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fonte, sandbox, { filename: 'qr.js' });
const QR = sandbox.FrontiersQR;
assert.ok(QR && QR.matriz, 'FrontiersQR exposto');

let passou = 0;
function teste(nome, fn) { fn(); passou += 1; console.log('ok -', nome); }

/* GF(256) independente p/ síndrome */
const EXP = [], LOG = [];
{ let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]; }
const gmul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
function sindromeZero(codewords, grau) {
  // avalia o polinômio em alpha^0..alpha^(grau-1): tudo zero = ECC válido
  for (let i = 0; i < grau; i++) {
    let acc = 0;
    for (const c of codewords) acc = gmul(acc, EXP[i]) ^ c;
    if (acc !== 0) return false;
  }
  return true;
}

const MASCARAS = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
  (x, y) => ((x * y) % 2 + (x * y) % 3) === 0,
  (x, y) => (((x * y) % 2 + (x * y) % 3) % 2) === 0,
  (x, y) => (((x + y) % 2 + (x * y) % 3) % 2) === 0,
];
const TABELA = { 1: [10, [[1, 16]]], 2: [16, [[1, 28]]], 3: [26, [[1, 44]]],
  4: [18, [[2, 32]]], 5: [24, [[2, 43]]], 6: [16, [[4, 27]]],
  7: [18, [[4, 31]]], 8: [22, [[2, 38], [2, 39]]], 9: [22, [[3, 36], [2, 37]]],
  10: [26, [[4, 43], [1, 44]]] };

function decodificar(qr) {
  const { tamanho, modulos, versao } = qr;
  // formato: lê 15 bits da cópia principal e desfaz a máscara de formato
  let fb = 0;
  const porBit = (i, v) => { if (v) fb |= (1 << i); };
  for (let i = 0; i <= 5; i++) porBit(i, modulos[8][i]);
  porBit(6, modulos[8][7]); porBit(7, modulos[8][8]); porBit(8, modulos[7][8]);
  for (let j = 9; j < 15; j++) porBit(j, modulos[14 - j][8]);
  const dadosFormato = (fb ^ 0x5412) >>> 10;
  assert.equal(dadosFormato >>> 3, 0, 'EC nível M no formato');
  const mascara = dadosFormato & 7;
  // mapa de função (reconstruído como no codificador)
  const funcao = Array.from({ length: tamanho }, () => new Array(tamanho).fill(false));
  const marca = (x, y) => { if (x >= 0 && y >= 0 && x < tamanho && y < tamanho) funcao[y][x] = true; };
  [[3, 3], [tamanho - 4, 3], [3, tamanho - 4]].forEach(([cx, cy]) => {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) marca(cx + dx, cy + dy);
  });
  const centros = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34],
    7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50] }[versao];
  centros.forEach((cy) => centros.forEach((cx) => {
    if ((cx === 6 && cy === 6) || (cx === 6 && cy === tamanho - 7) || (cx === tamanho - 7 && cy === 6)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) marca(cx + dx, cy + dy);
  }));
  for (let i = 0; i < tamanho; i++) { marca(i, 6); marca(6, i); }
  for (let i = 0; i < 9; i++) { marca(i, 8); marca(8, i); }
  for (let g = 0; g < 8; g++) { marca(tamanho - 1 - g, 8); marca(8, tamanho - 1 - g); }
  if (versao >= 7) for (let k = 0; k < 18; k++) {
    marca(Math.floor(k / 3), tamanho - 11 + (k % 3));
    marca(tamanho - 11 + (k % 3), Math.floor(k / 3));
  }
  const bits = [];
  for (let direita = tamanho - 1; direita >= 1; direita -= 2) {
    if (direita === 6) direita = 5;
    for (let vertical = 0; vertical < tamanho; vertical++) {
      for (let j = 0; j < 2; j++) {
        const x = direita - j;
        const y = ((direita + 1) & 2) === 0 ? tamanho - 1 - vertical : vertical;
        if (!funcao[y][x]) {
          let v = modulos[y][x];
          if (MASCARAS[mascara](x, y)) v = !v;
          bits.push(v ? 1 : 0);
        }
      }
    }
  }
  const codewords = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    let b = 0; for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    codewords.push(b);
  }
  // desintercala blocos e confere ECC de cada um
  const [eccGrau, grupos] = TABELA[versao];
  const blocos = [];
  grupos.forEach(([n, tam]) => { for (let i = 0; i < n; i++) blocos.push({ dados: [], ecc: [], tam }); });
  let pos = 0;
  const maxTam = Math.max(...blocos.map((b) => b.tam));
  for (let i = 0; i < maxTam; i++) for (const b of blocos) if (i < b.tam) b.dados.push(codewords[pos++]);
  for (let i = 0; i < eccGrau; i++) for (const b of blocos) b.ecc.push(codewords[pos++]);
  for (const b of blocos) assert.ok(sindromeZero([...b.dados, ...b.ecc], eccGrau), 'síndrome RS zero');
  const dados = blocos.flatMap((b) => b.dados);
  const dbits = [];
  dados.forEach((b) => { for (let i = 7; i >= 0; i--) dbits.push((b >>> i) & 1); });
  const ler = (n) => { let v = 0; for (let i = 0; i < n; i++) v = (v << 1) | dbits.shift(); return v; };
  assert.equal(ler(4), 0b0100, 'modo byte');
  const qtd = ler(versao >= 10 ? 16 : 8);
  const bytes = [];
  for (let i = 0; i < qtd; i++) bytes.push(ler(8));
  return new TextDecoder().decode(new Uint8Array(bytes));
}

teste('link da sala decodifica de volta, ECC válido', () => {
  const link = 'https://frontiers-vtt-production.up.railway.app/sala/ABC123';
  assert.equal(decodificar(QR.matriz(link)), link);
});
teste('textos curto e longo (várias versões) decodificam', () => {
  for (const t of ['oi', 'Frontiers VTT — mesa do Cauã 🎲', 'x'.repeat(120), 'y'.repeat(200)])
    assert.equal(decodificar(QR.matriz(t)), t);
});
teste('padrões de busca nos cantos', () => {
  const q = QR.matriz('teste');
  assert.ok(q.modulos[0][0] && q.modulos[0][6] && q.modulos[6][0] && !q.modulos[1][1]);
  assert.ok(q.modulos[q.tamanho - 8][8], 'módulo escuro');
});

console.log(`\n${passou} testes de QR passaram.`);
