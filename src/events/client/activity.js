const {Events}=require("discord.js");
const {award}=require("../../members/xp");
module.exports={
  name:Events.MessageCreate,
  async execute(m) {
    if(!m.guildId || !m.author || m.author.bot || m.system || m.webhookId || m.member?.pending) return;
    await award(m.guildId,m.author.id,"text");
  },
};
