# Frente 14 — Limpeza: fora Preparação do Mestre, editor e trilho antigo

Pedido do Cauã testando no celular (print de 13/12/2026): o painel
**PREPARAÇÃO DO MESTRE** (editor de cenário, atlas, gerar
masmorra/taverna/floresta/vila/caverna, novo cenário/duplicar) e o
trilho lateral antigo com ~13 botões (Dados, Minha mesa, Imersão,
Tokens, Grids, Ocultar, Preparar, Combate, Fichas, Cenas, Chat,
Caderno, Plugins). Resposta dele: *"Vou querer tirar isso aqui olhe,
tudo sobre isso quero tirar."*

Versão: **14.0.0** (`package.json`).

## Causa raiz do trilho antigo na tela dele

O código da Frente 13 já tinha navegação única
Mapa·Ficha·Dados·Chat·Mais — o trilho de 13 botões **não existe
mais no código**. Ele sobreviveu no celular por cache:

1. `server/server.mjs` servia JS/CSS com
   `Cache-Control: public, max-age=86400` (24h) em URLs **sem
   versão** (`/js/frontiers-plus.js`). Depois de um deploy, o
   navegador podia usar o bundle velho por até 24h sem nem
   revalidar. O `index.html` era `no-cache`, mas apontava para o
   mesmo JS de sempre.
2. O service worker era *network-first*, mas `fetch(e.request)`
   respeita o cache HTTP: com o `max-age` ainda válido, ele
   recebia o JS velho do cache HTTP e ainda gravava essa cópia no
   cache do SW. A casca (`addAll`) tinha o mesmo problema.
3. O registro do SW era adiado (`idle(..., 5000)`), sem
   `registration.update()` e sem recarregar quando o controlador
   trocava — mesmo com SW novo, a aba aberta seguia com o código
   velho até fechar e reabrir (e o cache HTTP segurava de novo).

Correção (as três camadas):

- **Build** (`tools/build.mjs`): cache busting por hash de
  conteúdo. `index.html` e `sw.js` apontam para
  `/css/frontiers.css?v=<hash>`, `/js/frontiers-plus.js?v=<hash>` e
  `/js/modal-e-rascunhos.js?v=<hash>`; o nome do cache do SW é
  `frontiers-v14-<hash do build>`. Mudou o arquivo, mudou a URL.
- **Servidor** (`server/server.mjs`): URL com `?v=<hash>` é
  `public, max-age=31536000, immutable`; JS/CSS/HTML **sem versão**
  revalidam sempre (`no-cache` + ETag); `sw.js` e `index.html`
  seguem `no-cache`.
- **Service worker** (`src/pwa/sw.js`): instala buscando a casca
  com `cache: 'reload'` (ignora cache HTTP), `skipWaiting()`,
  apaga todos os caches antigos no `activate`, `clients.claim()`;
  navegação/casca sem versão busca com `cache: 'no-cache'`.
  API nunca é cacheada.
- **Cliente** (`src/facilidade/22-facilidade-cobalto.js`): registra
  o SW na hora, chama `reg.update()` e recarrega **uma única vez**
  no `controllerchange` (nunca na primeira instalação, nunca em
  loop).

## O que saiu

- **Preparação do Mestre inteira** (`src/preparacao/` apagado):
  editor de mapas da preparação, atlas aninhado, biblioteca da
  conta (UI + API `/api/me/library` + aplicar em outra mesa),
  encontros com spawn, ferramentas de cena (chefe/fases, relógios,
  rumores, tarô, gerador de nomes e tabelas da preparação),
  caderno do mestre por trecho, cadeado com senha (UI + API
  `/locks`), importação Universal VTT (só vivia ali) e a visão do
  jogador "Ferramentas da cena". O botão "Guardar na biblioteca da
  conta" do gerador de token também saiu — sem a biblioteca, ele
  seria um botão morto (o token continua salvando nos meus tokens,
  colocando na cena e exportando PNG).
- **Editor de cenário/mapa** (o "Criar o cenário no próprio VTT"
  do print): `tabCenario`, pintar terreno, carimbos/objetos
  pintados, paredes/portas do editor, gerar pronto
  (masmorra/taverna/floresta/vila/caverna), novo cenário/duplicar,
  publicar cena do editor, código de cenário copiar/colar,
  inspetor de grade e calibração do editor, movimento/régua/área
  do tabuleiro editável (`bindBoard`/`drawScenario`/`BOARD`).
- **Narrativa dirigida/palco**: cartões, publicar no palco, TV do
  grupo, elenco, relógios de cartão (`fx-stage-live` e CSS).
- CSS órfão: `14-preparacao.css` apagado; regras `fx-prep-*`,
  `fx-stamp-*`, `fx-gen-*`, `fx-boardwrap`, `fx-live-*`,
  `fx-tools`, `fx-swatches`, `fx-tokenprev` removidas das camadas
  01/02/04/07. (CSS de dados não foi tocado — outra frente.)
- Textos da página inicial que vendiam a preparação (cartão de
  recurso, FAQ, changelog da Frente 6) e entradas do hub **Mais**
  (mestre e jogador). Aba antiga pedida por link/estado
  (`preparacao`/`cenario`) cai em **Mapa e grids**, nunca em tela
  vazia.

Arquivos renomeados para não mentir o conteúdo:
`08-editor-e-movimentacao.js` → `08-tokens-no-mapa.js`,
`09-narrativa-dirigida.js` → `mesa/09-tabuleiro-compartilhado.js`
(só peças/pausa/trava compartilhadas),
`16-objetos-e-terreno.js` → `16-mapa-importado.js` (só
`refreshBoard` do mapa importado),
`17-gerador-de-cenario.js` → `17-ambiente-e-sons.js` (clima, luz,
SoundPad, reações, temporizadores — ambiente fica).

