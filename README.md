# Frontiers VTT — servidor

Mesa virtual livre (sem sistema imposto, sem login), recomeçada do zero em
13/12/2026. Este repositório tem o servidor em `server.mjs`: Node ≥ 18,
**zero dependências**, HTTP + SSE, persistência em um arquivo JSON.
As regras que ele garante vêm de [`docs/LICOES.md`](docs/LICOES.md) — sigilo
por pessoa no servidor, papel confirmado pelo servidor, HTML só em rota de
página, um registro oficial único de rolagem, salvar nunca apaga histórico.

## Como rodar

```bash
npm start          # node server.mjs
npm run dev        # node --watch server.mjs
npm test           # teste multi-cliente (tools/test-servidor.mjs)
```

Variáveis de ambiente:

| Variável     | Padrão          | Para quê                                             |
|--------------|-----------------|------------------------------------------------------|
| `PORT`       | `3000`          | Porta HTTP (`0` = efêmera; a porta real vai no log)  |
| `HOST`       | `0.0.0.0`       | Interface de escuta                                  |
| `DATA_DIR`   | `./data`        | Pasta do arquivo `frontiers-v2.json` (volume)        |
| `PUBLIC_DIR` | `./public`      | Pasta da interface servida (usado pelo teste)        |

Em produção (Railway etc.), aponte `DATA_DIR` para o volume persistente.
A interface fica em `public/` e é servida com caminhos absolutos
(`/css/app.css?v=hash`, `/js/app.js?v=hash`).

## Arquivos e cache

- HTML **só** em `/` e `/sala/CODIGO` (código de 6 caracteres). Qualquer
  outro caminho é arquivo de verdade dentro de `public/` ou **404** —
  nunca HTML de fallback (era isso que travava o link de convite).
- Arquivo com `?v=hash` na URL: `Cache-Control: public, max-age=31536000, immutable`.
- HTML e `sw.js`: `no-cache`, sempre. Sem `?v=`: `no-cache` com `ETag` (304).

## API

Erros têm sempre o formato `{ok:false, error:"mensagem", code:"..."}`.

| Rota | Descrição |
|------|-----------|
| `GET /api/health` | `{ok:true, service:"frontiers-vtt", version:"1.0.0", rooms:N}` |
| `POST /api/rooms` | `{name, memberName?, public?, description?, slots?}` → `201 {code, hostKey, memberId, role:"mestre", revision}`. `public` pode ser `true` ou `{on, description, slots}`. |
| `POST /api/rooms/:code/join` | `{name, hostKey?, spectator?}` → `{memberId, role, revision}`. `hostKey` certo = `mestre`; `spectator:true` = `espectador`; senão `jogador`. Sem login. |
| `GET /api/rooms/:code/state?member=ID` | Estado completo **filtrado para essa pessoa** (campos no topo e também em `.state`). Inclui `revision` (incremental por sala). |
| `GET /api/rooms/:code/events?member=ID` | SSE filtrado por pessoa (ver abaixo). |
| `POST /api/rooms/:code/action` | `{memberId, type, payload, clientId?}` → `{ok:true, type, revision, ...}`. Idempotente por `clientId` (mesmo `clientId` não aplica duas vezes, nem após reiniciar; resposta vem com `duplicate:true`). |
| `GET /api/public-rooms` | `{ok:true, rooms:[{code, name, description, slots, vagas, members, createdAt}]}` — só mesas públicas **com vagas**. `slots` = vagas de jogador (mestre e espectadores não contam); `slots:null` = sem limite. |

Quem não está na sala (ou foi expulso) recebe `403` em `state`, `events` e
`action`. Sala inexistente é `404`.

### Ações (`type` / `payload`)

Só o mestre: `map.set`, `curtain`, `walls.set`, `handout.add`,
`handout.reveal`, `handout.remove`, `weather`, `music`, `public`, `kick` —
jogador tentando recebe `403`. Espectador não executa ação nenhuma (`403`),
só lê estado e SSE.

