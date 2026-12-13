// Testes da Frente 10 (beleza e acabamento):
// artes viajando como texto e restauradas pelo build sem a pasta
// assets (simula o GitHub só com texto), camada de acabamento
// ligada, URLs de arte do CSS apontando para a pasta certa e
// servidor servindo página, CSS novo e arte restaurada.
import { spawn, execFile } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
const run = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let failures = 0;
const check = (name, ok, extra='') => { console.log(`${ok?'PASSOU':'FALHOU'} — ${name}${extra?' · '+extra:''}`); if(!ok) failures++; };

// 1) simula o repositório só com texto: copia o projeto sem as
//    imagens de assets/ e builda lá dentro.
const tmp = await mkdtemp(path.join(tmpdir(), 'frontiers-f10-'));
const sim = path.join(tmp, 'projeto');
await cp(root, sim, { recursive:true, filter:(src)=>{
  const rel = path.relative(root, src);
  if (rel.startsWith('dist') || rel.startsWith('referencia')) return false;
  if (/^assets\//.test(rel) && /\.(webp|jpg|jpeg|png)$/i.test(rel)) return false;
  return true;
}});
const { stdout } = await run(process.execPath, [path.join(sim,'tools/build.mjs')], { cwd: sim });
check('build sem imagens restaura as artes do texto', /Artes restauradas do texto: 41/.test(stdout), stdout.trim().split('\n').pop());
const indice = JSON.parse(await readFile(path.join(root,'assets-b64/indice.json'),'utf8'));
let todas = true, bytes = 0;
for (const rel of indice.arquivos) {
  const f = path.join(sim,'dist/assets',rel);
  if (!existsSync(f)) { todas=false; break; }
  bytes += (await stat(f)).size;
}
check('todas as 41 artes existem no dist simulado', todas && indice.arquivos.length===41, `${(bytes/1024).toFixed(0)} KB de arte`);
const heroSim = await readFile(path.join(sim,'dist/assets/art/hero-frontiers.webp'));
const heroOrig = await readFile(path.join(root,'assets/art/hero-frontiers.webp'));
check('arte restaurada é idêntica à original', heroSim.equals(heroOrig));
await rm(tmp, { recursive:true, force:true });

// 2) camada de acabamento e URLs certas
const index = await readFile(path.join(root,'dist/index.html'),'utf8');
const css18 = await readFile(path.join(root,'dist/css/18-acabamento.css'),'utf8');
const css02 = await readFile(path.join(root,'dist/css/02-premium.css'),'utf8');
const cssBundle = await readFile(path.join(root,'dist/css/frontiers.css'),'utf8');
const elevacao = existsSync(path.join(root,'dist/css/19-elevacao.css'))
  ? await readFile(path.join(root,'dist/css/19-elevacao.css'),'utf8') : null;
const organizacao = existsSync(path.join(root,'dist/css/20-organizacao.css'))
  ? await readFile(path.join(root,'dist/css/20-organizacao.css'),'utf8') : null;
// Frente 13: camadas novas (21+) podem vir depois da organização;
// o que importa é acabamento < elevação < organização, nessa ordem.
check('css de acabamento no pacote único, elevação e organização depois dele',
  index.includes('css/frontiers.css') &&
  cssBundle.includes(css18 + (elevacao ? '\n' + elevacao : '') +
    (organizacao ? '\n' + organizacao : '')));
check('direção de arte presente (vidro, cobre, roxo do Ryn, movimento reduzido)',
  css18.includes('--f10-ryn') && css18.includes('backdrop-filter') &&
  css18.includes('prefers-reduced-motion') && css18.includes('.home-hero') &&
  css18.includes('.core-viewport') && css18.includes('.public-table'));
check('URLs de arte do CSS apontam para ../assets', css02.includes('url(../assets/art/') && !css02.includes('url(assets/'));
const bundle = await readFile(path.join(root,'dist/js/frontiers-plus.js'),'utf8');
check('vitrine com selos e novidade da Frente 10', bundle.includes('home-badges') && bundle.includes('Frente 10'));
check('service worker v13 com o pacote de css na casca',
  (await readFile(path.join(root,'dist/sw.js'),'utf8')).includes('frontiers-v13') &&
  (await readFile(path.join(root,'dist/sw.js'),'utf8')).includes('css/frontiers.css'));

// 3) servidor servindo página, css e arte
const PORT=5341, BASE=`http://127.0.0.1:${PORT}`;
const dataDir = await mkdtemp(path.join(tmpdir(),'frontiers-f10-data-'));
const proc = spawn(process.execPath,[path.join(root,'server/server.mjs')],
  { env:{...process.env,PORT:String(PORT),DATA_DIR:dataDir}, stdio:'ignore' });
try {
  let ok=false;
  for (let i=0;i<50&&!ok;i++){ try{ ok=(await fetch(BASE+'/api/health')).ok }catch{ await new Promise(r=>setTimeout(r,200)) } }
  check('servidor no ar', ok);
  check('página inicial servindo', (await fetch(BASE+'/')).ok);
  check('css de acabamento servindo', (await fetch(BASE+'/css/18-acabamento.css')).ok);
  const hero = await fetch(BASE+'/assets/art/hero-frontiers.webp');
  check('arte do herói servindo', hero.ok && (await hero.arrayBuffer()).byteLength>50000);
  check('mapa e retrato servindo',
    (await fetch(BASE+'/assets/art/map-masmorra.webp')).ok &&
    (await fetch(BASE+'/assets/art/retrato-elfa.webp')).ok);
} finally { proc.kill(); await rm(dataDir,{recursive:true,force:true}); }

console.log(failures?`\n${failures} FALHA(S)`:'\nTudo verde na Frente 10.');
process.exit(failures?1:0);
