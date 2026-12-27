const {PermissionFlagsBits:P,ChannelType,escapeMarkdown}=require("discord.js");
const {check,review,context,target,fetchMember,read}=require("./common");
const State=require("../models/CommunityState");
const Mod=require("../models/ModState");

const capability={here:P.MentionEveryone,live:P.Stream,nick:P.ManageNicknames,pic:P.AttachFiles};
async function specialRole(i,op,ctx,role,guards) {
  const {g,actor,reply,audit}=ctx;
  if(capability[op]) {
    check(role.permissions.bitfield===capability[op] && !g.channels.cache.some(c=>c.permissionOverwrites?.cache.has(role.id)),
      "Choose a role granting only "+op+" with no channel overrides.");
    const m=await target(i,ctx);
    check(actor.id===g.ownerId || actor.permissions.has(capability[op]),"You do not have this permission.");
    const action=m.roles.cache.has(role.id)?"remove":"add";
    if(!await review(i,ctx,action==="add"?"Assign capability?":"Remove capability?",["<@&"+role.id+">  ·  <@"+m.id+">"])) return;
    const fresh=await context(i,"role");
    const r=await g.roles.fetch(role.id,{force:true});
    guards.editable(fresh,r);
    check(r.permissions.bitfield===capability[op] && !g.channels.cache.some(c=>c.permissionOverwrites?.cache.has(r.id)),
      "Role changed.");
    const current=await target(i,fresh);
    await current.roles[action](role.id,audit);
    return reply("Capability updated",["<@&"+role.id+">  ·  <@"+current.id+">"]);
  }
  check(actor.id===g.ownerId && process.env.MOD_MEMBERS==="true","Owner only. Enable the Server Members intent.");
  guards.cosmetic(g,role);
  const add=op==="batch-add";
  const members=await g.members.fetch();
  const ids=members.filter(m=>!m.user.bot && !m.pending && m.manageable && !m.permissions.has(P.Administrator) &&
    m.roles.cache.has(role.id)!==add && (!add || m.roles.highest.comparePositionTo(role)>0 ||
    !m.permissions.any(P.ManageRoles|P.KickMembers|P.BanMembers|P.ModerateMembers|P.ManageNicknames))).first(10).map(m=>m.id);
  check(ids.length,"No eligible members.");
  if(!await review(i,ctx,add?"Add cosmetic role?":"Remove cosmetic role?",["<@&"+role.id+">",...ids.map(id=>"<@"+id+">")])) return;
  const fresh=await context(i,"role");
  const r=await g.roles.fetch(role.id,{force:true});
  guards.editable(fresh,r);
  guards.cosmetic(g,r);
  const query={guildId:g.id,role:r.id};
  check(g.ownerId===actor.id && !await State.exists(query) && !await Mod.exists(query),"Role or owner changed.");
  let done=0;
  for(const id of ids) {
    const m=await fetchMember(g,id).catch(()=>null);
    if(!m?.manageable || m.user.bot || m.pending || m.permissions.has(P.Administrator) || m.roles.cache.has(r.id)===add) continue;
    if(add && m.roles.highest.comparePositionTo(r)<=0 && m.permissions.any(P.ManageRoles|P.KickMembers|P.BanMembers|P.ModerateMembers|P.ManageNicknames)) continue;
    guards.cosmetic(g,r);
    if(await m.roles[add?"add":"remove"](r.id,audit).catch(()=>null)) done++;
  }
  return reply("Batch finished",[done+" of "+ids.length+" changed."]);
}

