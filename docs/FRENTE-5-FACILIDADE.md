# Frente 5 — Facilidade estilo Cobalto

Construída antes de publicar, para depois só modificar com o teste
real dos amigos. Módulo `src/facilidade/22-facilidade-cobalto.js`,
estilos `src/styles/13-facilidade.css`, versão 5.0.0.

## Abertura rápida (medido)

Medidor reutilizável: `npm run measure:open`
(`tools/measure-open.mjs`), conta os bytes que bloqueiam a primeira
tela no `index.html`.

| | Antes | Depois |
|---|---|---|
| Bloqueando a 1ª tela (sem gzip) | 1.429.997 B | 1.455.918 B |
| Bloqueando a 1ª tela (gzip) | 410.096 B | 418.651 B |
| Scripts externos bloqueando | PeerJS (unpkg) + fonte Cinzel | nenhum |
| Three.js (865.452 B) | `defer`, executava antes de a página ficar pronta | só quando a bandeja de dados abre, ou no tempo livre |
| Compressão no servidor | nenhuma | gzip em texto/JSON (`frontiers-plus.js`: 466 KB → 144 KB no fio) |

Leitura honesta: os bytes locais bloqueando subiram ~26 KB porque o
módulo e o CSS da facilidade entram na primeira tela. Em troca,
saíram da abertura o PeerJS externo (rede de terceiro no caminho
crítico), a fonte decorativa e os 865 KB do Three.js, e o servidor
passou a comprimir. Local, a página respondeu em ~49 ms no teste e
os arquivos principais em 2–32 ms com gzip. Celular fraco e internet
lenta de verdade seguem **não medidos** — isso só o teste com os
amigos prova.

Carregamento preguiçoso:
- **Three.js**: baixa ao abrir a bandeja de dados ou no tempo livre
  (sem baixar em modo economia de dados). Sem ele, os dados caem na
  animação 2D que já existia.
- **PeerJS**: só baixa se não houver servidor da nuvem; na nuvem,
  nunca baixa.
- **Fonte Cinzel**: depois da primeira pintura, no tempo livre.

## Gavetas sem empilhar

A folha lateral virou gaveta: abrir uma janela fecha a bandeja de
dados e o painel da mesa principal; no celular ocupa a lateral sem
cobrir o trilho, no PC fica contida (460 px, 680 px nas janelas
largas). `Esc` fecha e o foco volta para onde estava.

## Ajuda em cada janela

Botão **?** discreto no topo de cada janela, com explicação em
português simples e exemplo curto (Minha mesa, Tokens, Mapa e
grids, Imersão, Caderno, Plugins, Sessão, Testes, Aparência,
Macros). Atalho: tecla `?` com a janela aberta.

## Temas e preferências por pessoa

Nova aba **Aparência**: 4 temas (Floresta e cobre, Roxo do Ryn,
Pergaminho claro, Alto contraste), cor de destaque pronta ou
personalizada, fonte 90–125%, densidade compacta/normal/folgada e
redução de animações. Salvo por pessoa no aparelho (chave ligada à
conta quando logado, ao nome quando não).

## Token automático

A foto já virava token em um clique com recorte e zoom; a Frente 5
adiciona 8 anéis prontos (cobre, roxo, verde, azul, vermelho, ouro,
prata, preto) aplicados com um toque no estúdio do token.

## Ficha arrastável e modelos

Blocos da ficha ganham alça **⠿ arrastar** (arrastar e soltar) e
setas ↑ ↓ para teclado/toque, reordenando de verdade e salvando.
Modelos prontos ganham **Genérico** e **Criatura**, além do modelo
da foto, Gênesis combate e Exploração que já existiam. O **+** das
barrinhas customizáveis continua igual.

## Macros e atalhos

Nova aba **Macros**: rolagem rápida (d20, vantagem, desvantagem,
d12 explosivo, d100, 2d6) e macros próprias com nome e fórmula
validada (d4–d100, `!`, `kh/kl`, bônus). Toda macro rola pela
mesma porta oficial dos dados — nenhum sorteio local. Atalhos:
`Alt+D` dados, `Alt+1` a `9` janelas, `?` ajuda, `Esc` fecha.

## Acessibilidade e app instalável

Foco visível forte, gaveta com papel de diálogo, redução de
movimento do sistema e manual, alvos de toque maiores na densidade
folgada. PWA completo: manifest `standalone` com ícones 192/512
(mascarável), service worker que guarda a casca para abrir rápido
e **nunca** guarda respostas da API, botão de instalar na aba
Aparência quando o navegador oferece.

## Testes

`npm run test:facilidade` — 30/30: lógica pura (temas, preferências,
fórmulas, reordenar, ajuda), abertura sem PeerJS/Three/fonte
bloqueando, gavetas/temas/macros/token/ficha presentes, PWA e
servidor servindo com gzip. Suítes anteriores verdes: `npm test`,
`test:immersion` (7/7), `test:server` (29/29), `test:accounts`
(50/50).

## Pendente honesto

- Abertura em celular fraco/internet lenta e multiplayer entre
  aparelhos reais seguem não medidos (publicação pendente no PC).
- Leitor de tela completo ainda não auditado com ferramenta real;
  foco, papéis e rótulos foram cuidados, mas sem prova de uso.
- O núcleo compilado da mesa (822 KB) continua sendo o maior peso
  da abertura; reconstruí-lo é frente própria da lista geral.
