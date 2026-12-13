# Frontiers VTT Amigos

Mesa virtual de RPG **livre, sem sistema imposto**: o mestre cria a
sala, manda o código de 6 caracteres e todo mundo cai direto no mapa,
sem cadastro. Privada por padrão; se o mestre quiser, abre a mesa
para o público com limite de vagas. Inspirado na simplicidade do
Owlbear Rodeo, com identidade própria verde-escura e cobre e ficha
customizável que nasce em branco.

> **Frente 1:** o site que antes era um arquivo único virou um projeto
> organizado, com build e testes, sem mudar o comportamento.
> **Frente 2 (esta entrega):** servidor próprio em `server/` — a mesa
> vive na nuvem gratuita, com autoridade de dados, cortina e campanha
> no servidor. Guia de publicação em
> [`docs/PUBLICAR-NA-NUVEM.md`](docs/PUBLICAR-NA-NUVEM.md).

## Como rodar

Pré-requisito: Node.js 18 ou mais novo. Não há dependências para instalar.

```bash
npm run dev:server  # builda e sobe site + servidor em http://localhost:5173
npm run build       # só gera a pasta dist/
npm start           # sobe o servidor (site + salas na nuvem)
npm test            # builda e roda os testes rápidos
npm run test:server # testes do servidor: sala, dados, sigilo, recuperação
npm run test:accounts # testes das contas: cadastro, convites, papéis, recuperação de senha
npm run test:limpeza    # Frente 14: preparação/editor fora do dist, navegação única, cache e migração
npm run test:nucleo # testes do núcleo próprio: migração, sigilo, ações do jogador, cortina
npm run test:inicial # testes da página inicial e da demonstração sem cadastro
npm run test:mesas   # mesas livres sem sistema + mesas públicas abertas
```

> **Frente 8:** página inicial apresentando o Frontiers, com
> demonstração jogável sem cadastro e guia do que tocar primeiro.
> Roteiro de testes no PC em
> [`docs/ROTEIRO-TESTES-PC.md`](docs/ROTEIRO-TESTES-PC.md).

Abra `http://localhost:5173`, clique em **Criar sala** e mande o código
para os amigos abrirem o mesmo endereço e entrarem com código + nome.

## Como hospedar

**Na nuvem, com servidor (recomendado):** siga o passo a passo em
[`docs/PUBLICAR-NA-NUVEM.md`](docs/PUBLICAR-NA-NUVEM.md) — Railway
gratuita com volume, ou Render gratuita como alternativa. A mesa ganha
link permanente (`/sala/CODIGO`), a campanha salva no servidor, a
rolagem oficial é gerada e registrada lá e ninguém precisa deixar o
PC ligado. Entrada continua por código + nome; o mestre usa a chave
da sala, guardada no navegador de quem criou.

**Só o site estático (sem servidor):** o build gera `dist/`, que pode
ir para qualquer hospedagem estática gratuita. Nesse modo a sala vive
enquanto a mesa do mestre estiver aberta, a campanha salva no aparelho
dele e o multiplayer usa WebRTC (PeerJS) entre os navegadores.

## O que tem dentro

- Sala por código, entrada em segundos, instalável como app (PWA)
- Mapa importado pelo mestre, com painel de **grids** customizáveis e
  botão de aparecer/sumir as linhas para todos
- **Ocultar/mostrar o tabuleiro inteiro**: os jogadores veem só a tela
  de espera, sem spoiler da próxima sala, enquanto o mestre prepara
- **Um sistema de dados só**, estilo Owlbear: tocar nos dados, rolar,
  ver cair, face de cima igual ao resultado, porcentagem uniforme,
  cor e material por pessoa, registro único publicado para todos
  (sem "enviar resultado", sem roubo)
- **Ficha do seu jeito**: botão **+** adiciona barra, fileira de
  símbolos, contador ou atributo com dado (ex.: Força d10), tudo
  customizável em nome, símbolo, cor e valores
- Tokens são as **fotos que vocês importam**
- Minha mesa a um toque, trilho lateral único, tela limpa
- Plugins ligáveis: calendário do mundo com lua, iniciativa limpa,
  PDFs editáveis, Outliner, clima e luz, SoundPad, música própria em
  **loop infinito**, reações, relógios e mais
- Caderno com notas privadas e compartilhamento por trecho
- Privacidade por destinatário: cada jogador só recebe o que pode ver
- **Mesa livre sem sistema** como padrão (sistema é opção escondida)
- **Mesas públicas abertas** com vagas, expulsão e fechamento pelo mestre

Sem cenário e sem narrativa na navegação, por decisão do dono do
projeto: o foco é a mesa facilitada.

## Estrutura do projeto

