# Frente 13 — Gerador de token de corpo inteiro

Pedido: um gerador de token diferente, estilo "Segredo na Ilha" —
personagem de **corpo inteiro personalizável**, arte própria, só 2D,
sem tirar o token automático/foto que já existe.

## Antes

- Token era a foto importada (recorte circular, moldura, anéis prontos)
  ou um retrato sugerido do site.
- Sem foto, não havia como montar um personagem próprio: era a letra
  do nome ou um retrato genérico de outra pessoa.

## Depois

Módulo novo `src/tokens/31-gerador-corpo-inteiro.js` + CSS próprio
`src/styles/22-gerador-token.css`. Na aba **Tokens**, logo abaixo do
"Importar foto do personagem" (que continua igual), entra o cartão
**"Sem foto? Crie o personagem de corpo inteiro"**.

Arte 100% própria, desenhada por código em camadas SVG (nenhum asset
externo, nenhuma arte de terceiro), proporções de cabeça grande,
contorno forte e sombreamento simples para ler em tamanho pequeno de
token. Paleta da casa: floresta, cobre e roxo do Ryn.

### Opções (16 grupos, > 1 trilhão de combinações)

| Grupo | Opções |
|---|---|
| Tom de pele | 10 (do claro ao ébano + verde, roxo Ryn, azul, osso) + cor personalizada |
| Corpo | leve, padrão, forte |
| Cabelo | curto, espetado, longo, coque, moicano, cacheado, trança, franja reta, careca |
| Cor do cabelo | 11 + personalizada |
| Roupa | túnica, armadura, manto de mago, casaco, couro de ladino, vestido |
| Cor da roupa / detalhe | 10 / 9 + personalizada (detalhe pinta capa, calça, punhos e enfeites) |
| Cabeça | chapéu de mago, capuz, coroa, bandana, chapéu de aventureiro, chifres, orelhas de gato, orelhas de elfo |
| Capa | nenhuma, curta, longa |
| Mão direita | espada, cajado, arco, machado, adaga, varinha |
| Mão esquerda | escudo, livro, tocha |
| Óculos | redondo, escuro, tapa-olho |
| Extra | cachecol, amuleto, mochila (com alças), asinhas |
| Expressão | neutro, feliz, bravo, surpreso |
| Pose | parado, pronto pra luta, acenando (a arma acompanha a mão) |
| Fundo do token | transparente, anel de cobre, disco floresta, disco roxo Ryn, disco pergaminho |

Mais: nome, **🎲 Aleatório**, 4 modelos prontos (Guerreiro da mata,
Maga do Ryn, Ladino do porto, Ryn), prévia ao vivo grande **e** no
tamanho pequenininho do token, para conferir a silhueta antes de salvar.

### Salvar, colocar, guardar, exportar (APIs existentes)

- **Salvar nos meus tokens** — entra em `S.tokens` no mesmo formato do
  acervo (upsert por id, sem duplicar), com a receita do visual em
  `token.gerador`: o cartão do token ganha **"Editar visual"** e reabre
  o criador com tudo como estava, preservando PV e dono.
- **Colocar na cena** — usa `placePhotoToken` (Frente 12): mestre
  coloca direto na cena que está vendo (ao vivo ou rascunho nomeado),
  jogador pede entrada na cena ao vivo e a autoridade valida;
  **espectador** vê o botão desabilitado (`sessionRole()` +
  `fx13PlacePlan`). A imagem do token é PNG quadrado 512×512 com o
  corpo inteiro dentro, então o círculo do tabuleiro não corta cabeça
  nem pé.
- **Guardar na biblioteca da conta** — `POST /api/me/library` com
  `kind: 'token'` (exige login, como o resto da biblioteca); ao aplicar
  em outra mesa, o token volta com o visual editável.
- **Exportar PNG transparente** — corpo inteiro 640×819, fundo sempre
  transparente (o fundo escolhido vale para o token, não para o PNG),
  nome do arquivo a partir do nome do personagem.

## Integração no build (2 linhas, na hora de juntar as frentes)

O módulo vive no mesmo escopo dos outros (usa `S`, `ME`,
`sessionRole`, `placePhotoToken`, `accountApi`, `toast`):

1. `tools/build.mjs` → `PLUS_PARTS`: adicionar
   `'src/tokens/31-gerador-corpo-inteiro.js'` **logo antes** de
   `'src/nucleo/28-integracao.js'` (depois dele o escopo já fechou).
2. `tools/build.mjs` → `CSS_PARTS`: adicionar `'22-gerador-token.css'`
   no fim da lista.

Sem essas duas linhas o arquivo existe mas não carrega — de propósito,
para não colidir com as outras frentes mexendo em UI/build em paralelo.
`window.FrontiersTokenCreator.open()` também abre o criador de qualquer
lugar, se a UI quiser outro botão.

## Testes

`node tools/test-frente13-token.mjs` — 43 verificações, sem build e
sem servidor: catálogo e combinações, normalização (inválido cai no
padrão, cor personalizada válida entra), presença de cada camada no
SVG, toda opção de cabelo/roupa/cabeça/arma/óculos/extra/expressão/
pose/corpo/capa/fundo desenhando sem `NaN`/`undefined`, pose girando
os braços, capuz cobrindo o cabelo, exportação transparente × token
quadrado, aleatório com semente (repete e varia), presets válidos,
token no formato do acervo, payload da biblioteca abaixo do limite de
3 MB, regra de papel e contratos de integração (foto preservada: o
módulo não toca em `TOKEN_EDIT` nem no recorte).

Além da suíte, a arte foi renderizada e conferida visualmente fora do
navegador (presets, aleatórios e matriz de cabelos/chapéus/roupas) e o
fluxo foi simulado em DOM com as APIs existentes substituídas: entrada
ao lado da foto, abrir, trocar opção com prévia ao vivo, aleatório,
salvar sem duplicar, biblioteca, jogador pedindo entrada, espectador
bloqueado e "Editar visual" só no token gerado.

## Sem teste / riscos

- **Navegador real e celular**: o PNG nasce de SVG→canvas no aparelho;
  não foi medido em aparelho físico nem com a mesa na nuvem (dois
  aparelhos). A simulação de DOM não prova o canvas real.
- **Tamanho da imagem**: PNG 512×512 de cores chapadas fica bem abaixo
  do limite de 2,5 MB da peça do jogador e dos 3 MB da biblioteca, mas
  o peso exato por combinação não foi medido.
- **Token antigo editado no estúdio de foto**: o botão "••• Ajustar"
  continua abrindo o ajuste de foto; para token gerado, o caminho certo
  é "Editar visual" (salvar pelo estúdio de foto pode trocar a imagem
  se a pessoa importar uma foto — comportamento existente, não mexido).
- Combinações extremas (chapéu de mago + moicano, arco acenando) são
  permitidas de propósito, menos as que o aleatório evita; o desenho
  não quebra, mas pode ficar engraçado — decisão de quem monta.
- Sem o passo de integração no build (acima), nada aparece na tela.
