import { AttachmentBuilder } from 'discord.js';

export async function fetchAllMessages(channel) {
  const all = [];
  let lastId = null;

  while (true) {
    const options = { limit: 100 };
    if (lastId) options.before = lastId;
    const msgs = await channel.messages.fetch(options);
    if (msgs.size === 0) break;
    all.push(...msgs.values());
    lastId = msgs.last().id;
    if (msgs.size < 100) break;
  }

  // ordena do mais antigo pro mais novo
  all.sort((a, b) => a.createdTimestamp - b.createdTimestamp);
  return all;
}

export async function buildTranscriptAttachment(channel, openerUserId, extraInfo = {}) {
  const msgs = await fetchAllMessages(channel);

  let lines = [];
  lines.push(`# Transcrição do Ticket: ${channel.name}`);
  lines.push(`Canal ID: ${channel.id}`);
  lines.push(`Criado em: ${channel.createdAt?.toISOString()}`);
  if (openerUserId) lines.push(`Aberto por (userId): ${openerUserId}`);
  if (extraInfo && Object.keys(extraInfo).length) lines.push(`Meta: ${JSON.stringify(extraInfo)}`);
  lines.push(`---`);
  lines.push('');

  for (const m of msgs) {
    const author = m.author ? `${m.author.tag} (${m.author.id})` : 'Desconhecido';
    const ts = new Date(m.createdTimestamp).toISOString();
    const content = (m.content || '').replace(/\n/g, '\\n');
    const attachments = m.attachments?.size ? ` [anexos: ${[...m.attachments.values()].map(a => a.url).join(', ')}]` : '';
    lines.push(`[${ts}] ${author}: ${content}${attachments}`);
  }

  const text = lines.join('\n');
  const buf = Buffer.from(text, 'utf-8');
  const fileName = `transcript_${channel.name}_${channel.id}.txt`;
  const attachment = new AttachmentBuilder(buf, { name: fileName });
  return attachment;
}
