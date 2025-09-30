export const CONFIG = {
  guildId: process.env.GUILD_ID,

  // Cores (podem vir do .env como '#RRGGBB' ou nomes válidos do Discord.js Colors)
  colors: {
    info: process.env.COLOR_INFO || 0x5865f2,     // Roxo Discord
    success: process.env.COLOR_SUCCESS || 0x57f287, // Verde
    warn: process.env.COLOR_WARN || 0xfee75c,       // Amarelo
    error: process.env.COLOR_ERROR || 0xed4245,     // Vermelho
    archive: process.env.COLOR_ARCHIVE || 0x2b2d31  // Cinza escuro
  },

  // IDs de categorias
  categories: {
    suporte: process.env.CATEGORIA_SUPORTE,
    encomenda: process.env.CATEGORIA_ENCOMENDA,
    parceria: process.env.CATEGORIA_PARCEIRA, // atenção ao nome da env: PARCEIRA
    arquivados: process.env.CATEGORIA_ARQUIVADOS
  },

  // Cargo da STAFF
  staffRoleId: process.env.STAFF_ROLE,

  // Canal de logs
  logsChannelId: process.env.LOGS_CHANNEL,

  // Opções
  closeMode: process.env.CLOSE_MODE || 'archive',
  cooldownSeconds: Number(process.env.COOLDOWN_SECONDS) || 120,
  preventDuplicatePerType: process.env.PREVENT_DUPLICATE === 'true'
};