| Ação | Payload | Observações |
|------|---------|-------------|
| `chat` | `{text}` | Máx. 2000 caracteres. |
| `roll` | `{dice:[{sides,count}], modifier?, mode?, label?, advantage?}` | Sorteio no servidor com `crypto`. `mode`: `publica` (padrão), `reservada`, `cega`. `advantage`: `vantagem`/`desvantagem` (rola o primeiro dado de novo e fica com o melhor/pior; os dois valores vão em `advantageRolls`). Registro único: `total` = soma das faces em `dice[].results` + `modifier`, sempre. |
| `token.add` / `token.move` / `token.remove` | `{token:{id, x, y, ownerId?, layer?, ...}}` | Campos extras do token são preservados. `layer:"secreta"` só o mestre vê (e só o mestre cria). Jogador só move/remove token dele ou sem dono. `move` mescla os campos enviados. |
| `map.set` | `{image, grid:{size,offsetX,offsetY,visible}}` | `image` é dataURL de imagem, URL ou `null` (limpa). Só mestre. |
| `curtain` | `{on}` | Só mestre. Com cortina, jogador recebe `{curtain:true}` e **não** recebe mapa, tokens, paredes, portas nem handouts revelados depois que ela fechou (handout antigo continua). Ao abrir, o SSE manda o estado filtrado inteiro. |
| `walls.set` | `{walls:[{x1,y1,x2,y2}], doors:[{id,x,y,open}]}` | Só mestre. Sem `doors`, mantém as portas atuais. |
| `door.toggle` | `{id}` | Qualquer membro (menos espectador). |
| `handout.add` | `{handout:{id?,title,body?,image?}, to?}` | Só mestre. Sem `to`, nasce não revelado (só mestre vê). `to`: `"todos"` ou um `memberId`. |
| `handout.reveal` | `{handout:{id}, to}` | Só mestre. Revelar para uma pessoa soma ao conjunto; `"todos"` libera geral. |
| `handout.remove` | `{handout:{id}}` | Só mestre. |
| `sheet.save` | `{sheet:{...}}` | Ficha do personagem do próprio membro; `sheet.ownerId` é forçado para o `memberId` de quem salvou. |
| `spell.use` | `{name, cost?, resourceBlockId?, roll?}` | Valida e posta cartão `kind:"spell"` no chat. Se a ficha tem `blocks` com o `resourceBlockId` e valor numérico (`value`/`current`/`amount`), confere saldo (sem saldo = `422`) e debita. `roll` no mesmo formato de `roll` (ou `true` = 1d20 público) entra no registro oficial único. |
| `weather` | `{kind}` ou `{kind:null}` | Só mestre. Texto curto livre (`"chuva"`, `"neve"`…). |
| `music` | `{url, playing, loop}` ou `{url:null}` | Só mestre. |
| `public` | `{on, description?, slots?}` | Só mestre. `slots` 1–100 ou `null`. |
| `kick` | `{memberId}` | Só mestre. Expulso perde leitura/ação na hora (SSE fecha) e não volta: bloqueio pelo `memberId` e pelo nome (sem login, é o que dá para bloquear). Não expulsa mestre nem a si mesmo. |

### Estado filtrado

```jsonc
{
  "code": "ABC234", "name": "Mesa", "revision": 42, "curtain": false,
  "public": false, "description": "", "slots": null,
  "you": {"memberId": "...", "name": "Ana", "role": "jogador"},
  "members": [{"id": "...", "name": "Ana", "role": "jogador", "online": true}],
  "map": {"image": "...", "grid": {"size": 50, "offsetX": 0, "offsetY": 0, "visible": true}},
  "tokens": [], "walls": [], "doors": [], "handouts": [],
  "sheets": {"<ownerId>": { /* ficha */ }},
  "weather": null, "music": null,
  "chat": [ /* mensagens visíveis para você; rolagem vem em .roll */ ],
  "rolls": [ /* registro oficial, filtrado para você */ ]
}
```

### SSE

`GET /api/rooms/:code/events?member=ID` mantém a conexão aberta
(heartbeat a cada 25s). Cada mensagem é `event: <tipo>` com
`data: {"type": <tipo>, "revision": N, ...}`:

- Primeiro evento: `state`, com o estado filtrado inteiro em `.state`.
- Depois, um evento por mudança, nomeado pela ação (`chat`, `roll`,
  `token.move`, `curtain`, `members`, `kicked`…), com o conteúdo já
  filtrado para quem está ouvindo: `message` no chat, `roll`+`message` na
  rolagem, `token`/`tokenId`, `map`, `walls`+`doors`, `door`, `handout`/
  `handoutId`, `sheet`+`ownerId`, `weather`, `music`, `members` etc.
- Quem não pode ver **não recebe evento nenhum** daquilo (rolagem secreta
  para terceiro, token secreto, handout não revelado). Com cortina, cena
  nova vira só `{curtain:true}` para jogador. Ao abrir a cortina, o evento
  `curtain` traz `.state` completo para a cena retida chegar de uma vez.

## Sigilo (a lição nº 1)

Tudo é filtrado **no servidor, por pessoa** — estado, SSE, chat, histórico e
resposta da ação:

- Rolagem `reservada`: só autor e mestre veem total/dados. Terceiro e
  espectador não recebem nada — nem a existência da rolagem.
