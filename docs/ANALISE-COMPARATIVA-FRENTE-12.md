# Frente 12 — Análise comparativa: Owlbear × Foundry × Dark Age × Cobalto × Frontiers

Data: 13/12/2026. Escopo: pesquisa e comparação. Nenhum código foi
alterado nesta frente; itens (a) são lista para o coordenador aplicar
ou confirmar se já estão em outra frente. Bloqueantes de sigilo de
rolagem/chat/link/papel/cortina estão com outros especialistas em
paralelo e **não** são duplicados aqui — aparecem só como distância
de paridade.

Regras do dono respeitadas em toda recomendação: mesas livres sem
sistema imposto, públicas opcionais (privada é o padrão), ficha em
branco com **+**, um sistema de dados só, sem cenário/narrativa na
navegação, sem copiar arte/código — só comportamento, com
implementação própria.

## Método e limites da pesquisa

- Fontes públicas oficiais/documentação de cada referência (URLs no
  fim). Sem uso logado nem teste mão-na-massa de concorrente: o que
  cada um "faz" é o que a página oficial declara, não sensação de uso
  medida.
- Frontiers: código local (`src/`, `server/server.mjs`, docs das
  frentes 3–11), README e site publicado testado via HTTP em
  13/12/2026: página inicial `200` (1.403 B, ~0,5 s),
  `GET /api/health` → `{"ok":true,"service":"frontiers-vtt","rooms":3}`,
  `GET /api/public-rooms` → `{"rooms":[]}` (nenhuma mesa pública
  aberta no momento do teste). Nenhuma sala foi criada para esta
  análise. Multiplayer real entre aparelhos e toque físico seguem
  **não medidos** (limite já registrado nos docs internos).
- **Cobalto — evidência e limite:** buscas na web não retornam o
  Cobalto como VTT (resultados são ruído; um índice de domínios
  lista `cobaltorpg.com` como registrado em 28/11/2026). Porém o
  endereço direto **responde e é verificável**: página oficial em
  inglês, "Free. Light and complete", com as alegações citadas
  abaixo. Isso corrige o registro anterior de
  `docs/PESQUISA-DESIGN.md` §8.1 ("não verificável publicamente") —
  hoje há página oficial, mas ela é só vitrine: sem documentação,
  sem preços/planos, sem termos visíveis na página inicial. Tudo
  sobre Cobalto aqui é **alegação do fabricante**, não fato testado.
- Preços citados são os publicados nas páginas oficiais na data da
  consulta e mudam.

## 1. Owlbear Rodeo — entrar e jogar

Ponto forte documentado: foco declarado na experiência do mapa de
batalha (mapas, tokens, desenho, texto, névoa), tudo no navegador,
responsivo mobile/desktop. O mestre cria conta e sala; **jogador só
abre o link, pede para entrar e o mestre aceita** — conta de jogador
só se quiser trazer o próprio token. Cena é espaço infinito; dock por
tipo de imagem (Maps, Props, Mounts, Characters, Attachments,
Notes); duplicar token numera automaticamente. Dados e iniciativa
são **extensões oficiais ligáveis por sala**, não núcleo — o resto
(ficha, automação) também vive no ecossistema de extensões. Permissões
por camada (criar/editar/apagar por tipo, incluindo névoa) controlam o
que o jogador pode mexer.

- **Entrar/convidar:** o padrão-ouro da categoria — link + aceite,
  sem cadastro do jogador.
- **Mesa/cena:** canvas infinito, névoa robusta, dock de assets por
  tipo; detecção automática de névoa (Forecast) é recurso pago.
- **Dados/trackers:** extensão oficial; um sistema só, visível à mesa.
- **Ficha:** não tem ficha nativa — delega a extensões/serviços
  externos. É escolha de escopo, não falha.
- **Preparação:** asset manager + cenas salvas; sem compêndio nem
  preparação profunda.
