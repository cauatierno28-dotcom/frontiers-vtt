/* Frontiers VTT — Ficha + Magias + Gerador de personagem.
   Ficha é do PERSONAGEM (state.sheets[memberId]), ligada ao token por sheetId.
   Sem sistema imposto: modelo em branco é o principal; nada de conteúdo oficial.
   Lógica pura em FichaLogica (testável sem DOM); UI só roda se houver document. */
'use strict';

/* ============================ LÓGICA PURA ============================ */
const FichaLogica = (() => {
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const num = (v, padrao) => { const n = Number(v); return Number.isFinite(n) ? n : padrao; };
  let seq = 0;
  const uid = (p) => (p || 'id') + '-' + Date.now().toString(36) + '-' + (++seq).toString(36) +
    Math.random().toString(36).slice(2, 7);
  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const clone = (o) => JSON.parse(JSON.stringify(o == null ? null : o));

  const DADOS = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20'];
  const TIPOS_BLOCO = ['barra', 'atributo', 'contador', 'texto', 'magia'];
  const SIMBOLOS = ['♥', '✦', '◆', '☾', '⚔', '🛡', '✿', '⚡', '●', '★'];

  function criarBloco(tipo, parcial) {
    const base = { id: uid('bloco'), tipo };
    const padroes = {
      barra:    { simbolo: '♥', nome: 'Vida', cor: '#c0392b', valor: 10, max: 10 },
      atributo: { nome: 'Atributo', dado: 'd20', bonus: 0 },
      contador: { simbolo: '◆', nome: 'Contador', valor: 0 },
      texto:    { titulo: 'Anotação', texto: '' },
      magia:    { nome: 'Nova magia', kind: 'magia', descricao: '', custo: 1,
                  resourceBlockId: null, alcance: '', area: '', duracao: '',
                  roll: null, favorito: false },
    };
    return Object.assign(base, clone(padroes[tipo] || {}), parcial || {}, { tipo });
  }

  function validarBloco(b) {
    const erros = [];
    if (!b || typeof b !== 'object') return { ok: false, erros: ['bloco inválido'] };
    if (!TIPOS_BLOCO.includes(b.tipo)) erros.push('tipo desconhecido: ' + b.tipo);
    if (b.tipo === 'barra') {
      if (!String(b.nome || '').trim()) erros.push('barra sem nome');
      if (!(num(b.max, 0) > 0)) erros.push('barra com máximo inválido');
      if (!Number.isFinite(Number(b.valor))) erros.push('barra com valor inválido');
    }
    if (b.tipo === 'atributo') {
      if (!String(b.nome || '').trim()) erros.push('atributo sem nome');
      if (!DADOS.includes(b.dado)) erros.push('dado inválido: ' + b.dado);
      if (!Number.isFinite(Number(b.bonus))) erros.push('bônus inválido');
    }
    if (b.tipo === 'contador' && !Number.isFinite(Number(b.valor))) erros.push('contador inválido');
    if (b.tipo === 'magia') {
      if (!String(b.nome || '').trim()) erros.push('magia sem nome');
      if (!(num(b.custo, -1) >= 0)) erros.push('custo inválido');
      if (b.roll && !/^\d+d\d+$/.test(String(b.roll.dice || ''))) erros.push('rolagem inválida (ex.: 2d6)');
    }
    return { ok: erros.length === 0, erros };
  }

  function normalizarBloco(b) {
    if (!b || !TIPOS_BLOCO.includes(b.tipo)) return null;
    const n = criarBloco(b.tipo, clone(b));
    n.id = String(b.id || n.id);
    if (n.tipo === 'barra') {
      n.max = Math.max(1, Math.round(num(n.max, 10)));
      n.valor = clamp(Math.round(num(n.valor, n.max)), 0, n.max);
      n.nome = String(n.nome || 'Barra').slice(0, 60);
      n.simbolo = String(n.simbolo || '♥').slice(0, 4);
      if (!/^#[0-9a-f]{6}$/i.test(n.cor || '')) n.cor = '#c0392b';
    }
    if (n.tipo === 'atributo') {
      n.nome = String(n.nome || 'Atributo').slice(0, 60);
      if (!DADOS.includes(n.dado)) n.dado = 'd20';
      n.bonus = clamp(Math.round(num(n.bonus, 0)), -99, 99);
    }
    if (n.tipo === 'contador') {
      n.nome = String(n.nome || 'Contador').slice(0, 60);
      n.simbolo = String(n.simbolo || '◆').slice(0, 4);
      n.valor = clamp(Math.round(num(n.valor, 0)), -9999, 9999);
    }
    if (n.tipo === 'texto') {
      n.titulo = String(n.titulo || '').slice(0, 80);
      n.texto = String(n.texto || '').slice(0, 4000);
    }
    if (n.tipo === 'magia') {
      n.nome = String(n.nome || 'Magia').slice(0, 80);
      n.kind = n.kind === 'habilidade' ? 'habilidade' : 'magia';
      n.descricao = String(n.descricao || '').slice(0, 2000);
      n.custo = clamp(Math.round(num(n.custo, 0)), 0, 9999);
      n.resourceBlockId = n.resourceBlockId ? String(n.resourceBlockId) : null;
      n.alcance = String(n.alcance || '').slice(0, 60);
      n.area = String(n.area || '').slice(0, 60);
      n.duracao = String(n.duracao || '').slice(0, 60);
      n.favorito = !!n.favorito;
      if (n.roll) {
        n.roll = {
          dice: /^\d+d\d+$/.test(String(n.roll.dice || '')) ? String(n.roll.dice) : '1d20',
          modifier: clamp(Math.round(num(n.roll.modifier, 0)), -99, 99),
          mode: ['normal', 'vantagem', 'desvantagem'].includes(n.roll.mode) ? n.roll.mode : 'normal',
        };
      } else n.roll = null;
    }
    return n;
  }

  function fichaEmBranco(memberId, nome) {
    return { id: memberId || null, nome: nome || 'Meu personagem',
             retrato: { tipo: 'nenhum', imagem: '', config: null }, blocos: [] };
  }

  /* Modelos genéricos simples — sem conteúdo de sistema oficial. */
  function modelos() {
    const simples = () => {
      const vida = criarBloco('barra', { simbolo: '♥', nome: 'Vida', cor: '#c0392b', valor: 10, max: 10 });
      const energia = criarBloco('barra', { simbolo: '✦', nome: 'Energia', cor: '#7d5ba6', valor: 5, max: 5 });
      return [vida, energia,
        criarBloco('atributo', { nome: 'Força', dado: 'd20', bonus: 0 }),
        criarBloco('atributo', { nome: 'Agilidade', dado: 'd20', bonus: 0 }),
        criarBloco('atributo', { nome: 'Mente', dado: 'd20', bonus: 0 }),
        criarBloco('contador', { simbolo: '◆', nome: 'Itens', valor: 0 }),
        criarBloco('magia', { nome: 'Habilidade especial', kind: 'habilidade', custo: 1,
          resourceBlockId: energia.id, descricao: 'Descreva o que ela faz.' }),
        criarBloco('texto', { titulo: 'Sobre o personagem', texto: '' })];
    };
    const criatura = () => [
      criarBloco('barra', { simbolo: '♥', nome: 'Vida', cor: '#c0392b', valor: 8, max: 8 }),
      criarBloco('atributo', { nome: 'Ataque', dado: 'd20', bonus: 0 }),
      criarBloco('atributo', { nome: 'Defesa', dado: 'd20', bonus: 0 }),
      criarBloco('contador', { simbolo: '⚡', nome: 'Ações', valor: 1 }),
      criarBloco('texto', { titulo: 'Notas', texto: '' })];
    return [
      { id: 'branco', nome: 'Em branco', descricao: 'Você monta tudo com o botão +.', blocos: () => [] },
      { id: 'personagem', nome: 'Personagem simples', descricao: 'Vida, energia, 3 atributos e uma habilidade.', blocos: simples },
      { id: 'criatura', nome: 'Criatura simples', descricao: 'Vida, ataque, defesa e notas.', blocos: criatura },
    ];
  }

  function normalizarFicha(ficha, memberId) {
    const f = (ficha && typeof ficha === 'object') ? clone(ficha) : {};
    let brutos = Array.isArray(f.blocos) ? f.blocos : [];
    if (!brutos.length && Array.isArray(f.blocks)) {
      const tipos = { bar: 'barra', attribute: 'atributo', counter: 'contador', text: 'texto', spell: 'magia' };
      brutos = f.blocks.map((b) => Object.assign({}, b, {
        tipo: b.tipo || tipos[b.type] || b.type,
        nome: b.nome || b.name, valor: b.valor != null ? b.valor : b.value,
        max: b.max != null ? b.max : b.maximum }));
    }
    const blocos = brutos.map(normalizarBloco).filter(Boolean);
    if (Array.isArray(f.blocks)) { // servidor debita magia em blocks[].value: esse valor manda
      const valores = {};
      f.blocks.forEach((b) => { if (b && b.id && Number.isFinite(Number(b.value))) valores[b.id] = Number(b.value); });
      blocos.forEach((b) => {
        if ((b.tipo === 'barra' || b.tipo === 'contador') && b.id in valores) {
          b.valor = b.tipo === 'barra' ? clamp(valores[b.id], 0, b.max) : valores[b.id];
        }
      });
    }
    const ids = new Set(blocos.map((b) => b.id));
    blocos.forEach((b) => { // magia apontando p/ recurso removido vira sem custo ligado
      if (b.tipo === 'magia' && b.resourceBlockId && !ids.has(b.resourceBlockId)) b.resourceBlockId = null;
    });
    const r = (f.retrato && typeof f.retrato === 'object') ? f.retrato : {};
    return {
      id: memberId || f.id || null,
      nome: String(f.nome || 'Meu personagem').slice(0, 80),
      retrato: {
        tipo: ['gerador', 'foto'].includes(r.tipo) ? r.tipo : 'nenhum',
        imagem: typeof r.imagem === 'string' ? r.imagem : '',
        config: r.config ? normalizarConfig(r.config) : null,
      },
      blocos,
    };
  }

  const serializarFicha = (ficha) => JSON.stringify(normalizarFicha(ficha, ficha && ficha.id));
  function desserializarFicha(json, memberId) {
    try { return normalizarFicha(typeof json === 'string' ? JSON.parse(json) : json, memberId); }
    catch (e) { return fichaEmBranco(memberId); }
  }

  function moverBloco(blocos, de, para) {
    const lista = (blocos || []).slice();
    if (de < 0 || de >= lista.length) return lista;
    const destino = clamp(para, 0, lista.length - 1);
    const [item] = lista.splice(de, 1);
    lista.splice(destino, 0, item);
    return lista;
  }

  /* ---- Magias: custo/recurso (servidor é a autoridade; isto é pré-checagem) ---- */
  function recursoDaMagia(ficha, magia) {
    if (!magia || !magia.resourceBlockId) return null;
    return (ficha.blocos || []).find((b) =>
      b.id === magia.resourceBlockId && (b.tipo === 'barra' || b.tipo === 'contador')) || null;
  }
  function podeUsarMagia(ficha, magia) {
    const custo = Math.max(0, Math.round(num(magia && magia.custo, 0)));
    if (!magia || custo === 0) return { ok: true, custo, saldo: null, falta: 0, recurso: null };
    const recurso = recursoDaMagia(ficha, magia);
    if (!recurso) return { ok: false, custo, saldo: 0, falta: custo, recurso: null,
      motivo: 'Esta magia cobra custo, mas não está ligada a nenhuma barra/contador da ficha.' };
    const saldo = num(recurso.valor, 0);
    return { ok: saldo >= custo, custo, saldo, falta: Math.max(0, custo - saldo), recurso,
      motivo: saldo >= custo ? '' :
        'Saldo insuficiente: ' + magia.nome + ' custa ' + custo + ' de ' + recurso.nome +
        ' e você tem ' + saldo + '.' };
  }
  /* Retorna NOVA ficha com custo aplicado (não muta a original). Uso: teste/prévia. */
  function gastarRecurso(ficha, magia) {
    const checagem = podeUsarMagia(ficha, magia);
    if (!checagem.ok) return { ok: false, motivo: checagem.motivo, ficha: normalizarFicha(ficha, ficha.id) };
    const nova = normalizarFicha(ficha, ficha.id);
    if (checagem.recurso) {
      const alvo = nova.blocos.find((b) => b.id === checagem.recurso.id);
      if (alvo) alvo.valor = Math.max(0, alvo.valor - checagem.custo);
    }
    return { ok: true, ficha: nova };
  }

  /* ================= GERADOR DE PERSONAGEM (SVG por camadas) ================= */
  const cor = (id, nome, hex) => ({ id, nome, hex });
  const PALETAS = {
    pele: [cor('p1', 'Bem clara', '#ffe0bd'), cor('p2', 'Clara', '#f1c27d'), cor('p3', 'Morena clara', '#e0ac69'),
      cor('p4', 'Morena', '#c68642'), cor('p5', 'Escura', '#8d5524'), cor('p6', 'Bem escura', '#5c3a21'),
      cor('verde', 'Verde fantasia', '#8fbf6f'), cor('azul', 'Azul fantasia', '#7fa8d9'),
      cor('roxo', 'Roxo fantasia', '#9b7ec8'), cor('cinza', 'Cinza fantasia', '#a8a8b0'),
      cor('gosma', 'Gosma roxa escura', '#2e1a47')],
    cabelo: [cor('preto', 'Preto', '#23202a'), cor('castanho', 'Castanho', '#5a3a22'), cor('loiro', 'Loiro', '#e8c96a'),
      cor('ruivo', 'Ruivo', '#c65a2e'), cor('branco', 'Branco', '#f2f0ea'), cor('cinza', 'Cinza', '#9a9aa5'),
      cor('azul', 'Azul', '#3a6fd8'), cor('roxo', 'Roxo', '#7d4fc9'), cor('rosa', 'Rosa', '#e87fb0'),
      cor('verde', 'Verde', '#3f9e5f'), cor('vermelho', 'Vermelho', '#c0392b')],
    roupa: [cor('floresta', 'Verde floresta', '#2f5d3a'), cor('cobre', 'Cobre', '#b87333'), cor('roxo', 'Roxo', '#5b3a8e'),
      cor('azul', 'Azul', '#2e4a7a'), cor('vermelho', 'Vermelho', '#9e2b25'), cor('preto', 'Preto', '#2a2a33'),
      cor('branco', 'Branco', '#ece7da'), cor('amarelo', 'Amarelo', '#d9a441'), cor('rosa', 'Rosa', '#c96f9b'),
      cor('cinza', 'Cinza', '#6b6f78'), cor('marrom', 'Marrom', '#6e4a2f')],
  };
  const op = (id, nome) => ({ id, nome });
  const OPCOES = {
    especie: [op('humano', 'Humano'), op('gosma', 'Gosma')],
    pele: PALETAS.pele, cabeloCor: PALETAS.cabelo, roupaCor: PALETAS.roupa, capaCor: PALETAS.roupa,
    corpo: [op('magro', 'Magro'), op('normal', 'Normal'), op('forte', 'Forte'), op('baixo', 'Baixo')],
    cabelo: [op('curto', 'Curto'), op('longo', 'Longo'), op('espetado', 'Espetado'), op('moicano', 'Moicano'),
      op('coque', 'Coque'), op('tranca', 'Trança'), op('franja', 'Franja'), op('careca', 'Careca')],
    roupa: [op('tunica', 'Túnica'), op('armadura', 'Armadura'), op('manto', 'Manto de mago'),
      op('explorador', 'Explorador'), op('nobre', 'Nobre'), op('tunica-longa', 'Túnica longa')],
    cabeca: [op('nenhum', 'Nada'), op('chapeu-mago', 'Chapéu de mago'), op('capuz', 'Capuz'), op('coroa', 'Coroa'),
      op('chifres', 'Chifres'), op('orelhas-elfo', 'Orelhas de elfo'), op('orelhas-gato', 'Orelhas de gato'),
      op('bandana', 'Bandana')],
    capa: [op('nenhuma', 'Sem capa')].concat(PALETAS.roupa),
    arma: [op('nenhuma', 'Sem arma'), op('espada', 'Espada'), op('cajado', 'Cajado'), op('arco', 'Arco'),
      op('machado', 'Machado'), op('adaga', 'Adaga'), op('varinha', 'Varinha')],
    mao2: [op('nenhum', 'Mão livre'), op('escudo', 'Escudo'), op('livro', 'Livro'), op('tocha', 'Tocha')],
    oculos: [op('nenhum', 'Sem óculos'), op('redondos', 'Redondos'), op('escuros', 'Escuros'),
      op('monoculo', 'Monóculo'), op('tapa-olho', 'Tapa-olho')],
    extras: [op('barba', 'Barba'), op('sardas', 'Sardas'), op('cicatriz', 'Cicatriz'),
      op('brinco', 'Brinco'), op('cachecol', 'Cachecol'), op('bochechas', 'Bochechas rosadas')],
    expressao: [op('neutro', 'Neutro'), op('feliz', 'Feliz'), op('bravo', 'Bravo'),
      op('surpreso', 'Surpreso'), op('triste', 'Triste'), op('piscando', 'Piscando')],
    pose: [op('parado', 'Parado'), op('acenando', 'Acenando'), op('batalha', 'Pronto p/ batalha'),
      op('meditando', 'Meditando')],
    fundo: [op('transparente', 'Transparente'), op('circulo', 'Círculo'), op('floresta', 'Floresta'),
      op('noite', 'Noite'), op('por-do-sol', 'Pôr do sol'), op('masmorra', 'Masmorra')],
  };
  const CONFIG_PADRAO = { especie: 'humano', pele: 'p2', corpo: 'normal', cabelo: 'curto',
    cabeloCor: 'castanho', roupa: 'tunica', roupaCor: 'floresta', cabeca: 'nenhum', capa: 'nenhuma',
    arma: 'nenhuma', mao2: 'nenhum', oculos: 'nenhum', extras: [], expressao: 'neutro',
    pose: 'parado', fundo: 'transparente' };

  function normalizarConfig(cfg) {
    const c = Object.assign({}, CONFIG_PADRAO, (cfg && typeof cfg === 'object') ? cfg : {});
    Object.keys(OPCOES).forEach((k) => {
      if (k === 'extras') {
        c.extras = (Array.isArray(c.extras) ? c.extras : [])
          .filter((e) => OPCOES.extras.some((o) => o.id === e));
      } else if (!OPCOES[k].some((o) => o.id === c[k])) c[k] = CONFIG_PADRAO[k];
    });
    return c;
  }
  const hexDe = (paleta, id) => (paleta.find((c) => c.id === id) || paleta[0]).hex;
  const escurecer = (hex, f) => {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.round(((n >> 16) & 255) * f), g = Math.round(((n >> 8) & 255) * f),
      b = Math.round((n & 255) * f);
    return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
  };

  const PRESETS = [
    { id: 'ryn', nome: 'Ryn', config: { especie: 'gosma', pele: 'gosma', expressao: 'neutro',
      cabeca: 'nenhum', fundo: 'transparente', extras: [], oculos: 'nenhum', arma: 'nenhuma', mao2: 'nenhum' } },
    { id: 'maga', nome: 'Maga da floresta', config: { especie: 'humano', pele: 'p2', cabelo: 'longo',
      cabeloCor: 'roxo', roupa: 'manto', roupaCor: 'roxo', cabeca: 'chapeu-mago', capa: 'preto',
      arma: 'cajado', mao2: 'livro', expressao: 'feliz' } },
    { id: 'guerreiro', nome: 'Guerreiro', config: { especie: 'humano', pele: 'p4', corpo: 'forte',
      cabelo: 'curto', cabeloCor: 'preto', roupa: 'armadura', roupaCor: 'cinza', arma: 'espada',
      mao2: 'escudo', pose: 'batalha', expressao: 'bravo', extras: ['cicatriz'] } },
    { id: 'exploradora', nome: 'Exploradora', config: { especie: 'humano', pele: 'p3', cabelo: 'tranca',
      cabeloCor: 'ruivo', roupa: 'explorador', roupaCor: 'floresta', arma: 'arco', mao2: 'tocha',
      extras: ['sardas'], expressao: 'feliz', pose: 'acenando' } },
    { id: 'rainha', nome: 'Rainha', config: { especie: 'humano', pele: 'p5', cabelo: 'coque',
      cabeloCor: 'preto', roupa: 'nobre', roupaCor: 'vermelho', cabeca: 'coroa', capa: 'vermelho',
      extras: ['brinco'], expressao: 'neutro' } },
    { id: 'capuz', nome: 'Capuz misterioso', config: { especie: 'humano', pele: 'p1', cabelo: 'franja',
      cabeloCor: 'azul', roupa: 'tunica', roupaCor: 'preto', cabeca: 'capuz', arma: 'adaga',
      oculos: 'escuros', expressao: 'neutro' } },
  ];

  function configAleatoria(rng) {
    const r = typeof rng === 'function' ? rng : Math.random;
    const sorteia = (lista) => lista[Math.floor(r() * lista.length) % lista.length].id;
    const cfg = { especie: r() < 0.12 ? 'gosma' : 'humano' };
    ['pele', 'corpo', 'cabelo', 'cabeloCor', 'roupa', 'roupaCor', 'cabeca', 'capa', 'arma',
     'mao2', 'oculos', 'expressao', 'pose'].forEach((k) => { cfg[k] = sorteia(OPCOES[k]); });
    if (cfg.especie === 'gosma') cfg.pele = sorteia(PALETAS.pele.slice(6));
    cfg.extras = OPCOES.extras.filter(() => r() < 0.18).map((e) => e.id);
    cfg.fundo = 'transparente';
    return normalizarConfig(cfg);
  }

  /* --- Desenho SVG em camadas (arte própria, viewBox 200x260) --- */
  function svgFundo(fundo) {
    if (fundo === 'circulo') return '<circle cx="100" cy="128" r="96" fill="#24382a"/>' +
      '<circle cx="100" cy="128" r="96" fill="none" stroke="#b87333" stroke-width="5"/>';
    if (fundo === 'floresta') return '<rect width="200" height="260" fill="#bfe3c8"/>' +
      '<rect y="205" width="200" height="55" fill="#4a7a52"/>' +
      '<path d="M18 210 L42 110 L66 210 Z" fill="#2f5d3a"/><path d="M134 210 L158 96 L182 210 Z" fill="#356847"/>' +
      '<circle cx="168" cy="36" r="16" fill="#f6d67c"/>';
    if (fundo === 'noite') return '<rect width="200" height="260" fill="#1b1e3a"/>' +
      '<circle cx="162" cy="42" r="17" fill="#f2ead2"/><circle cx="154" cy="36" r="14" fill="#1b1e3a"/>' +
      [[30, 40], [60, 22], [95, 34], [128, 18], [44, 78], [176, 92]].map((p) =>
        '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="2.2" fill="#fff"/>').join('') +
      '<rect y="218" width="200" height="42" fill="#23264a"/>';
    if (fundo === 'por-do-sol') return '<rect width="200" height="260" fill="#f2a65a"/>' +
      '<rect y="120" width="200" height="140" fill="#d96f4e"/><circle cx="100" cy="128" r="34" fill="#fbe3a1"/>' +
      '<rect y="212" width="200" height="48" fill="#7a4636"/>';
    if (fundo === 'masmorra') return '<rect width="200" height="260" fill="#3a3a44"/>' +
      [0, 1, 2, 3, 4, 5].map((i) => '<line x1="0" y1="' + (i * 44) + '" x2="200" y2="' + (i * 44) +
        '" stroke="#2c2c34" stroke-width="3"/>').join('') +
      '<circle cx="172" cy="70" r="26" fill="#f2a65a" opacity="0.35"/>' +
      '<rect y="222" width="200" height="38" fill="#2c2c34"/>';
    return ''; // transparente
  }

  function svgRosto(c, cx, cy, r, gosma) {
    const ex = r * 0.42, ey = cy - r * 0.05, ink = '#26222e';
    let olhos = '';
    if (gosma) { // olhos brancos grandes (assinatura do Ryn)
      olhos = '<ellipse cx="' + (cx - ex) + '" cy="' + ey + '" rx="' + r * 0.2 + '" ry="' + r * 0.3 + '" fill="#ffffff"/>' +
        '<ellipse cx="' + (cx + ex) + '" cy="' + ey + '" rx="' + r * 0.2 + '" ry="' + r * 0.3 + '" fill="#ffffff"/>';
      if (c.expressao === 'feliz') olhos = '<path d="M' + (cx - ex - 7) + ' ' + ey + ' Q' + (cx - ex) + ' ' +
        (ey - 9) + ' ' + (cx - ex + 7) + ' ' + ey + '" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>' +
        '<path d="M' + (cx + ex - 7) + ' ' + ey + ' Q' + (cx + ex) + ' ' + (ey - 9) + ' ' + (cx + ex + 7) + ' ' +
        ey + '" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>';
    } else if (c.expressao === 'feliz') {
      olhos = [-1, 1].map((s) => '<path d="M' + (cx + s * ex - 6) + ' ' + ey + ' Q' + (cx + s * ex) + ' ' +
        (ey - 8) + ' ' + (cx + s * ex + 6) + ' ' + ey + '" stroke="' + ink + '" stroke-width="3" fill="none" stroke-linecap="round"/>').join('');
    } else if (c.expressao === 'piscando') {
      olhos = '<circle cx="' + (cx - ex) + '" cy="' + ey + '" r="3.4" fill="' + ink + '"/>' +
        '<path d="M' + (cx + ex - 6) + ' ' + ey + ' L' + (cx + ex + 6) + ' ' + ey + '" stroke="' + ink +
        '" stroke-width="3" stroke-linecap="round"/>';
    } else {
      const ry = c.expressao === 'surpreso' ? 5 : 4;
      olhos = [-1, 1].map((s) => '<ellipse cx="' + (cx + s * ex) + '" cy="' + ey + '" rx="3.4" ry="' + ry +
        '" fill="' + ink + '"/>').join('');
    }
    let sobrancelhas = '';
    if (!gosma && c.expressao === 'bravo') sobrancelhas = [-1, 1].map((s) =>
      '<path d="M' + (cx + s * ex - 7) + ' ' + (ey - 11) + ' L' + (cx + s * ex + (s < 0 ? 7 : -7)) + ' ' +
      (ey - 6) + '" stroke="' + ink + '" stroke-width="3" stroke-linecap="round"/>').join('');
    if (!gosma && c.expressao === 'triste') sobrancelhas = [-1, 1].map((s) =>
      '<path d="M' + (cx + s * ex - 7) + ' ' + (ey - 6) + ' L' + (cx + s * ex + (s < 0 ? 7 : -7)) + ' ' +
      (ey - 11) + '" stroke="' + ink + '" stroke-width="3" stroke-linecap="round"/>').join('');
    const my = cy + r * 0.42, mc = gosma ? '#ffffff' : ink;
    const bocas = {
      neutro: '<path d="M' + (cx - 6) + ' ' + my + ' L' + (cx + 6) + ' ' + my + '" stroke="' + mc + '" stroke-width="3" stroke-linecap="round"/>',
      feliz: '<path d="M' + (cx - 9) + ' ' + (my - 3) + ' Q' + cx + ' ' + (my + 9) + ' ' + (cx + 9) + ' ' + (my - 3) +
        '" stroke="' + mc + '" stroke-width="3" fill="none" stroke-linecap="round"/>',
      bravo: '<path d="M' + (cx - 7) + ' ' + (my + 4) + ' Q' + cx + ' ' + (my - 4) + ' ' + (cx + 7) + ' ' + (my + 4) +
        '" stroke="' + mc + '" stroke-width="3" fill="none" stroke-linecap="round"/>',
      surpreso: '<ellipse cx="' + cx + '" cy="' + my + '" rx="5" ry="7" fill="' + mc + '"/>',
      triste: '<path d="M' + (cx - 7) + ' ' + (my + 5) + ' Q' + cx + ' ' + (my - 3) + ' ' + (cx + 7) + ' ' + (my + 5) +
        '" stroke="' + mc + '" stroke-width="3" fill="none" stroke-linecap="round"/>',
      piscando: '<path d="M' + (cx - 8) + ' ' + (my - 2) + ' Q' + cx + ' ' + (my + 7) + ' ' + (cx + 9) + ' ' + (my - 4) +
        '" stroke="' + mc + '" stroke-width="3" fill="none" stroke-linecap="round"/>',
    };
    let extras = '';
    if (c.extras.includes('sardas') && !gosma) extras += [[-16, 6], [-11, 9], [11, 9], [16, 6]].map((p) =>
      '<circle cx="' + (cx + p[0]) + '" cy="' + (cy + p[1]) + '" r="1.6" fill="#a9713f"/>').join('');
    if (c.extras.includes('bochechas')) extras += [-1, 1].map((s) =>
      '<ellipse cx="' + (cx + s * r * 0.62) + '" cy="' + (cy + r * 0.28) + '" rx="7" ry="4.5" fill="#f2a0a0" opacity="0.65"/>').join('');
    if (c.extras.includes('cicatriz') && !gosma) extras += '<path d="M' + (cx + ex + 4) + ' ' + (ey - 12) +
      ' L' + (cx + ex - 2) + ' ' + (ey + 10) + '" stroke="#c98a7a" stroke-width="2.4" stroke-linecap="round"/>';
    if (c.extras.includes('brinco')) extras += '<circle cx="' + (cx - r - 1) + '" cy="' + (cy + r * 0.32) +
      '" r="3.4" fill="none" stroke="#e8c96a" stroke-width="2.4"/>';
    return olhos + sobrancelhas + bocas[c.expressao] + extras;
  }

  function svgOculos(c, cx, cy, r) {
    const ex = r * 0.42, ey = cy - r * 0.05;
    if (c.oculos === 'redondos') return [-1, 1].map((s) => '<circle cx="' + (cx + s * ex) + '" cy="' + ey +
      '" r="10" fill="none" stroke="#3a3a44" stroke-width="2.6"/>').join('') +
      '<line x1="' + (cx - ex + 10) + '" y1="' + ey + '" x2="' + (cx + ex - 10) + '" y2="' + ey + '" stroke="#3a3a44" stroke-width="2.6"/>';
    if (c.oculos === 'escuros') return '<rect x="' + (cx - r * 0.78) + '" y="' + (ey - 8) + '" width="' +
      r * 1.56 + '" height="15" rx="6" fill="#1c1c22"/>';
    if (c.oculos === 'monoculo') return '<circle cx="' + (cx + ex) + '" cy="' + ey +
      '" r="10" fill="rgba(255,255,255,0.18)" stroke="#b87333" stroke-width="2.6"/>' +
      '<path d="M' + (cx + ex + 8) + ' ' + (ey + 7) + ' Q' + (cx + r) + ' ' + (cy + r) + ' ' + (cx + r * 0.7) +
      ' ' + (cy + r * 1.5) + '" stroke="#b87333" stroke-width="2" fill="none"/>';
    if (c.oculos === 'tapa-olho') return '<circle cx="' + (cx - ex) + '" cy="' + ey + '" r="10" fill="#1c1c22"/>' +
      '<path d="M' + (cx - r) + ' ' + (cy - r * 0.7) + ' L' + (cx + r) + ' ' + (cy + r * 0.15) +
      '" stroke="#1c1c22" stroke-width="3.4"/>';
    return '';
  }

  function svgCabecaItem(c, cx, cy, r, corRoupa, corPele) {
    const topo = cy - r;
    switch (c.cabeca) {
      case 'chapeu-mago': return '<path d="M' + (cx - r * 0.72) + ' ' + (topo + 8) + ' Q' + (cx - 6) + ' ' +
        (topo - 52) + ' ' + (cx + 26) + ' ' + (topo - 62) + ' Q' + (cx + 12) + ' ' + (topo - 34) + ' ' +
        (cx + r * 0.72) + ' ' + (topo + 8) + ' Z" fill="' + escurecer(corRoupa, 0.8) + '"/>' +
        '<ellipse cx="' + cx + '" cy="' + (topo + 9) + '" rx="' + r * 1.25 + '" ry="8" fill="' + corRoupa + '"/>' +
        '<path d="M' + (cx - 4) + ' ' + (topo - 30) + ' l2.4 5 5 .7 -3.6 3.5 .9 5 -4.7-2.4 -4.7 2.4 .9-5 -3.6-3.5 5-.7 Z" fill="#e8c96a"/>';
      case 'capuz': return '<path d="M' + (cx - r - 7) + ' ' + (cy + r * 0.9) + ' Q' + (cx - r - 10) + ' ' +
        (topo - 14) + ' ' + cx + ' ' + (topo - 14) + ' Q' + (cx + r + 10) + ' ' + (topo - 14) + ' ' +
        (cx + r + 7) + ' ' + (cy + r * 0.9) + ' L' + (cx + r * 0.72) + ' ' + (cy + r * 0.9) +
        ' Q' + (cx + r * 0.8) + ' ' + (topo + 4) + ' ' + cx + ' ' + (topo + 2) + ' Q' + (cx - r * 0.8) + ' ' +
        (topo + 4) + ' ' + (cx - r * 0.72) + ' ' + (cy + r * 0.9) + ' Z" fill="' + escurecer(corRoupa, 0.75) + '"/>';
      case 'coroa': return '<path d="M' + (cx - 20) + ' ' + (topo + 6) + ' L' + (cx - 20) + ' ' + (topo - 14) +
        ' L' + (cx - 9) + ' ' + (topo - 4) + ' L' + cx + ' ' + (topo - 20) + ' L' + (cx + 9) + ' ' + (topo - 4) +
        ' L' + (cx + 20) + ' ' + (topo - 14) + ' L' + (cx + 20) + ' ' + (topo + 6) + ' Z" fill="#e8c96a" stroke="#b8860b" stroke-width="2"/>' +
        '<circle cx="' + cx + '" cy="' + (topo - 2) + '" r="3.6" fill="#c0392b"/>';
      case 'chifres': return [-1, 1].map((s) => '<path d="M' + (cx + s * r * 0.62) + ' ' + (topo + 8) +
        ' Q' + (cx + s * (r + 14)) + ' ' + (topo - 16) + ' ' + (cx + s * (r + 4)) + ' ' + (topo - 30) +
        ' Q' + (cx + s * r * 0.95) + ' ' + (topo - 8) + ' ' + (cx + s * r * 0.86) + ' ' + (topo + 10) +
        ' Z" fill="#e8ddc8" stroke="#b8a888" stroke-width="2"/>').join('');
      case 'orelhas-elfo': return [-1, 1].map((s) => '<path d="M' + (cx + s * (r - 3)) + ' ' + (cy - 6) +
        ' L' + (cx + s * (r + 20)) + ' ' + (cy - 20) + ' L' + (cx + s * (r - 2)) + ' ' + (cy + 8) +
        ' Z" fill="' + corPele + '"/>').join('');
      case 'orelhas-gato': return [-1, 1].map((s) => '<path d="M' + (cx + s * r * 0.78) + ' ' + (topo + 10) +
        ' L' + (cx + s * r * 0.92) + ' ' + (topo - 18) + ' L' + (cx + s * r * 0.28) + ' ' + (topo - 2) +
        ' Z" fill="' + escurecer(corPele, 0.85) + '"/><path d="M' + (cx + s * r * 0.68) + ' ' + (topo + 2) +
        ' L' + (cx + s * r * 0.8) + ' ' + (topo - 10) + ' L' + (cx + s * r * 0.42) + ' ' + (topo - 1) +
        ' Z" fill="#f2a0b5"/>').join('');
      case 'bandana': return '<path d="M' + (cx - r) + ' ' + (cy - r * 0.42) + ' Q' + cx + ' ' + (topo - 8) +
        ' ' + (cx + r) + ' ' + (cy - r * 0.42) + ' L' + (cx + r) + ' ' + (cy - r * 0.14) + ' Q' + cx + ' ' +
        (topo + 8) + ' ' + (cx - r) + ' ' + (cy - r * 0.14) + ' Z" fill="#9e2b25"/>' +
        '<path d="M' + (cx + r - 2) + ' ' + (cy - r * 0.3) + ' l14 8 -12 6 Z" fill="#9e2b25"/>';
      default: return '';
    }
  }

  function svgCabelo(c, cx, cy, r, corCabelo, atras) {
    if (c.cabelo === 'careca') return '';
    const topo = cy - r;
    if (atras) {
      if (c.cabelo === 'longo') return '<path d="M' + (cx - r - 5) + ' ' + (cy + 78) + ' Q' + (cx - r - 12) + ' ' +
        topo + ' ' + cx + ' ' + (topo - 6) + ' Q' + (cx + r + 12) + ' ' + topo + ' ' + (cx + r + 5) + ' ' +
        (cy + 78) + ' Q' + cx + ' ' + (cy + 62) + ' ' + (cx - r - 5) + ' ' + (cy + 78) + ' Z" fill="' + corCabelo + '"/>';
      if (c.cabelo === 'tranca') return '<path d="M' + (cx + r - 4) + ' ' + (cy + 4) + ' q16 34 4 74 l-13 0 q8 -38 -3 -70 Z" fill="' +
        corCabelo + '"/><circle cx="' + (cx + r - 4) + '" cy="' + (cy + 82) + '" r="5" fill="#b87333"/>';
      return '';
    }
    const franjaBase = '<path d="M' + (cx - r) + ' ' + (cy - r * 0.25) + ' Q' + (cx - r) + ' ' + (topo - 7) + ' ' +
      cx + ' ' + (topo - 7) + ' Q' + (cx + r) + ' ' + (topo - 7) + ' ' + (cx + r) + ' ' + (cy - r * 0.25) +
      ' Q' + (cx + r * 0.5) + ' ' + (cy - r * 0.62) + ' ' + cx + ' ' + (cy - r * 0.5) + ' Q' + (cx - r * 0.5) +
      ' ' + (cy - r * 0.62) + ' ' + (cx - r) + ' ' + (cy - r * 0.25) + ' Z" fill="' + corCabelo + '"/>';
    switch (c.cabelo) {
      case 'curto': case 'longo': case 'tranca': return franjaBase;
      case 'franja': return '<path d="M' + (cx - r) + ' ' + (cy - r * 0.05) + ' Q' + (cx - r) + ' ' + (topo - 8) +
        ' ' + cx + ' ' + (topo - 8) + ' Q' + (cx + r) + ' ' + (topo - 8) + ' ' + (cx + r) + ' ' + (cy - r * 0.05) +
        ' L' + (cx + r * 0.55) + ' ' + (cy - r * 0.34) + ' L' + (cx + r * 0.18) + ' ' + (cy - r * 0.08) +
        ' L' + (cx - r * 0.18) + ' ' + (cy - r * 0.34) + ' L' + (cx - r * 0.55) + ' ' + (cy - r * 0.08) +
        ' Z" fill="' + corCabelo + '"/>';
      case 'espetado': return '<path d="M' + (cx - r) + ' ' + (cy - r * 0.2) +
        ' L' + (cx - r - 4) + ' ' + (topo - 16) + ' L' + (cx - r * 0.45) + ' ' + (topo - 4) +
        ' L' + (cx - r * 0.25) + ' ' + (topo - 24) + ' L' + (cx + r * 0.1) + ' ' + (topo - 6) +
        ' L' + (cx + r * 0.45) + ' ' + (topo - 22) + ' L' + (cx + r * 0.7) + ' ' + (topo - 4) +
        ' L' + (cx + r + 4) + ' ' + (topo - 14) + ' L' + (cx + r) + ' ' + (cy - r * 0.2) +
        ' Q' + cx + ' ' + (cy - r * 0.58) + ' ' + (cx - r) + ' ' + (cy - r * 0.2) + ' Z" fill="' + corCabelo + '"/>';
      case 'moicano': return '<path d="M' + (cx - 8) + ' ' + (cy - r * 0.55) + ' Q' + (cx - 12) + ' ' +
        (topo - 30) + ' ' + cx + ' ' + (topo - 34) + ' Q' + (cx + 12) + ' ' + (topo - 30) + ' ' + (cx + 8) +
        ' ' + (cy - r * 0.55) + ' Q' + cx + ' ' + (cy - r * 0.75) + ' ' + (cx - 8) + ' ' + (cy - r * 0.55) +
        ' Z" fill="' + corCabelo + '"/>';
      case 'coque': return franjaBase + '<circle cx="' + cx + '" cy="' + (topo - 10) + '" r="11" fill="' + corCabelo + '"/>';
      default: return franjaBase;
    }
  }

  function svgArma(c, hx, hy) {
    switch (c.arma) {
      case 'espada': return '<g transform="rotate(18 ' + hx + ' ' + hy + ')">' +
        '<path d="M' + (hx - 4) + ' ' + (hy - 14) + ' L' + hx + ' ' + (hy - 78) + ' L' + (hx + 4) + ' ' +
        (hy - 14) + ' Z" fill="#cfd6e4" stroke="#8a93a8" stroke-width="2"/>' +
        '<rect x="' + (hx - 13) + '" y="' + (hy - 16) + '" width="26" height="6" rx="3" fill="#b87333"/>' +
        '<rect x="' + (hx - 3) + '" y="' + (hy - 10) + '" width="6" height="16" rx="3" fill="#5a3a22"/>' +
        '<circle cx="' + hx + '" cy="' + (hy + 9) + '" r="4.5" fill="#e8c96a"/></g>';
      case 'cajado': return '<line x1="' + hx + '" y1="' + (hy + 62) + '" x2="' + (hx + 6) + '" y2="' + (hy - 86) +
        '" stroke="#6e4a2f" stroke-width="6" stroke-linecap="round"/>' +
        '<circle cx="' + (hx + 7) + '" cy="' + (hy - 94) + '" r="11" fill="#9b7ec8" opacity="0.9"/>' +
        '<circle cx="' + (hx + 3) + '" cy="' + (hy - 98) + '" r="3.6" fill="#e6dcff"/>';
      case 'arco': return '<path d="M' + (hx - 4) + ' ' + (hy - 62) + ' Q' + (hx + 34) + ' ' + hy + ' ' +
        (hx - 4) + ' ' + (hy + 62) + '" stroke="#6e4a2f" stroke-width="5" fill="none" stroke-linecap="round"/>' +
        '<line x1="' + (hx - 4) + '" y1="' + (hy - 62) + '" x2="' + (hx - 4) + '" y2="' + (hy + 62) +
        '" stroke="#e8ddc8" stroke-width="2"/>';
      case 'machado': return '<g transform="rotate(14 ' + hx + ' ' + hy + ')">' +
        '<line x1="' + hx + '" y1="' + (hy + 34) + '" x2="' + hx + '" y2="' + (hy - 56) +
        '" stroke="#6e4a2f" stroke-width="6" stroke-linecap="round"/>' +
        '<path d="M' + hx + ' ' + (hy - 58) + ' Q' + (hx + 34) + ' ' + (hy - 52) + ' ' + (hx + 32) + ' ' +
        (hy - 24) + ' Q' + (hx + 16) + ' ' + (hy - 34) + ' ' + hx + ' ' + (hy - 32) +
        ' Z" fill="#cfd6e4" stroke="#8a93a8" stroke-width="2"/></g>';
      case 'adaga': return '<g transform="rotate(24 ' + hx + ' ' + hy + ')">' +
        '<path d="M' + (hx - 3.4) + ' ' + (hy - 10) + ' L' + hx + ' ' + (hy - 44) + ' L' + (hx + 3.4) + ' ' +
        (hy - 10) + ' Z" fill="#cfd6e4" stroke="#8a93a8" stroke-width="2"/>' +
        '<rect x="' + (hx - 9) + '" y="' + (hy - 12) + '" width="18" height="5" rx="2.5" fill="#b87333"/>' +
        '<rect x="' + (hx - 2.6) + '" y="' + (hy - 7) + '" width="5.2" height="13" rx="2.6" fill="#3a3a44"/></g>';
      case 'varinha': return '<line x1="' + hx + '" y1="' + (hy + 8) + '" x2="' + (hx + 16) + '" y2="' + (hy - 40) +
        '" stroke="#5a3a22" stroke-width="4.6" stroke-linecap="round"/>' +
        '<path d="M' + (hx + 17) + ' ' + (hy - 54) + ' l3 7 7 1 -5 5 1.2 7 -6.2-3.4 -6.2 3.4 1.2-7 -5-5 7-1 Z" fill="#e8c96a"/>';
      default: return '';
    }
  }

  function svgMao2(c, hx, hy, corRoupa) {
    switch (c.mao2) {
      case 'escudo': return '<path d="M' + (hx - 24) + ' ' + (hy - 34) + ' L' + (hx + 24) + ' ' + (hy - 34) +
        ' Q' + (hx + 24) + ' ' + (hy + 22) + ' ' + hx + ' ' + (hy + 40) + ' Q' + (hx - 24) + ' ' + (hy + 22) +
        ' ' + (hx - 24) + ' ' + (hy - 34) + ' Z" fill="' + corRoupa + '" stroke="' + escurecer(corRoupa, 0.6) +
        '" stroke-width="3.4"/><circle cx="' + hx + '" cy="' + (hy - 2) + '" r="9" fill="#b87333"/>';
      case 'livro': return '<g transform="rotate(-8 ' + hx + ' ' + hy + ')">' +
        '<rect x="' + (hx - 19) + '" y="' + (hy - 24) + '" width="38" height="46" rx="4" fill="#5b3a8e"/>' +
        '<rect x="' + (hx - 14) + '" y="' + (hy - 19) + '" width="28" height="36" rx="2" fill="#f2ead2"/>' +
        '<path d="M' + (hx - 8) + ' ' + (hy - 10) + ' h16 M' + (hx - 8) + ' ' + (hy - 2) + ' h16 M' +
        (hx - 8) + ' ' + (hy + 6) + ' h10" stroke="#8a7a5a" stroke-width="2.4"/></g>';
      case 'tocha': return '<line x1="' + hx + '" y1="' + (hy + 26) + '" x2="' + (hx - 3) + '" y2="' + (hy - 26) +
        '" stroke="#6e4a2f" stroke-width="7" stroke-linecap="round"/>' +
        '<path d="M' + (hx - 3) + ' ' + (hy - 58) + ' Q' + (hx + 13) + ' ' + (hy - 38) + ' ' + (hx - 3) + ' ' +
        (hy - 24) + ' Q' + (hx - 19) + ' ' + (hy - 38) + ' ' + (hx - 3) + ' ' + (hy - 58) + ' Z" fill="#f28c3c"/>' +
        '<path d="M' + (hx - 3) + ' ' + (hy - 46) + ' Q' + (hx + 6) + ' ' + (hy - 36) + ' ' + (hx - 3) + ' ' +
        (hy - 27) + ' Q' + (hx - 12) + ' ' + (hy - 36) + ' ' + (hx - 3) + ' ' + (hy - 46) + ' Z" fill="#fbe3a1"/>';
      default: return '';
    }
  }

  function gerarSVGPersonagem(configBruta) {
    const c = normalizarConfig(configBruta);
    const pele = hexDe(PALETAS.pele, c.pele);
    const cabelo = hexDe(PALETAS.cabelo, c.cabeloCor);
    const roupa = hexDe(PALETAS.roupa, c.roupaCor);
    const roupaEscura = escurecer(roupa, 0.68);
    const partes = [svgFundo(c.fundo)];

    if (c.especie === 'gosma') {
      const corpoGosma = pele, brilho = escurecer(pele, 1.9);
      if (c.capa !== 'nenhuma') partes.push('<path d="M34 236 Q22 130 58 96 L142 96 Q178 130 166 236 ' +
        'Q100 218 34 236 Z" fill="' + escurecer(hexDe(PALETAS.roupa, c.capa), 0.8) + '"/>');
      partes.push('<path d="M100 44 Q160 44 166 150 Q170 214 152 232 Q136 220 120 232 Q104 220 88 232 ' +
        'Q72 220 56 232 Q36 218 36 156 Q38 44 100 44 Z" fill="' + corpoGosma + '"/>');
      partes.push('<ellipse cx="70" cy="92" rx="20" ry="34" fill="' + brilho + '" opacity="0.35" transform="rotate(-14 70 92)"/>');
      partes.push(svgRosto(c, 100, 128, 40, true));
      partes.push(svgOculos(c, 100, 128, 40));
      partes.push(svgCabecaItem(c, 100, 84, 40, roupa, pele));
      if (c.extras.includes('cachecol')) partes.push('<path d="M52 196 Q100 216 148 196 L148 212 Q100 232 52 212 Z" fill="#b87333"/>' +
        '<rect x="126" y="206" width="16" height="34" rx="5" fill="#a5652c"/>');
      if (c.arma !== 'nenhuma') partes.push(svgArma(c, 164, 196));
      if (c.mao2 !== 'nenhum') partes.push(svgMao2(c, 38, 196, roupa));
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 260" role="img">' + partes.join('') + '</svg>';
    }

    const prop = { magro: { ombro: 23, quadril: 18, braco: 8.5, cabeca: 25, perna: 74 },
      normal: { ombro: 28, quadril: 22, braco: 10.5, cabeca: 26, perna: 72 },
      forte: { ombro: 37, quadril: 26, braco: 14, cabeca: 25, perna: 70 },
      baixo: { ombro: 26, quadril: 23, braco: 10, cabeca: 31, perna: 46 } }[c.corpo];
    const cx = 100, cyCabeca = c.corpo === 'baixo' ? 62 : 56, r = prop.cabeca;
    const yOmbro = cyCabeca + r + 8, yQuadril = yOmbro + 62, yPe = yQuadril + prop.perna;
    const meditando = c.pose === 'meditando';
    const maos = { parado: { d: [cx + prop.ombro + 14, yQuadril + 6], e: [cx - prop.ombro - 14, yQuadril + 6] },
      acenando: { d: [cx + prop.ombro + 20, cyCabeca - 16], e: [cx - prop.ombro - 14, yQuadril + 6] },
      batalha: { d: [cx + prop.ombro + 22, yOmbro + 14], e: [cx - prop.ombro - 20, yOmbro + 26] },
      meditando: { d: [cx + 20, yQuadril + 16], e: [cx - 20, yQuadril + 16] } }[c.pose];

    if (c.capa !== 'nenhuma') {
      const capa = hexDe(PALETAS.roupa, c.capa);
      partes.push('<path d="M' + (cx - prop.ombro - 4) + ' ' + (yOmbro - 4) + ' Q' + (cx - prop.ombro - 26) +
        ' ' + (yPe - 30) + ' ' + (cx - prop.quadril - 14) + ' ' + (yPe + 8) + ' Q' + cx + ' ' + (yPe - 8) +
        ' ' + (cx + prop.quadril + 14) + ' ' + (yPe + 8) + ' Q' + (cx + prop.ombro + 26) + ' ' + (yPe - 30) +
        ' ' + (cx + prop.ombro + 4) + ' ' + (yOmbro - 4) + ' Q' + cx + ' ' + (yOmbro + 12) + ' ' +
        (cx - prop.ombro - 4) + ' ' + (yOmbro - 4) + ' Z" fill="' + escurecer(capa, 0.82) + '"/>');
    }
    partes.push(svgCabelo(c, cx, cyCabeca, r, cabelo, true));

    /* pernas + botas (ou pernas cruzadas meditando) */
    if (meditando) {
      partes.push('<path d="M' + (cx - 52) + ' ' + (yQuadril + 34) + ' Q' + cx + ' ' + (yQuadril + 6) + ' ' +
        (cx + 52) + ' ' + (yQuadril + 34) + ' Q' + cx + ' ' + (yQuadril + 52) + ' ' + (cx - 52) + ' ' +
        (yQuadril + 34) + ' Z" fill="' + roupaEscura + '"/>');
    } else {
      const calca = c.roupa === 'armadura' ? '#565b66' : escurecer(roupa, 0.55);
      [-1, 1].forEach((s) => {
        partes.push('<path d="M' + (cx + s * 5) + ' ' + yQuadril + ' L' + (cx + s * (prop.quadril - 2)) + ' ' +
          yQuadril + ' L' + (cx + s * (prop.quadril - 4)) + ' ' + (yPe - 12) + ' L' + (cx + s * 6) + ' ' +
          (yPe - 12) + ' Z" fill="' + calca + '"/>');
        partes.push('<path d="M' + (cx + s * 4) + ' ' + (yPe - 14) + ' L' + (cx + s * (prop.quadril - 2)) + ' ' +
          (yPe - 14) + ' L' + (cx + s * (prop.quadril + 3)) + ' ' + yPe + ' L' + (cx + s * 3) + ' ' + yPe +
          ' Z" fill="#4a3220"/>');
      });
    }

    /* tronco por roupa */
    const tronco = 'M' + (cx - prop.ombro) + ' ' + yOmbro + ' Q' + cx + ' ' + (yOmbro - 10) + ' ' +
      (cx + prop.ombro) + ' ' + yOmbro + ' L' + (cx + prop.quadril) + ' ' + (yQuadril + 8) + ' Q' + cx + ' ' +
      (yQuadril + 16) + ' ' + (cx - prop.quadril) + ' ' + (yQuadril + 8) + ' Z';
    if (c.roupa === 'tunica-longa' || c.roupa === 'manto') {
      const barra = meditando ? yQuadril + 30 : yPe - 22;
      partes.push('<path d="M' + (cx - prop.ombro) + ' ' + yOmbro + ' Q' + cx + ' ' + (yOmbro - 10) + ' ' +
        (cx + prop.ombro) + ' ' + yOmbro + ' L' + (cx + prop.quadril + 16) + ' ' + barra + ' Q' + cx + ' ' +
        (barra + 12) + ' ' + (cx - prop.quadril - 16) + ' ' + barra + ' Z" fill="' + roupa + '"/>');
    } else {
      partes.push('<path d="' + tronco + '" fill="' + (c.roupa === 'armadura' ? '#9aa2b1' : roupa) + '"/>');
    }
    if (c.roupa === 'armadura') {
      partes.push('<path d="M' + (cx - prop.ombro + 4) + ' ' + (yOmbro + 18) + ' Q' + cx + ' ' + (yOmbro + 30) +
        ' ' + (cx + prop.ombro - 4) + ' ' + (yOmbro + 18) + '" stroke="#6e7585" stroke-width="3.4" fill="none"/>' +
        '<circle cx="' + cx + '" cy="' + (yOmbro + 34) + '" r="7" fill="' + roupa + '"/>');
    } else if (c.roupa === 'explorador') {
      partes.push('<path d="M' + (cx - prop.ombro + 3) + ' ' + (yOmbro + 6) + ' L' + (cx + prop.quadril - 3) +
        ' ' + (yQuadril - 2) + '" stroke="#6e4a2f" stroke-width="7"/>' +
        '<rect x="' + (cx - prop.quadril) + '" y="' + (yQuadril - 6) + '" width="' + prop.quadril * 2 +
        '" height="9" fill="#6e4a2f"/>');
    } else if (c.roupa === 'nobre') {
      partes.push('<path d="M' + (cx - 13) + ' ' + (yOmbro - 2) + ' L' + cx + ' ' + (yOmbro + 26) + ' L' +
        (cx + 13) + ' ' + (yOmbro - 2) + ' L' + (cx + 7) + ' ' + (yOmbro - 6) + ' L' + cx + ' ' + (yOmbro + 14) +
        ' L' + (cx - 7) + ' ' + (yOmbro - 6) + ' Z" fill="#e8c96a"/>');
    } else if (c.roupa === 'manto') {
      partes.push('<path d="M' + (cx - 11) + ' ' + (yOmbro - 4) + ' L' + cx + ' ' + (yOmbro + 30) + ' L' +
        (cx + 11) + ' ' + (yOmbro - 4) + ' Q' + cx + ' ' + (yOmbro + 4) + ' ' + (cx - 11) + ' ' + (yOmbro - 4) +
        ' Z" fill="' + escurecer(pele, 0.96) + '"/><circle cx="' + cx + '" cy="' + (yOmbro + 36) +
        '" r="5.5" fill="#e8c96a"/>');
    } else {
      partes.push('<rect x="' + (cx - prop.quadril) + '" y="' + (yQuadril - 6) + '" width="' + prop.quadril * 2 +
        '" height="9" rx="3" fill="#6e4a2f"/><rect x="' + (cx - 6) + '" y="' + (yQuadril - 5) +
        '" width="12" height="7" rx="2" fill="#e8c96a"/>');
    }

    /* braços: manga ombro->cotovelo, antebraço pele cotovelo->mão */
    const braco = (s, mao) => {
      const ombro = [cx + s * (prop.ombro - 3), yOmbro + 6];
      const cotovelo = [(ombro[0] + mao[0]) / 2 + s * 7, (ombro[1] + mao[1]) / 2 + 8];
      const manga = c.roupa === 'armadura' ? '#9aa2b1' : roupa;
      return '<path d="M' + ombro[0] + ' ' + ombro[1] + ' L' + cotovelo[0] + ' ' + cotovelo[1] +
        '" stroke="' + manga + '" stroke-width="' + prop.braco * 1.7 + '" stroke-linecap="round"/>' +
        '<path d="M' + cotovelo[0] + ' ' + cotovelo[1] + ' L' + mao[0] + ' ' + mao[1] + '" stroke="' + pele +
        '" stroke-width="' + prop.braco * 1.25 + '" stroke-linecap="round"/>' +
        '<circle cx="' + mao[0] + '" cy="' + mao[1] + '" r="' + prop.braco * 0.72 + '" fill="' + pele + '"/>';
    };
    partes.push(braco(-1, maos.e));
    partes.push(braco(1, maos.d));
    if (c.pose === 'acenando') partes.push('<path d="M' + (maos.d[0] + 14) + ' ' + (maos.d[1] - 16) +
      ' q8 8 2 18 M' + (maos.d[0] + 22) + ' ' + (maos.d[1] - 22) + ' q12 12 3 28" stroke="#b87333" ' +
      'stroke-width="3" fill="none" stroke-linecap="round"/>');

    /* cabeça */
    partes.push('<rect x="' + (cx - 8) + '" y="' + (cyCabeca + r - 8) + '" width="16" height="16" rx="6" fill="' +
      escurecer(pele, 0.92) + '"/>');
    if (c.cabeca !== 'orelhas-elfo') partes.push([-1, 1].map((s) =>
      '<circle cx="' + (cx + s * (r - 1)) + '" cy="' + (cyCabeca + 3) + '" r="6" fill="' + pele + '"/>').join(''));
    partes.push('<circle cx="' + cx + '" cy="' + cyCabeca + '" r="' + r + '" fill="' + pele + '"/>');
    if (c.extras.includes('barba')) partes.push('<path d="M' + (cx - r * 0.82) + ' ' + (cyCabeca + r * 0.18) +
      ' Q' + cx + ' ' + (cyCabeca + r * 1.85) + ' ' + (cx + r * 0.82) + ' ' + (cyCabeca + r * 0.18) +
      ' Q' + cx + ' ' + (cyCabeca + r * 0.78) + ' ' + (cx - r * 0.82) + ' ' + (cyCabeca + r * 0.18) +
      ' Z" fill="' + cabelo + '"/>');
    partes.push(svgRosto(c, cx, cyCabeca, r, false));
    partes.push(svgCabelo(c, cx, cyCabeca, r, cabelo, false));
    partes.push(svgOculos(c, cx, cyCabeca, r));
    partes.push(svgCabecaItem(c, cx, cyCabeca, r, roupa, pele));
    if (c.extras.includes('cachecol')) partes.push(
      '<path d="M' + (cx - 20) + ' ' + (yOmbro - 6) + ' Q' + cx + ' ' + (yOmbro + 8) + ' ' + (cx + 20) + ' ' +
      (yOmbro - 6) + ' L' + (cx + 20) + ' ' + (yOmbro + 6) + ' Q' + cx + ' ' + (yOmbro + 20) + ' ' + (cx - 20) +
      ' ' + (yOmbro + 6) + ' Z" fill="#b87333"/><rect x="' + (cx + 8) + '" y="' + (yOmbro + 12) +
      '" width="14" height="34" rx="5" fill="#a5652c"/>');
    if (c.mao2 !== 'nenhum') partes.push(svgMao2(c, maos.e[0], maos.e[1], roupa));
    if (c.arma !== 'nenhuma') partes.push(svgArma(c, maos.d[0], maos.d[1]));
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 260" role="img">' + partes.join('') + '</svg>';
  }

  /* Payload p/ sheet.save: espelho blocks/value é onde o servidor valida e
     debita o custo da magia (spell.use). blocos/valor segue sendo a fonte da UI. */
  function fichaParaServidor(ficha) {
    const f = normalizarFicha(ficha, ficha && ficha.id);
    f.blocks = f.blocos.map((b) => Object.assign(clone(b),
      (b.tipo === 'barra' || b.tipo === 'contador') ? { value: b.valor } : {}));
    return f;
  }

  /* '2d6' + modificador + vantagem -> formato oficial do registro de dados. */
  function converterRolagem(texto, modifier, modo, label) {
    const m = /^(\d+)d(\d+)$/.exec(String(texto || '').trim());
    if (!m) return null;
    const roll = { dice: [{ count: clamp(parseInt(m[1], 10), 1, 100),
      sides: clamp(parseInt(m[2], 10), 2, 1000) }],
      modifier: clamp(Math.round(num(modifier, 0)), -1000, 1000),
      mode: 'publica', label: label || null };
    if (modo === 'vantagem' || modo === 'desvantagem') roll.advantage = modo;
    return roll;
  }

  const svgParaDataUrl = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

  return { uid, esc, clone, clamp, DADOS, TIPOS_BLOCO, SIMBOLOS, criarBloco, validarBloco,
    normalizarBloco, fichaEmBranco, modelos, normalizarFicha, serializarFicha, desserializarFicha,
    moverBloco, recursoDaMagia, podeUsarMagia, gastarRecurso, fichaParaServidor, converterRolagem,
    OPCOES, PALETAS, CONFIG_PADRAO, PRESETS, normalizarConfig, configAleatoria,
    gerarSVGPersonagem, svgParaDataUrl };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = FichaLogica;
if (typeof window !== 'undefined') window.FichaLogica = FichaLogica;

/* ============================ UI (só no navegador) ============================ */
if (typeof document !== 'undefined') {
  const L = FichaLogica, esc = L.esc;
  const $app = () => (typeof window !== 'undefined' ? window.App : null);
  const toast = (m) => { const a = $app(); if (a && a.toast) a.toast(m); else console.log('[ficha]', m); };
  const api = (tipo, payload) => {
    const a = $app();
    if (!a || !a.api) return Promise.reject(new Error('sem conexão com a mesa'));
    return Promise.resolve(a.api(tipo, payload));
  };
  const estado = () => { const a = $app(); try { return (a && a.state && a.state()) || {}; } catch (e) { return {}; } };
  const eu = () => {
    const a = $app();
    try { const m = a && a.me && a.me(); if (m && m.id) return m; } catch (e) { /* segue */ }
    return estado().me || { id: null, role: 'jogador' };
  };

  let ficha = null;          // ficha local (minha), normalizada
  let fichaAlheia = null;    // {memberId, ficha} em modo leitura
  let visao = 'ficha';       // ficha | gerador | editar | adicionar | modelos
  let editandoId = null;
  let suja = false, timerSalvar = null, ultimoEnviado = '';
  let buscaMagia = '', soFavoritas = false;
  let configGerador = L.normalizarConfig(null);
  let registradoOnState = false, avisouSemApp = false;
  let gaveta = null;

  function garantirGaveta() {
    if (gaveta) return gaveta;
    gaveta = document.createElement('aside');
    gaveta.className = 'fch-gaveta';
    gaveta.setAttribute('aria-label', 'Ficha do personagem');
    gaveta.innerHTML = '<div class="fch-conteudo"></div>';
    document.body.appendChild(gaveta);
    gaveta.addEventListener('click', aoClicar);
    gaveta.addEventListener('change', aoMudar);
    gaveta.addEventListener('input', aoDigitar);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && gaveta.classList.contains('aberta')) fechar();
    });
    return gaveta;
  }
  const conteudo = () => garantirGaveta().querySelector('.fch-conteudo');

  function registrarOnState() {
    const a = $app();
    if (registradoOnState || !a || !a.onState) return;
    registradoOnState = true;
    a.onState((state) => {
      const me = eu(); if (!me.id) return;
      const doServidor = state && state.sheets ? state.sheets[me.id] : null;
      if (!doServidor) return;
      const normalizada = L.normalizarFicha(doServidor, me.id);
      const json = JSON.stringify(normalizada);
      if (json === ultimoEnviado || json === JSON.stringify(ficha)) return;
      if (suja || visao === 'editar' || visao === 'gerador') return; // não atropela edição local
      ficha = normalizada; // reconectar / gasto de magia confirmado pelo servidor
      if (gaveta && gaveta.classList.contains('aberta') && visao === 'ficha' && !fichaAlheia) renderFicha();
    });
  }

  function carregarMinhaFicha() {
    registrarOnState();
    const me = eu(), state = estado();
    const doServidor = me.id && state.sheets ? state.sheets[me.id] : null;
    if (doServidor && !suja) ficha = L.normalizarFicha(doServidor, me.id);
    if (!ficha) ficha = L.fichaEmBranco(me.id);
    if (me.id) ficha.id = me.id;
    if (!$app() && !avisouSemApp) { avisouSemApp = true; toast('Sem conexão com a mesa: a ficha fica só nesta tela por enquanto.'); }
    return ficha;
  }

  function salvar(agora) {
    suja = true;
    clearTimeout(timerSalvar);
    const enviar = () => {
      const me = eu();
      const payload = L.fichaParaServidor(ficha); payload.id = me.id;
      ultimoEnviado = JSON.stringify(payload);
      return api('sheet.save', { sheet: payload }).then(() => {
        if (JSON.stringify(L.fichaParaServidor(ficha)) === ultimoEnviado) suja = false;
      }).catch((e) => toast('Não consegui salvar a ficha: ' + (e && e.message ? e.message : 'erro de conexão')));
    };
    if (agora) return enviar();
    timerSalvar = setTimeout(enviar, 600);
    return Promise.resolve();
  }
  const flushSalvar = () => { clearTimeout(timerSalvar); return suja ? salvar(true) : Promise.resolve(); };

  /* ---------- retrato / token ---------- */
  function imagemDoRetrato(f) {
    if (!f || !f.retrato) return '';
    if (f.retrato.imagem) return f.retrato.imagem;
    if (f.retrato.config) return L.svgParaDataUrl(L.gerarSVGPersonagem(f.retrato.config));
    return '';
  }
  function tokenDoPersonagem() {
    const me = eu();
    const f = carregarMinhaFicha();
    return { id: L.uid('token'), nome: f.nome, name: f.nome, ownerId: me.id, sheetId: me.id,
      x: 768, y: 468, size: 1,
      image: imagemDoRetrato(f), img: imagemDoRetrato(f),
      retrato: f.retrato.config ? { tipo: 'gerador', config: L.clone(f.retrato.config) }
                                : { tipo: f.retrato.tipo } };
  }
  async function colocarNaMesa() {
    try {
      await flushSalvar();
      await api('token.add', { token: tokenDoPersonagem() });
      toast('Personagem colocado na mesa. Toque no token para abrir a ficha.');
    } catch (e) { toast('Não consegui colocar na mesa: ' + (e && e.message ? e.message : 'erro')); }
  }

  /* ---------- abertura ---------- */
  function abrir(visaoInicial) {
    garantirGaveta();
    visao = visaoInicial || 'ficha';
    gaveta.classList.add('aberta');
    render();
    const fecharBtn = gaveta.querySelector('[data-acao="fechar"]');
    if (fecharBtn) fecharBtn.focus();
  }
  function fechar() { if (gaveta) gaveta.classList.remove('aberta'); fichaAlheia = null; }
  function abrirFicha(tokenId) {
    if (tokenId) { // mesa chama abrirFicha(tokenId) ao tocar num token
      const token = (estado().tokens || []).find((t) => t.id === tokenId);
      const dono = token && (token.sheetId || token.ownerId);
      if (dono && dono !== eu().id) return abrirFichaDe(dono);
    }
    fichaAlheia = null; carregarMinhaFicha(); abrir('ficha');
  }
  function renderToken(el, token) { // corpo inteiro dentro do círculo do token
    if (!el || !token) return;
    const cfg = token.retrato && token.retrato.config;
    if (cfg) {
      el.innerHTML = '<div style="width:100%;height:100%;display:grid;place-items:center;overflow:hidden">' +
        '<div style="width:118%;transform:translateY(7%)">' + L.gerarSVGPersonagem(cfg) + '</div></div>';
      const svg = el.querySelector('svg');
      if (svg) { svg.style.width = '100%'; svg.style.height = 'auto'; svg.style.display = 'block'; }
    } else if (token.image) {
      el.innerHTML = '<img alt="" draggable="false" style="width:100%;height:100%;object-fit:cover;object-position:top">';
      el.querySelector('img').src = token.image;
    }
  }
  function abrirFichaDe(memberId) {
    const me = eu();
    if (!memberId || memberId === me.id) return abrirFicha();
    const state = estado();
    const dele = state.sheets ? state.sheets[memberId] : null;
    fichaAlheia = { memberId, ficha: L.normalizarFicha(dele || L.fichaEmBranco(memberId, 'Personagem'), memberId) };
    abrir('ficha');
  }
  function abrirGerador() {
    fichaAlheia = null; carregarMinhaFicha();
    configGerador = L.normalizarConfig(ficha.retrato.config);
    abrir('gerador');
  }

  /* ---------- render: ficha ---------- */
  const btnSimbolo = (acao, simbolo, rotulo, extra) =>
    '<button type="button" class="fch-btn-simbolo" data-acao="' + acao + '" title="' + esc(rotulo) +
    '" aria-label="' + esc(rotulo) + '"' + (extra || '') + '>' + simbolo + '</button>';

  function htmlBloco(b, indice, total, leitura) {
    const controles = leitura ? '' :
      '<div class="fch-bloco-controles">' +
      '<span class="fch-arrastar" data-arrastar="' + b.id + '" title="Arrastar para ordenar" aria-hidden="true">⠿</span>' +
      btnSimbolo('subir', '↑', 'Mover para cima', ' data-id="' + b.id + '"' + (indice === 0 ? ' disabled' : '')) +
      btnSimbolo('descer', '↓', 'Mover para baixo', ' data-id="' + b.id + '"' + (indice === total - 1 ? ' disabled' : '')) +
      btnSimbolo('editar', '✎', 'Editar bloco', ' data-id="' + b.id + '"') +
      btnSimbolo('remover', '✕', 'Remover bloco', ' data-id="' + b.id + '"') + '</div>';
    let corpo = '';
    if (b.tipo === 'barra') {
      const pct = Math.round((b.valor / b.max) * 100);
      corpo = '<div class="fch-barra-topo"><span class="fch-simbolo" style="color:' + b.cor + '">' + esc(b.simbolo) +
        '</span><strong>' + esc(b.nome) + '</strong><span class="fch-barra-num">' + b.valor + '/' + b.max + '</span></div>' +
        '<div class="fch-barra-trilho"><div class="fch-barra-fill" style="width:' + pct + '%;background:' + b.cor + '"></div></div>' +
        (leitura ? '' : '<div class="fch-mais-menos">' +
          btnSimbolo('barra-menos', '−', 'Diminuir ' + b.nome, ' data-id="' + b.id + '"') +
          btnSimbolo('barra-mais', '+', 'Aumentar ' + b.nome, ' data-id="' + b.id + '"') + '</div>');
    } else if (b.tipo === 'atributo') {
      const bonus = (b.bonus >= 0 ? '+' : '') + b.bonus;
      corpo = '<div class="fch-atributo"><strong>' + esc(b.nome) + '</strong>' +
        '<span class="fch-atributo-dado">' + b.dado + ' ' + bonus + '</span>' +
        (leitura ? '' : btnSimbolo('rolar-desvantagem', '▼', 'Rolar ' + b.nome + ' com desvantagem', ' data-id="' + b.id + '"') +
          '<button type="button" class="fch-btn-rolar" data-acao="rolar" data-id="' + b.id +
          '" title="Rolar ' + esc(b.nome) + ' (' + b.dado + ' ' + bonus + ')">⚄ Rolar</button>' +
          btnSimbolo('rolar-vantagem', '▲', 'Rolar ' + b.nome + ' com vantagem', ' data-id="' + b.id + '"')) + '</div>';
    } else if (b.tipo === 'contador') {
      corpo = '<div class="fch-contador"><span class="fch-simbolo">' + esc(b.simbolo) + '</span><strong>' +
        esc(b.nome) + '</strong><span class="fch-contador-num">' + b.valor + '</span>' +
        (leitura ? '' : btnSimbolo('contador-menos', '−', 'Diminuir ' + b.nome, ' data-id="' + b.id + '"') +
          btnSimbolo('contador-mais', '+', 'Aumentar ' + b.nome, ' data-id="' + b.id + '"')) + '</div>';
    } else if (b.tipo === 'texto') {
      corpo = (b.titulo ? '<strong>' + esc(b.titulo) + '</strong>' : '') +
        '<p class="fch-texto">' + esc(b.texto || '—') + '</p>';
    } else if (b.tipo === 'magia') {
      const f = fichaAlheia ? fichaAlheia.ficha : ficha;
      const recurso = L.recursoDaMagia(f, b);
      const meta = [b.alcance && 'Alcance: ' + b.alcance, b.area && 'Área: ' + b.area,
        b.duracao && 'Duração: ' + b.duracao,
        b.roll && 'Rolagem: ' + b.roll.dice + (b.roll.modifier ? (b.roll.modifier > 0 ? '+' : '') + b.roll.modifier : ''),
      ].filter(Boolean).join(' · ');
      corpo = '<div class="fch-magia-topo"><span class="fch-simbolo">' + (b.kind === 'habilidade' ? '⚔' : '✦') +
        '</span><strong>' + esc(b.nome) + '</strong>' +
        (leitura ? (b.favorito ? '<span class="fch-fav" title="Favorita">★</span>' : '') :
          btnSimbolo('favorito', b.favorito ? '★' : '☆', b.favorito ? 'Desfavoritar' : 'Favoritar',
            ' data-id="' + b.id + '" class="fch-btn-simbolo fch-fav-btn"')) +
        '<span class="fch-custo">' + (b.custo > 0
          ? b.custo + (recurso ? ' ' + esc(recurso.simbolo || '') + ' ' + esc(recurso.nome) : ' (sem recurso ligado)')
          : 'sem custo') + '</span></div>' +
        (b.descricao ? '<p class="fch-texto">' + esc(b.descricao) + '</p>' : '') +
        (meta ? '<p class="fch-meta">' + esc(meta) + '</p>' : '') +
        (leitura ? '' : '<button type="button" class="fch-btn-usar" data-acao="usar-magia" data-id="' + b.id +
          '" title="Usar ' + esc(b.nome) + '">Usar</button>');
    }
    return '<section class="fch-bloco fch-bloco-' + b.tipo + '" data-bloco="' + b.id + '">' + controles + corpo + '</section>';
  }

  function renderFicha() {
    const leitura = !!fichaAlheia;
    const f = leitura ? fichaAlheia.ficha : ficha;
    const imagem = imagemDoRetrato(f);
    const temMagia = f.blocos.some((b) => b.tipo === 'magia');
    conteudo().innerHTML =
      '<header class="fch-cabecalho">' +
        '<button type="button" class="fch-retrato" data-acao="' + (leitura ? 'nada' : 'gerador') + '" ' +
          'title="' + (leitura ? esc(f.nome) : 'Criar/editar retrato no gerador') + '" aria-label="Retrato do personagem">' +
          (imagem ? '<img alt="" src="' + imagem + '">' : '<span class="fch-retrato-vazio">☺</span>') + '</button>' +
        '<div class="fch-cabecalho-meio">' +
          (leitura ? '<strong class="fch-nome-leitura">' + esc(f.nome) + '</strong>' +
            '<span class="fch-meta">Ficha de outro jogador — só leitura</span>'
          : '<input class="fch-nome" data-campo="nome" value="' + esc(f.nome) + '" maxlength="80" ' +
            'aria-label="Nome do personagem" placeholder="Nome do personagem">') +
        '</div>' +
        btnSimbolo('fechar', '✕', 'Fechar ficha') +
      '</header>' +
      (leitura ? '' :
        '<div class="fch-acoes-topo">' +
          '<button type="button" class="fch-btn" data-acao="colocar-na-mesa" title="Criar o token deste personagem na cena ao vivo">⬤ Colocar na mesa</button>' +
          btnSimbolo('gerador', '✿', 'Gerador de personagem (corpo inteiro)') +
          '<label class="fch-btn-simbolo fch-foto-label" title="Usar uma foto como retrato" aria-label="Usar uma foto como retrato">▣' +
            '<input type="file" accept="image/*" data-campo="foto" hidden></label>' +
          btnSimbolo('modelos', '▦', 'Modelos de ficha') +
        '</div>') +
      (temMagia ?
        '<div class="fch-busca-magia"><input type="search" data-campo="busca-magia" value="' + esc(buscaMagia) +
        '" placeholder="Buscar magia ou habilidade…" aria-label="Buscar magia ou habilidade">' +
        btnSimbolo('so-favoritas', soFavoritas ? '★' : '☆', 'Mostrar só favoritas') + '</div>' : '') +
      '<div class="fch-blocos">' +
        (f.blocos.length ? f.blocos.map((b, i) => htmlBloco(b, i, f.blocos.length, leitura)).join('')
          : '<p class="fch-vazio">Ficha em branco. Toque no + para adicionar barra, atributo, contador, texto ou magia — do seu jeito, sem sistema imposto.</p>') +
      '</div>' +
      (leitura ? '' : '<button type="button" class="fch-btn-adicionar" data-acao="adicionar" ' +
        'title="Adicionar bloco" aria-label="Adicionar bloco">+</button>');
    aplicarFiltroMagia();
    ligarArrasto();
  }

  function aplicarFiltroMagia() {
    const termo = buscaMagia.trim().toLowerCase();
    conteudo().querySelectorAll('[data-bloco]').forEach((el) => {
      const f = fichaAlheia ? fichaAlheia.ficha : ficha;
      const b = f.blocos.find((x) => x.id === el.dataset.bloco);
      let mostrar = true;
      if (b && b.tipo === 'magia') {
        if (soFavoritas && !b.favorito) mostrar = false;
        if (termo && !(b.nome + ' ' + b.descricao).toLowerCase().includes(termo)) mostrar = false;
      } else if (termo || soFavoritas) mostrar = false;
      el.style.display = mostrar ? '' : 'none';
    });
  }

  function cabecalhoSimples(titulo) {
    return '<header class="fch-cabecalho">' + btnSimbolo('voltar', '←', 'Voltar para a ficha') +
      '<strong class="fch-titulo">' + esc(titulo) + '</strong>' + btnSimbolo('fechar', '✕', 'Fechar') + '</header>';
  }

  function renderAdicionar() {
    const tipos = [
      ['barra', '♥', 'Barra', 'Vida, energia… símbolo, cor, valor e máximo'],
      ['atributo', '⚄', 'Atributo', 'Nome + dado (d4–d20) + bônus; tocar rola'],
      ['contador', '◆', 'Contador', 'Número com + e −'],
      ['texto', '¶', 'Texto livre', 'Anotações do personagem'],
      ['magia', '✦', 'Magia / habilidade', 'Custo, recurso, alcance e rolagem'],
    ];
    conteudo().innerHTML = cabecalhoSimples('Adicionar bloco') +
      '<div class="fch-menu-tipos">' + tipos.map((t) =>
        '<button type="button" class="fch-tipo" data-acao="novo-bloco" data-tipo="' + t[0] + '">' +
        '<span class="fch-simbolo">' + t[1] + '</span><span><strong>' + t[2] + '</strong>' +
        '<small>' + t[3] + '</small></span></button>').join('') + '</div>';
  }

  function renderModelos() {
    conteudo().innerHTML = cabecalhoSimples('Modelos de ficha') +
      '<p class="fch-meta">O modelo em branco é o principal: nenhum sistema é imposto. Os outros são só um ponto de partida genérico.</p>' +
      '<div class="fch-menu-tipos">' + L.modelos().map((m) =>
        '<button type="button" class="fch-tipo" data-acao="aplicar-modelo" data-modelo="' + m.id + '">' +
        '<span class="fch-simbolo">' + (m.id === 'branco' ? '▢' : m.id === 'criatura' ? '☾' : '☺') + '</span>' +
        '<span><strong>' + esc(m.nome) + '</strong><small>' + esc(m.descricao) + '</small></span></button>').join('') +
      '</div>';
  }

  function campo(rotulo, inner) { return '<label class="fch-campo"><span>' + esc(rotulo) + '</span>' + inner + '</label>'; }
  const inputTexto = (nome, valor, extra) => '<input data-editar="' + nome + '" value="' + esc(valor || '') + '"' + (extra || '') + '>';
  const inputNumero = (nome, valor, extra) => '<input type="number" data-editar="' + nome + '" value="' + esc(valor) + '"' + (extra || '') + '>';

  function renderEditar() {
    const b = ficha.blocos.find((x) => x.id === editandoId);
    if (!b) { visao = 'ficha'; return renderFicha(); }
    let campos = '';
    if (b.tipo === 'barra') {
      campos = campo('Nome', inputTexto('nome', b.nome)) +
        campo('Símbolo', '<div class="fch-simbolos">' + L.SIMBOLOS.map((s) =>
          '<button type="button" class="fch-simbolo-opcao' + (b.simbolo === s ? ' sel' : '') +
          '" data-acao="simbolo" data-simbolo="' + s + '" title="Símbolo ' + s + '">' + s + '</button>').join('') + '</div>') +
        campo('Cor', '<input type="color" data-editar="cor" value="' + b.cor + '">') +
        campo('Valor atual', inputNumero('valor', b.valor, ' min="0"')) +
        campo('Máximo', inputNumero('max', b.max, ' min="1"'));
    } else if (b.tipo === 'atributo') {
      campos = campo('Nome', inputTexto('nome', b.nome)) +
        campo('Dado', '<select data-editar="dado">' + L.DADOS.map((d) =>
          '<option value="' + d + '"' + (b.dado === d ? ' selected' : '') + '>' + d + '</option>').join('') + '</select>') +
        campo('Bônus', inputNumero('bonus', b.bonus));
    } else if (b.tipo === 'contador') {
      campos = campo('Nome', inputTexto('nome', b.nome)) +
        campo('Símbolo', '<div class="fch-simbolos">' + L.SIMBOLOS.map((s) =>
          '<button type="button" class="fch-simbolo-opcao' + (b.simbolo === s ? ' sel' : '') +
          '" data-acao="simbolo" data-simbolo="' + s + '" title="Símbolo ' + s + '">' + s + '</button>').join('') + '</div>') +
        campo('Valor', inputNumero('valor', b.valor));
    } else if (b.tipo === 'texto') {
      campos = campo('Título', inputTexto('titulo', b.titulo)) +
        campo('Texto', '<textarea data-editar="texto" rows="6">' + esc(b.texto) + '</textarea>');
    } else if (b.tipo === 'magia') {
      const recursos = ficha.blocos.filter((x) => x.tipo === 'barra' || x.tipo === 'contador');
      campos = campo('Nome', inputTexto('nome', b.nome)) +
        campo('Tipo', '<select data-editar="kind">' +
          '<option value="magia"' + (b.kind === 'magia' ? ' selected' : '') + '>Magia</option>' +
          '<option value="habilidade"' + (b.kind === 'habilidade' ? ' selected' : '') + '>Habilidade</option></select>') +
        campo('Descrição', '<textarea data-editar="descricao" rows="4">' + esc(b.descricao) + '</textarea>') +
        campo('Custo', inputNumero('custo', b.custo, ' min="0"')) +
        campo('Recurso que paga o custo', '<select data-editar="resourceBlockId">' +
          '<option value="">— nenhum —</option>' + recursos.map((r) =>
            '<option value="' + r.id + '"' + (b.resourceBlockId === r.id ? ' selected' : '') + '>' +
            esc((r.simbolo || '') + ' ' + r.nome) + '</option>').join('') + '</select>') +
        campo('Alcance', inputTexto('alcance', b.alcance, ' placeholder="ex.: 9 m, toque"')) +
        campo('Área', inputTexto('area', b.area, ' placeholder="ex.: esfera 3 m"')) +
        campo('Duração', inputTexto('duracao', b.duracao, ' placeholder="ex.: instantânea, 1 min"')) +
        campo('Rolagem ao usar (opcional)', '<span class="fch-rolagem-linha">' +
          '<input data-editar="roll-dice" value="' + esc(b.roll ? b.roll.dice : '') + '" placeholder="ex.: 2d6 (vazio = sem rolagem)">' +
          '<input type="number" data-editar="roll-modifier" value="' + (b.roll ? b.roll.modifier : 0) + '" aria-label="Modificador da rolagem">' +
          '<select data-editar="roll-mode" aria-label="Modo da rolagem">' +
          ['normal', 'vantagem', 'desvantagem'].map((m) => '<option value="' + m + '"' +
            (b.roll && b.roll.mode === m ? ' selected' : '') + '>' + m + '</option>').join('') + '</select></span>');
    }
    conteudo().innerHTML = cabecalhoSimples('Editar bloco') +
      '<form class="fch-form" data-form-editar>' + campos +
      '<button type="submit" class="fch-btn fch-btn-primario">Salvar bloco</button></form>';
    conteudo().querySelector('[data-form-editar]').addEventListener('submit', (e) => {
      e.preventDefault(); salvarEdicao(b);
    });
  }

  function salvarEdicao(b) {
    const dados = {};
    conteudo().querySelectorAll('[data-editar]').forEach((el) => { dados[el.dataset.editar] = el.value; });
    const simboloSel = conteudo().querySelector('.fch-simbolo-opcao.sel');
    if (simboloSel) dados.simbolo = simboloSel.dataset.simbolo;
    Object.assign(b, dados);
    ['valor', 'max', 'bonus', 'custo'].forEach((k) => { if (k in b) b[k] = Number(b[k]); });
    if (b.tipo === 'magia') {
      b.roll = dados['roll-dice'] && dados['roll-dice'].trim()
        ? { dice: dados['roll-dice'].trim(), modifier: Number(dados['roll-modifier']) || 0, mode: dados['roll-mode'] }
        : null;
      delete b['roll-dice']; delete b['roll-modifier']; delete b['roll-mode'];
      if (!b.resourceBlockId) b.resourceBlockId = null;
    }
    const indice = ficha.blocos.findIndex((x) => x.id === b.id);
    ficha.blocos[indice] = L.normalizarBloco(b);
    const validacao = L.validarBloco(ficha.blocos[indice]);
    if (!validacao.ok) toast('Confira o bloco: ' + validacao.erros.join('; '));
    visao = 'ficha'; salvar(); renderFicha();
  }

  /* ---------- render: gerador ---------- */
  const ROTULOS = { especie: 'Espécie', pele: 'Tom de pele / cor', corpo: 'Corpo', cabelo: 'Cabelo',
    cabeloCor: 'Cor do cabelo', roupa: 'Roupa', roupaCor: 'Cor da roupa', cabeca: 'Cabeça',
    capa: 'Capa', arma: 'Arma (mão direita)', mao2: 'Outra mão', oculos: 'Óculos',
    extras: 'Extras', expressao: 'Expressão', pose: 'Pose', fundo: 'Fundo' };
  const ehPaleta = (k) => ['pele', 'cabeloCor', 'roupaCor', 'capa'].includes(k);

  function controleGerador(chave) {
    if (chave === 'extras') {
      return '<div class="fch-opcoes">' + L.OPCOES.extras.map((o) =>
        '<button type="button" class="fch-chip' + (configGerador.extras.includes(o.id) ? ' sel' : '') +
        '" data-gerador-extra="' + o.id + '" aria-pressed="' + configGerador.extras.includes(o.id) + '">' +
        esc(o.nome) + '</button>').join('') + '</div>';
    }
    if (ehPaleta(chave)) {
      const opcoes = chave === 'capa' ? L.OPCOES.capa : L.OPCOES[chave];
      return '<div class="fch-cores">' + opcoes.map((o) => o.id === 'nenhuma'
        ? '<button type="button" class="fch-cor fch-cor-nenhuma' + (configGerador[chave] === o.id ? ' sel' : '') +
          '" data-gerador="' + chave + '" data-valor="' + o.id + '" title="' + esc(o.nome) + '" aria-label="' + esc(o.nome) + '">∅</button>'
        : '<button type="button" class="fch-cor' + (configGerador[chave] === o.id ? ' sel' : '') +
          '" data-gerador="' + chave + '" data-valor="' + o.id + '" title="' + esc(o.nome) +
          '" aria-label="' + esc(o.nome) + '" style="background:' + o.hex + '"></button>').join('') + '</div>';
    }
    return '<div class="fch-opcoes">' + L.OPCOES[chave].map((o) =>
      '<button type="button" class="fch-chip' + (configGerador[chave] === o.id ? ' sel' : '') +
      '" data-gerador="' + chave + '" data-valor="' + o.id + '" aria-pressed="' +
      (configGerador[chave] === o.id) + '">' + esc(o.nome) + '</button>').join('') + '</div>';
  }

  function atualizarPreviaGerador() {
    const svg = L.gerarSVGPersonagem(configGerador);
    const grande = conteudo().querySelector('.fch-previa-grande');
    const token = conteudo().querySelector('.fch-previa-token');
    if (grande) grande.innerHTML = svg;
    if (token) token.innerHTML = svg;
  }

  function renderGerador() {
    const gosma = configGerador.especie === 'gosma';
    const secoes = ['especie', 'pele', 'corpo', 'cabelo', 'cabeloCor', 'roupa', 'roupaCor', 'cabeca',
      'capa', 'arma', 'mao2', 'oculos', 'extras', 'expressao', 'pose', 'fundo']
      .filter((k) => !(gosma && ['corpo', 'cabelo', 'cabeloCor', 'roupa', 'roupaCor'].includes(k)));
    conteudo().innerHTML = cabecalhoSimples('Gerador de personagem') +
      '<div class="fch-previas"><div class="fch-previa-grande" aria-label="Prévia do personagem"></div>' +
      '<div class="fch-previa-lado"><div class="fch-previa-token" title="Como fica no tamanho do token"></div>' +
      '<span class="fch-meta">tamanho do token</span>' +
      '<div class="fch-previa-acoes">' +
        btnSimbolo('aleatorio', '⚄', 'Personagem aleatório') +
        btnSimbolo('exportar-png', '⬇', 'Exportar PNG transparente') +
      '</div></div></div>' +
      '<div class="fch-presets"><span class="fch-meta">Prontos:</span>' + L.PRESETS.map((p) =>
        '<button type="button" class="fch-chip" data-preset="' + p.id + '">' + esc(p.nome) + '</button>').join('') + '</div>' +
      secoes.map((k, i) => '<details class="fch-secao"' + (i < 3 ? ' open' : '') + '><summary>' +
        esc(ROTULOS[k]) + '</summary>' + controleGerador(k) + '</details>').join('') +
      '<div class="fch-gerador-rodape">' +
        '<button type="button" class="fch-btn fch-btn-primario" data-acao="salvar-retrato">Usar como retrato e token</button>' +
        '<label class="fch-btn fch-foto-label-texto" title="Usar uma foto importada em vez do desenho">▣ Foto importada' +
          '<input type="file" accept="image/*" data-campo="foto" hidden></label>' +
      '</div>';
    atualizarPreviaGerador();
  }

  function render() {
    if (visao === 'gerador') renderGerador();
    else if (visao === 'editar') renderEditar();
    else if (visao === 'adicionar') renderAdicionar();
    else if (visao === 'modelos') renderModelos();
    else renderFicha();
  }

  /* ---------- ações ---------- */
  async function rolarAtributo(b, modo) {
    try {
      await api('roll', L.converterRolagem('1' + b.dado, b.bonus, modo, b.nome));
    } catch (e) { toast('Não consegui rolar ' + b.nome + ': ' + (e && e.message ? e.message : 'erro')); }
  }
  async function usarMagia(b) {
    const checagem = L.podeUsarMagia(ficha, b);
    if (!checagem.ok) { toast(checagem.motivo); return; }
    const saldoAntes = checagem.recurso ? checagem.recurso.valor : null;
    try {
      await flushSalvar(); // servidor valida saldo sobre a ficha salva
      await api('spell.use', { name: b.nome, cost: b.custo, resourceBlockId: b.resourceBlockId,
        roll: b.roll ? L.converterRolagem(b.roll.dice, b.roll.modifier, b.roll.mode, b.nome) : null });
      toast(b.nome + ' usada!');
      // Servidor já debitou em blocks[].value. Se o estado novo ainda não
      // chegou, debita local e sincroniza; se já chegou, não debita de novo.
      const recursoAgora = L.recursoDaMagia(ficha, b);
      if (recursoAgora && saldoAntes !== null && recursoAgora.valor === saldoAntes && b.custo > 0) {
        ficha = L.gastarRecurso(ficha, b).ficha;
        salvar();
      }
      renderFicha();
    } catch (e) {
      const msg = e && e.message ? e.message : 'erro';
      if (/saldo|insuficiente|recurso/i.test(msg) && checagem.recurso) {
        toast('Saldo insuficiente: ' + b.nome + ' custa ' + b.custo + ' de ' +
          checagem.recurso.nome + ' e você tem ' + checagem.saldo + '.');
      } else toast('Não consegui usar ' + b.nome + ': ' + msg);
    }
  }

  function importarFoto(arquivo) {
    if (!arquivo) return;
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => {
      const max = 512, escala = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * escala); canvas.height = Math.round(img.height * escala);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      ficha.retrato = { tipo: 'foto', imagem: canvas.toDataURL('image/jpeg', 0.85),
        config: ficha.retrato.config || null };
      salvar(); visao = 'ficha'; renderFicha();
      toast('Foto virou o retrato do personagem.');
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('Não consegui ler essa foto.'); };
    img.src = url;
  }

  function exportarPNG() {
    const cfg = Object.assign({}, configGerador, { fundo: 'transparente' });
    const svg = L.gerarSVGPersonagem(cfg);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 600; canvas.height = 780;
      canvas.getContext('2d').drawImage(img, 0, 0, 600, 780);
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = (ficha.nome || 'personagem').replace(/[^\wÀ-ÿ -]/g, '').trim() + '.png';
      a.click();
      toast('PNG transparente exportado.');
    };
    img.onerror = () => toast('Não consegui exportar o PNG.');
    img.src = L.svgParaDataUrl(svg);
  }

  function aoClicar(e) {
    const alvo = e.target.closest('[data-acao],[data-gerador],[data-gerador-extra],[data-preset]');
    if (!alvo) return;
    if (alvo.dataset.preset) {
      const preset = L.PRESETS.find((p) => p.id === alvo.dataset.preset);
      if (preset) { configGerador = L.normalizarConfig(Object.assign({}, configGerador, preset.config)); renderGerador(); }
      return;
    }
    if (alvo.dataset.geradorExtra) {
      const id = alvo.dataset.geradorExtra;
      configGerador.extras = configGerador.extras.includes(id)
        ? configGerador.extras.filter((x) => x !== id) : configGerador.extras.concat(id);
      alvo.classList.toggle('sel'); atualizarPreviaGerador(); return;
    }
    if (alvo.dataset.gerador) {
      const chave = alvo.dataset.gerador;
      const mudouEspecie = chave === 'especie' && configGerador.especie !== alvo.dataset.valor;
      configGerador[chave] = alvo.dataset.valor;
      if (mudouEspecie) return renderGerador();
      alvo.parentElement.querySelectorAll('.sel').forEach((el) => el.classList.remove('sel'));
      alvo.classList.add('sel'); atualizarPreviaGerador(); return;
    }
    const acao = alvo.dataset.acao, id = alvo.dataset.id;
    const bloco = id && ficha ? ficha.blocos.find((b) => b.id === id) : null;
    const indice = bloco ? ficha.blocos.indexOf(bloco) : -1;
    switch (acao) {
      case 'fechar': fechar(); break;
      case 'voltar': visao = 'ficha'; renderFicha(); break;
      case 'gerador': abrirGerador(); break;
      case 'adicionar': visao = 'adicionar'; renderAdicionar(); break;
      case 'modelos': visao = 'modelos'; renderModelos(); break;
      case 'colocar-na-mesa': colocarNaMesa(); break;
      case 'novo-bloco': {
        const novo = L.criarBloco(alvo.dataset.tipo);
        ficha.blocos.push(novo); salvar();
        editandoId = novo.id; visao = 'editar'; renderEditar(); break;
      }
      case 'aplicar-modelo': {
        const modelo = L.modelos().find((m) => m.id === alvo.dataset.modelo);
        if (!modelo) break;
        if (ficha.blocos.length && !window.confirm('Trocar os blocos atuais pelo modelo "' + modelo.nome + '"?')) break;
        ficha.blocos = modelo.blocos(); salvar(); visao = 'ficha'; renderFicha();
        toast('Modelo "' + modelo.nome + '" aplicado.'); break;
      }
      case 'editar': editandoId = id; visao = 'editar'; renderEditar(); break;
      case 'remover':
        if (bloco && window.confirm('Remover "' + (bloco.nome || bloco.titulo || 'bloco') + '" da ficha?')) {
          ficha.blocos.splice(indice, 1); salvar(); renderFicha();
        } break;
      case 'subir': ficha.blocos = L.moverBloco(ficha.blocos, indice, indice - 1); salvar(); renderFicha(); break;
      case 'descer': ficha.blocos = L.moverBloco(ficha.blocos, indice, indice + 1); salvar(); renderFicha(); break;
      case 'barra-mais': bloco.valor = Math.min(bloco.max, bloco.valor + 1); salvar(); renderFicha(); break;
      case 'barra-menos': bloco.valor = Math.max(0, bloco.valor - 1); salvar(); renderFicha(); break;
      case 'contador-mais': bloco.valor += 1; salvar(); renderFicha(); break;
      case 'contador-menos': bloco.valor -= 1; salvar(); renderFicha(); break;
      case 'favorito': bloco.favorito = !bloco.favorito; salvar(); renderFicha(); break;
      case 'so-favoritas': soFavoritas = !soFavoritas; renderFicha(); break;
      case 'rolar': rolarAtributo(bloco, 'normal'); break;
      case 'rolar-vantagem': rolarAtributo(bloco, 'vantagem'); break;
      case 'rolar-desvantagem': rolarAtributo(bloco, 'desvantagem'); break;
      case 'usar-magia': usarMagia(bloco); break;
      case 'simbolo':
        conteudo().querySelectorAll('.fch-simbolo-opcao').forEach((el) => el.classList.remove('sel'));
        alvo.classList.add('sel'); break;
      case 'aleatorio': configGerador = L.configAleatoria(); renderGerador(); break;
      case 'exportar-png': exportarPNG(); break;
      case 'salvar-retrato': {
        ficha.retrato = { tipo: 'gerador',
          imagem: L.svgParaDataUrl(L.gerarSVGPersonagem(configGerador)),
          config: L.clone(configGerador) };
        salvar(); visao = 'ficha'; renderFicha();
        toast('Retrato salvo. Use "Colocar na mesa" para criar o token.'); break;
      }
      default: break;
    }
  }

  function aoDigitar(e) {
    if (e.target.dataset.campo === 'nome') { ficha.nome = e.target.value; salvar(); }
    if (e.target.dataset.campo === 'busca-magia') { buscaMagia = e.target.value; aplicarFiltroMagia(); }
  }
  function aoMudar(e) {
    if (e.target.dataset.campo === 'foto') importarFoto(e.target.files && e.target.files[0]);
  }

  /* ---------- arrastar blocos (mouse + toque via Pointer Events) ---------- */
  function ligarArrasto() {
    if (fichaAlheia) return;
    conteudo().querySelectorAll('[data-arrastar]').forEach((alca) => {
      alca.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        const el = alca.closest('[data-bloco]');
        const lista = conteudo().querySelector('.fch-blocos');
        const itens = Array.from(lista.querySelectorAll('[data-bloco]'))
          .filter((x) => x.style.display !== 'none');
        const de = itens.indexOf(el);
        const y0 = e.clientY, altura = el.offsetHeight;
        let para = de;
        el.classList.add('arrastando');
        alca.setPointerCapture(e.pointerId);
        const mover = (ev) => {
          const dy = ev.clientY - y0;
          el.style.transform = 'translateY(' + dy + 'px)';
          para = L.clamp(de + Math.round(dy / Math.max(altura, 1)), 0, itens.length - 1);
          itens.forEach((item, i) => {
            if (item === el) return;
            item.style.transform = (de < para && i > de && i <= para) ? 'translateY(' + (-altura) + 'px)'
              : (de > para && i < de && i >= para) ? 'translateY(' + altura + 'px)' : '';
          });
        };
        const soltar = () => {
          alca.removeEventListener('pointermove', mover);
          alca.removeEventListener('pointerup', soltar);
          alca.removeEventListener('pointercancel', soltar);
          if (para !== de) {
            const idsVisiveis = itens.map((x) => x.dataset.bloco);
            const idMovido = idsVisiveis[de];
            const deReal = ficha.blocos.findIndex((b) => b.id === idMovido);
            const idDestino = idsVisiveis[para];
            const paraReal = ficha.blocos.findIndex((b) => b.id === idDestino);
            ficha.blocos = L.moverBloco(ficha.blocos, deReal, paraReal);
            salvar();
          }
          renderFicha();
        };
        alca.addEventListener('pointermove', mover);
        alca.addEventListener('pointerup', soltar);
        alca.addEventListener('pointercancel', soltar);
      });
    });
  }

  if (!document.querySelector('link[href*="ficha.css"]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = '/css/ficha.css';
    document.head.appendChild(link);
  }
  window.FichaToken = { abrirFicha, abrirGerador, tokenDoPersonagem, abrirFichaDe, renderToken };
  registrarOnState();
}
