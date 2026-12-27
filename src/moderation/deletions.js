const { Events } = require("discord.js");
const recent = new Map();
const ttl = 600000;
module.exports = {
  name: Events.MessageDelete,
  execute(m) {
    if (!m.guildId || !m.author || m.author.bot || m.webhookId) return;
    const key = m.guildId + ":" + m.channelId;
    clearTimeout(recent.get(key)?.timer);
    const timer = setTimeout(() => recent.delete(key),ttl);
    timer.unref();
    recent.set(key,{ timer, at:Date.now(), author:m.author.id,
      body:process.env.MOD_CONTENT === "true" ? m.content?.slice(0,220) : null });
  },
  read(guild,channel) {
    const entry = recent.get(guild+":"+channel);
    return entry && Date.now()-entry.at < ttl ? entry : null;
  },
};
