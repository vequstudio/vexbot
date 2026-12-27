const {ChannelType}=require("discord.js");
const {P,read,check,context,review,fetchMember}=require("./common");
const {cosmetic}=require("./roles");
const State=require("../models/CommunityState");
const staff=P.ManageRoles|P.ManageChannels;

async function create(i) {
  const {g,actor,bot,reply,audit}=await context(i,"group",staff,staff);
  check(bot.permissions.has(staff),"VexBot needs Manage Channels and Manage Roles.");
  const name=read(i,"name");
  const created=[];
  try {
    const role=await g.roles.create({name,permissions:0n,reason:audit});
    created.push(role);
    const permissionOverwrites=[
      {id:g.id,deny:[P.ViewChannel]},
      {id:role.id,allow:[P.ViewChannel]},
      {id:bot.id,allow:[P.ViewChannel,P.ManageChannels,P.ManageRoles]},
    ];
    const category=await g.channels.create({name,type:ChannelType.GuildCategory,permissionOverwrites,reason:audit});
    created.push(category);
    const room=async (name,type)=>{
      const c=await g.channels.create({name,type,parent:category.id,permissionOverwrites,reason:audit});
      created.push(c);
      return c;
    };
    const chat=await room("lounge",ChannelType.GuildText);
    const voice=await room("Lounge",ChannelType.GuildVoice);
    await actor.roles.add(role.id,audit);
    await State.create({_id:g.id+":group:"+role.id,guildId:g.id,kind:"group",owner:actor.id,role:role.id,
      category:category.id,chat:chat.id,voice:voice.id,status:"active"});
    return reply("Private group created",["<@&"+role.id+">","<#"+chat.id+">  ·  <#"+voice.id+">",
      "-# Server administrators retain access."]);
  } catch(e) {
    // Never remove a category if cleaning up one of its child channels failed.
    for (const item of created.reverse()) await item.delete(audit);
    throw e;
  }
}
async function run(i,op,ctx) {
  if (op==="create") return create(i);
  const {g,actor,bot,reply,audit}=ctx;
  const scope={guildId:g.id,kind:"group",status:"active"};
  if (op==="list") {
    const groups=await State.find({...scope,role:{$in:[...actor.roles.cache.keys()]}}).limit(25);
    return reply("Your groups",groups.length?groups.map(d=>"<@&"+d.role+">  ·  <@"+d.owner+">"):["No active memberships."]);
  }
  const id=i.options.getRole("role",true).id;
  const group=await State.findOne({...scope,role:id});
  check(group && (actor.roles.cache.has(id) || actor.id===g.ownerId),"Group unavailable.");
  const label="<@&"+id+">";
  if (op==="panel") return reply("Group details",[label+"  ·  <@"+group.owner+">",
    "<#"+group.chat+">  ·  <#"+group.voice+">","-# The owner can use /group add, remove and transfer."]);
  check(actor.id===group.owner || actor.id===g.ownerId,"Only the group or server owner can do this.");
  const filter={...scope,_id:group._id,owner:group.owner};
  if (op==="delete") return require("./extras").groupDelete(i,ctx,group);
  if (op==="archive") {
    if (!await review(i,ctx,"Stop managing group?",[label,"The role, rooms and access remain in Discord."])) return;
    const fresh=await fetchMember(g,actor.id);
    check(fresh.id===g.ownerId || (fresh.id===group.owner && fresh.roles.cache.has(id)),"Ownership changed.");
    const result=await State.updateOne(filter,{status:"archived"});
    check(result.modifiedCount,"The group changed.");
    return reply("Group archived",[label]);
  }
  const role=await g.roles.fetch(id,{force:true});
  check(role?.editable && bot.permissions.has(P.ManageRoles),"VexBot cannot manage this group.");
  const rooms=[group.category,group.chat,group.voice];
  cosmetic(g,role,rooms);
  for (const channel of rooms) {
    const c=g.channels.cache.get(channel);
    const ow=c?.permissionOverwrites.cache;
    check(c && (c.id===group.category || c.parentId===group.category) &&
      ow.get(id)?.allow.bitfield===P.ViewChannel && ow.get(g.id)?.deny.has(P.ViewChannel),
      "Group access changed. Ask staff to review the rooms.");
  }
  const member=await fetchMember(g,i.options.getUser("user",true).id);
  check(!member.user.bot && !member.pending && member.id!==group.owner,"Choose another human member.");
  if (op==="transfer") {
    check(member.roles.cache.has(id),"Add the new owner first.");
    if (!await review(i,ctx,"Transfer group?",[label,"<@"+member.id+">"])) return;
    const [fresh,next]=await Promise.all([fetchMember(g,actor.id),fetchMember(g,member.id)]);
    check((actor.id===g.ownerId || fresh.roles.cache.has(id)) && next.roles.cache.has(id),"Membership changed.");
    const result=await State.updateOne(filter,{owner:member.id});
    check(result.modifiedCount,"Ownership changed.");
    return reply("Ownership transferred",[label,"<@"+member.id+">"]);
  }
  check(member.manageable && !member.permissions.has(P.Administrator),"Choose a member below VexBot without Administrator.");
  check(member.roles.cache.has(id)===(op==="remove"),"Membership already in that state.");
  check(await State.exists(filter),"Group changed.");
  await member.roles[op](id,audit);
  return reply(op==="add"?"Member added":"Member removed",[label,"<@"+member.id+">"]);
}
module.exports={run};
