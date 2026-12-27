const { connectToDatabase } = require("./database");
const { loadAfkCache } = require("./afkManager");
const { loadSlashCommands, bindSlashRegistration } = require("./slashHandler");
const { loadEvents } = require("./eventHandler");

async function Run(client) {
  await connectToDatabase();
  await loadAfkCache(client);
  await loadSlashCommands(client);
  await loadEvents(client);
  bindSlashRegistration(client);
}

module.exports = { Run };
