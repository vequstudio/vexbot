const { PermissionFlagsBits:P, time } = require("discord.js");
const { check, hierarchy } = require("./guard");
const { card, confirm, safe } = require("./view");
const { fetchMember } = require("./restrictions");
const deleted = require("./deletions");

async function activity(i,name,access,log) {
  const g = i.guild;
  const {actor,bot,channel} = await access();
  if (name === "snipe") {
    check(channel.permissionsFor(bot).has([P.ViewChannel,P.ReadMessageHistory]),"Missing message history access.");
    const entry = deleted.read(g.id,i.channelId);
    return entry ? card("Recent deletion",[`<@${entry.author}>  ·  ${time(new Date(entry.at),"R")}`,
      entry.body ? safe(entry.body) : "Text unavailable."]) : card("No cached deletion in the last ten minutes");
  }
  const visible = c => c && [actor,bot].every(m=>c.permissionsFor(m)?.has(P.ViewChannel));
  if (name === "lastvoice") {
    const rows = g.voiceStates.cache.filter(v=>visible(v.channel)).first(10);
    return card("In voice",rows.length ? rows.map(v=>`<@${v.id}>  ·  <#${v.channelId}>`) : ["No visible voice activity."]);
  }
  const bans = name === "unban-all";
  const batch = bans || name === "kickofflinebots";
  if (batch) check(actor.id === g.ownerId,"Only the server owner can review batches.");
  let members;
  if (!bans) {
    check(process.env.MOD_MEMBERS === "true","Enable the Server Members intent and MOD_MEMBERS.");
    if (batch) check(process.env.MOD_PRESENCES === "true","Enable Presence intent and MOD_PRESENCES.");
    members = await g.members.fetch({withPresences:batch});
  }
  if (!batch) {
    const page = i.options.getInteger("page") || 1;
    const admins = members.filter(m=>!m.user.bot && m.permissions.has(P.Administrator) &&
      (name !== "rooms" || !m.voice.channelId || visible(m.voice.channel))).sort((a,b)=>a.id.localeCompare(b.id));
    const rows = [...admins.values()].slice((page-1)*10,page*10).map(m=>`<@${m.id}>` +
      (name === "rooms" ? (m.voice.channelId ? "  ·  <#"+m.voice.channelId+">" : "  ·  Out of voice") : ""));
    return card("Administrators · "+page,rows.length ? rows : ["No entries on this page."]);
  }
  const offline = m => m.user.bot && m.id !== bot.id && m.kickable && (m.presence?.status ?? "offline") === "offline";
  const users = bans ? (await g.bans.fetch({limit:5,cache:false})).map(b=>b.user)
    : members.filter(offline).first(5).map(m=>m.user);
  check(users.length,"No eligible accounts.");
  const lines = users.map(u=>safe(u.username)+"  ·  "+u.id);
  if (!bans) lines.unshift("Missing presence also appears offline. Verify every account.");
  if (!await confirm(i,bans ? "Lift these bans?" : "Kick these bots?",lines)) return;
  const result = [];
  for (const u of users) {
    const current = await access();
    check(current.actor.id === g.ownerId,"Ownership changed.");
    const audit = "VexBot · "+actor.id+" · "+i.id;
    try {
      if (bans) await g.bans.remove(u.id,audit);
      else {
        const m = await fetchMember(g,u.id);
        hierarchy(g,current.actor,current.bot,m);
        check(offline(m),"Status changed.");
        await m.kick(audit);
      }
    } catch {
      result.push(u.id+"  ·  skipped or failed");
      continue;
    }
    await log(u.id,bans ? "Ban lifted" : "Bot kicked",[],i.id+"-"+u.id);
    result.push(u.id+"  ·  done");
  }
  return card("Batch review",result);
}
module.exports = {activity};
