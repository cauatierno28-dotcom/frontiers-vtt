// Frente 13 — gerador de token de corpo inteiro.
// Parte pura extraída do módulo (opções, camadas SVG, aleatório,
// token/biblioteca, regra de papel) + contratos de integração
// estáticos com os caminhos existentes (foto preservada, cena via
// placePhotoToken, biblioteca via accountApi). Sem build/servidor:
// o PNG em si nasce no navegador (canvas); aqui provamos o SVG que
// alimenta prévia, token quadrado e exportação transparente.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let failures = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASSOU' : 'FALHOU'} — ${name}${extra ? ' · ' + extra : ''}`);
  if (!ok) failures++;
};
const read = (rel) => readFile(path.join(root, rel), 'utf8');
const src = await read('src/tokens/31-gerador-corpo-inteiro.js');
const css = await read('src/styles/22-gerador-token.css');

const pure = src.split('/*PURE-BEGIN*/')[1].split('/*PURE-END*/')[0];
const ctx = {};
vm.createContext(ctx);
vm.runInContext(pure + '\n' + [
  'FX13_OPTIONS', 'FX13_DEFAULT', 'FX13_PRESETS', 'fx13Normalize', 'fx13Shade',
  'fx13Rng', 'fx13Random', 'fx13PlacePlan', 'fx13BuildToken',
  'fx13LibraryPayload', 'fx13Svg',
].map((n) => `this.${n}=${n};`).join(''), ctx);

/* ---------- catálogo de opções ---------- */
const counts = Object.fromEntries(
  Object.entries(ctx.FX13_OPTIONS).map(([k, v]) => [k, v.length]));
check('catálogo completo: pele/corpo/cabelo/roupa/cabeça/capa/mãos/óculos/extra/expressão/pose/fundo',
  counts.pele >= 8 && counts.corpo === 3 && counts.cabelo >= 8 &&
  counts.corCabelo >= 8 && counts.roupa >= 6 && counts.corRoupa >= 8 &&
  counts.cabeca >= 8 && counts.capa === 3 && counts.maoDir >= 6 &&
  counts.maoEsq >= 4 && counts.oculos === 4 && counts.extra >= 5 &&
  counts.expressao === 4 && counts.pose === 3 && counts.fundo === 5,
  JSON.stringify(counts));
const combos = Object.values(counts).reduce((a, b) => a * b, 1);
check('combinações possíveis passam de um milhão', combos > 1e6,
  combos.toLocaleString('pt-BR'));

/* ---------- normalização ---------- */
const bad = ctx.fx13Normalize({ cabelo: 'inexistente', pele: 'vermelho',
  corRoupa: '#12', pose: 42, extra: null });
check('valor inválido cai no padrão, nunca quebra o desenho',
  bad.cabelo === ctx.FX13_DEFAULT.cabelo && bad.pele === ctx.FX13_DEFAULT.pele &&
  bad.corRoupa === ctx.FX13_DEFAULT.corRoupa && bad.pose === ctx.FX13_DEFAULT.pose);
const custom = ctx.fx13Normalize({ corRoupa: '#AbC123' });
check('cor personalizada válida é aceita e normalizada',
  custom.corRoupa === '#abc123');
check('sombreamento escurece/clareia sem sair do hex',
  ctx.fx13Shade('#808080', 0.5) === '#404040' &&
  ctx.fx13Shade('#808080', 2) === '#ffffff');

/* ---------- camadas do desenho ---------- */
const full = ctx.fx13Svg({
  pele: '#9c5a33', cabelo: 'longo', corCabelo: '#7d3ff2', roupa: 'manto',
  corRoupa: '#5b3a8e', corDetalhe: '#e8b64c', cabeca: 'chapeu-mago',
  capa: 'longa', maoDir: 'cajado', maoEsq: 'escudo', oculos: 'redondo',
  extra: 'amuleto', expressao: 'feliz', pose: 'pronto', fundo: 'roxo',
}, {});
for (const layer of ['fundo', 'capa', 'cabelo-atras', 'pernas', 'botas',
  'braco-esq', 'roupa', 'braco-dir', 'arma-dir', 'arma-esq', 'cabeca',
  'rosto', 'cabelo', 'chapeu', 'oculos', 'amuleto']) {
  check(`camada desenhada: ${layer}`, full.includes(`data-camada="${layer}"`));
}
check('silhueta tem contorno forte (legível em token pequeno)',
  full.includes('stroke-width="5"') && full.includes('#1d1208'));
check('toda opção de cabelo/roupa/cabeça/arma desenha sem erro e muda o SVG',
  (() => {
    const seen = new Set();
    for (const key of ['cabelo', 'roupa', 'cabeca', 'maoDir', 'maoEsq',
      'oculos', 'extra', 'expressao', 'pose', 'corpo', 'capa', 'fundo']) {
      for (const [value] of ctx.FX13_OPTIONS[key]) {
        const svg = ctx.fx13Svg({ [key]: value, fundo: 'anel' }, {});
        if (!svg.startsWith('<svg') || svg.includes('undefined') ||
            svg.includes('NaN')) return false;
        seen.add(key + ':' + svg.length);
      }
    }
    return seen.size > 40;
  })());
check('pose gira os braços (arma acompanha a mão)',
  ctx.fx13Svg({ pose: 'acenando' }, {}).includes('rotate(-152 250 208)') &&
  ctx.fx13Svg({ pose: 'pronto' }, {}).includes('rotate(42 150 208)'));
check('capuz cobre o cabelo da frente (sem franja vazando)',
  !ctx.fx13Svg({ cabeca: 'capuz', cabelo: 'moicano' }, {})
    .includes('data-camada="cabelo"'));

