const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MediaGalleryBuilder,
  MessageFlags,
} = require("discord.js");
const { commandResponse, userTag } = require("../utils/messages");
const { safeEditReply, safeReply } = require("../utils/interactionResponse");

const BANNER_URL_OPTIONS = {
  size: 4096,
  forceStatic: false,
};

async function fetchUserBanner(client, userId) {
  const user = await client.users.fetch(userId, { force: true });
  const bannerUrl = user.bannerURL(BANNER_URL_OPTIONS) || null;

  return {
    user,
    bannerUrl,
    animated: Boolean(user.banner?.startsWith("a_")),
  };
}

function buildBannerPayload(bannerUrl) {
  const gallery = new MediaGalleryBuilder().addItems((item) =>
    item.setURL(bannerUrl).setDescription("Profile banner"),
  );

  const downloadRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setStyle(ButtonStyle.Link)
      .setLabel("Download Banner")
      .setURL(bannerUrl),
  );

  return {
    content: null,
    embeds: [],
    components: [gallery, downloadRow],
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: { parse: [] },
  };
}

function missingBannerResponse(requester, target) {
  if (!target || target.id === requester.id) {
    return commandResponse(requester, "You do not have a profile banner.");
  }

  return commandResponse(requester, "This user does not have a profile banner.", [
    { label: "User", value: userTag(target) },
  ]);
}

async function createBannerPayload(client, { userId, requester }) {
  const { user, bannerUrl } = await fetchUserBanner(client, userId);

  if (!bannerUrl) {
    return missingBannerResponse(requester, user);
  }

  return buildBannerPayload(bannerUrl);
}

async function replyBannerError(target, user, message) {
  const payload = {
    ...commandResponse(user, message),
    files: [],
    components: [],
  };

  if (target.deferred || target.replied) {
    await safeEditReply(target, payload).catch(() => null);
    return;
  }

  await safeReply(target, payload).catch(() => null);
}

module.exports = {
  BANNER_URL_OPTIONS,
  fetchUserBanner,
  buildBannerPayload,
  missingBannerResponse,
  createBannerPayload,
  replyBannerError,
};
