import {
  ChannelType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle
} from 'discord.js';
import { CONFIG } from '../config.js';
import { buildTranscriptAttachment } from './transcript.js';
import { canRun } from './cooldown.js';

// Checagem de duplicidade: procura ticket aberto do mesmo tipo para o usuário
async function hasOpenTicketOfType(guild, tipo, userId) {
  // Verifica na categoria do tipo
  const categoryId = CONFIG.categories[tipo];
  if (!categoryId) return false;

  const category = guild.channels.cache.get(categoryId);
  if (!category) return false;

  const children = category.children?.cache ?? guild.channels.cache.filter(c => c.parentId === categoryId);
  // Critério: canal cujo tópico contenha o marcador do userId e tipo
  const mark = `TICKET|${tipo}|${userId}|OPEN`;
  for (const [, ch] of children) {
    if (ch.type !== ChannelType.GuildText) continue;
    if (ch.topic && ch.topic.includes(mark)) {
      return true;
    }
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
  const topicMark = `TICKET|${tipo}|${user.id}|OPEN`; // usado pra duplicidade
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

  await channel.send({
    content:
      `🎟️ **Ticket aberto:** ${tipo}\n` +
      `👤 **Usuário:** <@${user.id}>\n` +
      (Object.keys(meta).length ? `📝 **Detalhes:** ${Object.entries(meta).map(([k,v]) => `**${k}**: ${v}`).join(' | ')}` : '') +
      `\n\nUm membro da staff irá atendê-lo em breve.`,
    components: [new ActionRowBuilder().addComponents(fecharBtn)]
  });

  // Log de abertura
  const logs = guild.channels.cache.get(CONFIG.logsChannelId);
  if (logs?.isTextBased()) {
    await logs.send({
      content:
        `🟢 **Abertura de Ticket**\n` +
        `• Tipo: **${tipo}**\n` +
        `• Usuário: <@${user.id}> (${user.tag})\n` +
        `• Canal: ${channel} (${channel.id})\n` +
        (Object.keys(meta).length ? `• Meta: ${JSON.stringify(meta)}` : '')
    });
  }

  await interaction.reply({ content: `✅ Ticket criado: ${channel}`, ephemeral: true });
}

// Fechar: transcreve, loga, e arquiva ou deleta
async function closeTicket(interaction) {
  const channel = interaction.channel;
  const guild = interaction.guild;

  // Extrai infos do tópico
  const topic = channel.topic || '';
  const parts = topic.split('|');
  let tipo = 'desconhecido';
  let openerId = null;
  for (const p of parts) {
    if (p.trim().startsWith('TICKET')) {
      // "TICKET|tipo|userId|OPEN"
      const s = p.trim().split('TICKET')[1]; // "" ou "|tipo|user|OPEN"
      const raw = topic.match(/TICKET\|([^|]+)\|([^|]+)\|OPEN/);
      if (raw) {
        tipo = raw[1];
        openerId = raw[2];
      }
      break;
    }
  }

  await interaction.deferReply({ ephemeral: true }).catch(() => {});

  // Transcrição
  const transcriptAttachment = await buildTranscriptAttachment(channel, openerId, { tipo });

  // Envia log + transcrição
  const logs = guild.channels.cache.get(CONFIG.logsChannelId);
  if (logs?.isTextBased()) {
    await logs.send({
      content:
        `🔴 **Fechamento de Ticket**\n` +
        `• Tipo: **${tipo}**\n` +
        `• Fechado por: <@${interaction.user.id}> (${interaction.user.tag})\n` +
        `• Canal: #${channel.name} (${channel.id})`,
      files: [transcriptAttachment]
    });
  }

  if (CONFIG.closeMode === 'archive') {
    // Arquivar: mover de categoria, renomear e travar envios
    await channel.setParent(CONFIG.categories.arquivados).catch(() => {});
    await channel.setName(`closed-${channel.name}`.slice(0, 100)).catch(() => {});
    await channel.permissionOverwrites.edit(channel.guild.roles.everyone.id, { ViewChannel: false }).catch(() => {});
    await channel.permissionOverwrites.edit(CONFIG.staffRoleId, {
      ViewChannel: true,
      SendMessages: false,
      ReadMessageHistory: true
    }).catch(() => {});
    if (openerId) {
      await channel.permissionOverwrites.edit(openerId, {
        ViewChannel: true,
        SendMessages: false,
        ReadMessageHistory: true
      }).catch(() => {});
    }
    // marca como fechado
    await channel.setTopic((channel.topic || '').replace('OPEN', 'CLOSED')).catch(() => {});
    await interaction.editReply({ content: '✅ Ticket arquivado com sucesso.' }).catch(() => {});
  } else {
    // Deletar
    await interaction.editReply({ content: '🗑️ Ticket será deletado em 5 segundos...' }).catch(() => {});
    setTimeout(() => {
      channel.delete().catch(() => {});
    }, 5000);
  }
}

// ========== HANDLERS PÚBLICOS ==========

export async function handleSelect(interaction, client) {
  const tipo = interaction.values?.[0];
  const guild = interaction.guild;
  const user = interaction.user;

  const valid = ['suporte', 'encomenda', 'parceria'];
  if (!valid.includes(tipo)) {
    return interaction.reply({ content: 'Tipo inválido.', ephemeral: true });
  }

  // cooldown
  const { allowed, remaining } = canRun(user.id, tipo, CONFIG.cooldownSeconds);
  if (!allowed) {
    return interaction.reply({
      content: `⏳ Você precisa aguardar **${remaining}s** para abrir um novo ticket de **${tipo}**.`,
      ephemeral: true
    });
  }

  // duplicidade
  if (CONFIG.preventDuplicatePerType) {
    const exists = await hasOpenTicketOfType(guild, tipo, user.id);
    if (exists) {
      return interaction.reply({
        content: `⚠️ Você já possui um ticket **aberto** de **${tipo}**. Aguarde o atendimento ou feche o existente.`,
        ephemeral: true
      });
    }
  }

  // Se for ENCOMENDA, abre modal para coletar detalhes
  if (tipo === 'encomenda') {
    const modal = new ModalBuilder()
      .setCustomId('modalEncomenda')
      .setTitle('Nova Encomenda');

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

    // guarda qual tipo foi escolhido na "nonce" do usuário via customId? -> usaremos o estado no tópico ao criar
    // aqui basta mostrar o modal; no submit criaremos o ticket
    await interaction.showModal(modal);
    return;
  }

  // demais tipos criam direto
  await createTicketChannel(interaction, tipo);
}

export async function handleModalSubmit(interaction, client) {
  if (interaction.customId !== 'modalEncomenda') return;

  const desc = interaction.fields.getTextInputValue('desc')?.trim() || '';
  const prazo = interaction.fields.getTextInputValue('prazo')?.trim() || '—';
  const orcamento = interaction.fields.getTextInputValue('orcamento')?.trim() || '—';

  const meta = { descricao: desc, prazo, orcamento };
  await createTicketChannel(interaction, 'encomenda', meta);
}

export async function handleButton(interaction, client) {
  if (interaction.customId === 'fecharTicket') {
    await closeTicket(interaction);
  }
}
