const { SlashCommandBuilder } = require("discord.js");
const { resolveTargetUserId } = require("../../profile/avatarCard");
const { createBannerPayload, replyBannerError } = require("../../profile/userBanner");
const { safeDeferReply, safeEditReply } = require("../../utils/interactionResponse");
const { logger } = require("../../utils/logger");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("banner")
    .setDescription("Show a user's profile banner")
    .addUserOption((option) =>
      option.setName("user").setDescription("The user to display").setRequired(false),
    ),
  async execute(interaction, client) {
    await safeDeferReply(interaction);

    try {
      const userId = resolveTargetUserId(interaction);
      const payload = await createBannerPayload(client, {
        userId,
        requester: interaction.user,
      });
      await safeEditReply(interaction, payload);
    } catch (error) {
      logger.error("Failed to fetch profile banner", error);
      await replyBannerError(interaction, interaction.user, "Unable to fetch this profile banner.");
    }
  },
};