- **Sigilo/papéis:** aceite de entrada + permissões por camada.
- **Celular:** responsivo declarado na documentação.
- **Arte/identidade:** minimalista, ferramenta some atrás do mapa.
- **Não copiar:** modelo pago por armazenamento/salas (grátis:
  200 MB e 2 salas; Fledgling US$ 3,99/mês, Bestling US$ 7,99/mês) —
  o Frontiers é grátis e sem teto de salas para os amigos; e a
  ausência de ficha, que no Frontiers é o centro (8,0 na avaliação
  externa).

## 2. Foundry VTT — profundidade opcional

Ponto forte documentado: plataforma de módulos. Módulos adicionam
conteúdo (compêndios de aventuras, atores, itens, cenas, diários,
tabelas, playlists), mudam UI e comportamento, e se combinam por
mundo, ligando/desligando dentro do mundo. Compêndios guardam o que
não está em uso, reduzem peso do mundo e têm permissão por papel
(OWNER/OBSERVER/NONE para mestre assistente, jogador confiável e
jogador). Licença paga única (US$ 50 citados em página oficial de
pacote), roda no computador/servidor do dono, jogadores entram pelo
navegador sem instalar; iluminação dinâmica, paredes/portas, macros
com script e hotbar fazem parte do núcleo/sistemas.

- **Entrar/convidar:** jogador entra pelo navegador, mas alguém
  hospeda e mantém o servidor — fricção que o Frontiers já removeu
  com a nuvem.
- **Mesa/cena:** cenas configuráveis, luz dinâmica, paredes/portas,
  névoa de exploração.
- **Dados:** fórmulas, macros, chat com rolagens; profundidade via
  sistema/módulo.
- **Ficha:** definida pelo sistema instalado — o oposto da ficha em
  branco do Frontiers; copiar isso quebraria a direção do dono.
- **Preparação:** o padrão-ouro — compêndios, pastas, diários,
  importar aventura pronta.
- **Sigilo/papéis:** permissão por documento e por papel, granular.
- **Celular:** navegador, mas a experiência é desenhada para PC;
  não é o forte declarado.
- **Arte/identidade:** neutra de plataforma; identidade vem do sistema.
- **Não copiar:** licença paga e auto-hospedagem, complexidade de
  instalação/compatibilidade de módulos, sistemas impostos e
  conteúdo premium com chave. Do Foundry importa o **padrão**:
  profundidade atrás de interruptor, preparação reutilizável,
  permissão granular — não o ecossistema.

## 3. Dark Age RPG — imersão brasileira

Ponto forte declarado na página oficial: VTT brasileiro, 100% em
português, navegador + celular, grátis no essencial (mapa interativo,
fichas, dados 3D, músicas, handouts, guildas; personagens ilimitados
e até 3 campanhas como mestre). Mapas 2D, 2,5D (até 5/campanha no
grátis) e 3D com luz, clima, hora do dia e câmera em 1ª/3ª pessoa
(criar 3D é dos planos Duque/Arquiduque, a partir de R$ 20/mês).
Visão dinâmica com paredes, objetos com luz e som, portais, desenho
colaborativo, réguas. Handouts 3D (livro que folheia, carta,
pergaminho, celular de NPC) e mesa de investigação. Fichas nativas
dos sistemas fortes no Brasil (Ordem Paranormal, D&D 5e 2014/2024,
Vampiro V20, Tormenta20, Fabula Ultima, Slashers) + Ficha Universal.
Guildas e hub "Descubra" para encontrar grupo.

- **Entrar/convidar:** conta gratuita para todos, incluindo jogadores
  dos mapas 3D — mais fricção que link+código, compensada por
  descoberta de mesas.
- **Mesa/cena:** o mais forte dos quatro em cena viva (clima, hora,
  luz, portal, 2,5D/3D).
- **Dados:** 3D integrados à ficha/iniciativa.
- **Ficha:** nativa por sistema + universal; integrada ao token.
- **Preparação:** geradores de mapa (masmorra, caverna, castelo,
  cidade, vila), mundos prontos, calendário de campanha.
