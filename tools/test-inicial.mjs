// Testes da Frente 8 (página inicial e demonstração):
// página servindo, vitrine completa no bundle, demonstração sem
// cadastro com guia, rotas e links, sem nota fixa de avaliação.
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let failures = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASSOU' : 'FALHOU'} — ${name}${extra ? ' · ' + extra : ''}`);
  if (!ok) failures++;
};

const bundle = await readFile(path.join(root, 'dist/js/frontiers-plus.js'), 'utf8');
const index = await readFile(path.join(root, 'dist/index.html'), 'utf8');

check('vitrine apresenta o Frontiers e para quem é',
  bundle.includes('Mesa virtual de RPG entre amigos') &&
  bundle.includes('Para o grupo de amigos') &&
  bundle.includes('Para quem mestrar') &&
  bundle.includes('Para quem só quer jogar'));
check('recursos com arte do próprio projeto',
  bundle.includes('assets/art/map-masmorra.webp') &&
  bundle.includes('assets/art/retrato-elfa.webp') &&
  bundle.includes('Mapa que esconde segredo') &&
  bundle.includes('Ficha do seu jeito'));
check('entrar com código, criar sala e conta na página',
  bundle.includes('data-core="create"') &&
  bundle.includes('data-core="join"') &&
  bundle.includes('data-home="conta"') &&
  bundle.includes('Entrar ou criar conta'));
check('demonstração sem cadastro com guia do que tocar primeiro',
  bundle.includes('Jogar a demonstração') &&
  bundle.includes('A casa das bombas') &&
  bundle.includes('o que tocar primeiro') &&
  bundle.includes('homeDemoGuide'));
check('como funciona, perguntas, novidades e rodapé',
  bundle.includes('Como funciona') &&
  bundle.includes('Perguntas frequentes') &&
  bundle.includes('Novidades') &&
  bundle.includes('home-footer'));
check('sem nota fixa de avaliação na página',
  !/nota\s*\d+\s*\/\s*10|10\/10|avaliação:\s*\d/i.test(bundle.split('PÁGINA INICIAL')[1] || ''));
check('minhas mesas preservadas na página inicial',
  bundle.includes('Minhas mesas') && bundle.includes('Importar campanha em JSON'));
check('css da página inicial ligado e leve',
  index.includes('css/16-pagina-inicial.css') &&
  existsSync(path.join(root, 'dist/css/16-pagina-inicial.css')));
check('instalável como app (manifest e service worker v10)',
  index.includes('assets/manifest.json') &&
  (await readFile(path.join(root, 'dist/sw.js'), 'utf8')).includes('frontiers-v10'));

const PORT = 5331;
const BASE = `http://127.0.0.1:${PORT}`;
const dataDir = await mkdtemp(path.join(tmpdir(), 'frontiers-inicial-'));
const proc = spawn(process.execPath, [path.join(root, 'server/server.mjs')], {
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: dataDir },
  stdio: 'ignore',
});
try {
  let up = false;
  for (let i = 0; i < 50 && !up; i++) {
    try { up = (await fetch(BASE + '/api/health')).ok; } catch { /* sobe já */ }
    if (!up) await new Promise((r) => setTimeout(r, 100));
  }
  check('servidor sobe para a página inicial', up);
  for (const rota of ['/', '/sala/ABC123', '/css/16-pagina-inicial.css',
                      '/assets/manifest.json', '/assets/art/hero-frontiers.webp', '/sw.js']) {
    const r = await fetch(BASE + rota);
    check('rota responde 200: ' + rota, r.ok, 'status ' + r.status);
  }
  const home = await (await fetch(BASE + '/')).text();
  check('página servida é a do Frontiers', home.includes('Frontiers VTT'));
} finally {
  proc.kill();
  await rm(dataDir, { recursive: true, force: true });
}

console.log(failures ? `\n${failures} teste(s) falharam.` : '\nTodos os testes da página inicial passaram.');
process.exit(failures ? 1 : 0);
