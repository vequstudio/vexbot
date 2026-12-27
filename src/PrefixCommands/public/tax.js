const { calculateTax } = require("../../SlashCommands/public/tax");

module.exports = {
  name: "tax",
  aliases: ["taxcalc"],
  description: "Calculate ProBot tax",
  async execute(message, args) {
    const tax = calculateTax(args[0]);

    if (tax.error) {
      await message.reply(`${tax.error} Example: \`${message.client.prefix}tax 100\``);
      return;
    }

    await message.reply(`The Final Cost Is: **${tax.result}**`);
  },
};
