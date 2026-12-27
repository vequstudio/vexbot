const { resolveTargetUserId } = require("../../profile/avatarCard");
const { createBannerPayload, replyBannerError } = require("../../profile/userBanner");
const { logger } = require("../../utils/logger");

module.exports = {
  name: "banner",
  description: "Show a user's profile banner",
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

      const payload = await createBannerPayload(client, {
        userId,
        requester: message.author,
      });
      await message.reply(payload);
    } catch (error) {
      logger.error("Failed to fetch profile banner", error);
      await replyBannerError(message, message.author, "Unable to fetch this profile banner.");
    }
  },
};
