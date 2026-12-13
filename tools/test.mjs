// Testes rápidos do projeto (sem navegador):
// 1. Todo JavaScript de src/ e dist/ compila (sintaxe válida).
// 2. dist/js/frontiers-plus.js é exatamente a concatenação dos módulos.
// 3. Tudo que o index.html referencia existe em dist/.
// 4. O servidor local responde 200 para a página e os arquivos principais.
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { PLUS_PARTS } from './build.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let failures = 0;
function check(name, ok, extra = '') {
  console.log(`${ok ? 'PASSOU' : 'FALHOU'}  ${name}${extra ? ' — ' + extra : ''}`);
  if (!ok) failures++;
}

async function listJs(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await listJs(full)));
    else if (entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

// 1. Sintaxe. Os módulos da camada Plus são fragmentos de um mesmo
// escopo (como no arquivo único original): quem precisa compilar é o
// arquivo montado em dist/ e os scripts avulsos de src/.
const standalone = [
  'src/ui/modal-e-rascunhos.js',
];
for (const file of [
  ...standalone.map((rel) => path.join(root, rel)),
  ...(await listJs(path.join(root, 'dist'))),
]) {
  const code = await readFile(file, 'utf8');
  try {
    new vm.Script(code, { filename: file });
  } catch (err) {
    check(`sintaxe ${path.relative(root, file)}`, false, err.message);
  }
}
check('sintaxe de todos os JavaScript', failures === 0);

// 2. Concatenação fiel
const expected = (
  await Promise.all(PLUS_PARTS.map((rel) => readFile(path.join(root, rel), 'utf8')))
).join('');
const built = await readFile(path.join(root, 'dist/js/frontiers-plus.js'), 'utf8');
check('frontiers-plus.js é a concatenação exata dos módulos', built === expected, `${built.length} caracteres`);

// 3. Referências do index.html
const html = await readFile(path.join(root, 'dist/index.html'), 'utf8');
const refs = [...html.matchAll(/(?:src|href)="(?!https?:)([^"]+)"/g)].map((m) => m[1]);
for (const ref of refs) {
  // Frente 14: css/js levam ?v=<hash> (cache busting); o arquivo é o mesmo.
  const file = ref.split('?')[0];
  check(`existe dist/${ref}`, existsSync(path.join(root, 'dist', file)));
}

// 4. Servidor responde
process.env.PORT = '5199';
await import('./serve.mjs');
await new Promise((r) => setTimeout(r, 300));
for (const url of ['/', '/js/frontiers-plus.js', '/css/15-nucleo.css', '/assets/manifest.json']) {
  const res = await fetch(`http://localhost:5199${url}`);
  check(`GET ${url} -> 200`, res.status === 200, `status ${res.status}`);
}

console.log(failures === 0 ? '\nTodos os testes passaram.' : `\n${failures} teste(s) falharam.`);
process.exit(failures === 0 ? 0 : 1);
