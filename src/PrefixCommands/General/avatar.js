const {
  resolveTargetUserId,
  createAvatarCardPayload,
  replyAvatarError,
} = require("../../profile/avatarCard");
const { logger } = require("../../utils/logger");

module.exports = {
  name: "avatar",
  aliases: ["av", "pfp"],
  description: "Display a user's profile card",
  async execute(message, args, client) {
    try {
      let userId = resolveTargetUserId(message, args);

      if (args[0] && !message.mentions.users.size && !/^\d{16,20}$/.test(args[0].replace(/[<@!>]/g, ""))) {
        const query = args.join(" ").toLowerCase();
        const member = message.guild?.members.cache.find(
          (entry) =>
            entry.user.username.toLowerCase() === query ||
            entry.displayName.toLowerCase() === query,
        );
        if (member) userId = member.id;
      }

      const payload = await createAvatarCardPayload(client, {
        userId,
        guild: message.guild,
      });
      await message.reply(payload);
    } catch (error) {
      logger.error("Failed to render avatar card", error);
      await replyAvatarError(message, message.author, "Unable to generate this profile card.");
    }
  },
};
