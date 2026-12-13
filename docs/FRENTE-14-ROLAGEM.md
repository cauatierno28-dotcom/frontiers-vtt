# Frente 14 — Rolagem como no vídeo do Owlbear (13/12/2026)

Cauã: "Essa rolagem não está parecida com a de Owlbear" + vídeo de 69s
do Dice no celular (1216×2688, frames extraídos a cada 3s e a cada
0,5s na região da bandeja). Implementação própria — nenhum código ou
arte de terceiros; só comportamento/sensação observados no vídeo.

Escopo tocado: `src/dados/05-bandeja-de-dados.js`,
`src/styles/03-bandeja.css`, `tools/test-frente14-rolagem.mjs` (novo),
ajuste de uma asserção em `tools/test-frente12-interface.mjs`, este doc.
Sem push/upload. Servidor, preparação, navegação, `package.json` e
service worker intocados.

## O que o vídeo mostra × como era × o que mudou

| Ponto | Vídeo (Owlbear no celular) | Antes (Frente 13) | Agora (Frente 14) |
|---|---|---|---|
| Bandeja | Retângulo **alto e estreito** flutuando sobre o mapa, feltro quase preto/marrom, beirada fina de madeira em cima/embaixo | Gaveta 94dvh de largura cheia, palco largo e baixo, feltro verde, moldura grossa de madeira | Palco alto (coluna + bandeja), feltro quase preto, beirada fina só em cima/embaixo, fundo transparente (mapa aparece em volta) |
| Coluna de dados | À **esquerda**, fora da bandeja: ícones pequenos d4 d6 d8 d10 d12 d20 d100 com número dentro, selo de contagem, depois olho, +/−, busca, balança | À direita, botões grandes com "d20 ×2" e botão − ao lado | À esquerda, só ícone com número dentro (% = d100), selo com a contagem (tocar no selo tira um), olho, +/−, histórico, ajustes |
| Cabeçalho/recibo | **Não existe**: sem fórmula, sem recibo, sem fileira de chips, sem barra embaixo | Fórmula + olho + histórico + engrenagem + × no topo, recibo, stepper, Vantagem/Desvantagem/Explosivo/Limpar, barra "Rolar 1d20" embaixo | Removidos. Dentro da bandeja só **↻ · total · ×** no topo, legenda mínima da fórmula no canto e a pílula ROLAR. Recibo só aparece para rolagem cega/anulação |
| Entrar dado | Tocar no ícone: o dado **aparece pousado na bandeja** (prévia), selo acende, total anterior some | Prévia 2D pequena; com canvas de rolagem anterior, a prévia nem aparecia | Prévia grande do(s) dado(s) escolhido(s) (vantagem mostra os dois); seleção nova limpa dado pousado e total |
| Rolar | Pílula roxa **ROLL →** flutuando no centro da bandeja; ao rolar ela some | Botão largo embaixo | Pílula roxa **ROLAR →** no centro; some ao rolar, volta se a seleção mudar |
| Rerrolar/limpar | ↻ no canto superior esquerdo da bandeja, × no direito (limpa dado+total, bandeja continua aberta) | ↻ ao lado do botão Rolar; × fechava a bandeja; "Limpar" era chip | ↻ e × nos cantos superiores da bandeja, 1 toque cada; fechar virou × discreto no topo da coluna |
| Total | Número branco simples (~34px) no topo-centro; **fica visível durante o próximo arremesso** e troca quando o dado para; sem quebra | Total dourado gigante (54–64px) + pílula de quebra, sumia ao começar a rolar | Branco simples 34–37px; durante o arremesso fica esmaecido e troca no pouso; quebra só aparece quando há o que explicar (modificador, vários dados, descartado) |
| Dado | Grande (~¼–⅓ da largura da bandeja), grafite quase preto marmorizado, número branco limpo, brilho especular, sombra macia | Cobre (padrão), menor (~16% da largura), número ultra-bold em Cinzel, arestas pretas marcadas | Grafite marmorizado com número branco (quem escolheu outra cor mantém a sua), ~28% da largura p/ 1 dado (menor com muitos), aresta discreta, luz principal + recorte |
| Câmera | Quase de cima, leve inclinação: face de cima inteira + fio das laterais | Inclinada ~56°, palco paisagem | Quase de cima (~20°), distância pela proporção do palco |
| Física | Dado **atravessa a bandeja inteira**, bate na parede do fundo/cantos, volta rolando, para onde parar (~1,5–2,5s), número pousa virado como dado de verdade | Saía da borda de baixo para uma **grade central** e deslizava até a casa certa, número sempre "direitinho" | Arremesso da metade de baixo com força p/ parede do fundo, quique e paredes mais vivos, feltro liso (rola longe), **pouso livre onde parar**, giro vertical livre — face de cima continua sendo o resultado |
| +/− | Popup embaixo: `+/− 0 ⊖ ⊕` e `DIS | ADV` | Stepper e botões sempre visíveis na fileira de chips | Popup do +/− da coluna: stepper, DIS/ADV, explosivo (!) e limpar seleção (⌫) |
| Olho | Ícone na coluna; cruzado = escondido | Pílula com olho + texto no cabeçalho | Só o olho na coluna, cicla Pública→Reservada→Cega (cor muda; nome no tooltip) |

## Ícones da bandeja (adendo: só símbolos, nome no hover)

