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
    { id: 'ryn', nome: 'Pixel · Ryn', base: '#171221', luz: '#3b2a5e', sombra: '#07040f', numero: '#ffffff', borda: '#8b6cff', padrao: 'pixel' },
    { id: 'branco', nome: 'Branco', base: '#e9e7f2', luz: '#ffffff', sombra: '#a9a4bd', numero: '#241a45', borda: '#8b6cff', padrao: 'liso' },
    { id: 'preto', nome: 'Preto fosco', base: '#1b1b21', luz: '#454552', sombra: '#050507', numero: '#ffffff', borda: '#777788', padrao: 'liso' },
    { id: 'vermelho', nome: 'Vermelho', base: '#7d1220', luz: '#c22a3a', sombra: '#38060e', numero: '#ffffff', borda: '#ff9a8a', padrao: 'marmore' },
    { id: 'verde', nome: 'Verde floresta', base: '#123d2a', luz: '#2e7d55', sombra: '#061d12', numero: '#ffffff', borda: '#8fe3b0', padrao: 'marmore' },
    { id: 'azul', nome: 'Azul profundo', base: '#102a5e', luz: '#2e5fc2', sombra: '#050f2a', numero: '#ffffff', borda: '#8fc3ff', padrao: 'estrelas' },
    { id: 'dourado', nome: 'Dourado', base: '#8a6414', luz: '#f2c94c', sombra: '#4a3405', numero: '#2a1d00', borda: '#ffe89a', padrao: 'flocos' },
    { id: 'cristal-arcano', nome: 'Cristal Arcano', base: '#242b62', luz: '#6df3de', sombra: '#12122f', numero: '#ffffff', borda: '#93e6ff', padrao: 'cristal', cristal: true },
    { id: 'transparente', nome: 'Transparente', base: 'rgba(170,200,255,0.28)', luz: 'rgba(255,255,255,0.55)', sombra: 'rgba(80,110,180,0.35)', numero: '#ffffff', borda: '#cfe6ff', padrao: 'vidro' },
    { id: 'gelo', nome: 'Gelo', base: '#7fc4de', luz: '#e8fbff', sombra: '#356b8a', numero: '#0b2a3d', borda: '#ffffff', padrao: 'flocos' },
    { id: 'lava', nome: 'Lava', base: '#2b0d08', luz: '#8a2a12', sombra: '#120302', numero: '#ffd9a0', borda: '#ff7a3c', padrao: 'lava' },
    { id: 'esmeralda', nome: 'Esmeralda', base: '#065f46', luz: '#10b981', sombra: '#022c22', numero: '#ffffff', borda: '#6ee7b7', padrao: 'flocos' },
    { id: 'rosa-neon', nome: 'Rosa neon', base: '#4a0e2e', luz: '#c2187a', sombra: '#24041a', numero: '#ffffff', borda: '#ff8ac2', padrao: 'estrelas' }
  ];
  var materiais = global.FrontiersDadosMateriais;
  if (materiais) SKINS = SKINS.concat(materiais.skins);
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
    limpo = limpo.replace(/−/g, '-');
    if (!/^[+-]?(?:\d*d\d+|\d+)(?:[+-](?:\d*d\d+|\d+))*$/.test(limpo))
      throw new Error('Fórmula inválida. Exemplo: 2d6 + 3.');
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

  /* Presets are local UI selections, never roll results or visibility modes. */
  function normalizarFavorito(fav) {
    if (!fav || typeof fav !== 'object') return null;
    var dice;
    try { dice = normalizarSelecao(fav.dice); } catch (e) { return null; }
    var modifier = Number(fav.modifier == null ? 0 : fav.modifier);
    if (!dice.length || !Number.isInteger(modifier) || Math.abs(modifier) > 99) return null;
    var advantage = dice.some(function (d) { return d.sides === 20; }) &&
      (fav.advantage === 'vantagem' || fav.advantage === 'desvantagem') ? fav.advantage : null;
    return { dice: dice, modifier: modifier, advantage: advantage,
      exploding: fav.exploding === true, label: typeof fav.label === 'string' ? fav.label.slice(0, 80) : '' };
  }

  function normalizarFavoritos(lista) {
    if (!Array.isArray(lista)) return [];
    var saida = [], vistos = new Set();
    lista.some(function (raw) {
      var fav = normalizarFavorito(raw);
      if (fav) {
        var chave = JSON.stringify(fav);
        if (!vistos.has(chave)) { vistos.add(chave); saida.push(fav); }
      }
      return saida.length >= 8;
    });
    return saida;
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
   * mantido já está em results[0] de advantageGroupIndex, ou 1º grupo
   * nos registros anteriores à v121; o outro é o descartado).
   * Recibo cego (sem dice) devolve []. */
  function normalizarDadosRegistro(roll) {
    if (!roll || !Array.isArray(roll.dice)) return [];
    var planos = [];
    var grupoVantagem = Number.isInteger(roll.advantageGroupIndex) && roll.advantageGroupIndex >= 0 && roll.advantageGroupIndex < roll.dice.length
      ? roll.advantageGroupIndex : 0;
    var indiceMantido = 0;
    roll.dice.forEach(function (grupo, indice) {
      if (indice === grupoVantagem) indiceMantido = planos.length;
      if (grupo && Array.isArray(grupo.results)) {
        grupo.results.forEach(function (valor, i) {
          planos.push({ sides: Number(grupo.sides), value: validarValor(grupo.sides, valor),
            ...(Number.isInteger(grupo.baseCount) && i >= grupo.baseCount ? { exploded: true } : {}) });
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
      var dadoMantido = planos[indiceMantido];
      if (!dadoMantido) return planos;
      var mantido = dadoMantido.value;
      var descartado = roll.advantageRolls[0] === mantido
        ? roll.advantageRolls[1] : roll.advantageRolls[0];
      planos.splice(indiceMantido + 1, 0, {
        sides: dadoMantido.sides,
        value: validarValor(dadoMantido.sides, descartado),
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
      try {
        return formulaTextual(selecaoDoRegistro(roll), roll.modifier, vantagemDaRolagem(roll)) +
          (roll.exploding ? ' !' : '');
      } catch (e) { return planos.length + ' dados'; }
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

  // Espaço normalizado. Apenas o ID oficial alimenta o movimento, nunca o resultado.
  // Todos usam os mesmos passos de 1/90 s, inclusive na prévia e com FPS diferentes.
  function duracaoLancamento(projetar) { return projetar.duracao || 1900; }
  function lancamento(id, quantidade, corposFisicos, lance) {
    if (corposFisicos && movimentoReduzido()) return function (_, cs, w, h) {
      distribuir(cs, w, h);
      cs.forEach(function (c) { c.fase = 'pousado'; });
      return false;
    };
    if (corposFisicos && global.FrontiersDadosFisica) {
      try { var real = global.FrontiersDadosFisica.launch(id, corposFisicos, lance); if (real) return real; } catch (_) {}
    }
    var seed = 2166136261;
    for (var i = 0; i < id.length; i++) seed = Math.imul(seed ^ id.charCodeAt(i), 16777619);
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    if (quantidade > 62) return function (_, corpos, width, height) {
      distribuir(corpos, width, height);
      return false;
    };
    var n = quantidade, w = 760, h = 500;
    var r = Math.min(n === 1 ? 60 : 53, 156 / Math.sqrt(n));
    var passo = 0, dt = 1/90, fim = 171;
    var lista = Array.from({ length:n }, function (_, index) {
      return { x:r + random()*120, y:r + (h-2*r)*((index+.5)/n),
        vx:950+random()*850, vy:(random()-.5)*1450, z:65+random()*55,
        vz:80+random()*110, ax:random()*5, ay:random()*5, az:random()*5,
        sx:random()*16-8, sy:15+random()*13, sz:random()*24-12 };
    });
    function limitar(p) {
      if (p.x<r || p.x>w-r) { p.vx *= -.58; p.x = Math.max(r,Math.min(w-r,p.x)); }
      if (p.y<r || p.y>h-r) { p.vy *= -.58; p.y = Math.max(r,Math.min(h-r,p.y)); }
    }
    function separar() {
      for (var a=0; a<n; a++) for (var b=a+1; b<n; b++) {
        var p=lista[a], q=lista[b], dx=q.x-p.x, dy=q.y-p.y;
        if (Math.abs(dx)>2*r || Math.abs(dy)>2*r) continue;
        var dist=Math.hypot(dx,dy);
        if (dist>=2*r) continue;
        var nx=dist ? dx/dist : 1, ny=dist ? dy/dist : 0;
        var overlap=r-dist*.5;
        p.x-=nx*overlap; p.y-=ny*overlap; q.x+=nx*overlap; q.y+=ny*overlap;
        var impulse=Math.max(0, ((p.vx-q.vx)*nx+(p.vy-q.vy)*ny)*.81);
        p.vx-=nx*impulse; p.vy-=ny*impulse; q.vx+=nx*impulse; q.vy+=ny*impulse;
        p.sz+=impulse*.003; q.sz-=impulse*.003;
      }
      lista.forEach(limitar);
    }
    function tick() {
      passo++;
      lista.forEach(function (p) {
        p.vz-=1490*dt; p.z+=p.vz*dt;
        if (p.z<0) { p.z=0; p.vz=p.vz < -44 ? -p.vz*.42 : 0; }
        var friction=passo>112 ? .91 : p.z>0 ? .993 : .962;
        p.vx*=friction; p.vy*=friction;
        p.x+=p.vx*dt; p.y+=p.vy*dt;
        p.ax+=p.sx*dt; p.ay+=p.sy*dt; p.az+=p.sz*dt;
        p.sx*=friction; p.sy*=friction; p.sz*=friction;
        if (passo>112) {
          var k=1/(fim-passo+1);
          ['ax','ay','az'].forEach(function (key) {
            p[key]+=(Math.round(p[key]/(2*Math.PI))*2*Math.PI-p[key])*k;
          });
        }
      });
      separar();
      if (passo===fim) for (var i=0;i<16;i++) separar();
    }
    return function projetar(ms, corpos, width, height) {
      var alvo=Math.min(fim,Math.floor(ms*90/1000));
      while (passo<alvo) tick();
      var scale=Math.min(width/w,height/h);
      lista.forEach(function (p,i) {
        var c=corpos[i];
        c.r=r*scale*.94;
        c.x=width/2+(p.x-w/2)*scale;
        c.y=height/2+(p.y-h/2)*scale;
        c.alturaVisual=Math.min(1,p.z/130);
        c.rotX=p.ax; c.rotY=p.ay; c.angulo=p.az;
        c.fase=passo===fim ? 'pousado' : 'voando';
        if (passo===fim) { c.angulo=0; c.rotX = 0; c.rotY = 0; c.alturaVisual=0; }
      });
      return passo<fim;
    };
  }


  function selecaoDoRegistro(roll) {
    var lista = [];
    (roll.dice || []).forEach(function (g) {
      if (!g || g.dropped) return;
      lista.push({ sides: Number(g.sides), count: g.baseCount || (g.results ? g.results.length : 1) });
    });
    return normalizarSelecao(lista);
  }

  function zapCritico(roll){
    if(!roll||roll.skinId!=='zap'||roll.receipt||roll.total==null||!Array.isArray(roll.dice))return false;
    return normalizarDadosRegistro(roll).some(function(d){
      return d.sides===20&&d.value===20&&!d.dropped&&!d.exploded;
    });
  }

  var DadosLogica = {
    lancamento: lancamento,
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
    normalizarFavoritos: normalizarFavoritos,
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
    gerarClientId: gerarClientId,
    zapCritico:zapCritico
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

  var audioZap=null, zapsTocados=new Set();
  function prepararZap(roll){
    if(!zapCritico(roll)||!volumeImpacto||typeof global.Audio!=='function')return;
    try { if(!audioZap){audioZap=new global.Audio('/audio/zap-critico.mp3?v=2');audioZap.preload='auto';} } catch (_) { audioZap=null; }
  }
  function tocarZap(roll){
    if(!zapCritico(roll)||!roll.id||zapsTocados.has(roll.id))return;
    zapsTocados.add(roll.id);
    if(zapsTocados.size>160)zapsTocados.delete(zapsTocados.values().next().value);
    prepararZap(roll);
    if(!audioZap||!volumeImpacto)return;
    try{
      audioZap.currentTime=0;audioZap.volume=Math.min(.70,volumeImpacto/100*.70);
      var play=audioZap.play();
      if(play&&play.catch)play.catch(function(){});
    }catch(_){}
  }
  var animandoIds = {}; // rolagem animando: total escondido até pousar
  function marcarAnimando(roll){ if(roll&&roll.id){ animandoIds[roll.id]=true;prepararZap(roll); } }
  function iniciarMedicaoVisual(id) {
    if (id) window.dispatchEvent(new CustomEvent('fvtt:roll-animation-start',{detail:{id:id}}));
  }
  function revelar(roll){
    if (roll && roll.id) {
      delete animandoIds[roll.id];
      if (!vistos.has(roll.id)) vistos.set(roll.id, Promise.resolve());
      if (vistos.size > 128) vistos.delete(vistos.keys().next().value);
    }
    tocarZap(roll);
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
    ultimaRolagem: null,    // rolagem aceita: fórmula + opções + sigilo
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
  var skinLocal = false, modoLocal = false;
  function minhaSkin() {
    var a = app();
    try {
      var st = a && a.state && a.state();
      var eu = st && st.you;
      if (!skinLocal && eu && eu.diceSkin) estado.skin = skinPorId(eu.diceSkin).id;
      if (!modoLocal && eu && eu.diceMode) estado.modo = eu.diceMode === 'mapa' ? 'mapa' : 'bandeja';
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

  var ritmoDados = 'normal';
  try {
    var ritmoSalvo = localStorage.getItem('fvtt:dice-playback');
    if (ritmoSalvo === 'rapida' || ritmoSalvo === 'resultado') ritmoDados = ritmoSalvo;
  } catch (_) {}
  function tempoDados(ms) { return ms * (ritmoDados === 'rapida' ? 1.8 : 1); }
  var volumeImpacto = 28, audioDados = null, ultimoContato = 0;
  try {
    var salvoVolume = localStorage.getItem('fvtt:dice-impact');
    if (salvoVolume !== null && /^\d{1,3}$/.test(salvoVolume)) volumeImpacto = Math.min(100, Number(salvoVolume));
  } catch (_) {}
  function prepararSomDados() {
    if (!volumeImpacto) return;
    var Audio = global.AudioContext || global.webkitAudioContext;
    if (!Audio) return;
    try {
      if (!audioDados) audioDados = new Audio();
      if (audioDados.state === 'suspended') audioDados.resume().catch(function () {});
    } catch (_) {}
  }
  function tocarContato(info) {
    var ctxAudio = audioDados;
    if (!ctxAudio || ctxAudio.state !== 'running' || !volumeImpacto) return;
    var t=ctxAudio.currentTime;
    if (t-ultimoContato < .046) return;
    ultimoContato=t;
    var perfil={ madeira:[145,.065], resina:[235,.05], vidro:[670,.095], pedra:[113,.061],
      ferro:[361,.105], cobre:[478,.082] }[info.material] || [226,.058];
    var contatoFeltro=info.tipo==='feltro', contatoBorda=info.tipo==='borda';
    var f=perfil[0]*(.88+Math.min(1,info.energia)*.29)*(contatoFeltro?.77:contatoBorda?1.06:1.17);
    try {
      var osc=ctxAudio.createOscillator(), vol=ctxAudio.createGain(), filtro=ctxAudio.createBiquadFilter();
      filtro.type='lowpass'; filtro.frequency.value=perfil[0]*(contatoFeltro?2.7:4.7);
      osc.type=(info.material==='vidro'||info.material==='cobre')?'triangle':'sine';
      osc.frequency.setValueAtTime(f,t);osc.frequency.exponentialRampToValueAtTime(f*.43,t+perfil[1]);
      vol.gain.setValueAtTime(.001,t);
      vol.gain.exponentialRampToValueAtTime(Math.max(.002,volumeImpacto/100*info.energia*.38),t+.006);
      vol.gain.exponentialRampToValueAtTime(.001,t+perfil[1]);
      osc.connect(filtro);filtro.connect(vol);vol.connect(ctxAudio.destination);
      osc.start(t);osc.stop(t+perfil[1]+.008);
      osc.onended=function(){osc.disconnect();filtro.disconnect();vol.disconnect();};
    }catch(_){}
  }
  function contatosDoQuadro(projetar, cursor, elapsed) {
    var lista=projetar.contatos || [], ultimo;
    while (cursor.indice < lista.length && lista[cursor.indice].ms<=elapsed) {
      var item=lista[cursor.indice++];
      if(elapsed-item.ms<90 && (!ultimo||item.energia>ultimo.energia))ultimo=item;
    }
    if(ultimo)tocarContato(ultimo);
  }
  var selecoesAnteriores=[], dadosOrdem=[];
  function guardarSelecao() {
    selecoesAnteriores.push({selecao:Object.assign({},estado.selecao),modifier:estado.modifier,
      advantage:estado.advantage,label:estado.label,exploding:estado.exploding,ordem:dadosOrdem.slice()});
    if(selecoesAnteriores.length>20)selecoesAnteriores.shift();
  }
  function desfazerSelecao() {
    var a=selecoesAnteriores.pop();if(!a)return;
    estado.selecao=a.selecao;estado.modifier=a.modifier;estado.advantage=a.advantage;
    estado.label=a.label;estado.exploding=a.exploding;dadosOrdem=a.ordem;aoMudarSelecao();
  }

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
    els.rerrolar.setAttribute('aria-label', 'Repetir a última rolagem');
    els.rerrolar.dataset.tip = 'Repetir última rolagem';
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
    els.canvas.setAttribute('aria-label', 'Bandeja de dados: arraste um dado e solte para arremessar');
    els.canvasGl = el('canvas', 'dados-canvas dados-canvas-gl');
    els.canvasGl.setAttribute('aria-hidden', 'true');
    els.canvasGl.style.pointerEvents = 'none';
    els.aviso = el('div', 'dados-aviso');
    els.aviso.hidden = true;
    els.previa = el('div', 'dados-aviso-previa', 'Puxe e solte para lançar · ou use Rolar');
    els.previa.hidden = true;
    els.toast = el('div', 'dados-toast');
    els.toast.setAttribute('role', 'status');
    var nomeFeltro=el('span','dados-feltro-legenda','ÁREA DE ARREMESSO');
    nomeFeltro.setAttribute('aria-hidden','true');
    feltro.append(els.canvas, els.canvasGl, nomeFeltro, els.previa, els.aviso, els.toast);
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
      atualizarBarra();
      els.explodir.classList.toggle('dados-adv-ativo', estado.exploding);
      toast(estado.exploding ? '💥 Explosivos ligados: máximo rola de novo.' : 'Explosivos desligados.');
    });
    els.favoritar = el('button', 'dados-icone-btn', '⭐');
    els.favoritar.type = 'button';
    els.favoritar.setAttribute('aria-label', 'Salvar a seleção atual como favorita');
    els.favoritar.dataset.tip = 'Favoritar fórmula';
    els.favoritar.addEventListener('click', function () {
      var atual = favoritoAtual();
      if (!atual || estado.rolando) return;
      var existe = acharFavorito(atual) >= 0;
      if (existe) removerFavorito(atual);
      else gravarFavoritos([atual].concat(favoritos));
      renderFavoritos();
      atualizarEstrela();
      toast(existe ? 'Fórmula removida dos favoritos.' : 'Fórmula adicionada aos favoritos.');
    });
    els.favoritos = el('div', 'dados-historico dados-favoritos');
    els.favoritos.setAttribute('role', 'group');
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
    els.skins.innerHTML = '<p class="dados-popup-nota" style="margin:0 0 10px">Prévia de materiais, não de resultados. Aparência, peso visual e som não mudam as chances.</p>' +
      '<div class="dados-modo-linha">' +
        '<button type="button" class="dados-modo-opcao" data-modo="bandeja">🎲 Bandeja</button>' +
        '<button type="button" class="dados-modo-opcao" data-modo="mapa">🗺️ Sobre o mapa</button></div>' +
      '<label class="dados-volume">Volume dos impactos <input class="dados-volume-controle" type="range" min="0" max="100" step="1" value="' +
      volumeImpacto + '"></label>' +
      '<label class="dados-volume">Animação <select class="dados-ritmo-controle">' +
      '<option value="normal">Normal</option><option value="rapida">Rápida</option>' +
      '<option value="resultado">Só resultado</option></select></label>' +
      '<div class="dados-colecao-filtros" role="group" aria-label="Categoria de dados">' +
      [['todos','Todos'],['classicos','Clássicos'],['especiais','Especiais'],['originais','Originais']].map(function (cat) {
        return '<button type="button" data-colecao="' + cat[0] + '" aria-pressed="' + (cat[0] === 'todos') + '">' + cat[1] + '</button>';
      }).join('') + '</div><div class="dados-skins-grade">' + SKINS.map(function (sk) {
        return '<button type="button" class="dados-skin-opcao" data-grupo="' + (sk.grupo || 'originais') + '" data-skin="' + sk.id + '">' +
          '<span class="dados-skin-bolha" aria-hidden="true" style="background:radial-gradient(circle at 32% 28%,' +
          sk.luz + ',' + sk.base + ' 58%,' + sk.sombra + ');border-color:' + sk.borda +
          ';color:' + sk.numero + '">◇</span><span>' + sk.nome + '</span></button>';
      }).join('') + '</div>';
    els.skins.querySelector('.dados-volume-controle').addEventListener('input',function(e){
      volumeImpacto=Number(e.target.value);
      try{localStorage.setItem('fvtt:dice-impact',String(volumeImpacto));}catch(_){}
      prepararSomDados();
    });
    var ritmoControle = els.skins.querySelector('.dados-ritmo-controle');
    ritmoControle.value = ritmoDados;
    ritmoControle.addEventListener('change', function () {
      ritmoDados = ritmoControle.value;
      try { localStorage.setItem('fvtt:dice-playback', ritmoDados); } catch (_) {}
    });
    var linha = el('form', 'dados-expressao');
    var campo = el('input');
    campo.type = 'text';
    campo.autocomplete = 'off';
    campo.spellcheck = false;
    campo.maxLength = 96;
    campo.placeholder = 'Ex. 2d6 + 1d20 + 3';
    campo.setAttribute('aria-label', 'Fórmula rápida. Enter para rolar.');
    var enviar = el('button', '', 'Rolar ↵');
    enviar.type = 'submit';
    linha.append(campo, enviar);
    linha.addEventListener('submit', function (e) {
      e.preventDefault();
      if (estado.rolando) return;
      try {
        var p = parseFormula(campo.value);
        if (!p.dice.length || Math.abs(p.modifier) > 99) throw new Error('Use dados e um modificador entre −99 e +99.');
        if (estado.advantage && !p.dice.some(function (g) { return g.sides === 20; }))
          throw new Error('Inclua um d20 ou desative a vantagem.');
        estado.selecao = {};
        p.dice.forEach(function (g) { estado.selecao[g.sides] = g.count; });
        estado.modifier = p.modifier;
        estado.label = '';
        campo.value = '';
        campo.blur();
        executarRolagem();
      } catch (erro) { toast(erro.message); }
    });
    els.campo = campo;
    els.detalhe = el('div', 'dados-detalhe');
    els.selecaoRapida = el('div', 'dados-selecao-rapida');
    els.selecaoRapida.setAttribute('role', 'group');
    els.selecaoRapida.setAttribute('aria-label', 'Dados selecionados: toque em um para remover');
    els.selecaoRapida.hidden = true;
    els.selecaoChips = {};
    LADOS_VALIDOS.forEach(function (sides) {
      var b = el('button', 'dados-chip-remover');
      b.type = 'button'; b.hidden = true;
      b.addEventListener('click', function () {
        removerDado(sides);
        if (b.hidden) els.botoesDado[sides].focus({ preventScroll:true });
      });
      els.selecaoChips[sides] = b;
      els.selecaoRapida.appendChild(b);
    });
    bandeja.append(topo, linha, els.selecaoRapida, els.detalhe, corpo, els.favoritos, els.historico, barra, els.popup, els.skins);
    fundo.appendChild(bandeja);
    document.body.appendChild(fundo);
    window.FrontiersIdioma.bind(fundo);
    Object.assign(els, { fundo: fundo, bandeja: bandeja });

    els.fechar.addEventListener('click', fechar);
    fundo.addEventListener('pointerdown', function (e) { if (e.target === fundo) fechar(); });
    els.rerrolar.addEventListener('click', repetirUltimaRolagem);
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
    els.skins.querySelectorAll('[data-colecao]').forEach(function (filtro) {
      filtro.addEventListener('click', function () {
        var grupo = filtro.getAttribute('data-colecao');
        els.skins.querySelectorAll('[data-colecao]').forEach(function (b) {
          b.setAttribute('aria-pressed', String(b === filtro));
        });
        els.skins.querySelectorAll('[data-grupo]').forEach(function (b) {
          b.hidden = grupo !== 'todos' && b.getAttribute('data-grupo') !== grupo;
        });
      });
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
      if (e.key !== 'Escape' || !estado.aberto || e.defaultPrevented || e.isComposing) return;
      // A bandeja não intercepta um diálogo aberto por cima dela.
      if (document.querySelector('dialog:modal') ||
          (e.target && e.target.closest && e.target.closest('[role="dialog"]:not(.dados-bandeja),[role="alertdialog"]'))) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!els.skins.hidden) { els.skins.hidden = true; els.skin.focus({ preventScroll:true }); }
      else if (!els.popup.hidden) { els.popup.hidden = true; els.modificador.focus({ preventScroll:true }); }
      else fechar();
    }, true);
    document.addEventListener('keydown', function (e) {
      if (!estado.aberto || e.defaultPrevented || e.isComposing) return;
      var target=e.target;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      if (!estado.rolando && !e.repeat && !e.altKey && !e.shiftKey && e.key==='Backspace' && !e.ctrlKey && !e.metaKey) {
        var lados=dadoMaisRecente();if(lados){e.preventDefault();removerDado(lados);}return;
      }
      if(!estado.rolando && !e.repeat && !e.altKey && !e.shiftKey && (e.ctrlKey||e.metaKey) && String(e.key).toLowerCase()==='z'){
        e.preventDefault();e.stopImmediatePropagation();desfazerSelecao();return;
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
    els.skins.querySelectorAll('[data-skin]').forEach(function (b) {
      var ativa = b.getAttribute('data-skin') === estado.skin;
      b.classList.toggle('dados-skin-ativa', ativa);
      b.setAttribute('aria-pressed', ativa ? 'true' : 'false');
    });
    els.skins.querySelectorAll('[data-modo]').forEach(function (b) {
      var ativo = b.getAttribute('data-modo') === estado.modo;
      b.classList.toggle('dados-skin-ativa', ativo);
      b.setAttribute('aria-pressed', ativo ? 'true' : 'false');
    });
  }
  function definirModo(modo) {
    modoLocal = true;
    estado.modo = modo === 'mapa' ? 'mapa' : 'bandeja';
    try { localStorage.setItem('fvtt:dice-mode', estado.modo); } catch (e) {}
    marcarSkinAtual();
    var a = app();
    if (a && a.api) a.api('dice.mode.set', { mode: estado.modo }).catch(function () {});
    toast(estado.modo === 'mapa' ? '🗺️ Dados rolando sobre o mapa!' : '🎲 Dados na bandeja!');
  }
  function definirSkin(id) {
    skinLocal = true;
    estado.skin = skinPorId(id).id;
    try { localStorage.setItem('fvtt:dice-skin', estado.skin); } catch (e) {}
    marcarSkinAtual();
    els.skins.hidden = true;
    mostrarPrevia(true);
    var a = app();
    if (a && a.api) a.api('dice.skin.set', { skinId: estado.skin })
      .then(function () { toast('🎨 Skin ' + skinPorId(estado.skin).nome + ' pros teus dados!'); })
      .catch(function () { toast('Skin guardada neste aparelho; sincroniza quando conectar.'); });
  }
  /* A mão segura um dado; um gesto rápido lança a seleção oficial.
   * Arrastar devagar só reposiciona. O impulso nunca é enviado ao servidor. */
  var arrasto = null, recapturado=false, gestoNaFila=null;
  function areaDados(w,h){
    return global.FrontiersDadosFisica ? FrontiersDadosFisica.moldura(w,h) :
      {x:8,y:8,w:Math.max(1,w-16),h:Math.max(1,h-16)};
  }
  function dentro(v,a,b){return Math.max(a,Math.min(b,v));}
  function ligarArrastoCanvas() {
    var canvas=els.canvas, pintura=0;
    function quadroPegada(){
      if(pintura)return;
      pintura=requestAnimationFrame(function(t){pintura=0;if(arrasto)desenhar(t);});
    }
    canvas.style.touchAction='none';
    function pos(e){
      var r=canvas.getBoundingClientRect();
      return {x:e.clientX-r.left,y:e.clientY-r.top,t:Number.isFinite(e.timeStamp)?e.timeStamp:performance.now()};
    }
    function amostra(p){
      var d=arrasto,a=areaDados(largura,altura),c=d.corpo;
      var margem=Math.min(c.r+2,a.w/2,a.h/2);
      var moveX=p.x-d.ultimo.x,moveY=p.y-d.ultimo.y;
      var dt=Math.max(.018,(p.t-d.ultimo.t)/1000);
      if(Math.hypot(moveX,moveY)>2)d.ultimoImpulso={x:moveX/dt,y:moveY/dt,t:p.t};
      d.ultimo=p;
      if(global.FrontiersDados3D&&(moveX||moveY)){
        var G=FrontiersDados3D, m=c.fisicaMatriz||G.rotacao(c);
        var giro=G.matrizEuler(dentro(moveY*.022,-.55,.55),dentro(moveX*.022,-.55,.55),0);
        c.fisicaMatriz=G.multiplicarMatriz(giro,m);c.fisicaAltura=c.r*.86;
      }
      c.x=dentro(p.x+d.dx,a.x+margem,a.x+a.w-margem);
      c.y=dentro(p.y+d.dy,a.y+margem,a.y+a.h-margem);
      d.dist=Math.max(d.dist,Math.hypot(p.x-d.inicio.x,p.y-d.inicio.y));
      d.historico.push(p);
      d.historico=d.historico.filter(function(q){return p.t-q.t<=120;}).slice(-10);
      c.alturaVisual=movimentoReduzido()?0:.18;
    }
    function impulso(p){
      var h=arrasto.historico,q=h[0]||p,dt=Math.max(.020,(p.t-q.t)/1000);
      return {x:(p.x-q.x)/dt,y:(p.y-q.y)/dt};
    }
    function soltar(e,cancelou) {
      if(!arrasto||arrasto.pointer!==e.pointerId)return;
      var p=pos(e), d=arrasto,c=d.corpo,v=impulso(p);
      var ultimo=d.ultimoImpulso;
      if(ultimo&&p.t-ultimo.t<=154&&Math.hypot(ultimo.x,ultimo.y)>Math.hypot(v.x,v.y))v=ultimo;
      if(!cancelou)amostra(p);
      var speed=Math.hypot(v.x,v.y), a=areaDados(largura,altura);
      arrasto=null;canvas.dataset.segurando='0';
      c.fase='pousado';c.alturaVisual=0;
      if(cancelou){c.x=d.original.x;c.y=d.original.y;c.fisicaMatriz=d.original.m;c.fisicaAltura=d.original.z;}
      if(cancelou||d.dist<12||speed<Math.max(120,Math.min(a.w,a.h)*.52)){desenhar(performance.now());return;}
      var lance={x:(c.x-a.x)/a.w,y:(c.y-a.y)/a.h,vx:v.x,vy:v.y,indice:estado.corpos.indexOf(c),
        impulso:dentro(speed/Math.max(390,Math.min(a.w,a.h)*2.05),.18,1),q:quaternionDaMesa(c.fisicaMatriz)};
      if(estado.rolando){gestoNaFila=lance;desenhar(performance.now());return;}
      if(selecaoAtual().length)executarRolagem(lance);
      else if(estado.ultimaRolagem)repetirUltimaRolagem(lance);
    }
    canvas.addEventListener('pointerdown', function(e){
      if(arrasto||e.button!==0||!e.isPrimary||estado.rolando&&!arranque&&!voo&&!recapturado)return;
      var p=pos(e), corpo=null, hit=Infinity;
      var candidatos=arranque?arranque.lista:voo&&voo.projetar.pendente&&voo.espera.length?voo.espera:estado.corpos;
      candidatos.forEach(function(c){
        if(c.amostra)return;
        var d=Math.hypot(c.x-p.x,c.y-p.y);
        if(d<=Math.max(c.r*1.18,15)&&d<hit){hit=d;corpo=c;}
      });
      if(!corpo)return;
      e.preventDefault();pouso=null;
      if(arranque){
        cancelAnimationFrame(arranque.raf);arranque=null;
        estado.corpos=candidatos;recapturado=true;gestoNaFila=null;
      }
      if(voo){
        if(voo.projetar.pendente)voo.projetar(Infinity,[],largura,altura);
        voo=null;estado.corpos=candidatos;
        if(estado.raf){cancelAnimationFrame(estado.raf);estado.raf=0;}
        var pronto=aoPousarTudo;aoPousarTudo=null;if(pronto)pronto();
      }
      arrasto={corpo:corpo,pointer:e.pointerId,dx:corpo.x-p.x,dy:corpo.y-p.y,
        original:{x:corpo.x,y:corpo.y,m:corpo.fisicaMatriz,z:corpo.fisicaAltura},inicio:p,ultimo:p,historico:[p],dist:0};
      corpo.fase='arrastando';corpo.alturaVisual=movimentoReduzido()?0:.18;
      canvas.dataset.segurando='1';canvas.setPointerCapture(e.pointerId);quadroPegada();
    });
    canvas.addEventListener('pointermove',function(e){
      if(!arrasto||arrasto.pointer!==e.pointerId)return;
      var p=pos(e);amostra(p);quadroPegada();
    });
    canvas.addEventListener('pointerup',function(e){soltar(e,false);});
    canvas.addEventListener('pointercancel',function(e){soltar(e,true);});
    canvas.addEventListener('lostpointercapture',function(e){soltar(e,true);});
  }

  function ligarBotaoDado(botao, sides) {
    var temporizador = 0, removeu = false;
    botao.addEventListener('pointerdown', function (e) {
      removeu = false;
      if (e.button !== 0) return;
      temporizador = setTimeout(function () { removeu = true; removerDado(sides); }, 450);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) {
      botao.addEventListener(ev, function () { clearTimeout(temporizador); });
    });
    botao.addEventListener('click', function (e) { if (e.detail === 0 || !removeu) adicionarDado(sides); });
    botao.addEventListener('contextmenu', function (e) { e.preventDefault(); clearTimeout(temporizador); if (!removeu) removerDado(sides); removeu = true; });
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
    guardarSelecao();dadosOrdem.push(sides);
    estado.selecao[sides] = (estado.selecao[sides] || 0) + 1;
    aoMudarSelecao();
  }
  function removerDado(sides) {
    if (estado.rolando || !estado.selecao[sides]) return;
    guardarSelecao();var pos=dadosOrdem.lastIndexOf(sides);if(pos>=0)dadosOrdem.splice(pos,1);
    estado.selecao[sides] -= 1;
    if (!estado.selecao[sides]) delete estado.selecao[sides];
    if (!estado.selecao[20]) estado.advantage = null;
    aoMudarSelecao();
  }
  function dadoMaisRecente() {
    for(var i=dadosOrdem.length-1;i>=0;i--)if(estado.selecao[dadosOrdem[i]])return dadosOrdem[i];
    var resto=selecaoAtual();return resto.length?resto[resto.length-1].sides:null;
  }
  function aoMudarSelecao() {
    els.detalhe.textContent = '';
    els.total.classList.remove('dados-total-critico');
    els.total.textContent = '—';
    els.aviso.hidden = true;
    try{mostrarPrevia();}catch(_){avisarFalhaVisual();}finally{atualizarBarra();}
  }
  function limpar() {
    if (estado.rolando) return;
    guardarSelecao();dadosOrdem=[];
    estado.selecao = {};
    estado.modifier = 0;
    estado.advantage = null;
    estado.label = '';
    estado.exploding = false;
    aoMudarSelecao(); // 1 toque, sem fechar
  }
  function definirModificador(valor) {
    estado.modifier = Math.max(-99, Math.min(99, valor | 0));
    atualizarBarra();
  }
  function definirVantagem(adv) {
    estado.advantage = adv;
    if (adv && !estado.selecao[20] && totalSelecionado() >= MAX_DADOS) {
      estado.advantage = null;
      toast('Remova um dado para incluir o d20.');
      return;
    }
    if (adv && !estado.selecao[20]) {
      estado.selecao[20] = 1; // vantagem é sobre o d20: garante um
      mostrarPrevia();
    }
    atualizarBarra();
  }

  function atualizarBarra() {
    els.explodir.classList.toggle('dados-adv-ativo', estado.exploding);
    els.explodir.setAttribute('aria-pressed', String(!!estado.exploding));
    els.campo.disabled = estado.rolando;
    [els.skin, els.explodir, els.modo, els.modificador, els.limpar].forEach(function (b) {
      b.disabled = estado.rolando;
    });
    els.selecaoRapida.hidden = !totalSelecionado();
    LADOS_VALIDOS.forEach(function (sides) {
      var n = estado.selecao[sides] || 0;
      var chip = els.selecaoChips[sides];
      chip.hidden = !n;
      chip.disabled = estado.rolando;
      chip.textContent = '−  ' + n + 'd' + sides;
      chip.setAttribute('aria-label', 'Remover um d' + sides + ' (' + n + ' selecionados)');
      var selo = els.botoesDado[sides].querySelector('.dados-dado-contagem');
      selo.hidden = n === 0;
      selo.textContent = '×' + n;
      els.botoesDado[sides].classList.toggle('dados-dado-ativo', n > 0);
    });
    var T = window.FrontiersIdioma.t;
    els.modo.innerHTML = (estado.mode === 'cega' ? SVG_OLHO_FECHADO : SVG_OLHO) +
      '<span>' + T(NOMES_MODO[estado.mode]) + '</span>';
    els.modo.dataset.modo = estado.mode;
    els.modo.dataset.tip = T(DICA_MODO[estado.mode]);
    els.modo.setAttribute('aria-label', T(DICA_MODO[estado.mode]) + '. ' + T('Toque para trocar.'));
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
    els.rolar.innerHTML = '<span class="dados-rolar-texto">' + T('ROLAR') + '</span>' +
      '<span class="dados-rolar-formula">' + formula + '</span>' +
      '<span class="dados-rolar-seta" aria-hidden="true">→</span>';
    els.rolar.disabled = estado.rolando || totalSelecionado() === 0;
    els.rolar.setAttribute('aria-busy', String(estado.rolando));
    els.rolar.setAttribute('aria-label', T('Rolar') + ' ' + formula + ', ' + T('rolagem') + ' ' + T(NOMES_MODO[estado.mode]).toLowerCase());
    els.rerrolar.disabled = estado.rolando || !estado.ultimaRolagem;
    atualizarEstrela();
  }

  window.addEventListener('frontiers:language',function(){if(construido)atualizarBarra();});

  var favoritos = [];
  try { favoritos = normalizarFavoritos(JSON.parse(localStorage.getItem('fvtt:dice-favs') || '[]')); } catch (e) {}

  function favoritoAtual() {
    return normalizarFavorito({ dice: selecaoAtual(), modifier: estado.modifier,
      advantage: estado.advantage, exploding: estado.exploding, label: estado.label });
  }
  function acharFavorito(fav) {
    var chave = JSON.stringify(fav);
    return favoritos.findIndex(function (item) { return JSON.stringify(item) === chave; });
  }
  function gravarFavoritos(lista) {
    favoritos = normalizarFavoritos(lista);
    try { localStorage.setItem('fvtt:dice-favs', JSON.stringify(favoritos)); } catch (e) {}
  }
  function removerFavorito(fav) {
    var idx = acharFavorito(fav);
    if (idx >= 0) gravarFavoritos(favoritos.filter(function (_, i) { return i !== idx; }));
    return idx;
  }
  function atualizarEstrela() {
    var atual = favoritoAtual(), salvo = atual && acharFavorito(atual) >= 0;
    els.favoritar.disabled = estado.rolando || !atual;
    els.favoritar.textContent = salvo ? '★' : '☆';
    els.favoritar.setAttribute('aria-pressed', String(!!salvo));
    els.favoritar.setAttribute('aria-label', salvo ? 'Remover a seleção dos favoritos' : 'Salvar a seleção como favorita');
    els.favoritar.dataset.tip = salvo ? 'Remover dos favoritos' : 'Favoritar fórmula';
  }
  function aplicarSelecao(fav) {
    estado.selecao = {};
    fav.dice.forEach(function (g) { estado.selecao[g.sides] = g.count; });
    estado.modifier = fav.modifier;
    estado.advantage = fav.advantage;
    estado.exploding = !!fav.exploding;
    estado.label = fav.label;
  }
  function renderFavoritos() {
    if (!els.favoritos) return;
    els.favoritos.textContent = '';
    els.favoritos.hidden = !favoritos.length;
    favoritos.forEach(function (fav) {
      var grupo = el('div', 'dados-favorito');
      var linha = el('button', 'dados-historico-item');
      linha.type = 'button';
      var formula = formulaTextual(fav.dice, fav.modifier, fav.advantage) + (fav.exploding ? ' 💥' : '');
      var nome = [fav.label, formula].filter(Boolean).join(': ');
      var rotulo = el('span', 'dados-historico-rotulo', fav.label);
      linha.append(rotulo, el('span', 'dados-historico-formula', formula));
      linha.setAttribute('aria-label', 'Carregar favorita: ' + nome);
      linha.addEventListener('click', function () {
        if (estado.rolando) return;
        aplicarSelecao(fav);
        aoMudarSelecao();
      });
      var remover = el('button', 'dados-historico-item dados-favorito-remover', '×');
      remover.type = 'button';
      remover.setAttribute('aria-label', 'Remover favorita: ' + nome);
      remover.addEventListener('click', function () {
        if (estado.rolando) return;
        var idx = removerFavorito(fav);
        renderFavoritos();
        atualizarEstrela();
        var alvos = els.favoritos.querySelectorAll('.dados-favorito-remover');
        var prox = alvos[Math.min(idx, alvos.length - 1)] || (els.favoritar.disabled ? els.fechar : els.favoritar);
        prox.focus({ preventScroll: true });
        toast('Fórmula removida dos favoritos.');
      });
      grupo.append(linha, remover);
      els.favoritos.appendChild(grupo);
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
      var item;
      try { item = formatarHistorico(roll); } catch (e) { return; }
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
        (rotulo ? rotulo + ', ' : '') + item.formula + ', total ' + (animandoIds[roll.id] ? 'pendente' : item.totalTexto) + '. Toque para carregar a seleção.');
      linha.addEventListener('click', function () {
        var planos = normalizarDadosRegistro(roll);
        if (estado.rolando || !planos.length) return;
        var dados;
        try { dados = selecaoDoRegistro(roll); }
        catch (e) { toast('Seleção fora dos limites da bandeja.'); return; }
        estado.selecao = {};
        dados.forEach(function (g) { estado.selecao[g.sides] = g.count; });
        estado.exploding = !!roll.exploding;
        estado.mode = item.mode;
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
  var ctx = null, largura = 0, altura = 0, dpr = 1, fundoFeltro=null;

  function dimensionarCanvas(preservarPoses) {
    if (!els.canvas || !els.feltro) return;
    var r = els.feltro.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return;
    var escala=Math.min(window.devicePixelRatio||1,1.4);
    if(!ctx||largura!==r.width||altura!==r.height||dpr!==escala){
      dpr=escala;largura=r.width;altura=r.height;fundoFeltro=null;
      els.canvas.width=Math.round(largura*dpr);els.canvas.height=Math.round(altura*dpr);
      ctx=els.canvas.getContext('2d');if(ctx)ctx.setTransform(dpr,0,0,dpr,0,0);
    }
    if (!voo && !arrasto && preservarPoses!==true && !estado.rolando) {
      if (pouso) pouso(duracaoLancamento(pouso), estado.corpos, largura, altura);
      else distribuir(estado.corpos, largura, altura);
    }
    desenhar(performance.now());
  }

  function raioPara(quantidadeCorpos) {
    var base = Math.min(largura, altura);
    var r = base * 0.104;                       // dado grande
    if (quantidadeCorpos > 4) r = base * 0.093;
    if (quantidadeCorpos > 8) r = base * 0.077;
    if (quantidadeCorpos > 14) r = base * 0.066;
    if (quantidadeCorpos > 22) r = base * 0.056;
    return Math.max(12, Math.min(38, r));
  }

  function novoCorpo(sides, rotulo, opcoes) {
    opcoes = opcoes || {};
    return {
      sides: sides,
      parte: opcoes.parte || null,
      rotulo: rotulo,               // face de cima quando pousado (oficial ou prévia)
      valor: opcoes.valor != null ? opcoes.valor : null,
      dropped: !!opcoes.dropped,
      coberto: !!opcoes.coberto,    // cega: pousa coberto, sem número
      previa: !!opcoes.previa,
      amostra: !!opcoes.amostra,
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

  function distribuir(corpos,w,h){
    var a=areaDados(w,h),n=corpos.length,cols=1,cell=0;
    for(var k=1;k<=n;k++){
      var size=Math.min(a.w/k,a.h/Math.ceil(n/k));
      if(size>cell){cell=size;cols=k;}
    }
    cell=Math.min(a.h*.43,112,cell);
    corpos.forEach(function(c,i){
      var linha=Math.floor(i/cols),qtd=Math.min(cols,n-linha*cols);
      c.x=w/2+(i%cols+.5-qtd/2)*cell;
      c.y=h/2+(linha+.5-Math.ceil(n/cols)/2)*cell;
      c.r=global.FrontiersDadosFisica ? FrontiersDadosFisica.raioFisico(n)*a.scale : Math.min(a.h*.116,34,cell*.375);
    });
  }
  function mostrarPrevia(exemplo) {
    if (estado.rolando) return;
    if (!largura) { estado.corpos = []; return; }
    var lados = expandirSelecao(selecaoAtual());
    // Escolher um acabamento exibe uma amostra e prepara o shader sem rolar.
    var amostra = exemplo && !lados.length;
    if (amostra) lados = [20];
    if (lados.length) { els.total.textContent = '—'; els.total.classList.remove('dados-total-critico'); }
    var corpos = [];
    lados.forEach(function (sides) {
      if (sides === 100) { corpos.push({ sides: 10, parte:'dezenas', rotulo:'d%' }, { sides:10, parte:'unidades', rotulo:'d10' }); }
      else corpos.push({ sides: sides, rotulo: amostra ? '◇' : 'd' + sides });
    });
    estado.corpos = corpos.map(function (c) {
      return novoCorpo(c.sides, c.rotulo, { previa: true, amostra: amostra, parte: c.parte, skinId: estado.skin });
    });
    pouso = null;
    distribuir(estado.corpos, largura, altura);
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
    } else if (skin.padrao === 'colecao' && materiais) {
      ctx.save();
      ctx.translate(-corpo.r,-corpo.r);ctx.scale(corpo.r/128,corpo.r/128);
      materiais.paint(ctx,skin,rnd,true);
      ctx.restore();
    } else if (skin.cristal) {
      // Sem WebGL: mantém a mesma silhueta/numeração com uma gema pintada.
      var r = corpo.r, mx = -r * .08, my = -r * .04;
      var aura = ctx.createRadialGradient(mx, my, 0, mx, my, r * .63);
      aura.addColorStop(0, 'rgba(130,252,237,.85)'); aura.addColorStop(.4, 'rgba(104,107,255,.7)');
      aura.addColorStop(1, 'rgba(70,62,165,0)');
      ctx.fillStyle = aura; ctx.fillRect(-r, -r, 2*r, 2*r);
      ctx.beginPath(); ctx.moveTo(mx, my-r*.57); ctx.lineTo(mx+r*.32,my-r*.09);
      ctx.lineTo(mx,my+r*.45); ctx.lineTo(mx-r*.30,my+r*.14); ctx.closePath();
      ctx.fillStyle = 'rgba(108,231,232,.48)'; ctx.strokeStyle = '#bcfaf5';
      ctx.lineWidth = Math.max(1,r*.022); ctx.fill(); ctx.stroke();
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
  function desenharCorpoCima(corpo, skin) {
    var G=global.FrontiersDados3D, m=corpo.fisicaMatriz, r=corpo.r;
    ctx.save();ctx.translate(corpo.x,corpo.y);
    if(corpo.dropped)ctx.globalAlpha=.38;
    G.geometria(corpo.sides).faces.forEach(function(f){
      var n=G.aplicarMatriz(m,f.normal);if(n[2]<.025)return;
      var pts=f.verts.map(function(v){var p=G.aplicarMatriz(m,v);return [p[0]*r,-p[1]*r];});
      caminhoPoligono(pts,1);
      ctx.fillStyle=skin.base;ctx.fill();
      ctx.fillStyle='rgba(0,0,0,'+(1-n[2])*.55+')';ctx.fill();
      ctx.lineWidth=Math.max(.6,r*.018);ctx.strokeStyle=skin.sombra;ctx.stroke();
      if(skin.id==='zap'&&!corpo.coberto&&materiais&&materiais.desenharMarcaZap){
        ctx.save();ctx.clip();ctx.globalAlpha*=.86;
        materiais.desenharMarcaZap(ctx,0,0,r*.72);ctx.restore();
      }
      if(corpo.sides===4&&!corpo.previa&&G.rotuloVertice4){
        var centro=G.aplicarMatriz(m,f.centro);
        ctx.font='800 '+Math.max(5,r*.22)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.fillStyle=skin.numero;
        pts.forEach(function(v,i){
          ctx.fillText(G.rotuloVertice4(f.verts[i],corpo.coberto),v[0]*.64+centro[0]*r*.36,v[1]*.64-centro[1]*r*.36);
        });return;
      }
      if(n[2]<.36)return;
      var pos=G.aplicarMatriz(m,f.centro), label=G.textoFace(corpo,f);
      var edge=pts.reduce(function(a,b,i){
        var q=pts[(i+1)%pts.length];
        return Math.min(a,Math.hypot(q[0]-b[0],q[1]-b[1]));
      },Infinity);
      var size=Math.min(r*.59,edge*.61)*Math.sqrt(n[2]);if(size<5)return;
      ctx.save();ctx.translate(pos[0]*r,-pos[1]*r);
      var top=G.aplicarMatriz(m,f.verts[0]);
      ctx.rotate(Math.atan2(-(top[1]-pos[1]),top[0]-pos[0])+Math.PI/2);
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='800 '+size+'px system-ui';
      ctx.lineJoin='round';ctx.lineWidth=Math.max(.7,r*.032);ctx.strokeStyle=skin.sombra;
      ctx.strokeText(label,0,0,edge*.85);ctx.fillStyle=skin.numero;ctx.fillText(label,0,0,edge*.85);
      ctx.restore();
    });ctx.restore();
  }
  function desenharCorpo(corpo, agora) {
    var voando = corpo.fase !== 'pousado';
    var skin = skinPorId(corpo.skinId);
    if (corpo.coberto && (materiais ? materiais.tipo(skin) : skin.cristal)) skin = skinPorId('frontiers');
    if(corpo.fisicaMatriz&&global.FrontiersDados3D){desenharCorpoCima(corpo,skin);return;}
    var escala = 1 + corpo.alturaVisual * 0.16;
    var r = corpo.r * escala;
    var rotX = corpo.rotX || 0, rotY = corpo.rotY || 0;
    var prof = r * (0.16 + corpo.alturaVisual * 0.10); // profundidade do volume
    var offX = Math.sin(rotY) * prof + prof * 0.35;
    var offY = Math.sin(rotX) * prof * 0.7 + prof * 0.55;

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
    var corNumero = pousado && corpo.critico ? '#ffd95e' : pousado && corpo.falha ? '#f08a8a' : skin.numero;
    if (!materiais || !materiais.gravar(ctx, rotulo, 0, yTexto, tamanho*.77, maxTexto, corNumero)) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillText(rotulo, 0, yTexto + Math.max(1, r * 0.035));
      ctx.fillStyle = corNumero; ctx.fillText(rotulo, 0, yTexto);
    }
    ctx.restore();
    ctx.restore();
  }

  function desenharParesPercentuais(ctxLocal, corpos, larguraLocal, alturaLocal) {
    if(corpos.length>18)return;
    var grupos=new Map();
    corpos.forEach(function(c){if(c.par&&!c.coberto&&!grupos.has(c.par))grupos.set(c.par,grupos.size+1);});
    if(!grupos.size)return;
    ctxLocal.save();
    ctxLocal.textAlign='center';ctxLocal.textBaseline='middle';
    corpos.forEach(function(c){
      if(!c.par||c.coberto||c.fase!=='pousado')return;
      var x=Math.max(28,Math.min(larguraLocal-28,c.x)), y=c.y+c.r*.80+14;
      if(y>alturaLocal-12)y=Math.max(12,c.y-c.r*.77-14);
      var txt='P'+grupos.get(c.par)+(c.parte==='dezenas'?' · 10×':' · 1×');
      ctxLocal.font='700 10px system-ui';var w=ctxLocal.measureText(txt).width+10;
      ctxLocal.fillStyle=c.parte==='dezenas'?'#302448':'#1d3a36';
      ctxLocal.fillRect(x-w/2,y-8,w,16);ctxLocal.fillStyle='#f5edfc';ctxLocal.fillText(txt,x,y+.5);
    });
    ctxLocal.restore();
  }
  function sombraNoFeltro(g, corpo, lote) {
    var r=corpo.r, h=Math.min(2,Math.max(0,corpo.alturaVisual||0)), m=corpo.fisicaMatriz;
    if(!(r>0)||!Number.isFinite(corpo.x)||!Number.isFinite(corpo.y))return;
    // Same orthographic XY direction as the rendered mesh. Only light moves
    // the cast shadow; the die itself never jumps upward on the screen.
    var sx=corpo.x+r*(.055+.20*h), sy=corpo.y+r*(.07+.24*h);
    if(!m||!global.FrontiersDados3D||lote>18){
      g.beginPath(); g.ellipse(sx,sy,r*(.77+.18*h),r*(.73+.18*h),0,0,Math.PI*2);
      g.fillStyle='rgba(0,0,0,'+(.54-.15*h)+')';g.fill();return;
    }
    var pts=FrontiersDados3D.geometria(corpo.sides).vertices.map(function(v){
      var p=FrontiersDados3D.aplicarMatriz(m,v); return [p[0],-p[1]];
    }).sort(function(a,b){return a[0]-b[0]||a[1]-b[1];});
    function cross(a,b,c){return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);}
    function half(list){
      var out=[]; list.forEach(function(p){
        while(out.length>1&&cross(out[out.length-2],out[out.length-1],p)<=0)out.pop();out.push(p);
      });out.pop();return out;
    }
    var hull=half(pts).concat(half(pts.slice().reverse()));
    var glow=g.createRadialGradient(sx,sy,r*.29,sx,sy,r*(1.26+.21*h));
    glow.addColorStop(0,'rgba(0,0,0,'+(.46-.13*h)+')');
    glow.addColorStop(1,'rgba(0,0,0,0)');
    g.fillStyle=glow;g.fillRect(sx-1.8*r,sy-1.8*r,3.6*r,3.6*r);
    g.beginPath();hull.forEach(function(v,i){
      var x=sx+v[0]*r*(1.03+.065*h),y=sy+v[1]*r*(1.03+.065*h);
      if(i)g.lineTo(x,y);else g.moveTo(x,y);
    });g.closePath();g.fillStyle='rgba(0,0,0,'+(.51-.19*h)+')';g.fill();
  }

  function sinalDoFeltro(g,voo,agora,area){
    if(!voo||movimentoReduzido())return;
    var eventos=voo.projetar.contatos||[], t=(agora-voo.inicio)*voo.velocidade, max=3;
    for(var i=Math.min(eventos.length,voo.contato.indice)-1;i>=0&&max;i--){
      var e=eventos[i],idade=t-e.ms;
      if(idade>140)break;
      if(idade<0||e.tipo!=='feltro'||e.energia<.20)continue;
      var k=idade/140,x=area.x+e.x*area.w,y=area.y+e.y*area.h;
      if(!Number.isFinite(x+y))continue;
      var raio=(.025+.037*k)*area.h*(.7+e.energia*.32);
      var sombra=g.createRadialGradient(x,y,0,x,y,raio);
      sombra.addColorStop(0,'rgba(232,204,255,'+(.15*e.energia*(1-k)*(1-k))+')');
      sombra.addColorStop(1,'rgba(232,204,255,0)');
      g.fillStyle=sombra;g.fillRect(x-raio,y-raio,raio*2,raio*2);max--;
    }
  }
  var avisoVisualDados=false;
  function avisarFalhaVisual(){
    if(avisoVisualDados)return;
    avisoVisualDados=true;
    toast('A animação falhou neste navegador; o resultado da mesa continua valendo.');
  }
  function desenhar(agora) {
    try{desenharFeltro(agora);}catch(_){avisarFalhaVisual();}
  }
  function desenharFeltro(agora) {
    if (!ctx || !largura) return;
    var corpos=arranque?arranque.lista:voo&&voo.projetar.pendente&&voo.espera.length?voo.espera:estado.corpos;
    var mostrandoPrevia = !estado.rolando && corpos.length > 0 && corpos.every(function (d) { return d.previa; });
    if (els.previa.hidden === mostrandoPrevia) els.previa.hidden = !mostrandoPrevia;
    ctx.clearRect(0, 0, largura, altura);
    var area=areaDados(largura,altura), ax=area.x,ay=area.y,aw=area.w,ah=area.h;
    ctx.fillStyle='#101017';ctx.fillRect(0,0,largura,altura);
    if(!fundoFeltro){
      fundoFeltro=ctx.createRadialGradient(largura/2,altura*.45,10,largura/2,altura*.55,Math.max(aw,ah)*.69);
      fundoFeltro.addColorStop(0,'#2b2137');fundoFeltro.addColorStop(1,'#181321');
    }
    ctx.fillStyle='#46364b';ctx.fillRect(ax-5,ay-5,aw+10,ah+10);
    ctx.fillStyle='#1a1420';ctx.fillRect(ax-3,ay-3,aw+6,ah+6);
    ctx.fillStyle=fundoFeltro;ctx.fillRect(ax,ay,aw,ah);
    ctx.strokeStyle='#725c74';ctx.lineWidth=1;ctx.strokeRect(ax+.5,ay+.5,aw-1,ah-1);
    sinalDoFeltro(ctx,voo,agora,area);
    /* Sombra de contato fica junto da silhueta no pouso. */
    corpos.forEach(function(c){sombraNoFeltro(ctx,c,corpos.length);});
    var tempo = voo && !movimentoReduzido() ? Math.min(duracaoLancamento(voo.projetar), agora - voo.inicio) / 1000 : 0;
    if (materiais) materiais.aura(ctx, corpos, tempo);
    var usouGl = false;
    if (global.FrontiersDados3D && els.canvasGl) {
      try {
        usouGl = FrontiersDados3D.render(els.canvasGl, corpos, largura, altura, skinPorId, tempo, !!(arrasto||arranque||voo));
      } catch (e) { usouGl = false; }
    }
    if (els.canvasGl) els.canvasGl.style.display = usouGl ? '' : 'none';
    if (!usouGl) corpos.forEach(function (c) { desenharCorpo(c, agora); });
    desenharParesPercentuais(ctx,corpos,largura,altura);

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
    try{lacoFeltro(agora);}catch(_){
      avisarFalhaVisual();voo=null;estado.raf=0;
      if(aoPousarTudo){var cb=aoPousarTudo;aoPousarTudo=null;cb();}
    }
  }
  function lacoFeltro(agora) {
    if (!estado.aberto) { estado.raf = 0; return; }
    var dt = Math.min(0.033, Math.max(0.001, (agora - estado.ultimoQuadro) / 1000 || 0.016));
    estado.ultimoQuadro = agora;
    var decorrido = voo ? (agora - voo.inicio) * voo.velocidade : 0;
    var movendo = voo ? voo.projetar(decorrido, estado.corpos, largura, altura) : passoFisica(dt, agora);
    if(voo)contatosDoQuadro(voo.projetar,voo.contato,decorrido);
    if (!movendo) voo = null;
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

  var voo = null, pouso = null;
  function movimentoReduzido() {
    return ritmoDados === 'resultado' || !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function quaternionDaMesa(m){
    if(!m)return null;
    var x,y,z,w,t=m[0][0]+m[1][1]+m[2][2],s;
    if(t>0){s=2*Math.sqrt(t+1);w=s/4;x=(m[2][1]-m[1][2])/s;y=(m[0][2]-m[2][0])/s;z=(m[1][0]-m[0][1])/s;}
    else if(m[0][0]>m[1][1]&&m[0][0]>m[2][2]){s=2*Math.sqrt(1+m[0][0]-m[1][1]-m[2][2]);x=s/4;y=(m[0][1]+m[1][0])/s;z=(m[0][2]+m[2][0])/s;w=(m[2][1]-m[1][2])/s;}
    else if(m[1][1]>m[2][2]){s=2*Math.sqrt(1+m[1][1]-m[0][0]-m[2][2]);y=s/4;x=(m[0][1]+m[1][0])/s;z=(m[1][2]+m[2][1])/s;w=(m[0][2]-m[2][0])/s;}
    else{s=2*Math.sqrt(1+m[2][2]-m[0][0]-m[1][1]);z=s/4;x=(m[0][2]+m[2][0])/s;y=(m[1][2]+m[2][1])/s;w=(m[1][0]-m[0][1])/s;}
    return [x,y,z,w];
  }
  // A resposta da mão é visual e local. Nenhuma face ou valor oficial
  // aparece antes da resposta da mesa. A simulação parte da posição alcançada.
  var arranque=null;
  function mostrarArranque(lance,modo,pedido){
    if(!lance||movimentoReduzido()||!estado.aberto||!estado.corpos.length)return;
    var n=Math.min(estado.corpos.length-1,Math.max(0,Number(lance.indice)||0));
    var v=Math.hypot(lance.vx,lance.vy);
    if(!v)return;
    var lista=estado.corpos.map(function(c){
      return Object.assign({},c,{previa:true,rotulo:'·',fase:'voando',coberto:modo==='cega',alturaVisual:0});
    });
    var d=lista[n],az=areaDados(largura,altura),span=Math.min(az.w,az.h)*(.045+lance.impulso*.09);
    var a=arranque={lista:lista,corpo:d,lance:lance,sx:d.x,sy:d.y,dx:lance.vx/v*span,
      dy:lance.vy/v*span,inicio:performance.now(),raf:0,contato:{indice:0}};
    function quadro(now){
      if(arranque!==a||!estado.aberto)return;
      var t=avancarArranque(a,now);
      desenhar(now);
      if(t<1)a.raf=requestAnimationFrame(quadro);
    }
    if(pedido&&lista.length===1&&!pedido.advantage&&!pedido.exploding&&global.FrontiersDadosFisica){
      try{a.real=FrontiersDadosFisica.antecipar(pedido.clientId,lista,lance);}catch(_){}
    }
    a.raf=requestAnimationFrame(quadro);
  }
  function avancarArranque(a,agora){
    if(a.real){var ms=(agora-a.inicio)*tempoDados(1);
      var segue=a.real.semValor(ms,a.lista,largura,altura);
      contatosDoQuadro(a.real.semValor,a.contato,ms);
      return segue?0:1;}
    var t=dentro((agora-a.inicio)/138,0,1), s=1-Math.pow(1-t,2);
    var area=areaDados(largura,altura),m=Math.min(a.corpo.r+(area.scale||0)*.078,area.w/2,area.h/2);
    a.corpo.x=dentro(a.sx+a.dx*s,area.x+m,area.x+area.w-m);
    a.corpo.y=dentro(a.sy+a.dy*s,area.y+m,area.y+area.h-m);
    a.corpo.alturaVisual=Math.sin(Math.PI*t)*.11;
    return t;
  }
  function encerrarArranque(continuar){
    var a=arranque;arranque=null;
    if(!a)return null;
    cancelAnimationFrame(a.raf);
    if(!continuar||!estado.aberto)return null;
    var area=areaDados(largura,altura),d=a.corpo;
    // Continue from the last pose that was actually shown.
    return {real:a.real,inicio:a.inicio,contato:a.contato,espera:a.lista,lance:Object.assign({},a.lance,{x:(d.x-area.x)/area.w,y:(d.y-area.y)/area.h})};
  }
  function arremessar(corpos, id, lance, preparados, preRoll) {
    var cego=corpos.some(function(c){return c.coberto;});
    var espera=preparados||estado.corpos.filter(function(c){return (c.previa||lance)&&!c.amostra;}).map(function(c){
      return cego?Object.assign({},c,{coberto:true}):c;
    });
    estado.corpos = corpos;
    var jaRodando=preRoll&&preRoll.real&&preRoll.real.oficial(corpos);
    pouso = jaRodando||lancamento(String(id), corpos.length, corpos, lance);
    var animar = estado.aberto && !movimentoReduzido() && corpos.length <= 64;
    voo = animar ? { inicio: jaRodando?preRoll.inicio:performance.now(), projetar: pouso, contato:jaRodando?preRoll.contato:{indice:0}, velocidade: tempoDados(1), espera:espera } : null;
    pouso(animar ? (jaRodando?(performance.now()-preRoll.inicio)*tempoDados(1):0) : duracaoLancamento(pouso), corpos, largura, altura);
    desenhar(performance.now());
    if (animar) iniciarLaco();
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
          var par = corpos.length + 1;
          o.corpos.forEach(function (parte) {
            corpos.push({ sides: 10, rotulo: parte.rotulo, parte: parte.tipo, par: par, valor: d.value,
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
  function executarRolagem(lance) {
    var selecao = selecaoAtual();
    if (!selecao.length) { toast('Toque num dado para adicionar.'); return Promise.resolve(null); }
    return rolarInterno(selecao, {
      modifier: estado.modifier, mode: estado.mode,
      label: estado.label, advantage: estado.advantage,
      lance:lance&&Number.isFinite(lance.impulso)?lance:null
    }).catch(function () { /* toast já mostrado; clique não rejeita */ });
  }

  function repetirUltimaRolagem(lance) {
    if (estado.rolando || !estado.ultimaRolagem) return;
    var anterior = estado.ultimaRolagem;
    aplicarSelecao(anterior);
    /* Nunca elevar a visibilidade de uma repetição por troca do botão de modo. */
    estado.mode = anterior.mode;
    executarRolagem(lance);
  }

  var aguardandoRolagem=null;
  function pedirRolagem(a,pedido){
    return new Promise(function(resolve,reject){
      var controller=typeof global.AbortController==='function'?new global.AbortController():null;
      var encerrado=false, confirmada=null, prazoEvento, prazo;
      var atual=aguardandoRolagem={id:pedido.clientId,canal:function(roll){
        if(encerrado||confirmada)return;
        confirmada={roll:roll};
        prazoEvento=setTimeout(function(){concluir(null,confirmada,true);},900);
      }};
      function concluir(erro,resposta,abortar){
        if(encerrado)return;
        encerrado=true;clearTimeout(prazo);clearTimeout(prazoEvento);
        if(aguardandoRolagem===atual)aguardandoRolagem=null;
        if(abortar&&controller)controller.abort();
        if(erro)reject(erro);else resolve(resposta);
      }
      prazo=setTimeout(function(){
        if(confirmada){concluir(null,confirmada,true);return;}
        var e=new Error('A mesa demorou para confirmar a rolagem. Confira as rolagens recentes antes de tentar de novo.');
        e.semConfirmacao=true;concluir(e,null,true);
      },6500);
      Promise.resolve().then(function(){return a.api('roll',pedido,{signal:controller&&controller.signal||undefined});})
        .then(function(resposta){
          if(resposta&&((resposta.roll&&resposta.roll.id)||resposta.id)){concluir(null,resposta,false);return;}
          if(confirmada){concluir(null,confirmada,false);return;}
          // Um corpo HTTP incompleto ainda pode ser confirmado pelo evento da própria rolagem.
        }).catch(function(erro){
          if(confirmada){concluir(null,confirmada,false);return;}
          // Erro de validação/permissão é definitivo; falha de rede pode perder só a resposta.
          if(erro&&erro.status>=400&&erro.status<500)concluir(erro,null,false);
        });
    });
  }

  function rolarInterno(selecao, opts) {
    prepararSomDados();
    construir();
    minhaSkin();
    var noMapa = estado.modo === 'mapa' && !opts.lance;
    if (noMapa) { if (estado.aberto) fechar(); }
    else if (!opts.lance || !estado.aberto) abrir();
    if (estado.rolando) return Promise.reject(new Error('já há uma rolagem em andamento'));
    var a = app();
    if (!a || !a.api) {
      toast('Sem conexão com a mesa — nada foi rolado.');
      return Promise.reject(new Error('App.api indisponível'));
    }
    if (!noMapa&&(!opts.lance||!ctx||!largura)) dimensionarCanvas(!!opts.lance); // o gesto não volta ao centro enquanto espera
    estado.rolando = true;
    els.skins.hidden = true;
    arrasto = null;
    els.popup.hidden = true;
    els.aviso.hidden = true;
    els.detalhe.textContent = '';
    els.total.classList.remove('dados-total-critico');
    els.total.textContent = '…';
    atualizarBarra();

    /* D20 primeiro para prévia e compatibilidade com servidores antigos; v121
     * identifica explicitamente o grupo de d20. */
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

    recapturado=false;gestoNaFila=null;
    try{mostrarArranque(opts.lance,pedido.mode,pedido);}catch(_){encerrarArranque(false);avisarFalhaVisual();}
    return pedirRolagem(a,pedido).then(function (resposta) {
        var roll = (resposta && resposta.roll) || resposta || {};
        if (roll.id) {
          estado.ultimaRolagem = { dice: selecao, modifier: pedido.modifier, mode: pedido.mode,
            label: pedido.label, advantage: pedido.advantage, exploding: !!pedido.exploding };
        }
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
        function concluir() {
          estado.rolando = false;
          if (pedido.mode === 'cega') {
            els.total.textContent = '—';
            els.aviso.textContent = 'Rolagem cega enviada — só o mestre vê o resultado.';
            els.aviso.hidden = false;
          } else {
            els.detalhe.textContent = normalizarDadosRegistro(roll).map(function (d) {
              return 'd' + d.sides + ' [' + d.value + (d.dropped ? ' descartado' : '') + ']';
            }).join('  ·  ') + (roll.modifier ? '  ' + (roll.modifier > 0 ? '+' : '−') + Math.abs(roll.modifier) : '');
            /* Total exibido = total do servidor (= soma das faces). */
            els.total.textContent = roll.total != null ? String(roll.total)
              : String(calcularTotal(normalizarDadosRegistro(roll), roll.modifier));
            els.total.classList.toggle('dados-total-critico',
              normalizarDadosRegistro(roll).some(function (d) {
                return !d.dropped && !d.exploded && d.value === d.sides && d.sides === 20;
              }));
          }
          atualizarBarra();
          renderHistorico();
          var fila=gestoNaFila;gestoNaFila=null;
          if(fila&&!arrasto&&estado.aberto)Promise.resolve().then(function(){if(!estado.rolando)executarRolagem(fila);});
          return resposta;
        }
        if (noMapa) {
          return mostrarNoMapa(registroVisivel, selecao).then(function () {
            estado.corpos = corposDoRegistro(registroVisivel, selecao);
            pouso = lancamento(String(roll.id), estado.corpos.length, estado.corpos);
            if (largura && altura) {
              pouso(duracaoLancamento(pouso), estado.corpos, largura, altura);
              if (estado.aberto) desenhar(performance.now());
            }
            return concluir();
          });
        }
        if(recapturado){
          recapturado=false;revelar(roll);
          return concluir();
        }
        return new Promise(function (resolve,reject) {
          var limite=setTimeout(function(){
            if(aoPousarTudo!==terminarBandeja)return;
            avisarFalhaVisual();voo=null;
            if(estado.raf){cancelAnimationFrame(estado.raf);estado.raf=0;}
            aoPousarTudo=null;terminarBandeja();
          },20000);
          function terminarBandeja(){
            clearTimeout(limite);
            try{revelar(roll);}catch(_){avisarFalhaVisual();}
            try{resolve(concluir());}catch(e){reject(e);}
          }
          aoPousarTudo = terminarBandeja;
          try{
            iniciarMedicaoVisual(roll.id);
            var arranqueFeito=encerrarArranque(true);
            arremessar(corposDoRegistro(registroVisivel, selecao),roll.id,
              arranqueFeito?arranqueFeito.lance:opts.lance,arranqueFeito?arranqueFeito.espera:null,arranqueFeito);
            /* Reduced-motion / sem movimento: pousa na hora. */
            if (!estado.corpos.some(function (c) { return c.fase !== 'pousado'; })) {
              aoPousarTudo=null;terminarBandeja();
            }
          }catch(_){
            avisarFalhaVisual();voo=null;aoPousarTudo=null;terminarBandeja();
          }
        });
      })
      .catch(function (erro) {
        encerrarArranque(false);
        estado.rolando = false;
        els.total.textContent = '—';
        try{if(estado.aberto&&!arrasto)mostrarPrevia();}catch(_){avisarFalhaVisual();}
        atualizarBarra();
        toast(erro&&erro.semConfirmacao?erro.message:'Não rolou: '+(erro&&erro.message?erro.message:'erro de conexão')+'.');
        throw erro;
      });
  }

  var focoAntesDaBandeja = null;
  function abrir() {
    if (!estado.aberto) focoAntesDaBandeja = document.activeElement;
    construir();
    minhaSkin();
    marcarSkinAtual();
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
    gestoNaFila=null;
    encerrarArranque(false);
    estado.aberto = false;
    els.fundo.hidden = true;
    els.popup.hidden = true;
    els.skins.hidden = true;
    document.body.classList.remove('dados-aberto');
    var foco = focoAntesDaBandeja;
    focoAntesDaBandeja = null;
    if (foco && foco.isConnected && foco.getClientRects().length) foco.focus({preventScroll:true});
    if (estado.raf) { cancelAnimationFrame(estado.raf); estado.raf = 0; }
    if (voo) voo.projetar(duracaoLancamento(voo.projetar), estado.corpos, largura, altura);
    voo = arrasto = null;
    if(els.canvas)els.canvas.dataset.segurando='0';
    /* Fechar no meio do voo não cancela a rolagem oficial já pedida:
     * ao reabrir, os dados aparecem pousados no valor do servidor. */
    estado.corpos.forEach(function (c) {
      if (c.fase !== 'pousado') { c.fase = 'pousado'; c.angulo = 0; c.rotX = 0; c.rotY = 0; c.vx = c.vy = c.va = c.vrx = c.vry = 0; c.alturaVisual = 0; }
    });
    if (aoPousarTudo) { var cb = aoPousarTudo; aoPousarTudo = null; cb(); }
  }

  /* ===== Modo mapa: dado grande rolando SOBRE a cena, p/ todos =====
   * Mesmo corpo 3D e mesma regra: face de cima = resultado oficial.
   * Rolagens recebidas começam compactas; ampliar é local.
   * Evento já vem filtrado do servidor (reservada/cega não vazam). */
  var vistos = new Map(), mapaEls, atual;
  var filaMapa = [], pendentesMapa = new Map();
  function garantirOverlayMapa() {
    if (mapaEls) return mapaEls;
    var wrap = el('div', 'dados-mapa-overlay');
    var canvas = el('canvas', 'dados-mapa-canvas');
    var gl = el('canvas', 'dados-mapa-canvas');
    var registro = el('button', 'dados-mapa-registro');
    registro.type = 'button';
    registro.setAttribute('aria-live', 'polite');
    var nome = el('span'), total = el('strong'), acao = el('span');
    registro.append(nome, total, acao);
    wrap.append(canvas, gl, registro);
    document.body.appendChild(wrap);
    if (typeof ResizeObserver === 'function') {
      var dock = new ResizeObserver(function () {
        if (atual && atual.fim) atual.desenhar(performance.now());
      });
      ['trilha-panel','trilha-toggle','main-nav','stage'].forEach(function(id) {
        var e = document.getElementById(id); if (e) dock.observe(e);
      });
    }
    registro.addEventListener('click', function () {
      if (!atual) return;
      if (!atual.remoto) { esconderMapa(); avancarMapa(); return; }
      atual.mini = !atual.mini;
      atual.desenhar(performance.now());
      // A ação explícita dá tempo para ler; redimensionamento não adia a fila.
      if (atual && atual.fim && !filaMapa.length) agendarFimMapa(atual, 4200);
    });
    window.addEventListener('resize', function () {
      if (atual && atual.fim) atual.desenhar(performance.now());
    });
    mapaEls = { wrap:wrap, canvas:canvas, gl:gl, registro:registro, nome:nome, total:total, acao:acao };
    return mapaEls;
  }
  function esconderMapa() {
    if (!atual) return;
    var velho = atual;
    atual = null;
    cancelAnimationFrame(velho.raf);
    clearTimeout(velho.timer);
    mapaEls.wrap.hidden = true;
    document.body.classList.remove('dados-sobre-mapa');
    velho.terminar();
  }
  function agendarFimMapa(cena, atraso) {
    clearTimeout(cena.timer);
    cena.timer = setTimeout(function () {
      if (atual === cena) { esconderMapa(); avancarMapa(); }
    }, atraso);
  }
  function avancarMapa() {
    if (!filaMapa.length || atual) return;
    var proximo = filaMapa.shift();
    pendentesMapa.delete(proximo.roll.id);
    tocarNoMapa(proximo.roll, proximo.selecao, proximo.remoto).then(proximo.resolve, proximo.resolve);
  }
  function mostrarNoMapa(roll, selecaoPedida, remoto) {
    if (!roll || !roll.id) return Promise.resolve();
    if (vistos.has(roll.id)) return vistos.get(roll.id);
    if (pendentesMapa.has(roll.id)) return pendentesMapa.get(roll.id);
    if (!atual || (atual.fim && !filaMapa.length)) return tocarNoMapa(roll, selecaoPedida, remoto);
    // Keep the visible roll intact; history can still carry overflow.
    if (filaMapa.length >= 4) { revelar(roll); return Promise.resolve(); }
    var resolver;
    var promessa = new Promise(function (resolve) { resolver = resolve; });
    pendentesMapa.set(roll.id, promessa);
    marcarAnimando(roll);
    filaMapa.push({roll:roll,selecao:selecaoPedida,remoto:remoto,resolve:resolver});
    return promessa;
  }
  function tocarNoMapa(roll, selecaoPedida, remoto) {
    if (!roll || !roll.id) return Promise.resolve();
    if (vistos.has(roll.id)) return vistos.get(roll.id);
    var corpos = corposDoRegistro(roll, selecaoPedida || []);
    if (!corpos.length) return Promise.resolve();
    var item = formatarHistorico(roll);
    esconderMapa();
    var ov = garantirOverlayMapa();
    var projetar = lancamento(String(roll.id), corpos.length, corpos);
    var inicio = performance.now(), reduzir = movimentoReduzido(), velocidade = tempoDados(1), resolver, contato={indice:0};
    var pronto = new Promise(function (resolve) { resolver = resolve; });
    vistos.set(roll.id, pronto);
    if (vistos.size > 128) vistos.delete(vistos.keys().next().value);
    var cena = atual = { remoto:remoto, mini:!!remoto,
      desenhar:quadro, terminar:terminar, fim:false };
    marcarAnimando(roll);
    ov.wrap.hidden = false;
    document.body.classList.add('dados-sobre-mapa');
    ov.nome.textContent = [item.from, item.formula].filter(Boolean).join(' · ');
    ov.total.textContent = '…';
    function terminar() {
      if (cena.fim) return;
      cena.fim = true;
      ov.total.textContent = item.totalTexto;
      revelar(roll);
      resolver();
    }
    function quadro(agora) {
      if(atual!==cena)return;
      try { desenharQuadro(agora); } catch (_) {
        avisarFalhaVisual();
        if (!cena.fim) { terminar(); agendarFimMapa(cena, 2200); }
      }
    }
    function desenharQuadro(agora) {
      if (atual !== cena) return;
      cancelAnimationFrame(cena.raf);
      var mini = cena.mini;
      ov.wrap.classList.toggle('dados-mini', !!mini);
      var action = window.FrontiersIdioma.t(remoto ? (mini ? 'Ampliar ↗' : 'Reduzir ↙') : 'Fechar ×');
      if (ov.acao.textContent !== action) ov.acao.textContent = action;
      if (remoto) ov.registro.setAttribute('aria-expanded', mini ? 'false' : 'true');
      else ov.registro.removeAttribute('aria-expanded');
      var stage = document.getElementById('stage');
      var area = stage && stage.getBoundingClientRect();
      var w = area && area.width || innerWidth, h = area && area.height || innerHeight;
      var ax = area ? area.left : 0, ay = area ? area.top : 0;
      function rect(id) {
        var node = document.getElementById(id);
        return node && node.getClientRects().length ? node.getBoundingClientRect() : null;
      }
      var panel = rect('trilha-panel'), toggle = rect('trilha-toggle'), nav = rect('main-nav');
      var tableTop = rect('table-top');
      var topSpace = Math.max(10, tableTop ? tableTop.bottom - ay + 10 : 10);
      var lowerEdge = Math.min(h - 10, nav ? nav.top - ay - 9 : h - 10,
        toggle ? toggle.top - ay - 9 : h - 10);
      var W = mini ? Math.max(1, Math.min(310, w - 20)) : w;
      var H = mini ? Math.min(200, h * .52) : h;
      var x = mini ? w-W-10 : 0, y = mini ? Math.max(topSpace,lowerEdge-H) : 0;
      if (mini && panel) {
        // On desktop use the lane beside the player. On narrow screens
        // use the free space above it. Never close, pause, or cover music.
        if (panel.left - ax >= W + 22) x = panel.left - ax - W - 12;
        else {
          var limit = panel.top - ay - 10;
          H = Math.max(1,Math.min(H,limit - topSpace));
          y = Math.max(topSpace, limit - H);
        }
      }
      if (mini) H = Math.max(1, Math.min(H, h-y-5));
      var topResult = !mini && !!panel && panel.left < ax+w/2+Math.min(195,w*.45) &&
        panel.right > ax+w/2-Math.min(195,w*.45) && panel.top < ay+lowerEdge;
      ov.wrap.classList.toggle('dados-reg-top',topResult);
      ov.wrap.style.setProperty('--dados-reg-top',topSpace+'px');
      ov.wrap.style.setProperty('--dados-reg-bottom',Math.max(12,h-lowerEdge)+'px');
      Object.assign(ov.wrap.style, {left:(ax+x)+'px',top:(ay+y)+'px',width:W+'px',height:H+'px'});
      H = Math.max(1,H - (mini ? 48 : 68));
      var movendo = projetar(reduzir ? duracaoLancamento(projetar) : (agora-inicio)*velocidade, corpos, W, H);
      if(!reduzir)contatosDoQuadro(projetar,contato,(agora-inicio)*velocidade);
      var ratio = Math.min(window.devicePixelRatio || 1, 2);
      var cv = ov.canvas;
      cv.style.height = ov.gl.style.height = H+'px';
      if (cv.width !== Math.round(W*ratio)) cv.width = Math.round(W*ratio);
      if (cv.height !== Math.round(H*ratio)) cv.height = Math.round(H*ratio);
      var local = cv.getContext('2d');
      local.setTransform(ratio,0,0,ratio,0,0);
      local.clearRect(0,0,W,H);
      corpos.forEach(function(c){sombraNoFeltro(local,c,corpos.length);});
      var tempo = reduzir || !movendo ? 0 : Math.min(duracaoLancamento(projetar), agora - inicio) / 1000;
      if (materiais) materiais.aura(local, corpos, tempo);
      var glOk = false;
      try {
        glOk = global.FrontiersDados3D && global.FrontiersDados3D.render(ov.gl, corpos, W, H, skinPorId, tempo, movendo);
      }
      catch (e) { glOk = false; }
      ov.gl.style.display = glOk ? '' : 'none';
      if (!glOk) {
        var anterior = ctx;
        try { ctx = local; corpos.forEach(function (c) { desenharCorpo(c, agora); }); }
        finally { ctx = anterior; }
      }
      desenharParesPercentuais(local,corpos,W,H);
      if (movendo) cena.raf = requestAnimationFrame(quadro);
      else if (!cena.fim) {
        terminar();
        agendarFimMapa(cena, filaMapa.length ? 550 : 4200);
      }
    }
    iniciarMedicaoVisual(roll.id);
    quadro(inicio);
    return pronto;
  }

  // O evento da própria rolagem confirma também se a resposta HTTP se perder.
  function receber(roll,requestId) {
    if (!roll || !roll.id || vistos.has(roll.id)) return;
    var proprio = app() && app().memberId && roll.authorId === app().memberId();
    if(proprio&&aguardandoRolagem&&requestId===aguardandoRolagem.id)aguardandoRolagem.canal(roll);
    if (proprio && estado.rolando) {
      marcarAnimando(roll);
      // Se a resposta HTTP se perder após o evento, o histórico ainda precisa liberar o total.
      setTimeout(function () { if (animandoIds[roll.id]) revelar(roll); }, 10000);
      return;
    }
    if (!Array.isArray(roll.dice) || roll.total == null ||
        roll.dice.some(function (g) { return !ehLadoValido(g.sides); })) return;
    if (!proprio || roll.displayMode === 'mapa') mostrarNoMapa(roll, [], !proprio);
  }

  /* API pública.
   * rolar([{sides:20,count:1}], {modifier, mode, label, advantage})
   * rolar([20,6], {...}) · rolar('2d6+3', {...}) — abre a bandeja,
   * pede a rolagem oficial e anima pousando no valor do servidor.
   * Resolve com a resposta do servidor; rejeita se não rolou. */
  function rolar(dice, opts) {
    if (estado.rolando) return Promise.reject(new Error('Rolagem em andamento.'));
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
    if (estado.advantage && !estado.selecao[20]) {
      if (totalSelecionado() >= MAX_DADOS) {
        estado.advantage = null;
        return Promise.reject(new Error('Sem espaço para o d20 da vantagem.'));
      }
      estado.selecao[20] = 1;
    }
    return rolarInterno(selecaoAtual(), {
      modifier: estado.modifier, mode: estado.mode,
      label: estado.label, advantage: estado.advantage
    });
  }

  document.addEventListener('frontiers:audio-enable', prepararSomDados);
  document.addEventListener('keydown', function (ev) {
    if (ev.defaultPrevented || ev.repeat || ev.ctrlKey || ev.altKey || ev.metaKey || ev.shiftKey ||
        ev.isComposing || String(ev.key).toLowerCase() !== 'r' || estado.aberto || estado.rolando) return;
    var t = ev.target, mesa = document.getElementById('table');
    if (!mesa || mesa.hidden || !app() || !app().state() ||
        (t && (t.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(t.tagName))) ||
        document.querySelector('dialog[open], [aria-modal="true"]:not([hidden]):not(.dados-bandeja)')) return;
    ev.preventDefault();
    abrir();
    els.campo.focus({ preventScroll:true });
  });

  global.Dados = { receber: receber, abrir: abrir, rolar: rolar, mostrarNoMapa: mostrarNoMapa,
    isAnimating: function (id) { return !!animandoIds[id]; } };
})(typeof window !== 'undefined' ? window : globalThis);
