# Arquitetura — Frente 1

## De onde veio

A versão Amigos nasceu como um `index.html` único de ~1,4 MB: um bundle
compilado da mesa (React) mais uma camada própria grande, a
**Frontiers Plus**, empilhada em edições sucessivas. A Frente 1 não
reescreveu comportamento nenhum: ela **extraiu** esse arquivo para uma
estrutura de projeto, preservando a ordem exata de carregamento e o
conteúdo byte a byte de cada parte.

Prova disso: `dist/js/frontiers-plus.js` é a concatenação exata dos
módulos de `src/` (o teste confere), e esse arquivo, assim como
`dist/js/app-bundle.js`, aparece byte a byte no `index.html` original.

## As três camadas

1. **`src/nucleo/` (Frente 7)** — o núcleo próprio que substituiu o
   bundle compilado: estado/migração (24), tela inicial e sessão (25),
   tabuleiro (26), painéis Combate/Fichas/Cenas/Chat/Mais (27) e
   integração nuvem/PeerJS/cortina (28). O bundle antigo ficou em
   `referencia/app-bundle-legado.js`, fora do carregamento. Detalhes e
   equivalência em `docs/FRENTE-7-NUCLEO.md`.
2. **Camada Frontiers Plus** (`src/core`, `src/mesa/01-*`, `src/dados`,
   `src/rede`, `src/ficha`, `src/tokens`, `src/grids`, `src/caderno`,
   `src/ui`, `src/plugins`, `src/testes`, `src/imersao`, `src/conta`,
   `src/facilidade`, `src/preparacao`) — o código próprio do
   projeto, dividido por módulo na ordem em que foi escrito. Os módulos
   compartilham um mesmo escopo, como no arquivo único; o build os
   concatena de volta em `dist/js/frontiers-plus.js`. Editar um módulo
   é seguro; reordenar a lista em `tools/build.mjs` exige testar tudo.
3. **Utilidades de interface** (`src/ui/modal-e-rascunhos.js`,
   `landing-*.js`, `ocultar-dados-legado.js`) e **estilos em camadas**
   (`src/styles/00` a `10`), carregados na mesma ordem do original.

## Módulos da camada Plus, em ordem

| Arquivo | Responsabilidade |
|---|---|
| `core/00-abertura-e-utilidades.js` | abertura, estado e utilidades |
| `mesa/01-cortina-do-tabuleiro.js` | ocultar/mostrar o tabuleiro inteiro sem spoiler |
| `dados/02-geometria-dos-solidos.js` | formas corretas de d4 a d100 |
| `rede/03-autoridade-da-sala.js` | anfitrião WebRTC e canal entre aparelhos |
| `dados/04-sistema-unico-de-dados.js` | a única porta de rolagem, registro oficial |
| `dados/05-bandeja-de-dados.js` | bandeja estilo Owlbear, física e recibo |
| `ficha/06-minha-mesa-e-trackers.js` | ficha das barrinhas, +, trackers |
| `tokens/07-foto-vira-personagem.js` | foto importada vira token |
| `grids/08-editor-e-movimentacao.js` | editor e movimento (dormente na navegação) |
| `narrativa/09-narrativa-dirigida.js` | narrativa (removida da navegação) |
| `caderno/10-caderno-e-pistas.js` | notas, pistas e sigilo |
| `ui/11-folha-lateral.js` | folha lateral, abas e sussurros |
| `grids/12-mapa-do-mestre-e-grids.js` | mapa importado e painel de grids |
| `plugins/13-central-de-plugins.js` | ligar/desligar plugins |
| `plugins/14-extensoes.js` | calendário, PDF, Outliner, música em loop |
| `testes/15-testes-de-aceitacao.js` | testes dentro do site |
| `grids/16-objetos-e-terreno.js` | objetos pintados e terreno |
| `grids/17-gerador-de-cenario.js` | gerador de cenário (dormente) |
| `ui/18-trilho-e-paineis.js` | trilho lateral único e painéis |
| `rede/19-nuvem.js` | ponte com o servidor da Frente 2 |
| `imersao/20-graficos-e-imersao.js` | paredes, visão, clima, documentos, portais (Frente 3) |
| `conta/21-contas-de-usuario.js` | cadastro, login, perfil, minhas mesas, convites (Frente 4) |
| `facilidade/22-facilidade-cobalto.js` | gavetas, ajuda, temas por pessoa, macros, ficha arrastável, carregamento preguiçoso, PWA (Frente 5) |
| `preparacao/23-preparacao-do-mestre.js` | editor de mapas, atlas, biblioteca da conta, encontros, ferramentas de cena, caderno por trecho, Universal VTT (Frente 6) |
| `nucleo/24-estado-e-migracao.js` | estado no formato antigo, migração, filtro de sigilo, demonstração (Frente 7) |
| `nucleo/25-landing-e-sessao.js` | tela inicial, criar/entrar, minhas mesas, importar/exportar (Frente 7) |
| `nucleo/26-tabuleiro.js` | mapa, grade, tokens arrastáveis, névoa, ping, zoom (Frente 7) |
| `nucleo/27-paineis.js` | Combate, Fichas, Cenas, Chat, Mais/quadro (Frente 7) |
| `inicial/29-pagina-inicial.js` | página inicial, recursos, FAQ, novidades e guia da demonstração (Frente 8; entra antes do 28 no build) |
| `inicial/30-mesas-livres-publicas.js` | mesas livres sem sistema (padrão) e lista pública de mesas abertas com vagas/expulsão/fechamento (Frente 9) |
| `nucleo/28-integracao.js` | sincronização, ações do jogador, ponte da cortina (Frente 7) |

## Invariantes que não podem quebrar

- Um sistema de dados só: toda rolagem (ficha, atributo, combate,
  iniciativa, macros) passa por ele; face de cima igual ao resultado;
  porcentagem uniforme por face; sem "enviar resultado".
- Tabuleiro oculto não vaza: com a cortina fechada, mapa, tokens e
  cena seguinte não são transmitidos aos jogadores.
- Ficha única por personagem atravessa cenas com PV, equipamento e
  dona; forro gasto persiste e exige reparo.
- Regras autorais do RPG de Gênesis 0.2 não mudam sem consultar o
  dono do projeto.
- Salvamento automático + botão Salvar, com horário confirmado.
- Tela limpa: trilho lateral único, sem narrativa na navegação;
  preparação do mestre é ferramenta secreta, filtrada no servidor
  (`plus.prep` nunca viaja para jogador/espectador).

## Build

`tools/build.mjs` usa só Node, sem dependências: copia `src/index.html`,
`src/styles/` e `assets/` para `dist/`, copia os scripts avulsos e
concatena os módulos Plus. O resultado é um site estático comum,
hospedável em qualquer lugar.

Dependências externas em tempo de execução: nenhuma na abertura
(Frente 5). PeerJS via CDN só baixa para sala local sem servidor, a
fonte Cinzel entra depois da primeira pintura e o Three.js
(`assets/three.min.js`) só quando a bandeja de dados abre ou no
tempo livre. O servidor comprime texto/JSON com gzip.
