# Frente 14 — Ícones: só símbolos, nome no tooltip

Pedido literal do Cauã (13/12/2026 14:15): *"Quero que simplifique
o site, pode mudar tudo se precisar os locais e etc quero apenas
símbolos e quando você coloca o mouse em cima aparece oq é igual
ao Owlbear"*.

Navegação e ferramentas da mesa viraram **só símbolos**, sem texto
ao lado. O nome aparece num tooltip próprio, rápido, na sensação
do Owlbear. Ícones de desenho próprio, um estilo só: SVG inline,
`currentColor`, traço 1.8, `viewBox` 24×24 (`RAIL_ICONS` +
`fxIcon()` em `src/ui/18-trilho-e-paineis.js`, 43 símbolos).
Todo botão-símbolo tem `aria-label` com o nome (e descrição quando
ajuda) e alvo de toque ≥ 44px.

## Como o nome aparece

- **Mouse**: passar por cima mostra o balão em ~80ms (sem o
  `title` nativo, que demora). No trilho da direita o balão abre
  para a esquerda; na barra de baixo e nas ferramentas sobre o
  mapa, para cima; no resto, abaixo se couber. Sempre preso
  dentro da tela, `pointer-events: none` (nunca bloqueia toque).
- **Teclado**: focar o símbolo (`:focus-visible`) mostra o balão
  na hora; sair do foco ou apertar Esc esconde. Foco programático
  ao abrir gaveta no celular **não** pisca o balão.
- **Celular**: toque normal **age na hora** (um toque só, como
  antes) e o nome aparece junto por ~1,4s, sem bloquear. Toque
  longo (450ms) só mostra o nome e segura o clique daquela vez,
  para ler antes de agir; o menu do sistema não abre nos símbolos.
- O balão é um só, reaproveitado (`#fx-tip`, `role="tooltip"`,
  ligado por `aria-describedby`), some ao rolar e respeita
  `prefers-reduced-motion`.

## O que mudou de layout

- **Trilho principal** (PC): estreitou de 68px para 58px, 5
  símbolos de 48px, sem rótulo. A gaveta passou a parar em
  `right:66px`. O selo "oculto" da cortina virou olho cortado;
  o selo dos dados continua numérico (pendências/último total).
- **Celular**: mesma barra inferior de 5 símbolos (50px de
  altura, sem rolar de lado, safe-area preservada).
- **Hub Mais**: de lista de cartões com título+descrição para
  grade de símbolos de 56px agrupada (Mestre · Mesa · Meu
  personagem · Configurações · Avançado). A cortina é o primeiro
  símbolo do mestre, maior (72px) e aceso quando o tabuleiro
  está oculto. Sob a cortina, o jogador segue vendo só
  Ficha · Dados · Caderno · Ajuda (sigilo intacto).
- **Cabeçalho da mesa**: uma linha só — nome da mesa, papel e
  código (informação, fica) e 3–4 símbolos à direita
  (convite/salvar/sair/ajuda). Sem botões de texto.
- **Ferramentas do tabuleiro**: saíram da fileira embaixo do mapa
  e flutuam sobre ele, no canto superior esquerdo, numa pílula
  de vidro (zoom +/enquadrar/−, novo token e névoa do mestre).
  Nome da cena e estado (ao vivo/rascunho/peças ocultas) viraram
  uma legenda pequena no canto inferior esquerdo do mapa.
- **Peça selecionada**: −1/+1 PV numéricos e símbolos para
  reivindicar, ocultar/revelar, apagar e fechar.
- **Gavetas**: voltar (seta) e fechar (× desenhado) são símbolos;
  o título da gaveta fica, dizendo onde você está (como painel).
  Na gaveta Mapa e grids, cortina, linhas do grid, ferramentas
  (mover/régua/área/pin), formas da área, limpar, travar e
  retirar peça são símbolos com tooltip.
- **Ajuda `?`**: lista os 5 destinos com o símbolo de cada um e
  explica o toque longo.

Fronteira consciente: botões **de conteúdo/formulário** dentro
das gavetas (Salvar do editor de bloco, Adicionar à ficha, Rolar
da bandeja — que é de outra frente) e títulos de painel/grupo
continuam com texto, porque são a ação/leitura daquela tela, não
navegação. Se o Cauã quiser, a próxima passada pode simbolizar
também esses.

## Mapa de ícones (símbolo → nome → onde)

