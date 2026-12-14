/*
 * Frontiers VTT — QR code próprio (sem biblioteca, sem serviço externo:
 * o link da sala nunca sai do aparelho). Modo byte, correção M,
 * versões 1–10 (cabe qualquer link de convite). Implementação do
 * padrão QR a partir da especificação pública (GF(256), Reed-Solomon,
 * BCH de formato/versão, máscaras avaliadas por penalidade).
 */
(function (global) {
  'use strict';

  /* GF(256) com polinômio primitivo 0x11d */
  var EXP = new Array(512), LOG = new Array(256);
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      EXP[i] = x; LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255];
  })();
  function gmul(a, b) { return a && b ? EXP[LOG[a] + LOG[b]] : 0; }

  function rsGerador(grau) {
    var poli = [1];
    for (var i = 0; i < grau; i++) {
      var novo = new Array(poli.length + 1).fill(0);
      for (var j = 0; j < poli.length; j++) {
        novo[j] ^= poli[j];                       // termo x
        novo[j + 1] ^= gmul(poli[j], EXP[i]);     // termo alpha^i
      }
      poli = novo;
    }
    return poli;
  }
  function rsEcc(dados, grau) {
    var gen = rsGerador(grau);
    var resto = new Array(grau).fill(0);
    dados.forEach(function (b) {
      var fator = b ^ resto.shift();
      resto.push(0);
      for (var i = 0; i < grau; i++) resto[i] ^= gmul(gen[i + 1], fator);
    });
    return resto;
  }

  /* Tabela EC nível M, versões 1–10: [total, eccPorBloco, [[blocos, dadosPorBloco]...]] */
  var TABELA_M = {
    1: [26, 10, [[1, 16]]],
    2: [44, 16, [[1, 28]]],
    3: [70, 26, [[1, 44]]],
    4: [100, 18, [[2, 32]]],
    5: [134, 24, [[2, 43]]],
    6: [172, 16, [[4, 27]]],
    7: [196, 18, [[4, 31]]],
    8: [242, 22, [[2, 38], [2, 39]]],
    9: [292, 22, [[3, 36], [2, 37]]],
    10: [346, 26, [[4, 43], [1, 44]]]
  };
  var ALINHAMENTO = {
    1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30],
    6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50]
  };
  var RESTO_BITS = { 1: 0, 2: 7, 3: 7, 4: 7, 5: 7, 6: 7, 7: 0, 8: 0, 9: 0, 10: 0 };

  function capacidadeDados(versao) {
    return TABELA_M[versao][2].reduce(function (a, g) { return a + g[0] * g[1]; }, 0);
  }

  function codificarDados(bytes, versao) {
    var bits = [];
    function empurrar(valor, n) {
      for (var i = n - 1; i >= 0; i--) bits.push((valor >>> i) & 1);
    }
    empurrar(0b0100, 4); // modo byte
    empurrar(bytes.length, versao >= 10 ? 16 : 8);
    bytes.forEach(function (b) { empurrar(b, 8); });
    var capacidade = capacidadeDados(versao) * 8;
    empurrar(0, Math.min(4, capacidade - bits.length)); // terminador
    while (bits.length % 8) bits.push(0);
    var dados = [];
    for (var i = 0; i < bits.length; i += 8) {
      var b = 0;
      for (var j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      dados.push(b);
    }
    var pad = [0xec, 0x11], p = 0;
    while (dados.length < capacidadeDados(versao)) dados.push(pad[p++ % 2]);
    return dados;
  }

  function intercalar(dados, versao) {
    var info = TABELA_M[versao], eccPorBloco = info[1];
    var blocos = [], pos = 0;
    info[2].forEach(function (grupo) {
      for (var i = 0; i < grupo[0]; i++) {
        var bloco = dados.slice(pos, pos + grupo[1]);
        pos += grupo[1];
        blocos.push({ dados: bloco, ecc: rsEcc(bloco, eccPorBloco) });
      }
    });
    var saida = [];
    var maxDados = Math.max.apply(null, blocos.map(function (b) { return b.dados.length; }));
    for (var i = 0; i < maxDados; i++)
      blocos.forEach(function (b) { if (i < b.dados.length) saida.push(b.dados[i]); });
    for (var e = 0; e < eccPorBloco; e++)
      blocos.forEach(function (b) { saida.push(b.ecc[e]); });
    return saida;
  }

  function bitsFormato(mascara) {
    var dados = (0b00 << 3) | mascara; // EC M = 00
    var resto = dados;
    for (var i = 0; i < 10; i++) resto = (resto << 1) ^ ((resto >>> 9) * 0x537);
    return ((dados << 10) | (resto & 0x3ff)) ^ 0x5412;
  }
  function bitsVersao(versao) {
    var resto = versao;
    for (var i = 0; i < 12; i++) resto = (resto << 1) ^ ((resto >>> 11) * 0x1f25);
    return (versao << 12) | (resto & 0xfff);
  }

  function matriz(texto) {
    var bytes = Array.from(new TextEncoder().encode(String(texto)));
    var versao = 0;
    for (var v = 1; v <= 10; v++) {
      var cabecalho = 4 + (v >= 10 ? 16 : 8);
      if (cabecalho + bytes.length * 8 <= capacidadeDados(v) * 8) { versao = v; break; }
    }
    if (!versao) throw new Error('texto longo demais para o QR');
    var tamanho = versao * 4 + 17;
    var modulos = Array.from({ length: tamanho }, function () { return new Array(tamanho).fill(null); });
    var funcao = Array.from({ length: tamanho }, function () { return new Array(tamanho).fill(false); });
    function por(x, y, valor) {
      if (x < 0 || y < 0 || x >= tamanho || y >= tamanho) return;
      modulos[y][x] = !!valor; funcao[y][x] = true;
    }
    /* padrões de busca + separadores */
    [[3, 3], [tamanho - 4, 3], [3, tamanho - 4]].forEach(function (centro) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
        var d = Math.max(Math.abs(dx), Math.abs(dy));
        por(centro[0] + dx, centro[1] + dy, d !== 2 && d !== 4);
      }
    });
    /* alinhamento */
    var centros = ALINHAMENTO[versao];
    centros.forEach(function (cy) {
      centros.forEach(function (cx) {
        if ((cx === 6 && cy === 6) || (cx === 6 && cy === tamanho - 7) ||
            (cx === tamanho - 7 && cy === 6)) return;
        for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++)
          por(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      });
    });
    /* temporização */
    for (var i = 0; i < tamanho; i++) {
      if (!funcao[6][i]) por(i, 6, i % 2 === 0);
      if (!funcao[i][6]) por(6, i, i % 2 === 0);
    }
    /* reserva formato + módulo escuro */
    for (var f = 0; f < 9; f++) {
      if (!funcao[8][f]) por(f, 8, false);
      if (!funcao[f][8]) por(8, f, false);
    }
    for (var g = 0; g < 8; g++) {
      por(tamanho - 1 - g, 8, false);
      por(8, tamanho - 1 - g, false);
    }
    por(8, tamanho - 8, true); // módulo escuro
    /* versão >= 7 */
    if (versao >= 7) {
      var vb = bitsVersao(versao);
      for (var k = 0; k < 18; k++) {
        var bit = ((vb >>> k) & 1) === 1;
        por(Math.floor(k / 3), tamanho - 11 + (k % 3), bit);
        por(tamanho - 11 + (k % 3), Math.floor(k / 3), bit);
      }
    }
    /* dados em zigue-zague */
    var codewords = intercalar(codificarDados(bytes, versao), versao);
    var bits = [];
    codewords.forEach(function (b) {
      for (var i = 7; i >= 0; i--) bits.push((b >>> i) & 1);
    });
    for (var r = 0; r < RESTO_BITS[versao]; r++) bits.push(0);
    var posBit = 0;
    for (var direita = tamanho - 1; direita >= 1; direita -= 2) {
      if (direita === 6) direita = 5;
      for (var vertical = 0; vertical < tamanho; vertical++) {
        for (var j = 0; j < 2; j++) {
          var x = direita - j;
          var subindo = ((direita + 1) & 2) === 0;
          var y = subindo ? tamanho - 1 - vertical : vertical;
          if (!funcao[y][x]) {
            modulos[y][x] = posBit < bits.length ? bits[posBit++] === 1 : false;
          }
        }
      }
    }

    var MASCARAS = [
      function (x, y) { return (x + y) % 2 === 0; },
      function (x, y) { return y % 2 === 0; },
      function (x) { return x % 3 === 0; },
      function (x, y) { return (x + y) % 3 === 0; },
      function (x, y) { return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0; },
      function (x, y) { return ((x * y) % 2 + (x * y) % 3) === 0; },
      function (x, y) { return (((x * y) % 2 + (x * y) % 3) % 2) === 0; },
      function (x, y) { return (((x + y) % 2 + (x * y) % 3) % 2) === 0; }
    ];
    function aplicarMascara(mascara) {
      var copia = modulos.map(function (linha) { return linha.slice(); });
      for (var y = 0; y < tamanho; y++) for (var x = 0; x < tamanho; x++)
        if (!funcao[y][x] && MASCARAS[mascara](x, y)) copia[y][x] = !copia[y][x];
      /* formato */
      var fb = bitsFormato(mascara);
      function bitFormato(i) { return ((fb >>> i) & 1) === 1; }
      for (var i = 0; i <= 5; i++) copia[8][i] = bitFormato(i);
      copia[8][7] = bitFormato(6);
      copia[8][8] = bitFormato(7);
      copia[7][8] = bitFormato(8);
      for (var j = 9; j < 15; j++) copia[14 - j][8] = bitFormato(j);
      for (var k = 0; k < 8; k++) copia[8][tamanho - 1 - k] = bitFormato(k);
      for (var m = 8; m < 15; m++) copia[tamanho - 15 + m][8] = bitFormato(m);
      copia[tamanho - 8][8] = true;
      return copia;
    }
    function penalidade(m) {
      var pontos = 0, escuros = 0;
      for (var y = 0; y < tamanho; y++) {
        var sequencia = 1;
        for (var x = 0; x < tamanho; x++) {
          if (m[y][x]) escuros++;
          if (x > 0 && m[y][x] === m[y][x - 1]) {
            sequencia++;
            if (sequencia === 5) pontos += 3;
            else if (sequencia > 5) pontos += 1;
          } else sequencia = 1;
          if (x > 0 && y > 0 && m[y][x] === m[y][x - 1] &&
              m[y][x] === m[y - 1][x] && m[y][x] === m[y - 1][x - 1]) pontos += 3;
        }
      }
      var proporcao = escuros / (tamanho * tamanho);
      pontos += Math.abs(proporcao - 0.5) * 100;
      return pontos;
    }
    var melhor = null, melhorPontos = Infinity;
    for (var mascara = 0; mascara < 8; mascara++) {
      var candidata = aplicarMascara(mascara);
      var pontos = penalidade(candidata);
      if (pontos < melhorPontos) { melhorPontos = pontos; melhor = candidata; }
    }
    return { versao: versao, tamanho: tamanho, modulos: melhor };
  }

  function desenhar(canvas, texto, tamanhoPx) {
    var qr = matriz(texto);
    var margem = 4;
    var total = qr.tamanho + margem * 2;
    var escala = Math.max(2, Math.floor((tamanhoPx || 240) / total));
    canvas.width = total * escala;
    canvas.height = total * escala;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#160b2e';
    for (var y = 0; y < qr.tamanho; y++) for (var x = 0; x < qr.tamanho; x++)
      if (qr.modulos[y][x])
        ctx.fillRect((x + margem) * escala, (y + margem) * escala, escala, escala);
    return qr;
  }

  var api = { matriz: matriz, desenhar: desenhar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.FrontiersQR = api;
})(typeof window !== 'undefined' ? window : globalThis);
