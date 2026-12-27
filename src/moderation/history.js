const Case = require("../models/ModCase");
const { card, safe } = require("./view");
const { time } = require("discord.js");

async function history(i, name, target) {
  const filter = name === "stats" ? { actor: target } : { target };
  filter.guildId = i.guild.id;
  const heading = `<@${target}>`;
  if (name === "stats" || name === "infractions") {
    const manual = name === "infractions" ? await require("../models/ModState").findById(filter.guildId + ":count:" + target).lean() : null;
    const counts = await Case.aggregate([
      { $match: filter },
      { $group: { _id: "$action", count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
    ]);
    return card(name === "stats" ? "Moderator activity" : "Case totals", [
      heading, ...(manual ? ["Manual balance  ·  **" + manual.count + "**"] : []), ...counts.map(c => `**${c.count}**  ·  ${c._id}`),
      counts.length ? "-# All recorded actions, including reversals" : "No cases on record.",
    ]);
  }
  if (name === "warnings") Object.assign(filter, { action: "warn", revokedAt: null });
  const cases = await Case.find(filter).sort({ createdAt: -1 }).limit(6).lean();
  return card(name === "warnings" ? "Active warnings" : "Recent cases", [heading,
    ...cases.map(c => `**${c.action}${c.revokedAt ? " · revoked" : ""}**  ·  ${time(c.createdAt, "R")}  ·  <@${c.actor}>\n${safe(c.reason)}\n-# ${c.detail || ""}  \`${c._id}\``),
    cases.length ? "-# Up to six most recent results" : "No matching cases.",
  ]);
}
module.exports = { history };
