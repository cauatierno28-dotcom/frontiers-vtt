// Geometria da visão dinâmica: parede bloqueia, janela deixa ver,
// porta fechada bloqueia e aberta libera, passagem secreta bloqueia.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = await readFile(path.join(root, 'src/imersao/20-graficos-e-imersao.js'), 'utf8');
const pure = src.split('/*PURE-BEGIN*/')[1].split('/*PURE-END*/')[0];
const { immCanSee, immVisibilityPolygon } = new Function(pure + '; return { immCanSee, immVisibilityPolygon };')();
let failures = 0;
const check = (name, ok) => { console.log(`${ok ? 'PASSOU' : 'FALHOU'} — ${name}`); if (!ok) failures++; };
const wall = [{ type: 'parede', a: { x: 0.5, y: 0 }, b: { x: 0.5, y: 1 } }];
check('parede bloqueia a visão', immCanSee({ x: 0.2, y: 0.5 }, { x: 0.8, y: 0.5 }, wall, false) === false);
check('mesmo lado da parede continua visível', immCanSee({ x: 0.2, y: 0.5 }, { x: 0.4, y: 0.5 }, wall, false) === true);
const windowSeg = [{ type: 'janela', a: { x: 0.5, y: 0 }, b: { x: 0.5, y: 1 } }];
check('janela deixa ver através', immCanSee({ x: 0.2, y: 0.5 }, { x: 0.8, y: 0.5 }, windowSeg, false) === true);
const closedDoor = [{ type: 'porta', open: false, a: { x: 0.5, y: 0 }, b: { x: 0.5, y: 1 } }];
const openDoor = [{ type: 'porta', open: true, a: { x: 0.5, y: 0 }, b: { x: 0.5, y: 1 } }];
check('porta fechada bloqueia', immCanSee({ x: 0.2, y: 0.5 }, { x: 0.8, y: 0.5 }, closedDoor, false) === false);
check('porta aberta libera', immCanSee({ x: 0.2, y: 0.5 }, { x: 0.8, y: 0.5 }, openDoor, false) === true);
const secret = [{ type: 'secreta', open: false, revealed: false, a: { x: 0.5, y: 0 }, b: { x: 0.5, y: 1 } }];
check('passagem secreta fechada bloqueia', immCanSee({ x: 0.2, y: 0.5 }, { x: 0.8, y: 0.5 }, secret, false) === false);
const poly = immVisibilityPolygon({ x: 0.2, y: 0.5 }, 0.6, wall, false);
check('polígono de visão para na parede', poly.every((p) => p.x <= 0.501) && poly.length === 72);
console.log(failures ? `\n${failures} teste(s) falharam.` : '\nTodos os testes de imersão passaram.');
process.exit(failures ? 1 : 0);
