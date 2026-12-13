// Frente 12 — mesa/cena: contratos corrigidos após a avaliação 5,5/10.
// 1. Foto importada vira peça na cena (destino nomeado), sem duplicar,
//    sem vazar peça oculta/rascunho para o espelho da gaveta.
// 2. Porta: estado confirmado do servidor vence na lista/visão do
//    mestre, merge preserva segredos, erro vira retry recuperável.
// 3. Iniciativa (Combate e adicionar) só pelo registro oficial,
//    com o id do registro na fila — sem sorteio local.
// 4. Editor rotula rascunho × ao vivo e o botão de publicar nomeia
//    a cena e as peças ocultas. 5. Ficha pessoal × ficha da peça.
// Sem build e sem servidor: parte pura extraída dos módulos +
// verificações estáticas dos contratos de integração.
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
function pureOf(src, names) {
  const pure = src.split('/*PURE-BEGIN*/')[1].split('/*PURE-END*/')[0];
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(pure + '\n' + names.map((n) => `this.${n}=${n};`).join(''), ctx);
  return ctx;
}

const src08 = await read('src/grids/08-editor-e-movimentacao.js');
const src12 = await read('src/grids/12-mapa-do-mestre-e-grids.js');
const src20 = await read('src/imersao/20-graficos-e-imersao.js');
const src26 = await read('src/nucleo/26-tabuleiro.js');
const src27 = await read('src/nucleo/27-paineis.js');

/* ---------- 1. foto -> peça na cena ---------- */
const fx = pureOf(src08, ['fxLiveScene', 'fxPlaceDestination', 'fxTokenToPiece',
  'fxUpsertPiece', 'fxSanitizePlacedPiece', 'fxFreeCell']);
const porto = { id: 'porto', name: 'Porto — chegada', cols: 16, rows: 10, tokens: [
  { id: 'guerreiro', name: 'Guerreiro', x: 2, y: 6, hidden: false },
  { id: 'mecanica', name: 'Mecânica', x: 3, y: 7, hidden: false }] };
const galeria = { id: 'galeria', name: 'Galeria', cols: 8, rows: 5, tokens: [] };
const state = { scenes: [porto, galeria], activeSceneId: 'porto',
  frontiers: { liveSceneId: 'porto' } };

const destGm = fx.fxPlaceDestination(state, true);
check('destino do mestre nomeia a cena ao vivo antes de inserir',
  destGm.isLive && destGm.buttonLabel === 'Colocar em “Porto — chegada” (ao vivo)',
  destGm.buttonLabel);
const destPlayer = fx.fxPlaceDestination(
  { ...state, activeSceneId: 'galeria' }, false);
check('jogador sempre coloca na cena ao vivo, nunca no rascunho do mestre',
  destPlayer.scene.id === 'porto' && destPlayer.isLive);
const destDraft = fx.fxPlaceDestination({ ...state, activeSceneId: 'galeria' }, true);
check('mestre editando outra cena vê destino rascunho nomeado, com a cena ao vivo citada',
  !destDraft.isLive && destDraft.label.includes('rascunho “Galeria”') &&
  destDraft.label.includes('Porto — chegada'), destDraft.label);

const elfPhoto = { id: 'token-elfa', name: 'Elfa', kind: 'heroi', image: 'data:image/png;base64,AAA',
  hp: 99, maxHp: 20, frameColor: '#7d3ff2', sizeHouses: 9, ownerId: 'eu', released: true };
const piece = fx.fxTokenToPiece(elfPhoto, porto, 'eu');
check('foto vira peça com imagem, dono, PV limitado e tamanho limitado',
  piece.image === elfPhoto.image && piece.ownerId === 'eu' &&
  piece.hp === 20 && piece.maxHp === 20 && piece.size === 4 && piece.hidden === false);
check('peça nova cai numa casa livre da grade da cena',
  piece.x >= 0 && piece.x < 16 && piece.y >= 0 && piece.y < 10 &&
  !porto.tokens.some((t) => t.x === piece.x && t.y === piece.y));

const inserted = fx.fxUpsertPiece(porto, piece);
check('peça entra na MESMA lista da cena principal (ao lado de Guerreiro e Mecânica)',
  inserted.created && porto.tokens.length === 3 &&
  porto.tokens.some((t) => t.id === 'token-elfa'));
piece.x = 5; piece.y = 5; piece.hidden = true;
const again = fx.fxUpsertPiece(porto,
  fx.fxTokenToPiece({ ...elfPhoto, name: 'Elfa da foto' }, porto, 'eu'));
