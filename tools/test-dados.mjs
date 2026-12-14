/*
 * Testes da lógica pura dos dados (public/js/dados.js -> DadosLogica).
 * Rodar: node tools/test-dados.mjs
 *
 * O que NÃO se testa aqui: distribuição/sorte. O cliente não sorteia —
 * quem rola é o servidor. Testa-se que, dado o valor oficial, a face de
 * cima, o rótulo e o total são sempre esse valor (regra de ouro).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const aqui = dirname(fileURLToPath(import.meta.url));
const fonte = readFileSync(join(aqui, '..', 'public', 'js', 'dados.js'), 'utf8');

// Carrega sem DOM: só a lógica pura + module.exports.
const sandbox = { console, module: { exports: {} }, performance, Date, Math, Number, String, Array, Object, Promise, Error, Uint32Array };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fonte, sandbox, { filename: 'dados.js' });
const L = sandbox.DadosLogica;
assert.ok(L, 'window.DadosLogica exposto');
assert.equal(sandbox.module.exports, L, 'module.exports é a mesma lógica');

let passou = 0;
// Objetos vindos do vm têm protótipo de outro realm: normaliza p/ comparar.
function eq(atual, esperado, msg) {
  assert.deepEqual(JSON.parse(JSON.stringify(atual)), esperado, msg);
}
function teste(nome, fn) {
  fn();
  passou += 1;
  console.log('ok -', nome);
}

/* ---------- fórmula textual ---------- */
teste('fórmula textual agrupa, ordena e soma modificador', () => {
  assert.equal(L.formulaTextual([{ sides: 20, count: 1 }, { sides: 6, count: 2 }], 3), '2d6 + 1d20 + 3');
  assert.equal(L.formulaTextual([{ sides: 8, count: 1 }], -2), '1d8 − 2');
  assert.equal(L.formulaTextual([{ sides: 20, count: 1 }], 0, 'vantagem'), '1d20 (vantagem)');
  assert.equal(L.formulaTextual([], 0), '—');
  assert.equal(L.formulaTextual([6, 6, 6]), '3d6');
});

teste('parseFormula lê e rejeita lixo', () => {
  eq(L.parseFormula('2d6+1d20+3'), {
    dice: [{ sides: 6, count: 2 }, { sides: 20, count: 1 }], modifier: 3,
  });
  eq(L.parseFormula('d100-1'), { dice: [{ sides: 100, count: 1 }], modifier: -1 });
  assert.throws(() => L.parseFormula('2d7'));
  assert.throws(() => L.parseFormula('banana'));
  assert.throws(() => L.parseFormula(''));
});

teste('favoritos locais normalizam dados e rejeitam armazenamento inválido', () => {
  const fav = { dice: [6, 20, 6], modifier: 3, advantage: 'vantagem', exploding: true, label: 'Ataque' };
  const mesma = { ...fav, dice: [{ sides: 20, count: 1 }, { sides: 6, count: 2 }], mode: 'cega', total: 99 };
  eq(L.normalizarFavoritos([undefined, {}, {dice: [7]}, {dice: [6], modifier: 100}, fav, mesma]), [
    {dice: [{sides: 6, count: 2}, {sides: 20, count: 1}], modifier: 3, advantage: 'vantagem', exploding: true, label: 'Ataque'},
  ]);
  eq(L.normalizarFavoritos({ length: 1 }), []);
  eq(L.normalizarFavoritos([{dice: [6], advantage: 'vantagem'}]), [
    {dice: [{sides: 6, count: 1}], modifier: 0, advantage: null, exploding: false, label: ''},
  ]);
  assert.equal(L.normalizarFavoritos(Array.from({length: 10}, (_, modifier) => ({dice: [6], modifier}))).length, 8);
});

/* ---------- total a partir de dados + modificador + vantagem ---------- */
teste('total soma faces oficiais + modificador', () => {
  assert.equal(L.calcularTotal([{ sides: 6, value: 4 }, { sides: 6, value: 5 }], 3), 12);
  assert.equal(L.calcularTotal([{ sides: 20, value: 17 }], -1), 16);
  assert.equal(L.calcularTotal([{ sides: 100, value: 100 }], 0), 100);
});

teste('vantagem/desvantagem: descartado não soma', () => {
  const vantagem = [{ sides: 20, value: 18 }, { sides: 20, value: 7, dropped: true }];
  const desvantagem = [{ sides: 20, value: 7 }, { sides: 20, value: 18, dropped: true }];
  assert.equal(L.calcularTotal(vantagem, 2), 20);
  assert.equal(L.calcularTotal(desvantagem, 2), 9);
  assert.equal(L.vantagemDaRolagem({ dice: vantagem }), 'vantagem');
  assert.equal(L.vantagemDaRolagem({ dice: desvantagem }), 'desvantagem');
  assert.equal(L.formulaDeRolagem({ dice: vantagem, modifier: 2 }), '1d20 + 2 (vantagem)');
});

