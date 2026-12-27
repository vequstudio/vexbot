const {time}=require("discord.js");
const {Wallet,Transfer}=require("./models");
const {check,fetchMember,review}=require("../community/common");
const day=86400000;
const walletKey=(guildId,userId)=>({_id:guildId+":"+userId,guildId,userId});
async function claim(key,now=new Date()) {
  // One conditional write wins even when two daily requests arrive together.
  await Wallet.updateOne(key,{$setOnInsert:{balance:0}},{upsert:true});
  return Wallet.findOneAndUpdate({...key,$or:[{nextDaily:null},{nextDaily:{$lte:now}}]},
    {$inc:{balance:100},$set:{nextDaily:new Date(+now+day)}},{new:true});
}
async function transfer(id,guildId,userId,recipient,amount) {
  check(userId!==recipient && Number.isSafeInteger(amount) && amount>0 && amount<=1000000,"Invalid transfer.");
  // The unique interaction receipt and both wallet mutations commit together.
  return Wallet.db.transaction(async session=>{
    await Transfer.create([{_id:id,guildId,userId,recipient,amount}],{session});
    const sender=await Wallet.findOneAndUpdate({...walletKey(guildId,userId),balance:{$gte:amount}},
      {$inc:{balance:-amount}},{new:true,session});
    check(sender,"Insufficient credits.");
    await Wallet.updateOne(walletKey(guildId,recipient),{$inc:{balance:amount}},{upsert:true,session});
    return sender.balance;
  });
}
async function run(i,name,reply) {
  const key=walletKey(i.guildId,i.user.id);
  if(name==="send") {
    const recipient=i.options.getUser("user",true);
    const amount=i.options.getInteger("amount",true);
    check(!recipient.bot && recipient.id!==i.user.id,"Select another human member.");
    const lines=[`**${amount.toLocaleString("en-US")}** credits  →  <@${recipient.id}>`, "-# Virtual credits · This server only"];
    if(!await review(i,{reply},"Confirm transfer?",lines)) return;
    const m=await fetchMember(i.guild,recipient.id);
    check(!m.pending && !m.user.bot,"Recipient unavailable.");
    const balance=await transfer(i.id,i.guildId,i.user.id,m.id,amount);
    return reply("Transfer complete",[...lines,"Balance  ·  "+balance,"-# Receipt  "+i.id]);
  }
  const claimed=name==="daily" && await claim(key);
  const wallet=claimed || await Wallet.findById(key);
  const next=wallet?.nextDaily;
  return reply(name==="credits"?"Your wallet":claimed?"+100 daily credits":"Already collected",[
    "**"+(wallet?.balance??0).toLocaleString("en-US")+"** server credits",
    next && +next>Date.now()?"Next reward "+time(next,"R"):"Your /daily reward is ready.",
    "-# Virtual credits · No cash value",
  ]);
}
module.exports={run,claim,transfer,walletKey};
