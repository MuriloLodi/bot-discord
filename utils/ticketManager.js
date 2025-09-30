import {
  ChannelType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  EmbedBuilder,
  Colors,
  MessageFlags
} from 'discord.js';
import { CONFIG } from '../config.js';
import { buildTranscriptAttachment } from './transcript.js';
import { canRun } from './cooldown.js';

/** Resolve qualquer entrada de cor (number, '#hex', 'hex', [r,g,b], nome Colors) com fallback seguro */
function resolveColor(input, fallback = Colors.Blurple) {
  if (input == null) return fallback;

  if (typeof input === 'number') return input; // 0xRRGGBB
  if (Array.isArray(input) && input.length === 3) return input; // [r,g,b]
  if (typeof input === 'string') {
    const s = input.trim();
    if (/^#?[0-9a-f]{6}$/i.test(s)) return s.startsWith('#') ? s : `#${s}`;
    if (Colors[s]) return Colors[s]; // permite 'Green', 'Red', etc.
  }
  return fallback;
}

// Procura ticket aberto do mesmo tipo para o usuário (por tópico com marca)
async function hasOpenTicketOfType(guild, tipo, userId) {
  const categoryId = CONFIG.categories[tipo];
  if (!categoryId) return false;

  const children = guild.channels.cache.filter(
    (c) => c.parentId === categoryId && c.type === ChannelType.GuildText
  );
  const mark = `TICKET|${tipo}|${userId}|OPEN`;

  for (const [, ch] of children) {
    if (ch.topic && ch.topic.includes(mark)) return true;
  }
  return false;
}

function channelPermissionOverwrites(guild, userId) {
  return [
    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
    {
      id: userId,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles
      ]
    },
    {
      id: CONFIG.staffRoleId,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.ManageMessages,
        PermissionFlagsBits.AttachFiles
      ]
    }
  ];
}

async function createTicketChannel(interaction, tipo, meta = {}) {
  const guild = interaction.guild;
  const user = interaction.user;

  const name = `${tipo}-${user.username}`.replace(/\s+/g, '-').toLowerCase();
  const topicMark = `TICKET|${tipo}|${user.id}|OPEN`;
  const parent = CONFIG.categories[tipo];

  const channel = await guild.channels.create({
    name,
    type: ChannelType.GuildText,
    parent,
    topic: `${topicMark} | meta: ${JSON.stringify(meta)}`,
    permissionOverwrites: channelPermissionOverwrites(guild, user.id)
  });

  const fecharBtn = new ButtonBuilder()
    .setCustomId('fecharTicket')
    .setLabel(CONFIG.closeMode === 'delete' ? 'Fechar e Deletar' : 'Fechar e Arquivar')
    .setStyle(ButtonStyle.Danger);

  const openEmbed = new EmbedBuilder()
    .setColor(resolveColor(CONFIG.colors.success, Colors.Green))
    .setTitle('🎟️ Ticket Aberto')
    .setDescription(`Olá <@${user.id}>, seu ticket de **${tipo}** foi aberto!`)
    .addFields(
      { name: 'Usuário', value: `${user.tag} (${user.id})`, inline: true },
      { name: 'Tipo', value: tipo, inline: true },
      { name: 'Status', value: 'Aguardando atendimento', inline: true }
    )
    .setTimestamp();

  if (Object.keys(meta).length) {
    const metaStr = Object.entries(meta)
      .map(([k, v]) => `**${k}**: ${String(v)}`)
      .join('\n');
    openEmbed.addFields({ name: 'Detalhes', value: metaStr });
  }

  await channel.send({
    embeds: [openEmbed],
    components: [new ActionRowBuilder().addComponents(fecharBtn)]
  });

  // Log de abertura (embed)
  const logs = guild.channels.cache.get(CONFIG.logsChannelId);
  if (logs?.isTextBased()) {
    const logEmbed = new EmbedBuilder()
      .setColor(resolveColor(CONFIG.colors.success, Colors.Green))
      .setTitle('🟢 Abertura de Ticket')
      .addFields(
        { name: 'Tipo', value: tipo, inline: true },
        { name: 'Usuário', value: `<@${user.id}> (${user.tag})`, inline: true },
        { name: 'Canal', value: `${channel} (\`${channel.id}\`)` }
      )
      .setTimestamp();

    if (Object.keys(meta).length) {
      logEmbed.addFields({ name: 'Meta', value: '```json\n' + JSON.stringify(meta, null, 2) + '\n```' });
    }

    await logs.send({ embeds: [logEmbed] });
  }

  const confirmEmbed = new EmbedBuilder()
    .setColor(resolveColor(CONFIG.colors.success, Colors.Green))
    .setTitle('Ticket Criado')
    .setDescription(`Seu ticket foi criado com sucesso: ${channel}`);

  // ephemeral atualizado → flags
  await interaction.reply({ embeds: [confirmEmbed], flags: MessageFlags.Ephemeral });
}

