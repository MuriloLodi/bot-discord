# Discord Ticket Bot (Completo)

Bot de tickets para **Suporte**, **Encomendas** e **Parceria**, com:

- Slash command `/ticket`
- Canal privado por ticket (usuário + staff)
- **Prevenção de duplicados** (por tipo/usuário)
- **Cooldown** por usuário/tipo
- **Modal** para Encomendas (pede descrição/prazo/orçamento)
- **Fechamento** com botão:
  - **Arquivo de transcrição (.txt)** enviado ao canal de logs
  - Modo **archive** (mover e travar) ou **delete**
- Permissões para anexos, histórico, etc.

## Requisitos

- Node.js 18+
- Criar categorias no servidor e anotar os IDs:
  - Suporte, Encomenda, Parceria, Arquivados
- Criar um canal de logs e anotar o ID
- Um cargo de STAFF e anotar o ID

## Setup

```bash
npm i
cp .env.example .env
# edite .env com DISCORD_TOKEN, CLIENT_ID, GUILD_ID
# edite config.js com IDs das categorias, staff e logs
npm run deploy
npm start
