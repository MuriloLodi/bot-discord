import 'dotenv/config';
import { REST, Routes } from 'discord.js';
import fs from 'node:fs';

const commands = [];
const files = fs.readdirSync('./commands').filter(f => f.endsWith('.js'));
for (const f of files) {
  const command = (await import(`./commands/${f}`)).default;
  commands.push(command.data.toJSON());
}

const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);

try {
  console.log('🔄 Registrando comandos (guild)...');
  await rest.put(
    Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID),
    { body: commands }
  );
  console.log('✅ Comandos registrados!');
} catch (err) {
  console.error('Erro ao registrar comandos:', err);
}
