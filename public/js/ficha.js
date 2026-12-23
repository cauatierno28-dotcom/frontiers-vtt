/* Frontiers VTT — Ficha + Magias + imagem pronta do personagem.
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
             retrato: { tipo: 'nenhum', imagem: '' }, blocos: [] };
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
    const imagem = typeof r.imagem === 'string' && r.imagem.length <= 900000 ? r.imagem : '';
    return {
      id: memberId || f.id || null,
      nome: String(f.nome || 'Meu personagem').slice(0, 80),
      private: f.private === true,
      // Só imagem pronta: retrato antigo do gerador desenhado mantém a imagem
      // já exportada; sem imagem, cai para o placeholder (config é descartada).
      retrato: {
        tipo: imagem ? 'imagem' : 'nenhum',
        imagem,
        origem: typeof r.origem === 'string' && r.origem.length <= 900000 ? r.origem : '',
        ajuste: normalizarAjusteImagem(r.ajuste),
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

  return { uid, esc, clone, clamp, DADOS, TIPOS_BLOCO, SIMBOLOS, criarBloco, validarBloco,
    normalizarBloco, fichaEmBranco, modelos, normalizarFicha, serializarFicha, desserializarFicha,
    moverBloco, recursoDaMagia, podeUsarMagia, gastarRecurso, fichaParaServidor, converterRolagem,
    LIMITE_IMAGEM_BYTES, TIPOS_IMAGEM,
    validarArquivoImagem, normalizarAjusteImagem, calcularRecorteImagem };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = FichaLogica;
if (typeof window !== 'undefined') window.FichaLogica = FichaLogica;

/* ============================ UI (só no navegador) ============================ */
if (typeof document !== 'undefined') {
  const L = FichaLogica, esc = L.esc;
  const UI=s=>window.FrontiersIdioma?.t(s)||s;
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
  let contextoFicha = '', aplicandoModeloInicial = false;
  const chaveFicha = () => (estado().code || $app()?.roomCode?.() || '') + ':' + (eu().id || '');
  let fichaAlheia = null;    // {memberId, ficha} em modo leitura
  let visao = 'ficha';       // ficha | imagem | editar | adicionar | modelos
  let editandoId = null;
  let suja = false, timerSalvar = null, baseEdicao = null, emEnvio = null;
  let buscaMagia = '', soFavoritas = false;
  let minhaImagem = null;        // {origem, nome, ajuste, img} já comprimida
  let registradoOnState = false, avisouSemApp = false;
  let gaveta = null, focoAntesDaFicha = null;

  function garantirGaveta() {
    if (gaveta) return gaveta;
    gaveta = document.createElement('aside');
    gaveta.className = 'fch-gaveta';
    gaveta.inert = true;
    gaveta.setAttribute('aria-hidden', 'true');
    gaveta.setAttribute('aria-label', 'Ficha do personagem');
    gaveta.innerHTML = '<div class="fch-conteudo"></div>';
    document.body.appendChild(gaveta);
    gaveta.addEventListener('click', aoClicar);
    gaveta.addEventListener('change', aoMudar);
    gaveta.addEventListener('input', aoDigitar);
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || !gaveta.classList.contains('aberta') ||
          document.body.classList.contains('dados-aberto') || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      fechar();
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
      if (contextoFicha && contextoFicha !== chaveFicha()) {
        clearTimeout(timerSalvar); ficha = null; suja = false; baseEdicao = null; emEnvio = null; contextoFicha = '';
        if (gaveta && gaveta.classList.contains('aberta')) fechar();
      }
      if (fichaAlheia && !(state && state.sheets && state.sheets[fichaAlheia.memberId])) {
        fechar(); conteudo().replaceChildren();
        toast(UI("Esta ficha não está mais compartilhada com você."));
      }
      const doServidor = state && state.sheets ? state.sheets[me.id] : null;
      if (!doServidor) return;
      const normalizada = L.normalizarFicha(doServidor, me.id);
      if (suja || visao === 'editar' || visao === 'imagem') return; // não atropela edição local
      if (igual(normalizada, ficha)) return;
      ficha = normalizada; baseEdicao = L.clone(normalizada);
      if (gaveta && gaveta.classList.contains('aberta') && visao === 'ficha' && !fichaAlheia) renderFicha();
    });
  }

  const igual = (a,b) => JSON.stringify(a) === JSON.stringify(b);
  const campos = ['nome','private','retrato'];
  const camposBloco = ['titulo','texto','nome','simbolo','cor','valor','max','dado','bonus','descricao','custo','resourceBlockId','alcance','area','duracao','roll','favorito'];
  const chaveRascunho = key => 'fvtt:ficha:nome:' + key;
  const nomeSalvo = nome => String(nome || 'Meu personagem').slice(0,80);
  function rascunho(key, value) {
    try {
      if (value === undefined) return JSON.parse(sessionStorage.getItem(chaveRascunho(key)) || 'null');
      if (value === null) sessionStorage.removeItem(chaveRascunho(key));
      else sessionStorage.setItem(chaveRascunho(key), JSON.stringify(value));
    } catch (_) { /* navegação privada / armazenamento indisponível */ }
    return null;
  }
  function calcularEdicoes(base, atual) {
    const changes = (before,after,keys) => Object.fromEntries(keys
      .filter(k => !igual(before[k],after[k]))
      .map(k => [k,[before[k] ?? null,after[k] ?? null]]));
    const prev = new Map(base.blocos.map(b=>[b.id,b]));
    const next = new Map(atual.blocos.map(b=>[b.id,b]));
    const blocks = Object.create(null);
    for (const [id,b] of prev) {
      if (!next.has(id)) blocks[id] = {remove:Object.fromEntries(Object.entries(b).filter(([k])=>k==='id' || k==='tipo' || camposBloco.includes(k)))};
    }
    for (const [id,b] of next) {
      if (!prev.has(id)) blocks[id] = {add:b};
      else {
        const fields = changes(prev.get(id),b,camposBloco);
        if (Object.keys(fields).length) blocks[id] = {fields};
      }
    }
    const ordem = [[...prev.keys()],[...next.keys()]];
    return {fields:changes(base,atual,campos),blocks,...(!igual(...ordem) ? {order:ordem} : {})};
  }
  function carregarMinhaFicha() {
    registrarOnState();
    const me = eu(), state = estado(), key = chaveFicha(), novo = contextoFicha !== key || !ficha;
    if (contextoFicha !== key) { clearTimeout(timerSalvar); ficha = null; suja = false; baseEdicao = null; emEnvio = null; contextoFicha = key; }
    const doServidor = me.id && state.sheets ? state.sheets[me.id] : null;
    if (!suja && (doServidor || !ficha)) {
      ficha = L.normalizarFicha(doServidor || L.fichaEmBranco(me.id), me.id);
      baseEdicao = L.clone(ficha);
    }
    if (novo && me.id) {
      const draft = rascunho(key);
      if (draft && typeof draft.nome === 'string') {
        if (nomeSalvo(draft.nome) === ficha.nome) rascunho(key,null);
        else if (draft.antes === ficha.nome) { ficha.nome = draft.nome; salvar(); }
        else {
          toast(UI('Outro nome foi salvo. Seu rascunho não sobrescreveu a ficha.'));
          if (window.confirm(UI('O nome da ficha mudou em outra aba. Quer recuperar o seu rascunho de nome: ') + draft.nome + '?')) {
            rascunho(key,{ antes:ficha.nome,nome:draft.nome }); ficha.nome = draft.nome; salvar();
          } else rascunho(key,null);
        }
      }
    }
    if (!$app() && !avisouSemApp) { avisouSemApp = true; toast(UI("Sem conexão com a mesa: a ficha fica só nesta tela por enquanto.")); }
    return ficha;
  }

  function salvar(agora) {
    suja = true;
    clearTimeout(timerSalvar);
    const key = chaveFicha();
    const enviar = async () => {
      if (!ficha || key !== chaveFicha()) return;
      if (emEnvio) {
        try { await emEnvio; } catch (e) { if (agora) throw e; return; }
        if (key !== chaveFicha() || !suja) return;
        return enviar();
      }
      const me = eu();
      const alvo = L.normalizarFicha(ficha,me.id);
      const base = baseEdicao || L.normalizarFicha(null,me.id);
      const edits = calcularEdicoes(base,alvo);
      if (!Object.keys(edits.fields).length && !Object.keys(edits.blocks).length && !edits.order) {
        suja = false;
        if (rascunho(key) && nomeSalvo(rascunho(key).nome) === alvo.nome) rascunho(key,null);
        return;
      }
      const pedido = api('sheet.save', { sheet:L.fichaParaServidor(alvo), edits });
      emEnvio = pedido;
      try {
        const resposta = await pedido;
        if (key !== chaveFicha()) return;
        const confirmada = L.normalizarFicha(resposta.sheet,me.id);
        if (rascunho(key) && nomeSalvo(rascunho(key).nome) === confirmada.nome) rascunho(key,null);
        else if (edits.fields.nome && rascunho(key)) rascunho(key,{ ...rascunho(key), antes:confirmada.nome });
        // Any typings while the request was in flight belong to the next diff.
        if (igual(alvo,L.normalizarFicha(ficha,me.id))) {
          suja = false;
          if (visao === 'editar' || visao === 'imagem') { baseEdicao = L.clone(alvo); }
          else {
            const mudou = !igual(alvo,confirmada);
            ficha = confirmada; baseEdicao = L.clone(confirmada);
            if (mudou && gaveta?.classList.contains('aberta') && !fichaAlheia && visao === 'ficha') renderFicha();
          }
        } else baseEdicao = L.clone(alvo);
      } catch (e) {
        if (key !== chaveFicha()) return;
        toast(UI("Não consegui salvar a ficha: ") + (e?.message || 'erro de conexão'));
        if (e?.status === 409) toast(UI('A edição ficou nesta aba. Copie o que digitou antes de recarregar a ficha.'));
        if (agora) throw e;
      } finally { if (emEnvio === pedido) emEnvio = null; }
    };
    if (agora) return enviar();
    timerSalvar = setTimeout(enviar, 600);
    return Promise.resolve();
  }
  const flushSalvar = () => { clearTimeout(timerSalvar); return suja ? salvar(true) : Promise.resolve(); };

  /* ---------- retrato / token ---------- */
  function imagemDoRetrato(f) {
    return (f && f.retrato && f.retrato.imagem) || '';
  }
  function tokenDoPersonagem() {
    const me = eu();
    const f = carregarMinhaFicha();
    return { id: L.uid('token'), nome: f.nome, name: f.nome, ownerId: me.id, sheetId: me.id,
      x: 768, y: 468, size: 1,
      image: imagemDoRetrato(f), img: imagemDoRetrato(f),
      retrato: f.retrato.tipo === 'imagem'
        ? { tipo: 'imagem', ajuste: L.clone(f.retrato.ajuste) } : { tipo: 'nenhum' } };
  }
  async function colocarNaMesa() {
    try {
      await flushSalvar();
      await api('token.add', { token: tokenDoPersonagem() });
      toast('Personagem colocado na mesa. Toque no token para abrir a ficha.');
    } catch (e) { toast(UI("Não consegui colocar na mesa: ") + (e && e.message ? e.message : 'erro')); }
  }

  /* ---------- abertura ---------- */
  function abrir(visaoInicial) {
    garantirGaveta();
    visao = visaoInicial || 'ficha';
    if (!gaveta.classList.contains('aberta')) focoAntesDaFicha = document.activeElement;
    gaveta.inert = false;
    gaveta.removeAttribute('aria-hidden');
    gaveta.classList.add('aberta');
    render();
    const fecharBtn = gaveta.querySelector('[data-acao="fechar"]');
    if (fecharBtn) fecharBtn.focus();
  }
  function fechar() {
    const olhavaFicha = gaveta?.contains(document.activeElement);
    if (gaveta) gaveta.classList.remove('aberta');
    fichaAlheia = null;
    if (olhavaFicha) {
      const anterior = focoAntesDaFicha?.id ? document.getElementById(focoAntesDaFicha.id) : focoAntesDaFicha;
      const voltar = anterior?.isConnected && anterior.getClientRects().length
        ? anterior : document.getElementById('nav-sheet');
      voltar?.focus({preventScroll:true});
    }
    if (gaveta) {
      if (gaveta.contains(document.activeElement)) document.activeElement.blur();
      gaveta.inert = true;
      gaveta.setAttribute('aria-hidden', 'true');
    }
    focoAntesDaFicha = null;
  }
  function abrirFicha(tokenId) {
    if (tokenId) { // mesa chama abrirFicha(tokenId) ao tocar num token
      const token = (estado().tokens || []).find((t) => t.id === tokenId);
      const dono = token && (token.sheetId || token.ownerId);
      if (dono && dono !== eu().id) return abrirFichaDe(dono);
    }
    fichaAlheia = null; carregarMinhaFicha(); abrir('ficha');
  }
  function renderToken(el, token) { // imagem pronta dentro do círculo do token
    if (!el || !token || !token.image) return;
    el.innerHTML = '<img alt="" draggable="false" style="width:100%;height:100%;object-fit:cover;object-position:center">';
    el.querySelector('img').src = token.image;
  }
  function abrirFichaDe(memberId) {
    registrarOnState();
    const me = eu();
    if (!memberId || memberId === me.id) return abrirFicha();
    const state = estado();
    const dele = state.sheets ? state.sheets[memberId] : null;
    if (!dele) { toast(UI("Esta ficha não está compartilhada.")); return; }
    fichaAlheia = { memberId, ficha: L.normalizarFicha(dele, memberId) };
    abrir('ficha');
  }
  function abrirImagem() {
    fichaAlheia = null; carregarMinhaFicha();
    if (!minhaImagem && ficha.retrato.origem)
      carregarMinhaImagem(ficha.retrato.origem, ficha.nome, ficha.retrato.ajuste);
    abrir('imagem');
  }

  /* ---------- render: ficha ---------- */
  const btnSimbolo = (acao, simbolo, rotulo, extra) =>
    '<button type="button" class="fch-btn-simbolo" data-acao="' + acao + '" title="' + esc(rotulo) +
    '" aria-label="' + esc(rotulo) + '"' + (extra || '') + '>' + simbolo + '</button>';

  function htmlBloco(b, indice, total, leitura) {
    const controles = leitura ? '' :
      '<div class="fch-bloco-controles">' +
      '<span class="fch-arrastar" data-arrastar="' + b.id + ("\" title=\"" + UI("Arrastar para ordenar") + "\" aria-hidden=\"true\">⠿</span>") +
      btnSimbolo('subir', '↑', 'Mover para cima', ' data-id="' + b.id + '"' + (indice === 0 ? ' disabled' : '')) +
      btnSimbolo('descer', '↓', 'Mover para baixo', ' data-id="' + b.id + '"' + (indice === total - 1 ? ' disabled' : '')) +
      btnSimbolo('editar', '✎', UI("Editar bloco"), ' data-id="' + b.id + '"') +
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
        (leitura ? (b.favorito ? ("<span class=\"fch-fav\" title=\"" + UI("Favorita") + "\">★</span>") : '') :
          btnSimbolo('favorito', b.favorito ? '★' : '☆', b.favorito ? UI("Desfavoritar") : UI("Favoritar"),
            ' data-id="' + b.id + '" class="fch-btn-simbolo fch-fav-btn"')) +
        '<span class="fch-custo">' + (b.custo > 0
          ? b.custo + (recurso ? ' ' + esc(recurso.simbolo || '') + ' ' + esc(recurso.nome) : UI(" (sem recurso ligado)"))
          : UI("sem custo")) + '</span></div>' +
        (b.descricao ? '<p class="fch-texto">' + esc(b.descricao) + '</p>' : '') +
        (meta ? '<p class="fch-meta">' + esc(meta) + '</p>' : '') +
        (leitura ? '' : '<button type="button" class="fch-btn-usar" data-acao="usar-magia" data-id="' + b.id +
          '" title="Usar ' + esc(b.nome) + ("\">" + UI("Usar") + "</button>"));
    }
    return '<section class="fch-bloco fch-bloco-' + b.tipo + '" data-bloco="' + b.id + '">' + controles + corpo + '</section>';
  }

  function htmlFichaInicial() {
    const opcoes = [
      ['modelo-inicial', '▤', 'Usar modelo', 'Identidade, habilidades, inventário e notas. Sem regras prontas.'],
      ['pdf-inicial', '▧', 'Importar PDF', 'Anexe uma ficha em PDF sem alterar os blocos desta ficha.'],
      ['zero-inicial', '+', 'Começar do zero', 'Escolha o primeiro bloco no editor e monte do seu jeito.'],
    ];
    return '<section class="fch-primeira" aria-labelledby="fch-primeira-titulo">' +
      '<span class="fch-primeira-selo" aria-hidden="true">✦</span>' +
      '<h2 id="fch-primeira-titulo">' + esc(UI('Sua primeira ficha')) + '</h2>' +
      '<p>' + esc(UI('Escolha um ponto de partida. Você pode editar tudo depois.')) + '</p>' +
      '<div class="fch-primeira-opcoes">' + opcoes.map(([acao,icon,titulo,descricao]) =>
        '<button type="button" class="fch-primeira-opcao" data-acao="' + acao + '"' +
        (acao === 'pdf-inicial' ? ' aria-haspopup="dialog"' : '') + '>' +
        '<span class="fch-primeira-icone" aria-hidden="true">' + icon + '</span>' +
        '<span><strong>' + esc(UI(titulo)) + '</strong><small>' + esc(UI(descricao)) + '</small></span>' +
        '<span class="fch-primeira-seta" aria-hidden="true">›</span></button>').join('') +
      '</div></section>';
  }
  async function usarModeloInicial() {
    if (fichaAlheia || aplicandoModeloInicial || !ficha || ficha.blocos.length) return;
    const key = chaveFicha(), owner = eu().id, area = conteudo();
    if (!owner || !estado().code) { toast(UI('Entre numa mesa para criar sua ficha.')); return; }
    aplicandoModeloInicial = true; area.inert = true; area.setAttribute('aria-busy','true');
    try {
      await flushSalvar();
      if (key !== chaveFicha() || !ficha || ficha.blocos.length) return;
      const draft = L.clone(ficha);
      draft.blocos = ['Identidade','Habilidades','Inventário','Notas'].map((titulo) =>
        L.criarBloco('texto',{titulo:UI(titulo),texto:''}));
      const resposta = await api('sheet.save',{ sheet:L.fichaParaServidor(draft), starter:true });
      if (key !== chaveFicha()) return;
      ficha = L.normalizarFicha(resposta.sheet,owner);
      baseEdicao = L.clone(ficha); suja = false; visao = 'ficha'; renderFicha();
      requestAnimationFrame(() => { if (key === chaveFicha()) conteudo().querySelector('[data-campo="nome"]')?.focus(); });
      toast(UI('Modelo aplicado. Tudo continua editável.'));
    } catch (e) {
      if (key !== chaveFicha()) return;
      if (e?.status === 409 && $app()?.refresh) {
        try { await $app().refresh(); } catch (_) { /* mantém a edição atual */ }
        if (key === chaveFicha() && !suja) { carregarMinhaFicha(); renderFicha(); }
      }
      toast(e?.message || UI('Não consegui aplicar o modelo. Tente de novo.'));
    } finally {
      aplicandoModeloInicial = false; area.inert = false; area.removeAttribute('aria-busy');
    }
  }
  function renderFicha() {
    const leitura = !!fichaAlheia;
    const f = leitura ? fichaAlheia.ficha : ficha;
    const imagem = imagemDoRetrato(f);
    const temMagia = f.blocos.some((b) => b.tipo === 'magia');
    conteudo().innerHTML =
      '<header class="fch-cabecalho">' +
        '<button type="button" class="fch-retrato" data-acao="' + (leitura ? 'nada' : 'imagem') + '" ' +
          'title="' + (leitura ? esc(f.nome) : UI("Colocar imagem pronta do personagem")) + ("\" aria-label=\"" + UI("Retrato do personagem") + "\">") +
          (imagem ? '<img alt="" src="' + imagem + '">' : '<span class="fch-retrato-vazio">☺</span>') + '</button>' +
        '<div class="fch-cabecalho-meio">' +
          (leitura ? '<strong class="fch-nome-leitura">' + esc(f.nome) + '</strong>' +
            ("<span class=\"fch-meta\">" + UI("Ficha de outro jogador — só leitura") + "</span>")
          : '<input class="fch-nome" data-campo="nome" value="' + esc(f.nome) + '" maxlength="80" ' +
            ("aria-label=\"" + UI("Nome do personagem") + "\" placeholder=\"" + UI("Nome do personagem") + "\">")) +
        '</div>' +
        btnSimbolo('fechar', '✕', UI("Fechar ficha")) +
      '</header>' +
      (leitura ? '' :
        '<div class="fch-acoes-topo">' +
          ("<button type=\"button\" class=\"fch-btn\" data-acao=\"colocar-na-mesa\" title=\"" + UI("Criar o token deste personagem na cena ao vivo") + "\">" + UI("⬤ Colocar na mesa") + "</button>") +
          btnSimbolo('imagem', '▣', UI("Minha imagem: importar PNG, JPG ou WebP")) +
          btnSimbolo('modelos', '▦', UI("Modelos de ficha")) +
          '<button type="button" class="fch-btn" data-acao="privacidade" aria-pressed="' + (f.private === true) +
          ("\" title=\"" + UI("Alternar acesso à ficha. A vida visível do token é separada.") + "\">") +
          (f.private ? UI("🔒 Só você e mestre") : UI("👥 Ficha compartilhada")) + '</button>' +
        '</div>') +
      (temMagia ?
        '<div class="fch-busca-magia"><input type="search" data-campo="busca-magia" value="' + esc(buscaMagia) +
        ("\" placeholder=\"" + UI("Buscar magia ou habilidade…") + "\" aria-label=\"" + UI("Buscar magia ou habilidade") + "\">") +
        btnSimbolo('so-favoritas', soFavoritas ? '★' : '☆', UI("Mostrar só favoritas")) + '</div>' : '') +
      '<div class="fch-blocos">' +
        (f.blocos.length ? f.blocos.map((b, i) => htmlBloco(b, i, f.blocos.length, leitura)).join('')
          : leitura ? '<p class="fch-vazio">' + esc(UI('Esta ficha ainda não tem blocos.')) + '</p>' : htmlFichaInicial()) +
      '</div>' +
      (leitura ? '' : '<button type="button" class="fch-btn-adicionar" data-acao="adicionar" ' +
        ("title=\"" + UI("Adicionar bloco") + "\" aria-label=\"" + UI("Adicionar bloco") + "\">+</button>"));
    window.FrontiersPDF?.mountSheet(conteudo(), leitura ? fichaAlheia.memberId : eu().id);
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
    return '<header class="fch-cabecalho">' + btnSimbolo('voltar', '←', UI("Voltar para a ficha")) +
      '<strong class="fch-titulo">' + esc(titulo) + '</strong>' + btnSimbolo('fechar', '✕', 'Fechar') + '</header>';
  }

  function renderAdicionar() {
    const tipos = [
      ['barra', '♥', UI("Barra"), UI("Vida, energia… símbolo, cor, valor e máximo")],
      ['atributo', '⚄', UI("Atributo"), UI("Nome + dado (d4–d20) + bônus; tocar rola")],
      ['contador', '◆', UI("Contador"), UI("Número com + e −")],
      ['texto', '¶', UI("Texto livre"), UI("Anotações do personagem")],
      ['magia', '✦', UI("Magia / habilidade"), UI("Custo, recurso, alcance e rolagem")],
    ];
    conteudo().innerHTML = cabecalhoSimples(UI("Adicionar bloco")) +
      '<div class="fch-menu-tipos">' + tipos.map((t) =>
        '<button type="button" class="fch-tipo" data-acao="novo-bloco" data-tipo="' + t[0] + '">' +
        '<span class="fch-simbolo">' + t[1] + '</span><span><strong>' + t[2] + '</strong>' +
        '<small>' + t[3] + '</small></span></button>').join('') + '</div>';
  }

  function renderModelos() {
    conteudo().innerHTML = cabecalhoSimples(UI("Modelos de ficha")) +
      ("<p class=\"fch-meta\">" + UI("O modelo em branco é o principal: nenhum sistema é imposto. Os outros são só um ponto de partida genérico.") + "</p>") +
      '<div class="fch-menu-tipos">' + L.modelos().map((m) =>
        '<button type="button" class="fch-tipo" data-acao="aplicar-modelo" data-modelo="' + m.id + '">' +
        '<span class="fch-simbolo">' + (m.id === 'branco' ? '▢' : m.id === 'criatura' ? '☾' : '☺') + '</span>' +
        '<span><strong>' + esc(UI(m.nome)) + '</strong><small>' + esc(UI(m.descricao)) + '</small></span></button>').join('') +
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
      campos = campo(UI("Nome"), inputTexto('nome', b.nome)) +
        campo(UI("Símbolo"), '<div class="fch-simbolos">' + L.SIMBOLOS.map((s) =>
          '<button type="button" class="fch-simbolo-opcao' + (b.simbolo === s ? ' sel' : '') +
          '" data-acao="simbolo" data-simbolo="' + s + '" title="Símbolo ' + s + '">' + s + '</button>').join('') + '</div>') +
        campo(UI("Cor"), '<input type="color" data-editar="cor" value="' + b.cor + '">') +
        campo(UI("Valor atual"), inputNumero('valor', b.valor, ' min="0"')) +
        campo(UI("Máximo"), inputNumero('max', b.max, ' min="1"'));
    } else if (b.tipo === 'atributo') {
      campos = campo(UI("Nome"), inputTexto('nome', b.nome)) +
        campo(UI("Dado"), '<select data-editar="dado">' + L.DADOS.map((d) =>
          '<option value="' + d + '"' + (b.dado === d ? ' selected' : '') + '>' + d + '</option>').join('') + '</select>') +
        campo(UI("Bônus"), inputNumero('bonus', b.bonus));
    } else if (b.tipo === 'contador') {
      campos = campo(UI("Nome"), inputTexto('nome', b.nome)) +
        campo(UI("Símbolo"), '<div class="fch-simbolos">' + L.SIMBOLOS.map((s) =>
          '<button type="button" class="fch-simbolo-opcao' + (b.simbolo === s ? ' sel' : '') +
          '" data-acao="simbolo" data-simbolo="' + s + '" title="Símbolo ' + s + '">' + s + '</button>').join('') + '</div>') +
        campo(UI("Valor"), inputNumero('valor', b.valor));
    } else if (b.tipo === 'texto') {
      campos = campo(UI("Título"), inputTexto('titulo', b.titulo)) +
        campo(UI("Texto"), '<textarea data-editar="texto" rows="6">' + esc(b.texto) + '</textarea>');
    } else if (b.tipo === 'magia') {
      const recursos = ficha.blocos.filter((x) => x.tipo === 'barra' || x.tipo === 'contador');
      campos = campo(UI("Nome"), inputTexto('nome', b.nome)) +
        campo(UI("Tipo"), '<select data-editar="kind">' +
          '<option value="magia"' + (b.kind === 'magia' ? ' selected' : '') + (">" + UI("Magia") + "</option>") +
          '<option value="habilidade"' + (b.kind === 'habilidade' ? ' selected' : '') + (">" + UI("Habilidade") + "</option></select>")) +
        campo(UI("Descrição"), '<textarea data-editar="descricao" rows="4">' + esc(b.descricao) + '</textarea>') +
        campo(UI("Custo"), inputNumero('custo', b.custo, ' min="0"')) +
        campo(UI("Recurso que paga o custo"), '<select data-editar="resourceBlockId">' +
          ("<option value=\"\">" + UI("— nenhum —") + "</option>") + recursos.map((r) =>
            '<option value="' + r.id + '"' + (b.resourceBlockId === r.id ? ' selected' : '') + '>' +
            esc((r.simbolo || '') + ' ' + r.nome) + '</option>').join('') + '</select>') +
        campo(UI("Alcance"), inputTexto('alcance', b.alcance, (" placeholder=\"" + UI("ex.: 9 m, toque") + "\""))) +
        campo(UI("Área"), inputTexto('area', b.area, (" placeholder=\"" + UI("ex.: esfera 3 m") + "\""))) +
        campo(UI("Duração"), inputTexto('duracao', b.duracao, (" placeholder=\"" + UI("ex.: instantânea, 1 min") + "\""))) +
        campo(UI("Rolagem ao usar (opcional)"), '<span class="fch-rolagem-linha">' +
          '<input data-editar="roll-dice" value="' + esc(b.roll ? b.roll.dice : '') + ("\" placeholder=\"" + UI("ex.: 2d6 (vazio = sem rolagem)") + "\">") +
          '<input type="number" data-editar="roll-modifier" value="' + (b.roll ? b.roll.modifier : 0) + ("\" aria-label=\"" + UI("Modificador da rolagem") + "\">") +
          ("<select data-editar=\"roll-mode\" aria-label=\"" + UI("Modo da rolagem") + "\">") +
          ['normal', 'vantagem', 'desvantagem'].map((m) => '<option value="' + m + '"' +
            (b.roll && b.roll.mode === m ? ' selected' : '') + '>' + UI(m) + '</option>').join('') + '</select></span>');
    }
    conteudo().innerHTML = cabecalhoSimples(UI("Editar bloco")) +
      '<form class="fch-form" data-form-editar>' + campos +
      ("<button type=\"submit\" class=\"fch-btn fch-btn-primario\">" + UI("Salvar bloco") + "</button></form>");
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
    if (!validacao.ok) toast(UI("Confira o bloco: ") + validacao.erros.join('; '));
    visao = 'ficha'; salvar(); renderFicha();
  }

  function render() {
    if (visao === 'imagem') renderMinhaImagem();
    else if (visao === 'editar') renderEditar();
    else if (visao === 'adicionar') renderAdicionar();
    else if (visao === 'modelos') renderModelos();
    else renderFicha();
  }

  /* ---------- ações ---------- */
  async function rolarAtributo(b, modo) {
    try {
      await api('roll', L.converterRolagem('1' + b.dado, b.bonus, modo, b.nome));
    } catch (e) { toast(UI("Não consegui rolar ") + b.nome + ': ' + (e && e.message ? e.message : 'erro')); }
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
      // Área da magia: oferece marcar no mapa já com forma e tamanho dela.
      const areaTxt = String(b.area || '').toLowerCase();
      const metrosMatch = areaTxt.match(/(\d+(?:[.,]\d+)?)\s*m\b/);
      if (metrosMatch) {
        const forma = /cone/.test(areaTxt) ? 'cone'
          : /quadrado|cubo/.test(areaTxt) ? 'square' : 'circle';
        fechar();
        window.dispatchEvent(new CustomEvent('frontiers:marcar-area', {
          detail: { shape: forma, meters: Number(metrosMatch[1].replace(',', '.')),
            label: b.nome }
        }));
      }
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
      } else toast(UI("Não consegui usar ") + b.nome + ': ' + msg);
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
    catch (e) { toast(UI("Sem espaço neste aparelho para guardar mais tokens. Apague algum de Meus tokens.")); return false; }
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
      minhaImagem = { origem, nome: nome || UI("Minha imagem"), img,
        ajuste: L.normalizarAjusteImagem(ajuste) };
      if (visao === 'imagem') renderMinhaImagem();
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
      carregarMinhaImagem(origem, arquivo.name.replace(/\.[^.]+$/, ''), null);
      abrir('imagem');
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast(UI("Não consegui ler essa imagem. Use PNG, JPG ou WebP.")); };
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
      ajuste: L.clone(minhaImagem.ajuste) };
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
    conteudo().innerHTML = cabecalhoSimples(UI("Minha imagem")) +
      '<p class="fch-meta">Sua imagem vira retrato e token. PNG com fundo transparente continua transparente. ' +
      'Limite de 12 MB; ela é comprimida aqui no aparelho antes de ir para a sala.</p>' +
      ("<label class=\"fch-btn fch-btn-primario fch-foto-label-texto\" title=\"" + UI("Escolher PNG, JPG ou WebP do aparelho") + "\">▣ ") +
        (tem ? UI("Trocar imagem") : UI("Escolher minha imagem")) +
        '<input type="file" accept="image/png,image/jpeg,image/webp" data-campo="foto" hidden></label>' +
      (tem
        ? '<div class="fch-previas"><div class="fch-previa-grande fch-minha-grande">' +
            ("<canvas class=\"fch-minha-previa\" width=\"512\" height=\"512\" title=\"" + UI("Arraste para posicionar") + "\" aria-label=\"" + UI("Prévia da sua imagem. Arraste para posicionar.") + "\"></canvas></div>") +
          '<div class="fch-previa-lado"><div class="fch-previa-token"><canvas class="fch-minha-token" width="160" height="160"></canvas></div>' +
          ("<span class=\"fch-meta\">" + UI("tamanho do token") + "</span></div></div>") +
          controle('zoom', '◎', 'Zoom', 50, 300, Math.round(aj.zoom * 100)) +
          controle('x', '↔', UI("Mover para os lados"), -100, 100, Math.round(aj.x)) +
          controle('y', '↕', UI("Mover para cima/baixo"), -100, 100, Math.round(aj.y)) +
          '<div class="fch-imagem-rodape">' +
            ("<button type=\"button\" class=\"fch-btn fch-btn-primario\" data-acao=\"usar-minha-imagem\">" + UI("Usar como retrato e token") + "</button>") +
            ("<button type=\"button\" class=\"fch-btn\" data-acao=\"minha-imagem-mesa\" title=\"" + UI("Salvar o retrato e pôr o token na cena") + "\">" + UI("⬤ Colocar na mesa") + "</button>") +
            btnSimbolo('salvar-meu-token', '☆', UI("Salvar em Meus tokens (neste aparelho)")) +
            btnSimbolo('exportar-minha-imagem', '⬇', UI("Exportar PNG")) +
          '</div>'
        : ("<div class=\"fch-previa-grande fch-minha-vazia\"><span>▣</span><p class=\"fch-meta\">" + UI("Nenhuma imagem ainda.") + "</p></div>")) +
      ("<h3 class=\"fch-meus-titulo\">" + UI("☆ Meus tokens") + "</h3>") +
      (salvos.length
        ? '<div class="fch-meus-tokens">' + salvos.map((t) =>
            '<div class="fch-meu-token"><img alt="" src="' + t.imagem + '">' +
            '<span title="' + esc(t.nome) + '">' + esc(t.nome) + '</span>' +
            '<div class="fch-meu-acoes">' +
              '<button type="button" class="fch-btn-simbolo" data-acao="usar-meu-token" data-id="' + t.id + ("\" title=\"" + UI("Usar como retrato") + "\" aria-label=\"" + UI("Usar como retrato") + "\">✓</button>") +
              '<button type="button" class="fch-btn-simbolo" data-acao="meu-token-mesa" data-id="' + t.id + ("\" title=\"" + UI("Colocar na mesa") + "\" aria-label=\"" + UI("Colocar na mesa") + "\">⬤</button>") +
              '<button type="button" class="fch-btn-simbolo" data-acao="apagar-meu-token" data-id="' + t.id + ("\" title=\"" + UI("Apagar de Meus tokens") + "\" aria-label=\"" + UI("Apagar de Meus tokens") + "\">✕</button>") +
            '</div></div>').join('') + '</div>' +
          '<p class="fch-meta">Meus tokens ficam guardados neste aparelho.</p>'
        : ("<p class=\"fch-meta\">" + UI("Nada salvo ainda. Importe uma imagem e toque em ☆.") + "</p>"));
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
      ajuste: L.normalizarAjusteImagem(t.ajuste) };
    salvar();
    if (t.origem) carregarMinhaImagem(t.origem, t.nome, t.ajuste);
    if (paraMesa) colocarNaMesa();
    else { visao = 'ficha'; renderFicha(); toast('Retrato trocado para "' + t.nome + '".'); }
  }

  function aoClicar(e) {
    const alvo = e.target.closest('[data-acao]');
    if (!alvo) return;
    const acao = alvo.dataset.acao, id = alvo.dataset.id;
    const bloco = id && ficha ? ficha.blocos.find((b) => b.id === id) : null;
    const indice = bloco ? ficha.blocos.indexOf(bloco) : -1;
    switch (acao) {
      case 'fechar': fechar(); break;
      case 'privacidade':
        if (!fichaAlheia) {
          const virarPrivada = !ficha.private;
          if (!virarPrivada && !confirm(UI("Compartilhar o conteúdo completo desta ficha com a mesa?"))) break;
          ficha.private = virarPrivada;
          salvar(true).catch(()=>{}); renderFicha();
        }
        break;
      case 'voltar': visao = 'ficha'; renderFicha(); break;
      case 'imagem': abrirImagem(); break;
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
      case 'modelo-inicial': usarModeloInicial(); break;
      case 'pdf-inicial':
        if (!fichaAlheia && eu().id && window.FrontiersPDF?.open)
          window.FrontiersPDF.open({ownerId:eu().id,from:alvo,readFirst:true});
        else toast(UI('O PDF da ficha ainda não está disponível.'));
        break;
      case 'zero-inicial':
        if (fichaAlheia || ficha.blocos.length) break;
        visao = 'adicionar'; renderAdicionar(); conteudo().querySelector('[data-acao="novo-bloco"]')?.focus(); break;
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
    if (e.target.dataset.campo === 'nome') {
      ficha.nome = e.target.value;
      if (eu().id) rascunho(chaveFicha(),{ antes:baseEdicao?.nome || 'Meu personagem', nome:ficha.nome });
      salvar();
    }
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
  window.FichaToken = { abrirFicha, abrirImagem, tokenDoPersonagem, abrirFichaDe, renderToken, importarFoto };
  registrarOnState();
}
