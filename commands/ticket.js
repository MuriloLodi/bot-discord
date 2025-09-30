import { SlashCommandBuilder, ActionRowBuilder, StringSelectMenuBuilder } from 'discord.js';

const command = {
  data: new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('Abrir um ticket de Suporte, Encomenda ou Parceria'),

  async execute(interaction) {
    const menu = new StringSelectMenuBuilder()
      .setCustomId('ticketMenu')
      .setPlaceholder('Selecione o tipo de ticket...')
      .addOptions([
        { label: '🎫 Suporte', value: 'suporte', description: 'Ajuda, dúvidas, problemas' },
        { label: '📦 Encomenda', value: 'encomenda', description: 'Solicitar orçamento ou encomenda' },
        { label: '🤝 Parceria', value: 'parceria', description: 'Propostas comerciais/marketing' }
      ]);

    await interaction.reply({
      content: 'Escolha o tipo de ticket que deseja abrir:',
      components: [new ActionRowBuilder().addComponents(menu)],
      ephemeral: true
    });
  }
};

export default command;