```
frontiers-vtt-projeto/
├── package.json          scripts: dev, build, start, test
├── README.md
├── docs/
│   ├── ARQUITETURA.md        como o código está organizado
│   └── FRENTE-2-SERVIDOR.md  plano do servidor (não implementado)
├── assets/               mapas, retratos, artes, manifest do app
├── src/
│   ├── index.html        página e ordem de carregamento
│   ├── styles/           CSS em camadas numeradas
│   ├── core/             abertura e utilidades da camada Plus
│   ├── mesa/             bundle da mesa e cortina do tabuleiro
│   ├── dados/            geometria, sistema único e bandeja
│   ├── rede/             autoridade da sala (anfitrião WebRTC)
│   ├── ficha/            Minha mesa, trackers e barrinhas
│   ├── tokens/           foto importada vira personagem
│   ├── grids/            mapa do mestre, grids e movimento
│   ├── caderno/          notas, pistas e sigilo
│   ├── plugins/          central de plugins e extensões
│   ├── ui/               trilho lateral, painéis e landing
│   ├── narrativa/        código dormente (fora da navegação)
│   └── testes/           testes de aceitação dentro do site
├── tools/
│   ├── build.mjs         gera dist/ sem dependências
│   ├── serve.mjs         servidor estático local
│   └── test.mjs          testes rápidos do projeto
└── dist/                 site pronto para hospedar (gerado)
```

Detalhes em [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md).

## Testes

`npm test` builda e verifica: sintaxe de todo o JavaScript montado,
concatenação fiel dos módulos, existência de tudo que a página
referencia e resposta do servidor local. Dentro do site, a aba
**Testes** roda os testes de aceitação da mesa (geometria dos dados,
distribuição uniforme, regras do Gênesis e privacidade).

Limites honestos da Frente 1: multiplayer entre dois aparelhos reais
em redes distintas, seis jogadores e toque físico não foram medidos
nesta etapa; a sala depende do aparelho do mestre e não há nuvem.
Isso é exatamente o que a Frente 2 resolve.

## Frente 3 — gráficos e imersão

Paredes/portas/janelas/passagens sobre o mapa importado, visão dinâmica, hora do dia, clima, documentos que folheiam, objetos com luz/som, portais e câmeras. Detalhes e limites em `docs/FRENTE-3-IMERSAO.md`. Testes: `npm run test:immersion` e `npm run test:server`.

## Frente 4 — contas de usuário

Cadastro e login com e-mail e senha (scrypt com salt), perfil com nome e foto, minhas mesas ligadas à conta, convite por link com papel definido (mestre, jogador, espectador), gestão de membros, recuperação de senha por código pessoal, pelo dono da mesa ou por webhook de e-mail, e salas antigas por código + chave continuando a funcionar e podendo ser vinculadas à conta. Detalhes, rotas e limites em `docs/FRENTE-4-CONTAS.md`. Testes: `npm run test:accounts` (50 verificações).


## Frente 5 — Facilidade estilo Cobalto

Abertura leve (Three.js, PeerJS e fonte só quando precisa, gzip no
servidor), janelas em gavetas sem empilhar, ajuda **?** em cada
janela, aba **Aparência** com 4 temas e preferências por pessoa,
aba **Macros** com rolagem oficial, ficha por blocos arrastáveis
com modelos genérico/criatura, anéis prontos no token, atalhos de
teclado e instalável como app. Detalhes e tempos medidos em
`docs/FRENTE-5-FACILIDADE.md`; testes em `npm run test:facilidade`.


## Frente 14 — Limpeza (preparação e editor removidos)

A pedido do Cauã (print no celular), saiu tudo da antiga
**Preparação do Mestre**: editor de cenário/mapa, atlas, gerar
pronto (masmorra/taverna/floresta/vila/caverna), publicar cena do
editor, encontros, tarô/rumores/relógios/geradores da preparação,
importação Universal VTT, biblioteca da conta, cadeado com senha e
a narrativa/palco dirigida. Fica o que ele usa: mapa importado pelo
mestre com grid customizável, ocultar/mostrar o tabuleiro, tokens
de foto e de corpo inteiro, ficha livre com +, dados únicos, chat,
magias, cortina, contas e mesas livres/públicas. Navegação única
**Mapa · Ficha · Dados · Chat · Mais**, com cache busting por hash
e service worker que atualiza de verdade (a tela antiga presa no
celular era cache HTTP de 24h em URL sem versão). Campanhas antigas
com dados da área removida abrem sem quebrar: as chaves são
descartadas na migração (cliente e servidor) sem tocar mapa,
tokens, ficha, notas nem cortina. Detalhes, causa raiz do trilho
antigo, peso antes/depois e testes em
`docs/FRENTE-14-LIMPEZA.md`; testes em `npm run test:limpeza`.

## Frente 9 — Mesas livres e públicas

Mesa livre sem sistema é o padrão: nenhuma regra, catálogo ou
automação imposta, ficha em branco com o + e modelos livres
genéricos (personagem simples, criatura simples, mesa vazia);
sistema virou opção escondida na criação da sala. E mesas públicas
abertas: lista na página inicial com nome, pessoas e vagas, entrada
como jogador ou espectador sem conta, limite de vagas, mestre
expulsa e fecha quando quiser, privada continua o padrão e o sigilo
vale igual para quem entra pelo público. Detalhes em
`docs/FRENTE-9-MESAS-LIVRES-PUBLICAS.md`; testes em
`npm run test:mesas` (25 verificações).
