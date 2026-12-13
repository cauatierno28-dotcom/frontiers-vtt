# Frente 2 — Servidor, contas e salvamento na nuvem (plano)

> Status: **implementado** em `server/server.mjs` (Node sem
> dependências, HTTP + Server-Sent Events), com ponte no cliente em
> `src/rede/19-nuvem.js` e testes em `tools/test-server.mjs`
> (`npm run test:server`). Guia de publicação gratuita em
> [`PUBLICAR-NA-NUVEM.md`](PUBLICAR-NA-NUVEM.md). Contas com e-mail
> ficaram de fora por decisão de simplicidade: entrada por código +
> nome, mestre com a chave da sala. O texto abaixo é o plano original.

## Problema que a Frente 2 resolve

Hoje a sala vive no aparelho do mestre: se ele fecha a mesa, a sala
acaba; a campanha salva só naquele aparelho; e a conexão entre
navegadores depende do serviço público de sinalização do PeerJS.
Sites de referência como Dark Age e Cobalto têm servidor próprio:
conta, campanha na nuvem e link permanente.

## Objetivo

Link permanente da mesa, campanha salva na nuvem e continuidade de
qualquer aparelho, mantendo o que já funciona: sala por código,
entrada em segundos, dados oficiais únicos, cortina sem spoiler,
ficha das barrinhas e tela limpa.

## Etapas propostas, nesta ordem

### 2.1 Servidor de sinalização e presença próprios
- Servidor pequeno (Node + WebSocket) para sinalizar o WebRTC e
  manter presença, substituindo o PeerJS público.
- A sala continua com o mestre como autoridade das rolagens nesta
  etapa; o servidor só conecta os aparelhos.
- Hospedagem gratuita ou barata a decidir com o dono (conta é dele).

### 2.2 Contas leves e identidade portátil
- Conta opcional para o mestre (e-mail + senha ou provedor), jogador
  continua entrando só com código + nome, sem cadastro obrigatório.
- Personagem e ficha vinculados à identidade, não ao aparelho:
  trocar de celular não perde a peça.

### 2.3 Salvamento na nuvem
- Campanha salva no servidor a cada alteração confirmada, com
  histórico de versões e restauração em cópia.
- Backup JSON continua existindo como exportação manual.
- Migração segura: campanha local atual sobe para a nuvem sem apagar
  a cópia do aparelho; conflito mostra as duas versões e pergunta.

### 2.4 Autoridade no servidor
- Rolagem oficial gerada e registrada no servidor, com o mesmo
  registro único de hoje, sem depender da confiança no aparelho do
  mestre.
- Visão por destinatário montada no servidor: segredo nem viaja para
  quem não pode ver, incluindo cortina do tabuleiro e iniciativa.
- Reconexão recupera cena, turno e ação pendente sem duplicar efeito.

### 2.5 Link permanente e convite
- Endereço fixo da mesa com código preenchido no link, convite
  revogável e regenerável pelo mestre.
- Página pública de entrada leve, instalável como app, igual à atual.

## Decisões que dependem do dono do projeto

- Onde hospedar (conta e eventual custo são dele; começar no gratuito).
- Conta obrigatória ou opcional para jogadores (recomendação: opcional).
- Nomes oficiais dos catálogos do Gênesis (20 povos, 12 classes,
  36 caminhos) quando ele quiser preencher.
- Qualquer regra autoral nova: consultar antes de implementar.

## Critérios de aceite da Frente 2

- Mestre fecha o navegador e reabre em outro aparelho: campanha,
  fichas, rodada e segredos intactos.
- Dois aparelhos em redes distintas jogam a demonstração inteira,
  incluindo cortina, troca de cena e rolagem oficial, sem duplicar
  dano nem vazar a próxima sala.
- Seis jogadores simultâneos sem travar a mesa do mestre.
- Nenhum recurso da Frente 1 some no caminho: inventário do que
  funciona conferido antes e depois, como manda o método do projeto.
