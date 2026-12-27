const { PermissionFlagsBits: P, SlashCommandBuilder, InteractionContextType, ChannelType } = require("discord.js");

// The last field describes input, not the permission policy.
const groups = {
  ...require("./extraCatalog").groups,
  Moderation: {
    ban: ["Ban a current server member", P.BanMembers, "member"],
    kick: ["Remove a member from this server", P.KickMembers, "member"],
    unban: ["Lift a ban using a Discord user ID", P.BanMembers, "id"],
    allbans: ["Browse banned accounts by ID, 10 at a time", P.BanMembers, "list"],
    timeout: ["Restrict a member for a number of minutes", P.ModerateMembers, "member"],
    untimeout: ["Lift an active timeout", P.ModerateMembers, "member"],
    mute: ["Apply a one-minute timeout", P.ModerateMembers, "member"],
    unmute: ["Lift an active timeout", P.ModerateMembers, "member"],
    mymute: ["Check your own timeout", 0n, "self"],
    setnick: ["Change or reset a member's nickname", P.ManageNicknames, "member"],
    clear: ["Review and remove recent unpinned messages", P.ManageMessages, "messages"],
  },
  "Moderation · Cases": {
    warn: ["Record a warning and notify the member", P.ModerateMembers, "member"],
    unwarn: ["Revoke a warning by case ID", P.ModerateMembers, "case"],
    warnings: ["Review active warnings for a user", P.ModerateMembers, "history"],
    records: ["Review recent VexBot cases for a user", P.ModerateMembers, "history"],
    infractions: ["Summarize recorded actions for a user", P.ModerateMembers, "history"],
    stats: ["Count recorded actions by a moderator", P.ModerateMembers, "staff"],
  },
  "Moderation · Voice": {
    vkick: ["Disconnect a member from voice", P.MoveMembers, "member"],
    move: ["Move one member to another voice channel", P.MoveMembers, "member"],
    moveme: ["Move a member into your voice channel", P.MoveMembers, "member"],
    vmute: ["Server-mute a connected member", P.MuteMembers, "member"],
    vunmute: ["Remove a server voice mute", P.MuteMembers, "member"],
    myvmute: ["Check your own voice mute", 0n, "self"],
  },
};
const specs = Object.assign({}, ...Object.values(groups));
const voice = Object.keys(groups["Moderation · Voice"]);
function definition(name) {
  const [description, permission, kind] = specs[name];
  const cmd = new SlashCommandBuilder().setName(name).setDescription(description)
    .setContexts(InteractionContextType.Guild);
  if (permission) cmd.setDefaultMemberPermissions(permission);
  if (kind === "extra") return require("./extraCatalog").options(cmd, name);
  if (["member", "history", "staff", "case"].includes(kind)) {
    cmd.addUserOption(o => o.setName("user").setDescription("Target account").setRequired(kind !== "staff"));
  }
  if (kind === "case") cmd.addStringOption(o => o.setName("case").setDescription("Warning ID shown by /warnings").setRequired(true));
  if (kind === "id") cmd.addStringOption(o => o.setName("id").setDescription("Banned user ID").setRequired(true));
  if (kind === "list") cmd.addStringOption(o => o.setName("after").setDescription("Continue after this user ID"));
  if (kind === "messages") cmd.addIntegerOption(o => o.setName("count").setDescription("Recent messages to inspect, up to 100").setMinValue(1).setMaxValue(100).setRequired(true));
  if (name === "timeout") cmd.addIntegerOption(o => o.setName("minutes").setDescription("1 minute to 28 days").setMinValue(1).setMaxValue(40320).setRequired(true));
  if (name === "move") cmd.addChannelOption(o => o.setName("channel").setDescription("Destination").addChannelTypes(ChannelType.GuildVoice).setRequired(true));
  if (name === "setnick") cmd.addStringOption(o => o.setName("nickname").setDescription("Leave empty to reset").setMaxLength(32));
  if (["member", "messages", "case", "id"].includes(kind)) {
    cmd.addStringOption(o => o.setName("reason").setDescription("Reason recorded in the case log").setMaxLength(180).setRequired(name === "warn"));
  }
  return cmd;
}
module.exports = { groups, specs, voice, definition };
