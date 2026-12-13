/* Testes puros de ficha/magias/imagem pronta — sem DOM.
   (Testes do gerador desenhado removidos: Cauã desistiu dele em 13/12/2026;
   ficou só colocar imagem pronta. Ícones seguem em test-assets.)
   Carrega public/js/ficha.js num sandbox vm (só a lógica pura roda sem document). */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const aqui = dirname(fileURLToPath(import.meta.url));
const fonte = readFileSync(join(aqui, '..', 'public', 'js', 'ficha.js'), 'utf8');
const sandbox = { module: { exports: {} }, console };
vm.runInNewContext(fonte, sandbox, { filename: 'ficha.js' });
const L = sandbox.module.exports;
assert.ok(L && L.normalizarFicha, 'lógica pura exportada via module.exports');

let passaram = 0;
const igual = (a, b, msg) => assert.equal(JSON.stringify(a), JSON.stringify(b), msg); // objetos vêm de outro realm (vm)
const teste = (nome, fn) => { fn(); passaram++; console.log('ok -', nome); };

teste('validar bloco: tipos válidos e inválidos', () => {
  assert.equal(L.validarBloco(L.criarBloco('barra')).ok, true);
  assert.equal(L.validarBloco(L.criarBloco('atributo', { dado: 'd6' })).ok, true);
  assert.equal(L.validarBloco({ tipo: 'atributo', nome: 'X', dado: 'd7', bonus: 0 }).ok, false);
  assert.equal(L.validarBloco({ tipo: 'barra', nome: '', max: 0, valor: 1 }).ok, false);
  assert.equal(L.validarBloco({ tipo: 'magia', nome: 'Bola', custo: -1 }).ok, false);
  assert.equal(L.validarBloco({ tipo: 'magia', nome: 'Bola', custo: 2, roll: { dice: 'abc' } }).ok, false);
  assert.equal(L.validarBloco({ tipo: 'desconhecido' }).ok, false);
  assert.equal(L.validarBloco(null).ok, false);
});

