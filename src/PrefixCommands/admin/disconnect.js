const { PermissionFlagsBits, EmbedBuilder } = require("discord.js");

module.exports = {
  name: "disconnect",
  aliases: ["dc"],
  description: "Disconnect a member from a voice channel",
  async execute(message, args) {
    if (!message.member.permissions.has(PermissionFlagsBits.MoveMembers)) {
      await message.reply("You need the Move Members permission to use this command.");
      return;
    }

    const member =
      message.mentions.members.first() ||
      (args[0] ? await message.guild.members.fetch(args[0]).catch(() => null) : null);

    if (!member) {
      await message.reply(`Usage: \`${message.client.prefix}disconnect @user\``);
      return;
    }

    if (!member.voice.channel) {
      await message.reply("That member is not in a voice channel.");
      return;
    }

    if (member.id === message.author.id) {
      await message.reply("You cannot disconnect yourself with this command.");
      return;
    }

    await member.voice.disconnect();

    const embed = new EmbedBuilder().setDescription(
      `Disconnected **${member.user.username}** from voice.`,
    );

    await message.reply({ embeds: [embed] });
  },
};
