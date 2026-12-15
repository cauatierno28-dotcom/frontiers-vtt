# Frontiers v68: dados, névoa e VFX na mesa

- **Dados:** colisor convexo, perfis de material e sons ligados aos impactos. Lotes animados grandes (19–64 corpos físicos, cada D100 conta como dois) preparam a trajetória em um Web Worker; acima disso existe um modo visual simplificado. O servidor continua decidindo todas as rolagens. A preferência local Normal, Rápida ou Só resultado não muda a matemática.
- **Névoa:** pincel contínuo, fila com repetição segura e preparo de salas nomeadas. O mestre pode revelar ou recobrir cada sala com um clique. Mapas importados e regiões do mapa-múndi mantêm suas próprias máscaras. Um gesto pendente continua vinculado à cena onde foi desenhado.
- **VFX:** a biblioteca mantém origem e destino em coordenadas do mapa. O mestre pode aplicar um efeito fixo no mapa ou a um token, com visibilidade configurável, expiração por tempo ou remoção manual. Há favoritos rápidos que não disparam o efeito ao selecionar.
- **Câmera:** jogadores que escolherem seguir o mestre recebem o mesmo centro e zoom relativo, inclusive com telas de proporções diferentes. É possível parar de seguir a qualquer momento.
- **Salvamento:** o servidor grava atomicamente e protege um arquivo ilegível contra sobrescrita. O procedimento de teste e restauração está em [ARMAZENAMENTO.md](ARMAZENAMENTO.md).

Para revisão local: `npm test`; os testes visuais em `tools/test-*-browser.cjs` usam Chromium e Playwright. As verificações cobrem 100 resultados percentuais, lotes mistos, permissões, reinício, exportação/importação, expiração de efeitos e layouts móvel/desktop. São testes no ambiente de desenvolvimento, não certificação de taxa de quadros em aparelhos reais.

Ainda não concluído: edição avançada de regiões e iluminação, barra geral de macros/habilidades, efeitos por turno ou condição, revisão individual de todas as skins, canais adicionais de áudio e benchmark em hardware real. As regras do RPG continuam as mesmas.