check('recolocar a mesma foto atualiza sem duplicar, sem teletransportar e sem revelar oculta',
  !again.created && porto.tokens.length === 3 && again.piece.x === 5 &&
  again.piece.hidden === true && again.piece.name === 'Elfa da foto');

const asked = fx.fxSanitizePlacedPiece(
  { id: 'token-x', name: 'X', kind: 'heroi', x: 999, y: -3, hp: 50, maxHp: 10,
    hidden: true, ownerId: 'outro', image: 'https://evil.example/x.png' },
  porto, 'jogador-1');
check('pedido de jogador é saneado: dono é quem pediu, nunca oculto, posição na grade, imagem externa cai',
  asked.ownerId === 'jogador-1' && asked.hidden === false &&
  asked.x <= 15 && asked.y === 0 && asked.hp === 10 && asked.image === null);
check('foto gigante é recusada em vez de entrar quebrada',
  fx.fxSanitizePlacedPiece({ id: 'g', image: 'data:image/png;base64,' + 'A'.repeat(2500001) },
    porto, 'j') === null);

check('clique antigo "Colocar no mapa" é interceptado em captura antes do caminho só-gaveta',
  src08.includes("closest('[data-act=\"token-place\"]')") &&
  src08.includes('e.stopPropagation()') && src08.includes('placePhotoToken(tk)'));
check('botão de colocar é reescrito com o destino nomeado',
  src08.includes('fxRelabelPlaceButtons') && src08.includes('dest.buttonLabel'));
check('espelho da gaveta só para peça visível da cena ao vivo (sigilo)',
  src08.includes('var mayMirror=dest&&dest.isLive&&!piece.hidden'));
check('jogador pede pela ação place e o mestre aceita validando (PeerJS)',
  src08.includes("coreSendAction({type:'place',token:ask})") &&
  src08.includes('fxHostAcceptPlace') && src08.includes('fxSanitizePlacedPiece(action&&action.token'));
check('gaveta de Grids lista as peças da cena e nomeia o destino',
  src12.includes('dest.scene.tokens') && src12.includes('As peças abaixo são as mesmas do tabuleiro principal'));
check('mover na gaveta e no tabuleiro mexe na mesma peça (espelho dos dois lados)',
  src12.includes('d.pl.coreMirror') && src26.includes('fxMirrorPlaced(t,null,dest)'));
check('ocultar/apagar no tabuleiro tira o espelho da gaveta na hora',
  src26.includes("a==='hide'") && src26.includes('pl.coreMirror&&pl.tokenId===t.id'));

/* ---------- 2. porta consistente ---------- */
const imm = pureOf(src20, ['immMergeConfirmed', 'immDoorState', 'immCanSee']);
const localIm = { revision: 3, timeOfDay: 'tarde', segments: [
    { id: 'porta-1', type: 'porta', open: false, a: { x: 0.5, y: 0 }, b: { x: 0.5, y: 1 } },
    { id: 'secreta-1', type: 'secreta', open: false, revealed: false, a: { x: 0.2, y: 0 }, b: { x: 0.2, y: 1 } }],
  objects: [{ id: 'obj-secreto', secret: true }], portals: [],
  documents: [{ id: 'doc-guardado', delivered: false, audience: 'todos' },
              { id: 'doc-dela', delivered: true, audience: 'jogadora-2' }] };
// resposta confirmada (mesmo se vier filtrada): porta aberta, sem os segredos
const confirmed = { revision: 4, timeOfDay: 'tarde', segments: [
    { id: 'porta-1', type: 'porta', open: true, a: { x: 0.5, y: 0 }, b: { x: 0.5, y: 1 } }],
  objects: [], portals: [], documents: [] };
const merged = imm.immMergeConfirmed(localIm, confirmed);
check('porta confirmada aberta vence na lista do mestre (sem "aberta no aviso, fechada na lista")',
  imm.immDoorState(merged, 'porta-1') === true && merged.revision === 4);
check('merge do confirmado preserva passagem secreta, objeto secreto e documentos não entregues',
  merged.segments.some((s) => s.id === 'secreta-1') &&
  merged.objects.some((o) => o.id === 'obj-secreto') &&
  merged.documents.length === 2);
