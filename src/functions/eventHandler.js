const path = require("node:path");
const ascii = require("ascii-table");
const { getJsFiles } = require("./fileLoader");
const { logger } = require("../utils/logger");

async function loadEvents(client) {
  const table = new ascii("Events").setJustify();
  const eventsDir = path.join(__dirname, "../events");

  if (!client.__vexEventHandlers) client.__vexEventHandlers = new Map();

  for (const file of getJsFiles(eventsDir)) {
    delete require.cache[require.resolve(file)];
    const event = require(file);

    if (!event?.name || typeof event.execute !== "function") {
      table.addRow(path.basename(file), "Invalid");
      continue;
    }

    const previous = client.__vexEventHandlers.get(event.name);
    if (previous) {
      client.off(event.name, previous);
    }

    const runner = (...args) => event.execute(...args, client);
    client.__vexEventHandlers.set(event.name, runner);

    if (event.once) {
      client.once(event.name, runner);
    } else {
      client.on(event.name, runner);
    }

    table.addRow(event.name, "Working");
  }

  logger.info(table.toString());
}

module.exports = { loadEvents };
