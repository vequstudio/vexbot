const {check,fetchMember,P}=require("../community/common");
const {cosmetic,editable}=require("../community/roles");
const State=require("../models/CommunityState");
const busy=new Set();

async function choose(g,actor,bot,rows,n,audit) {
  const entry=rows.find(d=>d.status==="active" && Number(d.owner)===n);
  check(n===0 || entry,"Choose an active number from /colors.");
  check(!actor.pending && bot.permissions.has(P.ManageRoles),"VexBot needs Manage Roles and membership screening must be complete.");
  const prior=[];
  let chosen;
  for(const item of rows) {
    if(item!==entry && !actor.roles.cache.has(item.role)) continue;
    const role=await g.roles.fetch(item.role,{force:true});
    editable({g,actor,bot},role,true);
    cosmetic(g,role);
    if(item===entry) {
      check(role.color!==0,"This role no longer has a color.");
      check(actor.id===g.ownerId || actor.roles.highest.comparePositionTo(role)>0 || !actor.permissions.any(
        P.ManageRoles|P.KickMembers|P.BanMembers|P.ModerateMembers|P.ManageNicknames),
        "Ask staff to move this color below your staff role.");
      chosen=role;
    } else prior.push(role);
  }
  // Never replace the complete role collection. Single-role edits preserve concurrent unrelated grants.
  if(chosen && !actor.roles.cache.has(chosen.id)) await actor.roles.add(chosen.id,audit);
  for(const role of prior) await actor.roles.remove(role.id,audit);
  return chosen;
}
async function run(i,name,reply) {
  const g=i.guild;
  const query={guildId:g.id,kind:"palette"};
  const rows=await State.find(query).lean();
  const active=rows.filter(d=>d.status==="active").sort((a,b)=>Number(a.owner)-Number(b.owner));
  if(name==="colors") return reply("Server palette",active.length ? [...active.map(d=>
    `**${d.owner}**  ·  <@&${d.role}>   ${g.roles.cache.get(d.role)?.hexColor||"unavailable"}`),"-# Use /color number:0 to clear."]:["Staff can create a palette with /mcolors create."]);
  const [actor,bot]=await Promise.all([fetchMember(g,i.user.id),fetchMember(g,i.client.user.id)]);
  const n=i.options.getInteger("number",true);
  const audit="VexBot color · "+actor.id+" · "+i.id;
  if(name==="mcolors") {
    check(actor.permissions.has(P.ManageRoles) && i.memberPermissions.has(P.ManageRoles) && bot.permissions.has(P.ManageRoles),"Manage Roles required.");
    const match=active.find(d=>Number(d.owner)===n);
    if(i.options.getSubcommand()==="retire") {
      check(match,"No active color at that number.");
      const role=g.roles.cache.get(match.role);
      if(role) editable({g,actor,bot},role);
      await State.updateOne({_id:match._id,status:"active"},{status:"retired"});
      return reply("Color retired",["Existing members can still clear it with /color number:0."]);
    }
    const hex=i.options.getString("hex",true);
    check(/^#[a-f0-9]{6}$/i.test(hex) && hex!=="#000000","Enter a nonzero six-digit hex color.");
    check(!match,"Retire the current color first.");
    const role=await g.roles.create({name:"Vex · "+n,permissions:0n,colors:{primaryColor:hex},reason:audit});
    try {
      await State.create({...query,_id:g.id+":palette:"+role.id,owner:String(n),role:role.id,status:"active"});
    } catch(e) {await role.delete(audit);throw e;}
    return reply("Color added",["**"+n+"**  ·  <@&"+role.id+">"],role.color);
  }
  const role=await choose(g,actor,bot,rows,n,audit);
  return role?reply("Color selected",["<@&"+role.id+">"],role.color):reply("Color cleared");
}
async function locked(i,name,reply) {
  const key=i.guildId+":"+(name==="mcolors"?"palette":i.user.id);
  check(!busy.has(key),"Wait for the current color change.");
  busy.add(key);
  try {return await run(i,name,reply);} finally {busy.delete(key);}
}
module.exports={run:locked,choose};
