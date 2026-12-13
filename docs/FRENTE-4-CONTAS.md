# Frente 4 — contas de usuário

A mesa não depende mais de uma chave guardada no navegador de quem
criou. Cada pessoa tem conta, as mesas ficam ligadas a ela e dá para
continuar de qualquer aparelho.

## O que a pessoa vê

- Botão discreto no canto: **Entrar**, ou a foto e o nome de quem
  está logado. Sem servidor (arquivo local), o botão nem aparece.
- Cadastro e login com e-mail e senha, perfil com nome e foto
  (a foto é recortada e reduzida no próprio navegador).
- **Minhas mesas**: lista das mesas da conta com papel
  (mestre, jogador, espectador), dono e tabuleiro oculto ou não.
- Na mesa em que é mestre: gerar **link de convite** com papel já
  definido, ver membros e remover acesso.
- Quem abre um convite logado entra na mesa com o papel do convite.
  Quem abre sem login é chamado a entrar primeiro.
- **Vincular esta mesa antiga à minha conta**: sala criada antes das
  contas (código + chave) passa a ser da conta sem perder campanha,
  rolagens nem membros.

## Papéis

| Papel | Pode |
|---|---|
| Mestre (dono ou convidado) | tudo: salvar campanha, cortina, convidar, gerenciar membros |
| Jogador | jogar, rolar, abrir portas e usar portais |
| Espectador | assistir; não rola, não mexe na imersão, não salva |

O dono da mesa não pode ser removido nem rebaixado. Remover um membro
também derruba as sessões dele naquela sala na hora.

Salas antigas continuam aceitando entrada por código + nome como
jogador e código + chave como mestre (migração suave). Conta logada
que é membro entra com o papel dela, sem precisar da chave.

## Segurança

- Senha com **scrypt e salt por usuário**, nunca em texto puro
  (o teste confere o arquivo do banco).
- Sessão com token aleatório de 32 bytes; no banco fica só o hash,
  com expiração de 30 dias (variável `SESSION_TTL_MS`). Cookie
  `HttpOnly` + `SameSite=Lax` (e `Secure` atrás de HTTPS).
- Limite de tentativas de login por e-mail e endereço:
  8 erros em 10 minutos bloqueiam novas tentativas
  (`LOGIN_MAX_ATTEMPTS`).
- Trocar a senha derruba todas as sessões antigas da conta.
- Sigilo por papel mantido: com o tabuleiro oculto, jogador e
  espectador não recebem a campanha do servidor.

## Recuperação de senha sem serviço pago de e-mail

Três caminhos, todos com código guardado como hash e expiração:

1. **Código pessoal de recuperação**: nasce no cadastro, é mostrado
   uma única vez e troca a senha a qualquer momento. Ao usar, um
   código novo é gerado.
2. **Código do dono da mesa**: o mestre gera um código de 6 dígitos
   para um membro (vale 30 minutos) e entrega pessoalmente.
3. **E-mail quando houver**: "Esqueci minha senha" gera o código e,
   se a variável `RESET_WEBHOOK_URL` estiver configurada, o servidor
   envia `{ to, name, code, expiresInMinutes }` para esse endereço —
   é o ponto de ligação com qualquer serviço de e-mail. Sem webhook,
   a resposta avisa para usar o caminho 1 ou 2, sem revelar se o
   e-mail tem conta.

`EXPOSE_RESET_CODE=1` devolve o código na resposta e existe só para
teste local. Nunca ligue isso publicado.

## Rotas novas

```
POST /api/auth/register        cadastro (devolve código pessoal 1x)
POST /api/auth/login           login com limite de tentativas
POST /api/auth/logout          encerra a sessão
GET  /api/auth/me              perfil da sessão
PUT  /api/auth/profile         nome e foto
POST /api/auth/forgot          gera código de recuperação
POST /api/auth/reset           troca a senha com código
GET  /api/me/rooms             minhas mesas
POST /api/rooms/:code/claim    vincula sala antiga à conta (chave)
POST /api/rooms/:code/invites  cria convite com papel
GET  /api/rooms/:code/invites  lista convites
DELETE /api/rooms/:code/invites/:id
GET  /api/invites/:token       prévia do convite
POST /api/invites/:token/accept
GET  /api/rooms/:code/members
PUT  /api/rooms/:code/members/:userId     troca papel
DELETE /api/rooms/:code/members/:userId   remove acesso
POST /api/rooms/:code/members/:userId/reset-code
```

## Testes

`npm run test:accounts` — 50 verificações de verdade contra o
servidor: cadastro, duplicado, senha curta/errada, limite de
tentativas, mesa ligada à conta, convite de jogador e de espectador,
espectador sem rolar nem salvar, cortina sem vazar, membros,
recuperação pelos três caminhos, sessão expirada, sala antiga
vinculada, senha fora do banco em texto puro e tudo recuperado após
reiniciar. As suítes anteriores (`npm test`, `test:server`,
`test:immersion`) continuam verdes.

## Limites honestos

- Sem serviço de e-mail configurado, o código de "esqueci minha
  senha" não chega sozinho: valem o código pessoal e o do dono da
  mesa. O webhook está pronto para quando houver e-mail.
- Confirmação de e-mail no cadastro ainda não existe.
- Multiplayer entre aparelhos reais em redes distintas segue não
  medido (segundo usuário foi simulado via API local).
- A foto de perfil fica embutida no banco em arquivo; para muitos
  usuários, um dia ela migra para armazenamento de objetos.
