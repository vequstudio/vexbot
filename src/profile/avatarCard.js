const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require("discord.js");
const { fetchProfileData } = require("./fetchProfile");
const { renderProfileCard } = require("./renderProfileCard");
const { commandResponse } = require("../utils/messages");
const { safeEditReply, safeReply } = require("../utils/interactionResponse");

function resolveTargetUserId(source, args = []) {
  if (source.options?.getUser) {
    return source.options.getUser("user")?.id || source.user.id;
  }

  const mentioned = source.mentions?.users?.first();
  if (mentioned) return mentioned.id;

  const raw = args[0]?.replace(/[<@!>]/g, "");
  if (raw && /^\d{16,20}$/.test(raw)) return raw;

  return source.author.id;
}

function buildProfileButtons(profile) {
  const bannerButton = profile.fullBannerUrl
    ? new ButtonBuilder()
        .setStyle(ButtonStyle.Link)
        .setLabel("Banner")
        .setURL(profile.fullBannerUrl)
    : new ButtonBuilder()
        .setStyle(ButtonStyle.Secondary)
        .setCustomId("avatar:banner:unavailable")
        .setLabel("Banner")
        .setDisabled(true);

  return new ActionRowBuilder().addComponents(
    bannerButton,
    new ButtonBuilder()
      .setStyle(ButtonStyle.Link)
      .setLabel("Avatar")
      .setURL(profile.fullAvatarUrl),
    new ButtonBuilder()
      .setStyle(ButtonStyle.Link)
      .setLabel("Profile Link")
      .setURL(profile.profileUrl),
  );
}

async function createAvatarCardPayload(client, { userId, guild }) {
  const profile = await fetchProfileData(client, { userId, guild });
  const buffer = await renderProfileCard(profile);
  const attachment = new AttachmentBuilder(buffer, { name: "vexbot-profile.png" });

  return {
    files: [attachment],
    components: [buildProfileButtons(profile)],
    allowedMentions: { parse: [] },
  };
}

async function replyAvatarError(target, user, message) {
  const payload = {
    ...commandResponse(user, message),
    files: [],
    components: [],
  };

  if (target.deferred || target.replied) {
    await safeEditReply(target, payload).catch(() => null);
    return;
  }

  if (typeof target.reply === "function" && target.author) {
    await target.reply(payload).catch(() => null);
    return;
  }

  await safeReply(target, payload).catch(() => null);
}

module.exports = {
  resolveTargetUserId,
  createAvatarCardPayload,
  replyAvatarError,
};
