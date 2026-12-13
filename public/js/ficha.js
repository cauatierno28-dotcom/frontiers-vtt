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
        tipo: ['gerador', 'foto', 'imagem'].includes(r.tipo) ? r.tipo : 'nenhum',
        imagem: typeof r.imagem === 'string' && r.imagem.length <= 900000 ? r.imagem : '',
        origem: typeof r.origem === 'string' && r.origem.length <= 900000 ? r.origem : '',
        ajuste: normalizarAjusteImagem(r.ajuste),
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

  /* ================= GERADOR DE PERSONAGEM (SVG por camadas) =================
     Espírito Picrew: chibi de corpo inteiro, muitas opções por categoria,
     arte própria desenhada em SVG (sem copiar arte de terceiros). */
  const cor = (id, nome, hex) => ({ id, nome, hex });
  const PALETAS = {
    pele: [cor('p1', 'Bem clara', '#ffe3c2'), cor('p2', 'Clara', '#f6c88f'), cor('p3', 'Morena clara', '#e8b07a'),
      cor('p4', 'Morena', '#c98a52'), cor('p5', 'Escura', '#96603a'), cor('p6', 'Bem escura', '#684226'),
      cor('verde', 'Verde fantasia', '#9ccb7e'), cor('azul', 'Azul fantasia', '#93bce8'),
      cor('roxo', 'Roxo fantasia', '#b79ae0'), cor('rosa', 'Rosa fantasia', '#f4b8cf'),
      cor('cinza', 'Cinza fantasia', '#b4b4be'), cor('gosma', 'Gosma roxa escura', '#2e1a47')],
    cabelo: [cor('preto', 'Preto', '#2a2438'), cor('castanho', 'Castanho', '#6b4429'), cor('loiro', 'Loiro', '#f0d47c'),
      cor('ruivo', 'Ruivo', '#d96f3f'), cor('branco', 'Branco', '#f4f1fa'), cor('cinza', 'Cinza', '#a9a9b8'),
      cor('azul', 'Azul', '#4a7de0'), cor('roxo', 'Roxo', '#8b5cf6'), cor('rosa', 'Rosa', '#f49ac1'),
      cor('verde', 'Verde', '#4cb877'), cor('vermelho', 'Vermelho', '#d64545'), cor('turquesa', 'Turquesa', '#3fc1c9')],
    roupa: [cor('roxo', 'Roxo', '#6d43b8'), cor('preto', 'Preto', '#2c2838'), cor('azul', 'Azul', '#35579e'),
      cor('vermelho', 'Vermelho', '#b03a3a'), cor('floresta', 'Verde floresta', '#35704a'), cor('cobre', 'Cobre', '#c47b42'),
      cor('branco', 'Branco', '#f0ebf7'), cor('amarelo', 'Amarelo', '#e8b84b'), cor('rosa', 'Rosa', '#dd84ae'),
      cor('cinza', 'Cinza', '#777d8c'), cor('marrom', 'Marrom', '#7d5636'), cor('turquesa', 'Turquesa', '#2f9aa5')],
    olhos: [cor('castanho', 'Castanho', '#6b4429'), cor('preto', 'Preto', '#2a2438'), cor('azul', 'Azul', '#3a6fd8'),
      cor('verde', 'Verde', '#2f9e5f'), cor('roxo', 'Roxo', '#8b5cf6'), cor('rosa', 'Rosa', '#e87fb0'),
      cor('vermelho', 'Vermelho', '#c0392b'), cor('dourado', 'Dourado', '#d9a441'), cor('cinza', 'Cinza', '#8a93a8'),
      cor('turquesa', 'Turquesa', '#2fb3c9')],
  };
  const op = (id, nome) => ({ id, nome });
  const OPCOES = {
    especie: [op('humano', 'Humano'), op('gosma', 'Gosma')],
    pele: PALETAS.pele, cabeloCor: PALETAS.cabelo, roupaCor: PALETAS.roupa, capaCor: PALETAS.roupa,
    detalheCor: PALETAS.roupa, olhosCor: PALETAS.olhos,
    corpo: [op('normal', 'Normal'), op('magro', 'Magro'), op('forte', 'Forte'), op('baixo', 'Baixinho')],
    olhos: [op('redondos', 'Redondos'), op('puxados', 'Puxados'), op('caidos', 'Caídos'),
      op('brilhantes', 'Brilhantes'), op('fechados', 'Fechados felizes'), op('piscando', 'Piscando'),
      op('serios', 'Sérios'), op('coracao', 'Coração'), op('estrela', 'Estrela'),
      op('espiral', 'Espiral tonta'), op('meia-lua', 'Meia-lua')],
    boca: [op('sorriso', 'Sorriso'), op('aberta', 'Aberta feliz'), op('gato', 'Boca de gato'),
      op('seria', 'Séria'), op('o', 'Surpresa (o)'), op('lingua', 'Língua de fora'),
      op('dente', 'Dentinho'), op('triste', 'Triste'), op('risada', 'Risada'),
      op('beijo', 'Beijo'), op('confiante', 'Sorriso confiante')],
    sobrancelha: [op('normal', 'Normal'), op('brava', 'Brava'), op('triste', 'Triste'),
      op('levantada', 'Levantada'), op('grossa', 'Grossa'), op('nenhuma', 'Nenhuma')],
    cabelo: [op('franja', 'Franja'), op('curto', 'Curto'), op('franja-reta', 'Franja reta'),
      op('lateral', 'Lateral'), op('cacheado', 'Cacheado'), op('espetado', 'Espetado'),
      op('moicano', 'Moicano'), op('coque', 'Coque'), op('dois-coques', 'Dois coques'),
      op('rabo', 'Rabo de cavalo'), op('raspado', 'Raspado'), op('careca', 'Careca'),
      op('ondulado-curto', 'Ondulado curto'), op('franja-cortina', 'Franja cortina'),
      op('baguncado', 'Bagunçado fofo')],
    cabeloTras: [op('nenhum', 'Nada atrás'), op('curto', 'Curto atrás'), op('longo', 'Longo'),
      op('ondulado', 'Ondulado longo'), op('tranca', 'Trança'), op('duas-trancas', 'Duas tranças')],
    roupa: [op('casual', 'Casual'), op('moletom', 'Moletom'), op('jaqueta', 'Jaqueta'),
      op('terno', 'Terno'), op('vestido', 'Vestido'), op('tunica', 'Túnica'),
      op('armadura', 'Armadura leve'), op('manto', 'Manto de mago'), op('explorador', 'Explorador'),
      op('nobre', 'Nobre'), op('tunica-longa', 'Túnica longa'), op('pijama', 'Pijama'),
      op('kimono', 'Kimono'), op('aventureiro', 'Aventureiro')],
    cabeca: [op('nenhum', 'Nada'), op('laco', 'Laço'), op('flor', 'Flor'), op('bone', 'Boné'),
      op('fones', 'Fones'), op('chapeu-mago', 'Chapéu de mago'), op('capuz', 'Capuz'),
      op('coroa', 'Coroa'), op('tiara', 'Tiara'), op('chifres', 'Chifres'),
      op('orelhas-elfo', 'Orelhas de elfo'), op('orelhas-gato', 'Orelhas de gato'), op('bandana', 'Bandana'),
      op('orelhas-coelho', 'Orelhas de coelho'), op('antenas', 'Anteninhas'), op('chapeu-bruxa', 'Chapéu de bruxa')],
    capa: [op('nenhuma', 'Sem capa')].concat(PALETAS.roupa),
    arma: [op('nenhuma', 'Sem item'), op('espada', 'Espada'), op('cajado', 'Cajado'), op('arco', 'Arco'),
      op('machado', 'Machado'), op('adaga', 'Adaga'), op('varinha', 'Varinha'), op('flor-item', 'Flor'),
      op('violao', 'Violão'), op('guarda-chuva', 'Guarda-chuva'), op('lanterna-mao', 'Lanterna')],
    mao2: [op('nenhum', 'Mão livre'), op('escudo', 'Escudo'), op('livro', 'Livro'),
      op('tocha', 'Tocha'), op('pocao', 'Poção'), op('pelucia', 'Pelúcia'),
      op('mapa', 'Mapa enrolado'), op('mochila', 'Mochilinha'), op('gatinho', 'Gatinho')],
    oculos: [op('nenhum', 'Sem óculos'), op('redondos', 'Redondos'), op('quadrados', 'Quadrados'),
      op('escuros', 'Escuros'), op('monoculo', 'Monóculo'), op('tapa-olho', 'Tapa-olho')],
    extras: [op('bochechas', 'Bochechas rosadas'), op('sardas', 'Sardas'), op('cicatriz', 'Cicatriz'),
      op('brinco', 'Brincos'), op('cachecol', 'Cachecol'), op('barba', 'Barba'),
      op('band-aid', 'Curativo'), op('pinta', 'Pinta charmosa'), op('colar', 'Colar'),
      op('tatuagem', 'Tatuagem de estrela'), op('piercing', 'Piercing'), op('presilha', 'Presilha')],
    expressao: [op('neutro', 'Neutro'), op('feliz', 'Feliz'), op('bravo', 'Bravo'),
      op('surpreso', 'Surpreso'), op('triste', 'Triste'), op('piscando', 'Piscando')],
    pose: [op('parado', 'Parado'), op('acenando', 'Acenando'), op('batalha', 'Pronto p/ batalha'),
      op('meditando', 'Meditando')],
    fundo: [op('transparente', 'Transparente'), op('circulo', 'Círculo roxo'), op('roxo', 'Roxo escuro'),
      op('rosa', 'Rosa suave'), op('azul', 'Azul noite'), op('verde', 'Verde suave'),
      op('floresta', 'Floresta'), op('noite', 'Noite'), op('por-do-sol', 'Pôr do sol'), op('masmorra', 'Masmorra')],
  };
  const CONFIG_PADRAO = { especie: 'humano', pele: 'p2', corpo: 'normal',
    olhos: 'redondos', olhosCor: 'castanho', boca: 'sorriso', sobrancelha: 'normal',
    cabelo: 'franja', cabeloTras: 'nenhum', cabeloCor: 'castanho',
    roupa: 'casual', roupaCor: 'roxo', detalheCor: 'preto', cabeca: 'nenhum', capa: 'nenhuma',
    arma: 'nenhuma', mao2: 'nenhum', oculos: 'nenhum', extras: ['bochechas'],
    expressao: 'neutro', pose: 'parado', fundo: 'transparente' };

  function normalizarConfig(cfg) {
    const entrada = (cfg && typeof cfg === 'object') ? cfg : {};
    const c = Object.assign({}, CONFIG_PADRAO, entrada);
    /* compat: configs antigas usavam expressao e cabelo longo/trança */
    if (!entrada.olhos && entrada.expressao) {
      const mapa = { feliz: ['fechados', 'aberta', 'normal'], bravo: ['serios', 'seria', 'brava'],
        surpreso: ['redondos', 'o', 'levantada'], triste: ['caidos', 'triste', 'triste'],
        piscando: ['piscando', 'gato', 'normal'], neutro: ['redondos', 'sorriso', 'normal'] };
      const m = mapa[entrada.expressao] || mapa.neutro;
      c.olhos = m[0]; c.boca = m[1]; c.sobrancelha = m[2];
    }
    if (entrada.cabelo === 'longo') { c.cabelo = 'franja'; if (!entrada.cabeloTras) c.cabeloTras = 'longo'; }
    if (entrada.cabelo === 'tranca') { c.cabelo = 'franja'; if (!entrada.cabeloTras) c.cabeloTras = 'tranca'; }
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
    const r = Math.min(255, Math.round(((n >> 16) & 255) * f)),
      g = Math.min(255, Math.round(((n >> 8) & 255) * f)), b = Math.min(255, Math.round((n & 255) * f));
    return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
  };
  const clarear = (hex, f) => {
    const n = parseInt(hex.slice(1), 16);
    const m = (v) => Math.round(v + (255 - v) * f);
    return '#' + [m((n >> 16) & 255), m((n >> 8) & 255), m(n & 255)]
      .map((v) => v.toString(16).padStart(2, '0')).join('');
  };
  const INK = '#241433';
  const contorno = ' stroke="' + INK + '" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';

  const PRESETS = [
    { id: 'ryn', nome: 'Ryn', config: { especie: 'gosma', pele: 'gosma', olhos: 'redondos',
      boca: 'sorriso', cabeca: 'nenhum', fundo: 'transparente', extras: [], oculos: 'nenhum',
      arma: 'nenhuma', mao2: 'nenhum' } },
    { id: 'investigadora', nome: 'Investigadora', config: { especie: 'humano', pele: 'p3',
      olhos: 'puxados', olhosCor: 'roxo', boca: 'gato', cabelo: 'franja-reta', cabeloTras: 'longo',
      cabeloCor: 'preto', roupa: 'jaqueta', roupaCor: 'preto', detalheCor: 'roxo',
      arma: 'nenhuma', mao2: 'livro', extras: ['bochechas', 'brinco'], pose: 'parado' } },
    { id: 'maga', nome: 'Maga roxa', config: { especie: 'humano', pele: 'p2', olhos: 'brilhantes',
      olhosCor: 'roxo', boca: 'aberta', cabelo: 'franja', cabeloTras: 'ondulado', cabeloCor: 'roxo',
      roupa: 'manto', roupaCor: 'roxo', detalheCor: 'preto', cabeca: 'chapeu-mago', capa: 'preto',
      arma: 'cajado', mao2: 'livro', extras: ['bochechas'] } },
    { id: 'guerreiro', nome: 'Guerreiro', config: { especie: 'humano', pele: 'p4', corpo: 'forte',
      olhos: 'serios', olhosCor: 'preto', boca: 'seria', sobrancelha: 'brava', cabelo: 'espetado',
      cabeloCor: 'preto', roupa: 'armadura', roupaCor: 'cinza', arma: 'espada', mao2: 'escudo',
      pose: 'batalha', extras: ['cicatriz'] } },
    { id: 'exploradora', nome: 'Exploradora', config: { especie: 'humano', pele: 'p3',
      olhos: 'redondos', olhosCor: 'verde', boca: 'aberta', cabelo: 'franja', cabeloTras: 'tranca',
      cabeloCor: 'ruivo', roupa: 'explorador', roupaCor: 'floresta', arma: 'arco', mao2: 'tocha',
      extras: ['sardas', 'bochechas'], pose: 'acenando' } },
    { id: 'rainha', nome: 'Rainha', config: { especie: 'humano', pele: 'p5', olhos: 'puxados',
      olhosCor: 'dourado', boca: 'sorriso', cabelo: 'coque', cabeloCor: 'preto', roupa: 'nobre',
      roupaCor: 'vermelho', detalheCor: 'roxo', cabeca: 'coroa', capa: 'vermelho',
      extras: ['brinco', 'colar'] } },
    { id: 'gamer', nome: 'Gamer', config: { especie: 'humano', pele: 'p2', olhos: 'redondos',
      olhosCor: 'castanho', boca: 'dente', cabelo: 'cacheado', cabeloCor: 'castanho',
      roupa: 'moletom', roupaCor: 'roxo', detalheCor: 'preto', cabeca: 'fones',
      extras: ['bochechas'], pose: 'acenando' } },
    { id: 'capuz', nome: 'Capuz misterioso', config: { especie: 'humano', pele: 'p1',
      olhos: 'serios', olhosCor: 'azul', boca: 'seria', cabelo: 'lateral', cabeloCor: 'azul',
      roupa: 'tunica', roupaCor: 'preto', cabeca: 'capuz', arma: 'adaga', extras: [] } },
    { id: 'bruxinha', nome: 'Bruxinha', config: { especie: 'humano', pele: 'p2', olhos: 'estrela',
      olhosCor: 'roxo', boca: 'risada', cabelo: 'franja-cortina', cabeloTras: 'ondulado', cabeloCor: 'roxo',
      roupa: 'vestido', roupaCor: 'preto', detalheCor: 'roxo', cabeca: 'chapeu-bruxa', arma: 'varinha',
      mao2: 'gatinho', extras: ['bochechas', 'presilha'] } },
    { id: 'bardo', nome: 'Bardo', config: { especie: 'humano', pele: 'p4', olhos: 'meia-lua',
      olhosCor: 'dourado', boca: 'confiante', cabelo: 'baguncado', cabeloCor: 'turquesa',
      roupa: 'aventureiro', roupaCor: 'turquesa', detalheCor: 'amarelo', arma: 'violao',
      extras: ['brinco', 'bochechas'], pose: 'acenando' } },
    { id: 'coelhinha', nome: 'Coelhinha', config: { especie: 'humano', pele: 'p1', olhos: 'coracao',
      olhosCor: 'rosa', boca: 'beijo', cabelo: 'dois-coques', cabeloCor: 'rosa', roupa: 'pijama',
      roupaCor: 'rosa', detalheCor: 'branco', cabeca: 'orelhas-coelho', mao2: 'pelucia',
      extras: ['bochechas'] } },
    { id: 'ronin', nome: 'Ronin', config: { especie: 'humano', pele: 'p3', olhos: 'puxados',
      olhosCor: 'preto', boca: 'seria', sobrancelha: 'brava', cabelo: 'coque', cabeloCor: 'preto',
      roupa: 'kimono', roupaCor: 'azul', detalheCor: 'vermelho', arma: 'espada', mao2: 'mapa',
      extras: ['cicatriz'], pose: 'batalha' } },
  ];

  function configAleatoria(rng) {
    const r = typeof rng === 'function' ? rng : Math.random;
    const sorteia = (lista) => lista[Math.floor(r() * lista.length) % lista.length].id;
    const cfg = { especie: r() < 0.1 ? 'gosma' : 'humano' };
    ['pele', 'corpo', 'olhos', 'olhosCor', 'boca', 'sobrancelha', 'cabelo', 'cabeloTras',
     'cabeloCor', 'roupa', 'roupaCor', 'detalheCor', 'cabeca', 'capa', 'arma', 'mao2',
     'oculos', 'pose'].forEach((k) => { cfg[k] = sorteia(OPCOES[k]); });
    if (cfg.especie === 'gosma') cfg.pele = sorteia(PALETAS.pele.slice(6));
    cfg.extras = OPCOES.extras.filter(() => r() < 0.16).map((e) => e.id);
    if (r() < 0.7 && !cfg.extras.includes('bochechas')) cfg.extras.push('bochechas');
    cfg.fundo = 'transparente';
    return normalizarConfig(cfg);
  }

  /* --- Desenho chibi em camadas (arte própria, viewBox 200x260) ---
     Cabeça grande (centro 100,84), corpo pequeno, traço limpo com contorno. */
  function svgFundo(fundo) {
    const solido = { roxo: '#241243', rosa: '#f7d7e6', azul: '#1c2450', verde: '#cfe8d2' };
    if (solido[fundo]) return '<rect width="200" height="260" fill="' + solido[fundo] + '"/>' +
      '<circle cx="100" cy="128" r="88" fill="#ffffff" opacity="0.14"/>';
    if (fundo === 'circulo') return '<circle cx="100" cy="128" r="97" fill="#2a1650"/>' +
      '<circle cx="100" cy="128" r="97" fill="none" stroke="#8b5cf6" stroke-width="5"/>' +
      '<circle cx="100" cy="128" r="82" fill="#ffffff" opacity="0.07"/>';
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
    return '';
  }

  function svgOlho(c, cx, cy, s, corOlho) {
    const x = cx + s * 25, y = cy + 4;
    if (c.olhos === 'fechados' || (c.olhos === 'piscando' && s > 0)) {
      return '<path d="M' + (x - 11) + ' ' + y + ' Q' + x + ' ' + (y - 12) + ' ' + (x + 11) + ' ' + y +
        '" stroke="' + INK + '" stroke-width="4.4" fill="none" stroke-linecap="round"/>';
    }
    if (c.olhos === 'coracao') {
      return '<path d="M' + x + ' ' + (y + 10) + ' C' + (x - 16) + ' ' + (y - 2) + ' ' + (x - 10) + ' ' +
        (y - 14) + ' ' + x + ' ' + (y - 6) + ' C' + (x + 10) + ' ' + (y - 14) + ' ' + (x + 16) + ' ' +
        (y - 2) + ' ' + x + ' ' + (y + 10) + ' Z" fill="#e87fb0"' + contorno + '/>';
    }
    if (c.olhos === 'estrela') {
      return '<path d="M' + x + ' ' + (y - 15) + ' l4 9 10 1.4 -7.2 6.8 1.8 9.8 -8.6-4.8 -8.6 4.8 1.8-9.8 ' +
        '-7.2-6.8 10-1.4 Z" fill="' + corOlho + '"' + contorno + '/>';
    }
    if (c.olhos === 'espiral') {
      return '<path d="M' + x + ' ' + y + ' m-11 0 a11 11 0 1 1 11 11 a7.4 7.4 0 1 0 -7.4-7.4 a3.8 3.8 0 1 1 3.8 3.8" ' +
        'stroke="' + INK + '" stroke-width="3.4" fill="none" stroke-linecap="round"/>';
    }
    if (c.olhos === 'meia-lua') {
      return '<path d="M' + (x - 11) + ' ' + (y - 8) + ' Q' + x + ' ' + (y + 10) + ' ' + (x + 11) + ' ' + (y - 8) +
        '" stroke="' + INK + '" stroke-width="4.6" fill="none" stroke-linecap="round"/>';
    }
    const forma = { redondos: [11, 15], puxados: [12, 11], caidos: [11, 13],
      brilhantes: [12, 16], piscando: [11, 15], serios: [11, 10] }[c.olhos] || [11, 15];
    const inclinacao = c.olhos === 'puxados' ? s * -10 : c.olhos === 'caidos' ? s * 10 : 0;
    let olho = '<g transform="rotate(' + inclinacao + ' ' + x + ' ' + y + ')">' +
      '<ellipse cx="' + x + '" cy="' + y + '" rx="' + forma[0] + '" ry="' + forma[1] + '" fill="#ffffff"/>' +
      '<ellipse cx="' + x + '" cy="' + (y + 2) + '" rx="' + (forma[0] - 3.4) + '" ry="' + (forma[1] - 3.4) +
      '" fill="' + corOlho + '"/>' +
      '<ellipse cx="' + x + '" cy="' + (y + 3) + '" rx="3.6" ry="5.4" fill="' + INK + '"/>' +
      '<circle cx="' + (x - 3) + '" cy="' + (y - 4) + '" r="3" fill="#ffffff"/>' +
      '<circle cx="' + (x + 3.4) + '" cy="' + (y + 6) + '" r="1.8" fill="#ffffff" opacity="0.9"/>';
    if (c.olhos === 'brilhantes') {
      olho += '<path d="M' + x + ' ' + (y - 7) + ' l2 4.6 4.6 2 -4.6 2 -2 4.6 -2-4.6 -4.6-2 4.6-2 Z" fill="#ffffff"/>';
    }
    olho += '<path d="M' + (x - forma[0] - 1) + ' ' + (y - 3) + ' Q' + x + ' ' + (y - forma[1] - 5) + ' ' +
      (x + forma[0] + 1) + ' ' + (y - 3) + '" stroke="' + INK + '" stroke-width="4.6" fill="none" stroke-linecap="round"/>';
    if (c.olhos === 'puxados' || c.olhos === 'brilhantes') {
      olho += '<path d="M' + (x + s * (forma[0] + 1)) + ' ' + (y - 4) + ' l' + (s * 6) + ' -4" stroke="' + INK +
        '" stroke-width="3.6" stroke-linecap="round"/>';
    }
    if (c.olhos === 'serios') {
      olho += '<path d="M' + (x - forma[0] - 2) + ' ' + (y - forma[1] + 1) + ' L' + (x + forma[0] + 2) + ' ' +
        (y - forma[1] + 1) + '" stroke="' + INK + '" stroke-width="4" stroke-linecap="round"/>';
    }
    return olho + '</g>';
  }

  function svgBoca(c, cx, cy, gosma) {
    const x = cx, y = cy + 30, mc = gosma ? '#ffffff' : INK;
    const traco = ' stroke="' + mc + '" stroke-width="3.6" fill="none" stroke-linecap="round"';
    switch (c.boca) {
      case 'aberta': return '<path d="M' + (x - 11) + ' ' + y + ' Q' + x + ' ' + (y + 4) + ' ' + (x + 11) + ' ' + y +
        ' Q' + x + ' ' + (y + 20) + ' ' + (x - 11) + ' ' + y + ' Z" fill="#8e3b4d"' + contorno + '/>' +
        '<path d="M' + (x - 6) + ' ' + (y + 11) + ' Q' + x + ' ' + (y + 7) + ' ' + (x + 6) + ' ' + (y + 11) +
        ' Q' + x + ' ' + (y + 17) + ' ' + (x - 6) + ' ' + (y + 11) + ' Z" fill="#f49ac1"/>';
      case 'gato': return '<path d="M' + (x - 12) + ' ' + y + ' Q' + (x - 6) + ' ' + (y + 8) + ' ' + x + ' ' + y +
        ' Q' + (x + 6) + ' ' + (y + 8) + ' ' + (x + 12) + ' ' + y + '"' + traco + '/>';
      case 'seria': return '<path d="M' + (x - 8) + ' ' + (y + 3) + ' L' + (x + 8) + ' ' + (y + 3) + '"' + traco + '/>';
      case 'o': return '<ellipse cx="' + x + '" cy="' + (y + 4) + '" rx="6.4" ry="8.4" fill="#8e3b4d"' + contorno + '/>';
      case 'lingua': return '<path d="M' + (x - 11) + ' ' + y + ' Q' + x + ' ' + (y + 10) + ' ' + (x + 11) + ' ' + y + '"' + traco + '/>' +
        '<path d="M' + (x + 1) + ' ' + (y + 6) + ' q10 2 8 12 q-7 4 -13 -2 q-1 -7 5 -10 Z" fill="#f49ac1"' + contorno + '/>';
      case 'dente': return '<path d="M' + (x - 12) + ' ' + y + ' Q' + x + ' ' + (y + 13) + ' ' + (x + 12) + ' ' + y +
        ' Q' + x + ' ' + (y + 5) + ' ' + (x - 12) + ' ' + y + ' Z" fill="#ffffff"' + contorno + '/>' +
        '<path d="M' + (x + 2) + ' ' + (y + 6) + ' l3 8 4 -7 Z" fill="#ffffff"' + contorno + '/>';
      case 'risada': return '<path d="M' + (x - 14) + ' ' + y + ' Q' + x + ' ' + (y + 5) + ' ' + (x + 14) + ' ' + y +
        ' Q' + (x + 10) + ' ' + (y + 22) + ' ' + x + ' ' + (y + 22) + ' Q' + (x - 10) + ' ' + (y + 22) + ' ' +
        (x - 14) + ' ' + y + ' Z" fill="#8e3b4d"' + contorno + '/>' +
        '<path d="M' + (x - 12) + ' ' + (y + 3) + ' h24 v5 h-24 Z" fill="#ffffff"/>';
      case 'beijo': return '<path d="M' + x + ' ' + (y + 8) + ' q-9-7-13 1 q5 2 6 6 q-4 4-1 8 q8 3 8-4 ' +
        'q0 7 8 4 q3-4-1-8 q1-4 6-6 q-4-8-13-1 Z" fill="#e87fb0"' + contorno + '/>';
      case 'confiante': return '<path d="M' + (x - 12) + ' ' + (y + 6) + ' Q' + (x + 4) + ' ' + (y + 13) + ' ' +
        (x + 13) + ' ' + (y - 2) + '"' + traco + '/>';
      case 'triste': return '<path d="M' + (x - 10) + ' ' + (y + 9) + ' Q' + x + ' ' + (y - 2) + ' ' + (x + 10) + ' ' + (y + 9) + '"' + traco + '/>';
      default: return '<path d="M' + (x - 11) + ' ' + y + ' Q' + x + ' ' + (y + 11) + ' ' + (x + 11) + ' ' + y + '"' + traco + '/>';
    }
  }

  function svgSobrancelha(c, cx, cy, corCabelo) {
    if (c.sobrancelha === 'nenhuma') return '';
    const y = cy - 20, larg = c.sobrancelha === 'grossa' ? 6 : 4;
    return [-1, 1].map((s) => {
      const x = cx + s * 25;
      let d;
      if (c.sobrancelha === 'brava') d = 'M' + (x - s * 12) + ' ' + (y - 4) + ' L' + (x + s * 11) + ' ' + (y + 5);
      else if (c.sobrancelha === 'triste') d = 'M' + (x - s * 12) + ' ' + (y + 4) + ' L' + (x + s * 11) + ' ' + (y - 5);
      else if (c.sobrancelha === 'levantada') d = 'M' + (x - 12) + ' ' + (y - 6) + ' Q' + x + ' ' + (y - 13) + ' ' + (x + 12) + ' ' + (y - 6);
      else d = 'M' + (x - 12) + ' ' + y + ' Q' + x + ' ' + (y - 7) + ' ' + (x + 12) + ' ' + y;
      return '<path d="' + d + '" stroke="' + escurecer(corCabelo, 0.75) + '" stroke-width="' + larg +
        '" fill="none" stroke-linecap="round"/>';
    }).join('');
  }

  function svgRosto(c, cx, cy, gosma, corOlho, corCabelo) {
    let s = '';
    if (gosma) {
      s += [-1, 1].map((lado) => '<ellipse cx="' + (cx + lado * 25) + '" cy="' + (cy + 4) +
        '" rx="12" ry="18" fill="#ffffff"/><circle cx="' + (cx + lado * 21) + '" cy="' + (cy - 3) +
        '" r="3.4" fill="#2e1a47" opacity="0.25"/>').join('');
      if (c.olhos === 'fechados') s = [-1, 1].map((lado) => '<path d="M' + (cx + lado * 25 - 12) + ' ' +
        (cy + 4) + ' Q' + (cx + lado * 25) + ' ' + (cy - 9) + ' ' + (cx + lado * 25 + 12) + ' ' + (cy + 4) +
        '" stroke="#ffffff" stroke-width="5" fill="none" stroke-linecap="round"/>').join('');
    } else {
      s += svgSobrancelha(c, cx, cy, corCabelo);
      s += svgOlho(c, cx, cy, -1, corOlho) + svgOlho(c, cx, cy, 1, corOlho);
      s += '<path d="M' + (cx + 1) + ' ' + (cy + 16) + ' q4 4 -1 7" stroke="' + INK +
        '" stroke-width="2.6" fill="none" stroke-linecap="round" opacity="0.55"/>';
    }
    s += svgBoca(c, cx, cy, gosma);
    if (c.extras.includes('bochechas')) s += [-1, 1].map((lado) =>
      '<ellipse cx="' + (cx + lado * 40) + '" cy="' + (cy + 24) + '" rx="11" ry="6.4" fill="#f49ac1" opacity="0.55"/>').join('');
    if (!gosma && c.extras.includes('sardas')) s += [[-34, 18], [-27, 22], [-20, 19], [20, 19], [27, 22], [34, 18]]
      .map((p) => '<circle cx="' + (cx + p[0]) + '" cy="' + (cy + p[1]) + '" r="2" fill="#b57a45"/>').join('');
    if (!gosma && c.extras.includes('cicatriz')) s += '<path d="M' + (cx + 38) + ' ' + (cy - 12) + ' L' +
      (cx + 30) + ' ' + (cy + 14) + '" stroke="#d99a86" stroke-width="3" stroke-linecap="round"/>';
    if (!gosma && c.extras.includes('band-aid')) s += '<g transform="rotate(-18 ' + (cx - 40) + ' ' + (cy + 14) + ')">' +
      '<rect x="' + (cx - 52) + '" y="' + (cy + 9) + '" width="24" height="10" rx="5" fill="#f2c894"' + contorno + '/>' +
      '<rect x="' + (cx - 45) + '" y="' + (cy + 10.6) + '" width="10" height="6.8" rx="3" fill="#e8b07a"/></g>';
    if (!gosma && c.extras.includes('pinta')) s += '<circle cx="' + (cx + 17) + '" cy="' + (cy + 27) + '" r="2.4" fill="' + INK + '"/>';
    if (!gosma && c.extras.includes('tatuagem')) s += '<path d="M' + (cx - 44) + ' ' + (cy + 16) +
      ' l2.6 5.4 5.9.8 -4.3 4.1 1 5.9 -5.2-2.8 -5.2 2.8 1-5.9 -4.3-4.1 5.9-.8 Z" fill="#8b5cf6"/>';
    if (!gosma && c.extras.includes('piercing')) s += '<circle cx="' + (cx + 7) + '" cy="' + (cy + 22) +
      '" r="3.2" fill="none" stroke="#d7deee" stroke-width="2.2"/>';
    if (c.extras.includes('presilha')) s += '<g transform="rotate(-24 ' + (cx - 42) + ' ' + (cy - 34) + ')">' +
      '<rect x="' + (cx - 54) + '" y="' + (cy - 39) + '" width="24" height="9" rx="4.5" fill="#f6d67c"' + contorno + '/></g>';
    if (c.extras.includes('brinco')) s += [-1, 1].map((lado) =>
      '<circle cx="' + (cx + lado * 57) + '" cy="' + (cy + 18) + '" r="4.6" fill="none" stroke="#e8c96a" stroke-width="3"/>').join('');
    return s;
  }

  function svgOculos(c, cx, cy) {
    const ey = cy + 4;
    if (c.oculos === 'redondos' || c.oculos === 'quadrados') {
      const forma = (s) => c.oculos === 'redondos'
        ? '<circle cx="' + (cx + s * 25) + '" cy="' + ey + '" r="17" fill="rgba(255,255,255,0.10)" stroke="' + INK + '" stroke-width="3.6"/>'
        : '<rect x="' + (cx + s * 25 - 17) + '" y="' + (ey - 14) + '" width="34" height="28" rx="7" fill="rgba(255,255,255,0.10)" stroke="' + INK + '" stroke-width="3.6"/>';
      return forma(-1) + forma(1) + '<path d="M' + (cx - 8) + ' ' + ey + ' Q' + cx + ' ' + (ey - 5) + ' ' +
        (cx + 8) + ' ' + ey + '" stroke="' + INK + '" stroke-width="3.6" fill="none"/>';
    }
    if (c.oculos === 'escuros') return '<path d="M' + (cx - 46) + ' ' + (ey - 10) + ' h92 l-6 24 q-20 8 -40 0 ' +
      'q-20 8 -40 0 Z" fill="#1c1626"' + contorno + '/><path d="M' + (cx - 34) + ' ' + (ey - 4) + ' l14 12 M' +
      (cx + 12) + ' ' + (ey - 4) + ' l14 12" stroke="#ffffff" stroke-width="3.4" opacity="0.35" stroke-linecap="round"/>';
    if (c.oculos === 'monoculo') return '<circle cx="' + (cx + 25) + '" cy="' + ey +
      '" r="17" fill="rgba(255,255,255,0.14)" stroke="#c47b42" stroke-width="3.6"/>' +
      '<path d="M' + (cx + 40) + ' ' + (ey + 12) + ' Q' + (cx + 58) + ' ' + (cy + 52) + ' ' + (cx + 42) + ' ' +
      (cy + 82) + '" stroke="#c47b42" stroke-width="2.6" fill="none"/>';
    if (c.oculos === 'tapa-olho') return '<circle cx="' + (cx - 25) + '" cy="' + ey + '" r="16" fill="#1c1626"' + contorno + '/>' +
      '<path d="M' + (cx - 56) + ' ' + (cy - 30) + ' L' + (cx + 56) + ' ' + (cy + 22) + '" stroke="#1c1626" stroke-width="5"/>';
    return '';
  }

  function svgCabeloTras(c, cx, cy, corCabelo) {
    const escuro = escurecer(corCabelo, 0.82);
    const brilho = '<path d="M' + (cx - 38) + ' ' + (cy - 30) + ' Q' + (cx - 46) + ' ' + (cy + 30) + ' ' +
      (cx - 40) + ' ' + (cy + 78) + '" stroke="' + clarear(corCabelo, 0.28) +
      '" stroke-width="7" fill="none" stroke-linecap="round" opacity="0.7"/>';
    switch (c.cabeloTras) {
      case 'curto': return '<path d="M' + (cx - 58) + ' ' + (cy + 34) + ' Q' + (cx - 64) + ' ' + (cy - 52) + ' ' +
        cx + ' ' + (cy - 56) + ' Q' + (cx + 64) + ' ' + (cy - 52) + ' ' + (cx + 58) + ' ' + (cy + 34) +
        ' Q' + (cx + 30) + ' ' + (cy + 18) + ' ' + cx + ' ' + (cy + 30) + ' Q' + (cx - 30) + ' ' + (cy + 18) +
        ' ' + (cx - 58) + ' ' + (cy + 34) + ' Z" fill="' + escuro + '"' + contorno + '/>';
      case 'longo': return '<path d="M' + (cx - 56) + ' ' + (cy + 108) + ' Q' + (cx - 68) + ' ' + (cy - 40) + ' ' +
        cx + ' ' + (cy - 58) + ' Q' + (cx + 68) + ' ' + (cy - 40) + ' ' + (cx + 56) + ' ' + (cy + 108) +
        ' Q' + (cx + 28) + ' ' + (cy + 92) + ' ' + cx + ' ' + (cy + 106) + ' Q' + (cx - 28) + ' ' + (cy + 92) +
        ' ' + (cx - 56) + ' ' + (cy + 108) + ' Z" fill="' + escuro + '"' + contorno + '/>' + brilho;
      case 'ondulado': return '<path d="M' + (cx - 58) + ' ' + (cy + 104) + ' q-14 -22 2 -36 q-16 -20 -2 -38 ' +
        'q-12 -34 18 -50 q40 -22 80 0 q30 16 18 50 q14 18 -2 38 q16 14 2 36 q-26 -18 -58 -8 q-32 -10 -58 8 Z" fill="' +
        escuro + '"' + contorno + '/>' + brilho;
      case 'tranca': return '<g fill="' + escuro + '"' + contorno + '>' +
        [0, 1, 2, 3, 4].map((i) => '<ellipse cx="' + (cx + 52 + (i % 2 ? 7 : -3)) + '" cy="' + (cy + 26 + i * 19) +
          '" rx="13" ry="12"/>').join('') + '</g><circle cx="' + (cx + 52) + '" cy="' + (cy + 126) +
        '" r="6" fill="#8b5cf6"' + contorno + '/>';
      case 'duas-trancas': return [-1, 1].map((s) => '<g fill="' + escuro + '"' + contorno + '>' +
        [0, 1, 2, 3].map((i) => '<ellipse cx="' + (cx + s * (54 + (i % 2 ? 6 : -2))) + '" cy="' +
          (cy + 22 + i * 19) + '" rx="12" ry="11"/>').join('') + '</g><circle cx="' + (cx + s * 54) +
        '" cy="' + (cy + 104) + '" r="5.6" fill="#e87fb0"' + contorno + '/>').join('');
      default: return '';
    }
  }

  function svgCabeloFrente(c, cx, cy, corCabelo) {
    if (c.cabelo === 'careca') {
      return '<ellipse cx="' + (cx - 24) + '" cy="' + (cy - 38) + '" rx="16" ry="8" fill="#ffffff" opacity="0.35" transform="rotate(-18 ' +
        (cx - 24) + ' ' + (cy - 38) + ')"/>';
    }
    const topo = cy - 54;
    const brilho = '<path d="M' + (cx - 34) + ' ' + (topo + 18) + ' Q' + (cx - 12) + ' ' + (topo + 4) + ' ' +
      (cx + 16) + ' ' + (topo + 8) + '" stroke="' + clarear(corCabelo, 0.35) +
      '" stroke-width="7" fill="none" stroke-linecap="round" opacity="0.75"/>';
    const base = (franja) => '<path d="M' + (cx - 58) + ' ' + (cy - 6) + ' Q' + (cx - 62) + ' ' + (topo - 4) +
      ' ' + cx + ' ' + (topo - 6) + ' Q' + (cx + 62) + ' ' + (topo - 4) + ' ' + (cx + 58) + ' ' + (cy - 6) +
      franja + ' Z" fill="' + corCabelo + '"' + contorno + '/>' + brilho;
    switch (c.cabelo) {
      case 'raspado': return '<path d="M' + (cx - 56) + ' ' + (cy - 18) + ' Q' + (cx - 58) + ' ' + (topo - 2) +
        ' ' + cx + ' ' + (topo - 4) + ' Q' + (cx + 58) + ' ' + (topo - 2) + ' ' + (cx + 56) + ' ' + (cy - 18) +
        ' Q' + cx + ' ' + (cy - 40) + ' ' + (cx - 56) + ' ' + (cy - 18) + ' Z" fill="' + corCabelo + '" opacity="0.9"/>';
      case 'curto': return base(' Q' + (cx + 34) + ' ' + (cy - 34) + ' ' + cx + ' ' + (cy - 28) +
        ' Q' + (cx - 34) + ' ' + (cy - 34) + ' ' + (cx - 58) + ' ' + (cy - 6));
      case 'franja-reta': return base(' L' + (cx + 58) + ' ' + (cy - 22) + ' L' + (cx - 58) + ' ' + (cy - 22));
      case 'lateral': return base(' Q' + (cx + 20) + ' ' + (cy - 44) + ' ' + (cx - 18) + ' ' + (cy - 18) +
        ' Q' + (cx - 42) + ' ' + (cy - 8) + ' ' + (cx - 58) + ' ' + (cy - 6));
      case 'cacheado': return '<g fill="' + corCabelo + '"' + contorno + '>' +
        [[-46, -26, 19], [-28, -44, 21], [-4, -52, 22], [20, -48, 21], [42, -32, 19], [52, -10, 16],
         [-54, -6, 16], [-34, -24, 18], [0, -34, 20], [32, -22, 18]].map((p) =>
          '<circle cx="' + (cx + p[0]) + '" cy="' + (cy + p[1]) + '" r="' + p[2] + '"/>').join('') + '</g>' + brilho;
      case 'espetado': return '<path d="M' + (cx - 56) + ' ' + (cy - 8) + ' L' + (cx - 66) + ' ' + (topo - 22) +
        ' L' + (cx - 34) + ' ' + (topo + 2) + ' L' + (cx - 26) + ' ' + (topo - 34) + ' L' + (cx - 2) + ' ' +
        (topo - 4) + ' L' + (cx + 16) + ' ' + (topo - 36) + ' L' + (cx + 34) + ' ' + (topo - 2) +
        ' L' + (cx + 62) + ' ' + (topo - 26) + ' L' + (cx + 56) + ' ' + (cy - 8) +
        ' Q' + cx + ' ' + (cy - 36) + ' ' + (cx - 56) + ' ' + (cy - 8) + ' Z" fill="' + corCabelo + '"' + contorno + '/>' + brilho;
      case 'moicano': return '<path d="M' + (cx - 15) + ' ' + (cy - 30) + ' Q' + (cx - 20) + ' ' + (topo - 38) +
        ' ' + cx + ' ' + (topo - 44) + ' Q' + (cx + 20) + ' ' + (topo - 38) + ' ' + (cx + 15) + ' ' + (cy - 30) +
        ' Q' + cx + ' ' + (cy - 44) + ' ' + (cx - 15) + ' ' + (cy - 30) + ' Z" fill="' + corCabelo + '"' + contorno + '/>' + brilho;
      case 'coque': return base(' Q' + (cx + 34) + ' ' + (cy - 34) + ' ' + cx + ' ' + (cy - 28) +
        ' Q' + (cx - 34) + ' ' + (cy - 34) + ' ' + (cx - 58) + ' ' + (cy - 6)) +
        '<circle cx="' + cx + '" cy="' + (topo - 14) + '" r="17" fill="' + corCabelo + '"' + contorno + '/>';
      case 'dois-coques': return base(' Q' + (cx + 30) + ' ' + (cy - 26) + ' ' + cx + ' ' + (cy - 34) +
        ' Q' + (cx - 30) + ' ' + (cy - 26) + ' ' + (cx - 58) + ' ' + (cy - 6)) +
        [-1, 1].map((s) => '<circle cx="' + (cx + s * 48) + '" cy="' + (topo - 4) + '" r="16" fill="' +
          corCabelo + '"' + contorno + '/>').join('');
      case 'rabo': return base(' Q' + (cx + 34) + ' ' + (cy - 34) + ' ' + cx + ' ' + (cy - 28) +
        ' Q' + (cx - 34) + ' ' + (cy - 34) + ' ' + (cx - 58) + ' ' + (cy - 6)) +
        '<path d="M' + (cx + 40) + ' ' + (topo + 2) + ' Q' + (cx + 84) + ' ' + (cy + 20) + ' ' + (cx + 66) +
        ' ' + (cy + 104) + ' Q' + (cx + 44) + ' ' + (cy + 60) + ' ' + (cx + 34) + ' ' + (cy + 8) +
        ' Z" fill="' + escurecer(corCabelo, 0.85) + '"' + contorno + '/>' +
        '<circle cx="' + (cx + 40) + '" cy="' + (topo + 4) + '" r="7" fill="#e87fb0"' + contorno + '/>';
      case 'ondulado-curto': return '<path d="M' + (cx - 58) + ' ' + (cy - 2) + ' q-12-24 6-34 q-8-20 14-26 ' +
        'q8-16 28-12 q20-8 32 6 q20 2 24 22 q14 12 6 42 q-14-16-30-10 q-4-14-18-16 q-10 10-26 6 ' +
        'q-14 8-24-2 q-8 12-12 24 Z" fill="' + corCabelo + '"' + contorno + '/>' + brilho;
      case 'franja-cortina': return base(' Q' + (cx + 44) + ' ' + (cy + 8) + ' ' + (cx + 22) + ' ' + (cy - 34) +
        ' Q' + cx + ' ' + (cy - 46) + ' ' + (cx - 22) + ' ' + (cy - 34) +
        ' Q' + (cx - 44) + ' ' + (cy + 8) + ' ' + (cx - 58) + ' ' + (cy - 6));
      case 'baguncado': return '<path d="M' + (cx - 56) + ' ' + (cy - 4) + ' l-8-22 16 6 -4-24 18 12 2-26 14 18 ' +
        '14-20 8 22 18-12 2 24 16-6 -6 28 q-40-24-90 0 Z" fill="' + corCabelo + '"' + contorno + '/>' + brilho;
      default: return base(' Q' + (cx + 40) + ' ' + (cy - 18) + ' ' + (cx + 18) + ' ' + (cy - 30) +
        ' Q' + cx + ' ' + (cy - 12) + ' ' + (cx - 20) + ' ' + (cy - 30) +
        ' Q' + (cx - 42) + ' ' + (cy - 16) + ' ' + (cx - 58) + ' ' + (cy - 6));
    }
  }

  function svgCabecaItem(c, cx, cy, corRoupa, corPele, corDetalhe) {
    const topo = cy - 54;
    switch (c.cabeca) {
      case 'laco': return '<g fill="' + corDetalhe + '"' + contorno + '>' +
        '<path d="M' + (cx + 34) + ' ' + (topo + 8) + ' L' + (cx + 8) + ' ' + (topo - 12) + ' L' + (cx + 10) +
        ' ' + (topo + 26) + ' Z"/><path d="M' + (cx + 38) + ' ' + (topo + 8) + ' L' + (cx + 64) + ' ' +
        (topo - 12) + ' L' + (cx + 62) + ' ' + (topo + 26) + ' Z"/></g>' +
        '<circle cx="' + (cx + 36) + '" cy="' + (topo + 8) + '" r="8" fill="' + escurecer(corDetalhe, 0.8) + '"' + contorno + '/>';
      case 'flor': return '<g transform="translate(' + (cx + 42) + ' ' + (topo + 14) + ')">' +
        [0, 72, 144, 216, 288].map((a) => '<ellipse cx="0" cy="-11" rx="7.4" ry="11" fill="#f49ac1"' + contorno +
          ' transform="rotate(' + a + ')"/>').join('') +
        '<circle r="6.4" fill="#f6d67c"' + contorno + '/></g>';
      case 'bone': return '<path d="M' + (cx - 50) + ' ' + (cy - 30) + ' Q' + (cx - 48) + ' ' + (topo - 10) +
        ' ' + cx + ' ' + (topo - 10) + ' Q' + (cx + 48) + ' ' + (topo - 10) + ' ' + (cx + 50) + ' ' + (cy - 30) +
        ' Q' + cx + ' ' + (cy - 44) + ' ' + (cx - 50) + ' ' + (cy - 30) + ' Z" fill="' + corRoupa + '"' + contorno + '/>' +
        '<path d="M' + (cx + 34) + ' ' + (cy - 34) + ' Q' + (cx + 82) + ' ' + (cy - 36) + ' ' + (cx + 84) + ' ' +
        (cy - 24) + ' Q' + (cx + 58) + ' ' + (cy - 18) + ' ' + (cx + 40) + ' ' + (cy - 24) + ' Z" fill="' +
        escurecer(corRoupa, 0.78) + '"' + contorno + '/>';
      case 'fones': return '<path d="M' + (cx - 58) + ' ' + (cy + 6) + ' Q' + (cx - 62) + ' ' + (topo - 16) +
        ' ' + cx + ' ' + (topo - 18) + ' Q' + (cx + 62) + ' ' + (topo - 16) + ' ' + (cx + 58) + ' ' + (cy + 6) +
        '" stroke="' + INK + '" stroke-width="9" fill="none" stroke-linecap="round"/>' +
        [-1, 1].map((s) => '<rect x="' + (cx + s * 58 - 11) + '" y="' + (cy - 8) + '" width="22" height="36" rx="10" fill="' +
          corRoupa + '"' + contorno + '/><circle cx="' + (cx + s * 58) + '" cy="' + (cy + 10) + '" r="5" fill="' +
          corDetalhe + '"/>').join('');
      case 'chapeu-mago': return '<path d="M' + (cx - 44) + ' ' + (cy - 34) + ' Q' + (cx - 20) + ' ' + (topo - 66) +
        ' ' + (cx + 34) + ' ' + (topo - 82) + ' Q' + (cx + 22) + ' ' + (topo - 40) + ' ' + (cx + 44) + ' ' +
        (cy - 34) + ' Z" fill="' + escurecer(corRoupa, 0.85) + '"' + contorno + '/>' +
        '<ellipse cx="' + cx + '" cy="' + (cy - 32) + '" rx="72" ry="11" fill="' + corRoupa + '"' + contorno + '/>' +
        '<path d="M' + (cx - 6) + ' ' + (topo - 38) + ' l3.4 7 7.6 1 -5.5 5.3 1.3 7.6 -6.8-3.6 -6.8 3.6 1.3-7.6 ' +
        '-5.5-5.3 7.6-1 Z" fill="#f6d67c"/>';
      case 'capuz': return '<path d="M' + (cx - 66) + ' ' + (cy + 58) + ' Q' + (cx - 72) + ' ' + (topo - 14) +
        ' ' + cx + ' ' + (topo - 16) + ' Q' + (cx + 72) + ' ' + (topo - 14) + ' ' + (cx + 66) + ' ' + (cy + 58) +
        ' L' + (cx + 50) + ' ' + (cy + 58) + ' Q' + (cx + 58) + ' ' + (topo + 10) + ' ' + cx + ' ' + (topo + 6) +
        ' Q' + (cx - 58) + ' ' + (topo + 10) + ' ' + (cx - 50) + ' ' + (cy + 58) + ' Z" fill="' +
        escurecer(corRoupa, 0.8) + '"' + contorno + '/>';
      case 'coroa': return '<path d="M' + (cx - 30) + ' ' + (topo + 16) + ' L' + (cx - 30) + ' ' + (topo - 14) +
        ' L' + (cx - 14) + ' ' + (topo + 2) + ' L' + cx + ' ' + (topo - 22) + ' L' + (cx + 14) + ' ' + (topo + 2) +
        ' L' + (cx + 30) + ' ' + (topo - 14) + ' L' + (cx + 30) + ' ' + (topo + 16) + ' Z" fill="#f6d67c"' + contorno + '/>' +
        '<circle cx="' + cx + '" cy="' + (topo + 6) + '" r="5" fill="#d64545"/>';
      case 'tiara': return '<path d="M' + (cx - 48) + ' ' + (cy - 30) + ' Q' + cx + ' ' + (topo - 12) + ' ' +
        (cx + 48) + ' ' + (cy - 30) + '" stroke="#f6d67c" stroke-width="6" fill="none" stroke-linecap="round"/>' +
        '<path d="M' + cx + ' ' + (topo - 16) + ' l7 10 -7 10 -7-10 Z" fill="#8b5cf6"' + contorno + '/>';
      case 'chifres': return [-1, 1].map((s) => '<path d="M' + (cx + s * 38) + ' ' + (topo + 16) +
        ' Q' + (cx + s * 74) + ' ' + (topo - 10) + ' ' + (cx + s * 62) + ' ' + (topo - 38) +
        ' Q' + (cx + s * 52) + ' ' + (topo - 6) + ' ' + (cx + s * 52) + ' ' + (topo + 18) +
        ' Z" fill="#f0e4cc"' + contorno + '/>').join('');
      case 'orelhas-elfo': return [-1, 1].map((s) => '<path d="M' + (cx + s * 52) + ' ' + (cy - 8) +
        ' L' + (cx + s * 88) + ' ' + (cy - 30) + ' L' + (cx + s * 54) + ' ' + (cy + 14) +
        ' Z" fill="' + corPele + '"' + contorno + '/>').join('');
      case 'orelhas-gato': return [-1, 1].map((s) => '<path d="M' + (cx + s * 46) + ' ' + (topo + 22) +
        ' L' + (cx + s * 56) + ' ' + (topo - 24) + ' L' + (cx + s * 16) + ' ' + (topo + 2) +
        ' Z" fill="' + escurecer(corPele, 0.9) + '"' + contorno + '/><path d="M' + (cx + s * 42) + ' ' +
        (topo + 12) + ' L' + (cx + s * 48) + ' ' + (topo - 12) + ' L' + (cx + s * 26) + ' ' + (topo + 4) +
        ' Z" fill="#f49ac1"/>').join('');
      case 'bandana': return '<path d="M' + (cx - 58) + ' ' + (cy - 26) + ' Q' + cx + ' ' + (topo - 12) + ' ' +
        (cx + 58) + ' ' + (cy - 26) + ' L' + (cx + 58) + ' ' + (cy - 8) + ' Q' + cx + ' ' + (topo + 8) + ' ' +
        (cx - 58) + ' ' + (cy - 8) + ' Z" fill="' + corDetalhe + '"' + contorno + '/>' +
        '<path d="M' + (cx + 56) + ' ' + (cy - 18) + ' l20 10 -17 9 Z" fill="' + corDetalhe + '"' + contorno + '/>';
      case 'orelhas-coelho': return [-1, 1].map((s) => '<path d="M' + (cx + s * 34) + ' ' + (topo + 16) +
        ' Q' + (cx + s * 58) + ' ' + (topo - 72) + ' ' + (cx + s * 30) + ' ' + (topo - 78) +
        ' Q' + (cx + s * 12) + ' ' + (topo - 36) + ' ' + (cx + s * 16) + ' ' + (topo + 18) +
        ' Z" fill="#f4f1fa"' + contorno + '/><path d="M' + (cx + s * 30) + ' ' + (topo + 2) +
        ' Q' + (cx + s * 42) + ' ' + (topo - 48) + ' ' + (cx + s * 28) + ' ' + (topo - 58) +
        ' Q' + (cx + s * 20) + ' ' + (topo - 26) + ' ' + (cx + s * 22) + ' ' + (topo + 4) + ' Z" fill="#f49ac1"/>').join('');
      case 'antenas': return [-1, 1].map((s) => '<path d="M' + (cx + s * 20) + ' ' + (topo + 10) +
        ' Q' + (cx + s * 44) + ' ' + (topo - 30) + ' ' + (cx + s * 58) + ' ' + (topo - 34) +
        '" stroke="' + INK + '" stroke-width="4" fill="none" stroke-linecap="round"/>' +
        '<circle cx="' + (cx + s * 60) + '" cy="' + (topo - 36) + '" r="8" fill="#f6d67c"' + contorno + '/>').join('');
      case 'chapeu-bruxa': return '<path d="M' + (cx - 40) + ' ' + (cy - 36) + ' Q' + (cx - 8) + ' ' + (topo - 78) +
        ' ' + (cx + 58) + ' ' + (topo - 70) + ' Q' + (cx + 26) + ' ' + (topo - 44) + ' ' + (cx + 42) + ' ' +
        (cy - 36) + ' Z" fill="#241433"' + contorno + '/>' +
        '<ellipse cx="' + cx + '" cy="' + (cy - 34) + '" rx="76" ry="12" fill="#2e1a47"' + contorno + '/>' +
        '<rect x="' + (cx - 40) + '" y="' + (cy - 48) + '" width="82" height="10" rx="5" fill="' + corDetalhe + '"/>';
      default: return '';
    }
  }

  function svgArma(c, hx, hy) {
    switch (c.arma) {
      case 'espada': return '<g transform="rotate(16 ' + hx + ' ' + hy + ')">' +
        '<path d="M' + (hx - 5) + ' ' + (hy - 14) + ' L' + hx + ' ' + (hy - 82) + ' L' + (hx + 5) + ' ' +
        (hy - 14) + ' Z" fill="#d7deee"' + contorno + '/>' +
        '<rect x="' + (hx - 15) + '" y="' + (hy - 17) + '" width="30" height="7" rx="3.5" fill="#c47b42"' + contorno + '/>' +
        '<rect x="' + (hx - 3.6) + '" y="' + (hy - 10) + '" width="7.2" height="17" rx="3.6" fill="#6b4429"' + contorno + '/>' +
        '<circle cx="' + hx + '" cy="' + (hy + 10) + '" r="5.4" fill="#f6d67c"' + contorno + '/></g>';
      case 'cajado': return '<line x1="' + hx + '" y1="' + (hy + 58) + '" x2="' + (hx + 7) + '" y2="' + (hy - 88) +
        '" stroke="#7d5636" stroke-width="7" stroke-linecap="round"/>' +
        '<circle cx="' + (hx + 8) + '" cy="' + (hy - 97) + '" r="13" fill="#b79ae0"' + contorno + '/>' +
        '<circle cx="' + (hx + 3) + '" cy="' + (hy - 102) + '" r="4" fill="#ffffff"/>';
      case 'arco': return '<path d="M' + (hx - 4) + ' ' + (hy - 64) + ' Q' + (hx + 38) + ' ' + hy + ' ' +
        (hx - 4) + ' ' + (hy + 64) + '" stroke="#7d5636" stroke-width="6" fill="none" stroke-linecap="round"/>' +
        '<line x1="' + (hx - 4) + '" y1="' + (hy - 64) + '" x2="' + (hx - 4) + '" y2="' + (hy + 64) +
        '" stroke="#f0e4cc" stroke-width="2.4"/>';
      case 'machado': return '<g transform="rotate(14 ' + hx + ' ' + hy + ')">' +
        '<line x1="' + hx + '" y1="' + (hy + 36) + '" x2="' + hx + '" y2="' + (hy - 58) +
        '" stroke="#7d5636" stroke-width="7" stroke-linecap="round"/>' +
        '<path d="M' + hx + ' ' + (hy - 60) + ' Q' + (hx + 38) + ' ' + (hy - 54) + ' ' + (hx + 36) + ' ' +
        (hy - 22) + ' Q' + (hx + 18) + ' ' + (hy - 34) + ' ' + hx + ' ' + (hy - 32) +
        ' Z" fill="#d7deee"' + contorno + '/></g>';
      case 'adaga': return '<g transform="rotate(24 ' + hx + ' ' + hy + ')">' +
        '<path d="M' + (hx - 4) + ' ' + (hy - 10) + ' L' + hx + ' ' + (hy - 46) + ' L' + (hx + 4) + ' ' +
        (hy - 10) + ' Z" fill="#d7deee"' + contorno + '/>' +
        '<rect x="' + (hx - 10) + '" y="' + (hy - 13) + '" width="20" height="6" rx="3" fill="#c47b42"' + contorno + '/>' +
        '<rect x="' + (hx - 3) + '" y="' + (hy - 7) + '" width="6" height="14" rx="3" fill="#2c2838"' + contorno + '/></g>';
      case 'varinha': return '<line x1="' + hx + '" y1="' + (hy + 8) + '" x2="' + (hx + 17) + '" y2="' + (hy - 42) +
        '" stroke="#6b4429" stroke-width="5.4" stroke-linecap="round"/>' +
        '<path d="M' + (hx + 18) + ' ' + (hy - 58) + ' l3.6 8.4 9 1.2 -6.6 6.2 1.6 9 -7.6-4.4 -7.6 4.4 1.6-9 ' +
        '-6.6-6.2 9-1.2 Z" fill="#f6d67c"' + contorno + '/>';
      case 'flor-item': return '<line x1="' + hx + '" y1="' + (hy + 16) + '" x2="' + (hx + 8) + '" y2="' + (hy - 30) +
        '" stroke="#35704a" stroke-width="4.6" stroke-linecap="round"/>' +
        '<g transform="translate(' + (hx + 9) + ' ' + (hy - 38) + ')">' +
        [0, 72, 144, 216, 288].map((a) => '<ellipse cx="0" cy="-9" rx="6.4" ry="9.4" fill="#f49ac1"' + contorno +
          ' transform="rotate(' + a + ')"/>').join('') + '<circle r="5.6" fill="#f6d67c"' + contorno + '/></g>';
      case 'violao': return '<g transform="rotate(-24 ' + hx + ' ' + hy + ')">' +
        '<circle cx="' + hx + '" cy="' + (hy + 18) + '" r="27" fill="#c47b42"' + contorno + '/>' +
        '<circle cx="' + hx + '" cy="' + (hy - 8) + '" r="20" fill="#d99a5a"' + contorno + '/>' +
        '<circle cx="' + hx + '" cy="' + (hy + 8) + '" r="9" fill="#241433"/>' +
        '<rect x="' + (hx - 5) + '" y="' + (hy - 72) + '" width="10" height="48" rx="4" fill="#6b4429"' + contorno + '/></g>';
      case 'guarda-chuva': return '<path d="M' + (hx - 48) + ' ' + (hy - 42) + ' Q' + hx + ' ' + (hy - 96) + ' ' +
        (hx + 48) + ' ' + (hy - 42) + ' Q' + (hx + 32) + ' ' + (hy - 54) + ' ' + (hx + 16) + ' ' + (hy - 42) +
        ' Q' + hx + ' ' + (hy - 54) + ' ' + (hx - 16) + ' ' + (hy - 42) + ' Q' + (hx - 32) + ' ' + (hy - 54) +
        ' ' + (hx - 48) + ' ' + (hy - 42) + ' Z" fill="#8b5cf6"' + contorno + '/>' +
        '<path d="M' + hx + ' ' + (hy - 78) + ' V' + (hy + 34) + ' q0 14 -14 12" stroke="' + INK +
        '" stroke-width="5" fill="none" stroke-linecap="round"/>';
      case 'lanterna-mao': return '<rect x="' + (hx - 17) + '" y="' + (hy - 34) + '" width="34" height="46" rx="8" fill="#2c2838"' + contorno + '/>' +
        '<rect x="' + (hx - 11) + '" y="' + (hy - 27) + '" width="22" height="32" rx="6" fill="#fbe3a1"/>' +
        '<path d="M' + (hx - 10) + ' ' + (hy - 34) + ' Q' + hx + ' ' + (hy - 52) + ' ' + (hx + 10) + ' ' + (hy - 34) +
        '" stroke="' + INK + '" stroke-width="4" fill="none"/>' +
        '<circle cx="' + hx + '" cy="' + (hy - 11) + '" r="7" fill="#f28c3c"/>';
      default: return '';
    }
  }

  function svgMao2(c, hx, hy, corRoupa) {
    switch (c.mao2) {
      case 'escudo': return '<path d="M' + (hx - 26) + ' ' + (hy - 36) + ' L' + (hx + 26) + ' ' + (hy - 36) +
        ' Q' + (hx + 26) + ' ' + (hy + 24) + ' ' + hx + ' ' + (hy + 44) + ' Q' + (hx - 26) + ' ' + (hy + 24) +
        ' ' + (hx - 26) + ' ' + (hy - 36) + ' Z" fill="' + corRoupa + '"' + contorno + '/>' +
        '<circle cx="' + hx + '" cy="' + (hy - 2) + '" r="10" fill="#c47b42"' + contorno + '/>';
      case 'livro': return '<g transform="rotate(-8 ' + hx + ' ' + hy + ')">' +
        '<rect x="' + (hx - 21) + '" y="' + (hy - 26) + '" width="42" height="50" rx="5" fill="#6d43b8"' + contorno + '/>' +
        '<rect x="' + (hx - 15) + '" y="' + (hy - 20) + '" width="30" height="38" rx="3" fill="#f7efdb"/>' +
        '<path d="M' + (hx - 9) + ' ' + (hy - 11) + ' h18 M' + (hx - 9) + ' ' + (hy - 2) + ' h18 M' +
        (hx - 9) + ' ' + (hy + 7) + ' h11" stroke="#a08a64" stroke-width="2.8" stroke-linecap="round"/></g>';
      case 'tocha': return '<line x1="' + hx + '" y1="' + (hy + 28) + '" x2="' + (hx - 3) + '" y2="' + (hy - 26) +
        '" stroke="#7d5636" stroke-width="8" stroke-linecap="round"/>' +
        '<path d="M' + (hx - 3) + ' ' + (hy - 62) + ' Q' + (hx + 15) + ' ' + (hy - 40) + ' ' + (hx - 3) + ' ' +
        (hy - 24) + ' Q' + (hx - 21) + ' ' + (hy - 40) + ' ' + (hx - 3) + ' ' + (hy - 62) + ' Z" fill="#f28c3c"' + contorno + '/>' +
        '<path d="M' + (hx - 3) + ' ' + (hy - 48) + ' Q' + (hx + 7) + ' ' + (hy - 37) + ' ' + (hx - 3) + ' ' +
        (hy - 27) + ' Q' + (hx - 13) + ' ' + (hy - 37) + ' ' + (hx - 3) + ' ' + (hy - 48) + ' Z" fill="#fbe3a1"/>';
      case 'pocao': return '<path d="M' + (hx - 6) + ' ' + (hy - 30) + ' h12 v10 q14 8 12 24 q-2 18 -18 18 ' +
        'q-16 0 -18 -18 q-2 -16 12 -24 Z" fill="#b79ae0"' + contorno + '/>' +
        '<rect x="' + (hx - 8) + '" y="' + (hy - 38) + '" width="16" height="10" rx="3" fill="#c47b42"' + contorno + '/>' +
        '<circle cx="' + (hx - 5) + '" cy="' + (hy + 6) + '" r="4" fill="#ffffff" opacity="0.75"/>' +
        '<circle cx="' + (hx + 6) + '" cy="' + (hy + 13) + '" r="3" fill="#ffffff" opacity="0.6"/>';
      case 'pelucia': return '<g>' + [-1, 1].map((s) => '<circle cx="' + (hx + s * 13) + '" cy="' + (hy - 24) +
        '" r="8" fill="#c9a2e0"' + contorno + '/>').join('') +
        '<circle cx="' + hx + '" cy="' + (hy - 14) + '" r="16" fill="#d9b8ec"' + contorno + '/>' +
        '<ellipse cx="' + hx + '" cy="' + (hy + 14) + '" rx="17" ry="19" fill="#d9b8ec"' + contorno + '/>' +
        '<ellipse cx="' + hx + '" cy="' + (hy + 17) + '" rx="9" ry="11" fill="#f4e6fb"/>' +
        '<circle cx="' + (hx - 6) + '" cy="' + (hy - 16) + '" r="2.6" fill="' + INK + '"/>' +
        '<circle cx="' + (hx + 6) + '" cy="' + (hy - 16) + '" r="2.6" fill="' + INK + '"/>' +
        '<ellipse cx="' + hx + '" cy="' + (hy - 9) + '" rx="4.6" ry="3.4" fill="#f49ac1"/></g>';
      case 'mapa': return '<g transform="rotate(12 ' + hx + ' ' + hy + ')">' +
        '<rect x="' + (hx - 24) + '" y="' + (hy - 34) + '" width="48" height="64" rx="6" fill="#f7efdb"' + contorno + '/>' +
        '<path d="M' + (hx - 14) + ' ' + (hy + 16) + ' q12-22 8-34 q14 10 16-8" stroke="#b03a3a" stroke-width="3" fill="none" stroke-dasharray="5 4"/>' +
        '<path d="M' + (hx + 8) + ' ' + (hy - 30) + ' l8 8 M' + (hx + 16) + ' ' + (hy - 30) + ' l-8 8" stroke="#b03a3a" stroke-width="3.4" stroke-linecap="round"/></g>';
      case 'mochila': return '<rect x="' + (hx - 25) + '" y="' + (hy - 30) + '" width="50" height="62" rx="16" fill="' + corRoupa + '"' + contorno + '/>' +
        '<rect x="' + (hx - 16) + '" y="' + (hy + 2) + '" width="32" height="24" rx="9" fill="#f4f1fa" opacity="0.85"/>' +
        '<path d="M' + (hx - 14) + ' ' + (hy - 30) + ' Q' + hx + ' ' + (hy - 48) + ' ' + (hx + 14) + ' ' + (hy - 30) +
        '" stroke="' + INK + '" stroke-width="4.4" fill="none"/>';
      case 'gatinho': return '<g>' + [-1, 1].map((s) => '<path d="M' + (hx + s * 15) + ' ' + (hy - 22) +
        ' L' + (hx + s * 19) + ' ' + (hy - 40) + ' L' + (hx + s * 4) + ' ' + (hy - 30) + ' Z" fill="#3a3348"' + contorno + '/>').join('') +
        '<circle cx="' + hx + '" cy="' + (hy - 14) + '" r="19" fill="#453d57"' + contorno + '/>' +
        '<ellipse cx="' + hx + '" cy="' + (hy + 16) + '" rx="18" ry="20" fill="#453d57"' + contorno + '/>' +
        '<circle cx="' + (hx - 7) + '" cy="' + (hy - 16) + '" r="3" fill="#f6d67c"/><circle cx="' + (hx + 7) + '" cy="' + (hy - 16) + '" r="3" fill="#f6d67c"/>' +
        '<path d="M' + (hx + 16) + ' ' + (hy + 26) + ' q22 2 18-20" stroke="#453d57" stroke-width="7" fill="none" stroke-linecap="round"/></g>';
      default: return '';
    }
  }

  function gerarSVGPersonagem(configBruta) {
    const c = normalizarConfig(configBruta);
    const pele = hexDe(PALETAS.pele, c.pele);
    const cabelo = hexDe(PALETAS.cabelo, c.cabeloCor);
    const roupa = hexDe(PALETAS.roupa, c.roupaCor);
    const detalhe = hexDe(PALETAS.roupa, c.detalheCor);
    const corOlho = hexDe(PALETAS.olhos, c.olhosCor);
    const roupaEscura = escurecer(roupa, 0.72);
    const partes = [svgFundo(c.fundo)];
    const cx = 100, cy = 84;

    if (c.especie === 'gosma') {
      if (c.capa !== 'nenhuma') partes.push('<path d="M30 240 Q18 128 56 92 L144 92 Q182 128 170 240 ' +
        'Q100 220 30 240 Z" fill="' + escurecer(hexDe(PALETAS.roupa, c.capa), 0.85) + '"' + contorno + '/>');
      partes.push('<path d="M100 30 Q162 30 170 140 Q174 208 154 236 Q138 222 120 236 Q103 222 86 236 ' +
        'Q69 222 52 236 Q30 220 31 148 Q33 30 100 30 Z" fill="' + pele + '"' + contorno + '/>');
      partes.push('<ellipse cx="66" cy="82" rx="18" ry="34" fill="#ffffff" opacity="0.16" transform="rotate(-14 66 82)"/>');
      partes.push(svgRosto(c, cx, cy + 14, true, corOlho, cabelo));
      partes.push(svgOculos(c, cx, cy + 14));
      partes.push(svgCabecaItem(c, cx, cy + 6, roupa, pele, detalhe));
      if (c.extras.includes('cachecol')) partes.push('<path d="M48 198 Q100 220 152 198 L152 216 Q100 238 48 216 Z" fill="' +
        detalhe + '"' + contorno + '/><rect x="128" y="210" width="17" height="34" rx="6" fill="' +
        escurecer(detalhe, 0.85) + '"' + contorno + '/>');
      if (c.mao2 !== 'nenhum') partes.push(svgMao2(c, 36, 198, roupa));
      if (c.arma !== 'nenhuma') partes.push(svgArma(c, 166, 198));
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 260" role="img">' + partes.join('') + '</svg>';
    }

    const prop = { magro: { ombro: 27, quadril: 24, braco: 10, escalaCabeca: 0.96 },
      normal: { ombro: 32, quadril: 28, braco: 11.5, escalaCabeca: 1 },
      forte: { ombro: 40, quadril: 32, braco: 14, escalaCabeca: 0.97 },
      baixo: { ombro: 30, quadril: 28, braco: 11, escalaCabeca: 1.08 } }[c.corpo];
    const yOmbro = 140, yQuadril = 196, yPe = 240;
    const meditando = c.pose === 'meditando';
    const maos = { parado: { d: [cx + prop.ombro + 17, 190], e: [cx - prop.ombro - 17, 190] },
      acenando: { d: [cx + prop.ombro + 24, 96], e: [cx - prop.ombro - 17, 190] },
      batalha: { d: [cx + prop.ombro + 24, 158], e: [cx - prop.ombro - 22, 170] },
      meditando: { d: [cx + 24, 206], e: [cx - 24, 206] } }[c.pose];

    if (c.capa !== 'nenhuma') {
      const capa = hexDe(PALETAS.roupa, c.capa);
      partes.push('<path d="M' + (cx - prop.ombro - 6) + ' ' + (yOmbro - 2) + ' Q' + (cx - prop.ombro - 30) +
        ' 200 ' + (cx - 44) + ' 246 Q' + cx + ' 232 ' + (cx + 44) + ' 246 Q' + (cx + prop.ombro + 30) +
        ' 200 ' + (cx + prop.ombro + 6) + ' ' + (yOmbro - 2) + ' Q' + cx + ' ' + (yOmbro + 14) + ' ' +
        (cx - prop.ombro - 6) + ' ' + (yOmbro - 2) + ' Z" fill="' + escurecer(capa, 0.85) + '"' + contorno + '/>');
    }
    partes.push(svgCabeloTras(c, cx, cy, cabelo));

    /* pernas curtas + sapatos (ou cruzadas meditando) */
    if (meditando) {
      partes.push('<path d="M' + (cx - 56) + ' 226 Q' + cx + ' 192 ' + (cx + 56) + ' 226 Q' + cx +
        ' 246 ' + (cx - 56) + ' 226 Z" fill="' + escurecer(detalhe, 0.9) + '"' + contorno + '/>');
    } else if (c.roupa !== 'vestido' && c.roupa !== 'tunica-longa' && c.roupa !== 'manto') {
      const calca = c.roupa === 'armadura' ? '#6e7585' : escurecer(detalhe, 0.95);
      [-1, 1].forEach((s) => {
        partes.push('<path d="M' + (cx + s * 4) + ' ' + (yQuadril - 4) + ' L' + (cx + s * (prop.quadril - 3)) +
          ' ' + (yQuadril - 4) + ' L' + (cx + s * (prop.quadril - 6)) + ' 228 L' + (cx + s * 6) +
          ' 228 Z" fill="' + calca + '"' + contorno + '/>');
        partes.push('<path d="M' + (cx + s * 3) + ' 226 L' + (cx + s * (prop.quadril - 4)) +
          ' 226 L' + (cx + s * (prop.quadril + 4)) + ' ' + yPe + ' L' + (cx + s * 2) + ' ' + yPe +
          ' Z" fill="#3a2a3f"' + contorno + '/>');
      });
    } else {
      [-1, 1].forEach((s) => {
        partes.push('<rect x="' + (cx + s * 16 - 7) + '" y="214" width="14" height="16" rx="6" fill="' + pele + '"' + contorno + '/>');
        partes.push('<path d="M' + (cx + s * 16 - 10) + ' 228 L' + (cx + s * 16 + 10) + ' 228 L' +
          (cx + s * 16 + 13) + ' ' + yPe + ' L' + (cx + s * 16 - 11) + ' ' + yPe + ' Z" fill="#3a2a3f"' + contorno + '/>');
      });
    }

    /* tronco */
    const troncoTopo = 'M' + (cx - prop.ombro) + ' ' + yOmbro + ' Q' + cx + ' ' + (yOmbro - 12) + ' ' +
      (cx + prop.ombro) + ' ' + yOmbro;
    if (c.roupa === 'vestido' || c.roupa === 'tunica-longa' || c.roupa === 'manto') {
      const barra = meditando ? 224 : 222;
      partes.push('<path d="' + troncoTopo + ' L' + (cx + prop.quadril + 22) + ' ' + barra + ' Q' + cx + ' ' +
        (barra + 12) + ' ' + (cx - prop.quadril - 22) + ' ' + barra + ' Z" fill="' + roupa + '"' + contorno + '/>');
      partes.push('<path d="M' + (cx - prop.quadril - 14) + ' ' + (barra - 8) + ' Q' + cx + ' ' + (barra + 4) +
        ' ' + (cx + prop.quadril + 14) + ' ' + (barra - 8) + '" stroke="' + detalhe +
        '" stroke-width="6" fill="none" stroke-linecap="round"/>');
    } else {
      partes.push('<path d="' + troncoTopo + ' L' + (cx + prop.quadril) + ' ' + (yQuadril + 6) + ' Q' + cx +
        ' ' + (yQuadril + 14) + ' ' + (cx - prop.quadril) + ' ' + (yQuadril + 6) + ' Z" fill="' +
        (c.roupa === 'armadura' ? '#aab3c4' : roupa) + '"' + contorno + '/>');
    }
    if (c.roupa === 'casual') {
      partes.push('<path d="M' + (cx - 15) + ' ' + (yOmbro - 3) + ' Q' + cx + ' ' + (yOmbro + 13) + ' ' +
        (cx + 15) + ' ' + (yOmbro - 3) + '" stroke="' + detalhe + '" stroke-width="6" fill="none" stroke-linecap="round"/>' +
        '<circle cx="' + cx + '" cy="' + (yOmbro + 34) + '" r="10" fill="' + detalhe + '"/>' +
        '<path d="M' + cx + ' ' + (yOmbro + 27) + ' l2.4 5 5.4.8 -3.9 3.8.9 5.4 -4.8-2.6 -4.8 2.6.9-5.4 ' +
        '-3.9-3.8 5.4-.8 Z" fill="#ffffff"/>');
    } else if (c.roupa === 'moletom') {
      partes.push('<path d="M' + (cx - 22) + ' ' + (yOmbro + 2) + ' Q' + cx + ' ' + (yOmbro + 22) + ' ' +
        (cx + 22) + ' ' + (yOmbro + 2) + ' L' + (cx + 16) + ' ' + (yOmbro - 8) + ' Q' + cx + ' ' +
        (yOmbro + 4) + ' ' + (cx - 16) + ' ' + (yOmbro - 8) + ' Z" fill="' + roupaEscura + '"' + contorno + '/>' +
        '<path d="M' + (cx - 7) + ' ' + (yOmbro + 18) + ' v16 M' + (cx + 7) + ' ' + (yOmbro + 18) + ' v16" stroke="' +
        detalhe + '" stroke-width="4" stroke-linecap="round"/>' +
        '<path d="M' + (cx - 20) + ' ' + (yQuadril - 16) + ' h40 l-6 20 h-28 Z" fill="' + roupaEscura + '"' + contorno + '/>');
    } else if (c.roupa === 'jaqueta') {
      partes.push('<path d="M' + cx + ' ' + (yOmbro - 4) + ' L' + (cx - 16) + ' ' + (yQuadril + 4) + ' L' +
        (cx + 16) + ' ' + (yQuadril + 4) + ' Z" fill="' + detalhe + '"/>' +
        '<path d="M' + (cx - 18) + ' ' + (yOmbro - 6) + ' L' + cx + ' ' + (yOmbro + 24) + ' L' + (cx + 18) +
        ' ' + (yOmbro - 6) + '" stroke="' + roupaEscura + '" stroke-width="7" fill="none" stroke-linejoin="round"/>');
    } else if (c.roupa === 'terno') {
      partes.push('<path d="M' + (cx - 17) + ' ' + (yOmbro - 4) + ' L' + cx + ' ' + (yOmbro + 38) + ' L' +
        (cx + 17) + ' ' + (yOmbro - 4) + ' Q' + cx + ' ' + (yOmbro + 6) + ' ' + (cx - 17) + ' ' + (yOmbro - 4) +
        ' Z" fill="#f7f3fb"/>' +
        '<path d="M' + cx + ' ' + (yOmbro + 8) + ' l-6 10 6 34 6-34 Z" fill="' + detalhe + '"' + contorno + '/>' +
        '<circle cx="' + cx + '" cy="' + (yOmbro + 8) + '" r="5" fill="' + escurecer(detalhe, 0.8) + '"/>');
    } else if (c.roupa === 'armadura') {
      partes.push('<path d="M' + (cx - prop.ombro + 5) + ' ' + (yOmbro + 24) + ' Q' + cx + ' ' + (yOmbro + 38) +
        ' ' + (cx + prop.ombro - 5) + ' ' + (yOmbro + 24) + '" stroke="#7d8698" stroke-width="4" fill="none"/>' +
        '<circle cx="' + cx + '" cy="' + (yOmbro + 42) + '" r="9" fill="' + detalhe + '"' + contorno + '/>' +
        '<rect x="' + (cx - prop.quadril) + '" y="' + (yQuadril - 8) + '" width="' + prop.quadril * 2 +
        '" height="10" rx="4" fill="#7d5636"' + contorno + '/>');
    } else if (c.roupa === 'explorador') {
      partes.push('<path d="M' + (cx - prop.ombro + 4) + ' ' + (yOmbro + 8) + ' L' + (cx + prop.quadril - 4) +
        ' ' + (yQuadril - 4) + '" stroke="#7d5636" stroke-width="9" stroke-linecap="round"/>' +
        '<rect x="' + (cx - prop.quadril) + '" y="' + (yQuadril - 10) + '" width="' + prop.quadril * 2 +
        '" height="11" rx="4" fill="#7d5636"' + contorno + '/>' +
        '<rect x="' + (cx + 8) + '" y="' + (yQuadril - 24) + '" width="17" height="15" rx="4" fill="' + detalhe + '"' + contorno + '/>');
    } else if (c.roupa === 'nobre' || c.roupa === 'vestido') {
      partes.push('<path d="M' + (cx - 17) + ' ' + (yOmbro - 4) + ' Q' + cx + ' ' + (yOmbro + 16) + ' ' +
        (cx + 17) + ' ' + (yOmbro - 4) + '" stroke="' + detalhe + '" stroke-width="7" fill="none" stroke-linecap="round"/>' +
        '<circle cx="' + cx + '" cy="' + (yOmbro + 22) + '" r="6.4" fill="' + detalhe + '"' + contorno + '/>');
    } else if (c.roupa === 'manto') {
      partes.push('<path d="M' + (cx - 14) + ' ' + (yOmbro - 5) + ' L' + cx + ' ' + (yOmbro + 34) + ' L' +
        (cx + 14) + ' ' + (yOmbro - 5) + ' Q' + cx + ' ' + (yOmbro + 5) + ' ' + (cx - 14) + ' ' + (yOmbro - 5) +
        ' Z" fill="' + pele + '"/><circle cx="' + cx + '" cy="' + (yOmbro + 42) + '" r="7" fill="#f6d67c"' + contorno + '/>');
    } else if (c.roupa === 'pijama') {
      partes.push('<path d="M' + (cx - 14) + ' ' + (yOmbro - 4) + ' L' + cx + ' ' + (yOmbro + 16) + ' L' +
        (cx + 14) + ' ' + (yOmbro - 4) + '" stroke="' + detalhe + '" stroke-width="5" fill="none" stroke-linejoin="round"/>' +
        [[-16, 34], [14, 48], [-8, 58]].map((q) => '<path d="M' + (cx + q[0]) + ' ' + (yOmbro + q[1]) +
          ' l2 4.4 4.8.7 -3.5 3.4.8 4.8 -4.3-2.3 -4.3 2.3.8-4.8 -3.5-3.4 4.8-.7 Z" fill="' + detalhe + '"/>').join(''));
    } else if (c.roupa === 'kimono') {
      partes.push('<path d="M' + (cx - 18) + ' ' + (yOmbro - 5) + ' L' + (cx + 14) + ' ' + (yOmbro + 42) +
        ' M' + (cx + 18) + ' ' + (yOmbro - 5) + ' L' + (cx - 14) + ' ' + (yOmbro + 42) +
        '" stroke="' + detalhe + '" stroke-width="7" stroke-linecap="round"/>' +
        '<rect x="' + (cx - prop.quadril) + '" y="' + (yQuadril - 16) + '" width="' + prop.quadril * 2 +
        '" height="15" rx="5" fill="' + detalhe + '"' + contorno + '/>');
    } else if (c.roupa === 'aventureiro') {
      partes.push('<path d="M' + (cx - prop.ombro + 3) + ' ' + (yOmbro + 12) + ' L' + (cx + prop.quadril - 3) +
        ' ' + (yQuadril - 8) + '" stroke="#5d3d22" stroke-width="10" stroke-linecap="round"/>' +
        '<circle cx="' + (cx - 8) + '" cy="' + (yOmbro + 30) + '" r="6" fill="#f6d67c"' + contorno + '/>' +
        '<rect x="' + (cx - prop.quadril) + '" y="' + (yQuadril - 10) + '" width="' + prop.quadril * 2 +
        '" height="11" rx="4" fill="#5d3d22"' + contorno + '/>');
    } else {
      partes.push('<rect x="' + (cx - prop.quadril) + '" y="' + (yQuadril - 10) + '" width="' + prop.quadril * 2 +
        '" height="11" rx="4" fill="#7d5636"' + contorno + '/><rect x="' + (cx - 7) + '" y="' + (yQuadril - 9) +
        '" width="14" height="9" rx="3" fill="#f6d67c"' + contorno + '/>');
    }
    if (c.extras.includes('colar')) partes.push('<path d="M' + (cx - 16) + ' ' + (yOmbro - 2) + ' Q' + cx + ' ' +
      (yOmbro + 24) + ' ' + (cx + 16) + ' ' + (yOmbro - 2) + '" stroke="#f6d67c" stroke-width="3.4" fill="none"/>' +
      '<path d="M' + cx + ' ' + (yOmbro + 20) + ' l6 9 -6 9 -6-9 Z" fill="#8b5cf6"' + contorno + '/>');

    /* braços curtos */
    const braco = (s, mao) => {
      const ombro = [cx + s * (prop.ombro - 4), yOmbro + 8];
      const cotovelo = [(ombro[0] + mao[0]) / 2 + s * 8, (ombro[1] + mao[1]) / 2 + 7];
      const manga = c.roupa === 'armadura' ? '#aab3c4' : roupa;
      return '<path d="M' + ombro[0] + ' ' + ombro[1] + ' L' + cotovelo[0] + ' ' + cotovelo[1] +
        '" stroke="' + manga + '" stroke-width="' + prop.braco * 1.85 + '" stroke-linecap="round"/>' +
        '<path d="M' + cotovelo[0] + ' ' + cotovelo[1] + ' L' + mao[0] + ' ' + mao[1] + '" stroke="' + pele +
        '" stroke-width="' + prop.braco * 1.3 + '" stroke-linecap="round"/>' +
        '<circle cx="' + mao[0] + '" cy="' + mao[1] + '" r="' + prop.braco * 0.78 + '" fill="' + pele + '"' + contorno + '/>';
    };
    partes.push(braco(-1, maos.e));
    partes.push(braco(1, maos.d));
    if (c.pose === 'acenando') partes.push('<path d="M' + (maos.d[0] + 16) + ' ' + (maos.d[1] - 18) +
      ' q9 9 2 20 M' + (maos.d[0] + 25) + ' ' + (maos.d[1] - 25) + ' q13 13 3 31" stroke="#8b5cf6" ' +
      'stroke-width="3.6" fill="none" stroke-linecap="round"/>');

    /* cabeça grande chibi */
    const esc = prop.escalaCabeca;
    partes.push('<g transform="translate(' + cx + ' ' + cy + ') scale(' + esc + ') translate(' + (-cx) + ' ' + (-cy) + ')">');
    partes.push('<rect x="' + (cx - 10) + '" y="' + (cy + 42) + '" width="20" height="20" rx="8" fill="' +
      escurecer(pele, 0.92) + '"/>');
    if (c.cabeca !== 'orelhas-elfo') partes.push([-1, 1].map((s) =>
      '<circle cx="' + (cx + s * 55) + '" cy="' + (cy + 8) + '" r="9" fill="' + pele + '"' + contorno + '/>' +
      '<circle cx="' + (cx + s * 55) + '" cy="' + (cy + 8) + '" r="4" fill="#f49ac1" opacity="0.6"/>').join(''));
    partes.push('<ellipse cx="' + cx + '" cy="' + cy + '" rx="57" ry="54" fill="' + pele + '"' + contorno + '/>');
    partes.push('<ellipse cx="' + (cx - 30) + '" cy="' + (cy + 34) + '" rx="24" ry="14" fill="#ffffff" opacity="0.13"/>');
    if (c.extras.includes('barba')) partes.push('<path d="M' + (cx - 46) + ' ' + (cy + 14) +
      ' Q' + cx + ' ' + (cy + 104) + ' ' + (cx + 46) + ' ' + (cy + 14) +
      ' Q' + cx + ' ' + (cy + 52) + ' ' + (cx - 46) + ' ' + (cy + 14) + ' Z" fill="' + cabelo + '"' + contorno + '/>');
    partes.push(svgRosto(c, cx, cy, false, corOlho, cabelo));
    partes.push(svgCabeloFrente(c, cx, cy, cabelo));
    partes.push(svgOculos(c, cx, cy));
    partes.push(svgCabecaItem(c, cx, cy, roupa, pele, detalhe));
    partes.push('</g>');
    if (c.extras.includes('cachecol')) partes.push(
      '<path d="M' + (cx - 27) + ' ' + (yOmbro - 8) + ' Q' + cx + ' ' + (yOmbro + 10) + ' ' + (cx + 27) + ' ' +
      (yOmbro - 8) + ' L' + (cx + 27) + ' ' + (yOmbro + 7) + ' Q' + cx + ' ' + (yOmbro + 25) + ' ' + (cx - 27) +
      ' ' + (yOmbro + 7) + ' Z" fill="' + detalhe + '"' + contorno + '/><rect x="' + (cx + 10) + '" y="' +
      (yOmbro + 14) + '" width="17" height="38" rx="6" fill="' + escurecer(detalhe, 0.85) + '"' + contorno + '/>');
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

  /* ---- Minha imagem: importação própria do usuário (sem arte embutida) ---- */
  const LIMITE_IMAGEM_BYTES = 12 * 1024 * 1024; // arquivo de entrada
  const TIPOS_IMAGEM = ['image/png', 'image/jpeg', 'image/webp'];
  function validarArquivoImagem(arquivo) {
    if (!arquivo) return { ok: false, motivo: 'Nenhuma imagem escolhida.' };
    if (!TIPOS_IMAGEM.includes(arquivo.type))
      return { ok: false, motivo: 'Use uma imagem PNG, JPG ou WebP.' };
    if (!(arquivo.size > 0)) return { ok: false, motivo: 'Essa imagem está vazia.' };
    if (arquivo.size > LIMITE_IMAGEM_BYTES)
      return { ok: false, motivo: 'Imagem grande demais: o limite é 12 MB. Ela é comprimida aqui antes de ir para a sala.' };
    return { ok: true };
  }
  function normalizarAjusteImagem(a) {
    const o = (a && typeof a === 'object') ? a : {};
    return { zoom: clamp(num(o.zoom, 1), 0.5, 3),
             x: clamp(num(o.x, 0), -100, 100), y: clamp(num(o.y, 0), -100, 100) };
  }
  /* Retângulo de desenho (cover + zoom + deslocamento) numa saída quadrada.
     Fundo transparente da origem é preservado: nada é pintado atrás. */
  function calcularRecorteImagem(largura, altura, ajuste, saida) {
    const lado = Math.max(1, Math.round(num(saida, 512)));
    const w0 = Math.max(1, num(largura, 1)), h0 = Math.max(1, num(altura, 1));
    const aj = normalizarAjusteImagem(ajuste);
    const escala = Math.max(lado / w0, lado / h0) * aj.zoom;
    const w = w0 * escala, h = h0 * escala;
    return { x: (lado - w) / 2 + (aj.x / 100) * (lado / 2),
             y: (lado - h) / 2 + (aj.y / 100) * (lado / 2), w, h, lado };
  }

  /* Peça isolada em SVG (para o pacote de assets baixar e reutilizar).
     Mesma arte do gerador, camada por camada, fundo transparente. */
  function gerarSVGPeca(categoria, opcao, extras) {
    const c = normalizarConfig(Object.assign({}, extras || {}, { [categoria]: opcao }));
    const cx = 100, cy = 84;
    const pele = hexDe(PALETAS.pele, c.pele);
    const cabelo = hexDe(PALETAS.cabelo, c.cabeloCor);
    const roupa = hexDe(PALETAS.roupa, c.roupaCor);
    const detalhe = hexDe(PALETAS.roupa, c.detalheCor);
    const corOlho = hexDe(PALETAS.olhos, c.olhosCor);
    let corpo = '';
    if (categoria === 'cabelo') corpo = svgCabeloFrente(c, cx, cy, cabelo);
    else if (categoria === 'cabeloTras') corpo = svgCabeloTras(c, cx, cy, cabelo);
    else if (categoria === 'olhos') corpo = svgOlho(c, cx, cy, -1, corOlho) + svgOlho(c, cx, cy, 1, corOlho);
    else if (categoria === 'boca') corpo = svgBoca(c, cx, cy, false);
    else if (categoria === 'sobrancelha') corpo = svgSobrancelha(c, cx, cy, cabelo);
    else if (categoria === 'cabeca') corpo = svgCabecaItem(c, cx, cy, roupa, pele, detalhe);
    else if (categoria === 'oculos') corpo = svgOculos(c, cx, cy);
    else if (categoria === 'arma') corpo = svgArma(c, 100, 150);
    else if (categoria === 'mao2') corpo = svgMao2(c, 100, 150, roupa);
    else if (categoria === 'fundo') corpo = svgFundo(c.fundo);
    else return '';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 260" role="img">' + corpo + '</svg>';
  }

  const svgParaDataUrl = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

  return { uid, esc, clone, clamp, DADOS, TIPOS_BLOCO, SIMBOLOS, criarBloco, validarBloco,
    normalizarBloco, fichaEmBranco, modelos, normalizarFicha, serializarFicha, desserializarFicha,
    moverBloco, recursoDaMagia, podeUsarMagia, gastarRecurso, fichaParaServidor, converterRolagem,
    OPCOES, PALETAS, CONFIG_PADRAO, PRESETS, normalizarConfig, configAleatoria,
    gerarSVGPersonagem, gerarSVGPeca, svgParaDataUrl, LIMITE_IMAGEM_BYTES, TIPOS_IMAGEM,
    validarArquivoImagem, normalizarAjusteImagem, calcularRecorteImagem };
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
  let modoGerador = 'desenho';   // desenho | imagem (Minha imagem)
  let minhaImagem = null;        // {origem, nome, ajuste, img} já comprimida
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
      retrato: f.retrato.tipo === 'imagem' ? { tipo: 'imagem', ajuste: L.clone(f.retrato.ajuste) }
        : f.retrato.config ? { tipo: 'gerador', config: L.clone(f.retrato.config) }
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
      el.innerHTML = '<img alt="" draggable="false" style="width:100%;height:100%;object-fit:cover;object-position:center">';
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
  function abrirGerador(modo) {
    fichaAlheia = null; carregarMinhaFicha();
    configGerador = L.normalizarConfig(ficha.retrato.config);
    modoGerador = modo === 'imagem' ? 'imagem' : 'desenho';
    if (modoGerador === 'imagem' && !minhaImagem && ficha.retrato.origem)
      carregarMinhaImagem(ficha.retrato.origem, ficha.nome, ficha.retrato.ajuste);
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
          '<label class="fch-btn-simbolo fch-foto-label" title="Minha imagem: importar PNG, JPG ou WebP" aria-label="Minha imagem: importar PNG, JPG ou WebP">▣' +
            '<input type="file" accept="image/png,image/jpeg,image/webp" data-campo="foto" hidden></label>' +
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
  const ROTULOS = { especie: '◐ Espécie', pele: '◐ Tom de pele / cor', corpo: '♟ Corpo',
    olhos: '◉ Olhos', olhosCor: '◉ Cor dos olhos', boca: '◡ Boca', sobrancelha: '⌒ Sobrancelhas',
    cabelo: '✂ Cabelo (frente)', cabeloTras: '✂ Cabelo (atrás)', cabeloCor: '✂ Cor do cabelo',
    roupa: '♟ Roupa', roupaCor: '♟ Cor da roupa', detalheCor: '✦ Cor dos detalhes',
    cabeca: '♛ Na cabeça', capa: '♛ Capa', arma: '⚔ Mão direita', mao2: '✦ Outra mão',
    oculos: '◎ Óculos', extras: '✦ Extras', pose: '♟ Pose', fundo: '▣ Fundo' };
  const ehPaleta = (k) => ['pele', 'olhosCor', 'cabeloCor', 'roupaCor', 'detalheCor', 'capa'].includes(k);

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

  const abasGerador = () => '<div class="fch-abas" role="tablist" aria-label="Modo do retrato">' +
    '<button type="button" role="tab" aria-selected="' + (modoGerador === 'desenho') +
      '" class="fch-aba' + (modoGerador === 'desenho' ? ' sel' : '') +
      '" data-acao="modo-desenho" title="Desenhar o personagem no gerador">✿ Desenhar</button>' +
    '<button type="button" role="tab" aria-selected="' + (modoGerador === 'imagem') +
      '" class="fch-aba' + (modoGerador === 'imagem' ? ' sel' : '') +
      '" data-acao="modo-imagem" title="Minha imagem: usar uma imagem do seu aparelho">▣ Minha imagem</button></div>';

  function renderGerador() {
    if (modoGerador === 'imagem') return renderMinhaImagem();
    const gosma = configGerador.especie === 'gosma';
    const secoes = ['especie', 'pele', 'olhos', 'olhosCor', 'boca', 'sobrancelha', 'cabelo',
      'cabeloTras', 'cabeloCor', 'roupa', 'roupaCor', 'detalheCor', 'cabeca', 'capa', 'arma',
      'mao2', 'oculos', 'extras', 'corpo', 'pose', 'fundo']
      .filter((k) => !(gosma && ['corpo', 'cabelo', 'cabeloTras', 'cabeloCor', 'roupa', 'roupaCor',
        'sobrancelha'].includes(k)));
    conteudo().innerHTML = cabecalhoSimples('Gerador de personagem') + abasGerador() +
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
        '<button type="button" class="fch-btn" data-acao="modo-imagem" title="Usar uma imagem do seu aparelho">▣ Minha imagem</button>' +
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

  /* ---------- Minha imagem (importação própria) ---------- */
  const CHAVE_MEUS_TOKENS = 'frontiers.meusTokens.v1';
  function meusTokens() {
    try { const l = JSON.parse(localStorage.getItem(CHAVE_MEUS_TOKENS) || '[]');
      return Array.isArray(l) ? l.filter((t) => t && t.id && t.imagem) : []; }
    catch (e) { return []; }
  }
  function gravarMeusTokens(lista) {
    try { localStorage.setItem(CHAVE_MEUS_TOKENS, JSON.stringify(lista.slice(0, 24))); return true; }
    catch (e) { toast('Sem espaço neste aparelho para guardar mais tokens. Apague algum de Meus tokens.'); return false; }
  }
  function comprimirOrigem(img, tipo) {
    // Reduz no aparelho: máx. 1024px; WebP preserva transparência (PNG/WebP),
    // JPG continua JPG. Diminui até caber sem pesar a sala.
    const comAlpha = tipo === 'image/png' || tipo === 'image/webp';
    for (const max of [1024, 768, 512]) {
      const escala = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * escala));
      canvas.height = Math.max(1, Math.round(img.height * escala));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      let url = canvas.toDataURL(comAlpha ? 'image/webp' : 'image/jpeg', 0.88);
      if (comAlpha && !url.startsWith('data:image/webp')) url = canvas.toDataURL('image/png');
      if (url.length <= 650000 || max === 512) return url;
    }
    return '';
  }
  function carregarMinhaImagem(origem, nome, ajuste) {
    const img = new Image();
    img.onload = () => {
      minhaImagem = { origem, nome: nome || 'Minha imagem', img,
        ajuste: L.normalizarAjusteImagem(ajuste) };
      if (visao === 'gerador' && modoGerador === 'imagem') renderMinhaImagem();
    };
    img.onerror = () => toast('Não consegui ler essa imagem.');
    img.src = origem;
  }
  function importarFoto(arquivo) {
    const v = L.validarArquivoImagem(arquivo);
    if (!v.ok) { if (arquivo) toast(v.motivo); return; }
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => {
      const origem = comprimirOrigem(img, arquivo.type);
      URL.revokeObjectURL(url);
      modoGerador = 'imagem';
      carregarMinhaImagem(origem, arquivo.name.replace(/\.[^.]+$/, ''), null);
      abrir('gerador');
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('Não consegui ler essa imagem. Use PNG, JPG ou WebP.'); };
    img.src = url;
  }
  function desenharMinhaImagem(canvas) {
    if (!canvas || !minhaImagem) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const r = L.calcularRecorteImagem(minhaImagem.img.width, minhaImagem.img.height,
      minhaImagem.ajuste, canvas.width);
    ctx.drawImage(minhaImagem.img, r.x, r.y, r.w, r.h);
  }
  function atualizarPreviaMinhaImagem() {
    desenharMinhaImagem(conteudo().querySelector('.fch-minha-previa'));
    desenharMinhaImagem(conteudo().querySelector('.fch-minha-token'));
  }
  function imagemRecortada() { // quadrada, fundo transparente preservado
    if (!minhaImagem) return '';
    for (const lado of [512, 384, 320]) {
      const canvas = document.createElement('canvas');
      canvas.width = lado; canvas.height = lado;
      desenharMinhaImagem(canvas);
      let url = canvas.toDataURL('image/webp', 0.9);
      if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/png');
      if (url.length <= 480000 || lado === 320) return url;
    }
    return '';
  }
  function usarMinhaImagemComoRetrato() {
    if (!minhaImagem) { toast('Escolha uma imagem primeiro.'); return false; }
    ficha.retrato = { tipo: 'imagem', imagem: imagemRecortada(), origem: minhaImagem.origem,
      ajuste: L.clone(minhaImagem.ajuste), config: ficha.retrato.config || null };
    salvar();
    return true;
  }
  function renderMinhaImagem() {
    const tem = !!minhaImagem;
    const aj = tem ? minhaImagem.ajuste : { zoom: 1, x: 0, y: 0 };
    const controle = (chave, simbolo, rotulo, min, max, valor) =>
      '<label class="fch-ajuste"><span title="' + rotulo + '">' + simbolo + ' ' + rotulo + '</span>' +
      '<input type="range" min="' + min + '" max="' + max + '" step="1" value="' + valor +
      '" data-ajuste="' + chave + '" aria-label="' + rotulo + '"' + (tem ? '' : ' disabled') + '></label>';
    const salvos = meusTokens();
    conteudo().innerHTML = cabecalhoSimples('Gerador de personagem') + abasGerador() +
      '<p class="fch-meta">Sua imagem vira retrato e token. PNG com fundo transparente continua transparente. ' +
      'Limite de 12 MB; ela é comprimida aqui no aparelho antes de ir para a sala.</p>' +
      '<label class="fch-btn fch-btn-primario fch-foto-label-texto" title="Escolher PNG, JPG ou WebP do aparelho">▣ ' +
        (tem ? 'Trocar imagem' : 'Escolher minha imagem') +
        '<input type="file" accept="image/png,image/jpeg,image/webp" data-campo="foto" hidden></label>' +
      (tem
        ? '<div class="fch-previas"><div class="fch-previa-grande fch-minha-grande">' +
            '<canvas class="fch-minha-previa" width="512" height="512" title="Arraste para posicionar" aria-label="Prévia da sua imagem. Arraste para posicionar."></canvas></div>' +
          '<div class="fch-previa-lado"><div class="fch-previa-token"><canvas class="fch-minha-token" width="160" height="160"></canvas></div>' +
          '<span class="fch-meta">tamanho do token</span></div></div>' +
          controle('zoom', '◎', 'Zoom', 50, 300, Math.round(aj.zoom * 100)) +
          controle('x', '↔', 'Mover para os lados', -100, 100, Math.round(aj.x)) +
          controle('y', '↕', 'Mover para cima/baixo', -100, 100, Math.round(aj.y)) +
          '<div class="fch-gerador-rodape">' +
            '<button type="button" class="fch-btn fch-btn-primario" data-acao="usar-minha-imagem">Usar como retrato e token</button>' +
            '<button type="button" class="fch-btn" data-acao="minha-imagem-mesa" title="Salvar o retrato e pôr o token na cena">⬤ Colocar na mesa</button>' +
            btnSimbolo('salvar-meu-token', '☆', 'Salvar em Meus tokens (neste aparelho)') +
            btnSimbolo('exportar-minha-imagem', '⬇', 'Exportar PNG') +
          '</div>'
        : '<div class="fch-previa-grande fch-minha-vazia"><span>▣</span><p class="fch-meta">Nenhuma imagem ainda.</p></div>') +
      '<h3 class="fch-meus-titulo">☆ Meus tokens</h3>' +
      (salvos.length
        ? '<div class="fch-meus-tokens">' + salvos.map((t) =>
            '<div class="fch-meu-token"><img alt="" src="' + t.imagem + '">' +
            '<span title="' + esc(t.nome) + '">' + esc(t.nome) + '</span>' +
            '<div class="fch-meu-acoes">' +
              '<button type="button" class="fch-btn-simbolo" data-acao="usar-meu-token" data-id="' + t.id + '" title="Usar como retrato" aria-label="Usar como retrato">✓</button>' +
              '<button type="button" class="fch-btn-simbolo" data-acao="meu-token-mesa" data-id="' + t.id + '" title="Colocar na mesa" aria-label="Colocar na mesa">⬤</button>' +
              '<button type="button" class="fch-btn-simbolo" data-acao="apagar-meu-token" data-id="' + t.id + '" title="Apagar de Meus tokens" aria-label="Apagar de Meus tokens">✕</button>' +
            '</div></div>').join('') + '</div>' +
          '<p class="fch-meta">Meus tokens ficam guardados neste aparelho.</p>'
        : '<p class="fch-meta">Nada salvo ainda. Monte ou importe e toque em ☆.</p>');
    atualizarPreviaMinhaImagem();
    const previa = conteudo().querySelector('.fch-minha-previa');
    if (previa && minhaImagem) { // arrastar posiciona (mouse e toque)
      let arrastando = null;
      previa.addEventListener('pointerdown', (e) => {
        arrastando = { x: e.clientX, y: e.clientY, aj: { ...minhaImagem.ajuste } };
        previa.setPointerCapture(e.pointerId);
      });
      previa.addEventListener('pointermove', (e) => {
        if (!arrastando) return;
        const caixa = previa.getBoundingClientRect();
        minhaImagem.ajuste.x = L.clamp(arrastando.aj.x + (e.clientX - arrastando.x) / caixa.width * 200, -100, 100);
        minhaImagem.ajuste.y = L.clamp(arrastando.aj.y + (e.clientY - arrastando.y) / caixa.height * 200, -100, 100);
        atualizarPreviaMinhaImagem();
        conteudo().querySelectorAll('[data-ajuste]').forEach((el) => {
          if (el.dataset.ajuste === 'x') el.value = Math.round(minhaImagem.ajuste.x);
          if (el.dataset.ajuste === 'y') el.value = Math.round(minhaImagem.ajuste.y);
        });
      });
      const soltar = () => { arrastando = null; };
      previa.addEventListener('pointerup', soltar);
      previa.addEventListener('pointercancel', soltar);
    }
  }
  function aplicarMeuToken(id, paraMesa) {
    const t = meusTokens().find((x) => x.id === id);
    if (!t) return;
    ficha.retrato = { tipo: 'imagem', imagem: t.imagem, origem: t.origem || '',
      ajuste: L.normalizarAjusteImagem(t.ajuste), config: ficha.retrato.config || null };
    salvar();
    if (t.origem) carregarMinhaImagem(t.origem, t.nome, t.ajuste);
    if (paraMesa) colocarNaMesa();
    else { visao = 'ficha'; renderFicha(); toast('Retrato trocado para "' + t.nome + '".'); }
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
      case 'modo-desenho': modoGerador = 'desenho'; renderGerador(); break;
      case 'modo-imagem': abrirGerador('imagem'); break;
      case 'usar-minha-imagem':
        if (usarMinhaImagemComoRetrato()) { visao = 'ficha'; renderFicha();
          toast('Sua imagem virou o retrato. Use "Colocar na mesa" para criar o token.'); } break;
      case 'minha-imagem-mesa':
        if (usarMinhaImagemComoRetrato()) colocarNaMesa(); break;
      case 'salvar-meu-token': {
        if (!minhaImagem) break;
        const lista = meusTokens();
        lista.unshift({ id: L.uid('meu'), nome: (minhaImagem.nome || ficha.nome || 'Meu token').slice(0, 40),
          imagem: imagemRecortada(), origem: minhaImagem.origem,
          ajuste: L.clone(minhaImagem.ajuste), criadoEm: Date.now() });
        if (gravarMeusTokens(lista)) { renderMinhaImagem(); toast('Salvo em Meus tokens, neste aparelho.'); }
        break; }
      case 'exportar-minha-imagem': {
        if (!minhaImagem) break;
        const canvas = document.createElement('canvas');
        canvas.width = 512; canvas.height = 512; desenharMinhaImagem(canvas);
        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = (minhaImagem.nome || ficha.nome || 'meu-token').replace(/[^\wÀ-ÿ -]/g, '').trim() + '.png';
        a.click(); toast('PNG exportado.'); break; }
      case 'usar-meu-token': aplicarMeuToken(id, false); break;
      case 'meu-token-mesa': aplicarMeuToken(id, true); break;
      case 'apagar-meu-token':
        gravarMeusTokens(meusTokens().filter((t) => t.id !== id)); renderMinhaImagem(); break;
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
    if (e.target.dataset.ajuste && minhaImagem) {
      const chave = e.target.dataset.ajuste, valor = Number(e.target.value);
      minhaImagem.ajuste[chave] = chave === 'zoom' ? valor / 100 : valor;
      minhaImagem.ajuste = L.normalizarAjusteImagem(minhaImagem.ajuste);
      atualizarPreviaMinhaImagem(); return;
    }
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
  window.FichaToken = { abrirFicha, abrirGerador, tokenDoPersonagem, abrirFichaDe, renderToken, importarFoto };
  registrarOnState();
}
