# Frontiers v124 — Compositor de VFX

## Experiência
- O botão Criar VFX abre um compositor único. O antigo rótulo “modo rápido” e a sugestão de carregar o exemplo pronto foram substituídos por **Compor VFX** e **Criar do zero**.
- O diretor interpreta ações, elementos, formas, quantidades, trajetórias, posições e fases. Combina camadas em vez de pesquisar uma magia em um catálogo. Exemplo: portal roxo na origem; depois três lanças de gelo azul em espiral; depois seis borboletas douradas. Cada etapa é um desenho procedural original com paleta e tempo próprios.
- Novo repertório de geometria: feixe, cone, círculo rúnico, vórtice, órbita, portal, dispersão e figura, além dos gestos anteriores. Silhuetas reconhecíveis: orbe, lança, crescente, estrela, cristal, pétala, runa, hexágono, círculo, chama, borboleta, pena, asa, crânio e olho.
- Editor permite criar, nomear, adicionar, remover e ajustar camadas, cor independente, material, tamanho, quantidade, movimento, posição, duração e opções compatíveis. Controle de tempo da prévia permite inspecionar cada momento. Até 9 camadas, duração base 600–6000ms e peso 36. Formas de conjuração, cone, portal e vórtice são únicas por camada; para outra, adicione uma camada.
- O palco é privado; efeitos só aparecem para outras pessoas ao confirmar a mira e escopo. A barra de mira reutiliza as regras vigentes de visão, permissões e sincronização. O mestre pode guardar versões ajustadas na mesa; outros usuários podem guardar localmente, e a criação por texto já entra na biblioteca da mesa.

## Limites e compatibilidade
O compositor é procedural, não uma IA de vídeo/imagem de propósito geral. Não precisa de chave nem envia descrições para modelos externos. Não promete desenhar qualquer criatura, figura ou trajetória imaginada: descrições fora da gramática podem precisar de ajuste de camadas. A integração externa anterior permanece isolada, não configurada no serviço e não utilizada neste fluxo. Não há chamada a uma API paga. O esquema v1 de efeitos antigos continua disponível e legível; as novas receitas v2 possuem estilos independentes por camada. Depois que houver VFX v2 gravados, não faça rollback para uma release que interprete somente v1 sem preservar/converter essas receitas. O formato principal das mesas continua o mesmo e há backup no upgrade.

## Validação
- npm test: regressões v123 e testes de composição, geometria, exclusões, cores, timing, distância, validação e leitura de receitas v1.
- tools/test-v122-studio-browser.cjs: ajustes, segurança da prévia, tela em retrato e movimento reduzido.
- tools/test-v124-composer-browser.cjs: descrição de portal/lanças/borboletas, sete silhuetas distintas com mesma paleta, timeline, edição por camada, salvamento e lançamento real entre dois clientes Chromium.
- tools/test-v123-v124-migration.mjs: 47 mesas sintéticas, backup idêntico, sem alteração no boot, receitas v1/v2 preservadas após queda forçada.
- Testes realizados em ambiente de QA isolado, não em mesas de produção. FPS real e compatibilidade em todos os dispositivos não foram certificados.
