const { ChannelType, PermissionFlagsBits:P, AttachmentBuilder } = require("discord.js");
const State = require("../models/ModState");
const { check } = require("./guard");
const { confirm } = require("./view");
async function ticket(i,name,access,log) {
  const closing = name === "close";
  const id = closing ? i.channelId : i.options.getString("ticket",true);
  check(/^\d{17,20}$/.test(id),"Provide a ticket ID.");
  const _id = i.guild.id+":ticket:"+id;
  async function resolve() {
    const {actor,bot} = await access();
    const thread = await i.guild.channels.fetch(id,{force:true});
    const need = [P.ReadMessageHistory,P.ViewChannel,P.ManageThreads];
    check(thread?.type === ChannelType.PrivateThread && /^ticket-/i.test(thread.name) &&
      [actor,bot].every(m => thread.permissionsFor(m)?.has(need)), "Use a private ticket- thread with Manage Threads and history access.");
    if (!closing) check(thread.parentId === i.channelId && thread.archived && thread.locked &&
      await State.exists({_id,status:"closed",channel:i.channelId}),"Use the parent channel of a ticket closed by VexBot.");
    return thread;
  }
  const thread = await resolve();
  const audit = "VexBot · "+i.user.id+" · "+i.id;
  if (closing) {
    if (!await confirm(i,"Lock and archive ticket?",[`<#${id}>`])) return;
    await (await resolve()).edit({locked:true,archived:true,reason:audit});
    await State.findByIdAndUpdate(_id,{guildId:i.guild.id,channel:thread.parentId,status:"closed",kind:"ticket"},{upsert:true});
    return log(id,"Ticket archived",["Ticket ID  ·  "+id,"Use /delete from the parent channel."]);
  }
  check(process.env.MOD_CONTENT === "true","Enable Message Content for ticket exports before deletion.");
  const messages = await thread.messages.fetch({limit:100,cache:false});
  check(messages.size < 100,"Long ticket. Keep the archive and export manually.");
  const data = messages.reverse().map(m=>({id:m.id,author:m.author.id,at:m.createdAt,text:m.content,
    attachments:m.attachments.map(a=>a.name)}));
  const file = new AttachmentBuilder(Buffer.from(JSON.stringify(data,null,2)),{name:"ticket-"+id+".json"});
  const lastId = thread.lastMessageId;
  if (!await confirm(i,"Permanently delete ticket?",[id,`${messages.size} messages · Text and attachment names only.`,
    "Save the JSON file before confirming."],file)) return;
  const fresh = await resolve();
  check(fresh.lastMessageId === lastId,"Ticket changed. Export again.");
  await fresh.delete(audit);
  await State.deleteOne({_id});
  return log(id,"Ticket deleted",[id]);
}
module.exports = {ticket};
