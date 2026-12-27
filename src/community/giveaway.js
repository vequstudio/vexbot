const {randomInt}=require("node:crypto");
const {ChannelType,MessageFlags,time}=require("discord.js");
const {row,button}=require("../ui/panels");
const {P,check,safe,read,review,context,card}=require("./common");
const {safeDeferReply,safeEditReply}=require("../utils/interactionResponse");
const Giveaway=require("../models/Giveaway");
const {logger}=require("../utils/logger");

function pick(pool,n,random=randomInt) {
  const copy=[...new Set(pool)];
  const winners=[];
  while (copy.length && winners.length<n) winners.push(copy.splice(random(copy.length),1)[0]);
  return winners;
}
function display(d,open) {
  const lines=["**"+safe(d.prize)+"**","Hosted by <@"+d.host+">"];
  if (open) lines.push(d.slots+" winner(s)  ·  Ends "+time(d.ends,"R"));
  else lines.push(d.winners.length ? "Winners  ·  "+d.winners.map(id=>"<@"+id+">").join("  ") : "No entries.",
    "-# "+d.entries.length+" entries  ·  Draw "+d.version);
  return card("giveaway",open?"Giveaway":"Results",lines,0x60dfa1,open ?
    row(button("Enter","vex:enter"),button("Withdraw","vex:withdraw")):null);
}
async function participate(i) {
  await safeDeferReply(i,{flags:MessageFlags.Ephemeral});
  const enter=i.customId==="vex:enter";
  const filter={_id:i.message.id,guildId:i.guildId,channel:i.channelId,status:"open",ends:{$gt:new Date()}};
  const r=await Giveaway.updateOne(filter,enter?{$addToSet:{entries:i.user.id}}:{$pull:{entries:i.user.id}});
  await safeEditReply(i,card("giveaway",!r.matchedCount?"Entries closed":enter?"You’re entered":"You’re not entered"));
}
// Draw from an optimistic snapshot. A new entry or a competing draw invalidates it.
async function draw(d,reroll=false) {
  const pool=d.entries.filter(id=>!d.drawn.includes(id));
  if (reroll) check(pool.length,"No remaining entrants.");
  const winners=pick(pool,d.slots);
  return Giveaway.findOneAndUpdate({_id:d._id,status:reroll?"ended":"open",version:d.version,entries:d.entries},
    {$set:{winners,status:"publishing",retryAt:new Date()},$push:{drawn:{$each:winners}},$inc:{version:1}},{new:true});
}
async function publish(client,d) {
  const c=await client.channels.fetch(d.channel);
  check(c?.guildId===d.guildId,"Giveaway channel unavailable.");
  await c.messages.edit(d._id,display(d,false));
  await Giveaway.updateOne({_id:d._id,status:"publishing",version:d.version},{status:"ended"});
}
async function settle(client) {
  const now=new Date();
  const due=await Giveaway.find({guildId:{$in:[...client.guilds.cache.keys()]},$or:[{status:"open",ends:{$lte:now}},{status:"publishing",retryAt:{$lte:now}}]}).limit(25);
  for (const item of due) {
    if (!client.guilds.cache.has(item.guildId)) continue;
    const d=item.status==="open" ? await draw(item) : item;
    if (!d) continue;
    try { await publish(client,d); }
    catch(e) {
      logger.error("Giveaway delivery", d._id, e);
      await Giveaway.updateOne({_id:d._id,version:d.version,status:"publishing"},{retryAt:new Date(Date.now()+300000)});
    }
  }
}
function schedule(client) {
  async function tick() {
    try { await settle(client); } catch(e) { logger.error("Giveaway scheduler", e); }
    setTimeout(tick,30000).unref();
  }
  void tick();
}
async function run(i,op,ctx) {
  const {reply,actor}=ctx;
  const scope={guildId:i.guild.id,channel:i.channelId};
  check(i.channel.type===ChannelType.GuildText,"Use a server text channel.");
  if (op==="list") {
    const docs=await Giveaway.find({...scope,status:"open"}).sort({ends:1}).limit(10);
    return reply("Open giveaways",docs.length?docs.map(d=>safe(d.prize)+"  ·  "+time(d.ends,"R")+"\n-# "+d._id):["No open giveaways here."]);
  }
  const need=P.SendMessages|P.ReadMessageHistory;
  await context(i,"giveaway",0n,need);
  if (op==="start") {
    check(i.channel.permissionsFor(actor).has(P.SendMessages),"You cannot post here.");
    const data={...scope,prize:read(i,"prize"),host:actor.id,slots:i.options.getInteger("winners")||1,
      ends:new Date(Date.now()+60000*i.options.getInteger("minutes",true)),status:"open"};
    const msg=await i.channel.send(display(data,true));
    try {await Giveaway.create({...data,_id:msg.id});}
    catch(e) {await msg.delete().catch(()=>{});throw e;}
    return reply("Giveaway opened",[msg.url,"-# Message ID  ·  "+msg.id]);
  }
  const reroll=op==="reroll";
  const filter={...scope,_id:read(i,"id"),status:reroll?"ended":"open"};
  const doc=await Giveaway.findOne(filter);
  check(doc,"No matching giveaway in this channel.");
  if (!await review(i,ctx,reroll?"Replace winners?":"End giveaway now?",[safe(doc.prize),doc._id])) return;
  await context(i,"giveaway",0n,need);
  const latest=await Giveaway.findOne({...filter,version:doc.version});
  const result=latest && await draw(latest,reroll);
  check(result,"Entries or results changed. Review again.");
  await publish(i.client,result);
  return reply("Results published",[doc._id]);
}
module.exports={run,schedule,draw,pick,display,buttons:{"vex:enter":participate,"vex:withdraw":participate}};