teste('valor impossível é rejeitado (nunca vira total)', () => {
  assert.throws(() => L.calcularTotal([{ sides: 6, value: 12 }], 0));
  assert.throws(() => L.calcularTotal([{ sides: 20, value: 0 }], 0));
  assert.throws(() => L.orientacaoFinal(6, 7));
});

/* ---------- REGRESSÃO NOMEADA: "dado 6 em cima, resultado 12" ---------- */
teste('regressão: face de cima = total (6 em cima nunca dá 12 num d6 só)', () => {
  const o = L.orientacaoFinal(6, 6);
  assert.equal(o.faceTopo, 6);
  assert.equal(o.rotulo, '6');
  assert.equal(L.calcularTotal([{ sides: 6, value: o.faceTopo }], 0), 6);
  // 12 só com duas faces 6 somadas — e cada face continua 6.
  assert.equal(L.calcularTotal([{ sides: 6, value: 6 }, { sides: 6, value: 6 }], 0), 12);
});

/* ---------- orientação final = valor oficial, TODOS os lados ---------- */
teste('orientação final = valor oficial para todo valor de todo dado', () => {
  const formas = { 4: 'triangulo', 6: 'quadrado', 8: 'losango', 10: 'trapezoide', 12: 'pentagono', 20: 'hexagono', 100: 'par-dezenas-unidades' };
  for (const sides of L.LADOS_VALIDOS) {
    for (let valor = 1; valor <= sides; valor++) {
      const o = L.orientacaoFinal(sides, valor);
      assert.equal(o.faceTopo, valor, `d${sides}=${valor}: face de cima`);
      assert.equal(o.anguloFinal, 0, `d${sides}=${valor}: pousa em pé`);
      assert.equal(o.forma, formas[sides], `d${sides}: geometria`);
      assert.equal(o.critico, valor === sides);
      assert.equal(o.falha, valor === 1);
      if (sides === 100) {
        assert.equal(o.corpos.length, 2, 'd100 é par dezenas/unidades');
        const relido = (Number(o.corpos[0].rotulo) + Number(o.corpos[1].rotulo)) || 100;
        assert.equal(relido, valor, `d100=${valor}: par relê o valor`);
      } else {
        assert.equal(Number(o.rotulo), valor, `d${sides}=${valor}: rótulo legível = valor`);
      }
    }
  }
});

teste('d100: dezenas/unidades nos extremos', () => {
  eq(L.rotulosD100(100), { dezenas: '00', unidades: '0' });
  eq(L.rotulosD100(73), { dezenas: '70', unidades: '3' });
  eq(L.rotulosD100(5), { dezenas: '00', unidades: '5' });
  eq(L.rotulosD100(10), { dezenas: '10', unidades: '0' });
});

/* ---------- consistência com o registro do servidor ---------- */
teste('verificarConsistencia: total do servidor = soma das faces', () => {
  const roll = { id: 'r1', total: 15, modifier: 3, mode: 'publica', dice: [{ sides: 6, value: 6 }, { sides: 6, value: 6 }] };
  const v = L.verificarConsistencia(roll);
  assert.equal(v.ok, true);
  assert.equal(v.totalCalculado, 15);
  assert.equal(L.verificarConsistencia({ ...roll, total: 12 }).ok, false, 'total que discorda das faces é flagrado');
});

teste('recibo cego sem total é válido e não expõe número', () => {
  const recibo = { id: 'r2', mode: 'cega' };
  eq(
    (({ ok, cega, totalCalculado }) => ({ ok, cega, totalCalculado }))(L.verificarConsistencia(recibo)),
    { ok: true, cega: true, totalCalculado: null },
  );
  const linha = L.formatarHistorico(recibo);
  assert.equal(linha.total, null);
  assert.equal(linha.totalTexto, 'cega');
});

teste('histórico formata label, fórmula e total do registro', () => {
  const linha = L.formatarHistorico({
    id: 'r3', label: 'Ataque', from: 'Cauã', mode: 'publica', modifier: 5, total: 23,
    dice: [{ sides: 20, value: 18 }],
  });
  eq(
    { label: linha.label, formula: linha.formula, total: linha.total, from: linha.from },
    { label: 'Ataque', formula: '1d20 + 5', total: 23, from: 'Cauã' },
  );
});

/* ---------- distribuição NÃO é do cliente ---------- */
teste('cliente não sorteia: sem função de sorte, sem Math.random', () => {
  for (const chave of Object.keys(L)) {
    assert.ok(!/sort|random|aleat/i.test(chave), `DadosLogica.${chave} não pode sortear`);
  }
  assert.ok(!fonte.includes('Math.random'), 'dados.js não usa Math.random em lugar nenhum');
  assert.ok(fonte.includes("a.api('roll'"), 'rolagem oficial vai ao servidor via App.api');
  assert.ok(fonte.includes('orientacaoFinal(d.sides, d.value)'),
    'animação pousa orientada ao valor oficial recebido');
});

