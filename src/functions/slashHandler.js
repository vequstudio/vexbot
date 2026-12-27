const { Collection, REST, Routes, Events } = require("discord.js");
const path = require("node:path");
const ascii = require("ascii-table");
const { getJsFiles } = require("./fileLoader");
const { logger } = require("../utils/logger");

function registerComponentHandlers(client, command) {
  if (command.buttons) {
    for (const [customId, handler] of Object.entries(command.buttons)) {
      client.buttons.set(customId, handler);
    }
  }

  if (command.selectMenus) {
    for (const [customId, handler] of Object.entries(command.selectMenus)) {
      client.selectMenus.set(customId, handler);
    }
  }

  if (command.modals) {
    for (const [customId, handler] of Object.entries(command.modals)) {
      client.modals.set(customId, handler);
    }
  }
}

async function loadSlashCommands(client) {
  const table = new ascii("SlashCommands").setJustify();
  const commands = [];
  const commandsDir = path.join(__dirname, "../SlashCommands");

  client.slashCommands = new Collection();
  client.commands = client.slashCommands;

  for (const file of getJsFiles(commandsDir)) {
    delete require.cache[require.resolve(file)];

    let command;
    try {
      command = require(file);
    } catch (error) {
      logger.error(`Failed to load slash command ${path.basename(file)}`, error);
      table.addRow(path.basename(file), "Invalid");
      continue;
    }

    if (!command || (!command.data && !command.name && !command.execute)) {
      continue;
    }

    if (command.data?.name && typeof command.execute === "function") {
      commands.push(command.data.toJSON());
      client.slashCommands.set(command.data.name, command);
      registerComponentHandlers(client, command);
      table.addRow(`/${command.data.name}`, "Working");
      continue;
    }

    if (command.name && command.description && typeof command.execute === "function") {
      commands.push({
        name: command.name,
        description: command.description,
        options: command.options || [],
      });
      client.slashCommands.set(command.name, command);
      registerComponentHandlers(client, command);
      table.addRow(`/${command.name}`, "Working");
      continue;
    }

    table.addRow(path.basename(file), "Invalid");
  }

  logger.info(table.toString());
  client.slashCommandsData = commands;
  return commands;
}

async function registerSlashCommands(client) {
  const token = process.env.TOKEN;
  const clientId = process.env.CLIENT_ID || client.user.id;
  const guildId = process.env.GUILD_ID;
  const rest = new REST({ version: "10" }).setToken(token);
  const body = client.slashCommandsData || [];

  try {
    if (guildId) {
      const data = await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body });
      client.commandIds = new Map(data.map(c => [c.name, c.id]));
      logger.info(`Registered ${data.length} guild slash commands`);
      return;
    }

    const data = await rest.put(Routes.applicationCommands(clientId), { body });
    client.commandIds = new Map(data.map(c => [c.name, c.id]));
    logger.info(`Registered ${data.length} global slash commands`);
  } catch (error) {
    logger.error("Failed to register slash commands", error);
  }
}

function bindSlashRegistration(client) {
  client.once(Events.ClientReady, () => registerSlashCommands(client));
}

module.exports = {
  loadSlashCommands,
  registerSlashCommands,
  bindSlashRegistration,
};
