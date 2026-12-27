const { PermissionFlagsBits: P, ChannelType } = require("discord.js");
const State = require("../models/ModState");
const { check, hierarchy } = require("./guard");
const { card, safe } = require("./view");

const releases = { unprison:"prison", "remove-blacklist":"blacklist", removeblockpic:"blockpic" };
const fetchMember = (g,user) => g.members.fetch({user,force:true});

function validateRole(g, role, kind, chat, target) {
  check(role && role.id !== g.id && role.editable && !role.managed && role.permissions.bitfield === 0n,
    "Choose a dedicated, editable role with zero server permissions.");
  const channels = g.channels.cache.filter(c => !c.isThread());
  check(!chat || channels.has(chat), "Reconfigure the blacklist channel.");
  for (const c of channels.values()) {
    const overwrite = c.permissionOverwrites.cache.get(role.id);
    check(!overwrite?.allow.bitfield, "Restriction roles must never grant channel access.");
    if (!target || c.type === ChannelType.GuildCategory) continue;
    const current = c.permissionsFor(target);
    if (c.id === chat) {
      check(current.has([P.ViewChannel,P.SendMessages]) && !overwrite?.deny.any([P.ViewChannel,P.SendMessages]),
        "The member must already be able to use the blacklist chat.");
      continue;
    }
    if (!current.has(P.ViewChannel)) continue;
    const required = kind === "blockpic" ? P.AttachFiles | P.EmbedLinks : P.ViewChannel;
    const bypass = c.permissionOverwrites.cache.some(o =>
      (target.id === o.id || (o.id !== g.id && target.roles.cache.has(o.id))) && o.allow.any(required));
    check(overwrite?.deny.has(required) && !bypass, "Check channel denies and conflicting member or role allows before applying this restriction.");
  }
}

async function restrict(i, name, {actor,bot}, log) {
  const g = i.guild;
  const key = g.id + ":";
  if (name === "myprison") {
    const entry = await State.findById(key+"prison:"+actor.id);
    return entry && actor.roles.cache.has(entry.role)
      ? card("Isolation active",[safe(entry.reason)]) : card("No active isolation");
  }
  if (name === "blocked") {
    const page = i.options.getInteger("page") || 1;
    const rows = await State.find({guildId:g.id,kind:"blacklist"}).sort({target:1}).skip((page-1)*10).limit(10);
    return card("Blacklist · "+page,rows.length ? rows.map(r => `<@${r.target}>  ·  ${r.status}`) : ["No entries on this page."]);
  }
  const setup = name === "setupblacklistchat";
  const kind = setup ? "blacklist" : releases[name] || name;
  const configId = key+"config:"+kind;
  const chosen = setup || ["prison","blockpic"].includes(name) ? i.options.getRole("role") : null;
  if (chosen) {
    check(actor.id === g.ownerId, "Only the owner can configure restriction roles.");
    const channel = setup ? i.options.getChannel("channel",true).id : undefined;
    validateRole(g,chosen,kind,channel);
    await State.findByIdAndUpdate(configId,{guildId:g.id,kind:"config",role:chosen.id,channel},{upsert:true});
    if (setup) return log(channel,"Blacklist chat configured",[`<#${channel}>  ·  <@&${chosen.id}>`]);
  }
  const id = i.options.getUser("user",true).id;
  const target = await fetchMember(g,id);
  hierarchy(g,actor,bot,target);
  const reason = i.options.getString("reason",true).trim();
  check(reason,"Provide a reason.");
  const lines = [`<@${id}>`,safe(reason)];
  if (name === "dinfractions") {
    const add = i.options.getString("change",true) === "add";
    const entry = await State.findOneAndUpdate({_id:key+"count:"+id,...(add ? {} : {count:{$gt:0}})},
      {$inc:{count:add ? 1 : -1},$set:{guildId:g.id,target:id,kind:"count"}},{upsert:add,new:true});
    check(entry,"Manual count is already zero.");
    return log(id,(add ? "Added one" : "Removed one")+" · balance "+entry.count,lines);
  }
  const _id = key+kind+":"+id;
  const audit = `VexBot ${name} · ${actor.id} · ${i.id} · ${reason}`;
  if (releases[name]) {
    const prior = await State.findOneAndUpdate({_id,status:"active"},{status:"releasing"});
    check(prior,"No active VexBot restriction of this type.");
    try {
      if (target.roles.cache.has(prior.role)) await target.roles.remove(prior.role,audit);
    } catch (error) {
      await State.updateOne({_id},{status:"active"});
      throw error;
    }
    await State.deleteOne({_id});
    return log(id,kind+" removed",lines);
  }
  const cfg = await State.findById(configId);
  check(cfg,"Ask the owner to configure this restriction first.");
  check(kind !== "blacklist" || cfg.channel,"Configure a blacklist chat first.");
  check(kind === "blockpic" || !await State.exists({_id:key+(kind === "prison" ? "blacklist" : "prison")+":"+id}),
    "Release the previous isolation or blacklist first.");
  const role = await g.roles.fetch(cfg.role,{force:true});
  validateRole(g,role,kind,cfg.channel,target);
  check(!target.permissions.has(P.Administrator) && !target.roles.cache.has(role.id),"Administrator or role already assigned.");
  check(actor.id === g.ownerId || actor.roles.highest.comparePositionTo(role)>0,"Restriction role must be below your role.");
  check(!await State.exists({_id}),"Restriction already recorded.");
  await State.create({_id,guildId:g.id,target:id,role:role.id,kind,reason,status:"pending"});
  try {
    await target.roles.add(role.id,audit);
  } catch (error) {
    await State.deleteOne({_id});
    throw error;
  }
  await State.updateOne({_id},{status:"active"});
  return log(id,kind+" applied",lines);
}
module.exports = { restrict, validateRole, fetchMember };