async function groupDelete(i,ctx,group) {
  const {g,reply,audit}=ctx;
  async function verify() {
    const fresh=await context(i,"group",P.ManageChannels|P.ManageRoles,P.ManageChannels|P.ManageRoles);
    check(fresh.actor.id===g.ownerId,"Only the server owner can delete group resources.");
    check(await State.exists({_id:group._id,status:"active",owner:group.owner}),"Group changed.");
    const rooms=await g.channels.fetch();
    const cat=rooms.get(group.category),chat=rooms.get(group.chat),voice=rooms.get(group.voice);
    check(cat?.type===ChannelType.GuildCategory && chat?.type===ChannelType.GuildText && voice?.type===ChannelType.GuildVoice &&
      chat.parentId===cat.id && voice.parentId===cat.id && rooms.filter(c=>c?.parentId===cat.id).size===2 &&
      [chat,voice,cat].every(c=>c.deletable && c.permissionOverwrites.cache.get(g.id)?.deny.has(P.ViewChannel) &&
        c.permissionOverwrites.cache.get(group.role)?.allow.has(P.ViewChannel)),
      "Group rooms have changed. Review manually.");
    const role=await g.roles.fetch(group.role,{force:true});
    check(role?.editable,"Group role unavailable.");
    require("./roles").cosmetic(g,role,[cat.id,chat.id,voice.id]);
    return [chat,voice,cat,role];
  }
  await verify();
  if(!await review(i,ctx,"Permanently delete group?",["<#"+group.chat+">  ·  <#"+group.voice+">  ·  <@&"+group.role+">",
    "Both rooms, their history, the category and role will be deleted. Use archive to keep them."])) return;
  const resources=await verify();
  const claim=await State.updateOne({_id:group._id,status:"active",owner:group.owner},{status:"deleting"});
  check(claim.modifiedCount,"Group changed.");
  for(const r of resources) await r.delete(audit);
  await State.deleteOne({_id:group._id,status:"deleting"});
  return reply("Group deleted");
}

async function report(i,op,ctx) {
  const {g,actor,reply,bot}=ctx;
  if(op==="say") {
    check(actor.id===g.ownerId && i.channel.permissionsFor(bot).has(P.SendMessages) && i.channel.type===ChannelType.GuildText,
      "Use a text channel as server owner.");
    const m=await i.channel.send({content:escapeMarkdown(read(i,"text")).slice(0,1800)+"\n-# Posted by <@"+actor.id+">",
      allowedMentions:{parse:[]}});
    return reply("Message sent",[m.url]);
  }
  const roles=await g.roles.fetch();
  if(op==="advice") {
    const lines=[];
    if(!g.mfaLevel) lines.push("Require two-factor authentication for moderators.");
    if(g.verificationLevel<2) lines.push("Review your verification level for new members.");
    if(bot.permissions.has(P.Administrator)) lines.push("Replace VexBot Administrator with individual permissions.");
    if(g.roles.everyone.permissions.any(P.ManageRoles|P.ManageChannels|P.ManageWebhooks|P.MentionEveryone))
      lines.push("Review elevated @everyone permissions.");
    if(roles.filter(r=>r.permissions.has(P.Administrator)).size>1) lines.push("Review roles granting Administrator.");
    return reply("Security advice",lines.length?lines:["No recommendations from these checks."]);
  }
  check(actor.id===g.ownerId && i.appPermissions.has(P.AttachFiles),"Server owner and Attach Files required.");
  const channels=await g.channels.fetch();
  const snapshot={guildId:g.id,created:new Date(),roles:roles.map(r=>({id:r.id,name:r.name,permissions:String(r.permissions.bitfield),position:r.position})),
    channels:channels.filter(c=>c && c.permissionsFor(bot)?.has(P.ViewChannel)).map(c=>({id:c.id,name:c.name,type:c.type,parent:c.parentId,
      overwrites:c.permissionOverwrites.cache.map(o=>({id:o.id,type:o.type,allow:String(o.allow.bitfield),deny:String(o.deny.bitfield)}))}))};
  const payload=reply("Access snapshot",["Roles and visible channel permissions only. Keep this file private."]);
  payload.files=[{name:"permissions.json",attachment:Buffer.from(JSON.stringify(snapshot,null,2))}];
  payload.components.push({type:require("discord.js").ComponentType.File,file:{url:"attachment://permissions.json"}});
  return payload;
}
module.exports={specialRole,capability,groupDelete,report};