- Rolagem `cega`: só o mestre vê total/dados. O autor recebe um **recibo**
  (`{receipt:true, mode:"cega", label, ...}`, sem `total`, sem `dice`) e a
  mensagem "Rolagem cega enviada ao mestre."
- Token em camada `secreta` e handout não revelado (ou revelado só para
  outra pessoa): idem, só quem tem direito recebe.
- Isso vale depois de salvar e reiniciar o processo: o arquivo guarda o
  registro completo, mas ele nunca sai sem filtro.

## Persistência

- Um arquivo só: `$DATA_DIR/frontiers-v2.json`, formato
  `{format:"frontiers-v2", version:1, savedAt, rooms:[...]}`.
- Escrita atômica: grava em arquivo temporário na mesma pasta, `fsync`,
  `rename` por cima, `fsync` da pasta. Fila de escrita serializa os saves.
- A ação só responde sucesso **depois** de persistir. Se a gravação falhar,
  a resposta é `500 {code:"persist_failed", retryable:true}` sem caminho
  interno; repetir a ação com o mesmo `clientId` tenta gravar de novo sem
  duplicar o efeito. Criar sala/entrar com falha de gravação desfaz a
  entrada (nada de sala fantasma).
- Arquivo em formato antigo/desconhecido ou ilegível no volume: é ignorado
  e o servidor começa limpo, sem migrar (decisão do recomeço do zero). A
  primeira gravação sobrescreve o arquivo antigo.

## Teste

```bash
npm test
```

`tools/test-servidor.mjs` sobe o servidor de verdade em porta efêmera, com
`DATA_DIR`/`PUBLIC_DIR` temporários, e testa multi-cliente: criar/entrar por
código, link `/sala/CODE` 200 e asset 404, cache, chat de 6 membros que não
some após persistir + reiniciar o processo, sigilo de reservada/cega para
terceiro e espectador em state e SSE (antes e depois do reinício), papel
403, cortina sem vazar mapa (inclusive para quem entra com ela fechada),
camada secreta, handout seletivo, idempotência de chat/roll, mesas públicas
com vagas, kick, formato desconhecido e erro de gravação. Imprime
`PASS`/`FAIL` por verificação e sai com código ≠ 0 se algo falhar.

## Limites conhecidos

- **Sem login**: identidade é o `memberId` guardado no aparelho. Quem tem o
  código da sala entra como jogador; quem tem a `hostKey` entra como mestre
  — guarde a `hostKey` como senha da mesa. Kick bloqueia `memberId` e nome,
  mas trocar de nome volta (não há conta para bloquear de verdade).
- **Um processo só**: estado em memória + arquivo JSON. Não roda em várias
  instâncias ao mesmo tempo; para a mesa com amigos, um processo basta.
- Histórico guardado: últimas 1000 mensagens e 1000 rolagens por sala;
  idempotência lembra os últimos 500 `clientId`s por sala.
- Corpo de pedido até 16 MB (mapa/handout em dataURL cabem; imagem gigante,
  não). Sem limite de taxa (rate limit) — mesa entre amigos, não serviço
  público aberto.
- Fichas são visíveis para a mesa inteira (inclusive espectador); só
  rolagem secreta, camada secreta, handout não revelado e cena atrás da
  cortina são sigilosos.
- `slots` cheio bloqueia entrada de jogador novo mesmo com o código
  (espectador e mestre entram). Para liberar, o mestre aumenta `slots` ou
  põe `null` na ação `public`.

### Ensaio de retomada e cópia de segurança

A exportação da campanha e a cópia do volume servem para coisas diferentes. O JSON exportado pelo mestre não contém chat, rolagens, sussurros, notas pessoais nem credenciais. A importação traz de volta a rodada e a iniciativa compatível, sem religar um cronômetro antigo. Numa mesa diferente, fichas só são remapeadas para participantes compatíveis pelo nome e papel.

Uma cópia integral do volume deve ficar com o responsável pelo servidor, em armazenamento privado. Para ensaiar a restauração, pare a instância de teste antes de copiar e restaure em um diretório novo:

```sh
node tools/restaurar-backup.mjs /caminho/privado/frontiers-v2.json /caminho/novo-para-verificacao
DATA_DIR=/caminho/novo-para-verificacao PORT=9900 npm start
```

O comando valida o formato e recusa destinos que já existem. Não aponte o servidor publicado para essa cópia durante a verificação. A suíte testa a cópia integral com seis jogadores, além de revisar o sigilo após reinício. Não é um teste de recuperação do volume de produção.

Na ficha, **Só você e mestre** esconde o conteúdo da ficha dos demais. PV públicos do token são uma configuração separada. Materiais já compartilhados não podem ser retirados da memória de quem os viu.
