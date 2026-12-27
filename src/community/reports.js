const {P,check,page,read,fetchMember,safe}=require("./common");
const {time}=require("discord.js");
const elevated=["Administrator","ManageGuild","ManageRoles","ManageChannels","ManageWebhooks","BanMembers","KickMembers","ModerateMembers"];
function grants(p) {
  return elevated.filter(k=>p.has(P[k],false));
}
async function run(i,op,ctx) {
  const {g,actor,bot,reply,root}=ctx;
  if(["say","advice","backup"].includes(op)) return require("./extras").report(i,op,ctx);
  if (root==="owner") {
    check(actor.id===g.ownerId,"Only the server owner can use this command.");
    if (op==="status") {
      check(process.env.BOT_OWNER_ID===actor.id,"Only the configured bot operator can change global presence.");
      i.client.user.setActivity(read(i,"status"));
      return reply("Bot activity updated",["This affects every connected server until restart."]);
    }
    if (op==="uptime") return reply("Bot session",["Started "+time(i.client.readyAt,"R"),"Gateway  ·  "+i.client.ws.ping+" ms"]);
    return reply("Server overview",[safe(g.name),"Server ID  ·  "+g.id,"Members  ·  "+g.memberCount,
      "Bot permissions  ·  "+(grants(bot.permissions).join(", ")||"No elevated permissions")]);
  }
  if (op==="permissions") {
    const member=await fetchMember(g,i.options.getUser("user",true).id);
    return reply("Server permissions",["<@"+member.id+">",...grants(member.permissions),
      "-# Selected server-level grants. Channel overrides are excluded."]);
  }
  if (op==="bots") {
    check(process.env.MOD_MEMBERS==="true","Enable MOD_MEMBERS and the Server Members intent.");
    const members=await g.members.fetch();
    return reply("Installed bots",page(i,members.filter(m=>m.user.bot).map(m=>
      "<@"+m.id+">  ·  "+(grants(m.permissions).join(", ")||"No elevated grants"))));
  }
  const roles=await g.roles.fetch();
  const admin=roles.filter(r=>r.permissions.has(P.Administrator));
  const list=roles.filter(r=>grants(r.permissions).length).sort((a,b)=>b.position-a.position);
  return reply("Access review",["**"+admin.size+"** admin roles  ·  **"+list.size+"** elevated roles",
    "Moderator 2FA  ·  "+(g.mfaLevel?"Required":"Optional"),"Verification level  ·  "+g.verificationLevel,
    "@everyone  ·  "+(grants(g.roles.everyone.permissions).join(", ")||"No elevated grants"),
    ...list.first(10).map(r=>"<@&"+r.id+">  ·  "+grants(r.permissions).join(", ")),
    "-# Highest 10 elevated roles. No settings changed."],admin.size?0xffbd69:0x60dfa1);
}
module.exports={run,grants};