/* ---------- exportação / token quadrado ---------- */
const exported = ctx.fx13Svg({ fundo: 'roxo', capa: 'longa' },
  { transparente: true });
check('exportação é corpo inteiro transparente (sem fundo, quadro alto)',
  !exported.includes('data-camada="fundo"') &&
  exported.includes('viewBox="0 -14 400 512"'));
const square = ctx.fx13Svg({ fundo: 'floresta' }, { square: true });
check('imagem do token é quadrada (não corta no círculo do tabuleiro)',
  square.includes('viewBox="-52 -2 504 504"') &&
  square.includes('data-camada="fundo"'));
check('fundo transparente escolhido é respeitado no token',
  !ctx.fx13Svg({ fundo: 'transparente' }, { square: true })
    .includes('data-camada="fundo"'));

/* ---------- aleatório e presets ---------- */
const r1 = ctx.fx13Random(ctx.fx13Rng(42));
const r2 = ctx.fx13Random(ctx.fx13Rng(42));
check('aleatório com mesma semente repete; config sempre válida',
  JSON.stringify(r1) === JSON.stringify(r2) &&
  JSON.stringify(ctx.fx13Normalize(r1)) === JSON.stringify(r1));
const many = new Set();
for (let seed = 1; seed <= 60; seed++) {
  many.add(JSON.stringify(ctx.fx13Random(ctx.fx13Rng(seed))));
}
check('aleatório varia de verdade (60 sementes, quase tudo diferente)',
  many.size >= 55, `${many.size}/60`);
check('presets são configs válidas com nome',
  ctx.FX13_PRESETS.length >= 4 && ctx.FX13_PRESETS.every((p) =>
    p.nome && JSON.stringify(ctx.fx13Normalize(p.config)) ===
    JSON.stringify(p.config)));

/* ---------- token salvo / biblioteca ---------- */
const token = ctx.fx13BuildToken({ roupa: 'armadura', corDetalhe: '#b87333' },
  '  Lyra da Mata  ', 'data:image/png;base64,AAA',
  { id: 'token-1', ownerId: 'eu', ownerName: 'Cauã', hp: 33, maxHp: 40 });
check('token nasce no formato do acervo (S.tokens), com visual editável guardado',
  token.id === 'token-1' && token.name === 'Lyra da Mata' &&
  token.kind === 'heroi' && token.shape === 'livre' &&
  token.frameColor === '#b87333' && token.hp === 33 && token.maxHp === 40 &&
  token.gerador.roupa === 'armadura' && token.image.startsWith('data:image/png'));
check('nome vazio vira nome padrão e nome gigante é cortado',
  ctx.fx13BuildToken({}, '   ', null, {}).name === 'Meu personagem' &&
  ctx.fx13BuildToken({}, 'x'.repeat(90), null, {}).name.length === 60);
const payload = ctx.fx13LibraryPayload(token);
check('biblioteca recebe kind token com o token inteiro (visual volta ao aplicar)',
  payload.kind === 'token' && payload.name === token.name &&
  payload.data.token.gerador.roupa === 'armadura' &&
  JSON.stringify(payload).length < 3 * 1024 * 1024);

/* ---------- papel ---------- */
check('espectador não coloca peça; jogador pede; mestre coloca direto',
  ctx.fx13PlacePlan('espectador').allowed === false &&
  ctx.fx13PlacePlan('jogador').mode === 'pedido' &&
  ctx.fx13PlacePlan('mestre').mode === 'direto');

/* ---------- contratos de integração (estáticos) ---------- */
check('cena usa o caminho existente placePhotoToken (destino nomeado + validação)',
  src.includes('placePhotoToken(tk)') && src.includes('fx13PlacePlan(fx13Role())') &&
  src.includes('sessionRole()'));
check('biblioteca usa a API existente da conta, exigindo login',
  src.includes("accountApi('POST', '/api/me/library', fx13LibraryPayload(tk))") &&
  src.includes('ACCOUNT.user'));
check('salva no acervo existente sem duplicar (upsert por id)',
  src.includes('S.tokens.findIndex') && src.includes('FX13_UI.tokenId = token.id'));
check('fluxo de foto preservado: módulo não mexe em TOKEN_EDIT nem no recorte',
  !src.includes('TOKEN_EDIT') && !src.includes('fx-crop-canvas') &&
  src.includes('fx-token-dropzone'));
check('entrada fica ao lado do importar foto e token criado ganha "Editar visual"',
  src.includes('fx13-entry') && src.includes('Editar visual') &&
  src.includes('tk.gerador'));
check('exportação PNG transparente em alta (640px) com nome do personagem',
  src.includes("fx13Svg(FX13_UI.config, { transparente: true }), 640") &&
  src.includes('-corpo-inteiro.png'));
check('imagem do token gerada em 512×512 a partir do SVG quadrado',
  src.includes('{ square: true }), 512, 512'));
check('CSS próprio cobre modal, chips, swatches e celular',
  css.includes('.fx13-overlay') && css.includes('.fx13-swatch.on') &&
  css.includes('@media (max-width:760px)') &&
  css.includes('prefers-reduced-motion'));
check('arte é vetor próprio: nenhum asset externo no módulo',
  !/assets\/|https?:\/\//.test(src.replace('http://www.w3.org/2000/svg', '')));

console.log(failures ? `\n${failures} verificação(ões) falharam.` :
  '\nFrente 13 (token de corpo inteiro): tudo passou.');
process.exit(failures ? 1 : 0);
