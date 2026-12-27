const { ChannelType, OverwriteType, escapeMarkdown }=require("discord.js");
const {context,check,page,P,target,read,card}=require("./common");
const State=require("../models/CommunityState");

function previous(ow,bit) {
  return ow?.allow.has(bit) ? "allow" : ow?.deny.has(bit) ? "deny" : "inherit";
}
async function overwrite(c,subject,field,restore,ctx) {
  const _id=[ctx.g.id,c.id,subject.id,field].join(":");
  const current=previous(c.permissionOverwrites.cache.get(subject.id),P[field]);
  const filter={_id,status:"active"};
  if (restore) {
    check(current==="deny","The setting changed outside VexBot. Review it manually.");
    const entry=await State.findOneAndUpdate(filter,{status:"restoring"});
    check(entry,"No matching VexBot restriction.");
    try {
      await c.permissionOverwrites.edit(subject,{[field]:entry.previous==="allow"?true:null},{reason:ctx.audit});
    } catch(e) {
      await State.updateOne({_id},{status:"active"});
      throw e;
    }
    await State.deleteOne({_id});
  } else {
    check(current!=="deny" && !await State.exists({_id}),"Already restricted or awaiting review.");
    await State.create({_id,guildId:ctx.g.id,kind:"overwrite",status:"pending",previous:current});
    try {
      await c.permissionOverwrites.edit(subject,{[field]:false},{reason:ctx.audit});
    } catch(e) {
      await State.deleteOne({_id});
      throw e;
    }
    await State.updateOne({_id},{status:"active"});
  }
}
async function run(i,op,ctx) {
  const {root,g,reply,audit,actor,bot}=ctx;
  const voice=root==="voice";
  const id=voice?i.options.getChannel("channel",true).id:i.channelId;
  const c=await g.channels.fetch(id,{force:true});
  check(c?.type===(voice?ChannelType.GuildVoice:ChannelType.GuildText),"Select a standard server "+root+" channel.");
  const label="<#"+id+">";
  if (op==="embed") {
    await context(i,root,P.SendMessages,P.SendMessages,c);
    const msg=await c.send(card(root,"Announcement",[escapeMarkdown(read(i,"text")),"-# Posted by <@"+actor.id+">"]));
    return reply("Published",[msg.url]);
  }
  if (op==="slowmode") {
    await context(i,root,0n,P.ManageChannels,c);
    const seconds=i.options.getInteger("seconds",true);
    await c.setRateLimitPerUser(seconds,audit);
    return reply("Slowmode updated",[label,seconds ? seconds+" seconds" : "Off"]);
  }
  const fresh=await context(i,root,P.ManageRoles,P.ManageRoles,c);
  if (op==="list") {
    const entries=c.permissionOverwrites.cache.filter(o=>o.type===OverwriteType.Member && o.deny.has(P.Connect)).map(o=>"<@"+o.id+">");
    return reply("Connection denies",[label,...page(i,entries)]);
  }
  if(["hide-member","show-member","block-files","allow-files"].includes(op)) {
    const m=await target(i,fresh);
    check(!m.permissions.has(P.Administrator),"Administrators bypass restrictions.");
    const restore=["show-member","allow-files"].includes(op);
    const field=op.endsWith("files")?"AttachFiles":"ViewChannel";
    await overwrite(c,m,field,restore,ctx);
    return reply(restore?"Member setting restored":"Member restricted",[label+"  ·  <@"+m.id+">",field]);
  }
  const field=["hide","unhide"].includes(op)?"ViewChannel":voice?"Connect":"SendMessages";
  const subject=voice ? await target(i,fresh) : g.roles.everyone;
  if (voice) check(!subject.permissions.has(P.Administrator),"Administrators bypass voice restrictions.");
  if (!voice && op==="hide") {
    for (const m of [actor,bot]) {
      const ow=c.permissionOverwrites.cache;
      check(m.permissions.has(P.Administrator) || ow.get(m.id)?.allow.has(P.ViewChannel) ||
        m.roles.cache.some(r=>r.id!==g.id && ow.get(r.id)?.allow.has(P.ViewChannel)),
        "Grant staff and VexBot explicit visibility first to prevent lockout.");
    }
  }
  const restore=["unlock","unhide","allow"].includes(op);
  await overwrite(c,subject,field,restore,ctx);
  return reply(restore?"Previous setting restored":"Channel restriction applied",
    [label+"  ·  "+(voice?"<@"+subject.id+">":"@everyone"),field,
      ...(!voice?["-# Explicit role and member overrides still apply."]:[])]);
}
module.exports={run,overwrite,previous};
