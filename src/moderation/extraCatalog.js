const { PermissionFlagsBits: P, ChannelType } = require("discord.js");
const manage = P.ManageRoles | P.ModerateMembers;
const groups = {
  "Moderation · Restrictions": {
    setupblacklistchat: ["Configure a dedicated chat and blacklist role", P.ManageGuild | P.ManageRoles],
    blacklist: ["Restrict a member to the configured chat", manage],
    "remove-blacklist": ["Release a chat restriction", manage],
    blocked: ["List current VexBot blacklist entries", manage],
    prison: ["Assign the dedicated isolation role", manage],
    unprison: ["Release a member from isolation", manage],
    myprison: ["Check your isolation status", 0n],
    blockpic: ["Restrict uploads and link embeds", manage],
    removeblockpic: ["Restore uploads and embeds", manage],
    dinfractions: ["Adjust the manual infraction count by one", P.ModerateMembers],
  },
  "Moderation · Activity": {
    adminlist: ["List human administrators", P.ManageGuild],
    rooms: ["See administrators in voice and out of voice", P.ManageGuild],
    lastvoice: ["Show up to ten members currently in voice", P.MoveMembers],
    snipe: ["Review the last cached deletion here within ten minutes", P.ManageMessages | P.ReadMessageHistory],
    kickofflinebots: ["Owner review of offline bots, up to five per batch", P.KickMembers],
    "unban-all": ["Owner review of bans, up to five per batch", P.BanMembers],
  },
  "Moderation · Server": {
    aemoji: ["Upload a custom emoji", P.CreateGuildExpressions],
    addstickers: ["Upload a PNG sticker", P.CreateGuildExpressions],
    feel: ["Configure a support channel and publish its welcome panel", P.ManageGuild],
    close: ["Archive and lock a private ticket thread", P.ManageThreads],
    delete: ["Export recent messages and delete a closed private ticket", P.ManageThreads],
  },
};
for (const group of Object.values(groups)) for (const spec of Object.values(group)) spec.push("extra");
function options(cmd, name) {
  const str = (key, desc, max, required = true) => cmd.addStringOption(o =>
    o.setName(key).setDescription(desc).setMaxLength(max).setRequired(required));
  if (["prison","blockpic","blacklist","unprison","removeblockpic","remove-blacklist","dinfractions"].includes(name)) {
    cmd.addUserOption(o => o.setName("user").setDescription("Server member").setRequired(true));
    if (name === "dinfractions") cmd.addStringOption(o => o.setName("change").setDescription("Manual count")
      .setRequired(true).addChoices({name:"Add one",value:"add"},{name:"Remove one",value:"remove"}));
    str("reason", "Case reason", 180);
  }
  if (["setupblacklistchat","feel"].includes(name)) cmd.addChannelOption(o =>
    o.setName("channel").setDescription("Destination").addChannelTypes(ChannelType.GuildText).setRequired(true));
  if (["setupblacklistchat","prison","blockpic"].includes(name)) cmd.addRoleOption(o =>
    o.setName("role").setDescription("Owner only • dedicated role with preconfigured denies").setRequired(name === "setupblacklistchat"));
  if (["aemoji","addstickers"].includes(name)) {
    cmd.addAttachmentOption(o => o.setName("image").setDescription("Discord image attachment").setRequired(true));
    str("name","Expression name",name === "aemoji" ? 32 : 30);
    if (name === "addstickers") str("emoji","Related Unicode emoji",32);
  }
  if (name === "delete") str("ticket","Closed ticket ID from /close",20);
  if (name === "feel") str("message","Welcome and channel guidelines", 220, false);
  if (["adminlist","rooms","blocked"].includes(name)) cmd.addIntegerOption(o =>
    o.setName("page").setDescription("Page number").setMinValue(1).setMaxValue(100000));
  return cmd;
}
module.exports = { groups, options };
