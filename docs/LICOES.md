# Lições — erros desde o início viram regra + teste

Projeto recomeçado do zero em 13/12/2026 por decisão do Cauã ("Apaga tudo e começa do zero", sem backup). Isto não é backup de código: é a memória dos erros.

| Erro cometido | Regra no projeto novo | Prova |
|---|---|---|
| Empilhar recurso sobre fluxo quebrado | Base primeiro: entrar, mesa, ficha, dados, chat, sigilo. Imersão depois | Testes multi-cliente da base verdes antes de publicar |
| Declarar pronto/10/10 por teste interno | Nota só com uso real; relatório diz o que não foi testado | Relatório honesto de cada entrega |
| Sigilo de rolagem vazando pelo estado geral | Histórico/total gerados por pessoa no servidor; bandeja nunca viaja no estado | Teste mestre/autor/terceiro/espectador após salvar/reconectar |
| Chat sumindo ao salvar | Eventos confirmados aplicados em todos, inclusive mestre; salvar nunca apaga histórico | Teste 6 mensagens, salvar, reiniciar, conferir |
| Link de convite travando | Caminhos absolutos; HTML só em rota de página; 404 de verdade | Teste link em janela limpa / asset inexistente |
| Papel local chamando jogador de mestre | Papel único confirmado pelo servidor; UI só lê a sessão | Teste jogador sem controles de mestre |
| Cortina sem cobrir | Cortina opaca, cena retida até liberar | Teste quem já estava e quem acabou de entrar |
| Token no mapa errado | Uma cena só; destino nomeado antes de inserir | Teste foto/token entra na cena ao vivo |
| Preparação/cenário/narrativa removidos e voltando | Não existe preparação, editor de cenário nem narrativa neste produto | Teste de ausência no build servido |
| Trilho de botões poluindo | Só símbolos, nome no hover/toque; navegação mínima | Auditoria de botões no relatório |
| Cache servindo versão velha | Hash nos arquivos + SW com atualização forçada desde o dia 1 | Teste de cache busting |
| Dois sistemas de dados | Um registro oficial único no servidor | Teste iniciativa/magia/ficha no mesmo histórico |
| Dado 6 em cima, resultado 12 | Total = face de cima = registro, sempre | Teste geométrico + regressão nomeada |
| Ficha por cena em vez de personagem | Ficha é do personagem, ligada ao token | Teste reconectar e ficha continua |
| Pressa sem revisar | Pensar, revisar como jogador e mestre, celular e PC | Checklist no relatório |

Regras permanentes do Cauã: mesas livres sem sistema imposto; sistema (Gênesis) ele adiciona depois, não preencher por ele; só 2D na mesa; grátis; entrar sem login.
