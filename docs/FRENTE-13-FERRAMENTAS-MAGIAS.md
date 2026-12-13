# Frente 13 — Ferramentas da mesa + Magias e habilidades

Pedido do Cauã: ferramentas mais úteis (umas não funcionavam), magias iguais
em **comportamento** ao Foundry, facilidade estilo Cobalto e **só 2D**.
Regras mantidas: mesas livres sem sistema imposto, nada preenchido do
Gênesis, sem conteúdo oficial de terceiros (modelo em branco + exemplos
genéricos editáveis), ficha livre com `+`, rolagem oficial do servidor com
sigilo, sem cenário/narrativa na navegação.

## Como foi testado

Sem navegador real neste ambiente: auditoria por código do bundle inteiro
(VM com stubs de DOM, exercitando geradores, painéis, plugins, abas como
mestre e jogador), leitura dos handlers `data-act` (214 renderizados, todos
com handler — "morto" era comportamento quebrado, não botão sem fio) e
servidor real local (HTTP/SSE) com mestre, autor, terceiro e espectador.
A suíte permanente é `tools/test-frente13-ferramentas-magias.mjs`
(62 verificações). O que isso **não** prova está em "Sem teste" no fim.

## Magias e habilidades (novo)

Módulo `src/magias/32-magias-e-habilidades.js` + `src/styles/21-ferramentas-magias.css`.

- **Biblioteca por personagem** (aba "Magias e habilidades", entrada no hub
  Mais → Meu personagem, painel na ficha pelo `+`, plugin ligável e categoria
  no Outliner). Filtro por personagem/tipo, busca, favoritos.
- **Modelo em branco** é o caminho principal; **exemplos genéricos
  editáveis** (Rajada simples, Cura breve, Passo rápido, Explosão em área)
  só entram se a pessoa pedir e vêm marcados como exemplo.
- Cada magia/habilidade: nome, tipo (magia/habilidade/item/outra), ícone,
  cor, personagem, descrição, **custo** (quantidade + rótulo), **recurso da
  ficha ligado** (barra/símbolos/contador/relógio do `+`), **alcance**,
  **área**, duração, **rolagem associada** opcional, usos (0 = sem limite) e
  quem vê a rolagem (pública/reservada/cega) e a biblioteca
  (privada/eu+mestre/grupo-leitura).
- **Usar** (comportamento Foundry): valida saldo/usos **antes** → rola pela
  porta oficial (`rollFromApp`, registro do servidor com sigilo) → só então
  gasta o recurso da ficha (clamp, log, desfazer e sincronização do tracker)
  e decrementa usos → posta **cartão bonito no chat** (nome, personagem,
  custo com antes→depois, alcance/área, descrição e registro `#NNN`).
  Sem saldo, sem uso, recurso sumido ou rolagem não confirmada: **nada é
  gasto nem rolado**, com aviso claro.
