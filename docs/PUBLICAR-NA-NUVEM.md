# Publicar o Frontiers na nuvem gratuita — passo a passo

Você não precisa programar. São duas contas gratuitas (GitHub e a
hospedagem), uns 15 minutos na primeira vez, e depois o link da mesa
fica permanente para mandar aos amigos.

## Qual hospedagem escolher

**Recomendada: Railway (plano Free).** É a única gratuita hoje com
disco persistente (volume de 0,5 GB), ou seja: a campanha salva no
servidor continua lá depois que o serviço dorme ou reinicia. O plano
Free dá US$ 1 de crédito por mês, sem cartão; o serviço dorme após
alguns minutos sem uso e acorda na primeira visita.

**Alternativa mais simples: Render (plano Free).** Deploy muito fácil
e 750 horas grátis por mês, mas o disco é temporário: quando o
serviço dorme ou é republicado, os arquivos somem — incluindo a
campanha salva no servidor. Serve para testar, não para campanha
longa, a menos que você exporte o backup JSON toda sessão.

Fly.io hoje é só teste curto para contas novas; não recomendo para a
mesa.

## Passo 1 — Colocar o projeto no GitHub

1. Crie uma conta gratuita em github.com (se ainda não tiver).
2. Clique em **New repository**, nomeie `frontiers-vtt`, pode deixar
   **Private** (privado) e crie.
3. Na página do repositório vazio, clique em **uploading an existing
   file** e arraste o conteúdo do ZIP do projeto (as pastas `src`,
   `server`, `assets`, `tools`, `docs` e os arquivos `package.json`,
   `README.md`, `render.yaml`). Não precisa enviar `dist/` nem
   `node_modules/` — a hospedagem monta sozinha.
4. Clique em **Commit changes**.

## Passo 2 — Publicar na Railway (recomendado)

1. Crie a conta gratuita em railway.com, entrando com o GitHub.
2. **New Project → Deploy from GitHub repo** e escolha
   `frontiers-vtt`.
3. A Railway detecta Node sozinha. Confira:
   - **Build Command:** `npm run build`
   - **Start Command:** `npm start`
4. **Volume (importante, é onde a campanha mora):** no serviço,
   abra **Settings → Volumes → Add Volume**, monte em `/data`.
5. **Variável de ambiente:** em **Variables**, adicione
   `DATA_DIR` = `/data`. (A `PORT` a Railway define sozinha; o
   servidor já lê ela.)
6. Em **Settings → Networking → Generate Domain** para ganhar o
   endereço público, algo como `frontiers-vtt.up.railway.app`.
7. Espere o deploy ficar verde e abra o endereço. A primeira visita
   após dormir pode demorar alguns segundos.

## Passo 2 (alternativa) — Publicar no Render

1. Crie a conta gratuita em render.com, entrando com o GitHub.
2. **New → Blueprint**, escolha o repositório: o arquivo
   `render.yaml` do projeto já configura tudo (build, start e plano
   Free).
3. Clique em **Apply** e espere o deploy. O endereço fica algo como
   `frontiers-vtt.onrender.com`.
4. Lembre do aviso: no plano Free do Render o disco é temporário e a
   campanha do servidor some quando o serviço dorme ou republica.
   Exporte o backup JSON ao fim de cada sessão, ou use a Railway.

## Passo 3 — Criar a mesa e mandar o link

1. Abra o endereço publicado e crie a sala como mestre, do mesmo
   jeito de sempre. Na primeira vez, a sala é criada na nuvem e a
   **chave do mestre** fica guardada no navegador de quem criou —
   guarde essa chave (ela aparece no armazenamento do site; sem ela,
   ninguém entra como mestre naquela sala).
2. O link permanente da sala é o endereço + `/sala/CODIGO`, por
   exemplo `https://frontiers-vtt.up.railway.app/sala/ABC123`.
3. Mande esse link no grupo. Os amigos abrem, digitam o nome e caem
   na mesa — sem cadastro, sem instalar nada. Quem quiser instala
   como app pelo navegador.
4. Você não precisa ser o mestre nem deixar o PC ligado: a mesa vive
   na nuvem, a campanha salva no servidor e a rolagem oficial é
   gerada e registrada lá.

## Variáveis de ambiente (referência)

| Variável   | Para quê                                             | Padrão     |
|------------|------------------------------------------------------|------------|
| `PORT`     | porta do servidor (a hospedagem define)              | `5173`     |
| `DATA_DIR` | pasta onde salas e campanhas são salvas              | `./data`   |
| `HOST`     | endereço de escuta                                   | `0.0.0.0`  |

## Problemas comuns

- **Primeira visita demorando:** o plano gratuito dorme sem uso.
  Abra o link um minuto antes da sessão para acordar.
- **Campanha sumiu no Render:** é o disco temporário do plano Free.
  Migre para a Railway com volume, ou exporte o backup toda sessão.
- **“Sala não encontrada”:** confira o código; ele tem 6 caracteres
  e o link já preenche.
- **Atualizar o site:** envie os arquivos novos ao GitHub; a
  hospedagem republica sozinha. Na Railway com volume, a campanha
  continua salva.
