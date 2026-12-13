# Frente 11 — Arte: identidade ilustrada coerente

Meta do Cauã: sair do nível iniciante perto dos grandes VTTs em arte,
com identidade própria e acabamento profissional — sem copiar arte,
composição nem código de Cobalto, Dark Age ou qualquer outro.

**Identidade (a régua de toda decisão):** floresta profunda como noite
da casa (`#050f0a`/`#0d2118`), cobre quente como luz e metal
(`#eda45e`/`#c47b3a`), roxo do Ryn como joia rara (`#a678ff`/`#5b2ea6`)
— o Ryn é a gosma pixel art escura, quase preta com roxo, de dois
olhos brancos. Roxo é tempero, nunca fundo: se tudo é roxo, nada é joia.

**Referências do Cauã, por pilar (inspiração de função, nunca cópia
de arte):** Cobalto = facilidade e acabamento limpo; **Dark Age =
imersão** — mapas vivos, documentos que folheiam, hora do dia mudando
a luz da mesa; Owlbear = dado e uso idênticos ao que já funciona;
Foundry = profundidade e extensibilidade. Na arte, o pilar Dark Age
vira quatro frentes próprias, com a nossa paleta e o Ryn:

- **Mapas vivos:** cada mapa oficial ganha variantes de luz do mesmo
  desenho — manhã, entardecer (a padrão da casa) e noite — mais
  camadas de clima reutilizáveis (chuva, névoa, neve, brasas) em
  textura transparente leve, para a mesa respirar sem trocar de mapa.
  A graduação desta frente já deixou os 9 mapas na luz "entardecer";
  as variantes são derivadas dela, não pinturas novas do zero.
- **Documentos como objetos:** kit de arte para carta, pergaminho,
  livro com capa, mapa de tesouro e cartaz — papel escuro da casa,
  selo de cobre, filete roxo só no documento importante. Documento
  entregue à mesa tem que parecer objeto encontrado no mundo, não
  caixa de texto com fundo bege (o `map-pergaminho` claro atual é o
  anti-exemplo e já foi domado nesta frente).
- **Hora do dia coerente:** a mesma régua de luz vale para cena,
  mapa, retrato e documento — manhã fria e pálida, entardecer cobre,
  noite floresta com roxo-joia. Quem muda a hora muda a mesa inteira
  de uma vez; nenhuma arte pode ficar "meio-dia" sozinha.
- **Imersão sem poluição:** arte grande só onde o olho descansa
  (herói, cena, tabuleiro); painel e ficha usam textura discreta e
  ícone limpo. Imersão é o mundo aparecer, não a interface gritar.

## Auditoria (o que havia, olhando as 41 artes lado a lado)

O acervo pintado é bom; o problema era coerência, não qualidade solta:

- **Herói** (`hero-frontiers`, 1920×823): o melhor ativo — portal de
  pedra com musgo, vale, luzes de cobre. Já *é* a identidade, mas sem
  nenhum roxo/Ryn e com o centro claro brigando com o título.
- **Cenas** (4× 1120×556): pintura coerente, cor incoerente. Cidade
  azul-fria, mansão ciano de filme de terror, ritual vermelho saturado
  de neon; só a taverna já morava na paleta da casa.
- **Mapas** (9): vista de cima pintada, legível. Arena/deserto/neve/
  pergaminho claros demais perto da UI escura (o token some, o olho
  cansa); pergaminho é um clarão creme; porto é o único 1400×933
  paisagem, os outros 768×768 — no zoom do tabuleiro, 768 amolece.
- **Retratos** (12× 320×320): o conjunto mais coerente — mesma luz
  quente de taverna. Bardo e clériga claros/fotográficos demais;
  necromante com fumaça verde fora da paleta.
- **Tokens legados** (9 JPG): círculo pintado sobre **preto puro**,
  3 deles nem quadrados eram (320×312). Fora do recorte circular da
  UI, denunciavam recorte. Personagens divergem dos retratos
  (elfa/ladino/mago são outras pessoas) — dois elencos no mesmo app.
