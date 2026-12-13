// Frente 10: as imagens viajam como texto pelo GitHub.
// Gera assets-b64/<caminho>.b64.txt para cada imagem de assets/,
// e assets-b64/indice.json com a lista. O build decodifica de volta
// para dist/assets/, então o site publicado nunca fica sem arte,
// mesmo quando só arquivos de texto foram subidos ao repositório.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IMG = /\.(webp|jpg|jpeg|png|gif|avif)$/i;
async function walk(dir, base='') {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const rel = base ? base + '/' + e.name : e.name;
    if (e.isDirectory()) out.push(...await walk(path.join(dir, e.name), rel));
    else if (IMG.test(e.name)) out.push(rel);
  }
  return out;
}
const files = (await walk(path.join(root, 'assets'))).sort();
let total = 0;
for (const rel of files) {
  const data = await readFile(path.join(root, 'assets', rel));
  const b64 = data.toString('base64').replace(/.{1,100}/g, '$&\n');
  const dest = path.join(root, 'assets-b64', rel + '.b64.txt');
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, b64, 'utf8');
  total += data.length;
}
await writeFile(path.join(root, 'assets-b64', 'indice.json'),
  JSON.stringify({ gerado: 'Frente 10', arquivos: files }, null, 2) + '\n', 'utf8');
console.log(`assets-b64: ${files.length} imagens, ${(total/1024).toFixed(0)} KB de arte em texto.`);
