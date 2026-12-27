const {PermissionFlagsBits:P} = require("discord.js");
const Case = require("../models/ModCase");
const State = require("../models/ModState");
const {groups} = require("./extraCatalog");
const {specs} = require("./catalog");
const {check} = require("./guard");
const {card,safe} = require("./view");
const {restrict,fetchMember} = require("./restrictions");
const {ticket} = require("./tickets");
const {activity} = require("./activity");

async function execute(i,name) {
  const g = i.guild;
  const permission = specs[name][1];
  async function access() {
    const [actor,bot] = await Promise.all([fetchMember(g,i.user.id),fetchMember(g,i.client.user.id)]);
    const channel = g.channels.cache.get(i.channelId);
    check(channel && actor.permissions.has(permission) && channel.permissionsFor(actor)?.has(permission|P.ViewChannel),
      "Missing server or channel permission.");
    const need = ["prison","unprison","blockpic","removeblockpic","blacklist","remove-blacklist","setupblacklistchat"].includes(name)
      ? P.ManageRoles : ["aemoji","addstickers","kickofflinebots","unban-all"].includes(name) ? permission : 0n;
    check(bot.permissions.has(need),"VexBot lacks server permission.");
    return {actor,bot,channel};
  }
  async function log(target,detail,lines=[],_id=i.id) {
    await Case.create({_id,guildId:g.id,actor:i.user.id,target,action:name,detail,
      reason:i.options.getString("reason")?.trim() || "No reason provided"});
    return card(detail,[...lines,"-# Case  "+_id]);
  }
  if (groups["Moderation · Activity"][name]) return activity(i,name,access,log);
  if (["close","delete"].includes(name)) return ticket(i,name,access,log);
  const state = await access();
  if (groups["Moderation · Restrictions"][name]) return restrict(i,name,state,log);
  if (name === "feel") {
    const c = i.options.getChannel("channel",true);
    check(c.guildId === g.id && [state.actor,state.bot].every(m=>c.permissionsFor(m).has([P.ViewChannel,P.SendMessages])),
      "Both accounts need access to this channel.");
    const post = await c.send(card("A space to talk",[safe(i.options.getString("message") || "Share at your own pace. Listen without judging and respect each other’s privacy."),
      "-# Everyone with channel access can read your messages."]));
    await State.findByIdAndUpdate(g.id+":feel",{guildId:g.id,kind:"feel",channel:c.id,target:post.id},{upsert:true});
    return log(c.id,"Support channel configured",[post.url]);
  }
  const image = i.options.getAttachment("image",true);
  const label = i.options.getString("name",true).trim();
  const reason = "VexBot · "+i.user.id+" · "+i.id;
  const emoji = name === "aemoji";
  check(image.size <= (emoji ? 256 : 512)*1024 && (emoji ? ["image/png","image/jpeg","image/gif"] : ["image/png"]).includes(image.contentType),
    emoji ? "Use PNG, JPEG or GIF up to 256 KiB." : "Use a 320 × 320 PNG up to 512 KiB.");
  check(emoji ? /^\w{2,32}$/.test(label) : label.length >= 2,"Invalid expression name.");
  const entity = emoji ? await g.emojis.create({attachment:image.url,name:label,reason})
    : await g.stickers.create({file:image.url,name:label,tags:i.options.getString("emoji",true),reason});
  return log(entity.id,emoji ? "Emoji added" : "Sticker added",[safe(label)]);
}
module.exports = {execute};
