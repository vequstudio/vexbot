const { Events } = require("discord.js");
const { logger } = require("../../utils/logger");

module.exports = {
  name: Events.ClientReady,
  once: true,
  async execute(readyClient) {
    require("../../ui/hero").getCommandBanner();
    require("../../community/giveaway").schedule(readyClient);
    require("../../members/xp").schedule(readyClient);
    logger.info(`Logged in as: ${readyClient.user.tag}`);
    logger.info(`Slash commands: ${readyClient.slashCommands.size}`);
  },
};