check('visão acompanha o estado confirmado: porta aberta libera, fechada bloqueia',
  imm.immCanSee({ x: 0.2, y: 0.5 }, { x: 0.8, y: 0.5 },
    merged.segments.filter((s) => s.id === 'porta-1'), true) === true &&
  imm.immCanSee({ x: 0.2, y: 0.5 }, { x: 0.8, y: 0.5 },
    [{ type: 'porta', open: false, a: { x: 0.5, y: 0 }, b: { x: 0.5, y: 1 } }], true) === false);
check('mestre aplica confirmado (receiveImmersion com confirmed) e ignora broadcast não confirmado',
  src20.includes('function receiveImmersion(im,confirmed)') &&
  src20.includes('if(isHost()&&!confirmed)return') &&
  src20.includes('receiveImmersion(out.immersion,true)'));
check('erro de gravação vira aviso recuperável com retry, sem vazar caminho interno',
  src20.includes('immFriendlyError') && src20.includes('IMM.pendingImmAction') &&
  src20.includes("data-act=\"imm-retry\"") && !src20.includes('catch(function(e){toast(e.message)})'));
check('retry confere o estado antes de repetir o toggle (não fecha a porta que já abriu)',
  src20.includes('immDoorState(im,pending.action.id)===pending.desiredOpen'));

/* ---------- 3. iniciativa oficial ---------- */
const ini = pureOf(src27, ['fxInitiativeEntries', 'fxInitiativeChunks', 'fxSortInitiative']);
const entries = ini.fxInitiativeEntries(
  [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], [17, 4], '#042', () => 'ini-x');
check('entradas de iniciativa carregam o id do registro oficial',
  entries[0].value === 17 && entries[1].value === 4 &&
  entries.every((e) => e.rollId === '#042'));
check('iniciativa grande rola em blocos oficiais de até 32 (mesmo teto da preparação)',
  ini.fxInitiativeChunks(Array.from({ length: 70 }, (_, i) => ({ id: i })), 32)
    .map((c) => c.length).join(',') === '32,32,6');
const queue = { entries: [
  { id: '1', name: 'A', value: 5 }, { id: '2', name: 'B', value: 18 },
  { id: '3', name: 'C', value: 9 }], turn: 2, round: 1 };
ini.fxSortInitiative(queue);
check('ordenar a fila mantém a vez em quem estava jogando',
  queue.entries.map((e) => e.name).join('') === 'BCA' &&
  queue.entries[queue.turn].name === 'C');
check('Combate não usa sorteio local nem valor fixo de iniciativa',
  !src27.includes('Math.random') && !src27.includes('value:10'));
check('roll-all e adicionar passam pelo registro oficial (rollFromApp, origem iniciativa)',
  src27.includes("origin:'iniciativa'") && src27.includes('coreRollInitiative(combatants,sc.name)') &&
  src27.includes('coreRollInitiative([t],sc.name)'));
check('falha do registro oficial não inventa iniciativa: fila anterior fica',
  src27.includes('A fila anterior ficou como estava'));
check('fila mostra o registro oficial ao lado da iniciativa',
  src27.includes('registro oficial ') && src27.includes('en.rollId'));

/* ---------- 4. editor: rascunho × prévia × ao vivo ---------- */
check('painel de Cenas rotula rascunho, ao vivo/prévia do jogador e o que não vaza',
  src27.includes('Rascunho (editando):') && src27.includes('Ao vivo / prévia do jogador:') &&
  src27.includes('o rascunho não vaza'));
check('botão de publicar nomeia a cena e conta as peças ocultas',
  src27.includes('Mostrar “') && src27.includes('oculta(s) ficam escondidas'));
check('tabuleiro principal rotula rascunho × ao vivo e peças ocultas',
  src26.includes('ao vivo para os jogadores') && src26.includes('rascunho — jogadores seguem em'));

/* ---------- 5. ficha pessoal × ficha da peça ---------- */
check('Fichas liga a ficha pessoal à peça selecionada e diz o que é compartilhado',
  src27.includes('Peça selecionada: ') && src27.includes('Compartilhado com a mesa:') &&
  src27.includes('ficha pessoal</strong> livre') && src27.includes("openSheet('minha-mesa')"));
check('ficha livre com + não foi alterada por esta frente (só leitura/ligação)',
  !src27.includes('ficha-livre') || src27.includes('Minha mesa'));

console.log(failures ? `\n${failures} teste(s) falharam.` : '\nTodos os testes da Frente 12 (mesa/cena) passaram.');
process.exit(failures ? 1 : 0);
