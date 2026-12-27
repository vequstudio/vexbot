const { MessageFlags, PermissionFlagsBits: P, time } = require("discord.js");
const { specs, definition, voice } = require("./catalog");
const { check, authorize, Refusal } = require("./guard");
const { history } = require("./history");
const { card, confirm, safe } = require("./view");
const { safeDeferReply, safeEditReply } = require("../utils/interactionResponse");
const { logger } = require("../utils/logger");
const Case = require("../models/ModCase");

function eligible(messages) {
  const cutoff = Date.now() - 14 * 86400000 + 60000;
  return messages.filter(m => m.createdTimestamp > cutoff && !m.pinned && m.bulkDeletable);
}

async function voiceAction(i, name, { actor, bot, target }, audit) {
  const source = target.voice.channel;
  check(source, "The member is not in voice.");
  const need = [P.ViewChannel, specs[name][1]];
  check([actor, bot].every(m => source.permissionsFor(m)?.has(need)), "Missing access to the source channel.");
  if (name === "vkick") {
    await target.voice.disconnect(audit);
    return "Disconnected from voice";
  }
  if (name === "vmute" || name === "vunmute") {
    const mute = name === "vmute";
    check(target.voice.serverMute !== mute, "Voice mute is already in that state.");
    await target.voice.setMute(mute, audit);
    return mute ? "Voice muted" : "Voice mute removed";
  }
  const dest = name === "moveme" ? actor.voice.channel : i.options.getChannel("channel", true);
  check(dest && dest.guildId === i.guild.id && dest.id !== source.id, "Choose a different voice channel.");
  check([actor, bot, target].every(m => dest.permissionsFor(m)?.has([P.ViewChannel, P.Connect])),
    "All three accounts need access to the destination.");
  check([actor, bot].every(m => dest.permissionsFor(m)?.has(P.MoveMembers)), "Missing Move Members at destination.");
  await target.voice.setChannel(dest, audit);
  return `Moved to <#${dest.id}>`;
}

