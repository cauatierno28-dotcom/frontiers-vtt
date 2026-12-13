# Pesquisa de design — Frente 11

Pesquisa e registro, sem alteração de código. Objetivo: traduzir
"nível visual/UX de Cobalto e Dark Age" em padrões aplicáveis ao
Frontiers VTT — mesas livres sem sistema e públicas, simplicidade
elevada, grátis, tela limpa — sem copiar arte nem código de terceiros.
Estudam-se padrões, não superfícies.

Base interna: `docs/ARQUITETURA.md`, `docs/FRENTE-10-ACABAMENTO.md` e
`lista-geral-nivel-cobalto-dark-age.md` (Frente 10, 13/12/2026).
Base externa: páginas públicas de Dark Age, Owlbear Rodeo, Alchemy,
Roll20 e referências de acessibilidade/onboarding (fontes no fim).
Honestidade de fonte: a busca pública não retornou material
verificável do Cobalto; o que se usa dele aqui é só o que os docs do
projeto já registram (gavetas, ajuda em cada janela, temas por pessoa,
macros, ficha arrastável, abrir em segundos no celular). Nada além
disso é atribuído ao Cobalto.

## 1. Síntese: o que "nível profissional" significa num VTT

VTT profissional não é o que tem mais recurso visível; é o que esconde
o recurso certo até o momento do uso. Os padrões que se repetem nas
referências:

1. **O mapa/cena é o produto; a interface é moldura.** Owlbear vende
   "mapa e tokens, e só" — toolbar fina, bandeja de dados que some.
   Alchemy inverte: a cena cinematográfica preenche a tela e as
   ferramentas orbitam. Dark Age vende imersão (mapa 2.5D/3D, luz,
   clima, handouts que folheiam). Nos três, em repouso a tela é
   ~90% mundo e ~10% chrome. Painel permanente grande é assinatura
   de protótipo.
2. **Menos menus, mais sugestão contextual.** A pesquisa de redesign
   do Roll20 resume: mostrar só o que a intenção do momento pede,
   menos passos para a mesma ação, e visões diferentes para mestre e
   jogador (o jogador não deve ver a oficina do mestre). Isso valida
   duas decisões já tomadas no Frontiers: trilho único e preparação
   do mestre secreta/filtrada.
3. **Revelação progressiva com no máximo 2 níveis.** Essencial
   visível; avançado a um toque; especialista a dois. Terceiro nível
   vira caça ao tesouro. Onboarding bom não é tour inicial: é estado
   vazio que ensina, dica no momento do uso e demonstração jogável
   (o Frontiers já tem a demo "A casa das bombas" — é o ativo de
   onboarding mais forte do projeto).
4. **Diversão é requisito de interação, não enfeite.** O blog do
   Owlbear documenta redesenhar dados porque a versão "correta"
   tinha removido a graça: arrastar para relançar, dado que treme
   enquanto segura o botão, som que reage à superfície. Microinteração
   boa comunica estado (pronto, rolando, travado) e dá prazer físico.
5. **Consistência é o acabamento.** Um material, uma escala de
   espaçamento, três raios, três sombras, um foco, um jeito de
   fechar gaveta. O olho lê repetição sistemática como "produto" e
   variação aleatória como "protótipo", mesmo sem saber dizer por quê.
6. **Grátis e sem cadastro é design, não só preço.** Dark Age e
   Owlbear colocam "grátis/sem cadastro/link e entra" na primeira
   dobra. Cada campo antes da primeira rolagem é atrito mensurável:
   a métrica é tempo do clique no link até mover o primeiro token.

## 2. Estado atual do Frontiers (ponto de partida)

A Frente 10 já estabeleceu direção própria — floresta profunda, cobre
quente, roxo do Ryn como joia — com vidro escuro, bordas de luz,
sombras fundas, herói vitrine, mesa-palco, microanimações e movimento
reduzido. Isso é identidade; a Frente 11 não deve trocá-la, e sim
**sistematizá-la**. Evidências do que ainda denuncia protótipo, medidas
nos estilos atuais (`src/styles/00` a `18`, 19 camadas):

- Dezenas de cores literais fora dos tokens `--f10-*` (ex.: `#fff`
  32×, `#f2ead8` 18×, `#e8b64c` 15×, `#e5484d` 14×): cada camada
  inventou seu tom de pergaminho/dourado/vermelho.
- Pelo menos 15 valores distintos de `border-radius` (6–26 px além
  de cápsula/círculo): raio é vocabulário, hoje é ruído.
- Tipografia dividida: Cinzel (display) em 23 declarações e pelo
  menos 6 pilhas de sans diferentes; sem escala tipográfica única.
- A própria Frente 10 registra o limite: visual provado por teste,
  não por olho; falta arte sob medida por tela, microinterações mais
  ricas, tipografia hospedada e uso real com amigos.

Invariantes que o design nunca pode quebrar (de `ARQUITETURA.md`):
um sistema de dados só com face de cima = resultado; cortina sem
vazamento; ficha única atravessando cenas; salvamento automático +
Salvar com horário; tela limpa com trilho único; preparação do
mestre nunca viaja para jogador/espectador. Toda proposta abaixo é
compatível com eles — e várias servem para torná-los *visíveis*
(ex.: estado "salvo às 21:43" legível é design, não só função).

## 3. Padrões por área, com aplicação no Frontiers

### 3.1 Hierarquia visual

Padrão profissional: três planos nítidos — **palco** (mapa/cena),
**instrumentos** (trilho, gaveta, bandeja) e **momento** (turno
atual, rolagem, ping, dano). Só um elemento por tela pode ser o
"mais importante"; o resto recua em contraste, tamanho ou presença.

- Em repouso, chrome ocupa ≤12% da área no PC e ≤18% no celular;
  o resto é mapa. Medir por screenshot, não por sensação.
- Um único botão primário (cobre cheio) por tela/gaveta. Se dois
  competem, um está errado. Secundário = vidro com borda; terciário
  = texto. Destrutivo nunca é primário nem vizinho do primário.
- Título de gaveta/painel: mesmo tamanho, peso e posição sempre;
  subtítulo explica em uma linha o que aquilo faz (herança Cobalto:
  ajuda em cada janela — mas como linha fixa, não texto longo).
- Informação de momento (é seu turno, rolagem nova, jogador entrou)
  ganha o roxo do Ryn; cobre é ação/estrutura; verde é mundo/estado
  bom; vermelho só erro/perigo. Cor com papel fixo vira linguagem.

### 3.2 Tipografia

Padrão: uma fonte display com personalidade para títulos curtos +
uma sans de leitura para interface + números tabulares onde há
contagem (vida, iniciativa, dados). Fantasy demais na UI cansa e
parece amador; fantasy zero perde identidade. O equilíbrio dos VTTs
bons: display só em logo, títulos de cena/seção e números de dado.

- Escala única (ex.: 12/13/14/16/20/24/32/44), sem tamanhos avulsos.
  Corpo mínimo 14 px no PC, 15–16 px no celular; legenda 12 px só
  para metadado, nunca para ação.
- Cinzel fica para display; hospedar a fonte (Frente 10 já aponta)
  com `font-display: swap` e subset latino — nunca bloquear a
  primeira pintura por tipografia.
- Altura de linha 1.45–1.6 em texto corrido (chat, caderno, ajuda);
  1.15–1.25 em títulos. Largura de leitura ≤72 caracteres.
- Números que mudam (PV, iniciativa, contadores, relógio de
  salvamento) com algarismos tabulares para não "dançar" a cada
  atualização — detalhe pequeno, leitura imediata de produto.
- Caixa alta só em rótulos curtos com `letter-spacing` ≥0.06em;
  nunca em frases, botões longos ou ajuda.

### 3.3 Cor

