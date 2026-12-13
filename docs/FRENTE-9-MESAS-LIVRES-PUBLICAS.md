# Frente 9 — Mesas livres sem sistema + mesas públicas abertas

Decisão do Cauã (13/12/2026): ele não quer botar nada no Gênesis.
São os dois: **mesas livres sem sistema** e **mesas públicas abertas**.

## Mesas livres (padrão)

- Criar sala não pede sistema: a mesa nasce **livre**, sem regra,
  catálogo, compêndio nem automação imposta. O grupo joga do jeito dele.
- Sistema virou opção escondida em "Usar um sistema (opcional)" na
  criação da sala, com "Mesa livre (sem sistema)" já selecionado.
  Nada é cobrado: nenhum nome de povo/classe/caminho, nenhum conteúdo.
- A ficha nasce em branco com o **+** (barra, símbolos, contador,
  atributo com dado, texto livre). Modelos rápidos genéricos e sem
  regra: **Personagem simples**, **Criatura simples** e **Mesa vazia**.
  O modelo da foto e Exploração continuam; "Gênesis combate" ficou
  atrás de "Sistema (opcional)".
- Dados livres estilo Owlbear, mapa, tokens de foto, chat, quadro e
  plugins como estavam. A demonstração também é mesa livre.
- Diagonal da grade nasce euclidiana (neutra); a regra de diagonal de
  sistema é opção no seletor.

## Mesas públicas abertas

- **Privada é o padrão.** Mesa só aparece na lista pública se o mestre
  abrir, em **Mais → Mesa pública** dentro da mesa, com descrição e
  limite de vagas públicas (1 a 50).
- A página inicial mostra **Mesas públicas abertas**: nome, descrição,
  quantas pessoas estão na mesa, vagas ocupadas/livres e se o
  tabuleiro está oculto. Qualquer pessoa entra com o nome, como
  **jogador** ou **espectador** (assistir), sem conta.
- Vaga conta quem entrou pela lista pública. Mesa lotada recusa nova
  entrada pública. Reconectar com a mesma identidade não ocupa outra vaga.
- O mestre pode **expulsar** qualquer pessoa da mesa (quem foi expulso
  não volta, nem pela lista nem por código) e **fechar para o público**
  a qualquer momento: quem entrou pela lista sai na hora; membros e
  quem entrou por código/convite continuam.
- Segurança igual à mesa privada: entrar pelo público **não** dá acesso
  a preparação secreta, cena secreta, token oculto, documento não
  entregue nem notas do mestre — o servidor filtra por destinatário
  antes de enviar. Cortina fechada esconde o tabuleiro inteiro também
  do público. Espectador não rola nem mexe.

## Rotas novas no servidor

- `GET /api/public-rooms` — lista pública (só nome, descrição, pessoas, vagas).
- `POST /api/rooms/:code/join` com `{public:true, role:'jogador'|'espectador'}`
  — entrada pela lista, com vaga e bloqueio de expulso.
- `PUT /api/rooms/:code/public` (mestre) — `{open, maxPlayers, description}`.
- `POST /api/rooms/:code/kick` (mestre) — `{playerId}` expulsa e bloqueia retorno.
- Evento SSE `kicked` avisa o aparelho de quem saiu; o cliente volta
  para a página inicial com o motivo.

## Compatibilidade

Mesas e campanhas existentes continuam abrindo; mesa antiga sem campo
público é tratada como privada. Contas, convites, sigilo, cortina e
servidor intactos. Sem servidor (arquivo local/estático), a lista
pública avisa que aparece ao publicar, e a mesa segue privada por código.

## Testes

`npm run test:mesas` — 25 verificações: padrão livre no bundle, ficha
em branco e modelos livres, mesa nasce privada e fora da lista,
abrir com 1 vaga, lista sem segredo, segundo usuário entrando pela
lista como jogador, sigilo da preparação, rolagem oficial livre,
lotação, cortina para o público, expulsão com sessão invalidada e
retorno bloqueado, espectador sem rolar, fechamento tirando quem
entrou pela lista e código privado continuando a funcionar.
Suítes anteriores verdes.

## Limites honestos

- Multiplayer entre aparelhos reais em redes distintas segue não
  medido (segundo usuário simulado via API local); publicação continua
  para quando o Cauã chegar no PC.
- A lista pública não tem busca, categorias nem moderação global:
  é a lista das mesas abertas neste servidor. Denúncia e bloqueio
  global ficam para quando houver mesas públicas de verdade em uso.
- Vaga pública é por identidade do navegador/conta; trocar de aparelho
  sem conta conta como outra pessoa.
