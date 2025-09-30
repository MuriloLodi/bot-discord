export const CONFIG = {
  guildId: process.env.GUILD_ID,

  // IDs de categorias (crie no Discord e pegue o ID com o modo desenvolvedor)
  categories: {
    suporte: "ID_CATEGORIA_SUPORTE",
    encomenda: "ID_CATEGORIA_ENCOMENDA",
    parceria: "ID_CATEGORIA_PARCEIRA",
    arquivados: "ID_CATEGORIA_ARQUIVADOS" // para arquivar tickets fechados
  },

  // Cargo da STAFF que pode ver todos os tickets
  staffRoleId: "ID_ROLE_STAFF",

  // Canal para logs (recebe abertura/fechamento e transcrição)
  logsChannelId: "ID_CANAL_LOGS_TICKETS",

  // Modo de fechamento: "archive" (mover e travar) ou "delete" (apagar)
  closeMode: "archive",

  // Cooldown (por usuário+tipo) para não abrir spam de tickets (em segundos)
  cooldownSeconds: 120,

  // Impede múltiplos tickets abertos do mesmo tipo para o mesmo usuário
  preventDuplicatePerType: true
};