Padrão: paleta curta com papéis semânticos, superfícies em degraus
de luminância (não cores novas), acento raro. Tema escuro
profissional não é preto puro com neon: é fundo profundo com
superfícies 4–8% mais claras por nível de elevação.

- Congelar os papéis: fundo, superfície 1/2/3, linha, tinta,
  tinta-suave, cobre (ação), roxo Ryn (momento/magia/seleção),
  sucesso, aviso, erro, foco. Todo hex fora de token é dívida:
  meta verificável = zero cor literal fora do arquivo de tokens.
- Contraste WCAG 2.2 AA: texto normal ≥4.5:1, texto grande e
  componentes/estados ≥3:1. Medir sobre o vidro real (com blur e
  arte atrás), não sobre cor sólida imaginada — vidro sobre mapa
  claro é onde o contraste morre.
- Cor nunca é o único sinal: turno = cor + anel + rótulo; erro =
  cor + ícone + texto; vida baixa = cor + número + pulso opcional.
  (Também protege daltonismo sem modo especial.)
- Temas por pessoa (já existem) devem trocar só o acento, nunca a
  estrutura de superfícies: tema que muda contraste quebra leitura.
  Cada tema passa pelo mesmo teste de contraste.
- Arte atrás de texto sempre com véu/gradiente de legibilidade;
  texto direto sobre ilustração sem véu é anti-padrão (ver §5).

### 3.4 Espaçamento e grade

Padrão: escala de 4 px (4/8/12/16/24/32/48), respiro generoso entre
grupos e apertado dentro do grupo (proximidade = parentesco). Tela
limpa nasce mais de espaçamento consistente do que de esconder tudo.

- Padding interno padrão de gaveta/cartão: 16 px (celular) / 20–24 px
  (PC). Gap entre itens de lista: 8 px; entre seções: 24–32 px.
- Alinhamento em grade invisível: bordas esquerdas de títulos,
  campos e botões da mesma gaveta coincidem. Desalinhamento de
  2–3 px é o que o olho chama de "mal acabado" sem saber nomear.
- Raios em 3 níveis: pequeno 10 px (campo, chip), médio 16 px
  (cartão, botão grande), grande 24 px (gaveta, herói); cápsula e
  círculo à parte. Eliminar os demais valores.
- Sombras em 3 níveis (repouso, elevado, modal) + luz interna de
  1 px no topo (já existe `--f10-inset`). Sombra colorida só no
  primário e no momento roxo.
- Densidade: PC pode ser confortável-denso em listas (combate,
  biblioteca); celular é sempre confortável. Nunca espremer para
  caber: rolar é melhor que encolher abaixo do alvo de toque.

### 3.5 Estados (o acabamento invisível)

Protótipo mostra o estado feliz; produto desenha todos: vazio,
carregando, erro, sem permissão, offline, salvo, selecionado,
desabilitado, arrastando, turno de outro, mesa cheia/fechada.