- Sigilo: pública = mesa toda; reservada = autor+mestre (cartão "só
  mestre"); cega = só o mestre vê o resultado e o cartão do autor **não**
  leva total, fórmula nem faces — só o recibo do registro.
- O cartão viaja como texto estruturado (≤500 caracteres, limite do
  servidor) e a tela o transforma em cartão; sem enfeite continua legível.
- **Marcar área no mapa**: arma a ferramenta de área (círculo/cone/linha
  pelo texto livre) no mapa 2D de cima.
- Biblioteca privada não viaja no estado; "grupo" é leitura para a mesa
  (usar continua do dono, ou do mestre); espectador não usa.
- Sem mesa/chat aberto, o cartão fica em "Último cartão usado" e a tela
  avisa que falta abrir uma mesa — não inventa chat paralelo.

## Consertos desta frente

1. **Gerador Floresta quebrava** (`stampCell` sem o cenário) — corrigido;
   os 5 geradores rodam na suíte.
2. **Reações não chegavam na nuvem** (só aparelho do mestre) — relay pelo
   servidor com símbolo validado; funciona até com a cortina fechada.
3. **Contador/recurso compartilhado não sincronizava na nuvem** — ação
   `tracker` no servidor (dono ou grupo edita, valor preso no min/max, log
   de quem alterou) e `plus.shared` recalculado por destinatário
   (grupo-resumo sem o número; privado/mestre alheio não viaja).
4. **Plugins/PDFs/ajustes/painéis do jogador voltavam ao estado do mestre**
   a cada sincronização — preservados no cliente e nem viajam do servidor.
5. **Música não começava para o jogador** ao receber o estado — aplica ao
   sincronizar, volume continua de cada pessoa; desligar o plugin silencia.
6. **Clima/luz da ferramenta Ambiente era sobrescrito pela Imersão** —
   ambiente publicado manda; imersão só preenche se não veio ambiente.
   Plugin Clima e luz desligado = tela limpa aqui, mesmo com chuva na mesa.
7. **Ambiente mostrava as três seções se uma estivesse ligada** — cada
   seção atrás do seu plugin; desligar SoundPad para os sons.
8. **Modo TV prendia a pessoa** (fechar a gaveta = sem dock, sem volta) —
   tela limpa só com o mapa + botão flutuante **Sair da TV**.
9. **Contadores duplicavam** a cada religada e zeravam — reusa o existente,
   desligar só esconde.
10. **Câmera aérea/isométrica inclinava o desenho e o clique não batia** —
    removida (só 2D, como pedido); estado antigo é forçado para "de cima".
11. **Imersão do jogador tinha botões mortos** (hora/clima/visão) e nenhum
    caminho para usar porta/portal — controles viram leitura (desligados)
    e ganha lista "Portas e portais da cena" usável.
12. **Outliner**: categoria "Desenhos" sempre vazia removida; grid clicável
    só para o mestre; nova categoria Magias e habilidades.
13. **Conjunto de linhas era só leitura** — cada linha ganhou −/+.
14. **Ferramentas sociais só no aparelho do mestre** — sussurro,
    desconforto, sugestão de painel, pedir nova rolagem e compartilhar
    trecho de nota ganham relay na nuvem com destinatário validado no
    servidor (sussurro o mestre lê, como já era declarado na tela).

## Tabela ferramenta → estado → ação

Legenda: **OK** funcionava · **Consertado** nesta frente · **Parcial**
funciona com limite conhecido · **Escondido** fora da navegação por decisão.

### Mapa, grids e cena

| Ferramenta | Mestre | Jogador / espectador | Estado encontrado | Ação |
|---|---|---|---|---|
| Importar/trocar mapa do mestre | importa e publica | vê o publicado | OK | — |
| Grid: presets, novo/duplicar/excluir, customizar, alinhar arrastando, coordenadas, snap, mostrar/esconder linhas | controla | linhas conforme publicado; preset não troca | OK (Outliner deixava jogador clicar à toa) | grid do Outliner só p/ mestre |
| Ocultar/mostrar tabuleiro inteiro (cortina) | oculta/mostra | espera sem spoiler; ficha/dados/caderno abertos | OK | reação/desconforto passam na cortina |
| Mover tokens/peças, travar, retirar, PV | tudo | move a própria peça | OK | — |
| Régua (fixar) e área de efeito | mede | mede se plugin ligado | OK | magia arma a área pelo texto |
| Nota adesiva/pin no mapa | cria/remove | vê | Parcial: jogador não cria pin | mantido (pin é do mestre) |
| Camada interativa (telhado/copa) | liga/desliga | vê sumir | OK | — |
| Névoa de guerra e iluminação dinâmica | controla | vê o resultado | OK por código | sem teste visual |
| Barras de vida nos tokens | plugin | vê | OK | — |
| Pausa e trava da mesa | pausa/trava | consulta/conversa | OK | — |

### Editor de cenário e Preparação (mestre)

| Ferramenta | Estado encontrado | Ação |
|---|---|---|
| Terreno, objetos/carimbos, retângulo, linha, balde, parede, porta, rótulo, área, borracha, mover, régua, câmera 2D, pincel 1/2/3, camadas, terrenos, categorias, escala/rotação, undo/redo, snap | OK por código (ferramentas exercitadas na suíte) | — |
| Gerar masmorra/taverna/floresta/vila/caverna | **Floresta quebrava** no meio | Consertado |
| Luz/clima do cenário, publicar cenário, salvar mapa jogável, PNG, JSON | OK por código | sem teste visual do PNG |
| Código slab copiar/importar | OK (ida e volta com acento na auditoria) | — |
| Inspetor de grade e calibração | OK por código | sem teste de toque |
| Atlas (criar/abrir/ligar mapa e imagem/apagar) | OK por código | — |
| Biblioteca da conta (guardar/usar/apagar) | OK por código | depende de login |
| Encontros (criar/criatura/colocar/iniciativa) | Parcial: criaturas caem na gaveta/painel local do mestre, não entram sozinhas na cena principal nem na fila dos jogadores | limite registrado; não prometer |
| Ferramentas de cena: boss/fases, relógios, rumores, tarô, nomes/tabelas, cadeado | OK por código; jogador vê só o revelado | — |
| Caderno do mestre por trecho (compartilhar) | OK; na nuvem via relay | Consertado o caminho nuvem |
| Universal VTT importar | OK por código (parte pura da Preparação) | sem arquivo real de terceiro |

### Imersão

| Ferramenta | Mestre | Jogador / espectador | Estado | Ação |
|---|---|---|---|---|
| Hora do dia, clima, visão dinâmica, telhado some | controla | lê o estado | botões mortos p/ jogador | Consertado (leitura desligada) |
| Câmera aérea/isométrica | — | — | quebrava coordenadas | Removida — só 2D |
| Parede/porta/janela/passagem secreta/apagar, revelar/esconder | desenha | vê o revelado | OK | — |
| Abrir/fechar porta | sim | sim, agora com lista própria | jogador sem caminho na aba | Consertado |
| Objetos vivos (fogueira/lanterna/telhado) | coloca/apaga | vê luz | OK por código | sem teste visual |
| Portal colocar/usar/apagar | coloca | usa, agora com lista própria | jogador sem caminho na aba | Consertado |
| Documentos criar/entregar/recolher/folhear/apagar | cria/entrega | folheia o entregue | OK | — |

### Plugins (ligar/desligar)

| Plugin | Estado encontrado | Ação |
|---|---|---|
| Iniciativa automática | Parcial: painel monta ordem a partir do espelho da gaveta; combate do núcleo é a fila oficial | limite registrado |
| Barras de vida, condições, régua, névoa, área de efeito, iluminação, camada interativa | OK | — |
| Clima e luz | sobrescrito pela Imersão; desligado não limpava | Consertado |
| SoundPad | seção aparecia com plugin desligado; desligar não parava | Consertado |
| Reações | não chegavam na nuvem | Consertado (relay) |
| Relógios, nomes, tabelas, temporizador, calendário, Outliner, ataque/dano | OK (Outliner com itens mortos) | Outliner consertado |
| Contadores compartilhados | duplicava e não sincronizava na nuvem | Consertado |
| Notas adesivas | OK (pin do mestre) | — |
| Lembrete de vez, som de crítico, diário automático | OK por código | áudio sem teste real |
| Modo TV/espectador | prendia a pessoa sem volta | Consertado (Sair da TV) |
| Exportar resumo | OK (ação: exporta e desliga) | — |
| PDFs na mesa | OK local; PDFs pessoais eram sobrescritos no sync | Consertado (preservados, não viajam) |
| Música em loop | não começava p/ jogador na nuvem | Consertado |
| Magias e habilidades | não existia | Novo |

### Ficha livre (+) e trackers

| Bloco | Estado encontrado | Ação |
|---|---|---|
| Barra, símbolos, contador, atributo com dado, relógio | OK | recurso de magia pode ligar neles |
| Ficha livre, ficha de sistema opcional, ficha compacta | OK; sistema é opção, nunca imposto | — |
| Rolagem/macro, inventário, notas rápidas, imagem, turno, atalhos, condições | OK | — |
| Conjunto de linhas | só leitura | Consertado (−/+ por linha) |
| Iniciativa, nomes, tabelas, temporizador, ataque, calendário, Outliner | OK (ver plugins) | — |
| Modelos, lixeira, compartilhar tracker, editar tracker (•••) | OK; compartilhado não sincronizava na nuvem | Consertado |
| Magias e habilidades | não existia | Novo painel no + |

### Ambiente, sessão e social

| Ferramenta | Estado encontrado | Ação |
|---|---|---|
| Clima/luz, SoundPad camadas/volume/silenciar, reações | ver plugins | Consertado |
| Sussurro | só aparelho do mestre | Consertado (relay; mestre lê, declarado) |
| Desconforto discreto | só aparelho do mestre | Consertado (relay, até na cortina) |
| Sugerir painel ao grupo | só aparelho do mestre | Consertado (relay, só mestre sugere) |
| Pedir nova rolagem | só aparelho do mestre | Consertado (relay) |
| Compartilhar trecho de nota | só aparelho do mestre | Consertado (relay) |
| Oportunidades de rolagem | Parcial: criação do mestre não chega ao jogador na nuvem pelo caminho antigo | limite registrado |
| Avançar rodada/relógios ligados | OK por código | — |
| Exportar camada/histórico/resumo | OK | — |
| Cenário/narrativa dirigida | Escondido da navegação por decisão do Cauã | mantido fora |

### Magias e habilidades (novo)

| Ação | Mestre | Jogador | Espectador | Estado |
|---|---|---|---|---|
| Criar em branco / exemplos / editar / duplicar / excluir / favoritar | sim | sim (as próprias) | não | Novo, testado |
| Ligar recurso da ficha e gastar ao usar | sim | sim | não | Novo, testado |
| Usar sem rolagem (só cartão) | sim | sim | não | Novo, testado |
| Usar com rolagem pública/reservada/cega | sim | sim | não | Novo, sigilo testado no servidor |
| Sem saldo / sem usos / recurso sumido | bloqueia sem gastar | idem | — | Novo, testado |
| Biblioteca de grupo (leitura) | vê/usa | lê | lê | Novo, sigilo testado |
| Marcar área no mapa | sim | sim | não | Novo, sem teste de toque |

## Sem teste (honesto)

- Navegador real/Chromium/Playwright: não há neste ambiente. Nada aqui
  prova layout, toque físico, pinça, arrastar token com o dedo ou o cartão
  de magia renderizado de verdade — só código, VM e servidor.
- Multiplayer real entre dois aparelhos/redes distintas (só clientes
  HTTP/SSE locais contra o servidor real).
- Áudio real (SoundPad, música, som de crítico) e liberação de autoplay.
- PDF visual/editável no iframe e arquivos grandes perto do limite.
- Performance em celular fraco e mapa importado gigante.
- Encontro da Preparação entrando na cena principal e oportunidades de
  rolagem chegando ao jogador na nuvem: limites conhecidos, não consertados
  nesta frente para não mexer nos arquivos de token/UI dos outros agentes.

## Arquivos desta frente

- Novo: `src/magias/32-magias-e-habilidades.js`,
  `src/styles/21-ferramentas-magias.css`,
  `tools/test-frente13-ferramentas-magias.mjs`, este documento.
- Editados: `server/server.mjs` (sigilo de magias/trackers/pessoais,
  ações `tracker` e `relay`), `src/rede/19-nuvem.js` (preservar pessoais,
  fundir magias/trackers, música, relay), `src/ficha/06-minha-mesa-e-trackers.js`
  (painel magias, sync nuvem, linhas), `src/plugins/14-extensoes.js`
  (TV, contadores, Outliner, plugin magias, desligar com efeito),
  `src/grids/17-gerador-de-cenario.js` (Floresta, Ambiente por plugin,
  reação na nuvem), `src/imersao/20-graficos-e-imersao.js` +
  `src/styles/11-imersao.css` (só 2D, jogador sem botão morto),
  `tools/build.mjs` (módulo e CSS), `tools/test-acabamento.mjs`
  (ordem do CSS aceita camadas novas).
- Não subiu para o GitHub, versão continua 12.0.0, nenhum ZIP mexido.
