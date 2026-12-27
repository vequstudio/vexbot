const { EmbedBuilder } = require("discord.js");

module.exports = {
  name: "help",
  aliases: ["h", "commands"],
  description: "Show the bot command list",
  async execute(message, _args, client) {
    const slash = [...client.slashCommands.values()]
      .map((command) => `\`/${command.data?.name || command.name}\` — ${command.data?.description || command.description || "No description"}`)
      .join("\n");

    const prefix = [...client.prefixCommands.values()]
      .map((command) => `\`${client.prefix}${command.name}\` — ${command.description || "No description"}`)
      .join("\n");

    const embed = new EmbedBuilder()
      .setTitle("Command List")
      .setColor(0x5865f2)
      .addFields(
        { name: "Slash Commands", value: slash || "None" },
        { name: "Prefix Commands", value: prefix || "None" },
      );

    await message.reply({ embeds: [embed] });
  },
};