teste('normalizar ficha: clamp da barra, ids, magia órfã perde recurso', () => {
  const f = L.normalizarFicha({ nome: 'Teste', blocos: [
    { id: 'b1', tipo: 'barra', nome: 'Vida', valor: 99, max: 10, cor: 'vermelho' },
    { id: 'm1', tipo: 'magia', nome: 'Cura', custo: 2, resourceBlockId: 'sumiu' },
    { tipo: 'lixo' },
  ] }, 'membro-1');
  assert.equal(f.id, 'membro-1');
  assert.equal(f.blocos.length, 2);
  assert.equal(f.blocos[0].valor, 10);
  assert.match(f.blocos[0].cor, /^#[0-9a-f]{6}$/i);
  assert.equal(f.blocos[1].resourceBlockId, null);
});

teste('modelos: branco principal vazio, genéricos simples sem sistema oficial', () => {
  const modelos = L.modelos();
  assert.equal(modelos[0].id, 'branco');
  igual(modelos[0].blocos(), []);
  const simples = modelos.find((m) => m.id === 'personagem').blocos();
  assert.ok(simples.some((b) => b.tipo === 'barra' && b.nome === 'Vida'));
  const hab = simples.find((b) => b.tipo === 'magia');
  assert.ok(hab && simples.some((b) => b.id === hab.resourceBlockId), 'habilidade ligada à energia');
  assert.ok(modelos.find((m) => m.id === 'criatura').blocos().length >= 4);
  const ids = new Set(simples.map((b) => b.id));
  assert.equal(ids.size, simples.length, 'ids únicos');
});

teste('serializar/desserializar: roundtrip e lixo vira ficha em branco', () => {
  const original = L.normalizarFicha({ nome: 'Ryn', blocos: [L.criarBloco('contador', { nome: 'Moedas', valor: 7 })] }, 'eu');
  const volta = L.desserializarFicha(L.serializarFicha(original), 'eu');
  assert.equal(volta.nome, 'Ryn');
  assert.equal(volta.blocos[0].valor, 7);
  igual(L.desserializarFicha('{quebrado', 'eu').blocos, []);
});

teste('mover bloco (arrastar/setas) não muta a lista original', () => {
  const lista = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  igual(L.moverBloco(lista, 0, 2).map((b) => b.id), ['b', 'c', 'a']);
  igual(L.moverBloco(lista, 2, 0).map((b) => b.id), ['c', 'a', 'b']);
  igual(lista.map((b) => b.id), ['a', 'b', 'c']);
  igual(L.moverBloco(lista, 9, 0).map((b) => b.id), ['a', 'b', 'c']);
});

teste('magia: saldo, falta, sem recurso, custo zero e gasto sem mutar', () => {
  const energia = L.criarBloco('barra', { nome: 'Energia', valor: 3, max: 5 });
  const ficha = L.normalizarFicha({ blocos: [energia] }, 'eu');
  const magia = L.criarBloco('magia', { nome: 'Raio', custo: 2, resourceBlockId: energia.id });
  assert.equal(L.podeUsarMagia(ficha, magia).ok, true);
  const cara = { ...magia, custo: 9 };
  const checagem = L.podeUsarMagia(ficha, cara);
  assert.equal(checagem.ok, false);
  assert.equal(checagem.falta, 6);
  assert.match(checagem.motivo, /Saldo insuficiente/);
  assert.equal(L.podeUsarMagia(ficha, { ...magia, resourceBlockId: null }).ok, false);
  assert.equal(L.podeUsarMagia(ficha, { ...magia, custo: 0, resourceBlockId: null }).ok, true);
  const gasto = L.gastarRecurso(ficha, magia);
  assert.equal(gasto.ok, true);
  assert.equal(gasto.ficha.blocos[0].valor, 1);
  assert.equal(ficha.blocos[0].valor, 3, 'original intacta');
  assert.equal(L.gastarRecurso(ficha, cara).ok, false);
});

teste('escapar HTML de texto do usuário', () => {
  assert.equal(L.esc('<script>"x"</script>'), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
});

teste('contrato do servidor: blocks/value espelhados e débito mesclado', () => {
  const energia = L.criarBloco('barra', { nome: 'Energia', valor: 5, max: 5 });
  const payload = L.fichaParaServidor({ blocos: [energia] });
  assert.equal(payload.blocks[0].value, 5, 'servidor lê blocks[].value p/ validar/debitar');
  payload.blocks[0].value = 3; // spell.use debitou no servidor
  const relida = L.normalizarFicha(payload, 'eu');
  assert.equal(relida.blocos[0].valor, 3, 'valor debitado vence o blocos/valor velho');
  const soEN = L.normalizarFicha({ blocks: [{ id: 'x', type: 'bar', name: 'HP', value: 4, maximum: 9 }] }, 'eu');
  assert.equal(soEN.blocos[0].tipo, 'barra');
  assert.equal(soEN.blocos[0].valor, 4);
});

teste('contrato do servidor: rolagem oficial dice/mode/advantage', () => {
  igual(L.converterRolagem('1d20', 3, 'vantagem', 'Força'),
    { dice: [{ count: 1, sides: 20 }], modifier: 3, mode: 'publica', label: 'Força', advantage: 'vantagem' });
  igual(L.converterRolagem('2d6', 0, 'normal', 'Raio').dice, [{ count: 2, sides: 6 }]);
  assert.equal(L.converterRolagem('2d6', 0, 'normal', 'Raio').advantage, undefined);
  assert.equal(L.converterRolagem('abc', 0, 'normal', 'X'), null);
});

teste('minha imagem: validação de tipo e tamanho com aviso claro', () => {
  assert.equal(L.validarArquivoImagem({ type: 'image/png', size: 1000 }).ok, true);
  assert.equal(L.validarArquivoImagem({ type: 'image/jpeg', size: 1000 }).ok, true);
  assert.equal(L.validarArquivoImagem({ type: 'image/webp', size: 1000 }).ok, true);
  assert.equal(L.validarArquivoImagem({ type: 'image/gif', size: 1000 }).ok, false);
  assert.equal(L.validarArquivoImagem({ type: 'application/pdf', size: 1000 }).ok, false);
  const grande = L.validarArquivoImagem({ type: 'image/png', size: L.LIMITE_IMAGEM_BYTES + 1 });
  assert.equal(grande.ok, false);
  assert.match(grande.motivo, /12 MB/);
  assert.equal(L.validarArquivoImagem(null).ok, false);
});

teste('minha imagem: recorte cover + zoom + posição, ajuste normalizado', () => {
  igual(L.normalizarAjusteImagem({ zoom: 99, x: -999, y: 'lixo' }), { zoom: 3, x: -100, y: 0 });
  const quadrada = L.calcularRecorteImagem(800, 800, null, 512);
  igual([quadrada.x, quadrada.y, quadrada.w, quadrada.h], [0, 0, 512, 512]);
  const larga = L.calcularRecorteImagem(1600, 800, null, 512); // cover: altura manda
  assert.equal(larga.h, 512); assert.equal(larga.w, 1024); assert.equal(larga.x, -256);
  const zoom = L.calcularRecorteImagem(800, 800, { zoom: 2, x: 100, y: -100 }, 512);
  assert.equal(zoom.w, 1024);
  assert.equal(zoom.x, -256 + 256); assert.equal(zoom.y, -256 - 256);
  const retrato = L.normalizarFicha({ retrato: { tipo: 'imagem', imagem: 'data:image/webp;base64,AA',
    origem: 'data:image/png;base64,BB', ajuste: { zoom: 1.5, x: 10, y: -5 } } }, 'eu');
  assert.equal(retrato.retrato.tipo, 'imagem');
  igual(retrato.retrato.ajuste, { zoom: 1.5, x: 10, y: -5 });
  assert.ok(retrato.retrato.origem.startsWith('data:image/png'));
  const gigante = L.normalizarFicha({ retrato: { tipo: 'imagem', imagem: 'x'.repeat(900001) } }, 'eu');
  assert.equal(gigante.retrato.imagem, '');
});

teste('retrato antigo do gerador desenhado não quebra a ficha', () => {
  const comImagem = L.normalizarFicha({ nome: 'Antigo', retrato: { tipo: 'gerador',
    imagem: 'data:image/svg+xml;charset=utf-8,%3Csvg%3E', config: { cabelo: 'longo' } } }, 'eu');
  assert.equal(comImagem.retrato.tipo, 'imagem', 'imagem já exportada é mantida');
  assert.ok(comImagem.retrato.imagem.startsWith('data:image/svg'));
  assert.equal(comImagem.retrato.config, undefined, 'config desenhada descartada');
  const semImagem = L.normalizarFicha({ retrato: { tipo: 'gerador', config: { pele: 'p2' } } }, 'eu');
  assert.equal(semImagem.retrato.tipo, 'nenhum', 'sem imagem vira placeholder');
  assert.equal(semImagem.retrato.imagem, '');
});

console.log('\n' + passaram + ' testes passaram.');