// Fechar: transcreve, loga e arquiva/deleta
async function closeTicket(interaction) {
  const channel = interaction.channel;
  const guild = interaction.guild;

  const topic = channel.topic || '';
  const raw = topic.match(/TICKET\|([^|]+)\|([^|]+)\|OPEN/);
  const tipo = raw ? raw[1] : 'desconhecido';
  const openerId = raw ? raw[2] : null;

  const waitingEmbed = new EmbedBuilder()
    .setColor(resolveColor(CONFIG.colors.info, Colors.Blurple))
    .setTitle(CONFIG.closeMode === 'delete' ? 'Encerrando e Deletando...' : 'Encerrando e Arquivando...')
    .setDescription('Processando transcrição e fechamento do ticket.');

  await interaction.reply({ embeds: [waitingEmbed], flags: MessageFlags.Ephemeral }).catch(() => {});

  // Transcrição
  const transcriptAttachment = await buildTranscriptAttachment(channel, openerId, { tipo });

  // Log de fechamento (embed + anexo)
  const logs = guild.channels.cache.get(CONFIG.logsChannelId);
  if (logs?.isTextBased()) {
    const logEmbed = new EmbedBuilder()
      .setColor(resolveColor(CONFIG.colors.error, Colors.Red))
      .setTitle('🔴 Fechamento de Ticket')
      .addFields(
        { name: 'Tipo', value: tipo, inline: true },
        { name: 'Fechado por', value: `<@${interaction.user.id}> (${interaction.user.tag})`, inline: true },
        { name: 'Canal', value: `#${channel.name} (\`${channel.id}\`)` }
      )
      .setTimestamp();

    await logs.send({ embeds: [logEmbed], files: [transcriptAttachment] });
  }

  if (CONFIG.closeMode === 'archive') {
    // Arquivar: mover, renomear, travar envios
    await channel.setParent(CONFIG.categories.arquivados).catch(() => {});
    await channel.setName(`closed-${channel.name}`.slice(0, 100)).catch(() => {});
    await channel.permissionOverwrites.edit(channel.guild.roles.everyone.id, { ViewChannel: false }).catch(() => {});
    if (CONFIG.staffRoleId) {
      await channel.permissionOverwrites
        .edit(CONFIG.staffRoleId, {
          ViewChannel: true,
          SendMessages: false,
          ReadMessageHistory: true
        })
        .catch(() => {});
    }
    if (openerId) {
      await channel.permissionOverwrites
        .edit(openerId, {
          ViewChannel: true,
          SendMessages: false,
          ReadMessageHistory: true
        })
        .catch(() => {});
    }
    await channel.setTopic((channel.topic || '').replace('OPEN', 'CLOSED')).catch(() => {});

    const doneEmbed = new EmbedBuilder()
      .setColor(resolveColor(CONFIG.colors.archive, Colors.DarkButNotBlack))
      .setTitle('✅ Ticket Arquivado')
      .setDescription('O ticket foi arquivado com sucesso.');

    await interaction.followUp({ embeds: [doneEmbed], flags: MessageFlags.Ephemeral }).catch(() => {});
  } else {
    const deletingEmbed = new EmbedBuilder()
      .setColor(resolveColor(CONFIG.colors.error, Colors.Red))
      .setTitle('🗑️ Ticket será deletado')
      .setDescription('Este ticket será deletado em **5 segundos**.');

    await interaction.followUp({ embeds: [deletingEmbed], flags: MessageFlags.Ephemeral }).catch(() => {});
    setTimeout(() => channel.delete().catch(() => {}), 5000);
  }
}

