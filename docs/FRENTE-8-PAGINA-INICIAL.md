# Frente 8 — Página inicial e demonstração

A vitrine do Frontiers: quem abre o link pela primeira vez entende o
que é, para quem é e joga em um minuto, sem cadastro.

## O que entrou

- **Página inicial** (`src/inicial/29-pagina-inicial.js` +
  `src/styles/16-pagina-inicial.css`): navegação com âncoras, herói
  com arte do projeto e três caminhos claros — jogar a demonstração,
  criar sala, entrar com código — mais entrar/criar conta no topo.
- **Para quem é**: grupo de amigos, quem mestrar e quem só quer jogar.
- **Começar a jogar** reaproveitando os botões do núcleo: criar sala
  (nome, tema, sistema), entrar com código e nome, minhas mesas com
  abrir/duplicar/backup/lixeira e importar JSON — nada do que já
  funcionava saiu da tela.
- **Recursos com imagens do próprio projeto**: mapa que esconde
  segredo, ficha com +, dados confiáveis, hora do dia e clima,
  documentos que folheiam e preparação do mestre.
- **Como funciona** para mestre e para jogador, passo a passo curto.
- **Demonstração sem cadastro**: "A casa das bombas" abre direto pelo
  botão da página e mostra um guia curto do que tocar primeiro
  (arrastar heróis, rolar dado, montar barrinha com +, ocultar o
  tabuleiro), que fecha com um toque e não bloqueia a mesa.
- **Perguntas frequentes** em acordeão acessível, **novidades**
  (changelog das frentes) e **rodapé** com os mesmos caminhos.
- Identidade verde-escura e cobre, roxo do Ryn como destaque, sem
  nota fixa de avaliação e sem cenário/narrativa pronta.

## Leveza e acessibilidade

- Nenhuma imagem nova: só arte que já estava no projeto, com
  `loading="lazy"` fora do herói.
- Abertura medida (`npm run measure:open`): 710.952 bytes bloqueando
  a primeira tela, 209.008 com gzip (a página inicial somou ~21 KB
  ao bundle/CSS sobre a Frente 7).
- Link "pular para começar a jogar", foco visível, alvos de toque
  grandes no celular, `prefers-reduced-motion` respeitado e temas da
  Frente 5 continuam valendo dentro da mesa.
- Instalável como app: manifest e service worker atualizados
  (cache `frontiers-v8`, incluindo o CSS novo na casca).

## Como o módulo se encaixa

O módulo 29 entra no build **antes** do 28 (que fecha o escopo):
a declaração de `coreLandingHtml` dele substitui a do módulo 25 por
hoisting, no mesmo escopo, reaproveitando `data-core` e o estado do
núcleo. O guia da demonstração escuta o clique em `data-core="demo"`
depois que o núcleo abre a campanha e injeta o cartão no topo da mesa.

## Testado

- `npm run test:inicial`: 17/17 — vitrine, recursos, caminhos de
  entrada, demonstração com guia, seções, sem nota fixa, minhas
  mesas preservadas, PWA e rotas servindo 200 (`/`, `/sala/ABC123`,
  CSS, manifest, arte, service worker).
- Suítes anteriores verdes: `npm test`, servidor, imersão 7/7,
  contas 50/50, facilidade 30/30, preparação 54/54, núcleo 21/21.

## Pendente / limites honestos

- Sem smoke visual em navegador real neste ambiente: o visual da
  página e do guia precisa do primeiro olhar no PC/celular
  (roteiro em `docs/ROTEIRO-TESTES-PC.md`).
- Multiplayer entre aparelhos reais segue não medido; publicação na
  nuvem continua para quando o Cauã chegar no PC.
