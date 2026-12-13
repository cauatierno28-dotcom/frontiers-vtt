/* ============================================================
   FRENTE 13 — GERADOR DE TOKEN DE CORPO INTEIRO
   Personagem 2D personalizável por camadas, arte própria em
   vetor (SVG gerado por código, sem arte de terceiros):
   pele, corpo, cabelo, roupa, chapéu, capa, armas, óculos,
   expressão, pose e fundo/anel. Prévia ao vivo, aleatório,
   presets, exportar PNG transparente e salvar usando os
   caminhos que já existem (S.tokens, placePhotoToken com
   papel validado e biblioteca da conta). O token automático
   de foto continua intocado: este é um caminho a mais.

   Integração (build): este módulo vive no mesmo escopo dos
   outros; entra em PLUS_PARTS logo ANTES de
   src/nucleo/28-integracao.js e o CSS
   src/styles/22-gerador-token.css entra em CSS_PARTS.
   ============================================================ */

/*PURE-BEGIN*/
var FX13_OUTLINE = '#1d1208';
var FX13_OPTIONS = {
  pele: [
    ['#ffe0c7', 'Clara'], ['#f6c79b', 'Areia'], ['#e8a878', 'Bronze'],
    ['#c97e4e', 'Cobre'], ['#9c5a33', 'Terra'], ['#6e3f22', 'Ébano'],
    ['#8fce7a', 'Verde da mata'], ['#9a7fd4', 'Roxo do Ryn'],
    ['#7fb6d9', 'Azul do rio'], ['#e8e3d5', 'Osso']
  ],
  corpo: [['leve', 'Leve'], ['padrao', 'Padrão'], ['forte', 'Forte']],
  cabelo: [
    ['curto', 'Curto'], ['espetado', 'Espetado'], ['longo', 'Longo'],
    ['coque', 'Coque'], ['moicano', 'Moicano'], ['cacheado', 'Cacheado'],
    ['tranca', 'Trança'], ['franja', 'Franja reta'], ['careca', 'Careca']
  ],
  corCabelo: [
    ['#2b1c12', 'Castanho escuro'], ['#5a3a1e', 'Castanho'], ['#a06a2c', 'Mel'],
    ['#e8c15a', 'Loiro'], ['#c1442e', 'Ruivo'], ['#191919', 'Preto'],
    ['#d9d9d9', 'Prata'], ['#7d3ff2', 'Roxo'], ['#2e8b6e', 'Verde'],
    ['#3e7bdc', 'Azul'], ['#e56aa0', 'Rosa']
  ],
  roupa: [
    ['tunica', 'Túnica'], ['armadura', 'Armadura'], ['manto', 'Manto de mago'],
    ['casaco', 'Casaco'], ['couro', 'Couro de ladino'], ['vestido', 'Vestido']
  ],
  corRoupa: [
    ['#2e6b46', 'Verde floresta'], ['#b87333', 'Cobre'], ['#5b3a8e', 'Roxo Ryn'],
    ['#8e2f35', 'Vinho'], ['#2f5d8a', 'Azul rio'], ['#c9a227', 'Dourado'],
    ['#4a4a52', 'Aço'], ['#e8e0cc', 'Pergaminho'], ['#22222a', 'Preto'],
    ['#a85b2a', 'Couro']
  ],
  corDetalhe: [
    ['#e8b64c', 'Ouro'], ['#b87333', 'Cobre'], ['#7d3ff2', 'Roxo'],
    ['#46a758', 'Verde'], ['#3e9bdc', 'Azul'], ['#e5484d', 'Vermelho'],
    ['#e8e0cc', 'Creme'], ['#3a2a1c', 'Marrom'], ['#22222a', 'Preto']
  ],
  cabeca: [
    ['nenhum', 'Nada'], ['chapeu-mago', 'Chapéu de mago'], ['capuz', 'Capuz'],
    ['coroa', 'Coroa'], ['bandana', 'Bandana'],
    ['chapeu-aventureiro', 'Chapéu de aventureiro'], ['chifres', 'Chifres'],
    ['orelhas-gato', 'Orelhas de gato'], ['orelhas-elfo', 'Orelhas de elfo']
  ],
  capa: [['nenhuma', 'Sem capa'], ['curta', 'Capa curta'], ['longa', 'Capa longa']],
  maoDir: [
    ['nada', 'Mão livre'], ['espada', 'Espada'], ['cajado', 'Cajado'],
    ['arco', 'Arco'], ['machado', 'Machado'], ['adaga', 'Adaga'],
    ['varinha', 'Varinha']
  ],
  maoEsq: [
    ['nada', 'Mão livre'], ['escudo', 'Escudo'], ['livro', 'Livro'],
    ['tocha', 'Tocha']
  ],
  oculos: [
    ['nenhum', 'Sem óculos'], ['redondo', 'Óculos redondo'],
    ['escuro', 'Óculos escuro'], ['tapa-olho', 'Tapa-olho']
  ],
  extra: [
    ['nenhum', 'Nada'], ['cachecol', 'Cachecol'], ['amuleto', 'Amuleto'],
    ['mochila', 'Mochila'], ['asas', 'Asinhas']
  ],
  expressao: [
    ['neutro', 'Neutro'], ['feliz', 'Feliz'], ['bravo', 'Bravo'],
    ['surpreso', 'Surpreso']
  ],
  pose: [['parado', 'Parado'], ['pronto', 'Pronto pra luta'], ['acenando', 'Acenando']],
  fundo: [
    ['transparente', 'Transparente'], ['anel', 'Anel de cobre'],
    ['floresta', 'Disco floresta'], ['roxo', 'Disco roxo Ryn'],
    ['pergaminho', 'Disco pergaminho']
  ]
};
var FX13_DEFAULT = {
  pele: '#f6c79b', corpo: 'padrao', cabelo: 'curto', corCabelo: '#2b1c12',
  roupa: 'tunica', corRoupa: '#2e6b46', corDetalhe: '#e8b64c',
  cabeca: 'nenhum', capa: 'nenhuma', maoDir: 'espada', maoEsq: 'escudo',
  oculos: 'nenhum', extra: 'nenhum', expressao: 'feliz', pose: 'parado',
  fundo: 'anel'
};
var FX13_PRESETS = [
  { nome: 'Guerreiro da mata', config: { pele: '#c97e4e', corpo: 'forte', cabelo: 'curto', corCabelo: '#191919', roupa: 'armadura', corRoupa: '#4a4a52', corDetalhe: '#b87333', cabeca: 'nenhum', capa: 'curta', maoDir: 'espada', maoEsq: 'escudo', oculos: 'nenhum', extra: 'nenhum', expressao: 'bravo', pose: 'pronto', fundo: 'floresta' } },
  { nome: 'Maga do Ryn', config: { pele: '#ffe0c7', corpo: 'leve', cabelo: 'longo', corCabelo: '#7d3ff2', roupa: 'manto', corRoupa: '#5b3a8e', corDetalhe: '#e8b64c', cabeca: 'chapeu-mago', capa: 'longa', maoDir: 'cajado', maoEsq: 'livro', oculos: 'redondo', extra: 'amuleto', expressao: 'feliz', pose: 'parado', fundo: 'roxo' } },
  { nome: 'Ladino do porto', config: { pele: '#e8a878', corpo: 'leve', cabelo: 'espetado', corCabelo: '#c1442e', roupa: 'couro', corRoupa: '#22222a', corDetalhe: '#46a758', cabeca: 'capuz', capa: 'curta', maoDir: 'adaga', maoEsq: 'nada', oculos: 'nenhum', extra: 'mochila', expressao: 'neutro', pose: 'pronto', fundo: 'anel' } },
  { nome: 'Ryn', config: { pele: '#9a7fd4', corpo: 'leve', cabelo: 'cacheado', corCabelo: '#191919', roupa: 'casaco', corRoupa: '#22222a', corDetalhe: '#7d3ff2', cabeca: 'chifres', capa: 'nenhuma', maoDir: 'varinha', maoEsq: 'nada', oculos: 'escuro', extra: 'asas', expressao: 'feliz', pose: 'acenando', fundo: 'roxo' } }
];