Pedido do Cauã: "quero apenas símbolos e quando você coloca o mouse
em cima aparece o que é, igual ao Owlbear". Na bandeja todo botão é
símbolo; o nome aparece em tooltip próprio ao passar o mouse, ao
focar pelo teclado e no **toque longo** no celular (420ms, sem
disparar a ação). `aria-label` leva o mesmo nome. Alvos ≥44px.
ROLAR mantém texto por ser a ação principal (como o ROLL do vídeo).

| Símbolo | Onde | Nome (tooltip/aria) |
|---|---|---|
| × | topo da coluna | Fechar dados |
| forma do dado + número (% = d100) | coluna | Adicionar d4/d6/d8/d10/d12/d20/d100 |
| selo com contagem | canto do ícone | Tirar um dN |
| olho (cor por sigilo; riscado = cega) | coluna | Pública/Reservada/Cega — quem vê |
| +/− (selo = bônus atual) | coluna | Bônus, vantagem e desvantagem |
| ↺ | coluna | Histórico de rolagens |
| ⚙ | coluna | Cor e ajustes dos dados |
| ↻ | canto sup. esquerdo da bandeja | Rerrolar a última fórmula (nova rolagem oficial) |
| × | canto sup. direito da bandeja | Limpar dados e resultado |
| ROLAR → | centro da bandeja | Rolar <fórmula> |
| − / + | popup +/− | Bônus −1 / +1 |
| DIS / ADV | popup +/− | Desvantagem/Vantagem: 2d20, fica o menor/maior |
| ! | popup +/− | Dado explosivo |
| ⌫ | popup +/− | Limpar seleção |

## O que foi mantido (obrigatório)

- **Registro oficial único do servidor**: a animação só representa o
  registro já confirmado (`requestOfficialRoll` → `queueAnimation`);
  gesto de arrastar só enviesa a trajetória visual.
- **Sigilo** pública/reservada/cega no olho (mesma máquina da Frente
  12/13; servidor intocado). Rolagem cega continua mostrando o
  comprovante (recibo aparece só nesse caso e em anulação).
- **Vantagem/desvantagem** (`2d20kh1/kl1`, descartado esmaecido),
  **modificador**, explosivo, **histórico** (↺ na coluna, com rever
  animação), teste do mestre (fórmula/sigilo travados, pílula ROLAR).
- **Face de cima = resultado, sempre**: o giro vertical livre gira em
  torno do eixo Y, então a normal da face do resultado continua
  apontando para cima (teste de regressão 6≠12 + yaw em todas as
  formas). Garantia final de pouso e timeout de 3,8s preservados —
  agora pousando onde o dado parou, não na grade.
- **Fluidez**: Three.js só ao abrir a bandeja, DPR ≤1,5 no celular,
  sombra 512², textura 160px/célula, renderer reaproveitado, física
  90Hz sem alocação no laço (~0,12ms/passo com 32 dados).

## Testes

`tools/test-frente14-rolagem.mjs` — **32 verificações, todas
passando**: yaw livre não muda a face de cima; pouso livre na face do
registro (1d20, vantagem, 1d6, d100, 8 e 32 dados × 8 sementes, pior
tempo 2,3–3,1s); arremesso atravessa a bandeja (percurso >7 de 12,4
em 12/12, chega à parede do fundo em ≥9/12, posições finais distintas
12/12 — sem grade); contratos de fluxo (coluna à esquerda, pílula,
↻/×, sem barra/chips, popup +/−, olho, total esmaecido, grafite);
render com DOM mínimo (inicial, pós-rolagem, limpo, limpar→tocar d20
volta a pílula, vantagem com 2 dados na prévia, só símbolos com
data-tip/aria, DIS/ADV).
Regressão: `test-frente13-dados` (42, incl. servidor/sigilo),
`test-frente12-interface`, `test-frente13-interface`,
`test-facilidade` e `tools/build.mjs` — todos passando.

## Sem teste / limites honestos

- **Sem navegador/aparelho real nesta frente** (sem Chromium no
  ambiente): o visual final (proporções em 360/390px, brilho do
  grafite, tooltip no toque longo, pílula sobre a prévia) e FPS em
  celular fraco seguem sem medição direta. As medições são de física
  simulada em Node e de estrutura do render.
- A cor padrão vira grafite só para quem estava no cobre padrão
  (`#9a5a28` salvo de quem nunca escolheu é indistinguível de quem
  escolheu cobre de propósito — quem escolheu cobre vê grafite até
  reescolher nos ajustes). Idem fonte Cinzel→Georgia e tinta creme→
  branco nos números.
- O guia inicial (fora do escopo) ainda diz "Toque em Rolar 1d20";
  agora o botão é a pílula ROLAR no centro — vale ajustar o texto do
  guia na frente de preparação/inicial.
- Fragmentos `src/dados/05` e `src/ficha/06` continuam cortando no
  meio de `animate3d`: nomes `finished/bodies/renderer/scene/camera/
  done` e campos `b.quat/b.target/b.pos/b.tx/b.tz/b.restY/b.mesh` são
  contrato (tx/tz agora acompanham o pouso livre p/ o fallback).
- Com muitos dados (32) o pouso livre pode deixar dados encostados;
  a colisão empurra quem ainda está livre, mas não há grade de
  separação final — é o comportamento do vídeo, não um bug.
