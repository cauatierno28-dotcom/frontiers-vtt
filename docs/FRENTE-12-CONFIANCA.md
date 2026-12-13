# Frente 12 — Confiança: sigilo, histórico, convite e paridade (13/12/2026)

Resposta à avaliação externa de 13/12/2026 (5,5/10, intermediário) e ao pedido
de comparar com Owlbear, Foundry, Dark Age e Cobalto mexendo direto no que
estivesse quebrado. Análise comparativa completa em
`docs/ANALISE-COMPARATIVA-FRENTE-12.md`.

## Bloqueantes corrigidos (com teste de regressão)
1. **Sigilo de rolagem** — histórico/total/recibos gerados por pessoa no
   servidor; reservada só autor+mestre, cega só mestre (autor recebe recibo
   sem total), após salvar/recarregar/reconectar/reiniciar.
2. **Chat não some ao salvar** — mestre aplica eventos confirmados; gravação
   com revisão antiga funde mensagens/peças/portas já confirmadas e devolve
   `preservedMessages`; chat idempotente por id.
3. **Convite por link** — caminhos absolutos; HTML só em rota de página;
   asset inexistente é 404, nunca HTML; `/sw.js` absoluto.
4. **Papel único** — servidor é autoridade (`roleMode/isHost/gmKey` fora do
   estado compartilhado); UI usa `sessionRole()`; jogador/espectador sem
   controles de mestre; espectador leitura.
5. **Cortina opaca** — cena escondida (`visibility:hidden`+`inert`), entrada
   instantânea, cena recebida sob cortina retida até liberar.

## Importantes corrigidos
Token importado entra na cena ao vivo nomeada (jogador também, via
`core-action place` validado no servidor); porta confirmada atualiza
lista/visão do mestre com retry que não inverte o toggle; livro acima da
gaveta com foco preso; tutorial "Rolar 1d20"; iniciativa pelo registro
oficial com `rollId`; barra mobile Mapa/Ficha/Dados/Chat/Mais sem cobrir
cena; login único; Three.js só ao abrir a bandeja (sem preload em idle);
status de salvamento aparelho/sincronizando/confirmado com revisão;
gravação com fsync, erro 503 recuperável sem caminho interno, DATA_DIR
validado na subida; editor rotula rascunho × ao vivo; teste do núcleo não
exige `referencia/` no ZIP.

## Testes
Suítes novas: `tools/test-frente12-servidor.mjs` (75 verificações,
multi-cliente HTTP/SSE), `tools/test-frente12-interface.mjs`,
`tools/test-frente12-mesa.mjs`. Todas as suítes de `tools/` rodadas na
integração.

## Limites honestos
Sem navegador real nem aparelhos/redes distintas nesta frente: multiplayer
real, toque físico, celular fraco e visual em 360/390px seguem sem medição
direta. Banco continua JSON inteiro regravado (com fsync); capacidade e
restauração do volume Railway sem teste. Gaveta ainda desenha sobre mapa
legado enquanto a cena usa `mapUrl` (peças/destino unificados). Preparação
ainda coloca criaturas só na gaveta (legado preservado).