teste('formato agrupado do servidor {sides,count,results} + advantageRolls', () => {
  const roll = {
    id: 'r4', authorName: 'Cauã', label: 'Ataque', mode: 'publica',
    modifier: 5, advantage: 'vantagem', advantageRolls: [7, 18], total: 23,
    dice: [{ sides: 20, count: 1, results: [18] }],
  };
  eq(L.normalizarDadosRegistro(roll), [
    { sides: 20, value: 18 },
    { sides: 20, value: 7, dropped: true },
  ]);
  assert.equal(L.verificarConsistencia(roll).ok, true, 'total = face mantida + modificador');
  assert.equal(L.formulaDeRolagem(roll), '1d20 + 5 (vantagem)');
  const linha = L.formatarHistorico(roll);
  assert.equal(linha.from, 'Cauã');
  assert.equal(linha.total, 23);
  const agrupado = { total: 15, modifier: 3, dice: [{ sides: 6, count: 2, results: [6, 6] }] };
  assert.equal(L.verificarConsistencia(agrupado).ok, true);
  assert.equal(L.formulaDeRolagem(agrupado), '2d6 + 3');
  eq(L.normalizarDadosRegistro({ mode: 'cega', receipt: true }), []);
});

teste('clientId único por tentativa (idempotência no servidor)', () => {
  const ids = new Set(Array.from({ length: 200 }, () => L.gerarClientId()));
  assert.equal(ids.size, 200);
});

teste('seleção normaliza formatos e respeita o teto', () => {
  eq(L.normalizarSelecao([20, 6, 6]), [{ sides: 6, count: 2 }, { sides: 20, count: 1 }]);
  eq(L.normalizarSelecao({ 100: 1 }), [{ sides: 100, count: 1 }]);
  assert.throws(() => L.normalizarSelecao([{ sides: 6, count: 31 }]));
  assert.throws(() => L.normalizarSelecao([{ sides: 3, count: 1 }]));
});

teste('skins: pelo menos 12 variações próprias, ids únicos', () => {
  assert.ok(L.SKINS.length >= 12, 'biblioteca de skins');
  const ids = L.SKINS.map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const esperado of ['galaxia', 'frontiers', 'branco', 'vermelho', 'verde',
    'azul', 'dourado', 'transparente', 'ryn']) assert.ok(ids.includes(esperado), esperado);
  assert.equal(L.skinPorId('galaxia').nome, 'Galáxia');
  assert.equal(L.skinPorId('inexistente').id, 'frontiers', 'desconhecida cai no padrão');
  assert.equal(L.formatarHistorico({ total: 5, dice: [{ sides: 6, value: 5 }], skinId: 'dourado' }).skinId, 'dourado');
});

teste('3D + arrastar: volume, giro rotX/rotY, quique, colisão, relança', () => {
  for (const trecho of ['faces laterais', 'rotX', 'rotY', 'vrx', 'ligarArrastoCanvas',
    'if (selecaoAtual().length) executarRolagem();', 'else repetirUltimaRolagem();', 'dice.skin.set', 'texturaSkin', 'prefers-reduced-motion'])
    assert.ok(fonte.includes(trecho), trecho);
  assert.ok(fonte.includes('c.rotX = 0; c.rotY = 0'), 'pousa em pé: face de cima = oficial');
});

teste('dois modos: bandeja e dado grande sobre o mapa p/ todos', () => {
  for (const trecho of ['mostrarNoMapa', 'dados-mapa-registro', 'Sobre o mapa',
    'dice.mode.set', 'dados-mini', 'lancamento(String(roll.id)'])
    assert.ok(fonte.includes(trecho), trecho);
});

teste('mesma trajetória em telas e ritmos diferentes, sem sobreposição no pouso', () => {
  for (const n of [1, 2, 6, 20, 30, 60]) {
    const a = Array.from({length:n}, () => ({})), b = a.map(() => ({}));
    const p = L.lancamento('rolagem-abc', n), q = L.lancamento('rolagem-abc', n);
    for (let t=0; t<900; t+=15) p(t,a,760,500);
    for (const t of [900,2000]) {
      assert.equal(p(t,a,760,500), q(t,b,380,250));
      a.forEach((c,i) => {
        assert.equal(c.x, 2*b[i].x);
        assert.equal(c.y, 2*b[i].y);
        assert.equal(c.rotX, b[i].rotX);
        assert.ok(c.x>=c.r && c.y>=c.r && c.x+c.r<=760 && c.y+c.r<=500);
      });
    }
    a.forEach((c,i) => {
      assert.equal(c.fase, 'pousado');
      for (const d of a.slice(i+1)) assert.ok(Math.hypot(c.x-d.x,c.y-d.y) >= c.r+d.r, 'colisão com '+n);
    });
  }
});
teste('fórmula rápida e explosivos respeitam seleção original', () => {
  assert.throws(() => L.parseFormula('2d6d20'));
  assert.equal(L.parseFormula('d8 − 3').modifier, -3);
  assert.equal(L.formulaDeRolagem({ exploding:5, dice:[{sides:4,baseCount:30,results:Array(42).fill(4)}] }), '30d4 !');
});

console.log(`\n${passou} testes passaram.`);
