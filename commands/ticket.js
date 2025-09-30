import { SlashCommandBuilder, ActionRowBuilder, StringSelectMenuBuilder, EmbedBuilder } from 'discord.js';
import { CONFIG } from '../config.js';

const command = {
  data: new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('Abrir um ticket de Suporte, Encomenda ou Parceria'),

  async execute(interaction) {
    const menu = new StringSelectMenuBuilder()
      .setCustomId('ticketMenu')
      .setPlaceholder('Selecione o tipo de ticket...')
      .addOptions(
        { label: '🎫 Suporte', value: 'suporte', description: 'Ajuda, dúvidas, problemas' },
        { label: '📦 Encomenda', value: 'encomenda', description: 'Orçamento/solicitação de encomenda' },
        { label: '🤝 Parceria', value: 'parceria', description: 'Propostas comerciais/marketing' }
      );

    const embed = new EmbedBuilder()
      .setColor(CONFIG.colors.info)
      .setTitle('Abrir Ticket')
      .setDescription('Escolha abaixo o **tipo de ticket** que deseja abrir:')
      .addFields(
        { name: '🎫 Suporte', value: 'Ajuda técnica, dúvidas e problemas' },
        { name: '📦 Encomenda', value: 'Solicitação de orçamento/encomenda' },
        { name: '🤝 Parceria', value: 'Propostas comerciais e marketing' }
      )
      .setFooter({ text: `Solicitado por ${interaction.user.tag}` })
      .setTimestamp();

    await interaction.reply({
      embeds: [embed],
      components: [new ActionRowBuilder().addComponents(menu)],
      ephemeral: true
    });
  }
};

export default command;
