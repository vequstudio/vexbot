const { setAfk, formatAfkReply, DEFAULT_REASON } = require("../../functions/afkManager");
const { commandResponse } = require("../../utils/messages");

module.exports = {
  name: "afk",
  aliases: ["away"],
  description: "Set your AFK status with a reason",
  async execute(message, args, client) {
    if (!message.guild) {
      await message.reply(commandResponse(message.author, "This command can only be used in a server."));
      return;
    }

    const reason = args.join(" ").trim() || DEFAULT_REASON;
    const record = await setAfk(client, message.guild.id, message.author.id, reason);

    await message.reply(formatAfkReply(message.author, record.reason));
  },
};
