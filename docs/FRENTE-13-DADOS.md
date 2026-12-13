# Frente 13 — Dados 3D (13/12/2026)

Rolagem com comportamento próximo ao do Owlbear Dice (bandeja limpa,
coluna de dados, tocar adiciona, ROLAR grande, total grande no topo,
rerrolar em 1 toque), implementação própria — nenhum código ou arte de
terceiros. Regras preservadas: **um sistema de dados só**, registro
oficial único do servidor (a animação só representa o registro já
confirmado), sigilo da Frente 12 (pública/reservada/cega) e **face de
cima = resultado, sempre** (o bug "6 em cima, total 12" tem teste de
regressão nomeado).

Escopo tocado: `src/dados/05-bandeja-de-dados.js`,
`src/styles/03-bandeja.css`, `tools/test-frente13-dados.mjs`, este doc.
Servidor (`rollFor`/`canSeeRoll`) não precisou mudar: vantagem,
modificador e idempotência já eram oficiais lá.

## Antes → depois

| | Antes (v12) | Depois (Frente 13) |
|---|---|---|
| Layout | fileira de dados embaixo, palco espremido | bandeja parcial tela cheia (94dvh no celular, 520px lateral no PC), palco grande + **coluna lateral** d4/d6/d8/d10/d12/d20/d100 com contagem ×N e − |
| Tocar num dado | re-render apagava o canvas e o total | palco **preservado** entre renders: dados pousados e total continuam |
| Sigilo | só no select dentro de ⚙ | **olho** no topo (Pública/Reservada/Cega, cor + rótulo), cicla em 1 toque; select continua sincronizado |
| Vantagem/desvantagem | só via macro/fórmula digitada | botões na bandeja → fórmula oficial `2d20kh1`/`2d20kl1`; dado descartado pousa **esmaecido** |
| Rerrolar | não tinha | botão ↻ ao lado do ROLAR: mesma fórmula/olho, **registro novo** (o anterior fica no histórico) |
| Resultado | total no topo sumia em 2,6 s | total grande **fica** até a próxima rolagem/seleção, com quebra (`2d20kh1+5 · 18 + 7 (fora) · bônus +5`) |
| Física | eixo de giro fixo, colisão posicional, alocação de vetores por passo | núcleo puro testável: velocidade angular vetorial, quique com atrito e mudança de giro, rolamento no feltro, paredes com restituição, colisão dado–dado com impulso (batida forte acorda dado pousado, que repouza na mesma face), arremesso da borda com atraso entre dados |
| Crítico/falha | só som | d20=20 com brilho dourado, d20=1 avermelhado (só o dado que contou) |
| Toque duplo | botão desabilitado, arremesso podia duplicar | trava `pendingRoll` no botão, no arremesso e no rerrolar |
| Teste do mestre | — | olho/vantagem travados durante oportunidade (fórmula e sigilo vêm do mestre) |

## Performance no celular (medições)

- **Three.js só ao abrir a bandeja** (Frente 12, mantido e testado):
  865.452 B (225.222 B gzip) fora da abertura. Novidade: a primeira
  rolagem espera o carregamento já disparado (até 1,8 s) em vez de cair
  no 2D; bandeja fechada não anima nem baixa nada.
- **Renderer reaproveitado** enquanto a bandeja está aberta (antes:
  contexto WebGL novo a cada rolagem); fechar a bandeja solta a GPU.
- **DPR**: teto 1,8 → **1,5 no celular** (≈31% menos pixels), 1,75 no PC.
- **Sombra**: mapa 1024² → **512² no celular** (¼ dos pixels).
- **Textura dos números**: atlas 1280×1024 (≈5,2 MB, ≈7,0 MB com
  mipmaps) → **800×640 no celular** (≈2,0 MB, ≈2,7 MB com mipmaps);
  PC mantém 256/célula. Números maiores e com contorno sempre, corpo do
  dado mais escuro com brilho no alto (legível em cor escura ou clara).
- **Material**: `MeshPhysicalMaterial` (clearcoat) → `MeshStandardMaterial`
  compartilhado por tipo de peça (vidro/gelatina mantêm o físico);
  geometria de arestas em cache por dado (antes: por dado, por rolagem).
- **Física**: passo fixo 120 Hz (máx. 24/quadro) → **90 Hz (máx. 10)**,
  sem alocação no laço. Medido em Node (32 dados, pior caso):
  **≈0,12–0,14 ms por passo** ≈ 11–13 ms por segundo de animação.
- **Som**: impactos com trava de 55 ms (antes: um oscilador por colisão).
- Tempo de pouso simulado (6 sementes por caso): 1d20/vantagem/d100
  ≤ ~2,1 s; 8 dados ≤ ~2,4 s; 32 dados ≤ ~3,0 s (assentamento guiado
  a partir de 2,6 s, garantia final e timeout de segurança de 3,8 s
  do fragmento seguinte preservados).

## Testes

`tools/test-frente13-dados.mjs` — **42 verificações, todas passando**:
geometria de todas as faces (161 conferências, incl. d100 1..100,
quatérnio de pouso e regressão 6≠12), faces opostas, vantagem/
desvantagem/modificador no cliente e no servidor, física simulada
(pouso na face do registro, paredes, colisão sem ganho de energia,
custo por passo), contratos de performance, e servidor real
(sigilo público/reservado/cego para mestre/autor/terceiro/espectador,
idempotência por `requestId`, espectador 403, fórmula inválida 400,
rerrolar = registro novo). Regressão: `test-frente12-interface` e
`test-frente12-servidor` também passando.

## Sem teste / riscos honestos

- **Sem navegador/aparelho real nesta frente**: fluidez em celular
  fraco, toque físico, visual em 360/390px e o olho/coluna em tela
  pequena seguem sem medição direta — as medições acima são de custo
  (Node) e de orçamento de pixels/memória, não de FPS real.
- O palco preservado depende de `#fx-stage` sobreviver aos renders;
  se outra frente recriar a bandeja inteira, o canvas volta a ser
  recriado (sem quebrar o resultado, só o custo).
- Fragmentos `src/dados/05` e `src/ficha/06` cortam no meio de
  `animate3d` (timeout de segurança de 3,8 s mora no 06): os nomes
  `finished/bodies/renderer/scene/camera/done` e os campos
  `b.quat/b.target/b.pos/b.tx/b.tz/b.restY/b.mesh` são contrato —
  não renomear sem mexer nos dois.
- Cor padrão do conjunto continua cobre (`#9a5a28`, definida fora do
  escopo de dados); o preto `#20262e` é a primeira opção do seletor e
  o sombreamento novo escurece qualquer cor. Trocar o padrão é decisão
  do Cauã (mexe em estado salvo de quem já escolheu cor).
- Vantagem/desvantagem só para seleção 1d20 (comportamento esperado);
  com outros dados o modo não se aplica e a fórmula mostra a seleção.