- **Vazio que ensina**: toda lista/gaveta vazia diz o que é, por que
  está vazia e oferece a ação que a preenche ("Nenhuma cena ainda —
  crie a primeira ou importe um mapa"). Nunca "sem itens" seco,
  nunca ilustração gigante sem ação.
- **Carregando**: esqueleto com a forma do conteúdo (não spinner
  genérico) quando passa de ~300 ms; abaixo disso, nada — piscar
  esqueleto é pior que esperar. Mapa carrega com véu + nome da cena.
- **Erro recuperável**: o que aconteceu em linguagem humana + o que
  fazer + botão de tentar de novo; nunca código cru, nunca beco.
  Erro de rede preserva o que a pessoa digitou/desenhou.
- **Salvo/salvando**: estado permanente e discreto (ponto + horário),
  porque a invariante promete salvamento — a interface precisa
  provar. "Salvando…" → "Salvo às 21:43"; falha vira aviso acionável.
- **Desabilitado com motivo**: botão apagado sem explicação gera
  clique repetido; tooltip/legenda curta diz o porquê ("só o mestre
  pode revelar") e, quando fizer sentido, o caminho para habilitar.
- **Presença**: quem está na mesa, quem é mestre/espectador, quem
  está digitando/rolando — avatares pequenos no trilho/topbar, sem
  painel dedicado. Mesa pública mostra vagas e estado (aberta,
  cheia, fechada) antes do clique, não depois.
- **Seleção e arrasto**: token selecionado com anel + sombra de
  elevação; durante o arrasto, grade/alvo de encaixe visível e o
  token "levanta" (escala/sombra); soltar tem assentamento curto.
  Alvo válido/inválido muda o anel, não só a cor.

### 3.6 Microinterações e movimento

Padrão: movimento explica causa e efeito (de onde veio, para onde
foi), dura 150–300 ms, curva suave única, e some com movimento
reduzido sem perder informação.

- Uma curva e três durações para o site inteiro (ex.: 160/220/320 ms
  com a `--f10-ease` atual). Gaveta desliza da borda que a chamou;
  modal sobe 8 px e desvanece; toast entra de baixo/canto fixo.
- Feedback imediato em ≤100 ms para todo toque/clique (pressão,
  realce), mesmo que o resultado demore: a pessoa nunca pergunta
  "registrou?".
- Hover levanta 1 px só onde há mouse (`hover: hover`); no toque,
  estado pressionado substitui hover — nada pode depender de hover
  para ser descoberto (ajuda, ações de item, fechar).
- Celebração contida e com significado: crítico, subir de nível,
  revelar cena ganham o momento roxo; o resto é quieto. Se tudo
  brilha, nada é especial — e sessão de 3 h com brilho cansa.
- Som, se houver, é opcional, desligado por padrão para quem entra,
  e nunca é o único sinal. Dado pode ter som de superfície (padrão
  Owlbear), com volume por pessoa.
- `prefers-reduced-motion` e o ajuste manual já existentes valem
  para tudo, inclusive clima/partículas e dados (resultado continua
  legível sem a animação).

### 3.7 Onboarding e primeira sessão

Padrão: valor antes de cadastro, aprender fazendo, ajuda no ponto
de uso. A métrica é tempo até a primeira ação divertida.

- Três portas na página inicial, nesta ordem visual: **jogar agora**
  (demo sem cadastro), **entrar numa mesa** (código/link/mesas
  públicas) e **criar mesa livre**. Cadastro é consequência de
  querer salvar, nunca pedágio de entrada.
- Demo guiada por tarefas curtas ("arraste seu token", "role um
  dado", "abra sua ficha"), uma de cada vez, pulável, que termina
  oferecendo criar a mesa de verdade com o que foi aprendido.
  Tour de 10 passos lendo texto: não fazer (não melhora desempenho).
- Primeira mesa criada já nasce jogável: cena de exemplo, tokens de
  exemplo, ficha modelo livre e convite copiável em um toque.
  Mesa vazia em branco é onde o mestre novato desiste.
- Ajuda contextual: "?" discreto por gaveta abre 3–5 linhas + atalho
  quando houver; primeira abertura de cada gaveta pode mostrar uma
  dica única, dispensável e que nunca volta.
- Linguagem sem sistema: como a mesa livre é o padrão, nenhum texto
  de entrada pode pressupor atributo, classe ou regra. Sistema é
  opção escondida também no vocabulário ("adicionar modelo de
  ficha", não "escolha seu sistema para começar").
- Mesas públicas: cartão mostra nome, mestre, vagas, idioma/ritmo se
  houver, e entrar como jogador ou espectador — decisão informada
  em 5 segundos, sem abrir a mesa para descobrir.

### 3.8 Celular vs PC (mesma mesa, posturas diferentes)

Padrão profissional não é "encolher o PC": é redesenhar a postura.
No celular a pessoa está com uma mão, tela estreita e atenção
dividida; no PC o mestre prepara e comanda.

- **Celular (jogador primeiro)**: mapa em tela cheia; ações
  frequentes na zona do polegar (baixo): dados, ficha, chat, turno.
  Gavetas viram folha inferior (`bottom sheet`) com alça, arrastável
  entre meia altura e cheia, fechável por gesto e por botão.
  Alvos de toque ≥44×44 px (piso WCAG 2.2 AA é 24×24; 44 é o
  confortável de plataforma), espaçamento ≥8 px entre alvos.
- **PC (mestre primeiro)**: trilho lateral + gaveta lateral que não
  cobre o centro do mapa; atalhos de teclado visíveis na ajuda e no
  tooltip; arrastar arquivos (mapa, foto→token) com área de soltura
  que acende; painéis podem coexistir só se um for o principal.
- Gestos consistentes: um dedo move token/seleciona, arrastar fundo
  desloca mapa, pinça zoom no ponto, toque longo = menu contextual
  (equivalente ao clique direito). Conflito gesto×rolagem da gaveta
  resolvido pela alça, nunca por "segure de outro jeito".
- Teclado virtual não pode cobrir o campo nem o botão de enviar do
  chat; gaveta sobe com o teclado (`visualViewport`) e volta depois.
- Áreas seguras (notch, barra inferior) respeitadas; nada
  importante nos 12 px das bordas no celular.
- Desempenho percebido: abertura leve já é força (Frente 5/10);
  manter orçamento — arte fora do herói preguiçosa, Three.js só na
  bandeja, fonte depois da primeira pintura. Celular fraco e
  internet lenta estão na lista de qualidade: design que só fica
  bonito com tudo carregado não está acabado.

### 3.9 Mesa limpa e gavetas

Padrão: um trilho, uma gaveta por vez, fechar devolve o palco.
É a tradução visual da invariante "tela limpa".

- Trilho único com ícones + rótulo curto (ícone sozinho só para o
  óbvio: fechar, voltar, dados). Ícone sem rótulo em função rara é
  adivinhação. Estado ativo do trilho óbvio (fundo + barra de luz).
- Uma gaveta aberta por vez no celular; no PC, no máximo uma gaveta
  + bandeja de dados. Abrir outra fecha a anterior com transição —
  nunca empilhar painéis até o mapa virar fresta.
- Gaveta tem anatomia fixa: alça/cabeçalho (título, ajuda, fechar),
  corpo rolável, rodapé de ação quando houver ação principal.
  Fechar por X, toque fora, Esc e gesto — todos funcionam sempre.
- Largura de gaveta estável (ex.: 360–400 px no PC; folha no
  celular) para o mapa não "pular" de tamanho a cada troca; o
  centro do mapa permanece visível e clicável com gaveta aberta.
- Modo palco/foco: um comando esconde todo o chrome (só mapa +
  turno + dados mínimos) para cena importante, TV/espectador e
  screenshot. Voltar é um toque/clique em qualquer borda ou Esc.
- Cortina do tabuleiro é estado de cena, não erro: tela de espera
  bonita e informativa para jogadores ("o mestre está preparando a
  próxima cena"), sem vazar nome/imagem da cena seguinte — design
  aqui é também sigilo (invariante).

### 3.10 Dados

Padrão: rolar é o gesto central do RPG; precisa ser rápido, físico
e confiável. Owlbear acerta em: um toque rola, recentes viram
atalho, todos veem a bandeja de todos, relançar é explícito.

- Bandeja abre em ≤1 toque de qualquer tela da mesa e fecha sem
  perder o resultado; último resultado fica visível em miniatura
  (quem rolou, o quê, total) até a próxima rolagem.
- Montar rolagem sem digitar fórmula: tocar nos dados soma,
  +/− ajusta quantidade, modificador é passo opcional e visível.
  Fórmula digitada é caminho avançado, nunca o único.
- Recentes e favoritos/macros no topo da bandeja: repetir a rolagem
  da sessão em 1 toque. Macro tem nome humano ("Ataque com arco"),
  não só a fórmula.
- Resultado legível à distância: total grande, parcelas menores,
  crítico/falha com tratamento próprio (sem depender só de cor).
  Face de cima = resultado (invariante) e registro único no chat/
  histórico com autor e horário — confiança é acabamento.
- Rolagem secreta do mestre é modo visível para o mestre e
  invisível para os demais, com indicação clara antes de rolar
  ("só você vê") para nunca vazar por engano de interface.
- Animação curta e interrompível: tocar de novo ou fechar não
  trava a mesa esperando física; em movimento reduzido ou aparelho
  fraco, resultado direto com a mesma cerimônia visual mínima.

### 3.11 Ficha (livre, por blocos)

Padrão: ficha é HUD do personagem, não formulário. Alchemy eleva o
mais usado a painel; Dark Age integra ficha ao token (clicar no
token abre a ficha; barras de vida/esforço/sanidade à vista).

- Hierarquia da ficha: identidade (foto, nome) → recursos que mudam
  toda hora (barras/contadores grandes, +/− de um toque) →
  atributos roláveis (tocar rola pelo sistema único de dados) →
  o resto em seções recolhíveis. O que muda na sessão nunca exige
  rolagem da ficha para alcançar.
- Editar ≠ jogar: modo de edição explícito (adicionar bloco com +,
  arrastar para reordenar, renomear) separado do modo de uso, para
  ninguém apagar barra tentando gastar vida. Sair da edição salva
  sozinho e mostra "salvo".
- Blocos com anatomia única: rótulo, valor, ação. Barra mostra
  atual/máximo em número sempre (cor sozinha não basta); contador
  tem passo óbvio; atributo mostra o dado que rola antes do toque.
- Ficha abre a partir do token e do trilho, lembra posição/tamanho
  por pessoa (já há ficha arrastável) e no celular vira folha
  inferior sem esconder o próprio token por completo.
- Modelos prontos (livre, genérico, sistemas) são ponto de partida
  editável, apresentados como exemplos — a mesa livre continua
  sendo a porta principal e nenhum modelo impõe regra.
- Dano/cura rápido: aplicar −5/+3 em dois toques a partir do token
  ou da lista de combate, com desfazer visível por alguns segundos.
  Erro de dedo em combate não pode exigir escavação na ficha.

### 3.12 Combate, chat e presença

- Iniciativa como faixa de retratos ordenada, turno atual ampliado
  e nomeado, "passar turno" só para quem pode, rodada visível.
  Quem não está em combate não vê a faixa ocupando o palco.
- Chat é registro da mesa: rolagens, sussurros e sistema com
  tratamentos visuais distintos; sussurro mostra destinatário antes
  de enviar; menção/rolagem nova gera selo no trilho, não pop-up.
- Avisos (toast) um por vez, no mesmo canto, com ação quando houver
  (desfazer, abrir, copiar convite) e tempo suficiente para ler;
  aviso importante não some sozinho.

### 3.13 Página inicial e mesas públicas

- Primeira dobra responde em 5 segundos: o que é, que é grátis,
  que entra sem cadastro e qual é o botão. Selos da Frente 10
  (grátis, sem cadastro, mesa livre, celular e PC) são a promessa;
  cada seção abaixo prova uma delas com imagem real da mesa.
- Mostrar o produto em uso (mapa, dados, ficha) em vez de só arte
  de fantasia genérica: screenshot/moldura da mesa real converte e
  ensina ao mesmo tempo. Arte ilustrada dá clima; produto dá prova.
- Mesas públicas como vitrine viva: cartões com estado e vagas
  reais, ordenação óbvia, vazio que convida a criar a primeira
  mesa pública. Nada de mesa falsa para parecer movimento.
- Preço/grátis sem letra miúda: se tudo é grátis, dizer o que é
  grátis e para sempre, sem selo "premium" fantasma nem recurso
  trancado aparecendo na mesa. Recurso futuro não vira botão morto.

### 3.14 Ícones, arte e identidade

- Um conjunto de ícones: mesmo traço, peso, grade e cantos; tamanhos
  16/20/24. Emoji como ícone de interface é anti-padrão (varia por
  aparelho e quebra o material); emoji no chat do usuário é outra
  coisa.
- Arte por tela com função: herói (clima), estados vazios (convite),
  cortina (espera), demo (ensino). Reaproveitar o acervo pintado é
  certo; o passo profissional é cada arte ter enquadramento pensado
  para o corte onde vive (celular e PC), sem texto embutido na imagem.
- Identidade Frontiers = floresta + cobre + roxo do Ryn. Não imitar
  paleta, mascote, moldura ou composição de Cobalto/Dark Age: o
  nível se alcança com sistema, não com semelhança.

## 4. O que aplicar, em ordem de impacto

Ordem pensada para simplicidade elevada e tela limpa, sem quebrar
invariantes e sem exigir arte nova para começar. Impacto = quanto o
olho e a mão percebem "produto" por esforço.

### P0 — Sistema antes de enfeite (maior impacto por esforço)

1. **Congelar tokens e zerar cor/raio/sombra avulsos.** Um arquivo
   de tokens (cor por papel, escala de espaço, 3 raios, 3 sombras,
   escala tipográfica, curva/durações) e migração das 19 camadas
   para ele. Verificável por busca: zero hex fora de tokens.
2. **Um primário por tela + anatomia fixa de gaveta/folha.** Auditar
   cada tela/gaveta: um botão cobre, título/ajuda/fechar no mesmo
   lugar, fechar por X/fora/Esc/gesto. É o que mais reduz cara de
   protótipo sem mudar função nenhuma.
3. **Estados desenhados em tudo**: vazio que ensina, carregando,
   erro recuperável, salvo às HH:MM, desabilitado com motivo,
   presença/vagas. Começar por mesas públicas, biblioteca, fichas,
   cenas e chat — onde o novato encontra o vazio primeiro.
4. **Alvos e contraste medidos**: 44 px no toque, 4.5:1/3:1 sobre
   vidro real, foco visível nunca coberto por trilho/gaveta.
   Correção aqui é invisível quando certa e gritante quando errada.

### P1 — Postura de mesa limpa

5. **Orçamento de chrome**: medir % de tela do mapa em repouso
   (PC/celular), uma gaveta por vez, modo palco, cortina como tela
   de espera desenhada. Trilho com rótulos curtos.
6. **Celular como folha inferior** com alça e zona do polegar para
   dados/ficha/chat/turno; teclado virtual sem cobrir campo/enviar.
7. **Dados em 1 toque**: recentes/favoritos, resultado persistente
   em miniatura, rolagem secreta sinalizada antes, total legível
   à distância. Manter sistema único e face = resultado.
8. **Ficha-HUD**: recursos e atributos roláveis sem rolagem, modo
   edição separado, dano/cura rápido com desfazer.

### P2 — Primeira sessão impecável

9. **Três portas + demo por tarefas + primeira mesa já jogável**
   (cena/tokens/ficha modelo/convite em 1 toque). Medir tempo do
   link ao primeiro token movido e à primeira rolagem.
10. **Página inicial-prova**: produto em uso nas seções, mesas
    públicas reais com estado/vagas, promessa grátis/sem cadastro
    sem letra miúda.
11. **Tipografia hospedada** (display subset + sans de leitura,
    números tabulares) sem bloquear a primeira pintura.

### P3 — Refinamento contínuo

12. Microinterações de momento (crítico, revelar cena, passar
    turno) com a curva única; som opcional de dados por pessoa.
13. Arte sob medida por tela/estado vazio/cortina, enquadrada para
    celular e PC; conjunto de ícones único auditado.
14. Temas por pessoa só no acento, todos passando no contraste;
    densidade confortável-densa no PC para listas do mestre.

## 5. Anti-padrões de protótipo a eliminar

Lista de caça: cada item é observável em screenshot ou busca no
código. Eliminar = não aparece em nenhuma tela, inclusive raras
(erro, vazio, permissão), que é onde protótipo se entrega.

- Cor, raio, sombra ou tamanho de fonte fora dos tokens/escalas.
- Dois ou mais botões primários competindo na mesma vista; botão
  destrutivo com cara de primário ou colado nele.
- Painéis empilhados cobrindo o mapa; gaveta que não fecha por
  toque fora/Esc/gesto; X em lugar diferente a cada janela.
- Ícone sem rótulo em função rara; emoji fazendo papel de ícone;
  ícones de traços/pesos misturados.
- Texto sobre arte sem véu; vidro tão transparente que o fundo
  briga com a leitura; blur em tudo (vidro é material de
  instrumento, não papel de parede).
- Estado vazio seco ("sem itens"), spinner genérico para tudo,
  erro com código cru ou sem caminho de volta, botão desabilitado
  sem motivo.
- Hover como único caminho para descobrir ação/ajuda; alvo de toque
  menor que 44 px em ação frequente; foco invisível ou coberto.
- Tour inicial longo, cadastro antes de jogar, mesa nova em branco,
  ajuda como manual genérico longe do ponto de uso.
- Vocabulário de sistema específico na entrada da mesa livre;
  recurso futuro como botão morto/trancado; "premium" fantasma num
  produto grátis.
- Animação que atrasa a ação, brilha sem significar, ignora
  movimento reduzido ou muda de curva/duração a cada componente.
- Rolagem que exige digitar fórmula; resultado que some ao fechar
  a bandeja; rolagem secreta sem sinalização prévia.
- Ficha-formulário: editar e jogar misturados, recurso importante
  abaixo da rolagem, barra sem número, apagar sem desfazer.
- Nome de token ilegível sobre mapa claro; barra de vida só por
  cor; turno indicado só por cor; seleção sem anel.
- Screenshot de marketing que não é o produto; mesa pública falsa;
  número/vaga inventado para parecer movimento.
- Tela que só fica bonita com tudo carregado: arte pesada na
  abertura, fonte bloqueando pintura, layout que pula ao carregar
  (reservar espaço de imagem/cartão sempre).

## 6. Checklist de acabamento verificável

Usar por tela/gaveta, com screenshot antes/depois. Item só marca
com evidência (medida, screenshot ou teste), nunca por impressão.

### Sistema visual
- [ ] Zero cor/raio/sombra/fonte fora dos tokens (busca no código).
- [ ] Um único botão primário visível; destrutivo separado e nomeado.
- [ ] Espaçamentos só da escala de 4 px; bordas alinhadas na grade.
- [ ] Contraste medido sobre o fundo real: texto ≥4.5:1, grande/
      componente/estado ≥3:1, em todos os temas por pessoa.
- [ ] Ícones do conjunto único (16/20/24), sem emoji de interface.

### Mesa e gavetas
- [ ] Em repouso, mapa ≥88% da tela no PC e ≥82% no celular.
- [ ] Uma gaveta por vez (celular) / gaveta + bandeja no máximo (PC);
      centro do mapa visível e clicável com gaveta aberta.
- [ ] Gaveta com anatomia fixa; fecha por X, fora, Esc e gesto.
- [ ] Modo palco esconde o chrome e volta em um gesto/clique.
- [ ] Cortina mostra espera desenhada e não vaza cena seguinte
      (conferir também o que chega ao jogador, não só o visual).

### Estados e confiança
- [ ] Vazio ensina e oferece a ação que preenche; erro é humano,
      recuperável e preserva o que foi digitado/desenhado.
- [ ] Carregando >300 ms usa esqueleto com forma do conteúdo;
      layout não pula quando o conteúdo chega.
- [ ] "Salvo às HH:MM" visível e verdadeiro; falha de salvamento
      vira aviso com ação.
- [ ] Desabilitado explica o motivo; presença, papel e vagas
      legíveis antes do clique.

### Dados e ficha
- [ ] Rolar em 1 toque a partir de qualquer tela da mesa; recentes
      repetem em 1 toque; resultado persiste em miniatura.
- [ ] Face de cima = resultado e registro único com autor/horário;
      rolagem secreta sinalizada antes de rolar.
- [ ] Ficha: recursos e atributos roláveis sem rolagem; edição
      separada do uso; barra com número; dano/cura com desfazer.

### Celular, PC e acessibilidade
- [ ] Matriz de telas conferida por olho: 360×640, 390×844,
      768×1024, 1366×768, 1920×1080 — sem corte, sobreposição ou
      rolagem horizontal.
- [ ] Alvos de toque ≥44×44 px com ≥8 px entre si; nada essencial
      depende de hover; gestos de mapa/token/folha sem conflito.
- [ ] Teclado virtual não cobre campo nem enviar; áreas seguras
      respeitadas; foco visível e nunca coberto por chrome fixo.
- [ ] Movimento reduzido (sistema e manual) mantém toda a
      informação sem animação; cor nunca é o único sinal.
- [ ] Leitor de tela: nome e papel em todo controle, estado
      (aberto/fechado, turno, resultado) anunciado — auditoria real
      segue pendente na lista geral e entra aqui como item.

### Primeira sessão e desempenho
- [ ] Sem cadastro: link → demo/mesa → mover token e rolar dado
      medidos em segundos, no celular e no PC; meta registrada e
      comparada a cada frente.
- [ ] Primeira mesa criada já jogável (cena, tokens, ficha modelo,
      convite em 1 toque); página inicial prova grátis/sem cadastro/
      mesa livre com o produto em uso.
- [ ] Orçamento de abertura mantido (arte preguiçosa fora do herói,
      fonte sem bloquear pintura, Three.js só na bandeja) e teste
      em celular fraco/internet lenta registrado.

### Processo (para não regredir)
- [ ] Screenshot antes/depois de cada tela alterada, celular e PC,
      incluindo vazio/erro/carregando — olho, não só teste.
- [ ] Uso real com amigos registrado: onde tropeçou vira item da
      próxima frente, sem empilhar recurso sobre fluxo quebrado.
- [ ] Nenhum item acima marcado sem evidência; o que não foi
      testado (ex.: multiplayer entre aparelhos reais) é dito
      explicitamente na entrega.

## 7. Fontes públicas consultadas

- Dark Age (página pública): https://darkagerpg.com/
- Owlbear Rodeo — dados e desenho para diversão:
  https://blog.owlbear.rodeo/owlbear-rodeo-2-0-dice-deep-dive/ e
  https://blog.owlbear.rodeo/designing-for-fun/
- Alchemy (cena cinematográfica, HUD de personagem):
  https://alchemyrpg.squarespace.com/dungeonsanddragons
- Roll20 — pesquisa do redesign (menos menus, mestre × jogador):
  https://blog.roll20.net/posts/roll20-virtual-tabletop-redesign-our-research/
- Acessibilidade (WCAG 2.2 AA: contraste, foco, alvo 24 px piso /
  44 px confortável): síntese em https://design.master.co/accessibility
- Onboarding/revelação progressiva/estados vazios: síntese em
  https://usertack.com/blog/user-onboarding-ux

Cobalto: sem material público verificável na busca de 13/12/2026;
usado apenas conforme registrado nos docs internos do projeto.
Nenhuma arte, texto ou código de terceiros foi copiado — só padrões.

---

## 8. Aprofundamento — os grandes, pilar por pilar

Registro de 13/12/2026, a pedido do Cauã, que avalia o nível atual
do Frontiers como **iniciante** e definiu a referência definitiva:

> **Juntar os grandes em um = Cobalto + Dark Age + Owlbear + Foundry**

| Pilar | Referência | O que significa no Frontiers |
|---|---|---|
| **Leveza** | Cobalto | simplicidade, gavetas, token automático, mesa limpa |
| **Imersão** | Dark Age | arte, mapas vivos, documentos, hora do dia |
| **Facilidade** | Owlbear Rodeo | dados, trackers, entrar e jogar |
| **Profundidade** | Foundry VTT | automação opcional, módulos, preparação poderosa |

A regra que torna os quatro compatíveis — e que é a tese de design
do Frontiers — é a **ordem de exposição**: a mesa abre no nível
Owlbear/Cobalto (entrar, ver o mapa, mover, rolar), a imersão do
Dark Age aparece na cena (não em painéis), e a profundidade do
Foundry mora atrás de gavetas, plugins ligáveis e preparação do
mestre. Profundidade que aparece na abertura destrói leveza;
imersão feita de painel destrói mesa limpa. Os quatro pilares não
são quatro telas: são quatro camadas da mesma tela, reveladas por
intenção. Sem copiar arte nem código de nenhum deles — só padrões
e nível de acabamento.

Método e limite desta análise: leitura de páginas públicas,
documentação, blogs dos próprios produtos, changelogs e avaliações
de terceiros (fontes na §8.9). **Não houve uso logado nem teste
mão-na-massa** de nenhum concorrente nesta pesquisa; afirmações
sobre sensação de uso vêm dessas fontes e estão marcadas quando são
declaradas pelo próprio fabricante. Preços e planos mudam e as
fontes divergem entre si em alguns casos (registrado onde importa).

### 8.1 Cobalto — leveza, simplicidade, gavetas, token automático, mesa limpa

**Não verificável publicamente.** Duas buscas (13/12/2026) não
retornaram site, documentação ou avaliação identificável do Cobalto
como VTT; os resultados foram ruído (outros produtos e páginas sem
relação). Portanto nada abaixo é descrição do Cobalto: é a tradução
do pilar que o Cauã atribui a ele, cruzada com o que os docs do
projeto já registram da Frente 5 ("facilidade estilo Cobalto":
gavetas, ajuda em cada janela, temas por pessoa, macros, ficha
arrastável, app instalável, abrir em segundos no celular, token
automático da imagem com moldura e anel em um clique).

O padrão que esse pilar exige, em termos verificáveis:

- **Mesa limpa como estado padrão**: em repouso, mapa ≥88% da tela
  no PC e ≥82% no celular; um trilho, uma gaveta por vez.
- **Gaveta como única forma de painel**: anatomia fixa (título,
  ajuda de uma linha, fechar), fecha por X/fora/Esc/gesto, nunca
  empilha. No celular, folha inferior com alça.
- **Token automático**: foto importada vira token com moldura,
  anel, nome e ficha em um gesto, sem formulário intermediário —
  o caminho feliz não pede configuração; ajustar é depois, opcional.
- **Leveza percebida**: abrir em segundos no celular fraco, arte
  preguiçosa, nada bloqueando a primeira pintura além do essencial.
- **Ajuda no ponto de uso**: cada janela se explica em 1–3 linhas;
  nenhum manual separado é requisito para jogar.

Armadilha do pilar: leveza virar pobreza (esconder tanto que a
função não é encontrada) ou gaveta virar labirinto (gaveta dentro
de gaveta). O antídoto é o limite de 2 níveis de revelação (§3) e
rótulo curto em toda função rara.

### 8.2 Dark Age — imersão, arte, mapas vivos, documentos, hora do dia

VTT brasileiro, 100% em português, navegador + celular, plano
gratuito com ferramentas essenciais (mapa, fichas, dados 3D, música,
handouts, guildas; até 3 campanhas como mestre) e planos pagos
(Duque/Arquiduque, a partir de R$ 20/mês segundo a página pública)
que liberam campanhas ilimitadas, arquivos maiores e criação de
mapas 3D. Posicionamento declarado: "mais simples — e mais imersivo".

- **Design/arte**: a página vende cena, não ferramenta — mapas
  2.5D/3D com luz dinâmica seguindo o personagem, clima (chuva,
  neblina, tempestade), relógio de hora do dia mudando a luz
  ambiente, câmeras aérea/isométrica/de cima e até 1ª pessoa nos
  mapas 3D. A imersão mora no mundo renderizado; a interface é
  moldura escura discreta.
- **Fluxos**: ficha integrada ao token (clicar no token abre a
  ficha; vida/esforço/sanidade à vista), iniciativa interativa com
  retratos e passagem de turno, ações personalizáveis com cálculo
  automático, desenho de paredes/portas/janelas direto no mapa,
  portais entre mapas, objetos com luz e som. Sistemas nativos
  fortes no Brasil (Ordem Paranormal, D&D 5e, Tormenta20, Vampiro
  V20, Fabula Ultima, Slashers) + Ficha Universal para o resto.
- **Documentos como objetos**: handouts 3D — livro com capa e
  páginas, carta, pergaminho, celular de NPC — e mesa de
  investigação para pistas e conexões. Documento não é anexo: é
  item de cena que se abre e folheia.
- **Comunidade como recurso**: guildas com vagas e recrutamento —
  descobrir mesa faz parte do produto, como as mesas públicas do
  Frontiers (Frente 9).
- **Acabamento**: identidade visual própria e consistente nas
  divulgações, vídeos curtos mostrando a mesa em uso real (não só
  arte), changelog/versões comunicados como narrativa de produto.
  É o padrão de apresentação a alcançar: mostrar jogando.

Lição para o Frontiers: imersão se constrói na cena (luz, clima,
hora, documento-objeto, portal) e se apresenta jogando. O Frontiers
já tem as peças (Frentes 3 e 6); o que falta é a cena parecer viva
em repouso e a página inicial provar isso com a mesa real.
Armadilha: imersão que exige hardware/plano pago para existir, e
efeito que atrapalha leitura (clima sobre token, escuridão sem
contraste de nome/barra). Imersão nunca pode custar legibilidade
nem desempenho no celular fraco.

### 8.3 Owlbear Rodeo — dados, trackers, facilidade, entrar e jogar

O extremo da simplicidade deliberada: mapa, tokens, névoa, desenho,
medida e dados no navegador; jogador entra por link sem conta;
plano gratuito completo em ferramentas (limite é armazenamento/
salas: 200 MB e 2 salas; pagos sobem armazenamento/salas, toda
ferramenta está em todo plano, segundo avaliações de 2026).

- **Design**: canvas infinito é a tela; toolbar fina; tudo o resto
  é extensão ligável por sala (dados, iniciativa, névoa dinâmica
  com paredes/portas/luzes são extensões oficiais gratuitas).
  Escopo pequeno executado com acabamento alto — a própria
  documentação declara o foco na experiência do mapa de batalha.
- **Dados como referência de interação**: um toque rola, recentes
  viram atalho, todos veem a bandeja de todos em tempo real,
  relançar é explícito e trava os demais dados, som reage à
  superfície; o blog de design documenta ter redesenhado porque a
  versão "correta" tinha removido a graça (arrastar para relançar,
  dado tremendo ao segurar o botão). Diversão e clareza juntas.
- **Fluxo de entrada**: comparações de 2026 colocam o tempo de
  setup em ~30 segundos a poucos minutos — o menor da categoria —
  e a curva do jogador como trivial. Funciona bem no celular.
- **Performance**: leve por escopo; roda em aparelho fraco e
  conexão ruim, que é exatamente onde mesa de amigos acontece.
- **Limite assumido**: sem ficha nem automação no núcleo; campanha
  longa gerencia personagem fora ou via extensão. Simplicidade
  aqui é recusa de escopo, não falta de ambição.

Lição para o Frontiers: o padrão de entrada (link → jogando, sem
conta, sem configurar) e o padrão de dados/trackers (um toque,
recentes, presença compartilhada) são o piso de facilidade. O
Frontiers quer ir além em ficha e profundidade — então precisa
proteger a entrada com ainda mais disciplina: tudo que o Owlbear
não tem deve estar escondido até ser pedido. Armadilha: copiar a
pobreza sem a execução — tela vazia só é elegante quando cada
gesto restante é impecável.

### 8.4 Foundry VTT — profundidade, automação opcional, módulos, preparação poderosa

O extremo da profundidade: aplicação auto-hospedada (licença única
de US$ 50 para o mestre, jogadores grátis), núcleo agnóstico de
sistema e ecossistema enorme de sistemas/módulos da comunidade
(centenas de sistemas; milhares de módulos, números variam por
fonte/data). Comparações de 2026 o colocam no topo em capacidade
e no fundo em facilidade de setup (1–2 horas a um fim de semana
para a primeira sessão bem montada).

- **Design**: palco com iluminação dinâmica de referência na
  categoria (linha de visão, paredes, portas, luz animada, névoa
  com memória de exploração), janelas arrastáveis sobre o canvas,
  sidebar de diretórios (cenas, atores, itens, diários), permissões
  por entidade. Bonito e denso ao mesmo tempo — densidade é o
  preço declarado da profundidade.
- **Automação como camada**: ficha clicável que rola com
  modificadores, efeitos ativos, macros, compêndios arrastáveis
  para a ficha. Automação é do sistema/módulo, não imposta pelo
  núcleo — exatamente o modelo "automação opcional ligável".
- **Preparação poderosa**: cenas, diários interligados, encontros,
  playlists e áudio posicional, tudo reutilizável entre sessões;
  o mestre absorve a complexidade para o jogador ter curva fácil.
- **Performance**: exige mais do aparelho e do anfitrião (hospedar,
  atualizar, gerenciar módulos, backup antes de atualizar);
  atualizações podem quebrar módulo. Poder cobra manutenção.
- **Acabamento**: fidelidade visual e de luz elogiadas de forma
  consistente; ao mesmo tempo, curva íngreme e frustração de
  novato são a crítica recorrente. Profundidade sem onboarding
  vira barreira.

Lição para o Frontiers: profundidade boa é modular, opcional e
preparável antes da sessão (plugins ligáveis, preparação secreta,
biblioteca reutilizável, automação por sistema desligável) — o
Frontiers já desenhou isso nas Frentes 5/6. O que não trazer: a
densidade permanente, a manutenção jogada no mestre e a curva de
setup. No Frontiers, profundidade mora atrás da gaveta e do
plugin; quem só quer jogar nunca a encontra.

### 8.5 Outros relevantes (o que cada um ensina)

- **Roll20** — o veterano de alcance: navegador, plano gratuito,
  fichas de centenas de sistemas, marketplace com aventura pronta
  (preparação comprada = setup quase zero), busca de grupo. A
  pesquisa pública do redesign deles resume o aprendizado de uma
  década: menos menus e mais sugestão contextual, menos passos
  para a mesma ação, visões distintas de mestre e jogador. O
  changelog recente mostra a direção: camadas na toolbar com
  estado aceso, "ver como jogador" para o mestre conferir o que a
  mesa vê, controles de visão agrupados, centralizar no token ao
  entrar. Críticas recorrentes: interface datada em partes,
  desempenho com mapa grande/muita luz, limites e upsell no plano
  gratuito. Lição: sugestão contextual, visão do jogador
  conferível e conteúdo pronto valem tanto quanto recurso novo.
- **Alchemy** — imersão cinematográfica: cena em tela cheia com
  arte, partículas, música e som ambiente; HUD de personagem que
  eleva o mais usado da ficha a painéis (a ficha deixa de ser
  formulário); modo tático quando o grid importa; voz/vídeo
  integrados; gratuito amplo nas fontes recentes (fontes antigas
  citam assinatura — divergência registrada, não resolvida aqui).
  Críticas: interface confusa para alguns avaliadores, celular/
  tablet não otimizados (mínimo confortável citado de 1366×768),
  profundidade tática menor. Lição dupla: HUD > formulário e cena
  como palco; e o aviso de que beleza sem clareza de fluxo e sem
  celular não sustenta mesa de amigos.
- **TaleSpire** — diorama 3D: mundo de miniaturas construído por
  blocos, câmera cinematográfica, dados físicos rolando sobre o
  tabuleiro, construção ao vivo durante a sessão, sem sistema nem
  ficha. Imersão espacial incomparável; custo por jogador (cópia
  para cada um), exigência de GPU, curva de construção e ausência
  de ficha/automação são o preço. Lição: presença física e
  construir sem pausar o jogo; não é modelo de entrada nem de
  celular para o Frontiers.
- **Fantasy Grounds** — automação de regra ao extremo: ficha que
  valida, ataque arrastado da ficha para o token resolve acerto e
  dano sozinho, hotbar de rolagens salvas, dados arrastáveis para
  o chat/alvo. Lição: rolar como gesto (arrastar até o alvo) e
  macro como botão nomeado; o custo é complexidade e interface
  pesada — automação total é o oposto da mesa livre.
- **Shmeppy** — minimalismo radical de quadro branco: desenhar a
  sala em segundos, começar em momentos, ficar abstrato de
  propósito; o autor documenta recusar recurso que ameace esses
  três traços. Lição: simplicidade é decisão editorial contínua,
  não estado inicial — cada recurso novo precisa passar no teste
  dos traços do produto.
- **RRPG Firecast** — referência brasileira histórica: português,
  chat forte, fichas por plugin da comunidade, lista de mesas com
  vagas visível, dados e voz; interface de programa instalado e
  estética antiga. Lição: descoberta de mesa com vaga e comunidade
  em português são valor real no Brasil — as mesas públicas do
  Frontiers atacam exatamente isso, com entrada pelo navegador.

### 8.6 Comparativo resumido

| Produto | Promessa | Entrada | Tela em repouso | Profundidade | Preço de entrada* | Fraqueza típica |
|---|---|---|---|---|---|---|
| Owlbear | mapa e dados, só | link, sem conta, ~minutos | canvas quase puro | extensões ligáveis | grátis completo | sem ficha/automação no núcleo |
| Cobalto | leveza e gavetas† | não verificável† | mesa limpa† | não verificável† | não verificável† | não verificável† |
| Dark Age | imersão brasileira | conta gratuita, navegador/celular | cena viva 2.5D/3D | sistemas nativos + ficha universal | grátis; pagos desde R$ 20/mês | 3D/arquivos maiores nos pagos |
| Foundry | profundidade total | licença + hospedar, horas de setup | palco denso com janelas | módulos/automação máxima | US$ 50 uma vez (mestre) | curva, manutenção, densidade |
| Roll20 | alcance e conteúdo pronto | navegador, plano gratuito | toolbar + sidebar clássicas | fichas/marketplace | grátis com limites | datado em partes, desempenho, upsell |
| Alchemy | cena cinematográfica | conta gratuita | arte em tela cheia + HUD | narrativa forte, tático menor | grátis amplo‡ | fluxo confuso p/ alguns, celular fraco |
| TaleSpire | diorama 3D | cópia por jogador, Steam | mundo 3D orbitável | construção, sem regra | ~US$ 25 por pessoa | GPU, sem ficha, custo do grupo |
| **Frontiers (meta)** | **os quatro pilares, grátis** | **link/demo sem cadastro** | **mapa-palco, trilho único** | **plugins + preparação, escondidos** | **grátis** | **acabamento e prova de uso (hoje)** |

\* Preços conforme fontes públicas de 2026 citadas; podem mudar.
† Pilar conforme definição do Cauã e docs internos; produto não
verificado publicamente nesta pesquisa.
‡ Fontes divergem (assinatura antiga × gratuito amplo recente).

### 8.7 Nota honesta do Frontiers hoje, por pilar e por área

Escala 0–10, onde 10 é o melhor da categoria executado com
acabamento e provado em uso real; 5 é funcional e apresentável;
abaixo de 4 é iniciante/protótipo naquela área. A nota julga
**design, fluxo e acabamento percebidos**, não quantidade de
recurso: em largura de recurso o Frontiers já é incomum para um
projeto deste tamanho, e é justamente esse descompasso — muita
função, pouca sistematização visual e nenhuma prova de uso real
registrada — que produz a sensação de iniciante que o Cauã relatou.

**Por pilar (a referência definitiva):**

| Pilar | Nota hoje | Por quê |
|---|---|---|
| Cobalto — leveza/gavetas/mesa limpa | **4/10** | Gavetas, trilho único, temas, macros e token automático existem (Frente 5), mas sem sistema visual congelado: cores/raios/fontes avulsos medidos nos estilos, estados nem sempre desenhados, mesa limpa ainda não medida por % de tela nem provada no celular real. |
| Dark Age — imersão/arte/mapas vivos | **4/10** | Peças existem (luz, clima, hora do dia, documentos que folheiam, portais — Frentes 3/6) e há direção de arte própria (Frente 10), mas arte reaproveitada sem enquadramento por tela, cena ainda não provada "viva em repouso" por olho, e apresentação sem mostrar a mesa jogando como os grandes fazem. |
| Owlbear — dados/trackers/entrar e jogar | **5/10** | O mais forte: dados únicos estilo Owlbear com face = resultado, demo sem cadastro, mesas públicas e link permanente. Falta o acabamento do gesto (recentes em 1 toque, resultado persistente, tracker como faixa de retratos) e medir tempo link → primeiro token/rolagem em aparelho real. |
| Foundry — profundidade/automação/preparação | **5/10** em largura, **3/10** em acabamento | Preparação do mestre, biblioteca, encontros, plugins ligáveis e ficha por blocos existem (Frentes 5/6); mas profundidade ainda aparece cedo demais, automação por sistema é futura e nada foi provado com mesa real semanal. Largura sem contenção cobra da leveza. |

**Por área:**

| Área | Nota | Evidência principal |
|---|---|---|
| Identidade e direção de arte | 5 | Floresta/cobre/roxo do Ryn definidos e aplicados (Frente 10); falta arte sob medida por tela |
| Sistema visual (tokens, escala, consistência) | 3 | Dezenas de cores literais, ≥15 raios, ≥6 pilhas de sans fora de token (medido) |
| Hierarquia e mesa limpa | 4 | Trilho único existe; orçamento de chrome nunca medido; primários competindo não auditados |
| Tipografia | 3 | Cinzel display sem hospedagem própria, sem escala única, números sem tabular garantido |
| Estados (vazio/erro/carregando/salvo) | 3 | Não auditados tela a tela; salvamento promete mais do que a interface prova |
| Microinterações e movimento | 4 | Curva e movimento reduzido existem; momentos (crítico, revelar, turno) sem cerimônia própria |
| Onboarding e primeira sessão | 5 | Demo sem cadastro e página inicial existem; primeira mesa já jogável e tempo até jogar não medidos |
| Celular | 3 | Ajustes existem, mas folha inferior/zona do polegar/alvo 44px/teclado virtual não provados em aparelho |
| PC e preparação do mestre | 5 | Ferramentas amplas (Frente 6); densidade e atalhos sem auditoria de fluxo |
| Dados | 6 | Sistema único, física e registro oficial; falta recentes/persistência de resultado/legibilidade à distância |
| Ficha livre | 5 | Blocos com +, arrastável, modelos; edição × uso e dano rápido com desfazer não provados |
| Combate/chat/presença | 4 | Existem; faixa de iniciativa, selos e presença sem acabamento de momento |
| Página inicial e mesas públicas | 5 | Vitrine e mesas públicas reais (Frentes 8/9); falta provar com produto em uso e estado/vagas impecáveis |
| Performance percebida | 6 | Abertura leve medida, arte otimizada e preguiçosa (Frentes 5/10); celular fraco/internet lenta não testados |
| Acessibilidade | 3 | Foco visível e movimento reduzido; contraste sobre vidro, alvo de toque e leitor de tela sem auditoria |
| Confiança e operação | 3 | Publicação e salvamento existem; backup/histórico, monitoramento, domínio e multiplayer real pendentes na lista geral |
| **Geral (design/UX)** | **≈4/10 — iniciante, como o Cauã avaliou** | Muita função, sistema visual e prova de uso atrás dela |

Leitura justa da nota: 4/10 não é "produto ruim", é "protótipo
avançado". Os grandes levaram anos e equipes para chegar a 8–9 nas
suas promessas — e nenhum deles entrega os quatro pilares juntos,
grátis, em português, com mesa livre como padrão. O caminho do
Frontiers não é copiar o acabamento de um deles: é sistematizar o
próprio até a largura que já existe parecer intencional.

### 8.8 Plano para nível profissional (fases com critério de saída)

Profissional aqui = **8/10 sustentado em uso real**, não 10/10 de
vitrine. Cada fase só termina com evidência (screenshot, medida ou
sessão real registrada); recurso novo não entra em fase de
acabamento. As fases executam a ordem de impacto da §4.

**Fase A — Fundação visual (4 → 5,5).** Congelar tokens e zerar
cor/raio/sombra/fonte avulsos nas 19 camadas; um primário por
tela; anatomia fixa de gaveta; estados desenhados (vazio que
ensina, erro recuperável, salvo às HH:MM, desabilitado com
motivo); contraste e alvo de toque medidos. Saída: busca sem hex
fora de token + matriz de screenshots celular/PC de todas as
telas, incluindo vazio/erro/carregando, revisada por olho.

**Fase B — Mesa limpa e celular (5,5 → 6,5).** Orçamento de
chrome medido, uma gaveta por vez, modo palco, cortina como
espera desenhada; folha inferior com alça e zona do polegar;
teclado virtual sem cobrir campo/enviar; dados em 1 toque com
recentes e resultado persistente; ficha-HUD com edição separada e
dano/cura com desfazer. Saída: sessão completa jogada só no
celular por alguém que não construiu o site, sem ajuda, registrada.

**Fase C — Primeira sessão e comunidade (6,5 → 7,5).** Três
portas (demo, entrar, criar mesa livre), demo por tarefas,
primeira mesa já jogável, convite em 1 toque; mesas públicas com
estado/vagas impecáveis; página inicial provando com a mesa em
uso; tipografia hospedada. Saída: tempo link → primeiro token e
primeira rolagem medido em segundos, celular e PC, e pelo menos
uma mesa de amigos reais jogando semanalmente com tropeços
registrados e corrigidos.

**Fase D — Imersão e identidade (7,5 → 8,5).** Cena viva em
repouso (luz/clima/hora/documento-objeto) sem custar leitura nem
desempenho; arte sob medida por tela e estado vazio; conjunto de
ícones único auditado; microinterações de momento com a curva
única; temas só no acento, todos no contraste. Saída: comparação
lado a lado de screenshots com a referência dos quatro pilares
sem semelhança de arte — mesmo nível de sistema, identidade
própria reconhecível.

**Fase E — Confiança de produto (sustentar 8+).** Backup e
histórico de campanha, monitoramento de erro/queda, domínio
próprio, teste de carga com seis jogadores, celular fraco e
internet lenta, auditoria de acessibilidade com leitor de tela,
multiplayer entre aparelhos e redes reais provado. Saída: lista
geral de qualidade fechada com evidência; changelog e novidades
comunicados como os grandes fazem.

Regra permanente entre fases, herdada do Shmeppy e do Owlbear:
todo recurso novo responde antes de entrar — ele mantém a mesa
limpa, entra escondido até ser pedido e funciona no celular
fraco? Se não, espera. É essa recusa contínua que transforma
largura de recurso em simplicidade elevada.

### 8.9 Fontes desta análise e o que não foi verificável

Fontes públicas consultadas em 13/12/2026 (além das da §7):

- Dark Age — página pública e divulgação: https://darkagerpg.com/ ,
  https://catarse.com.br/darkagerpg/about ,
  https://www.instagram.com/reel/Dg2kKzSqtKp/ ,
  https://www.instagram.com/reel/Dg0fiuhKeXL/
- Owlbear Rodeo — avaliações e comparações 2026:
  https://dbotmaker.io/review/owlbear-rodeo ,
  https://www.eldritch-os.com/compare/owlbear-rodeo/index.html ,
  https://www.rollquest.io/compare/owlbear-rodeo-alternative
- Foundry VTT — visão geral e ecossistema:
  https://en.wikipedia.org/wiki/Foundry_VTT ,
  https://www.critacademy.com/post/foundry-virtual-tabletop
- Roll20 — changelog e qualidade de vida:
  https://help.roll20.net/hc/en-us/articles/360037772613-Change-Log ,
  https://help.roll20.net/hc/en-us/articles/25289127045143-VTT-Quality-of-Life-Feature-Improvements
- Alchemy — página oficial e avaliações:
  https://alchemyrpg.squarespace.com/dungeonsanddragons ,
  https://www.thegeeksclub.com/platforms/alchemy-rpg/ ,
  https://www.numtini.com/2025/01/14/alchemy-vtt-changing-gold-into-lead/ ,
  https://www.rollquest.io/compare/alchemy-alternative
- TaleSpire — avaliações 2026: https://dbotmaker.io/review/talespire ,
  https://storyroll.app/blog/best-virtual-tabletops-dnd-2026
- Fantasy Grounds — avaliações:
  https://technicalrpg.com/review-fantasy-grounds-unity/ ,
  http://tabletopcuration.com/rpg-tabletop/what-is-the-best-virtual-tabletop-for-playing-rpgs
- Shmeppy — princípios de design do autor:
  https://forum.shmeppy.com/t/the-three-traits-of-shmeppys-design/44
- RRPG Firecast — oficial e guia brasileiro:
  https://www.rrpg.com.br/index.php/o-que-e-o-rrpg-firecast/ ,
  https://hardlineweb.com/plataformas-para-jogar-rpg-de-mesa-online/
- Comparações gerais 2026 (setup, preço, curva):
  https://dbotmaker.io/best/best-virtual-tabletop-platforms ,
  https://www.diceoutpost.com/guides/best-vtt-for-beginners/ ,
  https://lore-keeper.com/blog/best-virtual-tabletop-2026 ,
  https://gmcrafttavern.com/foundry-vs-roll20-owlbear-2026/

**Não verificável / não verificado nesta pesquisa:**

- **Cobalto**: nenhum site, documentação ou avaliação identificável
  encontrado em busca pública; pilar usado só na definição do Cauã
  e nos registros internos (Frente 5). Se houver URL, a análise
  dele deve ser refeita a partir da fonte.
- **Uso real dos concorrentes**: sem conta, sem sessão jogada, sem
  medição própria de desempenho; sensação de uso, tempos de setup
  e notas de comparações são de terceiros, alguns deles sites de
  avaliação com viés comercial/SEO — tratados como indicação, não
  como medição.
- **Preços e planos**: valores de 2026 conforme as fontes; Alchemy
  tem divergência entre fontes (assinatura × gratuito amplo) e
  Dark Age/Roll20/Owlbear podem ter mudado planos desde a coleta.
- **Frontiers por olho**: as notas da §8.7 vêm dos docs, da lista
  geral e da medição dos estilos; a Frente 10 já registrava que o
  visual foi provado por teste, não por olho, e multiplayer real
  entre aparelhos segue sem teste. Nota de área sem screenshot e
  sessão real é estimativa fundamentada, não auditoria.
- **Acessibilidade dos concorrentes**: sem auditoria própria;
  afirmações de conformidade nas fontes não foram conferidas.
