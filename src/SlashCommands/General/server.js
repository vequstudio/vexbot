const { SlashCommandBuilder, InteractionContextType, escapeMarkdown, time, ChannelType, MessageFlags } = require("discord.js");
const { panel, text, rule, row, button, link, heading } = require("../../ui/panels");
const { withHero } = require("../../ui/hero");
const { safeDeferReply, safeEditReply } = require("../../utils/interactionResponse");

function overview(i) {
  const g = i.guild;
  const icon = g.iconURL({ size: 512 });
  const buttons = [button("Channel breakdown", "vex:channels")];
  if (icon) buttons.push(link("Server icon", g.iconURL({ size: 2048 })));
  const banner = g.bannerURL({ size: 2048 });
  if (banner) buttons.push(link("Banner", banner));
  const card = panel([
    heading(`## ${escapeMarkdown(g.name)}\nOwned by <@${g.ownerId}>\n-# Created ${time(g.createdAt, "D")} · ${time(g.createdAt, "R")}`, icon, "Server icon"),
    rule(),
    text(`**${g.roles.cache.size - 1}** roles  ·  **${g.emojis.cache.size}** emoji  ·  **${g.premiumSubscriptionCount ?? 0}** boosts\n-# Server ID  ${g.id}`),
    row(...buttons),
  ]);
  const metric = g.memberCount.toLocaleString("en-US") + (g.memberCount === 1 ? " member" : " members");
  withHero(i, card, metric, "VexBot  /  Community");
  if (!card.files) card.components[0].components.unshift(text("## " + metric));
  return card;
}

module.exports = {
  data: new SlashCommandBuilder().setName("server").setDescription("Explore this server and its channels")
    .setContexts(InteractionContextType.Guild),
  async execute(i) {
    await safeDeferReply(i);
    return safeEditReply(i, overview(i));
  },
  buttons: {
    "vex:channels": async i => {
      await safeDeferReply(i, { flags: MessageFlags.Ephemeral });
      const counts = new Map();
      for (const channel of i.guild.channels.cache.values()) {
        if (channel.isThread() || !channel.permissionsFor(i.user)?.has("ViewChannel")) continue;
        const name = ({
          [ChannelType.GuildText]: "Text", [ChannelType.GuildVoice]: "Voice",
          [ChannelType.GuildForum]: "Forums", [ChannelType.GuildAnnouncement]: "Announcements",
          [ChannelType.GuildStageVoice]: "Stages", [ChannelType.GuildCategory]: "Categories",
          [ChannelType.GuildMedia]: "Media",
        })[channel.type] ?? "Other";
        counts.set(name, (counts.get(name) ?? 0) + 1);
      }
      const list = [...counts].map(([name, count]) => `**${count}**  ${name}`);
      await safeEditReply(i, panel([text("## Visible to you"), rule(), text(list.join("\n") || "No visible channels.")],
        { privateReply: true }));
    },
  },
};
