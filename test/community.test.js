const test=require("node:test");
const assert=require("node:assert/strict");
const {Collection,PermissionsBitField:Bits,PermissionFlagsBits:P,MessageFlags}=require("discord.js");
const {specs,definition}=require("../src/community/catalog");
const {overwrite,previous}=require("../src/community/channels");
const {editable,cosmetic}=require("../src/community/roles");
const {pick,draw,buttons,display}=require("../src/community/giveaway");
const {grants}=require("../src/community/reports");
const State=require("../src/models/CommunityState");
const Giveaway=require("../src/models/Giveaway");

test("community menu registers 57 unique guild subcommands with required options first",()=>{
  const paths=new Set();
  for (const [name,[,permission]] of Object.entries(specs)) {
    const cmd=definition(name).toJSON();
    assert.deepEqual(cmd.contexts,[0]);
    assert.equal(BigInt(cmd.default_member_permissions||0),permission);
    for (const sub of cmd.options) {
      paths.add(name+" "+sub.name);
      let optional=false;
      for(const o of sub.options) {
        if (!o.required) optional=true;
        else assert.equal(optional,false);
      }
    }
  }
  assert.equal(paths.size,57);
});
test("member and bot hierarchy both apply to role edits",()=>{
  const ctx={g:{id:"g",ownerId:"o"},actor:{id:"a",roles:{highest:{comparePositionTo:r=>5-r.position}},
    permissions:new Bits(P.ManageRoles)},bot:{permissions:new Bits(P.ManageRoles)}};
  const role={id:"r",editable:true,position:4,permissions:new Bits()};
  editable(ctx,role);
  for (const change of [{id:"g"},{editable:false},{position:5},{managed:true},{permissions:new Bits(P.BanMembers)}])
    assert.throws(()=>editable(ctx,{...role,...change}));
});
test("personal roles reject server permissions and channel grants",()=>{
  const role={id:"r",permissions:new Bits()};
  const g={channels:{cache:new Collection()}};
  cosmetic(g,role);
  role.permissions.add(P.Administrator);
  assert.throws(()=>cosmetic(g,role));
  role.permissions=new Bits();
  g.channels.cache.set("c",{id:"c",permissionOverwrites:{cache:new Map([["r",{}]])}});
  assert.throws(()=>cosmetic(g,role));
});
test("security report distinguishes administrator from explicit grants",()=>{
  assert.deepEqual(grants(new Bits(P.Administrator)),["Administrator"]);
});
for(const initial of ["inherit","allow"]) test("channel lock restores "+initial+" and keeps unrelated settings",async t=>{
  let record;
  t.mock.method(State,"exists",async()=>false);
  t.mock.method(State,"create",async d=>{record=d;});
  t.mock.method(State,"updateOne",async()=>{});
  t.mock.method(State,"findOneAndUpdate",async()=>record);
  t.mock.method(State,"deleteOne",async()=>{});
  const ow={allow:new Bits(initial==="allow"?P.SendMessages:0n),deny:new Bits(P.AttachFiles)};
  const c={id:"c",permissionOverwrites:{cache:new Map([["g",ow]]),edit:async(m,delta)=>{
    assert.deepEqual(Object.keys(delta),["SendMessages"]);
    ow.allow.remove(P.SendMessages);
    ow.deny.remove(P.SendMessages);
    if (delta.SendMessages===false) ow.deny.add(P.SendMessages);
    if (delta.SendMessages===true) ow.allow.add(P.SendMessages);
  }}};
  const ctx={g:{id:"g"}};
  await overwrite(c,ctx.g,"SendMessages",false,ctx);
  assert.equal(record._id,"g:c:g:SendMessages");
  assert.equal(previous(ow,P.SendMessages),"deny");
  await overwrite(c,ctx.g,"SendMessages",true,ctx);
  assert.equal(previous(ow,P.SendMessages),initial);
  assert.ok(ow.deny.has(P.AttachFiles));
});
test("unhide will not overwrite an external change",async()=>{
  await assert.rejects(overwrite({id:"c",permissionOverwrites:{cache:new Map()}},{id:"u"},"ViewChannel",true,{g:{id:"g"}}),/changed outside/);
});
test("draw caps prizes and never picks a duplicate",()=>{
  assert.deepEqual(pick(["a","a","b"],10,()=>0),["a","b"]);
  assert.deepEqual(pick([],3),[]);
});
test("reroll excludes earlier winners and checks snapshot version",async t=>{
  const doc={_id:"m",entries:["a","b","c"],drawn:["a","b"],version:2,slots:2};
  const update=t.mock.method(Giveaway,"findOneAndUpdate",async()=>null);
  assert.equal(await draw(doc,true),null);
  const [filter,change]=update.mock.calls[0].arguments;
  assert.deepEqual(filter,{_id:"m",version:2,status:"ended",entries:doc.entries});
  assert.deepEqual(change.$set.winners,["c"]);
  assert.equal(change.$set.status,"publishing");
  await assert.rejects(draw({...doc,drawn:doc.entries},true),/remaining/);
});
test("entry and withdrawal use atomic set operations on the correct open message",async t=>{
  const method=t.mock.method(Giveaway,"updateOne",async()=>({matchedCount:1}));
  for(const customId of ["vex:enter","vex:withdraw"]) {
    await buttons[customId]({customId,user:{id:"u"},message:{id:"m"},guildId:"g",channelId:"c",
      id: customId, deferred:false, replied:false,
      deferReply:async function (p) { assert.equal(p.flags,MessageFlags.Ephemeral); this.deferred = true; },
      editReply:async function () { this.replied = true; }});
  }
  const [filter,enter]=method.mock.calls[0].arguments;
  assert.equal(filter.guildId,"g");
  assert.equal(filter.channel,"c");
  assert.equal(filter.status,"open");
  assert.equal(filter._id,"m");
  assert.ok(filter.ends.$gt instanceof Date);
  assert.deepEqual(enter,{$addToSet:{entries:"u"}});
  assert.deepEqual(method.mock.calls[1].arguments[1],{$pull:{entries:"u"}});
});
test("published result has no live entry buttons and does not ping",()=>{
  const d={prize:"@everyone",ends:new Date(),host:"h",entries:["u"],winners:["u"],version:1,slots:1};
  assert.match(JSON.stringify(display(d,true)),/vex:enter/);
  const result=display(d,false);
  assert.doesNotMatch(JSON.stringify(result),/vex:enter/);
  assert.deepEqual(result.allowedMentions.parse,[]);
});
test("server admins cannot use owner commands",async()=>{
  await assert.rejects(require("../src/community/reports").run({},"guild",{root:"owner",actor:{id:"a"},g:{ownerId:"o"}}),/owner/);
});
test("group creation rolls back only resources created before failure",async t=>{
  const deleted=[];
  const role={id:"r",delete:async()=>deleted.push("r")};
  const actor={id:"a",permissions:new Bits(P.Administrator)};
  const bot={id:"b",permissions:new Bits(P.Administrator)};
  const g={id:"g",members:{fetch:async({user})=>user==="b"?bot:actor},
    roles:{create:async data=>{assert.equal(data.permissions,0n);return role;}},
    channels:{create:async data=>{
      assert.deepEqual(data.permissionOverwrites[0],{id:"g",deny:[P.ViewChannel]});
      if (data.name==="Lounge") throw Error("voice unavailable");
      return {id:data.name,delete:async()=>deleted.push(data.name)};
    }}};
  const i={client:{user:{id:"b"}},user:actor,guild:g,channel:{guildId:"g",permissionsFor:m=>m.permissions},
    options:{getString:()=>"team"}};
  await assert.rejects(require("../src/community/groups").run(i,"create",{}),/voice unavailable/);
  assert.deepEqual(deleted,["lounge","team","r"]);
});
test("non-staff member cannot provision a group",async()=>{
  const member={id:"u",permissions:new Bits(P.ViewChannel)};
  const i={client:{user:{id:"b"}},guild:{id:"g",members:{fetch:async()=>member}},user:member,
    channel:{guildId:"g",permissionsFor:m=>m.permissions}};
  await assert.rejects(require("../src/community/groups").run(i,"create",{}),/permission/);
});
