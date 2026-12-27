const { Events, MessageFlags } = require("discord.js");
const { getCachedAfk, removeAfk, formatAfkRemoval } = require("../../functions/afkManager");
const { commandResponse } = require("../../utils/messages");
const {
  safeReply,
  handleInteractionError,
  startInteractionDiagnostics,
} = require("../../utils/interactionResponse");
const { logger } = require("../../utils/logger");

const handledInteractions = new Set();

function rememberInteraction(interaction) {
  if (!interaction?.id) return false;
  if (handledInteractions.has(interaction.id)) return true;
  handledInteractions.add(interaction.id);
  setTimeout(() => handledInteractions.delete(interaction.id), 15000).unref?.();
  return false;
}

function componentHandler(interaction, client) {
  if (interaction.isButton?.()) return client.buttons.get(interaction.customId);
  if (
    interaction.isStringSelectMenu?.() ||
    interaction.isUserSelectMenu?.() ||
    interaction.isRoleSelectMenu?.() ||
    interaction.isChannelSelectMenu?.() ||
    interaction.isMentionableSelectMenu?.()
  ) {
    return client.selectMenus.get(interaction.customId);
  }
  if (interaction.isModalSubmit?.()) return client.modals.get(interaction.customId);
  return null;
}

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction, client) {
    if (rememberInteraction(interaction)) return;

    const diagnostics = startInteractionDiagnostics(interaction);

    try {
      if (interaction.isAutocomplete?.()) return;

      if (interaction.isChatInputCommand()) {
        const command = client.slashCommands.get(interaction.commandName);

        if (!command) {
          await safeReply(interaction, {
            ...commandResponse(
              interaction.user,
              `The command /${interaction.commandName} was not found.`,
            ),
            flags: MessageFlags.Ephemeral,
          });
          return;
        }

        await command.execute(interaction, client);
        if (
          interaction.guild &&
          interaction.commandName !== "afk" &&
          !command.preserveAfk &&
          getCachedAfk(client, interaction.guild.id, interaction.user.id)
        ) {
          const removed = await removeAfk(client, interaction.guild.id, interaction.user.id).catch((error) => {
            logger.error("AFK removal failed", error);
            return null;
          });
          if (!removed) return;
          await interaction.channel
            ?.send(formatAfkRemoval(interaction.user))
            .catch(() => null);
        }
        return;
      }

      if (
        interaction.isButton?.() ||
        interaction.isAnySelectMenu?.() ||
        interaction.isStringSelectMenu?.() ||
        interaction.isUserSelectMenu?.() ||
        interaction.isRoleSelectMenu?.() ||
        interaction.isChannelSelectMenu?.() ||
        interaction.isMentionableSelectMenu?.() ||
        interaction.isModalSubmit?.()
      ) {
        const handler = componentHandler(interaction, client);
        if (!handler) return;
        await handler(interaction, client);
      }
    } catch (error) {
      await handleInteractionError(interaction, error);
    } finally {
      diagnostics.finish();
    }
  },
};
