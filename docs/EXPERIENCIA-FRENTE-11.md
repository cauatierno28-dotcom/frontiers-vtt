# Frente 11 — Experiência: primeira sessão sem fricção

Auditoria dos fluxos de chegada à mesa, com simplificação só de
**textos, ajuda contextual e guia da primeira sessão**. Nenhuma função
foi removida, nenhum sistema foi imposto e nenhuma regra mudou:
mesa livre sem sistema continua o padrão, privada continua o padrão,
pública só se o mestre abrir, grátis e sem cadastro para jogar.

Princípio aplicado, pensando no Cauã (ele **não** será o mestre):
quem só quer jogar não deve precisar entender criação de sala,
sistema, conta ou preparação. Cada tela responde, nesta ordem:
*o que eu toco agora? o que acontece depois? preciso de conta/sistema?*
(resposta: não).

## Antes / depois por fluxo

### 1. Chegar (página inicial)
- **Antes:** herói longo (“o mestre cria a sala, manda o código e todo
  mundo cai direto no mapa…”), nota da demonstração repetindo o botão,
  card “para quem só quer jogar” sem dizer que não precisa mestrar.
- **Depois:** herói curto com os três caminhos (“Teste agora, entre
  com um código ou numa mesa pública aberta. Sem cadastro para jogar”);
  nota da demonstração diz que abre direto **com guia do que tocar**;
  card do jogador afirma “Você não precisa mestrar nem criar nada:
  código (ou link), seu nome e mapa na tela”.
- Arquivo: `src/inicial/29-pagina-inicial.js`.

### 2. Demonstração (“A casa das bombas”)
- **Antes:** guia mandava “arremesse um d20”, mas a bandeja real pede
  tocar no dado e depois em **Rolar** — instrução e tela discordavam.
  “Monte uma barrinha com o +” não dizia o passo seguinte.
