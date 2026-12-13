// Testes da Frente 5 (facilidade estilo Cobalto), sem navegador:
// lógica pura do módulo, abertura leve, gavetas/ajuda/temas/macros
// presentes, PWA instalável e servidor servindo tudo com gzip.
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let failures = 0, total = 0;
function check(name, ok, extra = '') {
  total++;
  console.log(`${ok ? 'PASSOU' : 'FALHOU'}  ${name}${extra ? ' — ' + extra : ''}`);
  if (!ok) failures++;
}

/* 1. Lógica pura do módulo 22 */
const code = await readFile(path.join(root, 'src/facilidade/22-facilidade-cobalto.js'), 'utf8');
const ctx = vm.createContext({ console });
vm.runInContext(code, ctx);
check('4 temas prontos', ctx.FX5_THEMES.length === 4);
check('anéis prontos do token', ctx.FX5_RINGS.length >= 6);
const prefs = ctx.fx5NormalizePrefs({ theme: 'roxo', accent: '#9a5cff', font: 110, density: 'folgada', macros: [{ name: 'Ataque', formula: '1d12!+3' }, { name: 'Ruim', formula: 'banana' }] });
check('preferências normalizam e filtram macro inválida', prefs.theme === 'roxo' && prefs.font === 110 && prefs.macros.length === 1);
check('preferência inválida volta ao padrão', ctx.fx5NormalizePrefs({ theme: 'x', font: 999 }).theme === 'floresta');
check('fórmula de macro válida', ctx.fx5ValidFormula('2d20kh1+5') && ctx.fx5ValidFormula('1d100') && ctx.fx5ValidFormula('1d12!+3'));
check('fórmula de macro inválida recusada', !ctx.fx5ValidFormula('1d7') && !ctx.fx5ValidFormula(''));
check('reordenar blocos da ficha', JSON.stringify(ctx.fx5Reorder(['a', 'b', 'c'], 0, 2)) === '["b","c","a"]');
check('ajuda existe para todas as janelas', ['minha-mesa', 'tokens', 'mapa', 'imersao', 'caderno', 'plugins', 'sessao', 'aparencia', 'macros', 'dados']
  .every((t) => ctx.FX5_HELP[t] && ctx.FX5_HELP[t].body.length > 40));

/* 2. Abertura leve: nada pesado/externo bloqueando */
const html = await readFile(path.join(root, 'dist/index.html'), 'utf8');
check('PeerJS fora da abertura', !html.includes('peerjs'));
check('Three.js fora da abertura', !html.includes('three.min.js'));
check('fonte decorativa fora da abertura', !html.includes('fonts.googleapis'));
check('carregamento preguiçoso no módulo', code.includes("loadScript('/assets/three.min.js'") && code.includes('peerjs@1.5.4'));
check('CSS da facilidade ligado (pacote único)', html.includes('css/frontiers.css') && existsSync(path.join(root, 'dist/css/13-facilidade.css')));

/* 3. Gavetas, temas, macros, token, ficha, acessibilidade */
check('gaveta fecha bandeja e painel ao abrir', code.includes('fx-drawer') && code.includes('closeTray()'));
check('ajuda injetada em cada janela', code.includes('fx5-help-btn') && code.includes('injectHelp'));
check('temas salvos por pessoa', code.includes('prefsOwner') && code.includes('frontiers-prefs-v1'));
check('macro rola pela porta oficial', code.includes('window.__frontiersDice.roll'));
check('atalhos de teclado', code.includes("e.altKey") && code.includes('Escape'));
check('ficha arrastável com setas', code.includes('dragstart') && code.includes('block-up'));
check('modelos genérico e criatura', code.includes('template-generico') && code.includes('template-criatura'));
check('anel do token em um clique', code.includes('fx5-rings') && code.includes("act==='ring'"));
const css = await readFile(path.join(root, 'src/styles/13-facilidade.css'), 'utf8');
check('foco visível e redução de movimento', css.includes(':focus-visible') && css.includes('prefers-reduced-motion') && css.includes('fx-reduced-motion'));
check('4 temas no CSS', ['roxo', 'pergaminho', 'contraste', 'floresta'].every((t) => css.includes(t)));

/* 4. PWA instalável */
const manifest = JSON.parse(await readFile(path.join(root, 'dist/assets/manifest.json'), 'utf8'));
check('manifest standalone com ícones 192/512', manifest.display === 'standalone' &&
  manifest.icons.some((i) => i.sizes === '192x192') && manifest.icons.some((i) => i.sizes === '512x512'));
check('ícones existem', existsSync(path.join(root, 'dist/assets/icon-192.png')) && existsSync(path.join(root, 'dist/assets/icon-512.png')));
check('service worker no dist e registrado', existsSync(path.join(root, 'dist/sw.js')) && code.includes("serviceWorker.register('/sw.js')"));
const sw = await readFile(path.join(root, 'dist/sw.js'), 'utf8');
check('service worker nunca guarda API', sw.includes("/api/"));

/* 5. Servidor serve com gzip */
const srv = spawn('node', ['server/server.mjs'], {
  cwd: root,
  env: { ...process.env, PORT: '5197', DATA_DIR: '/tmp/fx5-test-data' },
  stdio: 'ignore',
});
try {
  await new Promise((r) => setTimeout(r, 900));
  const t0 = Date.now();
  const res = await fetch('http://localhost:5197/', { headers: { 'Accept-Encoding': 'gzip' } });
  check('página abre 200', res.status === 200, `${Date.now() - t0}ms local`);
  const bundle = await fetch('http://localhost:5197/js/frontiers-plus.js', { headers: { 'Accept-Encoding': 'gzip' } });
  check('JS servido com gzip', bundle.headers.get('content-encoding') === 'gzip');
  const swRes = await fetch('http://localhost:5197/sw.js');
  check('sw.js servido', swRes.status === 200);
} finally {
  srv.kill();
}

console.log(failures === 0 ? `\nTodos os ${total} testes da Frente 5 passaram.` : `\n${failures}/${total} teste(s) falharam.`);
process.exit(failures === 0 ? 0 : 1);
