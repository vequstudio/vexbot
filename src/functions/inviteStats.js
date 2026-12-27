const { SlashCommandBuilder, InteractionContextType, MessageFlags, PermissionFlagsBits } = require("discord.js");
const { panel, text, rule } = require("../ui/panels");
const { safeReply, safeDeferReply, safeEditReply } = require("../utils/interactionResponse");

function summarize(invites) {
  const counts = new Map();
  for (const invite of invites.values()) {
    const id = invite.inviterId;
    if (!id || invite.uses == null || (invite.expiresTimestamp && invite.expiresTimestamp <= Date.now())) continue;
    counts.set(id, (counts.get(id) || 0) + invite.uses);
  }
  return counts;
}

function inviteStats(leaderboard) {
  const permission = PermissionFlagsBits.ManageGuild;
  const data = new SlashCommandBuilder()
    .setName(leaderboard ? "top-invites" : "invites")
    .setDescription(leaderboard ? "Rank inviters by uses of active links" : "Count uses of a member's active invite links")
    .setContexts(InteractionContextType.Guild).setDefaultMemberPermissions(permission);
  if (!leaderboard) data.addUserOption(o => o.setName("user").setDescription("Invite creator"));
  return {
    data,
    async execute(i) {
      const flags = MessageFlags.Ephemeral;
      if (!i.memberPermissions?.has(permission) || !i.appPermissions?.has(permission)) {
        return safeReply(i, { flags, content: "You and VexBot both need Manage Server." });
      }
      await safeDeferReply(i, { flags });
      const counts = summarize(await i.guild.invites.fetch());
      const target = leaderboard ? null : (i.options.getUser("user") ?? i.user);
      const rows = leaderboard
        ? [...counts].sort((a, b) => b[1] - a[1]).slice(0, 10)
        : [[target.id, counts.get(target.id) ?? 0]];
      const lines = rows.map(([id, uses], index) => {
        const rank = leaderboard ? `**${index + 1}.**  ` : "";
        return `${rank}<@${id}>  ·  **${uses}** ${uses === 1 ? "use" : "uses"}`;
      });
      return safeEditReply(i, panel([
        text(leaderboard ? "## Top inviters" : "## Invite activity"),
        rule(), text(lines.join("\n") || "No tracked links."),
        text("-# Active links only · Deleted and expired links are excluded."),
      ]));
    },
  };
}

module.exports = { inviteStats, summarize };
