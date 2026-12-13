# Frente 6 — Preparação do mestre estilo Dark Age

Preparação é ferramenta do mestre, não narrativa pronta. Tudo nasce
secreto e só aparece para a mesa quando o mestre publica, entrega ou
revela. A aba **Preparação** entra no trilho lateral; para jogador e
espectador ela vira **Cena**, mostrando só o que foi revelado.

## O que entrou

### Editor de mapas
- O editor de cenário que estava dormente voltou dentro da
  Preparação: terrenos texturizados (16), objetos pintados (38) com
  variação por semente, escala e rotação, pincéis, balde, retângulo,
  linha, rótulos, área de efeito, desfazer/refazer e gerador pronto
  (masmorra, taverna, floresta, vila, caverna).
- Pincéis rápidos: floresta (carimbo de árvore espalhado), água,
  caminho e grama.
- Camadas ligáveis (terreno, objetos, paredes, rótulos) e grade
  customizável completa: formato quadrado/hexagonal/livre, colunas,
  linhas, tamanho da casa, origem, rotação, cor, espessura,
  transparência, traço, escala, unidade, diagonais e calibração de
  mapa importado.
- **Salvar como mapa jogável**: renderiza o desenho, publica como
  mapa da mesa com a grade acompanhando e converte paredes/portas do
  editor em segmentos da visão dinâmica da Frente 3. Fogueiras,
  tochas, lareiras, cristais e altares viram objetos de luz. Com a
  cortina fechada, tudo é preparado em segredo.
- **Importação Universal VTT** (`.dd2vtt`, `.uvtt`, `.json`): lê
  `line_of_sight`, `objects_line_of_sight`, `portals`, `lights`,
  resolução/grade e imagem embutida em base64, convertendo para
  paredes/portas/luzes da imersão.

### Atlas aninhado
- Lugares dentro de lugares (império → cidade → taverna/masmorra),
  com navegação por clique e migalhas de pão.
- Cada lugar guarda imagem própria, notas secretas do mestre e o
  mapa ligado; abrir o mapa ligado volta ao editor naquele cenário.
- Apagar um lugar apaga a subárvore, com confirmação.

### Biblioteca reutilizável da conta
- Fica na conta do mestre, fora de qualquer sala:
  `GET/POST /api/me/library`, `PUT/DELETE /api/me/library/:id` e
  `POST /api/rooms/:code/library/:id/apply`.
- Guarda e reaproveita em outra mesa: mapa (cenário + mapa +
  imersão + tabuleiro), token, documento, encontro, objeto, atlas e
  caderno. Documento reaproveitado nasce guardado, nunca entregue
  sozinho; ids novos evitam colisão; pai do atlas é remapeado.
- Só o dono lê a biblioteca; só o mestre da mesa aplica nela.

### Construtor de encontros
- Grupo de criaturas com quantidade, PV, defesa, dado/bônus de
  ataque, bônus de iniciativa e imagem opcional.
- **Colocar no mapa + iniciativa oficial**: spawn em lote em casas
  livres perto do centro, token + PV + ficha ligados por criatura
  (tracker de PV e `sheet` na peça) e iniciativa rolada pela mesma
  porta oficial de dados (`Nd20` + bônus), entrando no painel de
  iniciativa existente.

### Ferramentas de cena
- **Fases até o boss**: nome, fase atual/total, notas secretas e
  visibilidade para a mesa (a mesa vê só nome e fases).
- **Cadeado com senha**: a senha nunca fica no estado público; o
  servidor guarda scrypt+salt (`POST/GET/DELETE
  /api/rooms/:code/locks`, `POST .../locks/:id/attempt`), com dica
  pública, limite de tentativas, espectador sem tentar e conteúdo
  revelado só para quem abriu.
- **Tarô**: 22 arcanos maiores, carta invertida possível, nasce
  secreta e revela quando o mestre quiser.
- **Rumores**: escrever ou gerar, espalhar/recolher.
- **Relógios de progresso**: segmentos, +/−, secreto ou visível.
- **Gerador de nomes** (pessoa, lugar, taverna) e **tabelas
  aleatórias** (rumor, tesouro, encontro, clima, complicação).
  Gerador de cenário pronto continua no editor.

### Caderno do mestre por trecho
- Notas com trechos; cada trecho tem privacidade própria: privado,
  toda a mesa ou só uma pessoa.
- Compartilhar manda só aquele trecho (`S.sharedNotebook`, filtrado
  por destinatário no servidor, e entrega direta no modo local). O
  resto da nota continua secreto.

## Sigilo no servidor

`stateFor` foi endurecido: para jogador/espectador o servidor remove
`plus.prep` inteiro (atlas, encontros, caderno, notas de boss),
cenários não publicados, cartões de narrativa, notas privadas,
tokens não liberados/ocultos, sussurros alheios, PDFs não
compartilhados e o estado completo do app (`completo`). Documentos
não entregues e passagens secretas continuam filtrados como na
Frente 3, e a cortina fechada continua entregando `state: null`.
O que a mesa pode ver mora em `sceneToolsPublic` e
`sharedNotebook`, filtrados por destinatário.

Também foi corrigido o escopo da camada Plus: o fechamento do IIFE
ficava no módulo 18, deixando nuvem/contas/facilidade fora do escopo
do estado da mesa. Agora o escopo fecha no módulo 23, então as
frentes 2 a 6 enxergam o mesmo estado.

## Testes

`npm run test:preparacao` — 54 verificações: lógica pura (atlas,
spawn, tarô, nomes, tabelas, caderno por trecho, conversão de
paredes, Universal VTT), interface ligada e servidor real com
segundo usuário simulado (sigilo da preparação para jogador e
espectador, cortina, biblioteca entre mesas com os 7 tipos,
iniciativa oficial, cadeado com senha errada/certa/espectador e
persistência após reiniciar). Suítes anteriores verdes:
`npm test`, `test:immersion` 7/7, `test:server` 29/29,
`test:accounts` 50/50, `test:facilidade` 30/30.

## Limites honestos

- Multiplayer entre aparelhos reais em redes distintas, seis
  jogadores e toque físico seguem **não medidos**; o segundo usuário
  foi simulado via API local. Publicação continua pendente para
  quando o Cauã chegar no PC.
- Universal VTT foi testado com arquivo sintético no formato aberto;
  variações de exportadores específicos podem trazer campos extras
  ignorados (ex.: notas do mapa, clima do arquivo).
- A biblioteca guarda itens de até 3 MB; mapa com imagem grande pode
  passar disso e precisa ser reduzido antes.
- Cadeado com senha precisa do servidor (nuvem); no modo só
  aparelho do mestre ele avisa e não cria.
- O editor reaproveita o núcleo de cenário existente; reconstruir o
  núcleo compilado da mesa continua sendo frente própria da lista.