- **Sigilo/papéis:** visão dinâmica e revelação; detalhe de permissão
  não documentado publicamente.
- **Celular:** declarado funcionar no celular.
- **Arte/identidade:** vende cena, não ferramenta; identidade própria
  consistente nas divulgações, mostrando a mesa em uso.
- **Não copiar:** fichas de sistemas licenciados/populares como
  núcleo (direção do dono é mesa livre), mapas 3D atrás de plano
  pago como requisito de imersão, e nenhuma arte. Do Dark Age importa:
  imersão mora na cena e se apresenta jogando.

## 4. Cobalto RPG — leveza (alegações oficiais, não testadas)

A página oficial declara: grátis, leve e completo; abre no navegador
sem instalar, "link e a mesa está pronta"; PC, celular e tablet com a
mesma mesa, celular em pé ou deitado; abre em segundos; **token
automático** (sobe a imagem, sai token pronto com moldura e anel);
tudo numa mesa só (mapas animados, névoa, dados 3D, fichas, macros,
som, tokens, tabelas); som embutido com playlists em um clique;
ficha por blocos sem código **ou colando HTML/CSS de ficha
existente**; "qualquer sistema" (a página lista D&D 5e); três temas,
janelas em **gavetas**, mesa limpa, ajuda em cada janela.

- **Entrar/convidar:** alega link direto; fluxo de convite/papéis não
  documentado.
- **Mesa/cena:** mapas animados e névoa alegados, sem detalhe.
- **Dados:** 3D alegados, sem detalhe de sigilo/registro.
- **Ficha:** blocos (paridade com o Frontiers) + importar HTML/CSS —
  este último é o único ponto onde o Cobalto declara algo que o
  Frontiers não tem.
- **Preparação:** tabelas e playlists alegadas; sem detalhe.
- **Sigilo/papéis:** nada público — não inventar.
- **Celular:** alegação mais explícita dos quatro (retrato e paisagem).
- **Arte/identidade:** vitrine limpa, em inglês — o Frontiers ganha
  em português e identidade própria.
- **Não copiar:** nada verificável para copiar além do comportamento
  já adotado (gavetas, token automático, ajuda por janela — Frente 5
  já entregou). Sem preços/termos públicos, não dá para afirmar
  modelo de negócio.

## 5. Frontiers hoje (código + publicado)

Já tem, por frente entregue: entrada por código/link sem cadastro e
mesas públicas opcionais com vagas/expulsão (9); conta opcional com
convite por papel (4); mapa do mestre com grids customizáveis,
ocultar/mostrar tabuleiro inteiro (cortina), tokens de foto com anéis
prontos (5); um sistema de dados com face de cima = resultado e
registro único; ficha em branco com **+**, blocos arrastáveis, modelos
livres (5, 9); gavetas sem empilhar, ajuda **?** por janela, 4 temas,
macros pela porta oficial, PWA (5); imersão com paredes/portas/
janelas/passagem secreta, visão dinâmica, hora do dia, clima,
documentos que folheiam, objetos com luz/som, portais, câmeras (3);
preparação do mestre com editor de mapas, atlas aninhado, biblioteca
reutilizável entre mesas, encontros com spawn+iniciativa, cadeado com
senha no servidor, tarô/rumores/relógios/tabelas, caderno por trecho
(6); plugins ligáveis; página inicial com demonstração sem cadastro
(8, 11). Publicado e respondendo (health acima), mas com
multiplayer real, celular fraco e toque físico ainda não medidos.

Ou seja: em **lista de recursos** o Frontiers já cobre os quatro
pilares. A distância para as referências não é principalmente
"falta função" — é acabamento, prova de uso real e descoberta das
funções que já existem.

## 6. Tabela por fluxo: referência forte × Frontiers × distância × ação