async function run(i, name) {
  const kind = specs[name][2];
  const guild = i.guild;
  check(guild, "Use this command in a server.");
  if (kind === "extra") return require("./extended").execute(i, name);
  if (kind === "self") {
    const member = await guild.members.fetch({ user: i.user.id, force: true });
    if (name === "myvmute") return card(member.voice.serverMute ? "Voice mute active" : "No active server voice mute");
    return card(member.isCommunicationDisabled() ? "Timeout active" : "No active timeout",
      member.isCommunicationDisabled() ? [`Ends ${time(member.communicationDisabledUntil, "R")}`] : []);
  }
  const id = kind === "id" ? i.options.getString("id", true) : i.options.getUser("user")?.id ?? i.user.id;
  const state = await authorize(i, name, id);
  if (["history", "staff"].includes(kind)) return history(i, name, id);
  if (kind === "list") {
    const after = i.options.getString("after");
    check(!after || /^\d{17,20}$/.test(after), "Enter a valid user ID.");
    const bans = await guild.bans.fetch({ limit: 10, after: after || undefined, cache: false });
    return card("Banned accounts", bans.size ? [
      ...bans.map(b => `**${safe(b.user.username)}**  ·  \`${b.user.id}\``),
      ...(bans.size === 10 ? [`-# Continue with /allbans after: ${bans.lastKey()}`] : []),
    ] : ["No accounts in this page."]);
  }
  const reason = i.options.getString("reason")?.trim() || "";
  check(name !== "warn" || reason, "A warning needs a reason.");
  const record = { _id: i.id, guildId: guild.id, actor: i.user.id, target: id, action: name,
    reason: reason || "No reason provided" };
  const audit = `VexBot · ${i.user.id} · #${i.id} · ${record.reason}`;
  const subject = kind === "messages" ? `<#${i.channelId}>` : `<@${id}> · \`${id}\``;
  const details = [subject, safe(record.reason)];
  let detail;
  if (kind === "messages") {
    const limit = i.options.getInteger("count", true);
    const selection = eligible(await state.channel.messages.fetch({ limit, cache: false }));
    check(selection.size, "No eligible unpinned messages.");
    if (!await confirm(i, `Delete ${selection.size} messages?`, [subject, "Pinned and older messages are excluded."])) return;
    const { channel } = await authorize(i, name, id);
    const fresh = eligible(await channel.messages.fetch({ limit: 100, cache: false }));
    const ids = selection.filter(m => fresh.has(m.id)).map(m => m.id);
    check(ids.length, "Selection expired. Nothing deleted.");
    const deleted = await channel.bulkDelete(ids, true);
    record.target = i.channelId;
    detail = `Deleted ${deleted.size} messages`;
  } else if (["ban", "kick", "unban"].includes(name)) {
    if (name === "unban") {
      check(/^\d{17,20}$/.test(id), "Enter a valid banned user ID.");
      const ban = await guild.bans.fetch({ user: id, force: true });
      details.unshift(safe(ban.user.username));
    }
    if (!await confirm(i, { ban: "Ban member?", kick: "Kick member?", unban: "Lift ban?" }[name], details)) return;
    const { target } = await authorize(i, name, id);
    if (name === "ban") await target.ban({ reason: audit, deleteMessageSeconds: 0 });
    if (name === "kick") await target.kick(audit);
    if (name === "unban") await guild.bans.remove(id, audit);
    detail = { ban: "Member banned", kick: "Member kicked", unban: "Ban lifted" }[name];
  } else if (voice.includes(name)) {
    detail = await voiceAction(i, name, state, audit);
  } else if (name === "setnick") {
    const nickname = i.options.getString("nickname")?.trim() || null;
    await state.target.setNickname(nickname, audit);
    detail = nickname ? "Nickname updated" : "Nickname reset";
  } else if (name === "warn") {
    detail = "Warning recorded";
  } else if (name === "unwarn") {
    const key = i.options.getString("case", true);
    const revoked = await Case.findOneAndUpdate({
      _id: key, guildId: guild.id, target: id, action: "warn", revokedAt: null,
    }, { $set: { revokedAt: new Date(), revokedBy: i.user.id, revokeReason: record.reason } });
    check(revoked, "No matching active warning.");
    detail = `Revoked warning #${key}`;
  } else {
    const lift = ["unmute", "untimeout"].includes(name);
    const minutes = lift ? null : name === "mute" ? 1 : i.options.getInteger("minutes", true);
    check(lift === state.target.isCommunicationDisabled(), lift ? "No active timeout." : "A timeout is already active.");
    await state.target.timeout(lift ? null : minutes * 60000, audit);
    detail = lift ? "Timeout lifted" : `Timeout · ${minutes} min`;
  }
  try {
    await Case.create({ ...record, detail });
  } catch {
    return card(name === "warn" ? "Warning storage failed" : "Action completed · log unavailable",
      [subject, "Check MongoDB before retrying."], "review");
  }
  if (name === "warn") {
    const sent = await state.target.send({
      content: `**Warning from ${safe(guild.name)}**\n${safe(reason)}`, allowedMentions: { parse: [] },
    }).catch(() => null);
    details.push(sent ? "Member notified" : "Could not deliver a DM");
  }
  return card(detail, [...details, `-# Case  ${i.id}`]);
}

module.exports = name => ({
  data: definition(name),
  preserveAfk: true,
  async execute(i) {
    await safeDeferReply(i, { flags: MessageFlags.Ephemeral });
    let result;
    try {
      result = await run(i, name);
    } catch (error) {
      if (!(error instanceof Refusal)) logger.error("Moderation", name, error);
      result = card("Action unavailable", [error instanceof Refusal ? error.message :
        "Check the member, permissions and case log before retrying."], "error");
    }
    if (result) await safeEditReply(i, result);
  },
});
