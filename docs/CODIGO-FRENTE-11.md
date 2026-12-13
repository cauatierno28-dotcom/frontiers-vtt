# Código e performance — Frente 11

Foco pedido pelo Cauã: abertura rápida, latência percebida baixa e
fluxos principais confiáveis, sem mudar comportamento, sem tocar em
CSS de acabamento nem em artes. Referências de direção (sem copiar
código de ninguém): **Cobalto** = leveza, **Owlbear** = entrar e
jogar, **Foundry** = profundidade/automação opcional e plugins,
**Dark Age** = referência brasileira de mesa completa. Na prática:
a abertura tem que ser leve como Cobalto/Owlbear, e a profundidade
tipo Foundry (preparação, imersão, plugins) não pode cobrar pedágio
de quem só quer entrar e jogar.

## Medições de abertura (`npm run measure:open`)

| | Antes | Depois (mesmos arquivos) | Depois + `19-elevacao.css` (outra frente) |
|---|---|---|---|
| Requisições da abertura | 21 | 4 | 4 |
| Bytes bloqueantes | 734.795 | 92.095 (−87%) | 121.698 |
| Gzip bloqueante | 215.949 | 20.577 (−90%) | 26.047 |
| Total gzip (bloqueante + diferido) | 215.949 | 208.492 | 214.108 |
| Recursos externos bloqueantes | 0 | 0 | 0 |

Leitura honesta: o total de bytes quase não caiu — o ganho é de
**caminho crítico**. Antes eram 18 CSS ligados depois do script
síncrono de 636 KB no corpo da página; agora é 1 CSS no `<head>`
(concatenação byte a byte das camadas, cascata idêntica, provado em
teste) e os 2 scripts com `defer` na mesma ordem (modal → plus),
baixando em paralelo com a pintura. A primeira pintura mostra fundo
escuro + "Abrindo a mesa…" em vez de tela branca. O JS continua
sendo o maior custo: 638 KB crus, 185.633 gzip, **162.638 brotli**
(−12% sobre gzip) servidos pelo servidor.

`measure-open.mjs` agora também reporta requisições, gzip diferido
e total, para a métrica não esconder byte atrás do `defer`.

## Gargalos auditados e o que foi feito

### Abertura (leveza Cobalto / entrar e jogar Owlbear)
- 18 CSS → `dist/css/frontiers.css` único gerado no build
  (`CSS_PARTS` em `tools/build.mjs`); arquivos individuais seguem
  em `dist/css/` para links diretos. `00-tailwind.css` (63 KB)
  continua fora da abertura, como já estava.
- Scripts síncronos no corpo → `defer` no `<head>`, ordem
  preservada; casca mínima de carregamento dentro de `#root`,
  substituída pela primeira renderização.
- Service worker v11: a casca offline agora é a abertura inteira
  (antes faltavam o modal e a maioria dos CSS — offline abria
  quebrado). API continua fora do cache, sempre ao vivo.

### Servidor (latência)
- Estáticos: cache em memória validado por mtime+tamanho, gzip
  nível 9 e brotli qualidade 5 **pré-comprimidos** (antes: relia e
  comprimia 636 KB de JS a cada pedido), `ETag`/`304`,
  `Content-Length`, `HEAD`, teto de 48 MB com descarte do mais
  antigo. Build novo aparece sem reiniciar.
- API JSON: gzip quando passa de 1 KB e o cliente aceita — a visão
  da mesa com mapa em base64 era o maior payload sem compressão.
- Broadcast SSE deduplicado por pessoa+papel: abas da mesma pessoa
  reaproveitam o quadro já filtrado/serializado; o filtro de sigilo
  por destinatário continua idêntico (cortina e segredos provados
  em teste). Presença calculada uma vez por emissão.
- Persistência coalescida e serializada: rajada de salvamentos não
  vira N escritas do banco inteiro; quem chama `persistNow()` só
  resolve depois de uma escrita que inclui a própria mutação
  (mesma durabilidade de antes, provada com rajada de 20 + reinício).
- `keepAliveTimeout` 65 s: menos handshakes na mesma sessão.

### Cliente (latência percebida e CPU ociosa)
- Sincronização do mestre: debounce 900 ms → 450 ms (jogador vê a
  mudança em metade do tempo; o servidor coalesce a rajada).
- `readCampaignInfo()` roda a cada 4 s e reparseava a campanha
  inteira do `localStorage`; agora cacheia pelo texto bruto e só
  reparseia quando muda. Mesmo cache no envio para a nuvem.
- Trilho lateral (650 ms) só escreve no DOM quando algo muda —
  escrita repetida acordava o `MutationObserver` e gerava
  varredura em ciclo; e pula quando a aba está oculta.
  Temporizadores idem (texto só quando o segundo muda).
- Observadores do modal/rascunhos: sem código no link, nenhum
  observador; com código, desliga ao preencher; rascunhos não
  varrem o DOM sem nenhum rascunho guardado.

## Testes

Novo `tools/test-performance.mjs` (`npm run test:performance`, 20
verificações): CSS único é a concatenação exata das camadas na
ordem, última camada por último, scripts `defer` na ordem, zero
externo na abertura, casca do SW completa, brotli/gzip íntegros,
`304`, `HEAD`, traversal não vaza código, mesa livre sem sistema,
visão grande em gzip, cortina fecha sem vazar e reabre devolvendo
a cena, d100 dezenas+unidades coerentes, fórmula inválida e acima
do limite recusadas sem registrar, rajada de 20 salvamentos
durável após reinício.

Asserções antigas que prendiam o formato (CSS individual ligado no
HTML, SW v10) foram atualizadas em `test-acabamento`,
`test-facilidade`, `test-inicial` e `test-preparacao` para o pacote
único — o conteúdo e a ordem continuam verificados.

Todas as suítes verdes ao final: `test`, `test:server`,
`test:immersion`, `test:accounts`, `test:facilidade`,
`test:preparacao`, `test:nucleo`, `test:inicial`, `test:mesas`,
`test:acabamento`, `test:performance`. (Durante a sessão, outras
frentes editaram arquivos em paralelo — ex. `19-elevacao.css`
entrou no `CSS_PARTS` — e houve falhas transitórias de corrida de
build; a rodada final passou inteira.)

## Pendências honestas (próximos saltos, não feitos)

1. **JS de 638 KB é o teto da abertura.** Sem minificação nem
   divisão: preparação (65 KB), gerador dormente (45 KB), bandeja
   (42 KB) e imersão (28 KB) carregam para quem só entra e joga.
   O salto tipo Foundry-sem-pedágio é carregar profundidade sob
   demanda (plugins/preparação/imersão preguiçosos, como já é o
   Three.js) e minificar no build — exige cuidado com o escopo
   compartilhado dos módulos e teste visual, por isso não foi
   feito nesta frente.
2. **Sincronização manda o estado inteiro** (`plus` + `completo` +
   `core`) a cada salvamento, e o servidor grava o banco inteiro
   em JSON a cada escrita. Funciona para mesa entre amigos; escala
   de verdade pede delta por revisão e banco de verdade (SQLite).
3. **SSE sem compressão** (de propósito: flush por evento) e sem
   retomada por `Last-Event-ID`; reconexão recebe a visão inteira.
4. **Sem HTTP/2 nem CDN** no servidor próprio: com 4 requisições
   isso pesa pouco, mas imagens de mapa/token em base64 dentro do
   estado continuam sendo o payload dominante em mesa grande.
5. Latência real em aparelho/rede do Cauã não foi medida aqui —
   só bytes, requisições e comportamento local. Medir no celular
   dele (4G) é o próximo passo antes de declarar "rápido".