## O que fica (conferido no build e nos testes)

Mapa importado pelo mestre com grid customizável, ocultar/mostrar
o tabuleiro inteiro (cortina), tokens de foto, gerador de token de
corpo inteiro, ficha livre com +, um sistema de dados só, chat,
magias/habilidades, imersão 2D (paredes/portas/documentos sobre o
mapa importado), contas, mesas livres e públicas, sigilo por
destinatário, convite, plugins liga/desliga (inclusive tabelas e
relógios **dos plugins**, que não eram da preparação), caderno
pessoal com compartilhamento por trecho.

## Campanhas antigas

Dados de preparação/editor/narrativa/biblioteca em campanha antiga
**não quebram nada** e não ressuscitam:

- Cliente (`src/mesa/01-cortina-do-tabuleiro.js` e importação de
  camada em `src/ui/18-trilho-e-paineis.js`): as chaves `prep`,
  `sceneToolsPublic`, `sharedNotebook`, `scenarios`,
  `activeScenarioId`, `narrative` e `library` são descartadas na
  carga, uma vez, sem tocar mapa, tokens, ficha, notas, dados nem
  cortina.
- Servidor (`server/server.mjs`): `sanitizeIncomingState` descarta
  as mesmas chaves ao salvar (cliente antigo não reintroduz) e
  `stateFor` nunca entrega essas chaves a jogador/espectador, nem
  de estado gravado antes da limpeza.
- `db.libraries` e `room.locks` antigos continuam no banco,
  ignorados (nada é apagado à força no servidor; os endpoints
  respondem 404).

## Peso antes/depois (build local, `tools/measure-open.mjs`)

| | Antes (v13) | Depois (v14) | Diferença |
|---|---|---|---|
| `dist/js/frontiers-plus.js` | 802.874 B | 626.159 B | **−176.715 B (−22,0%)** |
| `dist/css/frontiers.css` | 139.988 B | 132.625 B | −7.363 B (−5,3%) |
| Abertura total (index+css+js) | 950.318 B | 766.279 B | **−184.039 B (−19,4%)** |
| Abertura gzip | 268.379 B | 218.541 B | **−49.838 B (−18,6%)** |
| `dist/` inteiro | 4.436.300 B | 4.245.647 B | −190.653 B |

(Números do build desta frente; a frente de dados estava editando
em paralelo, então o JS final pode variar alguns KB.)

## Testes

- Novo: `tools/test-frente14-limpeza.mjs` (`npm run test:limpeza`)
  — regressão provando que os textos/botões removidos ("Preparação
  do mestre", "Criar o cenário", "Gerar pronto", trilho antigo,
  `data-tab="preparacao"`, biblioteca, palco etc.) **não existem no
  dist servido**; navegação única executando `renderDock`;
  cache busting/SW; servidor com estado antigo (migração, sigilo,
  endpoints 404, headers de cache). **51 verificações, tudo
  passou.**
- Removido: `tools/test-preparacao.mjs` (testava a funcionalidade
  apagada; a parte de sigilo/migração virou o teste da Frente 14).
- Ajustados com justificativa no código: interface F13 (hub sem
  preparação), ferramentas/magias F13 (probes do editor viraram
  prova de ausência), token F13 (biblioteca fora), performance
  (URLs versionadas + SW v14), acabamento/inicial (SW v14),
  `test.mjs` (referências com `?v=`), mesa F12 (arquivo renomeado).
- Rodadas e verdes: `test`, `test:server`, `test:accounts`,
  `test:facilidade`, `test:nucleo`, `test:inicial`, `test:mesas`,
  `test:acabamento`, `test:performance`, `test:immersion`,
  `test:limpeza` e os `test-frente12/13-*` — exceto
  `test-frente12-interface.mjs`, com 1 falha em "botão da bandeja
  mostra a fórmula" (área de dados, em edição paralela por outro
  especialista; não tocada por esta frente).
- Sem teste: aparelho real do Cauã recebendo a atualização (o
  caminho de cache foi provado por headers/SW/teste, mas a troca
  no celular dele só se confirma após publicar e ele abrir).

## Riscos / limites honestos

- Quem tinha atlas/encontros/caderno secreto só na preparação
  perde o acesso a esses dados (pedido explícito de remoção); o
  servidor não apaga `db.libraries`/`room.locks`, mas o estado da
  mesa é limpo no próximo salvamento.
- A primeira abertura após publicar ainda pode vir do cache velho
  uma última vez (o SW antigo precisa buscar o `sw.js` novo, que é
  `no-cache`); a partir daí a atualização é forçada. Se o celular
  estiver com a aba aberta durante o deploy, ela recarrega uma vez
  sozinha ao trocar o controlador.
- `dist/css/*.css` individuais continuam sendo copiados (links
  diretos/testes); a abertura usa só o pacote versionado.

## Símbolos e tooltip (mesma frente, pedido seguinte)

Logo depois da limpeza, o Cauã pediu simplificar de vez: *"quero
apenas símbolos e quando você coloca o mouse em cima aparece oq é
igual ao Owlbear"*. Navegação principal, hub Mais, cabeçalho da
mesa, ferramentas sobre o mapa e gavetas viraram só ícones com
tooltip próprio (mouse rápido, foco de teclado, toque normal age
e toque longo só mostra o nome). Mapa de ícones, layout, testes
e limites em `docs/FRENTE-14-ICONES.md`.
