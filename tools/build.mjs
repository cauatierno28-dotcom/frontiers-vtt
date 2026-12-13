// Build do Frontiers VTT Amigos.
// Sem dependências: só Node >= 18.
//
// O que ele faz:
// 1. Limpa e recria dist/
// 2. Copia src/index.html, src/styles/*.css e assets/ para dist/
// 3. Concatena os módulos da camada Frontiers Plus (src/core, src/mesa,
//    src/dados, src/rede, src/ficha, src/tokens, src/grids, src/caderno,
//    src/ui, src/plugins, src/testes) na ordem exata em que foram
//    extraídos do arquivo único original, gerando dist/js/frontiers-plus.js.
//    A concatenação é byte a byte: o comportamento é o mesmo do original.
// 4. Copia os scripts avulsos (utilidades de interface e service worker).
// 5. Frente 14: cache busting por hash de conteúdo — index.html e
//    sw.js apontam para css/js com ?v=<hash>; mudou o arquivo, mudou
//    a URL, e nenhum cache (HTTP ou service worker) segura a versão
//    velha. O nome do cache do SW também carrega o hash do build.
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

// Ordem dos módulos da camada Frontiers Plus. Não reordenar sem testar:
// eles compartilham o mesmo escopo, como no arquivo único original.
export const PLUS_PARTS = [
  'src/core/00-abertura-e-utilidades.js',
  'src/mesa/01-cortina-do-tabuleiro.js',
  'src/dados/02-geometria-dos-solidos.js',
  'src/rede/03-autoridade-da-sala.js',
  'src/dados/04-sistema-unico-de-dados.js',
  'src/dados/05-bandeja-de-dados.js',
  'src/ficha/06-minha-mesa-e-trackers.js',
  'src/tokens/07-foto-vira-personagem.js',
  'src/grids/08-tokens-no-mapa.js',
  'src/mesa/09-tabuleiro-compartilhado.js',
  'src/caderno/10-caderno-e-pistas.js',
  'src/ui/11-folha-lateral.js',
  'src/grids/12-mapa-do-mestre-e-grids.js',
  'src/plugins/13-central-de-plugins.js',
  'src/plugins/14-extensoes.js',
  'src/testes/15-testes-de-aceitacao.js',
  'src/grids/16-mapa-importado.js',
  'src/grids/17-ambiente-e-sons.js',
  'src/ui/18-trilho-e-paineis.js',
  'src/rede/19-nuvem.js',
  'src/imersao/20-graficos-e-imersao.js',
  'src/conta/21-contas-de-usuario.js',
  'src/facilidade/22-facilidade-cobalto.js',
  'src/nucleo/24-estado-e-migracao.js',
  'src/nucleo/25-landing-e-sessao.js',
  'src/nucleo/26-tabuleiro.js',
  'src/nucleo/27-paineis.js',
  'src/inicial/29-pagina-inicial.js',
  'src/inicial/30-mesas-livres-publicas.js',
  'src/magias/32-magias-e-habilidades.js',
  'src/tokens/31-gerador-corpo-inteiro.js',
  'src/nucleo/28-integracao.js',
];

// Frente 7: o bundle compilado e os scripts que só remendavam o DOM
// dele saíram do carregamento (guardados em referencia/). Sobra a
// prévia de importação, que é genérica, e o service worker.
// Frente 11: as camadas de CSS (01..20) viram um arquivo só,
// concatenadas byte a byte na mesma ordem (cascata idêntica), para a
// abertura fazer 1 requisição de CSS em vez de 18. Os arquivos
// individuais continuam em dist/css/ para links diretos e testes.
// 00-tailwind.css fica fora: já não era ligado na abertura.
export const CSS_PARTS = [
  '01-frontiers-plus.css', '02-premium.css', '03-bandeja.css',
  '04-recibo-e-abas.css', '05-dados-legado.css', '06-avisos.css',
  '07-trilho-lateral.css', '08-ficha-grids-dados.css', '09-extensoes.css',
  '10-revisao-profunda.css', '11-imersao.css', '12-contas.css',
  '13-facilidade.css', '15-nucleo.css',
  '16-pagina-inicial.css', '17-mesas-publicas.css', '18-acabamento.css',
  '19-elevacao.css', '20-organizacao.css', '21-ferramentas-magias.css',
  '22-gerador-token.css', '23-icones.css',
];

