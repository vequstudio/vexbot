const {P,check,fetchMember,safe}=require("../community/common");
const {Rating}=require("./models");
async function run(i,name,reply) {
  const guildId=i.guildId;
  if(name==="rate") {
    const stars=i.options.getInteger("stars",true);
    const comment=i.options.getString("comment")?.trim()||"";
    const userId=i.user.id;
    await Rating.updateOne({_id:guildId+":"+userId,guildId,userId},
      {$set:{stars,comment}},{upsert:true,runValidators:true});
    return reply("Rating saved",["★".repeat(stars)+"☆".repeat(5-stars),
      "Server managers can see your review. Use /rate again to replace it."]);
  }
  const m=await fetchMember(i.guild,i.user.id);
  check(m.permissions.has(P.ManageGuild) && i.memberPermissions.has(P.ManageGuild),"Manage Server required.");
  const page=i.options.getInteger("page")||1;
  const [summary]=await Rating.aggregate([{$match:{guildId}},{$group:{_id:null,average:{$avg:"$stars"},count:{$sum:1}}}]);
  if(!summary) return reply("No ratings yet");
  const rows=await Rating.find({guildId}).sort({updatedAt:-1,_id:1}).skip((page-1)*8).limit(8).lean();
  return reply("Server feedback",[`**${summary.average.toFixed(1)} / 5**   ·   ${summary.count} reviews`,
    ...rows.map(r=>"★".repeat(r.stars)+"  ·  <@"+r.userId+">\n"+safe(r.comment||"No comment")),
    "-# Page "+page+" / "+Math.ceil(summary.count/8)]);
}
module.exports={run};
