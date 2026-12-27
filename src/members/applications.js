const {ModalBuilder,TextInputBuilder,TextInputStyle,ActionRowBuilder,PermissionFlagsBits:P,time,escapeMarkdown}=require("discord.js");
const {Application}=require("./models");
const {check,fetchMember,review}=require("../community/common");
function open(i) {
  const answer=new TextInputBuilder().setCustomId("reason").setLabel("Why do you want to join the staff team?")
    .setStyle(TextInputStyle.Paragraph).setPlaceholder("Visible to server managers. Avoid private information.")
    .setRequired(true).setMinLength(20).setMaxLength(800);
  return i.showModal(new ModalBuilder().setCustomId("vex:application").setTitle("Staff application")
    .addComponents(new ActionRowBuilder().addComponents(answer)));
}
async function staff(i) {
  const m=await fetchMember(i.guild,i.user.id);
  check(m.permissions.has(P.ManageGuild) && i.memberPermissions.has(P.ManageGuild),"Manage Server required.");
}
async function run(i,name,reply) {
  const guildId=i.guildId;
  if(name==="apply") {
    const answer=i.fields.getTextInputValue("reason").trim();
    check(answer.length>=20,"Provide at least 20 characters.");
    const key={_id:guildId+":"+i.user.id,guildId,userId:i.user.id};
    try {
      await Application.create({...key,answer,status:"pending",expires:new Date(Date.now()+30*86400000)});
    } catch(e) {
      if(e.code!==11000) throw e;
      const prior=await Application.findById(key._id);
      return reply("Application already submitted",[prior?.status||"Try again later."]);
    }
    return reply("Application received",["Server managers can review your answer for up to 30 days."]);
  }
  await staff(i);
  const op=i.options.getSubcommand();
  if(op==="list") {
    const rows=await Application.find({guildId,status:"pending"}).sort({createdAt:1}).limit(10);
    return reply("Pending applications",rows.length?rows.map(a=>"<@"+a.userId+">  ·  "+time(a.createdAt,"R")):["No pending applications."]);
  }
  const userId=i.options.getUser("user",true).id;
  const filter={guildId,userId,status:"pending"};
  const app=await Application.findOne(filter);
  check(app,"No pending application.");
  const lines=["<@"+userId+">",escapeMarkdown(app.answer)];
  if(op==="view") return reply("Staff application",lines);
  check(userId!==i.user.id,"You cannot decide your own application.");
  if(!await review(i,{reply},op==="accept"?"Accept application?":"Decline application?",lines)) return;
  await staff(i);
  const status=op==="accept"?"accepted":"declined";
  const result=await Application.updateOne({...filter,createdAt:app.createdAt},
    {$set:{status,reviewer:i.user.id},$unset:{answer:1}});
  check(result.modifiedCount,"Another reviewer already handled this application.");
  const notice=await i.options.getUser("user").send({content:"Your staff application in "+escapeMarkdown(i.guild.name)+" was "+status+".",
    allowedMentions:{parse:[]}}).catch(()=>null);
  return reply("Application "+status,[notice?"Member notified.":"DM unavailable.","No roles were changed."]);
}
module.exports={open,run};
