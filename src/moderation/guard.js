const { PermissionFlagsBits: P } = require("discord.js");
const { specs } = require("./catalog");

class Refusal extends Error {}
function check(ok, message) {
  if (!ok) throw new Refusal(message);
}
function hierarchy(guild, actor, bot, target) {
  check(![actor.id, bot.id, guild.ownerId].includes(target.id), "That account is protected.");
  check(actor.id === guild.ownerId || actor.roles.highest.comparePositionTo(target.roles.highest) > 0,
    "Your highest role must be above the member.");
  check(bot.roles.highest.comparePositionTo(target.roles.highest) > 0, "Move VexBot above the target role.");
}
async function authorize(i, name, id) {
  const guild = i.guild;
  const [,, kind] = specs[name];
  const permission = specs[name][1];
  const fetch = user => guild.members.fetch({ user, force: true });
  const [actor, bot] = await Promise.all([fetch(i.user.id), fetch(i.client.user.id)]);
  const channel = guild.channels.cache.get(i.channelId);
  check(channel && channel.permissionsFor(actor)?.has(permission), "You lack permission in this channel.");
  if (kind !== "messages") check(actor.permissions.has(permission), "Missing server permission.");
  if (!["history", "staff", "case"].includes(kind) && name !== "warn") {
    check(channel.permissionsFor(bot)?.has(permission), "VexBot lacks permission in this channel.");
    if (kind !== "messages") check(bot.permissions.has(permission), "VexBot lacks server permission.");
  }
  if (kind === "messages") {
    const need = [P.ViewChannel, P.ReadMessageHistory, P.ManageMessages];
    check(channel.bulkDelete && channel.permissionsFor(actor).has(need) && channel.permissionsFor(bot).has(need),
      "Both accounts need access to message history and Manage Messages.");
  }
  if (!["member", "case"].includes(kind)) return { actor, bot, channel };
  const target = await fetch(id);
  hierarchy(guild, actor, bot, target);
  if (["timeout", "untimeout", "mute", "unmute"].includes(name)) {
    check(!target.user.bot && target.moderatable, "This member cannot be timed out.");
  }
  if (name === "ban") check(target.bannable, "This member cannot be banned.");
  if (name === "kick") check(target.kickable, "This member cannot be kicked.");
  return { actor, bot, channel, target };
}
module.exports = { Refusal, check, authorize, hierarchy };
