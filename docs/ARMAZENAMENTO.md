# Armazenamento do Frontiers no Railway
## Pare antes de publicar
A auditoria de 15/12 verificou dois projetos Railway ligados a este repositório. O domínio público consultado informava origem local (`/app/data`), arquivo atual presente e zero salas carregadas na partida. Isso é consistente com a perda em redeploy, mas não confirma sozinho a ausência de montagem nem identifica a causa exata de uma sala específica. Os dois projetos não devem ser tratados como réplicas de um banco compartilhado.
Não reinicie, conecte um volume, mude DATA_DIR ou dispare outro deploy antes de salvar o estado atual. Montar um volume não copia automaticamente o conteúdo existente.

1. No Railway, identifique o serviço que responde por `frontiers-vtt-production.up.railway.app` em Networking. Confira a configuração do outro projeto separadamente se houver campanhas usadas nele. Não misture bancos.
2. A partir de acesso legítimo ao container em execução, copie privadamente o arquivo inteiro indicado pela configuração de armazenamento. A versão verificada em produção usava `/app/data/frontiers-v2.json`. Confira o tamanho e SHA-256 da cópia; não cole o JSON nem tokens de acesso em chats ou issues. Em paralelo, a exportação de campanha dentro da mesa protege conteúdo daquela campanha, mas **não** substitui o banco completo.
3. Em um computador autorizado, use `node tools/restaurar-backup.mjs /copia/segura.json /diretorio-novo` para validar uma cópia e restaurar em pasta isolada. Rode uma instância de teste com esse DATA_DIR; confirme salas, fichas, mapas e controle de visibilidade usando perfis autorizados.
4. Depois da cópia verificada, planeje uma janela sem sessões ativas. Anexe o volume apenas nessa etapa; coloque o banco verificado em um diretório nesse volume, sem sobrescrever um destino inesperado. Defina `DATA_DIR` para o local verificado dentro do volume e `FRONTIERS_REQUIRE_PERSISTENT=1` nesta versão. A checagem bloqueia gravações se o diretório não estiver dentro da montagem anunciada pelo Railway.
5. Confirme que a versão sobe carregando os dados antes de anunciar a migração. Crie uma sala de verificação nova e privada. Confirme-a pelo mesmo domínio após um redeploy controlado. Configure backups de volume de acordo com o plano autorizado e mantenha a cópia inicial fora do serviço.

Comandos auxiliares desta versão:
- `node tools/salvar-snapshot.mjs ORIGEM.json DESTINO_NOVO.json` valida e compara os bytes de uma cópia local com SHA-256. Não substitui um destino existente.
- `node tools/restaurar-backup.mjs BACKUP.json DIRETORIO_NOVO` valida e grava em um diretório de teste novo. Não toca em um banco em produção.

[Volumes no Railway](https://docs.railway.com/volumes) · [Backups de volume](https://docs.railway.com/volumes/backups)
