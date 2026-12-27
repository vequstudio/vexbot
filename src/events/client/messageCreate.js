const { Events } = require("discord.js");
const { getCachedAfk, removeAfk, formatAfkRemoval, formatAfkMentions } = require("../../functions/afkManager");

async function notifyAfkMentions(message, client) {
  if (!message.guild || !message.mentions.users.size) return;

  const notices = [];

  for (const user of message.mentions.users.values()) {
    if (user.bot || user.id === message.author.id) continue;

    const afk = getCachedAfk(client, message.guild.id, user.id);
    if (!afk) continue;

    notices.push({ user, record: afk });
  }

  if (!notices.length) return;

  const reply = await message.reply(formatAfkMentions(notices)).catch(() => null);

  if (!reply) return;

  setTimeout(() => {
    reply.delete().catch(() => null);
  }, 7000);
}

module.exports = {
  name: Events.MessageCreate,
  async execute(message, client) {
    if (message.author.bot || !message.guild) return;

    if (getCachedAfk(client, message.guild.id, message.author.id)) {
      await removeAfk(client, message.guild.id, message.author.id);
      await message.reply(formatAfkRemoval(message.author)).catch(() => null);
    }

    await notifyAfkMentions(message, client);
  },
};
