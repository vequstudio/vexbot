const {MessageFlags}=require("discord.js");
const {definition}=require("./catalog");
const {card}=require("../community/common");
const {Refusal,check}=require("../moderation/guard");
const {logger}=require("../utils/logger");
const apps=require("./applications");
module.exports=name=>{
  const handler=["rate","feedrate"].includes(name)?require("./feedback"):["apply","applications"].includes(name)?apps:
    ["colors","color","mcolors"].includes(name)?require("./colors"):
    ["credits","daily","send"].includes(name)?require("./economy"):require("./rank");
  const execute=async i=>{
    const visible=["rank","id","profile","top"].includes(name);
    await i.deferReply(visible?{}:{flags:MessageFlags.Ephemeral});
    const reply=(...args)=>card(name,...args);
    try {
      check(i.guild && i.guildId,"Use this command in a server.");
      const payload=await handler.run(i,name,reply);
      if(payload) await i.editReply(payload);
    } catch(e) {
      if(!(e instanceof Refusal)) logger.error(name, e);
      const reason=e instanceof Refusal ? e.message : name==="send" && e.code===20 ?
        "Transfers require a MongoDB replica set. Contact the operator." :
        "Check the current state before retrying.";
      await i.editReply(reply("Action unavailable",[reason],0xf26d78));
    }
  };
  return {data:definition(name),preserveAfk:true,execute:name==="apply"?apps.open:execute,
    ...(name==="apply"?{modals:{"vex:application":execute}}:{})};
};
