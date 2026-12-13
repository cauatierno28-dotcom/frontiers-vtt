# Frente 13 — Interface/organização: 5 destinos e o resto em Mais

Resposta ao teste com pessoas reais: demoravam a se achar e havia
muito botão inútil. A auditoria achou **três sistemas de navegação
empilhados** na mesma mesa:

1. **Trilho** com 15 botões (mestre) / 14 (jogador) + **Preparar**
   injetado por outro módulo = 16/15, rolável no celular.
2. **Barra de 11 abas** dentro da gaveta (Minha mesa, Tokens,
   Mapa e grids, Imersão, Preparação, Caderno, Plugins, Sessão,
   Testes, Macros, Aparência) duplicando o trilho.
3. **Nav do núcleo** (Combate/Fichas/Cenas/Chat/Mais) escondida
   por CSS mas viva no DOM, clicada por proxy do trilho — ou seja,
   Combate/Fichas/Cenas/Chat/Mais existiam duas vezes.

Mais topo da mesa (Copiar link/Salvar/Sair), ferramentas do
tabuleiro, conta flutuando sobre o mapa e painéis flutuantes do
jogador. Total de botões de navegação visíveis: **~30**. Gavetas
também empilhavam: Dados não fechava a folha, e o painel do
núcleo clicado direto não fechava folha nem bandeja.

## Depois

Navegação principal mínima e óbvia, **igual no PC e no celular**:

**Mapa · Ficha · Dados · Chat · Mais**

- **Mapa** fecha qualquer painel e volta ao tabuleiro.
- **Ficha** é a ficha livre com `+` (antes "Minha mesa", nome que
  ninguém adivinhava; o id interno `minha-mesa` não mudou).
- **Dados** abre/fecha a bandeja (um sistema de dados só).
- **Chat** abre/fecha o chat da mesa.
- **Mais** abre o hub agrupado e nomeado (abaixo). Quem está num
  destino secundário vê o **Mais aceso**; tocar de novo num
  destino aberto fecha e volta ao mapa.
- **Uma gaveta por vez**: folha, bandeja e painel do núcleo se
  fecham mutuamente em todos os caminhos (trilho, hub, clique
  direto no painel, atalhos). Gaveta secundária tem **← Mais**.
- **Ajuda `?` curta**: no topo da mesa e em Mais → Configurações,
  diálogo de 6 linhas ("onde fica cada coisa"), fecha com Esc,
  clique fora ou ×. A ajuda `?` por janela da folha continua.
- Celular: barra inferior com os mesmos 5, **sem rolar de lado**,
  safe-area e espaço reservado da cena preservados (Frente 12).

### Hub de Mais (grupos com nome claro)

- **Mestre** (só mestre): Ocultar/Mostrar tabuleiro (cortina,
  primeiro e grande), Preparação do mestre, Cenas, Mapa e grids.
- **Mesa**: Combate, Fichas das peças, Cena ao vivo (jogador),
  Quadro/missões/campanha, Sessão e presença.
- **Meu personagem**: Tokens, Caderno, Macros de dados,
  Ferramentas da cena (jogador).
- **Configurações**: Imersão, Plugins, Aparência, Conta e minhas
  mesas, Ajuda rápida `?`.
- **Avançado**: Testes de aceitação (fora do caminho de quem joga).

Sob a cortina, o jogador abre Mais e vê só **Ficha, Dados,
Caderno e Ajuda** — sigilo preservado e o Caderno continua
alcançável, como antes. Com a cortina ligada, o mestre vê o selo
**"oculto"** no botão Mais.

## Tabela botão → decisão → porquê