// ========== HANDLERS PÚBLICOS ==========

export async function handleSelect(interaction) {
  const tipo = interaction.values?.[0];
  const guild = interaction.guild;
  const user = interaction.user;

  const valid = ['suporte', 'encomenda', 'parceria'];
  if (!valid.includes(tipo)) {
    const invalidEmbed = new EmbedBuilder()
      .setColor(resolveColor(CONFIG.colors.error, Colors.Red))
      .setTitle('Tipo inválido');
    return interaction.reply({ embeds: [invalidEmbed], flags: MessageFlags.Ephemeral });
  }

  // cooldown
  const { allowed, remaining } = canRun(user.id, tipo, CONFIG.cooldownSeconds);
  if (!allowed) {
    const cdEmbed = new EmbedBuilder()
      .setColor(resolveColor(CONFIG.colors.warn, Colors.Yellow))
      .setTitle('Aguarde para abrir novo ticket')
      .setDescription(`⏳ Você precisa aguardar **${remaining}s** para abrir um novo ticket de **${tipo}**.`);
    return interaction.reply({ embeds: [cdEmbed], flags: MessageFlags.Ephemeral });
  }

  // duplicidade
  if (CONFIG.preventDuplicatePerType) {
    const exists = await hasOpenTicketOfType(guild, tipo, user.id);
    if (exists) {
      const dupEmbed = new EmbedBuilder()
        .setColor(resolveColor(CONFIG.colors.warn, Colors.Yellow))
        .setTitle('Ticket já aberto')
        .setDescription(
          `⚠️ Você já possui um ticket **aberto** de **${tipo}**. Aguarde o atendimento ou feche o existente.`
        );
      return interaction.reply({ embeds: [dupEmbed], flags: MessageFlags.Ephemeral });
    }
  }

  // ENCOMENDA → abrir modal para detalhes
  if (tipo === 'encomenda') {
    const modal = new ModalBuilder().setCustomId('modalEncomenda').setTitle('Nova Encomenda');

    const campoDescricao = new TextInputBuilder()
      .setCustomId('desc')
      .setLabel('Descreva o que deseja encomendar')
      .setStyle(TextInputStyle.Paragraph)
      .setRequired(true)
      .setMaxLength(1000);

    const campoPrazo = new TextInputBuilder()
      .setCustomId('prazo')
      .setLabel('Prazo desejado (ex.: 10 dias)')
      .setStyle(TextInputStyle.Short)
      .setRequired(false)
      .setMaxLength(100);

    const campoOrcamento = new TextInputBuilder()
      .setCustomId('orcamento')
      .setLabel('Orçamento previsto (ex.: R$ 500)')
      .setStyle(TextInputStyle.Short)
      .setRequired(false)
      .setMaxLength(100);

    modal.addComponents(
      new ActionRowBuilder().addComponents(campoDescricao),
      new ActionRowBuilder().addComponents(campoPrazo),
      new ActionRowBuilder().addComponents(campoOrcamento)
    );

    await interaction.showModal(modal);
    return;
  }

  // Demais tipos criam direto
  await createTicketChannel(interaction, tipo);
}

export async function handleModalSubmit(interaction) {
  if (interaction.customId !== 'modalEncomenda') return;

  const desc = interaction.fields.getTextInputValue('desc')?.trim() || '';
  const prazo = interaction.fields.getTextInputValue('prazo')?.trim() || '—';
  const orcamento = interaction.fields.getTextInputValue('orcamento')?.trim() || '—';

  const meta = { descricao: desc, prazo, orcamento };
  await createTicketChannel(interaction, 'encomenda', meta);
}

export async function handleButton(interaction) {
  if (interaction.customId === 'fecharTicket') {
    await closeTicket(interaction);
  }
}
