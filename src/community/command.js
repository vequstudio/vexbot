const {MessageFlags} = require("discord.js");
const {safeDeferReply,safeEditReply} = require("../utils/interactionResponse");
const {Refusal} = require("../moderation/guard");
const {card,context} = require("./common");
const {logger} = require("../utils/logger");
const {definition} = require("./catalog");
const handlers = {role:"roles",myrole:"roles",chat:"channels",voice:"channels",giveaway:"giveaway",
  group:"groups",security:"reports",owner:"reports"};
module.exports = root => {
  const handler = require("./"+handlers[root]);
  return {
    data:definition(root),preserveAfk:true,
    ...(root==="giveaway" ? {buttons:handler.buttons} : {}),
    async execute(i) {
      await safeDeferReply(i,{flags:MessageFlags.Ephemeral});
      try {
        const result=await handler.run(i,i.options.getSubcommand(),await context(i,root));
        if (result) await safeEditReply(i,result);
      } catch(e) {
        if (!(e instanceof Refusal)) logger.error(root, e);
        await safeEditReply(i,card(root,"Action unavailable",[e instanceof Refusal ? e.message :
          "Check Discord and the audit log before retrying."],0xf26d78));
      }
    },
  };
};
