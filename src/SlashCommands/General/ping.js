const { SlashCommandBuilder, time } = require("discord.js");
const { panel, text, row, button } = require("../../ui/panels");
const { safeReply, safeDeferUpdate, safeEditReply } = require("../../utils/interactionResponse");

function status(client) {
  const ping = Math.round(client.ws.ping);
  const value = ping < 0 ? "Measuring…" : ping + " ms";
  return panel([
    text(`-# VexBot  /  Gateway latency\n## ${value}\nUpdated ${time(new Date(), "R")}`),
    row(button("Refresh", "vex:ping")),
  ], { accent: ping < 0 ? 0x9099a4 : ping >= 250 ? 0xffbd69 : 0x60dfa1 });
}

module.exports = {
  data: new SlashCommandBuilder().setName("ping").setDescription("Check Discord gateway latency"),
  execute: (i, client) => safeReply(i, status(client)),
  buttons: {
    "vex:ping": async (i, client) => {
      await safeDeferUpdate(i);
      await safeEditReply(i, status(client));
    },
  },
};
