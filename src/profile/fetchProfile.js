function formatAbsoluteDate(date) {
  if (!date) return "Unavailable";
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formatRelativeAge(date) {
  if (!date) return "Unavailable";

  const now = new Date();
  let years = now.getFullYear() - date.getFullYear();
  let months = now.getMonth() - date.getMonth();
  let days = now.getDate() - date.getDate();

  if (days < 0) {
    months -= 1;
    const previousMonth = new Date(now.getFullYear(), now.getMonth(), 0);
    days += previousMonth.getDate();
  }

  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const parts = [];
  if (years > 0) parts.push(years === 1 ? "1 year" : `${years} years`);
  if (months > 0) parts.push(months === 1 ? "1 month" : `${months} months`);
  if (!parts.length) parts.push(days <= 1 ? "1 day" : `${days} days`);

  return parts.join(", ");
}

async function fetchProfileData(client, { userId, guild }) {
  const user = await client.users.fetch(userId, { force: true });

  let member = null;
  if (guild) {
    member = await guild.members.fetch({ user: user.id, force: true }).catch(() => null);
  }

  const createdAt = user.createdAt;
  const boostSince = member?.premiumSince
    ? (member.premiumSince instanceof Date ? member.premiumSince : new Date(member.premiumSince))
    : null;
  const joinedAt = member?.joinedAt || null;
  const displayName = member?.displayName || user.globalName || user.username;

  return {
    id: user.id,
    displayName,
    username: user.username,
    discriminator: user.discriminator,
    bot: user.bot,
    avatarUrl: user.displayAvatarURL({ size: 512, extension: "png", forceStatic: true }),
    fullAvatarUrl: user.displayAvatarURL({ size: 4096 }),
    bannerUrl: user.bannerURL({ size: 1024, extension: "png" }) || null,
    fullBannerUrl: user.bannerURL({ size: 4096 }) || null,
    profileUrl: `https://discord.com/users/${user.id}`,
    createdAt,
    createdLabel: formatAbsoluteDate(createdAt),
    createdAge: formatRelativeAge(createdAt),
    joinedAt,
    joinedLabel: joinedAt ? formatAbsoluteDate(joinedAt) : "Unavailable",
    joinedAge: joinedAt ? formatRelativeAge(joinedAt) : "Not a member of this server",
    inGuild: Boolean(member),
    serverBoost: boostSince && !Number.isNaN(boostSince.getTime()) ? { since: boostSince } : null,
  };
}

module.exports = {
  fetchProfileData,
  formatAbsoluteDate,
  formatRelativeAge,
};
