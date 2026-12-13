# Frente 7 (nova) — Núcleo próprio no lugar do bundle compilado

A antiga Frente 7 (sistemas e conteúdo) foi pausada pelo Cauã como
opcional. Esta frente reconstrói o núcleo antigo da mesa — o bundle
React compilado de 821.870 bytes — em componentes próprios, leves e
editáveis, preservando comportamento principal e dados salvos.

## Inventário do que o bundle fazia

Levantado das strings e do formato de estado do bundle
(`frontiers-amigos-completo-v2`, campanhas com `state.scenes[]`,
tokens em coordenadas de grade `cols`/`rows`, `log`, `initiative`,
`boardCards`, `quests`, `handouts`, `trackers`, `frontiers` com
segredos do mestre):

| Área do bundle | Onde vive agora |
|---|---|
| Tela inicial: criar sala, entrar com código, demonstração, minhas mesas, lixeira, importar/exportar | `src/nucleo/25-landing-e-sessao.js` |
| Tabuleiro: mapa da cena, grade, tokens arrastáveis, seleção, PV, condições, névoa, desenhos, ping, zoom | `src/nucleo/26-tabuleiro.js` |
| Painel Combate: iniciativa, turno, rodada, ataque/dano | `src/nucleo/27-paineis.js` |
| Painel Fichas: ficha por personagem, atributos, ataques, campos | `src/nucleo/27-paineis.js` (+ Minha mesa da camada Plus) |
| Painel Cenas: criar/renomear/trocar cena, mapa, grade, névoa | `src/nucleo/27-paineis.js` (+ Imersão/Preparação) |
| Painel Chat: mensagens da mesa e só para o mestre | `src/nucleo/27-paineis.js` |
| Painel Mais: quadro do mestre, missões, relógio do mundo, salvar/exportar, presença, sair | `src/nucleo/27-paineis.js` |
| Estado, migração de campanhas antigas, demonstração, filtro de sigilo | `src/nucleo/24-estado-e-migracao.js` |
| Sincronização nuvem/PeerJS, cortina, integração com a camada Plus | `src/nucleo/28-integracao.js` |
| Dados, ficha das barrinhas, tokens de foto, grids, imersão, contas, facilidade, preparação, plugins | camada Frontiers Plus (já era código próprio) |

## Compatibilidade

- Campanhas antigas abrem como estão: mesmo `localStorage`
  (`frontiers-amigos-completo-v2`, `vtt-gmkeys`, `vtt-last-campaign`,
  `vtt-identity`), mesmo formato de cena/token. A normalização só
  completa campos faltando e **preserva campos desconhecidos**.
- Importação aceita os formatos antigos: campanha atual,
  backup privado, formato anterior dos amigos (`tokens` + `campaign`)
  e formato antigo (`actors`).
- No servidor, o estado do núcleo viaja em `state.core` e é filtrado
  por papel: jogador/espectador não recebem cenas em preparação,
  tokens ocultos, notas do mestre, pistas não reveladas, artigos
  secretos nem o `completo` bruto. Com a cortina fechada, nada do
  tabuleiro viaja (regra que já existia).
- O bundle antigo fica guardado em `referencia/app-bundle-legado.js`,
  fora do caminho de carregamento, como referência/backup.

## O que ficou de fora (registro explícito)

Equivalência total com cada tela do bundle não foi fingida. Ficou de
fora, por já existir equivalente na camada Plus ou por ser opcional:

- Scene cinematográfica, narrativa dirigida e editor de cenário na
  navegação — removidos a pedido do Cauã (dados preservados).
- Wiki/atlas/investigação/acervo do bundle — substituídos por
  Preparação (atlas, caderno por trecho, biblioteca) e Imersão
  (documentos que folheiam).
- Playlists geradas e soundboard do bundle — substituídos por
  plugins/extensões e música em loop da camada Plus.
- Aparência detalhada do bundle (molduras, partículas, vinheta) —
  substituída pelos temas por pessoa da Frente 5.
- Avaliação com nota fixa e download de avaliação — removidos;
  valem os testes de aceitação.
- Gênesis completo do bundle (oficina, forro, margem na tela) —
  regras preservadas nos dados da ficha; a frente de sistemas e
  conteúdo segue opcional, como o Cauã decidiu.

## Medição

Antes (Frente 6): 1.524.249 bytes bloqueando a primeira tela,
436.937 bytes com gzip. Depois: ver `npm run measure:open` e o
relatório da entrega. O bundle (821.870 B) e o Tailwind (63.671 B)
saíram da abertura; o núcleo próprio entra nos módulos 24–28.
