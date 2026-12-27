const { Client, Collection, GatewayIntentBits, Partials } = require("discord.js");
const { Run } = require("./functions/Build");
const { logger } = require("./utils/logger");

async function startBot() {
  if (!process.env.TOKEN || process.env.TOKEN === "BOT_TOKEN") {
    logger.error("TOKEN is missing. Add your bot token to the .env file.");
    process.exit(1);
  }

  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.GuildVoiceStates,
      ...(process.env.MOD_MEMBERS === "true" ? [GatewayIntentBits.GuildMembers] : []),
      ...(process.env.MOD_PRESENCES === "true" ? [GatewayIntentBits.GuildPresences] : []),
      ...(process.env.MOD_CONTENT === "true" ? [GatewayIntentBits.MessageContent] : []),
    ],
    partials: [Partials.Channel],
  });

  client.slashCommands = new Collection();
  client.buttons = new Collection();
  client.selectMenus = new Collection();
  client.modals = new Collection();
  client.afk = new Collection();

  module.exports.Client = client;

  try {
    await Run(client);
  } catch (error) {
    logger.error("Startup failed", error);
    process.exit(1);
  }

  try {
    await client.login(process.env.TOKEN);
  } catch (error) {
    logger.error("Login failed. Check your bot token.", error);
    process.exit(1);
  }
}

process.on("uncaughtException", (error) => {
  logger.error("Uncaught exception", error);
});

process.on("unhandledRejection", (error) => {
  logger.error("Unhandled rejection", error);
});

module.exports = { startBot };
