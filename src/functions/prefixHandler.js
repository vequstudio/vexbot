const { Collection } = require("discord.js");
const path = require("node:path");
const ascii = require("ascii-table");
const { getJsFiles } = require("./fileLoader");
const { logger } = require("../utils/logger");

async function loadPrefixCommands(client) {
  const table = new ascii("PrefixCommands").setJustify();
  const commandsDir = path.join(__dirname, "../PrefixCommands");

  client.prefixCommands = new Collection();
  client.aliases = new Collection();

  for (const file of getJsFiles(commandsDir)) {
    delete require.cache[require.resolve(file)];

    let command;
    try {
      command = require(file);
    } catch (error) {
      logger.error(`Failed to load prefix command ${path.basename(file)}`, error);
      table.addRow(path.basename(file), "Invalid");
      continue;
    }

    if (!command?.name || typeof command.execute !== "function") {
      table.addRow(path.basename(file), "Invalid");
      continue;
    }

    client.prefixCommands.set(command.name, command);

    if (Array.isArray(command.aliases)) {
      for (const alias of command.aliases) {
        client.aliases.set(alias, command.name);
      }
    }

    table.addRow(`${client.prefix}${command.name}`, "Working");
  }

  logger.info(table.toString());
}

module.exports = { loadPrefixCommands };