- **Depois:** guia “Primeira vez? Toque nesta ordem”, com os rótulos
  exatos da tela: arrastar heróis → **Dados** → tocar **d20** →
  **Rolar** (face de cima é o resultado) → **Minha mesa** → **+** →
  **Barra** → **Ocultar**/**Mostrar** no trilho (avisando que só o
  mestre vê esse botão). Fecha com “Pode fechar este guia: a mesa
  continua aberta”.
- Arquivo: `src/inicial/29-pagina-inicial.js` (`homeDemoGuide`).

### 3. Criar mesa livre
- **Antes:** “Você é o mestre. A campanha salva sozinha e o código
  entra os amigos” — quem não vai mestrar (caso do Cauã) lia isso como
  beco sem saída; toast pós-criação só dava o código.
- **Depois:** “Quem cria começa como mestre. Outro amigo vai mestrar?
  Peça para ele criar e te mandar o código — você entra só para
  jogar. A mesa nasce privada e salva sozinha.” O bloco “Mesa livre,
  sem sistema” e o sistema opcional escondido ficaram como estavam.
  Toast: “Sala criada! Toque em ‘Copiar link de convite’ no topo e
  mande no grupo. Código: …”.
- Arquivos: `src/inicial/29-pagina-inicial.js`,
  `src/nucleo/25-landing-e-sessao.js`.

### 4. Entrar por código
- **Antes:** “código, nome e você cai direto no mapa”; erro genérico
  “Confira o código da mesa”; espera silenciosa “aguardando a mesa do
  mestre…”.
- **Depois:** avisa que maiúsculas/minúsculas tanto faz (o código já
  era normalizado); erro diz o que conferir (“Código curto demais —
  confira as letras e os números que o mestre mandou”); espera vira
  “entrando… se demorar, confira o código e se o mestre já abriu a
  mesa”. “Como funciona → Para o jogador” trocou o jargão
  “Reivindique seu personagem” por “Toque na sua peça e, se aparecer,
  em ‘É meu personagem’”.
- Arquivos: `src/inicial/29-pagina-inicial.js`,
  `src/nucleo/25-landing-e-sessao.js`, `src/nucleo/26-tabuleiro.js`.

### 5. Mesa pública
- **Antes:** subtítulo explicava a regra, mas não a diferença prática
  entre entrar e assistir; vagas como “2/6 vagas públicas”; lista
  vazia mandava criar e abrir sem dizer onde nem quem pode.
- **Depois:** “Escolha uma mesa, escreva seu nome uma vez e entre.
  **Jogador** joga; **Assistir** só olha, sem rolar nem mexer. Sem
  conta. Mesa privada não aparece aqui.” Vagas por extenso (“2 de 6
  vagas públicas ocupadas · 4 vaga(s) livre(s)”, “lotada por
  enquanto”). Lista vazia oferece os caminhos reais (demonstração,
  código, sala privada) e o caminho exato **Mais → Mesa pública**
  (só o mestre). No painel do mestre, abrir/fechar agora lembra que
  segredo continua segredo e que privada é o padrão.
- Arquivo: `src/inicial/30-mesas-livres-publicas.js`.

### 6. Convidar
- **Antes:** botão do topo dizia **“Copiar código”**, mas copiava o
  **link** — rótulo e ação discordavam. Convite com papel (conta) não
  avisava que o link é de **uso único e vale 14 dias**; quem mandasse
  no grupo via o segundo amigo barrado sem explicação.
- **Depois:** botão virou **“Copiar link de convite”** (com dica ao
  passar o mouse) e o toast confirma o destino: “mande no grupo.
  Quem abrir entra com o nome, sem conta. Código: …”. Painel **Mais**
  ganhou seção “Convidar” com o mesmo caminho e o código da sala.
  Convite com papel explica uso único/14 dias e aponta o link do topo
  para chamar o grupo todo. Ajuda da janela Sessão aponta o mesmo
  botão.
- Arquivos: `src/nucleo/26-tabuleiro.js`, `src/nucleo/27-paineis.js`,
  `src/conta/21-contas-de-usuario.js`,
  `src/facilidade/22-facilidade-cobalto.js`.

### 7. Primeira rolagem
- **Antes:** dica da bandeja “Toque nos dados e em Rolar”; recibo
  vazio “Nenhuma rolagem ainda”; ajuda de Dados falava em “sistema
  único estilo Owlbear” antes de dizer o gesto.
- **Depois:** dica numerada “1) Toque num dado 2) Toque em Rolar”;
  recibo vazio ensina “Sua primeira rolagem aparece aqui, com a face
  de cima como resultado”; ajuda de Dados começa pelo gesto (“toque
  num dado, ex.: d20, e depois em Rolar… Não precisa enviar nada”).
  Um sistema de dados só, face de cima = resultado: intactos.
- Arquivos: `src/dados/05-bandeja-de-dados.js`,
  `src/facilidade/22-facilidade-cobalto.js`.

### 8. Ficha com +
- **Antes:** ficha vazia repetia “em branco, sem sistema” duas vezes;
  o **+** dizia só “Adicionar bloco”; ajuda de Minha mesa listava
  recursos sem saída para quem travou.
- **Depois:** “Sem sistema e sem regra pronta. Comece por um modelo
  simples ou monte bloco a bloco com o **+**”; o **+** nomeia o que
  cria (“barra, símbolos, contador ou atributo com dado”); ajuda
  sugere “Sem ideia? Use ‘Personagem simples’” e mantém arrastar/
  setas. Modelos livres e sistema opcional escondido: intactos.
- Arquivos: `src/ui/11-folha-lateral.js`,
  `src/facilidade/22-facilidade-cobalto.js`.

### 9. Ocultar o tabuleiro
- **Antes:** toast do mestre correto, mas sem dizer como voltar;
  tela de espera do jogador não dizia que ele continua na mesa.
- **Depois:** toast “…prepare a próxima cena sem spoiler. **Mostrar**
  traz tudo de volta”; espera começa com “Você não saiu da mesa: o
  tabuleiro volta já já” e nomeia o que continua aberto (**Dados**,
  **Minha mesa**, **Caderno**). Cortina e sigilo: intactos — texto
  nenhum revela cena, token ou preparação.
- Arquivo: `src/mesa/01-cortina-do-tabuleiro.js`.

## Testes rodados

- `npm test` — **passou** (sintaxe de todos os JS, concatenação,
  rotas 200).
- `npm run test:mesas` — **passou** (25 verificações: livre padrão,
  pública, vagas, sigilo, cortina, expulsão, fechamento).
- `npm run test:nucleo` — **passou** (21 verificações).
- `npm run test:inicial` — conteúdo da página **passou** (vitrine,
  demonstração com guia, caminhos, minhas mesas); 2 falhas de
  empacotamento alheias a esta frente: o teste espera
  `css/16-pagina-inicial.css` ligado e service worker `frontiers-v10`,
  mas o projeto já empacota `css/frontiers.css` e o SW está em
  `frontiers-v11` (mudança concorrente de outra frente durante a
  auditoria; `src/index.html`/`src/pwa/sw.js` alterados às 09:03 UTC).
- `npm run test:facilidade` — 29/30; a única falha é a mesma causa
  (`css/13-facilidade.css` esperado, CSS já empacotado). A ajuda
  editada aqui (“ajuda existe para todas as janelas”, “ajuda injetada
  em cada janela”) passou.

Correção honesta: a primeira rodada de edições deixou aspas sobrando
em 11 linhas e quebrou a sintaxe do bundle; detectado pelo `npm test`,
corrigido e revalidado (`node --check` + suítes acima). Sem smoke
visual em navegador real neste ambiente — conferir no PC/celular
(`docs/ROTEIRO-TESTES-PC.md`), em especial o guia da demonstração e o
botão renomeado no topo.

## Fricções restantes (não mexidas: pedem decisão ou função nova)

1. **Guia só na demonstração.** Quem entra direto numa mesa real pela
   primeira vez não recebe o guia curto, e quem fecha o da
   demonstração não tem como reabrir. Sugestão: mesmo cartão, uma vez
   por aparelho, na primeira mesa real + item “Guia rápido” em Mais.
2. **Quem cria é o mestre, sem transferência simples.** Para o Cauã
   não mestrar, hoje o caminho é o amigo mestre criar a sala (agora
   dito na tela) ou convite com papel de mestre via conta. Passar o
   mestre para outra pessoa dentro da mesa seria função nova.
3. **Nome pedido três vezes.** Criar, entrar e mesa pública têm campos
   de nome separados que não se sincronizam ao digitar; só reaproveitam
   o nome já salvo. Sincronizar os três campos é mudança pequena e
   segura, mas é comportamento, não só texto.
4. **“Minhas mesas” + importar JSON na chegada.** Para quem chega
   pela primeira vez, a seção (mesmo vazia) e “Importar campanha em
   JSON” competem com os três caminhos principais. Esconder atrás de
   “Já tenho mesas” ajudaria, mas mexe na vitrine da Frente 8.
5. **Painel Fichas ainda fala “sistema”.** Mostra FOR/DES/CON/INT/
   SAB/CAR, nível e PV mesmo em mesa livre, e editar usa `prompt()`
   do navegador. É o ponto que mais destoa da mesa livre sem sistema;
   alinhar com a ficha do **+** pede decisão de produto.
6. **Convite com papel continua de uso único.** Agora está explicado,
   mas para grupo o caminho certo segue sendo o link do topo; vale
   avaliar usos múltiplos no convite com papel.
7. **Lista pública sem busca nem contexto.** Sem busca, filtro ou
   indicação de estilo/horário da mesa; com poucas mesas abertas,
   tudo bem — revisar quando houver mesas públicas de verdade.
8. **Espera ao entrar não tem saída guiada.** Se o código estiver
   errado ou o mestre offline, o texto agora orienta conferir, mas
   não há botão “voltar e corrigir o código” na tela de espera.
9. **Jargão residual na bandeja.** “Explosivo !”, bônus e ícones
   ↺/⚙ aparecem já na primeira rolagem; têm dica/rótulo acessível,
   mas um modo “primeira vez” enxuto poderia escondê-los até a
   primeira rolagem feita.
10. **“Ocultar” tem dois sentidos.** No trilho oculta o tabuleiro
    inteiro; em Cenas, oculta uma cena; no token, oculta a peça.
    Os textos agora diferenciam o do tabuleiro, mas renomear os
    outros (“Cena secreta”, “Esconder peça”) deixaria tudo claro.
