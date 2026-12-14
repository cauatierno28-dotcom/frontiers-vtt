/*
 * Frontiers VTT — Dados (bandeja estilo Owlbear, implementação própria).
 *
 * REGRA DE OURO (docs/LICOES.md: "Dado 6 em cima, resultado 12" nunca mais):
 *   total exibido = face de cima de cada dado = registro do servidor.
 * O cliente NUNCA sorteia resultado. A rolagem oficial vem de
 *   App.api('roll', { dice, modifier, mode, label, advantage, clientId })
 * e a animação apenas pousa cada dado orientado ao valor recebido.
 * Nem sorteio do cliente existe aqui: o arremesso usa um PRNG visual
 * semeado por relógio/contador, só para direção/giro — nunca para valor.
 * Sigilo é do servidor: state.rolls já vem filtrado por pessoa; na cega o
 * autor recebe recibo sem total e a bandeja mostra os dados cobertos.
 *
 * Sem biblioteca externa: canvas 2D com dados pseudo-3D desenhados à mão.
 * Lógica pura em DadosLogica (testável em tools/test-dados.mjs).
 */
(function (global) {
  'use strict';

  /* ============================ LÓGICA PURA ============================ */

  var LADOS_VALIDOS = [4, 6, 8, 10, 12, 20, 100];

  var FORMAS = {
    4: 'triangulo',        // vértice para cima
    6: 'quadrado',
    8: 'losango',
    10: 'trapezoide',
    12: 'pentagono',
    20: 'hexagono',
    100: 'par-dezenas-unidades'
  };

  var MODOS = ['publica', 'reservada', 'cega'];
  /* Biblioteca de skins próprias por código (sem arte de terceiros).
   * base/luz/sombra pintam o volume 3D; padrao desenha a textura. */
  var SKINS = [
    { id: 'galaxia', nome: 'Galáxia', base: '#14102e', luz: '#4a3a8a', sombra: '#05030f', numero: '#ffffff', borda: '#b7a6ff', padrao: 'estrelas' },
    { id: 'frontiers', nome: 'Roxo Frontiers', base: '#2a1650', luz: '#6d4bd8', sombra: '#0d0524', numero: '#ffffff', borda: '#a68bff', padrao: 'marmore' },
    { id: 'ryn', nome: 'Pixel Ryn', base: '#171221', luz: '#3b2a5e', sombra: '#07040f', numero: '#ffffff', borda: '#8b6cff', padrao: 'pixel' },
    { id: 'branco', nome: 'Branco', base: '#e9e7f2', luz: '#ffffff', sombra: '#a9a4bd', numero: '#241a45', borda: '#8b6cff', padrao: 'liso' },
    { id: 'preto', nome: 'Preto fosco', base: '#1b1b21', luz: '#454552', sombra: '#050507', numero: '#ffffff', borda: '#777788', padrao: 'liso' },
    { id: 'vermelho', nome: 'Vermelho', base: '#7d1220', luz: '#c22a3a', sombra: '#38060e', numero: '#ffffff', borda: '#ff9a8a', padrao: 'marmore' },
    { id: 'verde', nome: 'Verde floresta', base: '#123d2a', luz: '#2e7d55', sombra: '#061d12', numero: '#ffffff', borda: '#8fe3b0', padrao: 'marmore' },
    { id: 'azul', nome: 'Azul profundo', base: '#102a5e', luz: '#2e5fc2', sombra: '#050f2a', numero: '#ffffff', borda: '#8fc3ff', padrao: 'estrelas' },
    { id: 'dourado', nome: 'Dourado', base: '#8a6414', luz: '#f2c94c', sombra: '#4a3405', numero: '#2a1d00', borda: '#ffe89a', padrao: 'flocos' },
    { id: 'transparente', nome: 'Transparente', base: 'rgba(170,200,255,0.28)', luz: 'rgba(255,255,255,0.55)', sombra: 'rgba(80,110,180,0.35)', numero: '#ffffff', borda: '#cfe6ff', padrao: 'vidro' },
    { id: 'gelo', nome: 'Gelo', base: '#7fc4de', luz: '#e8fbff', sombra: '#356b8a', numero: '#0b2a3d', borda: '#ffffff', padrao: 'flocos' },
    { id: 'lava', nome: 'Lava', base: '#2b0d08', luz: '#8a2a12', sombra: '#120302', numero: '#ffd9a0', borda: '#ff7a3c', padrao: 'lava' },
    { id: 'esmeralda', nome: 'Esmeralda', base: '#065f46', luz: '#10b981', sombra: '#022c22', numero: '#ffffff', borda: '#6ee7b7', padrao: 'flocos' },
    { id: 'rosa-neon', nome: 'Rosa neon', base: '#4a0e2e', luz: '#c2187a', sombra: '#24041a', numero: '#ffffff', borda: '#ff8ac2', padrao: 'estrelas' }
  ];
  function skinPorId(id) {
    for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === id) return SKINS[i];
    return SKINS[1]; // roxo Frontiers é o padrão da casa
  }

  var MAX_DADOS = 30; // teto de seleção: fluidez no celular + leitura

  function ehLadoValido(sides) { return LADOS_VALIDOS.indexOf(Number(sides)) !== -1; }

  function validarValor(sides, valor) {
    sides = Number(sides); valor = Number(valor);
    if (!ehLadoValido(sides)) throw new Error('dado inválido: d' + sides);
    if (!Number.isInteger(valor) || valor < 1 || valor > sides) {
      throw new Error('valor fora do dado: ' + valor + ' em d' + sides);
    }
    return valor;
  }

  /* Aceita [{sides,count}], [20,6,6] ou {20:2,6:1}. Devolve seleção
   * agrupada na ordem canônica, sem zeros. */
  function normalizarSelecao(dice) {
    var contagem = {};
    function soma(sides, count) {
      sides = Number(sides); count = Number(count);
      if (!ehLadoValido(sides)) throw new Error('dado inválido: d' + sides);
      if (!Number.isInteger(count) || count < 0) throw new Error('quantidade inválida: ' + count);
      contagem[sides] = (contagem[sides] || 0) + count;
    }
    if (Array.isArray(dice)) {
      dice.forEach(function (item) {
        if (item && typeof item === 'object') soma(item.sides, item.count == null ? 1 : item.count);
        else soma(item, 1);
      });
    } else if (dice && typeof dice === 'object') {
      Object.keys(dice).forEach(function (sides) { soma(sides, dice[sides]); });
    } else if (dice != null) {
      throw new Error('seleção de dados inválida');
    }
    var selecao = LADOS_VALIDOS
      .filter(function (s) { return contagem[s] > 0; })
      .map(function (s) { return { sides: s, count: contagem[s] }; });
    var total = selecao.reduce(function (a, d) { return a + d.count; }, 0);
    if (total > MAX_DADOS) throw new Error('máximo de ' + MAX_DADOS + ' dados por rolagem');
    return selecao;
  }

  function expandirSelecao(selecao) {
    var lados = [];
    normalizarSelecao(selecao).forEach(function (d) {
      for (var i = 0; i < d.count; i++) lados.push(d.sides);
    });
    return lados;
  }

  /* "2d6+1d20+3" -> { dice:[{sides,count}], modifier:3 } */
  function parseFormula(texto) {
    var limpo = String(texto == null ? '' : texto).replace(/\s+/g, '').toLowerCase();
    if (!limpo) throw new Error('fórmula vazia');
    var dice = [], modifier = 0, consumido = '';
    var re = /([+-]?)(\d*)d(\d+)|([+-]?\d+)/g, m;
    while ((m = re.exec(limpo)) !== null) {
      consumido += m[0];
      if (m[3] !== undefined) {
        if (m[1] === '-') throw new Error('dado negativo não existe: ' + texto);
        dice.push({ sides: Number(m[3]), count: m[2] === '' ? 1 : Number(m[2]) });
      } else {
        modifier += Number(m[4]);
      }
    }
    if (consumido !== limpo) throw new Error('fórmula inválida: ' + texto);
    return { dice: normalizarSelecao(dice), modifier: modifier };
  }

  function formulaTextual(selecao, modifier, advantage) {
    var partes = normalizarSelecao(selecao).map(function (d) { return d.count + 'd' + d.sides; });
    var texto = partes.join(' + ');
    modifier = Number(modifier) || 0;
    if (modifier > 0) texto += (texto ? ' + ' : '') + modifier;
    if (modifier < 0) texto += (texto ? ' − ' : '−') + Math.abs(modifier);
    if (advantage === 'vantagem') texto += ' (vantagem)';
    if (advantage === 'desvantagem') texto += ' (desvantagem)';
    return texto || '—';
  }

  /* Total a partir dos dados OFICIAIS (já rolados pelo servidor).
   * Dado descartado (vantagem/desvantagem) não soma. */
  function calcularTotal(dados, modifier) {
    if (!Array.isArray(dados)) throw new Error('dados da rolagem ausentes');
    var soma = dados.reduce(function (acc, d) {
      validarValor(d.sides, d.value);
      return d.dropped ? acc : acc + Number(d.value);
    }, 0);
    return soma + (Number(modifier) || 0);
  }

  function rotulosD100(valor) {
    validarValor(100, valor);
    var dezenas = Math.floor(valor / 10) * 10 % 100; // 100 -> 00
    var unidades = valor % 10;                       // 100 -> 0
    return {
      dezenas: dezenas === 0 ? '00' : String(dezenas),
      unidades: String(unidades)
    };
  }

  function rotuloFace(sides, valor) {
    validarValor(sides, valor);
    return String(Number(valor)); // d100 pousa como par; ver orientacaoFinal
  }

  /* Orientação final de um dado pousado: a face de cima É o valor oficial.
   * anguloFinal 0 = orientação canônica da forma (d4 vértice p/ cima,
   * d6 quadrado em pé, d20 hexágono em pé...), número legível no centro.
   * É esta função que a animação obedece ao acomodar — para todo valor. */
  function orientacaoFinal(sides, valor) {
    sides = Number(sides); valor = validarValor(sides, valor);
    var base = {
      sides: sides,
      valor: valor,
      faceTopo: valor,
      rotulo: rotuloFace(sides, valor),
      forma: FORMAS[sides],
      anguloFinal: 0,
      critico: valor === sides,
      falha: valor === 1
    };
    if (sides === 100) {
      var r = rotulosD100(valor);
      base.corpos = [
        { tipo: 'dezenas', forma: 'trapezoide', rotulo: r.dezenas },
        { tipo: 'unidades', forma: 'trapezoide', rotulo: r.unidades }
      ];
      // O par relê o valor: "00"+"0" = 100, "70"+"3" = 73.
      base.faceTopo = (Number(r.dezenas) + Number(r.unidades)) || 100;
    }
    return base;
  }

  /* Achata os dados de um registro do servidor para [{sides,value,dropped}].
   * Aceita o formato plano {sides,value,dropped?} e o agrupado do servidor
   * {sides,count,results:[...]} (+ advantageRolls:[original,extra], onde o
   * mantido já está em results[0] do 1º grupo e o outro é o descartado).
   * Recibo cego (sem dice) devolve []. */
  function normalizarDadosRegistro(roll) {
    if (!roll || !Array.isArray(roll.dice)) return [];
    var planos = [];
    roll.dice.forEach(function (grupo) {
      if (grupo && Array.isArray(grupo.results)) {
        grupo.results.forEach(function (valor) {
          planos.push({ sides: Number(grupo.sides), value: validarValor(grupo.sides, valor) });
        });
      } else if (grupo && grupo.value != null) {
        planos.push({
          sides: Number(grupo.sides),
          value: validarValor(grupo.sides, grupo.value),
          dropped: !!grupo.dropped
        });
      }
    });
    var jaTemDescartado = planos.some(function (d) { return d.dropped; });
    if (!jaTemDescartado && Array.isArray(roll.advantageRolls) && roll.advantageRolls.length === 2 && planos.length) {
      var mantido = planos[0].value;
      var descartado = roll.advantageRolls[0] === mantido
        ? roll.advantageRolls[1] : roll.advantageRolls[0];
      planos.splice(1, 0, {
        sides: planos[0].sides,
        value: validarValor(planos[0].sides, descartado),
        dropped: true
      });
    }
    return planos;
  }

  /* Confere um registro do servidor: soma das faces (sem descartados)
   * + modificador tem de ser o total do servidor. Recibo cego (sem
   * total/dados) é válido e não expõe nada. */
  function verificarConsistencia(roll) {
    if (!roll || typeof roll !== 'object') return { ok: false, motivo: 'registro ausente' };
    if (!Array.isArray(roll.dice) || roll.total == null) {
      return { ok: true, cega: true, totalCalculado: null, totalServidor: null };
    }
    var calculado;
    try { calculado = calcularTotal(normalizarDadosRegistro(roll), roll.modifier); }
    catch (e) { return { ok: false, motivo: e.message }; }
    return {
      ok: calculado === Number(roll.total),
      cega: false,
      totalCalculado: calculado,
      totalServidor: Number(roll.total),
      somaFaces: calculado - (Number(roll.modifier) || 0)
    };
  }

  function vantagemDaRolagem(roll) {
    if (roll && (roll.advantage === 'vantagem' || roll.advantage === 'desvantagem')) {
      return roll.advantage;
    }
    if (!roll || !Array.isArray(roll.dice)) return null;
    var descartado = null, mantido = null;
    normalizarDadosRegistro(roll).forEach(function (d) {
      if (d.dropped) descartado = d.value;
      else if (mantido == null) mantido = d.value;
    });
    if (descartado == null || mantido == null) return null;
    if (mantido > descartado) return 'vantagem';
    if (mantido < descartado) return 'desvantagem';
    return 'vantagem'; // empate: tanto faz, o descartado está esmaecido
  }

  function formulaDeRolagem(roll) {
    var planos = normalizarDadosRegistro(roll);
    if (planos.length) {
      // Descartado (vantagem) não entra na contagem: a fórmula honesta
      // é 1d20 (vantagem), não 2d20.
      var selecao = normalizarSelecao(planos
        .filter(function (d) { return !d.dropped; })
        .map(function (d) { return { sides: d.sides, count: 1 }; }));
      return formulaTextual(selecao, roll.modifier, vantagemDaRolagem(roll));
    }
    if (roll && roll.formula) return String(roll.formula);
    return '—';
  }

  function nomeDe(from) {
    if (!from) return '';
    if (typeof from === 'string') return from;
    return String(from.name || from.nome || '');
  }

  /* Linha do histórico curto. Sem total no registro (cega p/ o autor)
   * não inventa número: mostra "cega". */
  function formatarHistorico(roll) {
    var temTotal = roll && roll.total != null && Array.isArray(roll.dice);
    return {
      id: roll && roll.id != null ? String(roll.id) : '',
      label: (roll && roll.label) ? String(roll.label) : '',
      formula: formulaDeRolagem(roll),
      total: temTotal ? Number(roll.total) : null,
      totalTexto: temTotal ? String(Number(roll.total)) : 'cega',
      mode: roll && MODOS.indexOf(roll.mode) !== -1 ? roll.mode : 'publica',
      from: nomeDe(roll && (roll.from || roll.authorName)),
      skinId: skinPorId(roll && roll.skinId).id
    };
  }

  var contadorId = 0;
  function gerarClientId() {
    contadorId += 1;
    var aleatorio = '';
    try {
      var buf = new Uint32Array(2);
      (global.crypto || {}).getRandomValues && global.crypto.getRandomValues(buf);
      aleatorio = buf[0].toString(36) + buf[1].toString(36);
    } catch (e) { /* sem crypto: relógio+contador bastam p/ idempotência */ }
    return 'roll-' + Date.now().toString(36) + '-' + contadorId + '-' + aleatorio;
  }

  var DadosLogica = {
    LADOS_VALIDOS: LADOS_VALIDOS,
    FORMAS: FORMAS,
    MODOS: MODOS,
    MAX_DADOS: MAX_DADOS,
    SKINS: SKINS,
    skinPorId: skinPorId,
    ehLadoValido: ehLadoValido,
    validarValor: validarValor,
    normalizarSelecao: normalizarSelecao,
    expandirSelecao: expandirSelecao,
    parseFormula: parseFormula,
    formulaTextual: formulaTextual,
    formulaDeRolagem: formulaDeRolagem,
    calcularTotal: calcularTotal,
    rotuloFace: rotuloFace,
    rotulosD100: rotulosD100,
    orientacaoFinal: orientacaoFinal,
    verificarConsistencia: verificarConsistencia,
    vantagemDaRolagem: vantagemDaRolagem,
    formatarHistorico: formatarHistorico,
    normalizarDadosRegistro: normalizarDadosRegistro,
    gerarClientId: gerarClientId
    // Propositalmente NÃO há sortear/rolarAleatorio aqui: distribuição
    // é do servidor. O cliente só orienta a animação ao valor oficial.
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = DadosLogica;
  global.DadosLogica = DadosLogica;

  /* ============================ INTERFACE ============================ */
  if (typeof document === 'undefined') { global.Dados = { abrir: function () {}, rolar: function () { return Promise.reject(new Error('sem DOM')); } }; return; }

  var NOMES_MODO = { publica: 'Pública', reservada: 'Reservada', cega: 'Cega' };
  var DICA_MODO = {
    publica: 'Pública: todos veem o resultado',
    reservada: 'Reservada: só você e o mestre veem',
    cega: 'Cega: só o mestre vê; você recebe o recibo'
  };

  var animandoIds = {}; // rolagem animando: total escondido até pousar
  function marcarAnimando(roll){ if(roll&&roll.id) animandoIds[roll.id]=true; }
  function revelar(roll){ if(roll&&roll.id) delete animandoIds[roll.id];
    try{window.dispatchEvent(new CustomEvent('fvtt:roll-revealed',{detail:{id:roll&&roll.id}}));}catch(e){}
    if(els&&els.historico) renderHistorico(); }
  var estado = {
    aberto: false,
    selecao: {},            // sides -> count
    modifier: 0,
    mode: 'publica',
    advantage: null,        // 'vantagem' | 'desvantagem' | null
    label: '',
    rolando: false,
    ultimaSelecao: null,    // p/ rerrolar
    corpos: [],             // corpos físicos no canvas
    raf: 0,
    ultimoQuadro: 0,
    sementeVisual: (Date.now() % 2147483647) || 1,
    exploding: false,
    skin: 'frontiers',
    modo: 'bandeja' // bandeja | mapa
  };
  try { estado.skin = skinPorId(localStorage.getItem('fvtt:dice-skin')).id; } catch (e) {}
  try { estado.modo = localStorage.getItem('fvtt:dice-mode') === 'mapa' ? 'mapa' : 'bandeja'; } catch (e) {}
  function minhaSkin() {
    var a = app();
    try {
      var st = a && a.state && a.state();
      var eu = st && st.you;
      if (eu && eu.diceSkin) estado.skin = skinPorId(eu.diceSkin).id;
      if (eu && eu.diceMode) estado.modo = eu.diceMode === 'mapa' ? 'mapa' : 'bandeja';
    } catch (e) {}
    return estado.skin;
  }

  /* PRNG só visual (direção/giro do arremesso). Nunca decide valor. */
  function visual() {
    estado.sementeVisual = (estado.sementeVisual * 48271) % 2147483647;
    return estado.sementeVisual / 2147483647;
  }
  function visualEntre(min, max) { return min + visual() * (max - min); }

  function app() { return global.App || null; }
  function toast(msg) {
    var a = app();
    if (a && a.toast) a.toast(msg);
    else if (els.toast) {
      els.toast.textContent = msg;
      els.toast.classList.add('dados-toast-visivel');
      clearTimeout(toast._t);
      toast._t = setTimeout(function () { els.toast.classList.remove('dados-toast-visivel'); }, 2600);
    }
  }

  function el(tag, classe, texto) {
    var n = document.createElement(tag);
    if (classe) n.className = classe;
    if (texto != null) n.textContent = texto;
    return n;
  }
  function svgSimbolo(sides) {
    // Símbolo da forma do dado (desenho próprio, traço simples).
    var pontos = {
      4: '24,7 41,38 7,38',
      6: '10,10 38,10 38,38 10,38',
      8: '24,5 39,24 24,43 9,24',
      10: '15,9 33,9 41,39 7,39',
      12: '24,5 42,18 35,40 13,40 6,18',
      20: '24,4 41,14 41,34 24,44 7,34 7,14',
      100: '14,10 28,10 34,38 8,38'
    }[sides];
    var extra = sides === 100
      ? '<polygon points="26,10 40,10 46,38 20,38" class="dados-simbolo-par"/>'
      : '';
    return '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">' + extra +
      '<polygon points="' + pontos + '"/></svg>';
  }
  var SVG_OLHO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
  var SVG_OLHO_FECHADO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5l18 14M9.9 6.2A9.6 9.6 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.2 3.7M6 8.4A16.4 16.4 0 0 0 2 12s3.5 6 10 6c1.5 0 2.9-.3 4.1-.9"/></svg>';
  var SVG_RERROLAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 3v4h-4"/></svg>';
  var SVG_FECHAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var SVG_LIXEIRA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>';

  var els = {};
  var construido = false;

  function construir() {
    if (construido) return;
    construido = true;

    var fundo = el('div', 'dados-fundo');
    fundo.hidden = true;

    var bandeja = el('section', 'dados-bandeja');
    bandeja.setAttribute('role', 'dialog');
    bandeja.setAttribute('aria-modal', 'true');
    bandeja.setAttribute('aria-label', 'Bandeja de dados');

    /* Topo: SÓ rerrolar, total, fechar. */
    var topo = el('header', 'dados-topo');
    els.rerrolar = el('button', 'dados-icone-btn');
    els.rerrolar.type = 'button';
    els.rerrolar.innerHTML = SVG_RERROLAR;
    els.rerrolar.setAttribute('aria-label', 'Rerrolar a mesma seleção');
    els.rerrolar.dataset.tip = 'Rerrolar';
    els.total = el('div', 'dados-total', '—');
    els.total.setAttribute('aria-live', 'polite');
    els.total.setAttribute('aria-label', 'Total da rolagem');
    els.fechar = el('button', 'dados-icone-btn');
    els.fechar.type = 'button';
    els.fechar.innerHTML = SVG_FECHAR;
    els.fechar.setAttribute('aria-label', 'Fechar a bandeja');
    els.fechar.dataset.tip = 'Fechar';
    topo.append(els.rerrolar, els.total, els.fechar);

    /* Corpo: coluna de símbolos + feltro (canvas). */
    var corpo = el('div', 'dados-corpo');
    var coluna = el('nav', 'dados-coluna');
    coluna.setAttribute('aria-label', 'Adicionar dados');
    els.botoesDado = {};
    LADOS_VALIDOS.forEach(function (sides) {
      var b = el('button', 'dados-dado-btn');
      b.type = 'button';
      b.dataset.sides = String(sides);
      b.dataset.tip = 'Adicionar d' + sides + ' (segurar remove)';
      b.setAttribute('aria-label', 'Adicionar d' + sides + '. Segurar para remover um.');
      b.innerHTML = svgSimbolo(sides) +
        '<span class="dados-dado-nome">d' + sides + '</span>' +
        '<span class="dados-dado-contagem" hidden></span>';
      coluna.appendChild(b);
      els.botoesDado[sides] = b;
      ligarBotaoDado(b, sides);
    });

    var feltro = el('div', 'dados-feltro');
    els.canvas = el('canvas', 'dados-canvas');
    els.canvas.setAttribute('aria-hidden', 'true');
    els.canvasGl = el('canvas', 'dados-canvas dados-canvas-gl');
    els.canvasGl.setAttribute('aria-hidden', 'true');
    els.canvasGl.style.pointerEvents = 'none';
    els.aviso = el('div', 'dados-aviso');
    els.aviso.hidden = true;
    els.toast = el('div', 'dados-toast');
    els.toast.setAttribute('role', 'status');
    feltro.append(els.canvas, els.canvasGl, els.aviso, els.toast);
    corpo.append(coluna, feltro);
    els.feltro = feltro;

    /* Histórico curto (state.rolls, já filtrado pelo servidor). */
    els.historico = el('div', 'dados-historico');
    els.historico.setAttribute('aria-label', 'Rolagens recentes');

    /* Barra inferior: olho, modificador/vantagem, limpar, ROLAR. */
    var barra = el('footer', 'dados-barra');
    els.modo = el('button', 'dados-modo-btn');
    els.modo.type = 'button';
    els.modificador = el('button', 'dados-mod-btn');
    els.modificador.type = 'button';
    els.modificador.dataset.tip = 'Modificador e vantagem';
    els.skin = el('button', 'dados-icone-btn dados-skin-btn', '🎨');
    els.skin.type = 'button';
    els.skin.setAttribute('aria-label', 'Escolher a skin dos meus dados');
    els.skin.dataset.tip = 'Skin do dado';
    els.limpar = el('button', 'dados-icone-btn dados-limpar');
    els.limpar.type = 'button';
    els.limpar.innerHTML = SVG_LIXEIRA;
    els.limpar.setAttribute('aria-label', 'Limpar a seleção (não fecha a bandeja)');
    els.limpar.dataset.tip = 'Limpar';
    els.rolar = el('button', 'dados-rolar-btn');
    els.rolar.type = 'button';
    els.explodir = el('button', 'dados-icone-btn', '💥');
    els.explodir.type = 'button';
    els.explodir.setAttribute('aria-label', 'Dados explosivos: máximo rola de novo e soma (limite 5 por dado)');
    els.explodir.dataset.tip = 'Explosivos';
    els.explodir.addEventListener('click', function () {
      estado.exploding = !estado.exploding;
      els.explodir.classList.toggle('dados-adv-ativo', estado.exploding);
      toast(estado.exploding ? '💥 Explosivos ligados: máximo rola de novo.' : 'Explosivos desligados.');
    });
    els.favoritar = el('button', 'dados-icone-btn', '⭐');
    els.favoritar.type = 'button';
    els.favoritar.setAttribute('aria-label', 'Salvar a seleção atual como favorita');
    els.favoritar.dataset.tip = 'Favoritar fórmula';
    els.favoritar.addEventListener('click', function () {
      var sel = selecaoAtual();
      if (!sel.length) { toast('Seleciona os dados primeiro.'); return; }
      var favs = [];
      try { favs = JSON.parse(localStorage.getItem('fvtt:dice-favs') || '[]'); } catch (e) {}
      favs.unshift({ dice: sel, modifier: estado.modifier, advantage: estado.advantage,
        exploding: estado.exploding, label: estado.label || '' });
      favs = favs.slice(0, 8);
      try { localStorage.setItem('fvtt:dice-favs', JSON.stringify(favs)); } catch (e) {}
      renderFavoritos();
      toast('⭐ Fórmula favoritada!');
    });
    els.favoritos = el('div', 'dados-historico');
    els.favoritos.setAttribute('aria-label', 'Fórmulas favoritas');
    barra.append(els.modo, els.modificador, els.explodir, els.favoritar, els.skin, els.limpar, els.rolar);

    /* Popup +/- modificador e vantagem/desvantagem. */
    els.popup = el('div', 'dados-popup');
    els.popup.hidden = true;
    els.popup.setAttribute('role', 'group');
    els.popup.setAttribute('aria-label', 'Modificador e vantagem');
    var linhaMod = el('div', 'dados-popup-linha');
    els.modMenos = el('button', 'dados-passo-btn', '−');
    els.modMenos.type = 'button'; els.modMenos.setAttribute('aria-label', 'Diminuir modificador');
    els.modValor = el('output', 'dados-mod-valor', '+0');
    els.modValor.setAttribute('aria-label', 'Modificador atual');
    els.modMais = el('button', 'dados-passo-btn', '+');
    els.modMais.type = 'button'; els.modMais.setAttribute('aria-label', 'Aumentar modificador');
    linhaMod.append(el('span', 'dados-popup-rotulo', 'Modificador'), els.modMenos, els.modValor, els.modMais);
    var linhaAdv = el('div', 'dados-popup-linha dados-adv-linha');
    els.advBotoes = {};
    [[null, 'Normal'], ['vantagem', 'Vantagem'], ['desvantagem', 'Desvantagem']].forEach(function (par) {
      var b = el('button', 'dados-adv-btn', par[1]);
      b.type = 'button';
      b.dataset.adv = par[0] || '';
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function () { definirVantagem(par[0]); });
      els.advBotoes[par[0] || 'normal'] = b;
      linhaAdv.appendChild(b);
    });
    els.popup.append(linhaMod, linhaAdv,
      el('p', 'dados-popup-nota', 'Vantagem/desvantagem rola um d20 extra e descarta um (esmaecido).'));

    els.skins = el('div', 'dados-popup dados-skins');
    els.skins.hidden = true;
    els.skins.setAttribute('role', 'group');
    els.skins.setAttribute('aria-label', 'Skins dos dados');
    els.skins.innerHTML = '<p class="dados-popup-nota" style="margin:0 0 10px">Tua skin: todo mundo vê teus dados assim.</p>' +
      '<div class="dados-modo-linha">' +
        '<button type="button" class="dados-modo-opcao" data-modo="bandeja">🎲 Bandeja</button>' +
        '<button type="button" class="dados-modo-opcao" data-modo="mapa">🗺️ Sobre o mapa</button></div>' +
      '<div class="dados-skins-grade">' + SKINS.map(function (sk) {
        return '<button type="button" class="dados-skin-opcao" data-skin="' + sk.id + '">' +
          '<span class="dados-skin-bolha" style="background:radial-gradient(circle at 32% 28%,' +
          sk.luz + ',' + sk.base + ' 58%,' + sk.sombra + ');border-color:' + sk.borda +
          ';color:' + sk.numero + '">20</span><span>' + sk.nome + '</span></button>';
      }).join('') + '</div>';
    bandeja.append(topo, corpo, els.favoritos, els.historico, barra, els.popup, els.skins);
    fundo.appendChild(bandeja);
    document.body.appendChild(fundo);
    Object.assign(els, { fundo: fundo, bandeja: bandeja });

    els.fechar.addEventListener('click', fechar);
    fundo.addEventListener('pointerdown', function (e) { if (e.target === fundo) fechar(); });
    els.rerrolar.addEventListener('click', function () {
      if (estado.rolando) return;
      if (!selecaoAtual().length && estado.ultimaSelecao) {
        estado.selecao = {};
        estado.ultimaSelecao.forEach(function (d) { estado.selecao[d.sides] = d.count; });
      }
      executarRolagem();
    });
    els.limpar.addEventListener('click', limpar);
    els.rolar.addEventListener('click', executarRolagem);
    els.modo.addEventListener('click', function () {
      var i = MODOS.indexOf(estado.mode);
      estado.mode = MODOS[(i + 1) % MODOS.length];
      atualizarBarra();
    });
    els.skin.addEventListener('click', function (e) {
      e.stopPropagation();
      els.popup.hidden = true;
      els.skins.hidden = !els.skins.hidden;
      marcarSkinAtual();
    });
    els.skins.querySelectorAll('[data-modo]').forEach(function (b) {
      b.addEventListener('click', function () { definirModo(b.getAttribute('data-modo')); });
    });
    els.skins.querySelectorAll('[data-skin]').forEach(function (b) {
      b.addEventListener('click', function () { definirSkin(b.getAttribute('data-skin')); });
    });
    ligarArrastoCanvas();
    els.modificador.addEventListener('click', function (e) {
      e.stopPropagation();
      els.popup.hidden = !els.popup.hidden;
      atualizarBarra();
    });
    bandeja.addEventListener('pointerdown', function (e) {
      if (!els.popup.hidden && !els.popup.contains(e.target) && e.target !== els.modificador) {
        els.popup.hidden = true;
      }
      if (!els.skins.hidden && !els.skins.contains(e.target) && e.target !== els.skin) {
        els.skins.hidden = true;
      }
    });
    els.modMenos.addEventListener('click', function () { definirModificador(estado.modifier - 1); });
    els.modMais.addEventListener('click', function () { definirModificador(estado.modifier + 1); });
    document.addEventListener('keydown', function (e) {
      if (!estado.aberto) return;
      if (e.key === 'Escape') {
        if (!els.popup.hidden) els.popup.hidden = true; else fechar();
      }
      if ((e.key === 'Enter' || e.key === ' ') && document.activeElement === els.canvas) {
        e.preventDefault(); executarRolagem();
      }
    });

    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(function () { dimensionarCanvas(); }).observe(els.feltro);
    }
    window.addEventListener('resize', dimensionarCanvas);

    var a = app();
    if (a && a.onState) a.onState(function () { if (estado.aberto) renderHistorico(); });
  }

  function marcarSkinAtual() {
    if (!els.skins) return;
    els.skins.querySelectorAll('[data-modo]').forEach(function (b) {
      b.addEventListener('click', function () { definirModo(b.getAttribute('data-modo')); });
    });
    els.skins.querySelectorAll('[data-skin]').forEach(function (b) {
      var ativa = b.getAttribute('data-skin') === minhaSkin();
      b.classList.toggle('dados-skin-ativa', ativa);
      b.setAttribute('aria-pressed', ativa ? 'true' : 'false');
    });
    minhaSkin();
    els.skins.querySelectorAll('[data-modo]').forEach(function (b) {
      var ativo = b.getAttribute('data-modo') === estado.modo;
      b.classList.toggle('dados-skin-ativa', ativo);
      b.setAttribute('aria-pressed', ativo ? 'true' : 'false');
    });
  }
  function definirModo(modo) {
    estado.modo = modo === 'mapa' ? 'mapa' : 'bandeja';
    try { localStorage.setItem('fvtt:dice-mode', estado.modo); } catch (e) {}
    marcarSkinAtual();
    var a = app();
    if (a && a.api) a.api('dice.mode.set', { mode: estado.modo }).catch(function () {});
    toast(estado.modo === 'mapa' ? '🗺️ Dados rolando sobre o mapa!' : '🎲 Dados na bandeja!');
  }
  function definirSkin(id) {
    estado.skin = skinPorId(id).id;
    try { localStorage.setItem('fvtt:dice-skin', estado.skin); } catch (e) {}
    marcarSkinAtual();
    els.skins.hidden = true;
    mostrarPrevia();
    var a = app();
    if (a && a.api) a.api('dice.skin.set', { skinId: estado.skin })
      .then(function () { toast('🎨 Skin ' + skinPorId(estado.skin).nome + ' pros teus dados!'); })
      .catch(function () { toast('Skin guardada neste aparelho; sincroniza quando conectar.'); });
  }
  /* Arrastar um dado e soltar com força relança (rolagem oficial nova).
   * Soltar devagar só arremessa o corpo visual, valor travado. */
  function ligarArrastoCanvas() {
    var arrasto = null;
    els.canvas.style.touchAction = 'none';
    els.canvas.addEventListener('pointerdown', function (e) {
      if (estado.rolando) return;
      var r = els.canvas.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      var corpo = null;
      for (var i = estado.corpos.length - 1; i >= 0; i--) {
        var c = estado.corpos[i];
        if (Math.hypot(c.x - x, c.y - y) <= c.r * 1.15) { corpo = c; break; }
      }
      if (!corpo) return;
      arrasto = { corpo: corpo, dx: corpo.x - x, dy: corpo.y - y,
        ultimoX: x, ultimoY: y, ultimoT: performance.now(), vx: 0, vy: 0 };
      corpo.fase = 'arrastando';
      els.canvas.setPointerCapture(e.pointerId);
      desenhar(performance.now());
    });
    els.canvas.addEventListener('pointermove', function (e) {
      if (!arrasto) return;
      var r = els.canvas.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top, agora = performance.now();
      var dt = Math.max(1, agora - arrasto.ultimoT) / 1000;
      arrasto.vx = (x - arrasto.ultimoX) / dt;
      arrasto.vy = (y - arrasto.ultimoY) / dt;
      arrasto.ultimoX = x; arrasto.ultimoY = y; arrasto.ultimoT = agora;
      arrasto.corpo.x = Math.max(arrasto.corpo.r, Math.min(largura - arrasto.corpo.r, x + arrasto.dx));
      arrasto.corpo.y = Math.max(arrasto.corpo.r, Math.min(altura - arrasto.corpo.r, y + arrasto.dy));
      arrasto.corpo.alturaVisual = 0.7;
      arrasto.corpo.rotX = (arrasto.corpo.rotX || 0) + arrasto.vy * dt * 0.01;
      arrasto.corpo.rotY = (arrasto.corpo.rotY || 0) + arrasto.vx * dt * 0.01;
      desenhar(agora);
    });
    function soltar() {
      if (!arrasto) return;
      var velocidade = Math.hypot(arrasto.vx, arrasto.vy);
      var corpo = arrasto.corpo, vxSolto = arrasto.vx, vySolto = arrasto.vy;
      arrasto = null;
      if (velocidade > 520 && !estado.rolando &&
          (selecaoAtual().length || estado.ultimaSelecao)) {
        if (!selecaoAtual().length && estado.ultimaSelecao) {
          estado.selecao = {};
          estado.ultimaSelecao.forEach(function (d) { estado.selecao[d.sides] = d.count; });
        }
        executarRolagem(); // relança de verdade: novo registro oficial
        return;
      }
      corpo.fase = 'voando';
      corpo.nasceu = performance.now();
      corpo.vx = Math.max(-900, Math.min(900, vxSolto));
      corpo.vy = Math.max(-900, Math.min(900, vySolto));
      corpo.vrx = vySolto * 0.012; corpo.vry = vxSolto * 0.012;
      iniciarLaco();
    }
    els.canvas.addEventListener('pointerup', soltar);
    els.canvas.addEventListener('pointercancel', soltar);
  }

  function ligarBotaoDado(botao, sides) {
    var temporizador = 0, removeu = false;
    botao.addEventListener('pointerdown', function () {
      removeu = false;
      temporizador = setTimeout(function () { removeu = true; removerDado(sides); }, 450);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) {
      botao.addEventListener(ev, function () { clearTimeout(temporizador); });
    });
    botao.addEventListener('click', function () { if (!removeu) adicionarDado(sides); });
    botao.addEventListener('contextmenu', function (e) { e.preventDefault(); removerDado(sides); });
  }

  function selecaoAtual() {
    try { return normalizarSelecao(estado.selecao); } catch (e) { return []; }
  }
  function totalSelecionado() {
    return selecaoAtual().reduce(function (a, d) { return a + d.count; }, 0);
  }

  function adicionarDado(sides) {
    if (estado.rolando) return;
    if (totalSelecionado() >= MAX_DADOS) { toast('Máximo de ' + MAX_DADOS + ' dados por rolagem.'); return; }
    estado.selecao[sides] = (estado.selecao[sides] || 0) + 1;
    aoMudarSelecao();
  }
  function removerDado(sides) {
    if (estado.rolando || !estado.selecao[sides]) return;
    estado.selecao[sides] -= 1;
    if (!estado.selecao[sides]) delete estado.selecao[sides];
    aoMudarSelecao();
  }
  function aoMudarSelecao() {
    els.total.textContent = '—';
    els.aviso.hidden = true;
    mostrarPrevia();
    atualizarBarra();
  }
  function limpar() {
    if (estado.rolando) return;
    estado.selecao = {};
    estado.modifier = 0;
    estado.advantage = null;
    estado.label = '';
    aoMudarSelecao(); // 1 toque, sem fechar
  }
  function definirModificador(valor) {
    estado.modifier = Math.max(-99, Math.min(99, valor | 0));
    atualizarBarra();
  }
  function definirVantagem(adv) {
    estado.advantage = adv;
    if (adv && !estado.selecao[20]) {
      estado.selecao[20] = 1; // vantagem é sobre o d20: garante um
      mostrarPrevia();
    }
    atualizarBarra();
  }

  function atualizarBarra() {
    LADOS_VALIDOS.forEach(function (sides) {
      var n = estado.selecao[sides] || 0;
      var selo = els.botoesDado[sides].querySelector('.dados-dado-contagem');
      selo.hidden = n === 0;
      selo.textContent = '×' + n;
      els.botoesDado[sides].classList.toggle('dados-dado-ativo', n > 0);
    });
    els.modo.innerHTML = (estado.mode === 'cega' ? SVG_OLHO_FECHADO : SVG_OLHO) +
      '<span>' + NOMES_MODO[estado.mode] + '</span>';
    els.modo.dataset.modo = estado.mode;
    els.modo.dataset.tip = DICA_MODO[estado.mode];
    els.modo.setAttribute('aria-label', DICA_MODO[estado.mode] + '. Toque para trocar.');
    var modTexto = (estado.modifier > 0 ? '+' : '') + estado.modifier;
    els.modificador.textContent = modTexto +
      (estado.advantage === 'vantagem' ? ' · Vant.' : estado.advantage === 'desvantagem' ? ' · Desv.' : '');
    els.modificador.setAttribute('aria-label',
      'Modificador ' + modTexto + (estado.advantage ? ', ' + estado.advantage : '') + '. Toque para ajustar.');
    els.modValor.textContent = modTexto;
    Object.keys(els.advBotoes).forEach(function (chave) {
      var ativo = (estado.advantage || 'normal') === chave;
      els.advBotoes[chave].classList.toggle('dados-adv-ativo', ativo);
      els.advBotoes[chave].setAttribute('aria-pressed', ativo ? 'true' : 'false');
    });
    var formula = formulaTextual(selecaoAtual(), estado.modifier, estado.advantage);
    els.rolar.innerHTML = '<span class="dados-rolar-texto">ROLAR</span>' +
      '<span class="dados-rolar-formula">' + formula + '</span>' +
      '<span class="dados-rolar-seta" aria-hidden="true">→</span>';
    els.rolar.disabled = estado.rolando || totalSelecionado() === 0;
    els.rolar.setAttribute('aria-label', 'Rolar ' + formula + ', rolagem ' + NOMES_MODO[estado.mode].toLowerCase());
    els.rerrolar.disabled = estado.rolando || (totalSelecionado() === 0 && !estado.ultimaSelecao);
  }

  function renderFavoritos() {
    if (!els.favoritos) return;
    var favs = [];
    try { favs = JSON.parse(localStorage.getItem('fvtt:dice-favs') || '[]'); } catch (e) {}
    els.favoritos.textContent = '';
    els.favoritos.hidden = !favs.length;
    favs.forEach(function (fav, idx) {
      var linha = el('button', 'dados-historico-item');
      linha.type = 'button';
      linha.innerHTML = '<span class="dados-historico-rotulo"></span>' +
        '<span class="dados-historico-formula"></span>' +
        '<strong class="dados-historico-total">⭐</strong>';
      linha.querySelector('.dados-historico-rotulo').textContent = fav.label || 'Favorita';
      linha.querySelector('.dados-historico-formula').textContent =
        formulaTextual(fav.dice || [], fav.modifier || 0, fav.advantage) +
        (fav.exploding ? ' 💥' : '');
      linha.addEventListener('click', function () {
        estado.selecao = {};
        (fav.dice || []).forEach(function (g) { estado.selecao[g.sides] = g.count; });
        estado.modifier = fav.modifier || 0;
        estado.advantage = fav.advantage || null;
        estado.exploding = !!fav.exploding;
        estado.label = fav.label || '';
        if (els.explodir) els.explodir.classList.toggle('dados-adv-ativo', estado.exploding);
        aoMudarSelecao();
      });
      els.favoritos.appendChild(linha);
    });
  }
  function renderHistorico() {
    var a = app();
    var rolls = [];
    try { rolls = (a && a.state && a.state() && a.state().rolls) || []; } catch (e) { rolls = []; }
    els.historico.textContent = '';
    if (!rolls.length) { els.historico.hidden = true; return; }
    els.historico.hidden = false;
    rolls.slice(-5).reverse().forEach(function (roll) {
      var item = formatarHistorico(roll);
      var linha = el('button', 'dados-historico-item');
      linha.type = 'button';
      var rotulo = [item.from, item.label].filter(Boolean).join(' · ');
      linha.innerHTML = '<span class="dados-historico-rotulo"></span>' +
        '<span class="dados-historico-formula"></span>' +
        '<strong class="dados-historico-total"></strong>';
      linha.querySelector('.dados-historico-rotulo').textContent = rotulo;
      linha.querySelector('.dados-historico-formula').textContent = item.formula;
      linha.querySelector('.dados-historico-total').textContent =
        (roll.id && animandoIds[roll.id]) ? '🎲' : item.totalTexto;
      if (item.mode !== 'publica') linha.classList.add('dados-historico-' + item.mode);
      linha.setAttribute('aria-label',
        (rotulo ? rotulo + ', ' : '') + item.formula + ', total ' + item.totalTexto + '. Toque para carregar a seleção.');
      linha.addEventListener('click', function () {
        var planos = normalizarDadosRegistro(roll);
        if (estado.rolando || !planos.length) return;
        estado.selecao = {};
        planos.forEach(function (d) {
          if (d.dropped) return; // o extra da vantagem volta pela flag
          estado.selecao[d.sides] = (estado.selecao[d.sides] || 0) + 1;
        });
        var adv = vantagemDaRolagem(roll);
        estado.modifier = Number(roll.modifier) || 0;
        estado.advantage = adv;
        estado.label = roll.label || '';
        aoMudarSelecao();
      });
      els.historico.appendChild(linha);
    });
  }

  /* ============================ CANVAS / FÍSICA ============================ */
  var ctx = null, largura = 0, altura = 0, dpr = 1;

  function dimensionarCanvas() {
    if (!els.canvas || !els.feltro) return;
    var r = els.feltro.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2); // teto p/ fluidez
    largura = r.width; altura = r.height;
    els.canvas.width = Math.round(largura * dpr);
    els.canvas.height = Math.round(altura * dpr);
    ctx = els.canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    estado.corpos.forEach(function (c) {
      c.x = Math.max(c.r, Math.min(largura - c.r, c.x));
      c.y = Math.max(c.r, Math.min(altura - c.r, c.y));
    });
    desenhar(performance.now());
  }

  function raioPara(quantidadeCorpos) {
    var base = Math.min(largura, altura);
    var r = base * 0.16;                       // dado grande
    if (quantidadeCorpos > 4) r = base * 0.13;
    if (quantidadeCorpos > 8) r = base * 0.105;
    if (quantidadeCorpos > 14) r = base * 0.085;
    if (quantidadeCorpos > 22) r = base * 0.07;
    return Math.max(24, Math.min(58, r));
  }

  function novoCorpo(sides, rotulo, opcoes) {
    opcoes = opcoes || {};
    return {
      sides: sides,
      rotulo: rotulo,               // face de cima quando pousado (oficial ou prévia)
      valor: opcoes.valor != null ? opcoes.valor : null,
      dropped: !!opcoes.dropped,
      coberto: !!opcoes.coberto,    // cega: pousa coberto, sem número
      previa: !!opcoes.previa,
      critico: !!opcoes.critico,
      falha: !!opcoes.falha,
      skinId: skinPorId(opcoes.skinId || estado.skin).id,
      x: opcoes.x || largura / 2, y: opcoes.y || altura / 2,
      vx: 0, vy: 0, angulo: 0, va: 0,
      rotX: 0, rotY: 0, vrx: 0, vry: 0, // giro tridimensional visual
      r: opcoes.r || 44,
      fase: 'pousado',              // pousado | voando | acomodando
      nasceu: performance.now(),
      semente: Math.floor(visual() * 1e9),
      alturaVisual: 0               // pseudo-3D: sombra/escala no voo
    };
  }

  /* Prévia pousada: dados da seleção descansando no feltro, sem grade
   * (posições com jitter determinístico), face "dN" — não é resultado. */
  function mostrarPrevia() {
    if (!largura) { estado.corpos = []; return; }
    var lados = expandirSelecao(selecaoAtual());
    var corpos = [];
    lados.forEach(function (sides) {
      if (sides === 100) { corpos.push({ sides: 10, rotulo: '00' }, { sides: 10, rotulo: '0' }); }
      else corpos.push({ sides: sides, rotulo: 'd' + sides });
    });
    var r = raioPara(corpos.length);
    var cols = Math.max(1, Math.ceil(Math.sqrt(corpos.length * (largura / Math.max(altura, 1)))));
    estado.corpos = corpos.map(function (c, i) {
      var col = i % cols, lin = Math.floor(i / cols);
      var linhas = Math.ceil(corpos.length / cols);
      var x = largura * (col + 0.5) / cols + visualEntre(-r * 0.22, r * 0.22);
      var y = altura * (lin + 0.5) / Math.max(linhas, 1) + visualEntre(-r * 0.22, r * 0.22);
      var corpo = novoCorpo(c.sides, c.rotulo, { previa: true, r: r, skinId: minhaSkin() });
      corpo.x = Math.max(r + 4, Math.min(largura - r - 4, x));
      corpo.y = Math.max(r + 4, Math.min(altura - r - 4, y));
      corpo.angulo = visualEntre(-0.14, 0.14);
      return corpo;
    });
    desenhar(performance.now());
  }

  function verticesForma(sides, r) {
    function polar(angulo, raio) { return [Math.cos(angulo) * raio, Math.sin(angulo) * raio]; }
    var i, pts = [];
    if (sides === 4) {           // triângulo, vértice p/ cima
      for (i = 0; i < 3; i++) pts.push(polar(-Math.PI / 2 + i * 2 * Math.PI / 3, r));
    } else if (sides === 6) {    // quadrado em pé
      for (i = 0; i < 4; i++) pts.push(polar(Math.PI / 4 + i * Math.PI / 2, r * 0.92));
    } else if (sides === 8) {    // losango alongado
      pts = [[0, -r], [r * 0.74, 0], [0, r], [-r * 0.74, 0]];
    } else if (sides === 10) {   // trapezoide
      pts = [[-r * 0.52, -r * 0.82], [r * 0.52, -r * 0.82], [r * 0.92, r * 0.82], [-r * 0.92, r * 0.82]];
    } else if (sides === 12) {   // pentágono, vértice p/ cima
      for (i = 0; i < 5; i++) pts.push(polar(-Math.PI / 2 + i * 2 * Math.PI / 5, r));
    } else {                     // d20 (e reserva): hexágono em pé
      for (i = 0; i < 6; i++) pts.push(polar(-Math.PI / 2 + i * Math.PI / 3, r));
    }
    return pts;
  }

  function caminhoPoligono(pts, escala) {
    ctx.beginPath();
    pts.forEach(function (p, i) {
      var x = p[0] * escala, y = p[1] * escala;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
  }

  /* Textura da skin, determinística por dado (semente do corpo). */
  function texturaSkin(corpo, pts, skin) {
    var s = corpo.semente || 1;
    function rnd() { s = (s * 48271) % 2147483647; return s / 2147483647; }
    ctx.save();
    caminhoPoligono(pts, 1);
    ctx.clip();
    var i, x, y;
    if (skin.padrao === 'estrelas') {
      for (i = 0; i < 42; i++) {
        x = (rnd() * 2 - 1) * corpo.r; y = (rnd() * 2 - 1) * corpo.r;
        ctx.beginPath(); ctx.arc(x, y, 0.7 + rnd() * 1.8, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,' + (0.35 + rnd() * 0.65) + ')'; ctx.fill();
      }
      ctx.fillStyle = 'rgba(150,120,255,0.20)';
      ctx.beginPath(); ctx.ellipse(-corpo.r * 0.25, corpo.r * 0.2, corpo.r * 0.75, corpo.r * 0.32, -0.6, 0, Math.PI * 2); ctx.fill();
    } else if (skin.padrao === 'pixel') {
      var px = Math.max(4, corpo.r / 7);
      for (var gx = -7; gx < 7; gx++) for (var gy = -7; gy < 7; gy++) {
        if (rnd() > 0.42) continue;
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(139,108,255,0.35)' : 'rgba(0,0,0,0.35)';
        ctx.fillRect(gx * px, gy * px, px - 1, px - 1);
      }
      /* olhos brancos do Ryn, pixel art própria */
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-px * 2.2, -px * 0.4, px * 1.1, px * 1.4);
      ctx.fillRect(px * 1.1, -px * 0.4, px * 1.1, px * 1.4);
    } else if (skin.padrao === 'lava') {
      ctx.strokeStyle = 'rgba(255,122,60,0.85)'; ctx.lineWidth = Math.max(1.4, corpo.r * 0.045);
      for (i = 0; i < 6; i++) {
        ctx.beginPath();
        x = (rnd() * 2 - 1) * corpo.r; ctx.moveTo(x, -corpo.r);
        ctx.bezierCurveTo(x + corpo.r * .4, -corpo.r * .3, x - corpo.r * .4, corpo.r * .3, x + corpo.r * .2, corpo.r);
        ctx.stroke();
      }
    } else if (skin.padrao === 'flocos' || skin.padrao === 'vidro') {
      for (i = 0; i < 26; i++) {
        x = (rnd() * 2 - 1) * corpo.r; y = (rnd() * 2 - 1) * corpo.r;
        ctx.beginPath(); ctx.arc(x, y, corpo.r * (0.02 + rnd() * 0.05), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,' + (0.18 + rnd() * 0.4) + ')'; ctx.fill();
      }
      if (skin.padrao === 'vidro') {
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.beginPath(); ctx.ellipse(-corpo.r * .38, -corpo.r * .45, corpo.r * .42, corpo.r * .16, -0.7, 0, Math.PI * 2); ctx.fill();
      }
    } else if (skin.padrao === 'marmore') {
      for (i = 0; i < 16; i++) {
        x = (rnd() * 2 - 1) * corpo.r; y = (rnd() * 2 - 1) * corpo.r;
        ctx.beginPath(); ctx.arc(x, y, corpo.r * (0.03 + rnd() * 0.09), 0, Math.PI * 2);
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.22)';
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 1;
      for (i = 0; i < 3; i++) {
        ctx.beginPath(); x = (rnd() * 2 - 1) * corpo.r; ctx.moveTo(x, -corpo.r);
        ctx.bezierCurveTo(x + corpo.r * .4, -corpo.r * .3, x - corpo.r * .4, corpo.r * .3, x + corpo.r * .2, corpo.r);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /* Dado 3D de verdade (canvas próprio): volume extrudado com faces
   * laterais sombreadas, giro rotX/rotY com encurtamento de perspectiva,
   * brilho especular e sombra no feltro. Ao pousar rotX=rotY=angulo=0 e
   * a face de cima é o valor oficial do servidor. */
  function desenharCorpo(corpo, agora) {
    var voando = corpo.fase !== 'pousado';
    var skin = skinPorId(corpo.skinId);
    var escala = 1 + corpo.alturaVisual * 0.16;
    var r = corpo.r * escala;
    var rotX = corpo.rotX || 0, rotY = corpo.rotY || 0;
    var prof = r * (0.16 + corpo.alturaVisual * 0.10); // profundidade do volume
    var offX = Math.sin(rotY) * prof + prof * 0.35;
    var offY = Math.sin(rotX) * prof * 0.7 + prof * 0.55;

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(corpo.x + 4 + corpo.alturaVisual * 10, corpo.y + r * 0.78 + corpo.alturaVisual * 8,
      r * 0.9, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,' + (0.52 - corpo.alturaVisual * 0.22) + ')';
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(corpo.x, corpo.y);
    if (corpo.dropped) ctx.globalAlpha = 0.38;
    var pts = verticesForma(corpo.sides, r);
    var ptsFundo = pts.map(function (p) { return [p[0] + offX, p[1] + offY]; });

    /* faces laterais: cada aresta vira um quad com sombra própria */
    for (var i = 0; i < pts.length; i++) {
      var a = pts[i], b = pts[(i + 1) % pts.length];
      var af = ptsFundo[i], bf = ptsFundo[(i + 1) % pts.length];
      var meioX = (a[0] + b[0]) / 2, meioY = (a[1] + b[1]) / 2;
      var luzLado = 0.5 + 0.5 * ((meioX * -0.6 + meioY * -0.8) / (r || 1));
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(bf[0], bf[1]); ctx.lineTo(af[0], af[1]);
      ctx.closePath();
      ctx.fillStyle = skin.sombra;
      ctx.globalAlpha *= 0.55 + luzLado * 0.45;
      ctx.fill();
      ctx.globalAlpha = corpo.dropped ? 0.38 : 1;
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1; ctx.stroke();
    }
    caminhoPoligono(ptsFundo, 1);
    ctx.fillStyle = skin.sombra; ctx.fill();

    /* face de cima com encurtamento do giro 3D */
    ctx.save();
    ctx.rotate(corpo.angulo);
    var achataY = 1 - Math.abs(Math.sin(rotX)) * 0.28;
    var achataX = 1 - Math.abs(Math.sin(rotY)) * 0.28;
    ctx.scale(achataX, achataY);
    var grad = ctx.createRadialGradient(-r * 0.35, -r * 0.45, r * 0.1, 0, 0, r * 1.25);
    grad.addColorStop(0, skin.luz);
    grad.addColorStop(0.55, skin.base);
    grad.addColorStop(1, skin.sombra);
    caminhoPoligono(pts, 1);
    ctx.fillStyle = grad;
    ctx.fill();
    texturaSkin({ semente: corpo.semente, r: r }, pts, skin);

    /* facetas internas: linhas do centro aos vértices + topo menor */
    ctx.strokeStyle = 'rgba(0,0,0,0.40)';
    ctx.lineWidth = Math.max(1, r * 0.03);
    pts.forEach(function (p) {
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(p[0], p[1]); ctx.stroke();
    });
    var gradTopo = ctx.createRadialGradient(-r * 0.2, -r * 0.3, r * 0.05, 0, 0, r * 0.8);
    gradTopo.addColorStop(0, 'rgba(255,255,255,0.24)');
    gradTopo.addColorStop(1, 'rgba(255,255,255,0.02)');
    caminhoPoligono(pts, 0.68);
    ctx.fillStyle = gradTopo; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 1; ctx.stroke();
    /* brilho especular */
    ctx.beginPath();
    ctx.ellipse(-r * 0.36, -r * 0.48, r * 0.34, r * 0.13, -0.6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,' + (0.20 + corpo.alturaVisual * 0.15) + ')';
    ctx.fill();

    var pousado = corpo.fase === 'pousado' && !corpo.previa && !corpo.coberto;
    caminhoPoligono(pts, 1);
    ctx.strokeStyle = pousado && corpo.critico ? '#e8b93e'
      : pousado && corpo.falha ? 'rgba(224,82,82,0.9)' : skin.borda;
    ctx.lineWidth = pousado && (corpo.critico || corpo.falha) ? Math.max(2, r * 0.06) : Math.max(1.2, r * 0.035);
    if (pousado && corpo.critico) { ctx.shadowColor = 'rgba(232,185,62,0.8)'; ctx.shadowBlur = 16; }
    ctx.stroke();
    ctx.shadowBlur = 0;

    var rotulo;
    if (corpo.coberto && corpo.fase === 'pousado') rotulo = '?';
    else if (voando && corpo.fase === 'voando' && !corpo.previa) {
      var ciclo = Math.floor((agora - corpo.nasceu) / 70 + corpo.semente % 7);
      rotulo = corpo.coberto ? '?' : String(1 + (ciclo % corpo.sides));
      ctx.globalAlpha *= 0.8;
    } else rotulo = corpo.rotulo;

    ctx.rotate(-corpo.angulo * (corpo.previa ? 0.85 : 0));
    var tamanho = r * (rotulo.length >= 3 ? 0.52 : rotulo.length === 2 ? 0.66 : 0.82);
    if (corpo.previa) tamanho = r * 0.5;
    ctx.font = '800 ' + tamanho + 'px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var larguraTexto = ctx.measureText(rotulo).width;
    var maxTexto = r * 1.05;
    if (larguraTexto > maxTexto) {
      tamanho *= maxTexto / larguraTexto;
      ctx.font = '800 ' + tamanho + 'px system-ui, -apple-system, "Segoe UI", sans-serif';
    }
    var yTexto = corpo.sides === 4 ? r * 0.16 : r * 0.03;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillText(rotulo, 0, yTexto + Math.max(1, r * 0.035));
    ctx.fillStyle = pousado && corpo.critico ? '#ffd95e'
      : pousado && corpo.falha ? '#f08a8a'
      : corpo.previa ? skin.numero : skin.numero;
    ctx.fillText(rotulo, 0, yTexto);
    ctx.restore();
    ctx.restore();
  }

  function desenhar(agora) {
    if (!ctx || !largura) return;
    ctx.clearRect(0, 0, largura, altura);
    /* Feltro quase preto com vinheta roxa bem discreta. */
    var fundo = ctx.createRadialGradient(largura / 2, altura * 0.42, 40, largura / 2, altura / 2, Math.max(largura, altura) * 0.75);
    fundo.addColorStop(0, '#17131f');
    fundo.addColorStop(1, '#0a0810');
    ctx.fillStyle = fundo;
    ctx.fillRect(0, 0, largura, altura);
    /* sombras no feltro (2D), dados 3D por cima (WebGL) */
    estado.corpos.forEach(function (c) {
      var r = c.r * (1 + c.alturaVisual * 0.16);
      ctx.beginPath();
      ctx.ellipse(c.x + 5 + c.alturaVisual * 12, c.y + r * 0.82 + c.alturaVisual * 9,
        r * 0.92, r * 0.3, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,' + (0.52 - c.alturaVisual * 0.22) + ')';
      ctx.fill();
    });
    var usouGl = false;
    if (global.FrontiersDados3D && els.canvasGl) {
      try {
        usouGl = FrontiersDados3D.render(els.canvasGl, estado.corpos, largura, altura, skinPorId);
      } catch (e) { usouGl = false; }
    }
    if (!usouGl) estado.corpos.forEach(function (c) { desenharCorpo(c, agora); });
    else if (els.canvasGl) els.canvasGl.style.display = '';
  }

  /* Física top-down: arremesso atravessando a bandeja, quique nas
   * paredes, colisão dado-dado (círculos), atrito e acomodação livre.
   * Posição final é onde parar — sem grade. Ângulo final é forçado à
   * orientação canônica (0) para a face oficial ficar legível. */
  var aoPousarTudo = null;
  function passoFisica(dt, agora) {
    var algumMovendo = false;
    estado.corpos.forEach(function (c) {
      if (c.fase === 'pousado') return;
      algumMovendo = true;
      var idade = agora - c.nasceu;
      var atrito = c.fase === 'acomodando' ? 6.5 : 1.55;
      var amortecimento = Math.exp(-atrito * dt);
      c.vx *= amortecimento; c.vy *= amortecimento;
      c.va *= Math.exp(-(c.fase === 'acomodando' ? 7 : 1.4) * dt);
      c.x += c.vx * dt; c.y += c.vy * dt;
      c.angulo += c.va * dt;
      c.rotX += (c.vrx || 0) * dt; c.rotY += (c.vry || 0) * dt;
      c.vrx *= Math.exp(-1.6 * dt); c.vry *= Math.exp(-1.6 * dt);
      c.alturaVisual = Math.max(0, Math.min(1, Math.hypot(c.vx, c.vy) / 900));

      var margem = c.r * 0.94;
      if (c.x < margem) { c.x = margem; c.vx = Math.abs(c.vx) * 0.72; c.va += c.vy * 0.002; c.vry = Math.abs(c.vry || 0) * 0.8 + 3; }
      if (c.x > largura - margem) { c.x = largura - margem; c.vx = -Math.abs(c.vx) * 0.72; c.va -= c.vy * 0.002; c.vry = -Math.abs(c.vry || 0) * 0.8 - 3; }
      if (c.y < margem) { c.y = margem; c.vy = Math.abs(c.vy) * 0.72; c.va -= c.vx * 0.002; c.vrx = Math.abs(c.vrx || 0) * 0.8 + 3; }
      if (c.y > altura - margem) { c.y = altura - margem; c.vy = -Math.abs(c.vy) * 0.72; c.va += c.vx * 0.002; c.vrx = -Math.abs(c.vrx || 0) * 0.8 - 3; }

      var velocidade = Math.hypot(c.vx, c.vy);
      if (c.fase === 'voando' && ((idade > 650 && velocidade < 85) || idade > 2000)) {
        c.fase = 'acomodando';
        c.acomodandoDesde = agora;
        /* Alvo: múltiplo de 2π mais próximo — pousa "em pé". */
        c.anguloAlvo = Math.round(c.angulo / (Math.PI * 2)) * Math.PI * 2;
        c.rotXAlvo = Math.round((c.rotX || 0) / (Math.PI * 2)) * Math.PI * 2;
        c.rotYAlvo = Math.round((c.rotY || 0) / (Math.PI * 2)) * Math.PI * 2;
      }
      if (c.fase === 'acomodando') {
        var k = Math.min(1, dt * 9);
        c.angulo += (c.anguloAlvo - c.angulo) * k;
        c.rotX += ((c.rotXAlvo || 0) - c.rotX) * k;
        c.rotY += ((c.rotYAlvo || 0) - c.rotY) * k;
        if ((Math.abs(c.anguloAlvo - c.angulo) < 0.01 && velocidade < 26) || agora - c.acomodandoDesde > 650) {
          c.fase = 'pousado';
          c.angulo = 0; c.rotX = 0; c.rotY = 0; // face oficial de cima, em pé
          c.vx = c.vy = c.va = c.vrx = c.vry = 0;
          c.alturaVisual = 0;
        }
      }
    });

    /* Colisão dado-dado simples (elástica, massas iguais). */
    for (var i = 0; i < estado.corpos.length; i++) {
      for (var j = i + 1; j < estado.corpos.length; j++) {
        var a = estado.corpos[i], b = estado.corpos[j];
        if (a.fase === 'pousado' && b.fase === 'pousado') continue;
        var dx = b.x - a.x, dy = b.y - a.y;
        var dist = Math.hypot(dx, dy), minDist = (a.r + b.r) * 0.92;
        if (dist === 0 || dist >= minDist) continue;
        var nx = dx / dist, ny = dy / dist, sobreposicao = (minDist - dist) / 2;
        if (a.fase !== 'pousado') { a.x -= nx * sobreposicao; a.y -= ny * sobreposicao; }
        if (b.fase !== 'pousado') { b.x += nx * sobreposicao; b.y += ny * sobreposicao; }
        var rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          var impulso = -rel * 0.82;
          if (a.fase !== 'pousado') { a.vx -= impulso * nx; a.vy -= impulso * ny; a.va += impulso * 0.004; }
          if (b.fase !== 'pousado') { b.vx += impulso * nx; b.vy += impulso * ny; b.va -= impulso * 0.004; }
          /* Dado pousado atingido por outro em voo só desliza um pouco;
           * nunca muda de face — o valor oficial já está travado. */
          if (a.fase === 'pousado' && b.fase !== 'pousado') {
            a.x = Math.max(a.r, Math.min(largura - a.r, a.x - nx * sobreposicao));
            a.y = Math.max(a.r, Math.min(altura - a.r, a.y - ny * sobreposicao));
          }
          if (b.fase === 'pousado' && a.fase !== 'pousado') {
            b.x = Math.max(b.r, Math.min(largura - b.r, b.x + nx * sobreposicao));
            b.y = Math.max(b.r, Math.min(altura - b.r, b.y + ny * sobreposicao));
          }
        }
      }
    }
    return algumMovendo;
  }

  function laco(agora) {
    if (!estado.aberto) { estado.raf = 0; return; }
    var dt = Math.min(0.033, Math.max(0.001, (agora - estado.ultimoQuadro) / 1000 || 0.016));
    estado.ultimoQuadro = agora;
    var movendo = passoFisica(dt, agora);
    desenhar(agora);
    if (movendo) {
      estado.raf = requestAnimationFrame(laco);
    } else {
      estado.raf = 0;
      if (aoPousarTudo) { var cb = aoPousarTudo; aoPousarTudo = null; cb(); }
    }
  }
  function iniciarLaco() {
    if (!estado.raf && estado.aberto) {
      estado.ultimoQuadro = performance.now();
      estado.raf = requestAnimationFrame(laco);
    }
  }

  /* Arremesso: nasce na borda esquerda/inferior e atravessa a bandeja.
   * Só direção/velocidade/giro são visuais; cada corpo já nasce com o
   * valor oficial travado em `rotulo`/`valor`. */
  function arremessar(corpos) {
    var reduzido = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    estado.corpos = corpos;
    corpos.forEach(function (c, i) {
      if (reduzido || !estado.aberto) { // fechou esperando o servidor: pousa direto
        c.fase = 'pousado'; c.angulo = 0; c.rotX = 0; c.rotY = 0;
        c.x = Math.max(c.r + 4, Math.min(largura - c.r - 4, largura * (0.25 + 0.5 * ((i * 0.37) % 1))));
        c.y = Math.max(c.r + 4, Math.min(altura - c.r - 4, altura * (0.3 + 0.4 * ((i * 0.53) % 1))));
        return;
      }
      c.fase = 'voando';
      c.nasceu = performance.now() + i * 45;
      c.x = c.r + visualEntre(0, 30);
      c.y = altura - c.r - visualEntre(0, altura * 0.35);
      var forca = Math.max(largura, altura);
      c.vx = visualEntre(0.85, 1.35) * forca;
      c.vy = visualEntre(-1.05, -0.45) * forca;
      c.angulo = visualEntre(0, Math.PI * 2);
      c.va = visualEntre(-11, 11);
      c.rotX = visualEntre(0, Math.PI * 2); c.rotY = visualEntre(0, Math.PI * 2);
      c.vrx = visualEntre(-14, 14); c.vry = visualEntre(-14, 14);
      c.alturaVisual = 1;
    });
    desenhar(performance.now());
    iniciarLaco();
  }

  /* Corpos a partir do registro oficial. d100 vira par dezenas/unidades.
   * Na cega (recibo sem dados p/ o autor) anima a seleção coberta. */
  function corposDoRegistro(roll, selecaoPedida) {
    var corpos = [];
    var planos = normalizarDadosRegistro(roll);
    if (planos.length) {
      planos.forEach(function (d) {
        var o = orientacaoFinal(d.sides, d.value);
        if (d.sides === 100) {
          o.corpos.forEach(function (parte) {
            corpos.push({ sides: 10, rotulo: parte.rotulo, valor: d.value,
              dropped: !!d.dropped, critico: o.critico, falha: o.falha });
          });
        } else {
          corpos.push({ sides: d.sides, rotulo: o.rotulo, valor: d.value,
            dropped: !!d.dropped, critico: o.critico, falha: o.falha });
        }
      });
    } else {
      expandirSelecao(selecaoPedida).forEach(function (sides) {
        if (sides === 100) {
          corpos.push({ sides: 10, rotulo: '?', coberto: true }, { sides: 10, rotulo: '?', coberto: true });
        } else corpos.push({ sides: sides, rotulo: '?', coberto: true });
      });
      /* Vantagem cega também tem o d20 extra no servidor. */
      if (estado.advantage) corpos.push({ sides: 20, rotulo: '?', coberto: true });
    }
    var r = raioPara(corpos.length);
    return corpos.map(function (c) { return novoCorpo(c.sides, c.rotulo, Object.assign({ r: r, skinId: roll && roll.skinId }, c)); });
  }

  /* ============================ ROLAGEM OFICIAL ============================ */
  function executarRolagem() {
    var selecao = selecaoAtual();
    if (!selecao.length) { toast('Toque num dado para adicionar.'); return Promise.resolve(null); }
    return rolarInterno(selecao, {
      modifier: estado.modifier, mode: estado.mode,
      label: estado.label, advantage: estado.advantage
    }).catch(function () { /* toast já mostrado; clique não rejeita */ });
  }

  function rolarInterno(selecao, opts) {
    construir();
    minhaSkin();
    var noMapa = estado.modo === 'mapa';
    if (noMapa) { if (estado.aberto) fechar(); }
    else abrir();
    if (estado.rolando) return Promise.reject(new Error('já há uma rolagem em andamento'));
    var a = app();
    if (!a || !a.api) {
      toast('Sem conexão com a mesa — nada foi rolado.');
      return Promise.reject(new Error('App.api indisponível'));
    }
    if (!noMapa) dimensionarCanvas(); // física nasce com tamanho real
    estado.rolando = true;
    estado.ultimaSelecao = selecao;
    els.popup.hidden = true;
    els.aviso.hidden = true;
    els.total.textContent = '…';
    atualizarBarra();

    /* Servidor aplica vantagem ao 1º grupo: d20 vai primeiro. */
    var dicePedido = opts.advantage
      ? selecao.slice().sort(function (a, b) { return (b.sides === 20) - (a.sides === 20); })
      : selecao;
    var pedido = {
      dice: dicePedido,
      modifier: opts.modifier || 0,
      mode: opts.mode || 'publica',
      label: opts.label || '',
      advantage: opts.advantage || null,
      exploding: opts.exploding || (estado.exploding ? 5 : null),
      clientId: gerarClientId()
    };

    return Promise.resolve()
      .then(function () { return a.api('roll', pedido); })
      .then(function (resposta) {
        var roll = (resposta && resposta.roll) || resposta || {};
        marcarAnimando(roll);
        var cegaParaAutor = pedido.mode === 'cega' && (roll.total == null || !Array.isArray(roll.dice));
        /* Mesmo se o servidor mandasse dados na cega, o autor não vê. */
        var registroVisivel = cegaParaAutor || pedido.mode === 'cega'
          ? { id: roll.id, mode: 'cega' }
          : roll;
        var conferencia = verificarConsistencia(registroVisivel);
        if (!conferencia.ok) {
          /* Nunca exibir total que discorda das faces: avisa e mostra o
           * registro como veio, sem inventar correção no cliente. */
          toast('Registro inconsistente recebido do servidor.');
        }
        if (noMapa) {
          return mostrarNoMapa(registroVisivel, selecao).then(function () {
            revelar(roll);
            estado.rolando = false;
            atualizarBarra();
            return resposta;
          });
        }
        return new Promise(function (resolve) {
          aoPousarTudo = function () {
            revelar(roll);
            estado.rolando = false;
            if (pedido.mode === 'cega') {
              els.total.textContent = '—';
              els.aviso.textContent = 'Rolagem cega enviada — só o mestre vê o resultado.';
              els.aviso.hidden = false;
            } else {
              /* Total exibido = total do servidor (= soma das faces). */
              els.total.textContent = roll.total != null ? String(roll.total)
                : String(calcularTotal(normalizarDadosRegistro(roll), roll.modifier));
              els.total.classList.toggle('dados-total-critico',
                normalizarDadosRegistro(roll).some(function (d) {
                  return !d.dropped && d.value === d.sides && d.sides === 20;
                }));
            }
            atualizarBarra();
            renderHistorico();
            resolve(resposta);
          };
          arremessar(corposDoRegistro(registroVisivel, selecao));
          /* Reduced-motion / sem movimento: pousa na hora. */
          if (!estado.corpos.some(function (c) { return c.fase !== 'pousado'; })) {
            var cb = aoPousarTudo; aoPousarTudo = null; if (cb) cb();
          }
        });
      })
      .catch(function (erro) {
        estado.rolando = false;
        els.total.textContent = '—';
        if (estado.aberto) mostrarPrevia();
        atualizarBarra();
        toast('Não rolou: ' + (erro && erro.message ? erro.message : 'erro de conexão') + '. Tente de novo.');
        throw erro;
      });
  }

  function abrir() {
    construir();
    els.fundo.hidden = false;
    estado.aberto = true;
    document.body.classList.add('dados-aberto');
    requestAnimationFrame(function () {
      dimensionarCanvas();
      if (!estado.rolando && !estado.corpos.some(function (c) { return !c.previa; })) mostrarPrevia();
      else { desenhar(performance.now()); iniciarLaco(); }
    });
    atualizarBarra();
    renderFavoritos();
    renderHistorico();
    els.fechar.focus({ preventScroll: true });
  }

  function fechar() {
    estado.aberto = false;
    els.fundo.hidden = true;
    els.popup.hidden = true;
    document.body.classList.remove('dados-aberto');
    if (estado.raf) { cancelAnimationFrame(estado.raf); estado.raf = 0; }
    /* Fechar no meio do voo não cancela a rolagem oficial já pedida:
     * ao reabrir, os dados aparecem pousados no valor do servidor. */
    estado.corpos.forEach(function (c) {
      if (c.fase !== 'pousado') { c.fase = 'pousado'; c.angulo = 0; c.rotX = 0; c.rotY = 0; c.vx = c.vy = c.va = c.vrx = c.vry = 0; c.alturaVisual = 0; }
    });
    if (aoPousarTudo) { var cb = aoPousarTudo; aoPousarTudo = null; cb(); }
  }

  /* ===== Modo mapa: dado grande rolando SOBRE a cena, p/ todos =====
   * Mesmo corpo 3D e mesma regra: face de cima = resultado oficial.
   * Evento já vem filtrado do servidor (reservada/cega não vazam). */
  var mapaVistos = {};
  var mapaEls = null;
  function garantirOverlayMapa() {
    if (mapaEls) return mapaEls;
    var wrap = el('div', 'dados-mapa-overlay');
    wrap.hidden = true;
    var canvas = el('canvas', 'dados-mapa-canvas');
    canvas.setAttribute('aria-hidden', 'true');
    var canvasGl = el('canvas', 'dados-mapa-canvas');
    canvasGl.setAttribute('aria-hidden', 'true');
    var registro = el('div', 'dados-mapa-registro');
    registro.setAttribute('aria-live', 'polite');
    wrap.append(canvas, canvasGl, registro);
    document.body.appendChild(wrap);
    mapaEls = { wrap: wrap, canvas: canvas, canvasGl: canvasGl, registro: registro, raf: 0, corpos: [], fim: null };
    registro.addEventListener('click', function () { esconderMapa(); });
    return mapaEls;
  }
  function esconderMapa() {
    if (!mapaEls) return;
    mapaEls.wrap.hidden = true;
    mapaEls.corpos = [];
    if (mapaEls.raf) cancelAnimationFrame(mapaEls.raf);
    mapaEls.raf = 0;
    if (mapaEls.fim) { var f = mapaEls.fim; mapaEls.fim = null; f(); }
  }
  function mostrarNoMapa(roll, selecaoPedida) {
    construir();
    if (roll && roll.id) {
      if (mapaVistos[roll.id]) return Promise.resolve();
      mapaVistos[roll.id] = 1;
    }
    marcarAnimando(roll);
    var ov = garantirOverlayMapa();
    var stage = document.getElementById('stage');
    var ret = stage ? stage.getBoundingClientRect()
      : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    ov.wrap.style.left = ret.left + 'px';
    ov.wrap.style.top = ret.top + 'px';
    ov.wrap.style.width = ret.width + 'px';
    ov.wrap.style.height = ret.height + 'px';
    ov.wrap.hidden = false;
    var W = Math.max(200, ret.width), H = Math.max(200, ret.height);
    var dprMapa = Math.min(window.devicePixelRatio || 1, 2);
    ov.canvas.width = Math.round(W * dprMapa);
    ov.canvas.height = Math.round(H * dprMapa);
    var mctx = ov.canvas.getContext('2d');

    var corpos = corposDoRegistro(roll, selecaoPedida || []);
    if (!corpos.length) { ov.wrap.hidden = true; return Promise.resolve(); }
    var rGrande = Math.max(34, Math.min(92, Math.min(W, H) * (corpos.length > 4 ? 0.09 : 0.13)));
    var reduzido = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    corpos.forEach(function (c, i) {
      c.r = rGrande;
      if (reduzido) {
        c.fase = 'pousado'; c.angulo = 0; c.rotX = 0; c.rotY = 0; c.alturaVisual = 0;
        c.x = W * (0.3 + 0.4 * ((i * 0.37) % 1));
        c.y = H * (0.35 + 0.3 * ((i * 0.53) % 1));
      } else {
        c.fase = 'voando';
        c.nasceu = performance.now() + i * 60;
        c.x = W * 0.15 + visualEntre(0, W * 0.2);
        c.y = -rGrande; // cai de cima da cena, como no vídeo
        c.vx = visualEntre(0.25, 0.7) * W;
        c.vy = visualEntre(0.35, 0.7) * H;
        c.angulo = visualEntre(0, Math.PI * 2);
        c.va = visualEntre(-9, 9);
        c.rotX = visualEntre(0, Math.PI * 2); c.rotY = visualEntre(0, Math.PI * 2);
        c.vrx = visualEntre(-15, 15); c.vry = visualEntre(-15, 15);
        c.alturaVisual = 1;
      }
    });
    ov.corpos = corpos;

    var cega = !roll || roll.total == null || !Array.isArray(roll.dice);
    var autor = (roll && roll.authorName) || '';
    ov.registro.textContent = '';
    var forte = el('strong', null, '🎲 ?'); // total só quando pousar
    var detalhe = el('span', null, cega
      ? (autor ? autor + ' · ' : '') + 'rolagem cega'
      : (autor ? autor + ' · ' : '') + formulaDeRolagem(roll) +
        (roll.label ? ' · ' + roll.label : ''));
    ov.registro.append(forte, detalhe);
    ov.registro.classList.remove('dados-mapa-registro-pronto');

    return new Promise(function (resolve) {
      var resolvido = false;
      function terminar() {
        if (resolvido) return;
        resolvido = true;
        revelar(roll);
        forte.textContent = cega ? '🎲 ?' : '🎲 ' + roll.total;
        ov.registro.classList.add('dados-mapa-registro-pronto');
        setTimeout(esconderMapa, reduzido ? 2600 : 4200);
        resolve();
      }
      ov.fim = terminar;
      var ultimo = performance.now();
      function quadro(agora) {
        var dt = Math.min(0.033, Math.max(0.001, (agora - ultimo) / 1000 || 0.016));
        ultimo = agora;
        var movendo = false;
        corpos.forEach(function (c) {
          if (c.fase === 'pousado') return;
          movendo = true;
          var idade = agora - c.nasceu;
          if (idade < 0) return;
          var atrito = c.fase === 'acomodando' ? 6.5 : 1.35;
          c.vx *= Math.exp(-atrito * dt); c.vy *= Math.exp(-atrito * dt);
          c.va *= Math.exp(-1.5 * dt);
          c.vrx *= Math.exp(-1.6 * dt); c.vry *= Math.exp(-1.6 * dt);
          c.x += c.vx * dt; c.y += c.vy * dt;
          c.angulo += c.va * dt; c.rotX += c.vrx * dt; c.rotY += c.vry * dt;
          c.alturaVisual = Math.max(0, Math.min(1, Math.hypot(c.vx, c.vy) / 900));
          var m = c.r * 0.94;
          if (c.x < m) { c.x = m; c.vx = Math.abs(c.vx) * 0.74; c.vry = Math.abs(c.vry) * .8 + 3; }
          if (c.x > W - m) { c.x = W - m; c.vx = -Math.abs(c.vx) * 0.74; c.vry = -Math.abs(c.vry) * .8 - 3; }
          if (c.y > H - m) { c.y = H - m; c.vy = -Math.abs(c.vy) * 0.74; c.vrx = -Math.abs(c.vrx) * .8 - 3; }
          if (c.y < m && idade > 300) { c.y = m; c.vy = Math.abs(c.vy) * 0.74; }
          var vel = Math.hypot(c.vx, c.vy);
          if (c.fase === 'voando' && ((idade > 700 && vel < 95) || idade > 2200)) {
            c.fase = 'acomodando'; c.acomodandoDesde = agora;
            c.anguloAlvo = Math.round(c.angulo / (Math.PI * 2)) * Math.PI * 2;
            c.rotXAlvo = Math.round(c.rotX / (Math.PI * 2)) * Math.PI * 2;
            c.rotYAlvo = Math.round(c.rotY / (Math.PI * 2)) * Math.PI * 2;
          }
          if (c.fase === 'acomodando') {
            var k = Math.min(1, dt * 9);
            c.angulo += (c.anguloAlvo - c.angulo) * k;
            c.rotX += (c.rotXAlvo - c.rotX) * k;
            c.rotY += (c.rotYAlvo - c.rotY) * k;
            if ((Math.abs(c.anguloAlvo - c.angulo) < 0.01 && vel < 28) || agora - c.acomodandoDesde > 650) {
              c.fase = 'pousado'; c.angulo = 0; c.rotX = 0; c.rotY = 0;
              c.vx = c.vy = c.va = c.vrx = c.vry = 0; c.alturaVisual = 0;
            }
          }
        });
        /* colisão dado-dado sobre o mapa */
        for (var i = 0; i < corpos.length; i++) for (var j = i + 1; j < corpos.length; j++) {
          var a = corpos[i], b = corpos[j];
          if (a.fase === 'pousado' && b.fase === 'pousado') continue;
          var dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy);
          var minD = (a.r + b.r) * 0.92;
          if (!dist || dist >= minD) continue;
          var nx = dx / dist, ny = dy / dist, sob = (minD - dist) / 2;
          if (a.fase !== 'pousado') { a.x -= nx * sob; a.y -= ny * sob; }
          if (b.fase !== 'pousado') { b.x += nx * sob; b.y += ny * sob; }
          var rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (rel < 0) {
            var imp = -rel * 0.82;
            if (a.fase !== 'pousado') { a.vx -= imp * nx; a.vy -= imp * ny; a.vry += imp * 0.01; }
            if (b.fase !== 'pousado') { b.vx += imp * nx; b.vy += imp * ny; b.vry -= imp * 0.01; }
          }
        }
        /* desenha com o mesmo corpo 3D da bandeja (troca o contexto) */
        var ctxAntigo = ctx, largAntiga = largura, altAntiga = altura;
        ctx = mctx; largura = W; altura = H;
        mctx.setTransform(dprMapa, 0, 0, dprMapa, 0, 0);
        mctx.clearRect(0, 0, W, H);
        corpos.forEach(function (c) {
          if (agora < c.nasceu) return;
          var rSombra = c.r * (1 + c.alturaVisual * 0.16);
          mctx.beginPath();
          mctx.ellipse(c.x + 6 + c.alturaVisual * 14, c.y + rSombra * 0.85,
            rSombra * 0.95, rSombra * 0.3, 0, 0, Math.PI * 2);
          mctx.fillStyle = 'rgba(0,0,0,' + (0.5 - c.alturaVisual * 0.2) + ')';
          mctx.fill();
        });
        var visiveis = corpos.filter(function (c) { return agora >= c.nasceu; });
        var usouGlMapa = false;
        if (global.FrontiersDados3D && ov.canvasGl) {
          try { usouGlMapa = FrontiersDados3D.render(ov.canvasGl, visiveis, W, H, skinPorId); }
          catch (e) { usouGlMapa = false; }
        }
        if (!usouGlMapa) visiveis.forEach(function (c) { desenharCorpo(c, agora); });
        ctx = ctxAntigo; largura = largAntiga; altura = altAntiga;
        if (movendo && corpos.some(function (c) { return c.fase !== 'pousado'; })) {
          ov.raf = requestAnimationFrame(quadro);
        } else { ov.raf = 0; terminar(); }
      }
      ov.raf = requestAnimationFrame(quadro);
    });
  }

  /* API pública.
   * rolar([{sides:20,count:1}], {modifier, mode, label, advantage})
   * rolar([20,6], {...}) · rolar('2d6+3', {...}) — abre a bandeja,
   * pede a rolagem oficial e anima pousando no valor do servidor.
   * Resolve com a resposta do servidor; rejeita se não rolou. */
  function rolar(dice, opts) {
    opts = opts || {};
    var selecao, modifier = opts.modifier;
    if (typeof dice === 'string') {
      var parsed = parseFormula(dice);
      selecao = parsed.dice;
      if (modifier == null) modifier = parsed.modifier;
    } else {
      selecao = normalizarSelecao(dice);
    }
    if (!selecao.length) return Promise.reject(new Error('nenhum dado selecionado'));
    construir();
    estado.selecao = {};
    selecao.forEach(function (d) { estado.selecao[d.sides] = d.count; });
    estado.modifier = Math.max(-99, Math.min(99, Number(modifier) || 0));
    estado.mode = MODOS.indexOf(opts.mode) !== -1 ? opts.mode : 'publica';
    estado.advantage = (opts.advantage === 'vantagem' || opts.advantage === 'desvantagem')
      ? opts.advantage : null;
    estado.label = opts.label ? String(opts.label) : '';
    if (estado.advantage && !estado.selecao[20]) estado.selecao[20] = 1;
    return rolarInterno(selecaoAtual(), {
      modifier: estado.modifier, mode: estado.mode,
      label: estado.label, advantage: estado.advantage
    });
  }

  global.Dados = { abrir: abrir, rolar: rolar, mostrarNoMapa: mostrarNoMapa,
    isAnimating: function (id) { return !!animandoIds[id]; } };
})(typeof window !== 'undefined' ? window : globalThis);