- **Fundos legados** (`floresta/masmorra/taverna.jpg`, 644 KB somados):
  sem referência no `src/` atual, mais claros e saturados que os
  mapas novos; continuam embarcados porque campanha salva pode
  apontar para esses caminhos. Não apagar sem migração.
- **Ícones**: o pior ponto. `icon.webp` eram dois dados de clipart
  sobre preto; `icon-192/512.png` eram o token do cavaleiro — ou
  seja, a "marca" do app instalado era um personagem genérico, com
  cantos pretos e sem zona segura maskable. Zero identidade.

## O que mudou nesta frente (tratamento, mesmos nomes/caminhos)

Script reproduzível: `tools/tratar-arte-f11.py` (Pillow; rodar sobre
os originais, depois `npm run encode:assets`). Nenhuma referência
quebrou: nenhum arquivo renomeado, removido ou redimensionado.

1. **Graduação split-tone única** em todas as pinturas: sombras puxam
   para a floresta profunda, luzes para o cobre. Correções por cena:
   cidade/mansão saíram do azul/ciano para o verde-azulado da casa;
   ritual dessaturado (vermelho de brasa, não de neon) com roxo nos
   cantos; herói com bordas aprofundadas, vinheta e roxo-joia discreto
   nos cantos — o centro continua respirando para o título.
2. **Mapas domados sem perder leitura**: arena/deserto/neve/pergaminho
   ~10% mais escuros e menos saturados; mapas escuros quase intactos.
   Sem vinheta em mapa jogável (borda é área de jogo).
3. **Retratos na mesma luz**: vinheta suave igual para os 12; bardo e
   clériga desceram um tom; necromante perdeu o verde.
4. **Tokens normalizados**: todos 320×320, cantos em floresta profunda
   (nunca preto puro) e anel de cobre embutido — quadrado ou círculo,
   parecem da mesma família.
5. **Ícone próprio novo** (`icon-512/192.png`, `icon.webp`): portal de
   cobre sobre floresta profunda com o Ryn em pixel art (corpo quase
   preto, brilho roxo, dois olhos brancos) e filete roxo na base.
   Fundo cheio, conteúdo dentro da zona segura maskable (conferido
   com recorte circular de 80%). É a primeira marca de verdade do app.
6. **Otimização**: recompressão WebP q82 (porto q76, herói q84),
   legados JPG q70, tokens q74. Total: **2.658.591 → 2.414.873 bytes
   (−9,2%, −244 KB)**; só os ícones caíram de 202 KB para 55 KB.
   Tokens subiram ~3% cada (anel + cantos tratados) — custo aceito e
   declarado. Herói continua >50 KB e é a única arte da abertura.

Verificação: folhas de contato antes/depois conferidas por olho;
`npm run encode:assets` → 41 imagens, 2.358 KB em texto;
`npm run test:acabamento` → artes restauradas do texto idênticas e
servindo (herói/mapa/retrato 200). A única falha da suíte é
"css de acabamento ligado por último": o pacote `frontiers.css`
agora termina com `19-elevacao.css` (outra frente em paralelo) e o
teste ainda espera `18-acabamento.css` no fim — não é arte; quem
fechar a Frente 11 atualiza essa asserção.

## Inventário completo (41 artes)

