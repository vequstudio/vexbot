module.exports = {
  name: "ping",
  aliases: ["p"],
  description: "Show the bot response time",
  async execute(message, _args, client) {
    await message.reply(`Bot Ping: ${client.ws.ping}ms`);
  },
};
