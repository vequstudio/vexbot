const { SlashCommandBuilder, InteractionContextType, MessageFlags, PermissionFlagsBits } = require("discord.js");

const { panel, text, row, link } = require("../../ui/panels");
const { safeReply, safeDeferReply, safeEditReply } = require("../../utils/interactionResponse");

const permission = PermissionFlagsBits.CreateInstantInvite;
module.exports = {
  data: new SlashCommandBuilder().setName("invite").setDescription("Get a private invite valid for 24 hours and 3 uses")
    .setContexts(InteractionContextType.Guild).setDefaultMemberPermissions(permission),
  async execute(i) {
    const flags = MessageFlags.Ephemeral;
    if (!i.channel?.createInvite || i.channel.isThread()) {
      return safeReply(i, { flags, content: "Use this in a regular server channel." });
    }
    if (!i.memberPermissions?.has(permission) || !i.appPermissions?.has(permission)) {
      return safeReply(i, { flags, content: "You and VexBot both need Create Invite in this channel." });
    }
    await safeDeferReply(i, { flags });
    const invite = await i.channel.createInvite({
      maxAge: 86400, maxUses: 3, unique: true, reason: "Requested by " + i.user.id,
    });
    return safeEditReply(i, panel([
      text(`## Your invite link\n\`${invite.url}\`\n-# Expires in 24 hours or after 3 uses`),
      row(link("Open invite", invite.url)),
    ]));
  },
};
