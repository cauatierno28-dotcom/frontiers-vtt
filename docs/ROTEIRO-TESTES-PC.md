# Roteiro de testes no PC — Frontiers VTT

Para o Cauã fazer quando chegar no PC. É só testar: o projeto já está
construído e com testes automáticos verdes (frentes 1 a 8).

## 1. Visual (5 minutos)

1. Rode `npm run dev:server` na pasta do projeto e abra
   `http://localhost:5173`.
2. Olhe a página inicial: herói, botões de demonstração/criar/entrar,
   recursos com imagens, como funciona, perguntas e novidades.
   Role até o fim e confira se nada quebra ou sobrepõe.
3. Clique em **Jogar a demonstração**: "A casa das bombas" abre sem
   conta e aparece o guia do que tocar primeiro. Siga o guia:
   arraste os heróis, role um d20, monte uma barrinha com o +,
   oculte e mostre o tabuleiro. Feche o guia.
4. Abra a mesma página no celular (mesma rede, pelo IP do PC) e
   repita rápido: botões grandes, nada cortado, mesa limpa.
5. Anote qualquer coisa feia, apertada ou confusa — é ajuste fino,
   não reconstrução.

## 2. Publicar na nuvem (15 minutos, uma vez só)

Siga `docs/PUBLICAR-NA-NUVEM.md`. Resumo:

1. Crie o repositório privado `frontiers-vtt` em github.com/new
   (sem inicializar) e arraste o conteúdo do projeto
   (`src`, `server`, `assets`, `tools`, `docs`, `package.json`,
   `README.md`, `render.yaml`). Não precisa `dist/` nem
   `node_modules/`.
2. Na Railway (grátis), entre com o GitHub, **New Project → Deploy
   from GitHub repo** e escolha `frontiers-vtt`.
   Build: `npm run build` · Start: `npm start`.
3. Adicione o **volume** montado em `/data` e a variável
   `DATA_DIR=/data` (é onde a campanha mora).
4. **Settings → Networking → Generate Domain** e abra o endereço.
   A primeira visita após dormir pode demorar alguns segundos.
5. Crie a sala, guarde a chave do mestre e mande o link permanente
   (`/sala/CODIGO`) no grupo.

## 3. Multiplayer com amigos (uma sessão curta)

1. Cada amigo abre o link no próprio aparelho e rede: um no Wi-Fi,
   outro no 4G/5G, um no PC e outro no celular.
2. Quem for mestrar entra como mestre; os outros com código e nome.
3. Testem juntos, marcando o que falhar:
   - [ ] Todo mundo caiu no mesmo mapa, sem cadastro
   - [ ] Mover a própria peça aparece para os outros sem delay estranho
   - [ ] Rolagem de dados: face de cima igual ao resultado, registro igual para todos
   - [ ] Ocultar o tabuleiro: jogador não vê mapa, token nem a próxima sala
   - [ ] Mostrar de novo: a cena nova aparece de uma vez
   - [ ] Porta fechada bloqueia a visão; abrir a porta libera
   - [ ] Documento entregue só para uma pessoa não aparece para os outros
   - [ ] Fechar e reabrir o navegador: campanha e fichas continuam lá
   - [ ] Celular mais fraco do grupo: abertura e rolagem sem travar
4. Anote aparelho, rede e o que aconteceu em cada falha. Com isso a
   gente corrige mirando o problema real, sem chute.

## Depois do teste

- Ajustes visuais e de fluxo a partir do que vocês sentirem jogando.
- Frente opcional de sistemas (compêndio do Gênesis, automação de
  combate) só se a mesa sentir falta.
- Atualizar o site publicado é só enviar os arquivos novos ao
  GitHub: a hospedagem republica sozinha e a campanha continua salva.
