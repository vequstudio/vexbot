const { SlashCommandBuilder, InteractionContextType, MessageFlags } = require("discord.js");
const { setAfk, formatAfkReply, DEFAULT_REASON } = require("../../functions/afkManager");
const { commandResponse } = require("../../utils/messages");
const { safeReply, safeDeferReply, safeEditReply } = require("../../utils/interactionResponse");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("afk")
    .setContexts(InteractionContextType.Guild)
    .setDescription("Set your AFK status with a reason")
    .addStringOption((option) =>
      option
        .setName("reason")
        .setDescription("Why you are away")
        .setRequired(false)
        .setMaxLength(200),
    ),
  async execute(interaction, client) {
    if (!interaction.guild) {
      await safeReply(interaction, {
        ...commandResponse(interaction.user, "This command can only be used in a server."),
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    await safeDeferReply(interaction);
    const reason = interaction.options.getString("reason") || DEFAULT_REASON;
    const record = await setAfk(client, interaction.guild.id, interaction.user.id, reason);

    await safeEditReply(interaction, formatAfkReply(interaction.user, record.reason));
  },
};
