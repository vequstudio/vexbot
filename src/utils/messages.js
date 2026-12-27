const SILENT_MENTIONS = {
  parse: [],
  repliedUser: false,
};

function userTag(user) {
  if (!user) return "";
  if (typeof user === "string") {
    return user.startsWith("<@") ? user : `<@${user}>`;
  }
  return `<@${user.id}>`;
}

function bold(text) {
  return `**${text}**`;
}

function detailLine(label, value) {
  return `> ${bold(`${label}:`)} ${value}`;
}

function formatDetails(details = []) {
  return details
    .filter((item) => item && item.label && item.value !== undefined && item.value !== null && item.value !== "")
    .map((item) => detailLine(item.label, item.value));
}

function withMentions(content) {
  return {
    content,
    allowedMentions: SILENT_MENTIONS,
  };
}

function commandResponse(user, message, details = []) {
  const lines = [`${userTag(user)} — ${bold(message)}`, ...formatDetails(details)];
  return withMentions(lines.join("\n"));
}

function noticeResponse(message, details = []) {
  const lines = [bold(message), ...formatDetails(details)];
  return withMentions(lines.join("\n"));
}

function formatSince(date) {
  if (!date) return "just now";

  const seconds = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 1000));

  if (seconds < 10) return "just now";
  if (seconds < 60) return `${seconds} seconds ago`;

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return minutes === 1 ? "1 minute ago" : `${minutes} minutes ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;

  const days = Math.floor(hours / 24);
  return days === 1 ? "1 day ago" : `${days} days ago`;
}

module.exports = {
  SILENT_MENTIONS,
  userTag,
  bold,
  detailLine,
  commandResponse,
  noticeResponse,
  formatSince,
  withMentions,
};
