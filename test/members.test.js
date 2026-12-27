const test=require("node:test");
const assert=require("node:assert/strict");
const {Collection,PermissionsBitField:Bits,PermissionFlagsBits:P,MessageFlags}=require("discord.js");
const {Wallet,Transfer,Activity,Application}=require("../src/members/models");
const {claim,transfer,walletKey}=require("../src/members/economy");
const {progress,participants,award}=require("../src/members/xp");
const {render}=require("../src/members/rank");
const {choose}=require("../src/members/colors");
const {definition,descriptions}=require("../src/members/catalog");
const {loadImage}=require("@napi-rs/canvas");

test("member slash definitions use guild contexts and positive bounded amounts",()=>{
  for(const name of Object.keys(descriptions)) {
    const data=definition(name).toJSON();
    assert.deepEqual(data.contexts,[0]);
    assert.equal(data.name,name);
  }
  assert.equal(definition("send").toJSON().options[1].min_value,1);
  assert.equal(definition("color").toJSON().options[0].min_value,0);
  assert.equal(definition("applications").toJSON().default_member_permissions,String(P.ManageGuild));
});
test("daily checks cooldown and credits in a single conditional write",async t=>{
  const key=walletKey("g","a");
  const now=new Date(1800000000000);
  const init=t.mock.method(Wallet,"updateOne",async()=>{});
  const update=t.mock.method(Wallet,"findOneAndUpdate",async()=>null);
  await claim(key,now);
  const [filter,updateDoc]=update.mock.calls[0].arguments;
  assert.deepEqual(init.mock.calls[0].arguments[1],{$setOnInsert:{balance:0}});
  assert.deepEqual(filter,{_id:"g:a",guildId:"g",userId:"a",$or:[{nextDaily:null},{nextDaily:{$lte:now}}]});
  assert.equal(updateDoc.$inc.balance,100);
  assert.equal(+updateDoc.$set.nextDaily-Number(now),86400000);
  assert.notEqual(walletKey("other","a")._id,key._id);
});
test("invalid transfers never enter a transaction",async t=>{
  const tx=t.mock.method(Wallet.db,"transaction",async()=>{});
  for(const value of [-1,0,1.5,NaN,1000001]) await assert.rejects(transfer("x","g","a","b",value));
  await assert.rejects(transfer("x","g","a","a",1));
  assert.equal(tx.mock.callCount(),0);
});
test("transfer shares a session, checks available funds and requires a unique receipt",async t=>{
  const session={id:"session"};
  const receipts=new Set();
  let balance=30;
  t.mock.method(Wallet.db,"transaction",async cb=>cb(session));
  t.mock.method(Transfer,"create",async([receipt],opts)=>{
    assert.equal(opts.session,session);
    assert.equal(receipt.guildId,"g");
    if(receipts.has(receipt._id)) throw Error("duplicate");
    receipts.add(receipt._id);
  });
  t.mock.method(Wallet,"findOneAndUpdate",async(filter,change,opts)=>{
    assert.equal(opts.session,session);
    assert.equal(filter._id,"g:a");
    assert.equal(filter.balance.$gte,-change.$inc.balance);
    if(balance<filter.balance.$gte) return null;
    balance+=change.$inc.balance;
    return {balance};
  });
  const receive=t.mock.method(Wallet,"updateOne",async(key,change,opts)=>{
    assert.equal(opts.session,session);
    assert.equal(key._id,"g:b");
    assert.equal(change.$inc.balance,20);
    assert.equal(opts.upsert,true);
  });
  assert.equal(await transfer("one","g","a","b",20),10);
  await assert.rejects(transfer("one","g","a","b",20),/duplicate/);
  await assert.rejects(transfer("two","g","a","b",20),/Insufficient/);
  assert.equal(receive.mock.callCount(),1);
});
test("cancelling /send makes no wallet writes",async t=>{
  const tx=t.mock.method(Wallet.db,"transaction",async()=>{});
  await require("../src/SlashCommands/Members/send").execute({id:"x",guildId:"g",guild:{},user:{id:"a"},
    options:{getUser:()=>({id:"b"}),getInteger:()=>10},deferReply:async p=>assert.equal(p.flags,MessageFlags.Ephemeral),
    editReply:async()=>({awaitMessageComponent:async()=>({customId:"review:x:no",update:async()=>{}})})});
  assert.equal(tx.mock.callCount(),0);
});
test("XP boundaries and text/voice cooldowns are independent per server",async t=>{
  assert.equal(progress(99).level,0);
  assert.deepEqual(progress(100),{level:1,current:0,goal:300,ratio:0});
  assert.equal(progress(400).level,2);
  const write=t.mock.method(Activity,"updateOne",async()=>{});
  for(const when of [100000,101000,159999,160000]) await award("g","u","text",when);
  await award("other","u","text",100000);
  await award("g","u","voice",100000);
  assert.equal(write.mock.callCount(),4);
  assert.deepEqual(write.mock.calls[3].arguments[1].$inc,{voice:5,total:5});
  assert.equal(+write.mock.calls[1].arguments[0].$or[1].textAt.$lte,100000);
});
test("voice XP excludes AFK, deafened, bots, suppressed and solitary members",()=>{
  const g={afkChannelId:"afk",voiceStates:{cache:new Collection()}};
  function join(id,channelId,extra={}) {
    g.voiceStates.cache.set(id,{guild:g,id,channelId,member:{user:{bot:false}},...extra});
  }
  join("a","1");join("b","1");join("c","2");join("d","2",{deaf:true});
  join("e","2",{member:{user:{bot:true}}});join("f","2",{suppress:true});
  join("g","afk");join("h","afk");
  assert.deepEqual(participants(g),["a","b"]);
});
test("rank card renders at full size without fetching an avatar",async()=>{
  const image=await loadImage(render("K A G E",{text:100,voice:150,total:250},1));
  assert.deepEqual([image.width,image.height],[960,432]);
});
test("color selection changes only known cosmetic roles",async t=>{
  const roles=new Collection(["old","new","staff"].map(id=>[id,{id,editable:true,color:20,permissions:new Bits()}]));
  const g={id:"g",roles:{fetch:async id=>roles.get(id)},channels:{cache:new Collection()}};
  const actor={id:"m",roles:{cache:new Map([["old",{}],["staff",{}]]),highest:{comparePositionTo:()=>1},
    add:t.mock.fn(),remove:t.mock.fn()}};
  const bot={permissions:new Bits(P.ManageRoles)};
  const rows=[{owner:"1",role:"old",status:"retired"},{owner:"2",role:"new",status:"active"}];
  await choose(g,actor,bot,rows,2,"audit");
  assert.equal(actor.roles.add.mock.calls[0].arguments[0],"new");
  assert.equal(actor.roles.remove.mock.calls[0].arguments[0],"old");
  roles.get("new").permissions.add(P.ManageGuild);
  await assert.rejects(choose(g,actor,bot,rows,2,"audit"),/cosmetic/);
  await assert.rejects(choose(g,actor,bot,rows,1,"audit"),/active number/);
  assert.equal(actor.roles.add.mock.callCount(),1);
});
test("/apply opens a modal directly and submission is private and server scoped",async t=>{
  const cmd=require("../src/SlashCommands/Members/apply");
  const modal=await cmd.execute({showModal:m=>m.toJSON()});
  const insert=t.mock.method(Application,"create",async()=>{});
  await cmd.modals[modal.custom_id]({guildId:"g",guild:{},user:{id:"u"},fields:{getTextInputValue:()=>"I regularly help new members."},
    deferReply:async p=>assert.equal(p.flags,MessageFlags.Ephemeral),editReply:async()=>{}});
  assert.equal(insert.mock.calls[0].arguments[0]._id,"g:u");
});
test("help acknowledges before rebuilding, using the existing attachment",async()=>{
  const events=[];
  const i={guild:{},user:{},values:["Levels & profiles"],message:{attachments:new Collection([["1",{name:"vexbot.png"}]])},
    deferUpdate:async()=>{events.push("ack");},editReply:async data=>{events.push("edit");return data;}};
  const result=await require("../src/SlashCommands/General/help").selectMenus["vex:help"](i,{slashCommandsData:[definition("rank").toJSON()]});
  assert.deepEqual(events,["ack","edit"]);
  assert.match(JSON.stringify(result),/attachment:\/\/vexbot.png/);
  assert.equal(result.files,undefined);
  assert.equal(result.attachments,undefined);
});
test("ratings replace the same server member's score",async t=>{
  const {Rating}=require("../src/members/models");
  const write=t.mock.method(Rating,"updateOne",async()=>{});
  await require("../src/members/feedback").run({guildId:"g",user:{id:"a"},
    options:{getInteger:()=>4,getString:()=>"good"}},"rate",()=>{});
  const [filter,change,opts]=write.mock.calls[0].arguments;
  assert.deepEqual(filter,{_id:"g:a",guildId:"g",userId:"a"});
  assert.equal(change.$set.stars,4);
  assert.equal(opts.upsert,true);
});
test("group deletion requires actual server owner, even when caller has Administrator",async()=>{
  const g={id:"g",ownerId:"owner",members:{fetch:async({user})=>({id:user,permissions:new Bits(P.Administrator)})}};
  const i={guild:g,user:{id:"staff"},client:{user:{id:"bot"}},channel:{guildId:"g",permissionsFor:m=>m.permissions}};
  await assert.rejects(require("../src/community/extras").groupDelete(i,{g},{}),/server owner/);
});
test("group deletion refuses a category with extra channels",async t=>{
  const State=require("../src/models/CommunityState");
  t.mock.method(State,"exists",async()=>true);
  const {ChannelType}=require("discord.js");
  const rooms=new Collection([["category",{id:"category",type:ChannelType.GuildCategory}],
    ["chat",{type:ChannelType.GuildText,parentId:"category"}],["voice",{type:ChannelType.GuildVoice,parentId:"category"}],
    ["extra",{parentId:"category"}]]);
  const g={id:"g",ownerId:"owner",members:{fetch:async({user})=>({id:user,permissions:new Bits(P.Administrator)})},
    channels:{fetch:async()=>rooms}};
  const i={guild:g,user:{id:"owner"},client:{user:{id:"bot"}},channel:{guildId:"g",permissionsFor:m=>m.permissions}};
  await assert.rejects(require("../src/community/extras").groupDelete(i,{g},{category:"category",chat:"chat",voice:"voice"}),/rooms have changed/);
});
test("help and command counts fit the existing registration structure",()=>{
  const {groups}=require("../src/moderation/catalog");
  const community=require("../src/community/catalog");
  const members=require("../src/members/catalog");
  const sections=3+Object.keys(groups).length+Object.keys(community.categories).length+Object.keys(members.groups).length;
  assert.ok(sections<=25);
});