| Antes (onde) | Função | Útil na sessão? | Decisão |
|---|---|---|---|
| Mapa (trilho) | fechar painéis | sim | **fica**, 1º destino |
| Dados (trilho) | bandeja oficial | sim | **fica**, 3º; agora fecha a folha e alterna |
| Minha mesa (trilho+aba) | ficha livre com `+` | sim | **fica renomeado Ficha**, 2º |
| Chat (trilho+nav núcleo) | mensagens | sim | **fica**, 4º; duplicado do núcleo segue só como proxy interno |
| Mais (trilho+nav núcleo) | quadro/missões/etc | sim | **vira hub** agrupado; o painel antigo virou "Quadro, missões e campanha" dentro dele |
| Imersão (trilho+aba) | luz/clima/documentos | às vezes | Mais → Configurações |
| Tokens (trilho+aba) | foto vira peça | às vezes | Mais → Meu personagem |
| Grids (trilho) / Mapa e grids (aba) | foto do mapa + grid | mestre | Mais → Mestre ("Mapa e grids", um nome só) |
| Ocultar/Mostrar (trilho, mestre) | cortina do tabuleiro | sim, mestre | Mais → Mestre, 1º item grande + selo "oculto" no Mais; também segue em Mapa e grids |
| Combate (trilho+nav núcleo) | iniciativa/turnos | sim | Mais → Mesa |
| Fichas (trilho+nav núcleo) | ficha compartilhada das peças | sim | Mais → Mesa, renomeado "Fichas das peças" (não confundir com a Ficha pessoal) |
| Cenas (trilho+nav núcleo) | rascunho × ao vivo | mestre | Mais → Mestre (jogador: "Cena ao vivo" em Mesa) |
| Caderno (trilho+aba) | notas e pistas | sim | Mais → Meu personagem; sob cortina continua aberto |
| Plugins (trilho+aba) | ligar/desligar ferramentas | raro | Mais → Configurações |
| Preparar/Cena (injetado no trilho) | preparação do mestre | mestre | Mais → Mestre / Meu personagem; injeção no trilho removida |
| Recolher trilho | encolher o trilho | não, com 5 botões | **removido** |
| Barra de 11 abas (gaveta) | trocar de área | duplicava o trilho | **removida**; título + ← Mais no lugar |
| Sessão (aba) | presença/papéis/sussurro/exportar | às vezes | Mais → Mesa, "Sessão e presença" |
| Testes (aba) | aceitação do site | não, para jogar | Mais → Avançado |
| Macros (aba) | rolagens salvas | às vezes | Mais → Meu personagem |
| Aparência (aba) | tema/fonte/densidade | raro | Mais → Configurações |
| PDFs (aba oculta, via plugin) | documentos | às vezes | segue via Plugins; acende o Mais |
| Copiar link de convite (topo, mestre) | convite | sim | **fica no topo** (1 toque) |
| Salvar (topo) | salvar manual | sim | **fica no topo**; "Salvar agora" duplicado do painel saiu |
| Sair da mesa (topo) | sair | sim | **fica no topo**; "Voltar à tela inicial" duplicado saiu |
| ? (novo, topo) | ajuda curta | sim | **novo**, ao lado de Sair |
| Zoom −/Enquadrar/+ (tabuleiro) | câmera | sim | fica, é ferramenta do mapa, não navegação |
| Novo token / Névoa (tabuleiro, mestre) | peça/névoa da cena | sim | fica, contextual ao mapa |
| Peça selecionada (−1/+1 PV, É meu, Ocultar, Apagar, Fechar) | ações da peça | sim | fica, contextual; texto aponta para o botão Ficha |
| Conta flutuante (sobre o mapa) | conta/minhas mesas | raro na sessão | some da mesa; mora em Mais → Configurações (na página inicial continua no topo) |
| Painéis flutuantes do jogador (widgets) | blocos no mapa | quem colocou, sim | ficam; largura máxima limitada à tela |
| Tela de espera da cortina (Sair) | espera sem spoiler | sim | intacta |

Nenhum botão literalmente morto foi achado no despacho principal
(`data-act` renderizado sem handler: só os `imm-*`, que têm
handler próprio na imersão). O problema era duplicação e
empilhamento, não botão quebrado. Código dormente de
cenário/narrativa continua fora da navegação, sem cenário nem
narrativa novos. Mesas livres, ficha com `+`, sigilo, chat,
convite e cortina preservados; nada copiado de terceiros.

## Leveza (medido com `tools/measure-open.mjs`)

Abertura no início desta frente (antes): **820.128 bytes** no
total (230.768 gzip), 128.201 bloqueantes (28.024 gzip),
691.927 adiados (202.744 gzip), **4 requisições**, nenhum externo
bloqueante.

