const {createCanvas,loadImage}=require("@napi-rs/canvas");
const {time,PermissionFlagsBits:P}=require("discord.js");
const {media,link,row}=require("../ui/panels");
const {registerFonts}=require("../profile/assetCache");
const {fetchMember,check,safe}=require("../community/common");
const {Activity}=require("./models");
const {progress}=require("./xp");
function render(name,stats,position,avatar) {
  registerFonts();
  const canvas=createCanvas(960,432), c=canvas.getContext("2d");
  const mint="#6EECB0",white="#F5FFFA",muted="#9CB9AE";
  const glow=c.createRadialGradient(890,0,0,890,0,650);
  glow.addColorStop(0,"#195341");glow.addColorStop(1,"#06120F");
  c.fillStyle=glow;c.fillRect(0,0,960,432);
  for(let j=0;j<6;j++) {
    c.strokeStyle="rgba(108,255,184,0.18)";
    c.beginPath();c.moveTo(650+j*50,-5);c.lineTo(540+j*50,155);c.stroke();
  }
  function label(s,x,y,size,color,width) {
    c.fillStyle=color;c.font='bold '+size+'px "VexSansBold", sans-serif';
    c.fillText(s,x,y,width);
  }
  c.save();c.beginPath();c.arc(102,99,60,0,Math.PI*2);c.clip();
  if(avatar) c.drawImage(avatar,42,39,120,120);
  else {c.fillStyle="#184838";c.fillRect(40,35,125,125);label("V",80,118,58,mint,54);}
  c.restore();c.lineWidth=3;c.strokeStyle=mint;c.stroke();
  label("VEXBOT   /   SERVER RANK",195,70,19,mint,420);
  label(name,193,128,45,white,465);
  c.textAlign="right";label("OVERALL",909,70,18,muted,170);
  label(position?"#"+position:"—",909,128,48,white,186);c.textAlign="left";
  for(const [kind,y,color] of [["text",218,mint],["voice",322,"#A5DCD6"]]) {
    const {level,current,goal,ratio}=progress(stats[kind]);
    label(kind.toUpperCase()+"   /   LV "+level,50,y,23,white,445);
    c.textAlign="right";label(current+" / "+goal+" XP",910,y,21,muted,370);c.textAlign="left";
    for(const [fraction,fill] of [[1,"#17332B"],[ratio,color]]) if(fraction>0) {
      c.fillStyle=fill;c.beginPath();c.roundRect(50,y+19,860*fraction,16,8);c.fill();
    }
  }
  label("VEQU LABS",50,405,15,muted,170);
  c.textAlign="right";label(stats.total+" TOTAL XP",910,405,17,mint,400);
  return canvas.toBuffer("image/png");
}
async function run(i,name,reply) {
  const guildId=i.guildId;
  if(name==="vex") return reply("VexBot",["Open-source Discord tools by VEQU Labs.",
    "Use /help to browse available commands."],0x60dfa1,row(link("GitHub","https://github.com/vequstudio/vexbot"),link("VEQU Labs","https://vequstudio.com/labs")));
  if(name==="top") {
    const field=i.options.getString("type")||"total",page=i.options.getInteger("page")||1;
    check(["total","text","voice"].includes(field),"Unknown XP source.");
    const skip=(page-1)*10;
    const docs=await Activity.find({guildId,[field]:{$gt:0}}).sort({[field]:-1,userId:1}).skip(skip).limit(10).lean();
    return reply("Leaderboard  ·  "+field,docs.length ? docs.map((d,j)=>
      `**#${skip+j+1}**   <@${d.userId}>   ·   ${d[field]} XP`):["No activity on this page."]);
  }
  const user=i.options.getUser("user")||i.user;
  check(!user.bot,"Select a human member.");
  const m=await fetchMember(i.guild,user.id);
  const d=await Activity.findById(guildId+":"+user.id).lean()||{text:0,voice:0,total:0};
  const rank=d.total ? 1+await Activity.countDocuments({guildId,$or:[{total:{$gt:d.total}},{total:d.total,userId:{$lt:user.id}}]}) : null;
  const lines=[`<@${user.id}>   ·   ${rank?"#"+rank:"Unranked"}   ·   **${d.total} XP**`];
  for(const k of ["text","voice"]) {
    const p=progress(d[k]);
    lines.push(`${k==="text"?"Text":"Voice"}  ·  Level ${p.level}  ·  ${p.current}/${p.goal} XP`);
  }
  if(name==="profile") {
    lines.push("Account created  ·  "+time(user.createdAt,"D"));
    if(m.joinedAt) lines.push("Joined  ·  "+time(m.joinedAt,"D"));
    lines.push("Roles  ·  "+Math.max(0,m.roles.cache.size-1));
  }
  const result=reply(safe(m.displayName),lines);
  if(i.appPermissions?.has(P.AttachFiles)) {
    let avatar;
    try {
      const response=await fetch(m.displayAvatarURL({extension:"png",size:128}),{signal:AbortSignal.timeout(2500)});
      if(response.ok) avatar=await loadImage(Buffer.from(await response.arrayBuffer()));
    } catch { /* Keep the local monogram. */ }
    result.files=[{name:"rank.png",attachment:render(m.displayName,d,rank,avatar)}];
    result.components[0].components.unshift(media("attachment://rank.png","Text and voice progress"));
  }
  return result;
}
module.exports={render,run};
