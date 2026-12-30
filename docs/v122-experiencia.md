# Frontiers v122 — Experiência e polimento

## Escopo
- Identidade visual unificada sem reescrever a navegação: página inicial, controles, painel, fichas, dados, iniciativa e estados de interação. Galáxia vetorial original no palco, sem alterar o mapa importado ou coordenadas, com alternativa de modo leve.
- Apontar: rAF local, interpolação visual remota, limite de 4 amostras/s na rede, limpeza de amostra antiga na troca de sala/cena/camada e filtro de cortina/camada secreta preservado. A tela continua dependente do aparelho; não se promete 60 FPS mínimos em todos os computadores.
- Névoa: fluxo do mestre com ações nomeadas, tamanhos em casas, prévia local, desfazer recorte confirmado, guias separados, modos e status claros. Prévia não é simulação de permissões. A névoa continua sendo ocultação visual, não criptografia ponta a ponta do mapa.
- Estúdio: modo rápido interpreta combinações suportadas de elemento, cor, quantidade, molde, detalhes e restrições. A prévia, paleta, fases e quantidade podem ser revisadas/editadas antes do lançamento. Quando a geração avançada não está configurada, o modo rápido continua local/determinístico, sem prometer um modelo externo. Pedidos sem correspondência suficiente devem devolver orientação em vez de efeito enganoso. 
- SFX de interface são opcionais e locais por aparelho, desligados por padrão; não tocam para outros jogadores. Sons do VFX continuam respeitando as preferências do jogador e desbloqueio de áudio do navegador.

## Compatibilidade e publicação
O código mantém autenticação de lugar, autorização por papel, uploads validados, persistência durável, backup e formato v2 preservados. Sem mudança no formato de dados das campanhas. O processo protege o arquivo de mesas antes da nova versão. Não substitua a branch de produção por uma branch divergente.

## Testes
- `npm test`: regressões de identidade, dados, uploads, persistência, estresse e novas verificações v122.
- `CHROMIUM_BIN=/caminho/chromium node tools/test-v122-browser.cjs`: duas sessões de teste isoladas + celular emulado (requer Playwright).
- `CHROMIUM_BIN=/caminho/chromium node tools/test-v121-browser.cjs`: regressão UI, vida, ficha, reconexão, arraste móvel.
- `FRONTIERS_V121_DIR=/caminho/v121 node tools/test-v121-v122-migration.mjs`: 47 mesas sintéticas, cópia anterior idêntica e recuperação após interrupção (v121 precisa ter suas dependências).
- Medições de rAF e sincronização realizadas localmente não equivalem a uma medição no dispositivo do jogador ou latência Railway.