| Arquivo | Dimensões | Antes | Depois | Δ |
|---|---|---|---|---|
| `art/cena-cidade.webp` | 1120×556 | 77 KB | 75 KB | -3% |
| `art/cena-mansao.webp` | 1120×556 | 67 KB | 64 KB | -4% |
| `art/cena-ritual.webp` | 1120×556 | 71 KB | 67 KB | -6% |
| `art/cena-taverna.webp` | 1120×556 | 61 KB | 60 KB | -2% |
| `art/hero-frontiers.webp` | 1920×823 | 139 KB | 133 KB | -4% |
| `art/map-arena.webp` | 768×768 | 106 KB | 102 KB | -4% |
| `art/map-caverna.webp` | 768×768 | 86 KB | 83 KB | -3% |
| `art/map-deserto.webp` | 768×768 | 100 KB | 96 KB | -3% |
| `art/map-floresta.webp` | 768×768 | 78 KB | 77 KB | -2% |
| `art/map-masmorra.webp` | 768×768 | 90 KB | 89 KB | -1% |
| `art/map-neve.webp` | 768×768 | 122 KB | 118 KB | -3% |
| `art/map-pergaminho.webp` | 768×768 | 81 KB | 76 KB | -6% |
| `art/map-porto.webp` | 1400×933 | 159 KB | 151 KB | -5% |
| `art/map-taverna.webp` | 768×768 | 94 KB | 91 KB | -2% |
| `art/retrato-anao.webp` | 320×320 | 22 KB | 21 KB | -3% |
| `art/retrato-barbaro.webp` | 320×320 | 21 KB | 20 KB | -5% |
| `art/retrato-bardo.webp` | 320×320 | 20 KB | 19 KB | -7% |
| `art/retrato-cavaleiro.webp` | 320×320 | 22 KB | 21 KB | -5% |
| `art/retrato-cleriga.webp` | 320×320 | 20 KB | 19 KB | -6% |
| `art/retrato-draconato.webp` | 320×320 | 21 KB | 20 KB | -4% |
| `art/retrato-elfa.webp` | 320×320 | 19 KB | 18 KB | -3% |
| `art/retrato-goblin.webp` | 320×320 | 18 KB | 17 KB | -3% |
| `art/retrato-ladina.webp` | 320×320 | 14 KB | 13 KB | -6% |
| `art/retrato-mago.webp` | 320×320 | 21 KB | 20 KB | -3% |
| `art/retrato-necromante.webp` | 320×320 | 16 KB | 15 KB | -5% |
| `art/retrato-orc.webp` | 320×320 | 19 KB | 18 KB | -4% |
| `floresta.jpg` | 1280×853 | 268 KB | 245 KB | -9% |
| `icon-192.png` | 192×192 | 27 KB | 14 KB | -49% |
| `icon-512.png` | 512×512 | 142 KB | 35 KB | -75% |
| `icon.webp` | 256×256 | 28 KB | 5 KB | -82% |
| `masmorra.jpg` | 1280×720 | 176 KB | 170 KB | -4% |
| `taverna.jpg` | 1280×640 | 200 KB | 190 KB | -5% |
| `token-anao.jpg` | 320×320 | 22 KB | 23 KB | +3% |
| `token-cavaleiro.jpg` | 320×320 | 21 KB | 22 KB | +4% |
| `token-cleriga.jpg` | 320×320 | 22 KB | 22 KB | -1% |
| `token-dragao.jpg` | 320×320 | 23 KB | 22 KB | -4% |
| `token-elfa.jpg` | 320×320 | 23 KB | 23 KB | +2% |
| `token-esqueleto.jpg` | 320×320 | 21 KB | 21 KB | +2% |
| `token-goblin.jpg` | 320×320 | 21 KB | 21 KB | -1% |
| `token-ladino.jpg` | 320×320 | 17 KB | 19 KB | +11% |
| `token-mago.jpg` | 320×320 | 21 KB | 22 KB | +3% |

Uso real hoje: herói/cenas/mapas/retratos de `assets/art/` são a
vitrine, os fundos de painel, as sugestões de token e as cenas de
demonstração. Dos legados, só `token-cavaleiro.jpg` tem referência no
`src/` (fallback do caderno); o resto é compatibilidade com campanhas
salvas — tratar e manter, não apagar.

## Plano para o nível profissional (próximas entregas de arte)

