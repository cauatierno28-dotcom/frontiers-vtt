# Frente 13 — Organização, dados, ferramentas, magias e token de corpo inteiro

Versão 13.0.0. Pedido do Cauã após testar com pessoas reais (13/12/2026):
cada pessoa demorava para se achar, muito botão inútil; melhorar a rolagem
3D no comportamento do Dice do Owlbear; ferramentas que funcionam; magias
no comportamento do Foundry; facilidade/leveza do Cobalto; só 2D (sem mapa
3D); gerador de token de corpo inteiro personalizável estilo Segredo na Ilha.
Implementações próprias, sem copiar código ou arte de terceiros.

Detalhes por área: FRENTE-13-INTERFACE.md, FRENTE-13-DADOS.md,
FRENTE-13-FERRAMENTAS-MAGIAS.md, FRENTE-13-TOKEN.md.

## O que mudou

1. **Organização** — três navegações empilhadas (~30 botões) viraram uma só:
   **Mapa · Ficha · Dados · Chat · Mais**, igual no PC e no celular. O resto
   mora no hub de Mais agrupado (Mestre, Mesa, Meu personagem, Configurações,
   Avançado). Uma gaveta por vez. Ajuda ? curta. Sob a cortina, jogador vê
   só Ficha/Dados/Caderno/Ajuda.
2. **Dados 3D** — bandeja limpa com coluna lateral d4–d100 com contagem,
   ROLAR grande, rerrolar em 1 toque, olho pública/reservada/cega,
   vantagem/desvantagem, modificador, total grande que fica, física com
   colisão dado–dado e paredes. Face de cima = resultado = registro oficial
   (161 conferências de geometria, regressão nomeada 6≠12).
3. **Ferramentas** — auditoria uma a uma como jogador e mestre; consertados
   gerador Floresta, relay na nuvem de reações/sussurro/desconforto/sugestão/
   reroll/trecho, contador compartilhado, plugins/PDF do jogador não mais
   sobrescritos, música em loop para jogador, clima Ambiente × Imersão,
   Modo TV com saída, câmera aérea/isométrica removida (só 2D), Imersão do
   jogador utilizável, Outliner sem categoria morta. Limites parciais
   registrados (encontros da Preparação, oportunidades na nuvem).
4. **Magias/habilidades** — biblioteca por personagem (nome, descrição,
   custo/recurso da ficha, alcance/área, duração, rolagem associada, usos),
   modelo em branco + exemplos genéricos editáveis, usar posta cartão no
   chat, gasta recurso só após rolagem oficial confirmada, sigilo preservado,
   área marcada no mapa 2D. Sem conteúdo oficial, sem preencher o Gênesis.
5. **Token de corpo inteiro** — criador por camadas em SVG próprio: 10 tons
   de pele, 3 corpos, 9 cabelos × 11 cores, 6 roupas × 10 cores, cabeça,
   capa, armas, escudo/livro/tocha, óculos, extras, 4 expressões, 3 poses,
   5 fundos, aleatório, 4 presets (incl. Ryn), prévia grande e pequena,
   salvar em Meus tokens/cena/biblioteca, exportar PNG transparente.
6. **Leveza / só 2D** — Three.js (865 KB) só carrega ao abrir a bandeja de
   dados; nenhum 3D de mapa novo; câmera inclinada removida.

## Medições

- Abertura (measure-open): antes da frente 820.128 B total (230.768 gzip),
  4 requisições. Depois da integração: 950.318 B (268.379 gzip), 4
  requisições — cresceu em bytes pelo código novo (magias, gerador, bandeja),
  mas o bloqueio inicial segue 141.398 B (31.180 gzip) e a navegação caiu
  de ~30 para 9–10 botões. Leve de navegar; peso é o próximo alvo honesto.
- Física de dados: ~0,12–0,14 ms/passo com 32 dados (Node); pouso ≤2,1 s
  (1d20/vantagem/d100), ≤3,0 s (32 dados). DPR celular 1,5; sombra 512².

## Testes

Todas as 17 suítes de tools/ verdes após a integração, incluindo as 4 novas
(interface 55, dados 42, ferramentas+magias 62, token 43) e `npm test`.

## Sem teste / limites honestos

- Navegador e celular reais: toque, FPS, visual em 360/390 px, PNG do
  gerador via canvas, áudio real, PDF visual — não medidos neste ambiente.
- Multiplayer em aparelhos/redes distintas e a confirmação de que a
  primeira pessoa agora se acha em segundos: só o próximo teste do Cauã
  com o grupo prova.
- Cortina do mestre foi de 1 para 2 toques (Mais → Ocultar) em troca dos
  5 destinos; se atrasar no uso real, botão contextual só do mestre é a
  alternativa registrada.
- Cor padrão do conjunto de dados segue cobre; preto é a 1ª opção do
  seletor. Trocar o padrão é decisão do Cauã.
- Biblioteca de magias do grupo só persiste no servidor quando o mestre
  salva o estado; a privada fica no aparelho.
