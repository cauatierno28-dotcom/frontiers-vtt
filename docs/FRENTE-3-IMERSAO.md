# Frente 3 — Gráficos e imersão

Inspirada no nível de imersão de VTTs brasileiros como o Dark Age,
sem copiar código nem arte de ninguém. Identidade verde-escura e
cobre, tela limpa, tudo numa aba só: **Imersão** no trilho lateral.

## O que entrou

- **Mapa importado jogável**: o mestre desenha paredes, portas,
  janelas e passagens secretas arrastando sobre a foto do mapa.
  Porta fechada bloqueia a visão, janela deixa ver, passagem
  secreta só o mestre enxerga até revelar. Jogador abre/fecha
  porta tocando nela — no servidor, a ação é validada lá.
- **Visão dinâmica**: escuridão fora do alcance dos tokens e das
  luzes, com polígono de visão recortado pelas paredes (raycast).
  O mestre vê uma sombra leve; o jogador, só o que alcança.
- **Hora do dia e clima sincronizados**: manhã, tarde e noite
  mudam a luz ambiente; chuva, névoa e neve animados, leves e
  desligáveis, respeitando redução de movimento.
- **Documentos que folheiam**: livro com capa, carta e pergaminho,
  páginas separadas por `---`, entrega para a mesa toda ou só
  para uma pessoa. Documento não entregue ou de outra pessoa
  não viaja para o jogador — o servidor filtra antes de enviar.
- **Objetos vivos**: fogueira e lanterna iluminam em volta e a
  fogueira tem som com volume por distância do seu token.
  **Portais** movem a peça de quem usa, validados no servidor.
  **Telhado/copa** some sozinho quando um token passa embaixo.
- **Câmeras**: de cima (desenhar e jogar), aérea e isométrica
  (apreciar a cena), sem complicar a tela.

## Sigilo

O servidor filtra o estado por destinatário: documento secreto,
passagem secreta não revelada e objeto/portal secreto nunca são
enviados ao jogador. Com o tabuleiro inteiro oculto, nada da
imersão viaja. Testado em `npm run test:server`.

## Testes

- `npm run test:immersion` — geometria da visão: parede bloqueia,
  janela deixa ver, porta fechada/aberta, passagem secreta e
  polígono parando na parede.
- `npm run test:server` — dois clientes simulados, sigilo de
  documento e passagem, porta e portal pela autoridade do
  servidor, hora/clima sincronizando, salvar e recuperar após
  reiniciar.
- `npm test` — build e sintaxe de tudo.

## Limites honestos

- Multiplayer entre aparelhos reais em redes distintas, seis
  jogadores e toque físico seguem sem medição.
- A visão dinâmica vale sobre o mapa importado da camada Plus;
  o mapa interno do bundle compilado continua como estava.
- Câmera isométrica é visual: desenhar paredes fica preciso
  na câmera de cima.
- Som de objeto usa o SoundPad gerado; música própria em loop
  continua no plugin de música.