| Fluxo | Referência forte | Frontiers hoje | Distância | Ação |
|---|---|---|---|---|
| Entrar/convidar | Owlbear: link + aceite, sem conta | Link/código sem conta, pública opcional, convite por papel | Paridade funcional; falta prova em aparelho real e aceite explícito de quem entra por link privado | (a) confirmar fluxo de aceite/espera; testar 2 aparelhos |
| Mesa/cena | Dark Age: cena viva 2,5D/3D, clima/hora | Paredes, visão dinâmica, clima, hora, portais, câmeras (Frente 3) | Cena em repouso parecer viva; mapas animados (Cobalto alega); 3D de verdade não existe | (a) polir repouso/legibilidade; (b) mapa animado e 3D são decisão de escopo/custo |
| Dados/trackers | Owlbear: um toque, todos veem, relançar claro | Sistema único, face=resultado, registro único, macros oficiais | Sigilo de rolagem em correção paralela; sensação (som, relançar, recentes) sem prova | (a) recentes como atalho + som por superfície, se ainda não houver; não duplicar sigilo |
| Ficha | Frontiers é a referência (8,0); Cobalto: blocos + HTML/CSS | Em branco com +, blocos arrastáveis, modelos livres | Importar ficha HTML/CSS; compartilhar modelo de ficha entre mesas/pessoas | (b) HTML/CSS é decisão (segurança/escopo); (a) exportar/importar modelo próprio em JSON |
| Preparação | Foundry: compêndio, pastas, aventura pronta | Editor, atlas, biblioteca entre mesas, encontros, UVTT (Frente 6) | Busca/organização da biblioteca, importar/exportar mesa inteira, duplicar cena | (a) busca + duplicar + exportar/importar JSON da mesa |
| Sigilo/papéis | Foundry: permissão por documento/papel | Filtro por destinatário no servidor, cortina, papéis | Bloqueantes em correção paralela; permissão fina por item (ver/editar) além de mestre/jogador/espectador | (c) permissão granular estilo Foundry é futuro; não travar o básico |
| Celular | Cobalto (alega retrato/paisagem); Owlbear responsivo | PWA, gavetas, densidade; não medido em aparelho fraco | Prova real: abertura, toque, retrato, internet lenta | (a) roteiro de teste em celular real antes de qualquer recurso novo |
| Arte/identidade | Dark Age: vende cena, mostra jogando | Identidade verde/cobre, artes embutidas, demo jogável | Página inicial provar com a mesa real em uso, não só arte | (a) demo/guia já existem (8/11) — conferir se mostram imersão/dados/ficha em 30 s |
| Som | Cobalto/Dark Age: playlists em um clique | SoundPad, música própria em loop, som de objeto | Playlist nomeada reutilizável entre mesas | (c) futuro/opcional |
| Descoberta/comunidade | Dark Age: guildas + Descubra | Mesas públicas com vagas, sem busca/moderação | Busca/categoria/denúncia só fazem sentido com mesas públicas em uso | (c) futuro, atrelado a uso real |
| Extensões | Foundry/Owlbear: ecossistema de terceiros | Plugins internos ligáveis | SDK de terceiros é outro produto (segurança, suporte) | (c) futuro; (b) se o Cauã quiser abrir para terceiros |
| Névoa automática | Owlbear Forecast (pago): detecta salas | Névoa/cortina e paredes desenhadas; UVTT importa paredes | Detecção automática de paredes em imagem | (c) futuro; UVTT já cobre quem prepara fora |

## 7. Classificação das distâncias

### (a) Corrigir direto já — óbvio/seguro, para o coordenador aplicar ou confirmar se já está em outra frente

1. Teste real de 2 aparelhos (celular + PC, redes distintas):
   entrar por link, rolar, mover token, cortina, reconectar. É a
   maior distância hoje e não é código novo — é prova.
2. Celular em retrato: conferir gaveta, trilho, bandeja de dados e
   ficha sem cobrir o mapa; abertura em internet lenta.
3. Dados: rolagens recentes como atalho de um toque e relançar
   explícito, mantendo um sistema só e face de cima = resultado.
4. Biblioteca/preparação: busca por nome, duplicar item/cena e
   exportar/importar a mesa (JSON) para backup e troca de aparelho.
