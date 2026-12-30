# Frontiers v123 — Grade e enquadramento da mesa

## O que mudou
- A área jogável voltou a ser opaca, cinza-grafite, com grade legível. Uma textura discreta em movimento fica apenas atrás do retângulo do mapa. Sem imagem de galáxia; a animação usa passos lentos e pausa durante interações, no Modo Leve ou com movimento reduzido.
- Importar mapa: análise automática das linhas nos dois eixos, preservando tamanho fracionário e deslocamentos. O detector trabalha com várias larguras de linha, texturas de baixo contraste, áreas recortadas e mapas estreitos. A prévia já recebe a sugestão de tamanho e posição; as dimensões de exportação do Dungeon Scrawl e a geometria UVTT continuam suportadas.
- Arrastar um arquivo de mapa sobre a mesa abre a mesma prévia, apenas para o mestre. A cena atual só muda quando o mestre confirma abrir a nova cena. É possível salvar como cena para uso posterior.
- Quando não houver uma grade quadrada reconhecível, não se anuncia alinhamento visual confirmado. A grade padrão, o número de colunas ou dois pontos conhecidos (inclusive separados por várias casas) permitem ajustar rapidamente. Os campos numéricos ficam recolhidos em Ajuste fino.
- Sem mudança de formato dos dados da mesa, de permissões ou de dependências de produção. O carregamento da nova versão cria o backup habitual.

## Validação
- npm test: suíte v122 e testes determinísticos de detecção, casos negativos, mapa 4K redimensionado, nome Dungeon Scrawl e UVTT.
- tools/test-v123-grid-browser.cjs: importação real de imagem, ajuste automático em mapa renomeado e recortado, sincronização com jogador, segurança do arraste, alternativa sem grade, importador móvel.
- tools/test-v123-surround-browser.cjs: comparação de pixels, pan/zoom, PNG com transparência, Modo Leve, movimento reduzido e telefone emulado.
- tools/test-v122-browser.cjs: regressão de mesa, Apontar, névoa, Estúdio e móvel.
- tools/test-v122-v123-migration.mjs (FRONTIERS_V122_DIR): migração de 47 salas sintéticas com backup, credenciais, registros e recuperação de interrupção.
- Testes locais de Chromium e imagens de teste não certificam todos os mapas ou dispositivos físicos.
