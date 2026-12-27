const {P,check,page,read,review,context,target,fetchMember} = require("./common");
const State=require("../models/CommunityState");
const Mod=require("../models/ModState");

function editable({g,actor,bot},r,personal=false) {
  check(bot.permissions.has(P.ManageRoles) && r?.editable && !r.managed && r.id!==g.id,
    "Choose an editable role below VexBot.");
  if (!personal && actor.id!==g.ownerId) {
    check(actor.roles.highest.comparePositionTo(r)>0 && actor.permissions.has(r.permissions),
      "This role is outside your authority.");
  }
}
function cosmetic(g,r,allowed=[]) {
  check(r.permissions.bitfield===0n && !r.mentionable,"This role is no longer cosmetic.");
  for (const c of g.channels.cache.values()) {
    if (!allowed.includes(c.id)) check(!c.permissionOverwrites?.cache.has(r.id),
      "This role has channel overrides. Ask server staff to review it.");
  }
}
async function personal(i,op,ctx) {
  const {g,actor,reply,audit}=ctx;
  const owner=op==="revoke" ? (await target(i,ctx)).id : actor.id;
  const _id=g.id+":personal:"+owner;
  const entry=await State.findById(_id);
  check(entry?.role,"No personal role assigned.");
  const role=await g.roles.fetch(entry.role,{force:true});
  if (!role) {
    await State.deleteOne({_id,role:entry.role});
    return reply("Removed a stale personal role record");
  }
  editable(ctx,role,op!=="revoke");
  cosmetic(g,role);
  if (op!=="revoke") check(actor.roles.cache.has(role.id),"Your personal role has been removed.");
  const label="<@&"+role.id+">";
  if (op==="show") return reply("Your personal role",[label,"Color  ·  "+role.hexColor],role.color||0x60dfa1);
  if (op==="rename") await role.setName(read(i,"name"),audit);
  if (op==="color") {
    const color=read(i,"color");
    check(/^#[0-9a-f]{6}$/i.test(color),"Use a six-digit hex color.");
    await role.setColors({primaryColor:parseInt(color.slice(1),16)},audit);
  }
  if (["share","unshare"].includes(op)) {
    const m=await fetchMember(g,i.options.getUser("user",true).id);
    check(!m.user.bot && m.id!==owner && m.manageable && !m.pending &&
      (op==="unshare" || m.roles.highest.comparePositionTo(role)>0 || !m.permissions.any(P.Administrator|P.ManageRoles|P.KickMembers|P.BanMembers|P.ModerateMembers|P.ManageNicknames)),
      "Choose a member below VexBot whose staff hierarchy will not change.");
    await m.roles[op==="share"?"add":"remove"](role.id,audit);
    return reply(op==="share"?"Color shared":"Sharing stopped",[label+"  ·  <@"+m.id+">"]);
  }
  if (["delete","revoke"].includes(op)) {
    if (!await review(i,ctx,"Delete personal role?",[label,"Everyone sharing this color will lose it."])) return;
    const fresh=await context(i,ctx.root);
    if (op==="revoke") await target(i,fresh);
    else check(fresh.actor.roles.cache.has(role.id),"Role ownership changed.");
    const current=await g.roles.fetch(role.id,{force:true});
    editable(fresh,current,op!=="revoke");
    cosmetic(g,current);
    check(await State.exists({_id,role:role.id}),"Role ownership changed.");
    await current.delete(audit);
    await State.deleteOne({_id,role:role.id});
    return reply("Personal role deleted");
  }
  return reply("Personal role updated",[label]);
}
async function run(i,op,ctx) {
  const {g,actor,bot,audit,reply}=ctx;
  if (ctx.root==="myrole" || op==="revoke") return personal(i,op,ctx);
  if (op==="create" || op==="private") {
    check(bot.permissions.has(P.ManageRoles),"VexBot needs Manage Roles.");
    const m=op==="private" ? await target(i,ctx) : null;
    const name=read(i,"name");
    const _id=m && g.id+":personal:"+m.id;
    if (m) {
      check(!m.user.bot && !await State.exists({_id}),"Choose a person without a personal role.");
      await State.create({_id,guildId:g.id,kind:"personal",owner:m.id});
    }
    let r;
    try {
      r=await g.roles.create({name,permissions:0n,reason:audit});
      if (m) {
        await State.updateOne({_id},{role:r.id});
        await m.roles.add(r.id,audit);
      }
    } catch(e) {
      if (m) {
        if (r) await r.delete(audit);
        await State.deleteOne({_id});
      }
      throw e;
    }
    return reply("Role created",["<@&"+r.id+">",m?"Personal role for <@"+m.id+">":"No permissions granted"]);
  }
  const role=await g.roles.fetch(i.options.getRole("role",true).id,{force:true});
  check(role,"Role unavailable.");
  const label="<@&"+role.id+">";
  if (["members","voice"].includes(op)) {
    check(process.env.MOD_MEMBERS==="true","Enable MOD_MEMBERS and the Server Members intent.");
    const members=await g.members.fetch();
    const entries=members.filter(m=>m.roles.cache.has(role.id)).sort((a,b)=>a.id.localeCompare(b.id)).map(m=>{
      const c=m.voice.channel;
      return "<@"+m.id+">"+(op==="voice" && c && [actor,bot].every(x=>c.permissionsFor(x).has(P.ViewChannel)) ? "  ·  <#"+c.id+">":"");
    });
    return reply("Role members",[label+"  ·  "+entries.length,...page(i,entries)]);
  }
  editable(ctx,role);
  const query={guildId:g.id,role:role.id};
  check(!await State.exists(query) && !await Mod.exists(query),"Use the dedicated group, personal or moderation controls for this role.");
  const extra=require("./extras");
  if(extra.capability[op] || op.startsWith("batch-")) return extra.specialRole(i,op,ctx,role,{editable,cosmetic});
  if (op==="rename") await role.setName(read(i,"name"),audit);
  if (op==="icon") {
    const file=i.options.getAttachment("image",true);
    check(g.features.includes("ROLE_ICONS") && file.contentType==="image/png" && file.size<=262144,
      "Role icons require server support and a PNG up to 256 KiB.");
    await role.setIcon(file.url,audit);
  }
  if (op==="give" || op==="remove") {
    const m=await target(i,ctx);
    check(m.roles.cache.has(role.id)===(op==="remove"),"The member is already in that state.");
    if (op==="give") {
      check(!role.permissions.any(P.Administrator|P.ManageRoles|P.ManageGuild|P.ManageWebhooks|P.ManageChannels),
        "Assign high-trust roles directly in Discord.");
      for (const c of g.channels.cache.values()) {
        const allow=c.permissionOverwrites?.cache.get(role.id)?.allow;
        if (allow?.bitfield) check(c.permissionsFor(actor).has(P.ViewChannel|allow.bitfield),"This role grants access beyond your own.");
      }
    }
    await m.roles[op==="give"?"add":"remove"](role.id,audit);
    return reply(op==="give"?"Role assigned":"Role removed",[label+"  ·  <@"+m.id+">"]);
  }
  return reply("Role updated",[label]);
}
module.exports={run,editable,cosmetic};