Depois, a medição bruta mistura o trabalho paralelo dos outros
especialistas (bandeja de dados e token cresceram durante a
frente). Isolando só esta frente: **+~4,6 KB de JS** (hub, ajuda
e estado ativo, menos trilho/abas removidos) e **+3,7 KB de CSS**
(camada 20) — ou seja, a abertura **não ficou mais leve em
bytes**; ficou leve de navegar: ~30 botões de navegação → 9–10,
trilho rolável de 16 → barra fixa de 5, e nenhuma requisição
nova. A garantia de peso que importa segue provada por teste:

- **Three.js (846 KB em disco) só carrega pela bandeja**: ao
  abrir a bandeja (facilidade) ou ao animar a rolagem
  (`ensureThree` na bandeja, com queda para 2D se reduzido/2D).
  Nenhum outro módulo referencia `three.min.js`; sem preload em
  idle; fora do HTML inicial. Todo o resto da mesa é 2D
  (canvas 2D/DOM), como pedido.
- Fonte decorativa e PeerJS seguem preguiçosos/condicionais
  (Frente 5), fora da abertura.

## Arquivos desta frente

- `src/ui/18-trilho-e-paineis.js` — trilho de 5, hub de Mais,
  ajuda `?`, estado ativo, gavetas exclusivas no despacho.
- `src/ui/11-folha-lateral.js` — sem barra de abas, ← Mais,
  títulos claros, aba `mais` ligada ao hub.
- `src/preparacao/23-preparacao-do-mestre.js` — não injeta mais
  botão no trilho; texto da cortina aponta para Mais.
- `src/nucleo/26-tabuleiro.js` — `?` no topo; painel do núcleo
  fecha folha/bandeja.
- `src/nucleo/27-paineis.js` — painel renomeado, duplicados
  Salvar/Sair fora, textos Ficha/Mais.
- `src/facilidade/22-facilidade-cobalto.js`,
  `src/inicial/29-pagina-inicial.js` — textos do guia/ajuda com
  os nomes novos.
- `src/styles/20-organizacao.css` (nova, última da cascata) +
  registro em `tools/build.mjs`.
- `tools/test-frente13-interface.mjs` (nova, 55 verificações;
  executa `renderDock`/`tabMaisHub` de verdade com stubs) e
  ajustes de asserção em `tools/test-preparacao.mjs` e
  `tools/test-acabamento.mjs` (sucessão de camadas/trilho).

## Testes

Verdes nesta frente: `test-frente13-interface` 55/55,
`test-frente12-interface` 33/33, `test-facilidade` 30/30,
`test-nucleo` 22/22, `test-inicial` 17/17, `test-acabamento`,
`test-mesas`, `test-frente12-mesa`, `test-preparacao` 54/54,
build ok.

## Sem teste / limites honestos

- Sem navegador real, toque físico nem celular fraco: provado
  por execução das funções de navegação com stubs, contratos no
  código e CSS — não por olho em 360/390px. A primeira pessoa
  real ainda precisa confirmar que se acha em segundos.
- A cortina do mestre foi de 1 toque (trilho) para 2
  (Mais → Ocultar tabuleiro), em troca da navegação de 5. Se no
  uso real isso atrasar o "esconder antes do spoiler", a
  alternativa é um botão contextual só do mestre fora da barra —
  decisão do coordenador/Cauã, não escondida aqui.
- Atalhos Alt+1..9 continuam seguindo a ordem antiga das abas
  (não a dos 5 destinos); funcionam, mas não foram redesenhados.
- Peso da abertura subiu ~8 KB brutos nesta frente (hub/ajuda);
  se a meta for bytes, o próximo corte é CSS legado, não nav.

## Riscos de integração (coordenador)

- **Destino novo entra pelo hub de Mais**, nunca injetando botão
  no `#fx-dock`: `renderDock` reescreve o trilho inteiro e um
  botão injetado some no próximo render (era o padrão da
  Preparação, removido). Token/magias: registrar a entrada em
  `tabMaisHub` e o id em `FX_NAV_MAIS_TABS` para o Mais acender.
- `data-tab="minha-mesa"` e os proxies `Combate/Fichas/Cenas/
  Chat/Mais` são contrato interno preservado; renomear quebra
  hub, atalhos e testes.
- A camada 20 precisa continuar **última** em `CSS_PARTS`; outra
  camada nova entra depois dela e atualiza `test-acabamento`.
- Versão, GitHub e ZIP não foram tocados, como pedido.