5. Ficha: exportar/importar modelo de ficha próprio (JSON) entre
   mesas — sem HTML de terceiros.
6. Página inicial: garantir que a demonstração mostre em ~30 s os
   quatro pilares (entrar, dado, ficha com +, cena com hora/clima).
7. Atualizar `docs/PESQUISA-DESIGN.md` §8.1: Cobalto hoje tem página
   oficial verificável (vitrine em inglês, sem docs/preços).

### (b) Decisão do Cauã — custo, gosto ou escopo

1. Mapas animados (vídeo/GIF como mapa) e qualquer passo rumo a mapa
   3D de verdade: peso no celular e custo de hospedagem.
2. Importar ficha em HTML/CSS estilo Cobalto: poder grande, risco de
   segurança e de quebrar a ficha em branco simples.
3. Abrir plugins para terceiros (SDK): vira plataforma, com suporte
   e moderação.
4. Guildas/descoberta além da lista pública atual: só com mesas
   públicas em uso e moderação pensada.
5. Qualquer recurso pago/plano: hoje tudo grátis é vantagem
   competitiva; cobrar muda o produto.

### (c) Futuro/opcional

Permissão granular por documento (Foundry), playlists reutilizáveis,
detecção automática de paredes/névoa (Forecast), busca/categorias/
denúncia nas mesas públicas, automação de regras por sistema
(sempre opcional e escondida, nunca imposta).

## 8. Notas: antes e meta realista

Avaliação externa recente: **5,5/10 geral (intermediário)** e
**ficha livre 8,0** — são os únicos números externos; o resto abaixo
é estimativa desta análise, marcada como tal, para orientar a meta.

| Área | Antes (estimativa, salvo indicação) | Meta pós-correções |
|---|---|---|
| Geral | 5,5 (externa) | **6,5–7,0** |
| Ficha livre | 8,0 (externa) | 8,0–8,5 (manter o centro) |
| Entrar/convidar | ~6,5 | 7,5 (com prova em 2 aparelhos) |
| Mesa/cena e imersão | ~5,5 | 6,5 |
| Dados | ~6,0 | 7,0 (após sigilo + sensação) |
| Preparação | ~6,0 | 7,0 |
| Sigilo/papéis | ~4,0 (bloqueantes abertos) | 7,0 (só se as correções paralelas fecharem e forem testadas) |
| Celular | ~5,0 (não medido) | 6,5 (só com teste real) |
| Arte/identidade | ~6,0 | 7,0 |

Meta honesta: **6,5–7,0** depois de fechar os bloqueantes de sigilo
(outras frentes), provar multiplayer/celular reais e aplicar os
itens (a). Nota 8+ exigiria uso real repetido com amigos, acabamento
de cena comparável ao Dark Age e tempo de maturação — prometer isso
agora seria inflar. O caminho de 7 para 8 é uso e polimento, não
mais uma lista de recursos: a lista já cobre os quatro pilares.

## Fontes

- Owlbear Rodeo — documentação (getting started, convite, extensões,
  responsivo): https://docs.owlbear.rodeo/docs/getting-started/
- Owlbear Rodeo — permissões por camada:
  https://docs.owlbear.rodeo/extensions/reference/permission/
- Owlbear Rodeo — planos e preços: https://www.owlbear.dev/pricing
- Foundry VTT — módulos: https://foundryvtt.com/article/modules/
- Foundry VTT — compêndios: https://foundryvtt.com/article/compendium/
- Foundry VTT — desenvolvimento de módulos e permissões de compêndio:
  https://foundryvtt.com/article/module-development/
- Dark Age RPG — página oficial (planos, mapas 3D, sistemas, guildas):
  https://darkagerpg.com/
- Cobalto RPG — página oficial (vitrine; sem docs/preços públicos):
  https://cobaltorpg.com
- Frontiers publicado: https://frontiers-vtt-production.up.railway.app
  (`/api/health`, `/api/public-rooms` consultados em 13/12/2026)
