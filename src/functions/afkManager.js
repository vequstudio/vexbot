const Afk = require("../models/Afk");
const {
  commandResponse,
  noticeResponse,
  formatSince,
  userTag,
  withMentions,
} = require("../utils/messages");
const { logger } = require("../utils/logger");

const DEFAULT_REASON = "No reason provided";

function cacheKey(guildId, userId) {
  return `${guildId}:${userId}`;
}

function displayReason(reason) {
  const value = (reason || "").trim();
  if (!value || value === "No reason") return DEFAULT_REASON;
  return value;
}

function getCachedAfk(client, guildId, userId) {
  return client.afk.get(cacheKey(guildId, userId)) || null;
}

async function loadAfkCache(client) {
  const records = await Afk.find({}).lean();

  client.afk.clear();
  for (const record of records) {
    client.afk.set(cacheKey(record.guildId, record.userId), record);
  }

  logger.info(`AFK cache loaded: ${records.length}`);
}

async function setAfk(client, guildId, userId, reason) {
  const cleanReason = displayReason(reason);

  const record = await Afk.findOneAndUpdate(
    { guildId, userId },
    { guildId, userId, reason: cleanReason },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
  ).lean();

  client.afk.set(cacheKey(guildId, userId), record);
  return record;
}

async function removeAfk(client, guildId, userId) {
  const existing = getCachedAfk(client, guildId, userId);
  if (!existing) return null;

  await Afk.deleteOne({ guildId, userId });
  client.afk.delete(cacheKey(guildId, userId));
  return existing;
}

function formatAfkReply(user, reason) {
  return commandResponse(user, "Your AFK status is now active.", [
    { label: "Reason", value: displayReason(reason) },
  ]);
}

function formatAfkRemoval(user) {
  return commandResponse(user, "Welcome back! Your AFK status has been cleared.");
}

function formatAfkMention(user, record) {
  return noticeResponse(`${userTag(user)} is currently AFK.`, [
    { label: "Reason", value: displayReason(record.reason) },
    { label: "Since", value: formatSince(record.updatedAt || record.createdAt) },
  ]);
}

function formatAfkMentions(entries) {
  const content = entries
    .map(({ user, record }) => formatAfkMention(user, record).content)
    .join("\n\n");

  return withMentions(content);
}

module.exports = {
  DEFAULT_REASON,
  getCachedAfk,
  loadAfkCache,
  setAfk,
  removeAfk,
  formatAfkReply,
  formatAfkRemoval,
  formatAfkMention,
  formatAfkMentions,
};
