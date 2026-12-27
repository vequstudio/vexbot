const { SlashCommandBuilder, InteractionContextType, ChannelType, MessageFlags, PermissionFlagsBits: P, escapeMarkdown } = require("discord.js");
const { model, models, Schema } = require("mongoose");
const { panel, text: display, heading, rule } = require("../../ui/panels");
const { safeDeferReply, safeEditReply } = require("../../utils/interactionResponse");
const SuggestionChannel = models.SuggestionChannel || model("SuggestionChannel",
  new Schema({ _id: String, channel: { type: String, required: true } }));

module.exports = {
  data: new SlashCommandBuilder().setName("suggest").setDescription("Submit a suggestion or configure the suggestions channel")
    .setContexts(InteractionContextType.Guild)
    .addSubcommand(s => s.setName("post").setDescription("Send a public suggestion with voting")
      .addStringOption(o => o.setName("text").setDescription("Your suggestion").setRequired(true).setMaxLength(700)))
    .addSubcommand(s => s.setName("setup").setDescription("Select a channel or leave blank to disable (Manage Server)")
      .addChannelOption(o => o.setName("channel").setDescription("Suggestions channel").addChannelTypes(ChannelType.GuildText))),
  async execute(i) {
    await safeDeferReply(i, { flags: MessageFlags.Ephemeral });
    const setup = i.options.getSubcommand() === "setup";
    if (setup && !i.memberPermissions.has(P.ManageGuild)) return safeEditReply(i, "Manage Server is required.");
    const guild = i.guild;
    const channelId = setup ? i.options.getChannel("channel")?.id : (await SuggestionChannel.findById(guild.id).lean())?.channel;
    if (!channelId && setup) {
      await SuggestionChannel.deleteOne({ _id: guild.id });
      return safeEditReply(i, "Suggestions disabled.");
    }
    const channel = guild.channels.cache.get(channelId);
    if (!channel) return safeEditReply(i, "Ask a manager to configure /suggest setup.");
    if (!channel.permissionsFor(i.user)?.has([P.ViewChannel, P.SendMessages])) {
      return safeEditReply(i, "You need permission to post in the suggestions channel.");
    }
    if (!channel.permissionsFor(guild.members.me)?.has([P.ViewChannel, P.SendMessages, P.AddReactions, P.ReadMessageHistory])) {
      return safeEditReply(i, "VexBot needs View Channel, Send Messages, Add Reactions and Read Message History there.");
    }
    if (setup) {
      await SuggestionChannel.updateOne({ _id: guild.id }, { $set: { channel: channelId } }, { upsert: true });
      return safeEditReply(i, `Suggestions enabled in <#${channelId}>.`);
    }
    const text = i.options.getString("text", true).trim();
    if (!text) return safeEditReply(i, "Enter a suggestion first.");
    const card = panel([
      heading(`### Community suggestion\n-# From <@${i.user.id}>`, i.user.displayAvatarURL({ size: 128 }), "Author"),
      rule(), display(escapeMarkdown(text)),
    ]);
    card.flags |= MessageFlags.SuppressEmbeds;
    const post = await channel.send(card);
    try {
      await post.react("👍");
      await post.react("👎");
    } catch {
      return safeEditReply(i, `Posted, but voting could not be fully enabled. ${post.url}`);
    }
    return safeEditReply(i, `Suggestion posted. ${post.url}`);
  },
};
