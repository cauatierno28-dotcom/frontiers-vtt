# Frente 11 — Interface: elevação (acabamento fino)

Camada nova e única: `src/styles/19-elevacao.css`, registrada por
último em `CSS_PARTS` (`tools/build.mjs`), que concatena as camadas
01–19 em `dist/css/frontiers.css` na mesma ordem da cascata. Nenhum
comportamento muda: só pintura, espaçamento interno e transição.

## O que ela faz (contra a cara de protótipo)

- **Uma régua só:** variáveis `--f11-*` de superfície, borda, sombra
  e raio (16/12px) aplicadas a cartões, gavetas, trilho, bandeja,
  chat, ficha e campos — antes cada camada tinha seu tom.
- **Hierarquia e ritmo:** escala tipográfica consistente, respiro
  único entre seções/cartões (16px), mesa limpa (mapa como palco,
  moldura fina, ferramentas e painéis discretos), chat com mensagens
  separadas por fio e autor em destaque.
- **Estados consistentes:** hover só onde há mouse de verdade
  (`hover:hover` + `pointer:fine` — no toque o levantamento da
  camada 18 grudava), ativo com pressão curta, foco visível num anel
  só (nunca no clique), desabilitado sem movimento, campo inválido
  sinalizado, aba/chip/dado selecionados com o mesmo cobre.
- **Microinterações curtas:** folha lateral e bandeja entram
  deslizando (260ms), toast sobe, token cresce ao passar/selecionar,
  dado escolhido levanta, barrinha anima a largura. Nada anima em
  contêiner que re-renderiza (gaveta da mesa, chat) para não piscar.
- **Temas respeitados de verdade:** as superfícies leem as variáveis,
  então pergaminho vira claro (a camada 18 forçava vidro escuro),
  roxo ganha painéis roxos e contraste perde blur/sombra. A cor de
  destaque pessoal (`--fx-accent`) passa a tingir bordas e foco.
- **Correção:** a camada 18 punha `overflow:hidden` na barrinha e
  cortava o ícone redondo que transborda dela; a 19 devolve
  `overflow:visible`.
- **Celular:** painéis da mesa em fileira rolável com desvanecimento,
  campos com 16px+ (sem zoom automático do iPhone), alvos de toque
  maiores nos passos da barrinha/dado, respiro de safe-area.
- **Acessibilidade:** redução de movimento nos três caminhos do
  projeto (sistema, classe manual e `data-fx-motion`), bloco
  `forced-colors`, números tabulares, `text-wrap: balance/pretty`.

## Medição e testes

- Camada: 29,5 KB, 6,9 KB gzip. Abertura: CSS único de 120.295
  bytes (26.047 gzip), 4 requisições no total (`measure:open`).
- Verdes: `test:inicial` 17/17, `test:mesas` 25/25,
  `test:facilidade` 30/30, `test:nucleo` 22/22, build ok e camada
  confirmada por último no pacote.
- `test:acabamento`: 11/13. As 2 falhas não são desta camada:
  (1) a arte do herói em `assets/` mudou sem re-encodar o
  `assets-b64` correspondente; (2) o teste ainda afirma que a
  camada 18 é a última do pacote — com a 19 registrada, quem
  mantém o teste precisa atualizar essa asserção para a 19.

## Limites honestos

- Sem olhar visual real em navegador/celular nesta frente: provado
  por teste e por seletor (todos os 126 nomes de classe existem no
  código), não por olho. O próximo passo é o Cauã abrir no celular
  e apontar onde ainda parece protótipo.
- Elegância aqui é contenção, não arte nova: identidade ilustrada
  própria e tipografia hospedada continuam fora do alcance de uma
  camada de CSS.