Tratamento aproxima; não substitui arte sob medida. Em ordem de
impacto, com especificação fechada para gerar/encomendar sem retrabalho:

1. **Herói definitivo com o Ryn** (1920×960 + versão celular 1080×1350):
   mesmo portal de pedra e musgo, vale ao fundo, lanternas de cobre e
   o Ryn pixel art pequeno no portal, olhos brancos como único branco
   puro, filete de luz roxa no arco. Metade esquerda escura e calma
   para o título. É a imagem que vende o app inteiro.
2. **Cenas em série fechada** (6× 1600×900): cidade, mansão, ritual,
   taverna + floresta profunda e porto — mesma hora do dia (entardecer
   fechando), mesma lente, paleta travada na identidade, sem texto.
   Substituem as 4 atuais e os 3 fundos legados de uma vez.
3. **Mapas vivos em resolução de tabuleiro** (1536×1536, grade
   implícita de 12×12 ou 16×16 declarada no nome/registro): refazer
   os 8 quadrados e alinhar o porto ao mesmo formato, cada um com
   variantes manhã/entardecer/noite do mesmo desenho e camadas de
   clima (chuva, névoa, neve, brasas) reutilizáveis. Valor médio
   escuro o bastante para token e grid respirarem; biomas claros
   (neve/deserto) em versão entardecer, não meio-dia.
3b. **Kit de documentos** (carta, pergaminho, livro com capa, mapa de
   tesouro, cartaz; 1200×1600 ou 1600×1200 conforme o objeto): papel
   escuro da casa, selo de cobre, roxo só no documento-joia. Entra
   junto dos mapas vivos porque é o outro pilar de imersão.
4. **Elenco único retrato=token**: os 12 retratos viram também os
   tokens (recorte circular do mesmo rosto), aposentando o elenco
   legado divergente; somar 6 monstros (dragão, esqueleto e cia. no
   mesmo estilo) e o Ryn como token oficial. Fundo de retrato padrão:
   floresta desfocada + luz de cobre lateral, igual para todos.
5. **Sistema de ícones de UI** (SVG, traço 1.8, cantos arredondados,
   cobre sobre floresta; roxo só no estado ativo): mapa, token, dado,
   ficha, chat, plugins, caderno, mestre, ocultar tabuleiro. Hoje a UI
   mistura emoji e glifo — é o que mais entrega "iniciante" no uso.
6. **Estados vazios e micro-arte**: tabuleiro oculto (cortina com o
   Ryn espiando), sala vazia, sem mapa, erro de conexão — ilustração
   pequena e simpática em vez de texto seco. É onde os grandes VTTs
   ganham carinho sem gastar em pintura grande.
7. **Texturas da casa**: papel/pergaminho escuro, couro verde, grão de
   pedra do portal — tiles leves (≤40 KB) para painéis e fichas, no
   lugar de gradiente puro. Tipografia própria hospedada entra aqui
   também (título com caráter, corpo legível no celular).

Critério de aceite de cada entrega: lado a lado com o herói sem
estranhar cor nem luz; legível a 56 px (token) e a 360 px de largura
(celular); roxo presente no máximo como joia; arquivo WebP dentro do
orçamento (herói ≤180 KB, cena ≤120 KB, mapa ≤220 KB, retrato/token
≤30 KB) e `npm run encode:assets` + `test:acabamento` verdes.

## O que ainda falta (honesto)

- As pinturas continuam sendo o acervo reaproveitado, agora coerente —
  não é ainda uma identidade ilustrada sob medida como a dos grandes.
  O salto de verdade são os itens 1–5 do plano, que pedem geração/
  encomenda de arte nova e o olho do Cauã aprovando o Ryn no herói.
- Mapas 768×768 seguem macios no zoom; só arte nova resolve.
- Olhar em aparelho real (celular + PC) depois desta graduação: aqui
  a prova foi folha de contato e teste automatizado, não uso real.
