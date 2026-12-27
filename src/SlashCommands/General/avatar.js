const { SlashCommandBuilder } = require("discord.js");
const {
  resolveTargetUserId,
  createAvatarCardPayload,
  replyAvatarError,
} = require("../../profile/avatarCard");
const { safeDeferReply, safeEditReply } = require("../../utils/interactionResponse");
const { logger } = require("../../utils/logger");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("avatar")
    .setDescription("Display a user's profile card")
    .addUserOption((option) =>
      option.setName("user").setDescription("The user to display").setRequired(false),
    ),
  async execute(interaction, client) {
    await safeDeferReply(interaction);

    try {
      const userId = resolveTargetUserId(interaction);
      const payload = await createAvatarCardPayload(client, {
        userId,
        guild: interaction.guild,
      });
      await safeEditReply(interaction, payload);
    } catch (error) {
      logger.error("Failed to render avatar card", error);
      await replyAvatarError(interaction, interaction.user, "Unable to generate this profile card.");
    }
  },
};