| Símbolo | Nome (tooltip) | Onde |
|---|---|---|
| mapa dobrado | Mapa | trilho |
| folha com linhas | Ficha | trilho; hub sob cortina |
| dado de 5 pontos | Dados | trilho; hub sob cortina |
| balão de conversa | Chat | trilho |
| três pontos | Mais | trilho |
| olho cortado / olho | Ocultar / Mostrar tabuleiro | hub Mestre (1º, maior); gaveta Mapa e grids; selo do Mais |
| camadas | Cenas / Cena ao vivo | hub Mestre/Mesa |
| grade | Mapa e grids; Linhas do grid | hub Mestre; gaveta Mapa e grids |
| espadas cruzadas | Combate | hub Mesa |
| folha com linhas | Fichas das peças | hub Mesa |
| quadro com montanha | Quadro, missões e campanha | hub Mesa |
| duas pessoas | Sessão e presença | hub Mesa |
| pessoa | Tokens | hub Meu personagem |
| varinha com faíscas | Magias e habilidades | hub Meu personagem |
| caderno | Caderno | hub Meu personagem; sob cortina |
| raio | Macros de dados | hub Meu personagem |
| sol | Imersão | hub Configurações |
| tomada | Plugins | hub Configurações |
| paleta | Aparência | hub Configurações |
| pessoa em círculo | Conta e minhas mesas | hub Configurações |
| interrogação em círculo | Ajuda rápida; Ajuda desta janela | hub; cabeçalho; gaveta |
| frasco | Testes de aceitação | hub Avançado |
| elo de corrente | Copiar link de convite | cabeçalho (mestre) |
| disquete | Salvar | cabeçalho |
| porta com seta | Sair da mesa | cabeçalho |
| + / − | Aumentar / Diminuir zoom | ferramentas sobre o mapa |
| cantos de enquadrar | Enquadrar | ferramentas sobre o mapa |
| pessoa com + | Novo token | ferramentas (mestre) |
| nuvem | Névoa | ferramentas (mestre, aceso = ligada) |
| −1 / +1 | Tirar 1 PV / Curar 1 PV | peça selecionada |
| seta para cima em bandeja | É meu personagem | peça selecionada (jogador) |
| olho cortado / olho | Ocultar / Revelar peça | peça selecionada (mestre) |
| lixeira | Apagar token; Retirar do mapa | peça selecionada; lista de peças |
| × desenhado | Fechar (gaveta/peça/ajuda/documento) | gavetas e painéis |
| seta para a esquerda | Voltar para Mais | cabeçalho da gaveta secundária |
| setas de mover | Mover tokens | gaveta Mapa e grids |
| régua inclinada | Régua | gaveta Mapa e grids (plugin) |
| círculos concêntricos | Área de efeito | gaveta Mapa e grids (plugin) |
| pin de mapa | Nota adesiva | gaveta Mapa e grids (plugin, mestre) |
| círculo / cone / linha | Área em círculo/cone/linha | gaveta Mapa e grids |
| × em círculo | Limpar área | gaveta Mapa e grids |
| cadeado / cadeado aberto | Travar / Destravar peça | lista de peças da gaveta |
| ••• | Editar bloco / Opções do bloco | ficha e widgets |
| ▸ / ▾, × | Expandir/Recolher painel; Tirar da minha tela | widgets sobre o mapa |

## Arquivos

- `src/ui/18-trilho-e-paineis.js` — mapa de ícones (`RAIL_ICONS`),
  `fxIcon`/`fxTipAttrs`, trilho sem rótulo, motor do tooltip,
  hub de símbolos, ajuda com símbolos.
- `src/styles/23-icones.css` (nova, última da cascata, registrada
  em `tools/build.mjs`) — botão-símbolo, balão, trilho estreito,
  hub em grade, cabeçalho enxuto, ferramentas flutuantes.
- `src/nucleo/26-tabuleiro.js` — cabeçalho, ferramentas sobre o
  mapa, legenda da cena, peça selecionada, nav interna do núcleo.
- `src/ui/11-folha-lateral.js` — voltar/fechar da gaveta.
- `src/grids/12-mapa-do-mestre-e-grids.js` — ferramentas da
  gaveta Mapa e grids.
- `src/magias/32-magias-e-habilidades.js` — entrada de magias no
  hub no mesmo padrão. `src/facilidade/22-facilidade-cobalto.js`
  — `?` da gaveta. `src/ficha/06-minha-mesa-e-trackers.js` e
  `src/imersao/20-graficos-e-imersao.js` — tooltip nos símbolos
  que já existiam (•••, widgets, fechar documento).
- Não tocados: `src/dados/` e o CSS da bandeja (frente paralela
  de rolagem), `package.json`, nada de push/upload.

## Testes

- Novo: `tools/test-frente14-icones.mjs` — **33 verificações**:
  executa `renderDock`/`tabMaisHub`/`coreBoardHtml` e o motor do
  tooltip com stubs (mouse rápido à esquerda do trilho, foco de
  teclado, toque normal sem segurar a ação, toque longo segurando
  uma vez), confere texto visível zero nos botões, aria-label em
  todos, referências de ícone íntegras, alvos ≥44px e o dist.
- Ajustados com justificativa no código (texto visível →
  tooltip/aria): `tools/test-frente13-interface.mjs` (rótulos do
  trilho, selo da cortina, voltar da gaveta, hub em grade) e
  `tools/test-frente14-limpeza.mjs` (rótulos do trilho).
- Preservado e conferido: ficha com `+`, sigilo sob a cortina,
  chat a um toque, convite, cortina (hub + gaveta), magias no
  hub, token de corpo inteiro (entrada Tokens intacta), mapa
  importado + grid, ocultar tabuleiro inteiro. Preparação não
  voltou.

## Limites honestos

- Sem navegador nem celular real nesta frente: provado por
  execução das funções com stubs, contratos no código e CSS —
  não por olho em 360/390px nem toque físico. O primeiro uso do
  Cauã confirma se os símbolos se adivinham e se o balão cai no
  lugar certo no aparelho dele.
- Símbolo sem texto cobra aprendizado: o tooltip/toque longo é a
  rede de segurança, e a ajuda `?` mostra o mapa dos 5 destinos.
- As ferramentas flutuantes cobrem o canto superior esquerdo do
  mapa (como no Owlbear); token ali embaixo se alcança com
  zoom/pan ou pela lista de peças.