function fx13HexOk(v) { return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v); }
function fx13Normalize(raw) {
  var c = {}, src = raw && typeof raw === 'object' ? raw : {};
  Object.keys(FX13_DEFAULT).forEach(function (k) {
    var opts = FX13_OPTIONS[k];
    var isColor = opts && fx13HexOk(opts[0][0]);
    if (isColor) c[k] = fx13HexOk(src[k]) ? src[k].toLowerCase() : FX13_DEFAULT[k];
    else c[k] = opts.some(function (o) { return o[0] === src[k]; }) ? src[k] : FX13_DEFAULT[k];
  });
  return c;
}
function fx13Shade(hex, f) {
  var n = parseInt(String(hex).slice(1), 16);
  var r = Math.max(0, Math.min(255, Math.round(((n >> 16) & 255) * f)));
  var g = Math.max(0, Math.min(255, Math.round(((n >> 8) & 255) * f)));
  var b = Math.max(0, Math.min(255, Math.round((n & 255) * f)));
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}
function fx13Rng(seed) {
  var a = (Number(seed) || 1) >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function fx13Random(rng) {
  var pick = function (arr) { return arr[Math.floor(rng() * arr.length)][0]; };
  var c = {};
  Object.keys(FX13_DEFAULT).forEach(function (k) { c[k] = pick(FX13_OPTIONS[k]); });
  /* combinações que se anulam visualmente saem do sorteio */
  if (c.cabeca === 'capuz' && c.cabelo === 'moicano') c.cabelo = 'curto';
  if (c.pose === 'acenando' && c.maoDir === 'arco') c.maoDir = 'varinha';
  return fx13Normalize(c);
}
/* Papel -> o que pode fazer com o personagem pronto. A cena em si
   continua validada por placePhotoToken/servidor; aqui é a regra
   da interface (espectador não coloca peça). */
function fx13PlacePlan(role) {
  if (role === 'espectador') return { allowed: false, mode: 'bloqueado', label: 'Espectador só assiste — não coloca peça na cena.' };
  if (role === 'mestre') return { allowed: true, mode: 'direto', label: 'Colocar na cena' };
  return { allowed: true, mode: 'pedido', label: 'Pedir entrada na cena ao vivo' };
}
function fx13BuildToken(config, name, image, owner) {
  var c = fx13Normalize(config);
  owner = owner || {};
  return {
    id: owner.id || '', name: String(name || 'Meu personagem').trim().slice(0, 60) || 'Meu personagem',
    kind: 'heroi', released: true, ownerId: owner.ownerId || '', ownerName: owner.ownerName || '',
    image: image || null, original: null, shape: 'livre',
    frameColor: c.corDetalhe, frameWidth: 3, sizeHouses: 1, direction: 0,
    glow: false, indicators: true,
    hp: Number(owner.hp) > 0 ? Number(owner.hp) : 20,
    maxHp: Number(owner.maxHp) > 0 ? Number(owner.maxHp) : 20,
    crop: { zoom: 1, x: 0, y: 0, rot: 0 }, expressions: {},
    gerador: c, geradorVersao: 1
  };
}
function fx13LibraryPayload(token) {
  return { kind: 'token', name: token.name, data: { token: token } };
}

/* ---------- desenho (camadas SVG próprias) ---------- */
function fx13P(d, fill, extra) {
  return '<path d="' + d + '" fill="' + fill + '" stroke="' + FX13_OUTLINE +
    '" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"' + (extra || '') + '/>';
}
function fx13C(cx, cy, r, fill, extra) {
  return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + fill +
    '" stroke="' + FX13_OUTLINE + '" stroke-width="5"' + (extra || '') + '/>';
}
function fx13E(cx, cy, rx, ry, fill, extra) {
  return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry +
    '" fill="' + fill + '" stroke="' + FX13_OUTLINE + '" stroke-width="5"' + (extra || '') + '/>';
}
function fx13Limb(d, color, w) {
  return '<path d="' + d + '" fill="none" stroke="' + FX13_OUTLINE + '" stroke-width="' + (w + 9) +
    '" stroke-linecap="round"/><path d="' + d + '" fill="none" stroke="' + color +
    '" stroke-width="' + w + '" stroke-linecap="round"/>';
}
function fx13Star(cx, cy, r, fill) {
  var pts = [];
  for (var i = 0; i < 10; i++) {
    var a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.45 : r;
    pts.push((cx + Math.cos(a) * rad).toFixed(1) + ',' + (cy + Math.sin(a) * rad).toFixed(1));
  }
  return '<polygon points="' + pts.join(' ') + '" fill="' + fill + '" stroke="' +
    FX13_OUTLINE + '" stroke-width="3" stroke-linejoin="round"/>';
}

function fx13Fundo(c) {
  if (c.fundo === 'transparente') return '';
  var fill = { anel: 'none', floresta: '#173d2a', roxo: '#2a1845', pergaminho: '#e8d9b0' }[c.fundo];
  var s = '<g data-camada="fundo"><ellipse cx="200" cy="252" rx="188" ry="242" fill="' + fill +
    '" stroke="#b87333" stroke-width="10"/>' +
    '<ellipse cx="200" cy="252" rx="170" ry="224" fill="none" stroke="#e8b64c" stroke-width="3" opacity="0.75"/>';
  if (c.fundo === 'floresta' || c.fundo === 'roxo') {
    s += '<ellipse cx="200" cy="252" rx="150" ry="204" fill="#ffffff" opacity="0.06"/>';
    [[86, 128], [316, 112], [66, 330], [334, 318], [118, 56]].forEach(function (p) {
      s += fx13Star(p[0], p[1], 9, c.fundo === 'roxo' ? '#c9a8ff' : '#7fc98f');
    });
  }
  return s + '</g>';
}

function fx13ArmaDir(c) {
  var d = c.corDetalhe;
  switch (c.maoDir) {
    case 'espada':
      return '<g data-camada="arma-dir">' +
        fx13P('M282 318 L282 196 L294 168 L306 196 L306 318 Z', '#d7e1ec') +
        '<path d="M294 182 L294 312" stroke="#93a5ba" stroke-width="4" stroke-linecap="round"/>' +
        '<rect x="268" y="316" width="52" height="13" rx="6" fill="#e8b64c" stroke="' + FX13_OUTLINE + '" stroke-width="4"/>' +
        '<rect x="287" y="329" width="14" height="30" rx="6" fill="#5a3a1e" stroke="' + FX13_OUTLINE + '" stroke-width="4"/>' +
        fx13C(294, 366, 9, d) + '</g>';
    case 'cajado':
      return '<g data-camada="arma-dir">' +
        '<path d="M296 448 L288 210" stroke="' + FX13_OUTLINE + '" stroke-width="17" stroke-linecap="round"/>' +
        '<path d="M296 448 L288 210" stroke="#6d4a26" stroke-width="10" stroke-linecap="round"/>' +
        '<circle cx="287" cy="188" r="30" fill="' + d + '" opacity="0.28"/>' +
        fx13C(287, 188, 20, d) +
        '<circle cx="280" cy="181" r="6" fill="#ffffff" opacity="0.75"/>' +
        fx13P('M272 214 Q287 196 302 214 L296 228 Q287 218 278 228 Z', '#6d4a26') + '</g>';
    case 'arco':
      return '<g data-camada="arma-dir">' +
        '<path d="M306 176 Q356 300 306 424" fill="none" stroke="' + FX13_OUTLINE + '" stroke-width="15" stroke-linecap="round"/>' +
        '<path d="M306 176 Q356 300 306 424" fill="none" stroke="#7a5230" stroke-width="9" stroke-linecap="round"/>' +
        '<path d="M306 176 L306 424" stroke="#e8e0cc" stroke-width="3"/>' +
        '<path d="M306 300 L356 300" stroke="#5a3a1e" stroke-width="5" stroke-linecap="round"/>' +
        fx13P('M356 300 L338 291 L342 300 L338 309 Z', '#d7e1ec') + '</g>';
    case 'machado':
      return '<g data-camada="arma-dir">' +
        '<path d="M292 380 L292 196" stroke="' + FX13_OUTLINE + '" stroke-width="16" stroke-linecap="round"/>' +
        '<path d="M292 380 L292 196" stroke="#6d4a26" stroke-width="9" stroke-linecap="round"/>' +
        fx13P('M292 176 Q362 186 364 244 Q336 236 326 262 Q318 226 292 222 Z', '#c3cedb') +
        fx13P('M292 182 Q270 188 268 214 Q280 210 292 216 Z', '#93a5ba') + '</g>';
    case 'adaga':
      return '<g data-camada="arma-dir">' +
        fx13P('M286 320 L286 248 L295 228 L304 248 L304 320 Z', '#d7e1ec') +
        '<rect x="276" y="318" width="38" height="10" rx="5" fill="#e8b64c" stroke="' + FX13_OUTLINE + '" stroke-width="4"/>' +
        '<rect x="289" y="328" width="12" height="24" rx="5" fill="#3a2a1c" stroke="' + FX13_OUTLINE + '" stroke-width="4"/></g>';
    case 'varinha':
      return '<g data-camada="arma-dir">' +
        '<path d="M290 356 L316 252" stroke="' + FX13_OUTLINE + '" stroke-width="13" stroke-linecap="round"/>' +
        '<path d="M290 356 L316 252" stroke="#5a3a1e" stroke-width="7" stroke-linecap="round"/>' +
        fx13Star(322, 232, 24, '#e8b64c') + fx13Star(352, 272, 10, d) +
        fx13Star(296, 196, 9, d) + '</g>';
    default: return '';
  }
}
function fx13ArmaEsq(c) {
  switch (c.maoEsq) {
    case 'escudo':
      return '<g data-camada="arma-esq">' +
        fx13P('M66 232 L150 218 L150 312 Q150 366 108 392 Q66 366 66 312 Z', c.corRoupa) +
        fx13P('M80 246 L136 236 L136 308 Q136 348 108 368 Q80 348 80 308 Z', fx13Shade(c.corRoupa, 0.78)) +
        fx13Star(108, 298, 24, c.corDetalhe) + '</g>';
    case 'livro':
      return '<g data-camada="arma-esq" transform="rotate(-10 108 318)">' +
        '<rect x="66" y="276" width="84" height="92" rx="8" fill="' + c.corDetalhe + '" stroke="' + FX13_OUTLINE + '" stroke-width="5"/>' +
        '<rect x="78" y="288" width="62" height="68" rx="4" fill="#f2ead8" stroke="' + FX13_OUTLINE + '" stroke-width="3"/>' +
        '<path d="M88 306 H130 M88 322 H130 M88 338 H118" stroke="#8a7a5c" stroke-width="4" stroke-linecap="round"/>' +
        '<path d="M128 288 L128 330 L120 320 L112 330 L112 288 Z" fill="#e5484d" stroke="' + FX13_OUTLINE + '" stroke-width="3"/></g>';
    case 'tocha':
      return '<g data-camada="arma-esq">' +
        '<path d="M108 392 L108 292" stroke="' + FX13_OUTLINE + '" stroke-width="17" stroke-linecap="round"/>' +
        '<path d="M108 392 L108 292" stroke="#6d4a26" stroke-width="10" stroke-linecap="round"/>' +
        fx13P('M108 196 Q142 244 128 282 Q118 302 108 302 Q98 302 88 282 Q74 244 108 196 Z', '#e8732a') +
        fx13P('M108 232 Q128 262 118 286 Q112 296 108 296 Q104 296 98 286 Q88 262 108 232 Z', '#e8b64c') + '</g>';
    default: return '';
  }
}

function fx13CabeloAtras(c) {
  if (c.cabelo === 'longo') {
    return '<g data-camada="cabelo-atras">' + fx13P(
      'M200 44 Q282 48 284 140 Q286 250 272 348 Q252 326 244 300 L156 300 Q148 326 128 348 Q114 250 116 140 Q118 48 200 44 Z',
      c.corCabelo) + '</g>';
  }
  if (c.cabelo === 'franja') {
    return '<g data-camada="cabelo-atras">' +
      fx13P('M124 96 L162 96 L158 300 L128 300 Q118 200 124 96 Z', c.corCabelo) +
      fx13P('M276 96 L238 96 L242 300 L272 300 Q282 200 276 96 Z', c.corCabelo) + '</g>';
  }
  return '';
}
function fx13CabeloFrente(c) {
  var h = c.corCabelo, hd = fx13Shade(h, 0.72);
  var s = '<g data-camada="cabelo">';
  switch (c.cabelo) {
    case 'careca':
      s += '<path d="M162 82 Q186 60 216 66" fill="none" stroke="#ffffff" stroke-width="6" stroke-linecap="round" opacity="0.4"/>';
      break;
    case 'curto':
      s += fx13P('M136 128 Q130 52 200 48 Q270 52 264 128 Q252 96 232 104 Q224 84 200 88 Q176 84 168 104 Q148 96 136 128 Z', h);
      s += '<path d="M152 84 Q190 62 236 76" fill="none" stroke="' + hd + '" stroke-width="6" stroke-linecap="round" opacity="0.55"/>';
      break;
    case 'espetado':
      s += fx13P('M134 124 L128 66 L156 88 L158 40 L184 74 L200 30 L218 72 L244 38 L246 84 L274 62 L266 124 Q238 92 200 94 Q162 92 134 124 Z', h);
      break;
    case 'longo':
      s += fx13P('M134 140 Q128 50 200 46 Q272 50 266 140 Q254 92 200 88 Q146 92 134 140 Z', h);
      s += fx13P('M138 120 Q128 210 140 292 Q156 272 158 220 Q156 160 152 118 Z', h);
      s += fx13P('M262 120 Q272 210 260 292 Q244 272 242 220 Q244 160 248 118 Z', h);
      break;
    case 'coque':
      s += fx13C(200, 40, 26, h);
      s += fx13P('M136 126 Q132 54 200 50 Q268 54 264 126 Q240 88 200 88 Q160 88 136 126 Z', h);
      s += '<path d="M182 34 Q200 24 218 34" fill="none" stroke="' + hd + '" stroke-width="5" stroke-linecap="round"/>';
      break;
    case 'moicano':
      s += fx13P('M178 108 Q168 20 200 8 Q232 20 222 108 Q200 92 178 108 Z', h);
      s += fx13P('M140 118 Q146 66 176 58 L178 104 Q156 100 140 118 Z', fx13Shade(h, 0.85));
      s += fx13P('M260 118 Q254 66 224 58 L222 104 Q244 100 260 118 Z', fx13Shade(h, 0.85));
      break;
    case 'cacheado': {
      var bolas = [[146, 96, 26], [158, 66, 28], [188, 50, 30], [220, 52, 29], [246, 70, 27], [256, 100, 25], [136, 126, 22], [264, 128, 22], [200, 44, 27]];
      bolas.forEach(function (b) { s += fx13C(b[0], b[1], b[2], h); });
      s += '<circle cx="176" cy="58" r="7" fill="#ffffff" opacity="0.22"/><circle cx="232" cy="66" r="6" fill="#ffffff" opacity="0.22"/>';
      break;
    }
    case 'tranca': {
      s += fx13P('M136 128 Q132 52 200 48 Q268 52 264 128 Q240 90 200 90 Q160 90 136 128 Z', h);
      var y = 150;
      for (var i = 0; i < 5; i++) {
        s += fx13E(258 + (i % 2 ? 7 : -3), y, 19, 16, i % 2 ? hd : h);
        y += 30;
      }
      s += fx13P('M250 296 L266 296 L258 330 Z', h);
      s += '<rect x="246" y="288" width="26" height="11" rx="5" fill="' + c.corDetalhe + '" stroke="' + FX13_OUTLINE + '" stroke-width="3"/>';
      break;
    }
    case 'franja':
      s += fx13P('M134 132 Q130 48 200 46 Q270 48 266 132 L266 104 L134 104 Z', h);
      s += '<path d="M134 104 H266" stroke="' + hd + '" stroke-width="5"/>';
      break;
  }
  return s + '</g>';
}
function fx13Cabeca(c) {
  var d = c.corDetalhe;
  switch (c.cabeca) {
    case 'chapeu-mago':
      return '<g data-camada="chapeu">' +
        fx13P('M152 84 Q160 6 226 -6 Q214 34 238 62 Q256 80 250 96 L158 100 Z', c.corRoupa) +
        '<path d="M156 82 Q204 70 248 82 L250 98 Q202 86 158 100 Z" fill="' + d + '" stroke="' + FX13_OUTLINE + '" stroke-width="4"/>' +
        fx13Star(206, 40, 13, '#e8b64c') +
        fx13E(200, 94, 104, 18, fx13Shade(c.corRoupa, 0.85)) + '</g>';
    case 'capuz':
      return '<g data-camada="chapeu">' +
        '<path fill-rule="evenodd" d="M200 24 Q294 28 294 130 Q294 208 258 240 L142 240 Q106 208 106 130 Q106 28 200 24 Z ' +
        'M200 46 Q270 50 270 126 Q270 200 200 204 Q130 200 130 126 Q130 50 200 46 Z" fill="' +
        fx13Shade(c.corRoupa, 0.9) + '" stroke="' + FX13_OUTLINE + '" stroke-width="5" stroke-linejoin="round"/></g>';
    case 'coroa':
      return '<g data-camada="chapeu">' +
        fx13P('M150 78 L142 34 L176 58 L200 26 L224 58 L258 34 L250 78 Q200 92 150 78 Z', '#e8b64c') +
        fx13C(200, 66, 8, '#e5484d') + fx13C(168, 68, 6, '#3e9bdc') + fx13C(232, 68, 6, '#46a758') + '</g>';
    case 'bandana':
      return '<g data-camada="chapeu">' +
        fx13P('M134 104 Q138 58 200 54 Q262 58 266 104 Q200 84 134 104 Z', d) +
        fx13P('M262 92 Q292 108 288 148 Q272 128 258 118 Z', fx13Shade(d, 0.8)) +
        fx13C(262, 94, 10, fx13Shade(d, 0.8)) + '</g>';
    case 'chapeu-aventureiro':
      return '<g data-camada="chapeu">' +
        fx13P('M148 96 Q152 40 200 38 Q248 40 252 96 Q200 82 148 96 Z', '#7a5230') +
        '<path d="M150 84 Q200 72 250 84 L252 96 Q200 82 148 96 Z" fill="' + d + '" stroke="' + FX13_OUTLINE + '" stroke-width="4"/>' +
        fx13E(200, 90, 100, 16, '#8a6238') + '</g>';
    case 'chifres':
      return '<g data-camada="chapeu">' +
        fx13P('M152 74 Q112 58 104 14 Q140 34 164 52 Z', '#e8e0cc') +
        fx13P('M248 74 Q288 58 296 14 Q260 34 236 52 Z', '#e8e0cc') + '</g>';
    case 'orelhas-gato':
      return '<g data-camada="chapeu">' +
        fx13P('M146 78 L138 18 L196 52 Z', c.corCabelo) +
        fx13P('M254 78 L262 18 L204 52 Z', c.corCabelo) +
        fx13P('M152 64 L148 34 L180 52 Z', '#e56aa0') +
        fx13P('M248 64 L252 34 L220 52 Z', '#e56aa0') + '</g>';
    default: return '';
  }
}
function fx13Rosto(c) {
  var s = '<g data-camada="rosto">';
  var bravo = c.expressao === 'bravo';
  s += '<path d="M156 ' + (bravo ? 104 : 98) + ' Q172 ' + (bravo ? 112 : 92) + ' 188 ' + (bravo ? 100 : 98) +
    '" fill="none" stroke="' + FX13_OUTLINE + '" stroke-width="5" stroke-linecap="round"/>';
  s += '<path d="M244 ' + (bravo ? 104 : 98) + ' Q228 ' + (bravo ? 112 : 92) + ' 212 ' + (bravo ? 100 : 98) +
    '" fill="none" stroke="' + FX13_OUTLINE + '" stroke-width="5" stroke-linecap="round"/>';
  if (c.expressao === 'surpreso') {
    s += fx13C(172, 122, 11, '#ffffff') + fx13C(228, 122, 11, '#ffffff');
    s += '<circle cx="172" cy="124" r="5" fill="#241611"/><circle cx="228" cy="124" r="5" fill="#241611"/>';
  } else if (c.expressao === 'feliz') {
    s += '<path d="M158 124 Q172 110 186 124" fill="none" stroke="#241611" stroke-width="6" stroke-linecap="round"/>';
    s += '<path d="M214 124 Q228 110 242 124" fill="none" stroke="#241611" stroke-width="6" stroke-linecap="round"/>';
  } else {
    s += '<ellipse cx="172" cy="122" rx="8" ry="12" fill="#241611"/>';
    s += '<ellipse cx="228" cy="122" rx="8" ry="12" fill="#241611"/>';
    s += '<circle cx="175" cy="117" r="3" fill="#ffffff"/><circle cx="231" cy="117" r="3" fill="#ffffff"/>';
  }
  s += '<path d="M200 130 Q206 140 200 146" fill="none" stroke="' + fx13Shade(c.pele, 0.72) +
    '" stroke-width="4" stroke-linecap="round"/>';
  if (c.expressao === 'feliz') {
    s += fx13P('M178 152 Q200 178 222 152 Q214 186 200 186 Q186 186 178 152 Z', '#7a3324');
    s += '<path d="M188 172 Q200 164 212 172 Q206 184 200 184 Q194 184 188 172 Z" fill="#e56a7a"/>';
  } else if (c.expressao === 'bravo') {
    s += '<path d="M182 164 L218 164" stroke="#241611" stroke-width="6" stroke-linecap="round"/>';
    s += '<path d="M190 158 L190 170 M200 158 L200 170 M210 158 L210 170" stroke="#241611" stroke-width="3"/>';
  } else if (c.expressao === 'surpreso') {
    s += fx13E(200, 164, 11, 14, '#7a3324');
  } else {
    s += '<path d="M186 158 Q200 168 214 158" fill="none" stroke="#241611" stroke-width="5" stroke-linecap="round"/>';
  }
  s += '<ellipse cx="152" cy="148" rx="13" ry="8" fill="#e56a7a" opacity="0.35"/>';
  s += '<ellipse cx="248" cy="148" rx="13" ry="8" fill="#e56a7a" opacity="0.35"/>';
  return s + '</g>';
}
function fx13Oculos(c) {
  switch (c.oculos) {
    case 'redondo':
      return '<g data-camada="oculos" fill="none" stroke="#2b1c12" stroke-width="5">' +
        '<circle cx="172" cy="122" r="24"/><circle cx="228" cy="122" r="24"/>' +
        '<path d="M196 118 Q200 112 204 118 M148 116 L136 108 M252 116 L264 108"/></g>';
    case 'escuro':
      return '<g data-camada="oculos">' +
        fx13P('M144 106 L196 106 L192 140 Q170 150 150 138 Z', '#191922') +
        fx13P('M204 106 L256 106 L250 138 Q230 150 208 140 Z', '#191922') +
        '<path d="M196 112 H204" stroke="' + FX13_OUTLINE + '" stroke-width="6"/>' +
        '<path d="M156 114 L176 114 M216 114 L236 114" stroke="#ffffff" stroke-width="4" stroke-linecap="round" opacity="0.5"/></g>';
    case 'tapa-olho':
      return '<g data-camada="oculos">' +
        '<path d="M140 84 L262 150" stroke="#191922" stroke-width="7"/>' +
        fx13C(228, 122, 25, '#191922') + fx13Star(228, 122, 11, '#e8b64c') + '</g>';
    default: return '';
  }
}

function fx13Roupa(c, w) {
  var r = c.corRoupa, rd = fx13Shade(r, 0.74), rl = fx13Shade(r, 1.16), d = c.corDetalhe;
  var x0 = 200 - 56 - w, x1 = 200 + 56 + w;
  var s = '<g data-camada="roupa">';
  var torso = 'M' + x0 + ' 196 Q200 172 ' + x1 + ' 196 L' + (x1 - 8) + ' 322 Q200 336 ' + (x0 + 8) + ' 322 Z';
  if (c.roupa === 'manto') {
    s += fx13P('M' + x0 + ' 196 Q200 172 ' + x1 + ' 196 L' + (x1 + 26) + ' 424 Q200 442 ' + (x0 - 26) + ' 424 Z', r);
    s += fx13P('M200 196 L224 424 L176 424 Z', rd);
    s += '<path d="M200 210 L200 420" stroke="' + d + '" stroke-width="6"/>';
    s += fx13Star(162, 300, 11, d) + fx13Star(240, 356, 9, d) + fx13Star(238, 262, 8, d);
    s += '<rect x="' + (x0 + 4) + '" y="286" width="' + (x1 - x0 - 8) + '" height="15" rx="7" fill="#3a2a1c" stroke="' + FX13_OUTLINE + '" stroke-width="4"/>';
    s += fx13C(200, 293, 10, d);
  } else if (c.roupa === 'vestido') {
    s += fx13P(torso, r);
    s += fx13P('M' + (x0 + 10) + ' 300 L' + (x1 - 10) + ' 300 L' + (x1 + 34) + ' 414 Q200 434 ' + (x0 - 34) + ' 414 Z', r);
    s += '<path d="M' + (x0 - 26) + ' 398 Q200 418 ' + (x1 + 26) + ' 398" fill="none" stroke="' + d + '" stroke-width="8"/>';
    s += '<rect x="' + (x0 + 6) + '" y="286" width="' + (x1 - x0 - 12) + '" height="18" rx="8" fill="' + d + '" stroke="' + FX13_OUTLINE + '" stroke-width="4"/>';
    s += fx13P('M176 188 Q200 214 224 188 Q212 176 200 176 Q188 176 176 188 Z', c.pele);
    s += '<path d="M168 320 Q160 366 150 402 M232 320 Q240 366 250 402" stroke="' + rd + '" stroke-width="6" fill="none" opacity="0.6"/>';
  } else if (c.roupa === 'armadura') {
    s += fx13P(torso, r);
    s += fx13P('M' + (x0 + 8) + ' 210 Q200 192 ' + (x1 - 8) + ' 210 L' + (x1 - 14) + ' 268 Q200 284 ' + (x0 + 14) + ' 268 Z', rl);
    s += '<path d="M200 200 L200 316 M' + (x0 + 16) + ' 262 Q200 278 ' + (x1 - 16) + ' 262" stroke="' + rd + '" stroke-width="5" fill="none"/>';
    s += fx13C(200, 232, 15, d) + fx13Star(200, 232, 9, '#fff3d6');
    s += '<rect x="' + (x0 + 2) + '" y="302" width="' + (x1 - x0 - 4) + '" height="17" rx="7" fill="#3a2a1c" stroke="' + FX13_OUTLINE + '" stroke-width="4"/>';
    s += '<rect x="186" y="303" width="28" height="15" rx="4" fill="#e8b64c" stroke="' + FX13_OUTLINE + '" stroke-width="3"/>';
    [-38, 0, 38].forEach(function (dx) {
      s += fx13P('M' + (182 + dx) + ' 322 L' + (218 + dx) + ' 322 L' + (212 + dx) + ' 356 L' + (188 + dx) + ' 356 Z', rd);
    });
  } else if (c.roupa === 'casaco') {
    s += fx13P(torso, r);
    s += fx13P('M182 186 L218 186 L212 322 L188 322 Z', d);
    s += fx13P('M' + x0 + ' 196 L184 184 L190 322 L' + (x0 + 8) + ' 322 Z', rd);
    s += fx13P('M' + x1 + ' 196 L216 184 L210 322 L' + (x1 - 8) + ' 322 Z', rd);
    s += fx13P('M168 182 L196 206 L182 226 L152 198 Z', rl);
    s += fx13P('M232 182 L204 206 L218 226 L248 198 Z', rl);
    [248, 278, 308].forEach(function (y) { s += fx13C(200, y, 5, '#e8b64c'); });
  } else if (c.roupa === 'couro') {
    s += fx13P(torso, r);
    s += '<path d="M' + (x0 + 6) + ' 214 L' + (x1 - 6) + ' 292" stroke="' + d + '" stroke-width="17"/>';
    s += '<path d="M' + (x0 + 6) + ' 214 L' + (x1 - 6) + ' 292" stroke="' + FX13_OUTLINE + '" stroke-width="17" fill="none" opacity="0.18"/>';
    s += fx13P('M176 188 Q200 212 224 188 Q212 176 200 176 Q188 176 176 188 Z', c.pele);
    s += '<rect x="' + (x0 + 2) + '" y="300" width="' + (x1 - x0 - 4) + '" height="17" rx="7" fill="#3a2a1c" stroke="' + FX13_OUTLINE + '" stroke-width="4"/>';
    s += '<rect x="' + (x0 + 12) + '" y="316" width="30" height="28" rx="7" fill="' + fx13Shade(d, 0.85) + '" stroke="' + FX13_OUTLINE + '" stroke-width="4"/>';
    s += '<rect x="' + (x1 - 42) + '" y="316" width="30" height="28" rx="7" fill="' + fx13Shade(d, 0.85) + '" stroke="' + FX13_OUTLINE + '" stroke-width="4"/>';
  } else { /* túnica */
    s += fx13P(torso, r);
    s += fx13P('M174 186 L200 232 L226 186 Q212 174 200 174 Q188 174 174 186 Z', c.pele);
    s += '<path d="M174 186 L200 232 L226 186" fill="none" stroke="' + d + '" stroke-width="7" stroke-linejoin="round"/>';
    s += '<path d="M' + (x0 + 14) + ' 314 Q200 326 ' + (x1 - 14) + ' 314" fill="none" stroke="' + d + '" stroke-width="7"/>';
    s += '<rect x="' + (x0 + 2) + '" y="288" width="' + (x1 - x0 - 4) + '" height="17" rx="7" fill="#5a3a1e" stroke="' + FX13_OUTLINE + '" stroke-width="4"/>';
    s += '<rect x="187" y="289" width="26" height="15" rx="4" fill="#e8b64c" stroke="' + FX13_OUTLINE + '" stroke-width="3"/>';
    s += '<path d="M' + (x1 - 24) + ' 220 Q' + (x1 - 16) + ' 262 ' + (x1 - 20) + ' 300" stroke="' + rd + '" stroke-width="9" fill="none" opacity="0.55" stroke-linecap="round"/>';
  }
  return s + '</g>';
}

function fx13Svg(rawConfig, opts) {
  var c = fx13Normalize(rawConfig);
  opts = opts || {};
  var w = c.corpo === 'forte' ? 16 : c.corpo === 'leve' ? -10 : 0;
  var armW = c.corpo === 'forte' ? 36 : c.corpo === 'leve' ? 26 : 31;
  var sleeve = c.roupa === 'manto' ? c.corRoupa : fx13Shade(c.corRoupa, 0.92);
  var ang = { parado: [10, -10], pronto: [42, -42], acenando: [12, -152] }[c.pose];
  var s = '';
  if (!opts.transparente) s += fx13Fundo(c);
  s += '<ellipse cx="200" cy="472" rx="94" ry="14" fill="#000000" opacity="0.20"/>';
  if (c.extra === 'asas') {
    s += '<g data-camada="asas">' +
      fx13P('M168 224 Q84 176 62 96 Q124 118 142 160 Q104 150 88 128 Q128 196 172 258 Z', '#5b3a8e') +
      fx13P('M232 224 Q316 176 338 96 Q276 118 258 160 Q296 150 312 128 Q272 196 228 258 Z', '#5b3a8e') + '</g>';
  }
  if (c.capa !== 'nenhuma') {
    var fim = c.capa === 'longa' ? 452 : 356;
    s += '<g data-camada="capa">' + fx13P(
      'M150 192 Q104 260 112 ' + fim + ' Q146 ' + (fim - 22) + ' 176 ' + fim +
      ' Q200 ' + (fim - 20) + ' 224 ' + fim + ' Q254 ' + (fim - 22) + ' 288 ' + fim +
      ' Q296 260 250 192 Q200 214 150 192 Z', fx13Shade(c.corDetalhe, 0.72)) + '</g>';
  }
  if (c.extra === 'mochila') {
    s += '<g data-camada="mochila"><rect x="120" y="212" width="160" height="124" rx="30" fill="#7a5230" stroke="' +
      FX13_OUTLINE + '" stroke-width="5"/><rect x="120" y="212" width="160" height="46" rx="23" fill="#5a3a1e" stroke="' +
      FX13_OUTLINE + '" stroke-width="5"/></g>';
  }
  s += fx13CabeloAtras(c);
  /* pernas e botas */
  var calca = c.roupa === 'vestido' || c.roupa === 'manto' ? c.pele : fx13Shade(c.corDetalhe, 0.62);
  if (c.roupa === 'manto') calca = fx13Shade(c.corRoupa, 0.7);
  s += '<g data-camada="pernas">' +
    fx13P('M166 316 L198 316 L196 442 L162 442 Z', calca) +
    fx13P('M202 316 L234 316 L238 442 L204 442 Z', calca) + '</g>';
  s += '<g data-camada="botas">' +
    fx13P('M158 436 L200 436 L200 458 Q224 460 224 472 Q224 482 210 482 L156 482 Q146 482 148 468 L154 446 Z', '#4a2f1d') +
    fx13P('M200 436 L242 436 L246 446 L252 468 Q254 482 244 482 L190 482 Q176 482 176 472 Q176 460 200 458 Z', '#4a2f1d') +
    '<path d="M156 448 H200 M200 448 H244" stroke="' + c.corDetalhe + '" stroke-width="6"/>' +
    '<path d="M200 458 L200 482" stroke="' + FX13_OUTLINE + '" stroke-width="5"/></g>';
  /* braços (a pose gira o grupo inteiro, arma acompanha a mão) */
  s += '<g data-camada="braco-esq" transform="rotate(' + ang[0] + ' 150 208)">' +
    fx13Limb('M150 208 Q116 252 112 314', sleeve, armW) +
    '<path d="M116 282 Q112 298 112 314" fill="none" stroke="' + c.corDetalhe + '" stroke-width="' + (armW - 6) + '" stroke-linecap="round"/>' +
    fx13C(112, 326, 16, c.pele) + fx13ArmaEsq(c) + '</g>';
  s += fx13Roupa(c, w);
  s += '<g data-camada="braco-dir" transform="rotate(' + ang[1] + ' 250 208)">' +
    fx13Limb('M250 208 Q284 252 288 314', sleeve, armW) +
    '<path d="M284 282 Q288 298 288 314" fill="none" stroke="' + c.corDetalhe + '" stroke-width="' + (armW - 6) + '" stroke-linecap="round"/>' +
    fx13C(288, 326, 16, c.pele) + fx13ArmaDir(c) + '</g>';
  if (c.roupa === 'armadura') {
    s += '<g data-camada="ombreiras">' + fx13E(148 - w / 2, 204, 29, 21, fx13Shade(c.corRoupa, 1.1)) +
      fx13E(252 + w / 2, 204, 29, 21, fx13Shade(c.corRoupa, 1.1)) + '</g>';
  }
  /* pescoço, cabeça, rosto */
  s += '<rect x="184" y="158" width="32" height="34" rx="10" fill="' + fx13Shade(c.pele, 0.88) +
    '" stroke="' + FX13_OUTLINE + '" stroke-width="5"/>';
  if (c.cabeca === 'orelhas-elfo') {
    s += '<g data-camada="orelhas">' + fx13P('M142 118 L76 84 L132 152 Z', c.pele) +
      fx13P('M258 118 L324 84 L268 152 Z', c.pele) + '</g>';
  } else {
    s += fx13C(139, 128, 14, c.pele) + fx13C(261, 128, 14, c.pele);
  }
  s += '<g data-camada="cabeca">' + fx13E(200, 120, 63, 60, c.pele) +
    '<path d="M238 74 Q262 110 248 156 Q258 108 238 74 Z" fill="#000000" opacity="0.10"/></g>';
  s += fx13Rosto(c);
  if (c.cabeca !== 'capuz') s += fx13CabeloFrente(c);
  s += fx13Cabeca(c);
  s += fx13Oculos(c);
  if (c.extra === 'cachecol') {
    s += '<g data-camada="cachecol">' + fx13E(200, 194, 50, 17, c.corDetalhe) +
      fx13P('M228 202 L252 202 L247 290 L223 290 Z', fx13Shade(c.corDetalhe, 0.88)) +
      '<path d="M225 274 H249" stroke="' + FX13_OUTLINE + '" stroke-width="4"/></g>';
  }
  if (c.extra === 'mochila') {
    s += '<g data-camada="mochila-alcas"><rect x="150" y="196" width="17" height="96" rx="8" fill="#5a3a1e" stroke="' +
      FX13_OUTLINE + '" stroke-width="4"/><rect x="233" y="196" width="17" height="96" rx="8" fill="#5a3a1e" stroke="' +
      FX13_OUTLINE + '" stroke-width="4"/></g>';
  }
  if (c.extra === 'amuleto') {
    s += '<g data-camada="amuleto"><path d="M172 196 Q200 238 228 196" fill="none" stroke="#3a2a1c" stroke-width="5"/>' +
      fx13P('M200 228 L218 250 L200 278 L182 250 Z', c.corDetalhe) +
      '<circle cx="193" cy="246" r="4" fill="#ffffff" opacity="0.8"/></g>';
  }
  var viewBox = opts.square ? '-52 -2 504 504' : '0 -14 400 512';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + viewBox +
    '" role="img" aria-label="Personagem de corpo inteiro">' + s + '</svg>';
}
/*PURE-END*/

/* ---------- interface ---------- */
var FX13_UI = { config: fx13Normalize(null), name: '', tokenId: '', hp: 20, maxHp: 20, open: false };
var FX13_SECTIONS = [
  ['pele', 'Tom de pele', 'swatch'], ['corpo', 'Corpo', 'chip'],
  ['cabelo', 'Cabelo', 'chip'], ['corCabelo', 'Cor do cabelo', 'swatch'],
  ['roupa', 'Roupa', 'chip'], ['corRoupa', 'Cor da roupa', 'swatch'],
  ['corDetalhe', 'Detalhe / capa', 'swatch'], ['cabeca', 'Cabeça', 'chip'],
  ['capa', 'Capa', 'chip'], ['maoDir', 'Mão direita', 'chip'],
  ['maoEsq', 'Mão esquerda', 'chip'], ['oculos', 'Óculos', 'chip'],
  ['extra', 'Extra', 'chip'], ['expressao', 'Expressão', 'chip'],
  ['pose', 'Pose', 'chip'], ['fundo', 'Fundo do token', 'chip']
];
function fx13Role() {
  if (typeof sessionRole === 'function') return sessionRole();
  if (typeof coreIsGm === 'function' && typeof CORE !== 'undefined' && CORE.campaign) {
    return coreIsGm() ? 'mestre' : 'jogador';
  }
  return 'jogador';
}
function fx13Say(msg) { if (typeof toast === 'function') toast(msg); }
function fx13Esc(x) {
  return String(x == null ? '' : x).replace(/[&<>"]/g, function (ch) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch];
  });
}
function fx13SvgPng(svg, width, height) {
  return new Promise(function (resolve, reject) {
    var url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    var img = new Image();
    img.onload = function () {
      try {
        var canvas = document.createElement('canvas');
        canvas.width = width; canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/png'));
      } catch (e) { URL.revokeObjectURL(url); reject(e); }
    };
    img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Não consegui desenhar o PNG.')); };
    img.src = url;
  });
}
function fx13TokenImage() {
  return fx13SvgPng(fx13Svg(FX13_UI.config, { square: true }), 512, 512);
}
function fx13UpsertToken(token) {
  if (typeof S === 'undefined' || !Array.isArray(S.tokens)) return false;
  var i = S.tokens.findIndex(function (t) { return t.id === token.id; });
  if (i >= 0) S.tokens[i] = token; else S.tokens.push(token);
  if (typeof save === 'function') save();
  if (typeof renderSheetBody === 'function' &&
      typeof SHEET !== 'undefined' && SHEET.open) renderSheetBody();
  return true;
}
function fx13EnsureToken() {
  var name = FX13_UI.name.trim();
  if (!name) { fx13Say('Dê um nome ao personagem antes de salvar.'); return Promise.resolve(null); }
  return fx13TokenImage().then(function (image) {
    var me = typeof ME !== 'undefined' ? ME : {};
    var token = fx13BuildToken(FX13_UI.config, name, image, {
      id: FX13_UI.tokenId || (typeof uid === 'function' ? uid('token') : 'token-' + Date.now()),
      ownerId: me.playerId || '', ownerName: me.name || '',
      hp: FX13_UI.hp, maxHp: FX13_UI.maxHp
    });
    FX13_UI.tokenId = token.id;
    if (!fx13UpsertToken(token)) { fx13Say('Abra uma mesa para guardar o token no seu acervo.'); return null; }
    return token;
  }).catch(function (e) { fx13Say(e.message); return null; });
}

function fx13ControlsHtml() {
  return FX13_SECTIONS.map(function (sec) {
    var key = sec[0], label = sec[1], type = sec[2];
    var opts = FX13_OPTIONS[key].map(function (o) {
      var on = FX13_UI.config[key] === o[0];
      if (type === 'swatch') {
        return '<button type="button" class="fx13-swatch' + (on ? ' on' : '') +
          '" data-fx13-set="' + key + '" data-value="' + o[0] + '" title="' + fx13Esc(o[1]) +
          '" aria-label="' + fx13Esc(label + ': ' + o[1]) + '" aria-pressed="' + on +
          '" style="background:' + o[0] + '"></button>';
      }
      return '<button type="button" class="fx13-chip' + (on ? ' on' : '') +
        '" data-fx13-set="' + key + '" data-value="' + o[0] + '" aria-pressed="' + on +
        '">' + fx13Esc(o[1]) + '</button>';
    }).join('');
    var custom = type === 'swatch'
      ? '<label class="fx13-custom" title="Cor personalizada"><input type="color" data-fx13-color="' +
        key + '" value="' + FX13_UI.config[key] + '" aria-label="' + fx13Esc(label) + ' personalizada"></label>'
      : '';
    return '<fieldset class="fx13-sec"><legend>' + fx13Esc(label) + '</legend>' +
      '<div class="fx13-opts">' + opts + custom + '</div></fieldset>';
  }).join('');
}
function fx13RenderPreview() {
  var big = document.getElementById('fx13-preview');
  var small = document.getElementById('fx13-preview-small');
  if (big) big.innerHTML = fx13Svg(FX13_UI.config, {});
  if (small) small.innerHTML = fx13Svg(FX13_UI.config, { square: true });
  var plan = fx13PlacePlan(fx13Role());
  var placeBtn = document.getElementById('fx13-place');
  if (placeBtn) {
    placeBtn.textContent = plan.allowed ? plan.label : 'Colocar na cena';
    placeBtn.disabled = !plan.allowed;
    placeBtn.title = plan.label;
  }
}
function fx13RefreshControls() {
  var box = document.getElementById('fx13-controls');
  if (box) box.innerHTML = fx13ControlsHtml();
  fx13RenderPreview();
}
function fx13Close() {
  var el = document.getElementById('fx13-overlay');
  if (el) el.remove();
  FX13_UI.open = false;
  document.removeEventListener('keydown', fx13Keys, true);
}
function fx13Keys(e) { if (e.key === 'Escape') { e.stopPropagation(); fx13Close(); } }

function fx13Open(existing) {
  if (typeof document === 'undefined') return;
  fx13Close();
  if (existing && existing.gerador) {
    FX13_UI.config = fx13Normalize(existing.gerador);
    FX13_UI.name = existing.name || '';
    FX13_UI.tokenId = existing.id || '';
    FX13_UI.hp = existing.hp; FX13_UI.maxHp = existing.maxHp;
  } else {
    FX13_UI.tokenId = ''; FX13_UI.hp = 20; FX13_UI.maxHp = 20;
    if (!FX13_UI.name) FX13_UI.name = '';
  }
  FX13_UI.open = true;
  var wrap = document.createElement('div');
  wrap.id = 'fx13-overlay';
  wrap.className = 'fx13-overlay';
  wrap.innerHTML =
    '<div class="fx13-card" role="dialog" aria-modal="true" aria-label="Criar personagem de corpo inteiro">' +
    '<header class="fx13-head"><div><h2>Personagem de corpo inteiro</h2>' +
    '<p>Monte do seu jeito: pele, cabelo, roupa, capa, arma e pose. A foto importada continua valendo — isto é outro caminho.</p></div>' +
    '<button type="button" class="fx13-x" data-fx13="close" aria-label="Fechar">×</button></header>' +
    '<div class="fx13-body">' +
    '<div class="fx13-stage">' +
    '<div id="fx13-preview" class="fx13-preview" aria-live="polite"></div>' +
    '<div class="fx13-smallrow"><span id="fx13-preview-small" class="fx13-small" title="Como fica no tamanho do token"></span>' +
    '<span>Assim ele aparece<br>pequenininho no mapa</span></div>' +
    '<label class="fx13-name">Nome do personagem' +
    '<input id="fx13-name" maxlength="60" placeholder="Ex.: Lyra da Mata" value="' + fx13Esc(FX13_UI.name) + '"></label>' +
    '<div class="fx13-presets" role="group" aria-label="Começar de um modelo">' +
    FX13_PRESETS.map(function (p, i) {
      return '<button type="button" class="fx13-chip" data-fx13-preset="' + i + '">' + fx13Esc(p.nome) + '</button>';
    }).join('') +
    '<button type="button" class="fx13-chip fx13-random" data-fx13="random">🎲 Aleatório</button></div>' +
    '</div>' +
    '<div id="fx13-controls" class="fx13-controls"></div>' +
    '</div>' +
    '<footer class="fx13-actions">' +
    '<button type="button" class="fx13-btn" data-fx13="export">Exportar PNG transparente</button>' +
    '<button type="button" class="fx13-btn" data-fx13="library">Guardar na biblioteca da conta</button>' +
    '<button type="button" class="fx13-btn" data-fx13="save">Salvar nos meus tokens</button>' +
    '<button type="button" class="fx13-btn primary" id="fx13-place" data-fx13="place">Colocar na cena</button>' +
    '</footer></div>';
  document.body.appendChild(wrap);
  document.addEventListener('keydown', fx13Keys, true);
  wrap.addEventListener('click', function (e) {
    if (e.target === wrap) { fx13Close(); return; }
    var set = e.target.closest && e.target.closest('[data-fx13-set]');
    if (set) {
      FX13_UI.config[set.dataset.fx13Set] = set.dataset.value;
      FX13_UI.config = fx13Normalize(FX13_UI.config);
      fx13RefreshControls();
      return;
    }
    var preset = e.target.closest && e.target.closest('[data-fx13-preset]');
    if (preset) {
      var p = FX13_PRESETS[Number(preset.dataset.fx13Preset)];
      FX13_UI.config = fx13Normalize(p.config);
      if (!FX13_UI.name.trim()) {
        FX13_UI.name = p.nome;
        var input = document.getElementById('fx13-name');
        if (input) input.value = p.nome;
      }
      fx13RefreshControls();
      return;
    }
    var btn = e.target.closest && e.target.closest('[data-fx13]');
    if (!btn) return;
    var act = btn.dataset.fx13;
    if (act === 'close') fx13Close();
    else if (act === 'random') {
      FX13_UI.config = fx13Random(Math.random);
      fx13RefreshControls();
    } else if (act === 'save') {
      fx13EnsureToken().then(function (tk) {
        if (tk) fx13Say('Token de ' + tk.name + ' salvo nos seus tokens. Dá para editar o visual depois.');
      });
    } else if (act === 'place') {
      var plan = fx13PlacePlan(fx13Role());
      if (!plan.allowed) { fx13Say(plan.label); return; }
      fx13EnsureToken().then(function (tk) {
        if (!tk) return;
        if (typeof placePhotoToken === 'function') {
          fx13Close();
          placePhotoToken(tk);
        } else fx13Say('Token salvo nos seus tokens — abra uma mesa para colocar na cena.');
      });
    } else if (act === 'library') {
      if (typeof ACCOUNT === 'undefined' || !ACCOUNT.user || typeof accountApi !== 'function') {
        fx13Say('Entre na sua conta pelo botão no canto para guardar na biblioteca.');
        return;
      }
      fx13EnsureToken().then(function (tk) {
        if (!tk) return;
        accountApi('POST', '/api/me/library', fx13LibraryPayload(tk)).then(function () {
          fx13Say('Guardado na sua biblioteca: ' + tk.name + ' (com o visual editável).');
          if (typeof prepLibraryRefresh === 'function') prepLibraryRefresh();
        }).catch(function (err) { fx13Say(err.message); });
      });
    } else if (act === 'export') {
      fx13SvgPng(fx13Svg(FX13_UI.config, { transparente: true }), 640, 819).then(function (png) {
        var a = document.createElement('a');
        var slug = (FX13_UI.name.trim() || 'personagem').toLowerCase()
          .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-');
        a.href = png; a.download = slug + '-corpo-inteiro.png';
        document.body.appendChild(a); a.click(); a.remove();
        fx13Say('PNG de corpo inteiro exportado, com fundo transparente.');
      }).catch(function (err) { fx13Say(err.message); });
    }
  });
  wrap.addEventListener('input', function (e) {
    if (e.target.id === 'fx13-name') FX13_UI.name = e.target.value;
    var color = e.target.closest && e.target.closest('[data-fx13-color]');
    if (color) {
      FX13_UI.config[color.dataset.fx13Color] = color.value;
      fx13RenderPreview();
    }
  });
  wrap.addEventListener('change', function (e) {
    if (e.target.closest && e.target.closest('[data-fx13-color]')) fx13RefreshControls();
  });
  fx13RefreshControls();
  var nameInput = document.getElementById('fx13-name');
  if (nameInput && !FX13_UI.name) nameInput.focus();
}

/* Entrada na aba Tokens (ao lado da foto, sem substituí-la) e
   botão "Editar visual" nos tokens criados aqui. */
function fx13InjectEntry() {
  if (typeof document === 'undefined' || !document.body) return;
  var drop = document.getElementById('fx-token-dropzone');
  if (drop && !document.getElementById('fx13-entry')) {
    var card = drop.closest('.fx-card') || drop;
    var entry = document.createElement('div');
    entry.id = 'fx13-entry';
    entry.className = 'fx-card fx13-entry';
    entry.innerHTML = '<h3>Sem foto? Crie o personagem de corpo inteiro</h3>' +
      '<p class="fx-muted">Pele, cabelo, roupa, capa, arma, óculos e pose — monte, veja ao vivo e coloque na cena.</p>' +
      '<button type="button" class="fx-btn primary" id="fx13-open">Criar personagem</button>';
    card.parentNode.insertBefore(entry, card.nextSibling);
    entry.querySelector('#fx13-open').addEventListener('click', function () { fx13Open(null); });
  }
  if (typeof S !== 'undefined' && Array.isArray(S.tokens)) {
    document.querySelectorAll('.fx-token-card').forEach(function (cardEl) {
      if (cardEl.querySelector('.fx13-edit')) return;
      var editBtn = cardEl.querySelector('[data-act="token-edit"]');
      if (!editBtn) return;
      var tk = S.tokens.filter(function (t) { return t.id === editBtn.dataset.id; })[0];
      if (!tk || !tk.gerador) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'fx-btn small fx13-edit';
      b.textContent = 'Editar visual';
      b.addEventListener('click', function () { fx13Open(tk); });
      editBtn.parentNode.insertBefore(b, editBtn);
    });
  }
}
if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined' && document.body) {
  new MutationObserver(function () { fx13InjectEntry(); })
    .observe(document.body, { childList: true, subtree: true });
  fx13InjectEntry();
}
if (typeof window !== 'undefined') {
  window.FrontiersTokenCreator = {
    open: fx13Open, close: fx13Close, svg: fx13Svg,
    normalize: fx13Normalize, random: fx13Random, options: FX13_OPTIONS,
    presets: FX13_PRESETS
  };
}
