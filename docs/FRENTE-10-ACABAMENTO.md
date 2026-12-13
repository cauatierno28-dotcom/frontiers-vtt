# Frente 10 — Beleza, elegância e acabamento profissional

Decisão do Cauã: não parar, melhorar até o nível visual do Cobalto e
do Dark Age, sem copiar arte nem código deles. Direção própria:
floresta profunda, cobre quente e o roxo do Ryn como joia.

## Artes no site publicado (o problema principal)
O repositório no GitHub só tinha arquivos de texto, então o site na
Railway estava sem nenhuma arte. Agora as 41 imagens viajam como
texto: `assets-b64/<caminho>.b64.txt` + `assets-b64/indice.json`,
gerados por `npm run encode:assets`. O build restaura qualquer
imagem que faltar em `dist/assets/` a partir do texto. Resultado:
subir só texto ao GitHub republica o site completo, com arte.
Teste simula o repositório sem imagens e confere as 41 restauradas,
idênticas às originais.

Artes otimizadas antes de embutir: mapas grandes e tokens
recomprimidos, arte total de 6,2 MB para 2,6 MB, sem perda visível
no uso. Carregamento continua preguiçoso fora do herói.

Correção junto: URLs de arte em `02-premium.css` apontavam para
`css/assets/...` (404); agora são `../assets/...`, então os fundos
pintados dos cartões e cabeçalhos de painel aparecem de verdade.

## Direção de arte (src/styles/18-acabamento.css)
Camada final que refina tudo sem mudar o uso:
- Paleta e tokens únicos, fundo com brilhos roxo/verde discretos,
  vidro escuro com blur, bordas de luz cobre, sombras fundas.
- Página inicial vitrine: navegação fixa de vidro com sublinhado
  animado, herói maior com título em degradê dourado e selos
  (grátis, sem cadastro, mesa livre, celular e PC), cartões de
  recurso com elevação e zoom suave da arte, mesas públicas com
  faixa colorida, seções com respiro e régua cobre-roxo.
- Mesa jogável: tabuleiro como palco emoldurado com vinheta,
  tokens com sombra e anel, nome em cápsula de vidro, barra de
  vida com degradê, navegação de painéis em cápsulas, gaveta de
  vidro, chat e turno destacados, trilho/folha/bandeja no mesmo
  material.
- Botões e campos com profundidade, hover que levanta, foco
  dourado visível, ficha das barrinhas com trilho afundado e
  preenchimento suave.
- Microanimações com curva suave; redução de movimento do sistema
  e manual respeitadas. Celular com ajustes próprios.

## Medição e testes
- Abertura: 734.795 bytes bloqueando, 215.949 com gzip (a camada
  nova custa ~7 KB gzip; o herói continua a única arte da abertura).
- `npm run test:acabamento`: 13/13, incluindo simulação do GitHub
  só com texto. Suítes anteriores todas verdes.

## O que ainda falta para o nível deles (honesto)
- Olhar visual real no navegador/celular e ajuste fino a partir
  dele; aqui o visual foi provado por teste, não por olho.
- Arte sob medida para cada tela (hoje reaproveitamos o acervo
  pintado do projeto, que é bom, mas não é uma identidade
  ilustrada completa como a deles).
- Microinterações mais ricas (transições entre telas, dados com
  presença maior) e tipografia própria hospedada.
- Uso real com amigos: é ele que mostra onde o acabamento ainda
  tropeça.
