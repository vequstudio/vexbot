const { PermissionFlagsBits:P, ButtonStyle } = require("discord.js");
const { panel, text, rule, row, button } = require("../ui/panels");
const { check, hierarchy } = require("../moderation/guard");
const { safe } = require("../moderation/view");
const { safeEditReply, safeDeferUpdate } = require("../utils/interactionResponse");
const { specs, categories } = require("./catalog");
const fetchMember = (g,user)=>g.members.fetch({user,force:true});
function card(root,title,lines=[],accent=0x60dfa1,controls) {
  const all={...categories,...require("../members/catalog").groups};
  const category = Object.keys(all).find(k=>all[k].includes(root));
  return panel([text("-# VexBot  /  "+category+"\n## "+title),lines.length && rule(),
    lines.length && text(lines.join("\n")),controls],{accent});
}
function page(i,items) {
  const n=i.options.getInteger("page") || 1;
  const rows=items.slice((n-1)*10,n*10);
  return rows.length ? [...rows,"-# Page "+n+" / "+Math.ceil(items.length/10)] : ["No matching entries on this page."];
}
async function context(i,root,extra=0n,botNeed=0n,destination=i.channel) {
  const g=i.guild;
  check(g && destination?.guildId===g.id,"Select a channel in this server.");
  const [actor,bot]=await Promise.all([fetchMember(g,i.user.id),fetchMember(g,i.client.user.id)]);
  const need=specs[root][1]|extra;
  check(actor.permissions.has(need) && destination.permissionsFor(actor)?.has(need|P.ViewChannel),
    "You lack access or the required permission.");
  check(destination.permissionsFor(bot)?.has(botNeed|P.ViewChannel),"VexBot lacks access or the required permission.");
  return {g,actor,bot,root,reply:(...args)=>card(root,...args),audit:"VexBot / "+root+" / "+actor.id+" / "+i.id};
}
async function target(i,{g,actor,bot}) {
  const m=await fetchMember(g,i.options.getUser("user",true).id);
  hierarchy(g,actor,bot,m);
  return m;
}
async function review(i,ctx,title,lines) {
  const id="review:"+i.id;
  const msg=await safeEditReply(i,ctx.reply(title,[...lines,"-# Expires in 30 seconds"],0xffbd69,
    row({...button("Confirm",id),style:ButtonStyle.Danger},button("Cancel",id+":no"))));
  const click=await msg.awaitMessageComponent({time:30000,filter:b=>b.user.id===i.user.id && [id,id+":no"].includes(b.customId)}).catch(()=>null);
  if (!click) {await safeEditReply(i,ctx.reply("Confirmation expired"));return false;}
  const yes=click.customId===id;
  await safeDeferUpdate(click);
  await safeEditReply(click,ctx.reply(yes?"Checking access…":"Cancelled"));
  return yes;
}
function read(i,key) {
  const s=i.options.getString(key,true).trim();
  check(s.length,"Enter a non-empty value.");
  return s;
}
module.exports={card,context,target,fetchMember,review,read,page,check,safe,P};
