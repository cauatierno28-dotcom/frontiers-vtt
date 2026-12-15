# Revisão da física e ferramentas da mesa

## Decisões

- A referência é a sensação de um dado na bandeja, não o código ou os assets de outro VTT. O [Dice So Nice!](https://foundryvtt.com/packages/dice-so-nice) orienta materiais e impactos; o [Owlbear](https://docs.owlbear.rodeo/docs/fog/) orienta o recorte livre. Para efeitos, [Foundry](https://foundryvtt.com/article/scene-regions/) e [Sequencer](https://foundryvtt.com/packages/sequencer) informam o uso de origem e destino no mapa. A interface e as animações continuam próprias do Frontiers.
- Motor de corpos rígidos [Cannon.js](https://github.com/schteppe/cannon.js) fixado em 0.6.2, distribuído localmente sob MIT, escolhido por carregar sem dependência de CDN e aproveitar as malhas e a renderização WebGL existentes. A simulação é em JavaScript e não promete determinismo bit a bit entre arquiteturas distintas; só o servidor decide o resultado.
- Colisores convexos rodam a 120 Hz, com atrito, rebote e amortecimento próprios por material. A orientação é mapeada por uma simetria da própria malha antes do primeiro quadro, de modo que o pouso mostre a face oficial. Contatos geram sons sintetizados no navegador, com volume individual. Os resultados persistidos, regras, fórmulas, visibilidade e skins permanecem.
- O pincel de névoa passa a ser vetorial, circular, contínuo e independente da grade. São usadas as coordenadas do mundo, e os traços concorrentes no cliente têm fila com IDs idempotentes. A base antiga de células continua a ser exibida. A névoa é uma máscara visual; não substitui a camada secreta ou regras de autorização de objetos.
- Cinco moldes aceitam um destino explícito no mapa e o reproduzem nas coordenadas corretas mesmo quando cada jogador usa um zoom diferente. O painel mantém prévia e lançamento à mão. Os 32 efeitos, oito moldes e 12 receitas anteriores continuam.

## Limites antes de publicar

- A física convexa desta revisão cobre até 18 corpos simultâneos; o D100 usa dois. Acima desse limite a bandeja usa a animação compatível anterior. Falta calibração perceptiva lado a lado no Owlbear em um dispositivo pessoal, e não há promessa de 30/60 FPS em hardware de usuário.
- Esta revisão não conclui as demais solicitações do briefing: cenas de névoa independentes e regiões preparadas editáveis, VFX persistentes e barra de atalhos ampliada, iluminação modular, mudanças de infraestrutura, refação visual completa de todos os materiais e teste prolongado em oito dispositivos.
- A produção **não deve receber um novo deploy** até confirmar cópia e volume do serviço certo. Consulte [o procedimento de proteção](ARMAZENAMENTO.md). A restauração até aqui foi isolada, não no volume de produção.

## Validação da versão em revisão

- `npm test`: 433 verificações HTTP/SSE; 264 pousos convexos inspecionados, incluindo as 100 combinações de D100 (duas peças por combinação), mais comparação determinística na mesma máquina em duas resoluções; 5.184 quadros de famílias VFX e 768 quadros dos moldes. Os formatos mantêm as faces oficiais; rótulos cobertos continuam sendo “?”.
- Chromium headless/SwiftShader em máquina virtual Linux: rolagem mista de oito corpos teve 3,14 s de trajetória calculada e 23 contatos registrados. O total exibido bateu com o servidor. A bandeja mostrou os 7 formatos sem rolar em 1920×1080, 1600×900, 1366×768, 1280×720, 820×1180, 390×844 e 844×390 (antes: 4/7 na última).
- Um ensaio curto de apresentação em software teve mediana entre quadros de 16,7 ms antes e depois, mas P95 de aproximadamente 200 ms antes e 250 ms depois. O novo motor não é uma promessa de fluidez em celular; medir em hardware real continua necessário. Essas foram execuções isoladas, não uma bateria de repetição.
- Duas telas Chromium verificaram o destino idêntico do VFX com zoom diferente, a prévia visível a 360 px e movimento reduzido. O pincel foi testado com raio ao dobrar o zoom, traço rápido, dois gestos antes do primeiro salvar, reenvio idempotente, permissões e reinício. Backup e restauração foram testados com pasta temporária.
