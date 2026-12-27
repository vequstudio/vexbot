const { SlashCommandBuilder, MessageFlags } = require("discord.js");
const { panel, text, media } = require("../../ui/panels");
const { safeReply } = require("../../utils/interactionResponse");

module.exports = {
  data: new SlashCommandBuilder().setName("semoji").setDescription("Get image links for up to 10 custom emoji")
    .addStringOption(o => o.setName("emoji").setDescription("Paste custom Discord emoji").setRequired(true).setMaxLength(600)),
  async execute(interaction) {
    const input = interaction.options.getString("emoji", true);
    const links = new Map();
    for (const [, animated, name, id] of input.matchAll(/<(a?):(\w{2,32}):(\d{17,20})>/g)) {
      const url = `https://cdn.discordapp.com/emojis/${id}.${animated ? "gif" : "png"}?size=256`;
      links.set(id, { name, url });
      if (links.size === 10) break;
    }
    if (!links.size) return safeReply(interaction, {
      content: "Choose a custom Discord emoji. Standard emoji have no Discord image link.",
      flags: MessageFlags.Ephemeral,
    });
    const items = [...links.values()];
    const gallery = media(items[0].url, items[0].name);
    gallery.items = items.map(({ name, url }) => ({ media: { url }, description: name }));
    return safeReply(interaction, panel([
      gallery, text(items.map(({ name, url }) => `[${name}](<${url}>)`).join("  ·  ")),
    ]));
  },
};