const STANDALONE_SCRIPTS = [
  ['src/ui/modal-e-rascunhos.js', 'js/modal-e-rascunhos.js'],
];
const hashOf = (text) => createHash('sha256').update(text).digest('hex').slice(0, 10);

async function main() {
  await rm(dist, { recursive: true, force: true });
  await mkdir(path.join(dist, 'js'), { recursive: true });
  await mkdir(path.join(dist, 'css'), { recursive: true });

  await cp(path.join(root, 'src/styles'), path.join(dist, 'css'), { recursive: true });
  if (existsSync(path.join(root, 'assets'))) {
    await cp(path.join(root, 'assets'), path.join(dist, 'assets'), { recursive: true });
  } else {
    await mkdir(path.join(dist, 'assets'), { recursive: true });
  }
  // Frente 10: imagens que faltarem (ex.: só texto subiu ao GitHub)
  // são restauradas de assets-b64/*.b64.txt, texto puro no repositório.
  const b64Index = path.join(root, 'assets-b64', 'indice.json');
  if (existsSync(b64Index)) {
    const { arquivos } = JSON.parse(await readFile(b64Index, 'utf8'));
    let restored = 0;
    for (const rel of arquivos) {
      const dest = path.join(dist, 'assets', rel);
      if (existsSync(dest)) continue;
      const txt = await readFile(path.join(root, 'assets-b64', rel + '.b64.txt'), 'utf8');
      await mkdir(path.dirname(dest), { recursive: true });
      await writeFile(dest, Buffer.from(txt.replace(/\s+/g, ''), 'base64'));
      restored++;
    }
    if (restored) console.log(`Artes restauradas do texto: ${restored} imagens.`);
  }

  const cssParts = [];
  for (const name of CSS_PARTS) {
    const file = path.join(root, 'src/styles', name);
    if (!existsSync(file)) throw new Error(`CSS faltando: ${name}`);
    cssParts.push(await readFile(file, 'utf8'));
  }
  const cssBundle = cssParts.join('\n');
  await writeFile(path.join(dist, 'css/frontiers.css'), cssBundle, 'utf8');

  let modalJs = '';
  for (const [from, to] of STANDALONE_SCRIPTS) {
    await cp(path.join(root, from), path.join(dist, to));
    modalJs = await readFile(path.join(root, from), 'utf8');
  }

  const parts = [];
  for (const rel of PLUS_PARTS) {
    const file = path.join(root, rel);
    if (!existsSync(file)) throw new Error(`Módulo faltando: ${rel}`);
    parts.push(await readFile(file, 'utf8'));
  }
  const jsBundle = parts.join('');
  await writeFile(path.join(dist, 'js/frontiers-plus.js'), jsBundle, 'utf8');

  // Cache busting (Frente 14): URLs versionadas por conteúdo.
  const cssHash = hashOf(cssBundle);
  const jsHash = hashOf(jsBundle);
  const modalHash = hashOf(modalJs);
  const buildHash = hashOf(cssHash + jsHash + modalHash);
  const indexHtml = (await readFile(path.join(root, 'src/index.html'), 'utf8'))
    .replace('/css/frontiers.css', `/css/frontiers.css?v=${cssHash}`)
    .replace('/js/modal-e-rascunhos.js', `/js/modal-e-rascunhos.js?v=${modalHash}`)
    .replace('/js/frontiers-plus.js', `/js/frontiers-plus.js?v=${jsHash}`);
  await writeFile(path.join(dist, 'index.html'), indexHtml, 'utf8');
  const sw = (await readFile(path.join(root, 'src/pwa/sw.js'), 'utf8'))
    .replaceAll('__BUILD_HASH__', buildHash)
    .replaceAll('__CSS_HASH__', cssHash)
    .replaceAll('__JS_HASH__', jsHash)
    .replaceAll('__MODAL_HASH__', modalHash);
  if (sw.includes('__')) throw new Error('sw.js com marcador de hash não substituído');
  await writeFile(path.join(dist, 'sw.js'), sw, 'utf8');

  console.log('Build pronto em dist/ — sirva essa pasta em qualquer hospedagem estática.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
