const {SlashCommandBuilder,InteractionContextType,PermissionFlagsBits:P}=require("discord.js");
const groups={
  "Levels & profiles":["rank","id","profile","top","vex"],
  "Feedback":["rate","feedrate"],
  "Server credits":["daily","credits","send"],
  "Colors & applications":["colors","color","mcolors","apply","applications"],
};
const descriptions={
  rate:"Rate the server privately for server managers",feedrate:"Review member feedback and average score",
  rank:"Show text and voice progress",id:"Show a member’s server rank card",
  profile:"Show a server profile and membership details",top:"Browse this server’s XP leaderboard",
  vex:"See VexBot information and project links",
  daily:"Collect your daily server credits",credits:"See your private server balance",
  send:"Confirm a transfer of virtual credits to a member",
  colors:"Browse the server color palette",color:"Choose a numbered color or remove yours with 0",
  mcolors:"Manage numbered cosmetic colors",apply:"Apply to the staff team",
  applications:"Review staff applications privately",
};
function definition(name) {
  const cmd=new SlashCommandBuilder().setName(name).setDescription(descriptions[name]).setContexts(InteractionContextType.Guild);
  const user=(s,required=true)=>s.addUserOption(o=>o.setName("user").setDescription("Server member").setRequired(required));
  const number=(s,min)=>s.addIntegerOption(o=>o.setName("number").setDescription("Palette number").setRequired(true).setMinValue(min).setMaxValue(25));
  if (["rank","id","profile"].includes(name)) user(cmd,false);
  if (name==="top") cmd.addStringOption(o=>o.setName("type").setDescription("XP source")
    .addChoices(...["total","text","voice"].map(value=>({name:value,value}))))
    .addIntegerOption(o=>o.setName("page").setDescription("Leaderboard page").setMinValue(1).setMaxValue(10000));
  if (name==="rate") cmd.addIntegerOption(o=>o.setName("stars").setDescription("Server rating").setRequired(true).setMinValue(1).setMaxValue(5))
    .addStringOption(o=>o.setName("comment").setDescription("Visible with your username to server managers").setMaxLength(200));
  if (name==="feedrate") cmd.setDefaultMemberPermissions(P.ManageGuild).addIntegerOption(o=>o.setName("page").setDescription("Reviews page").setMinValue(1).setMaxValue(10000));
  if (name==="send") user(cmd).addIntegerOption(o=>o.setName("amount").setDescription("Server credits")
    .setRequired(true).setMinValue(1).setMaxValue(1000000));
  if (name==="color") number(cmd,0);
  if (name==="mcolors") {
    cmd.setDefaultMemberPermissions(P.ManageRoles);
    cmd.addSubcommand(s=>number(s.setName("create").setDescription("Create a new cosmetic role"),1)
      .addStringOption(o=>o.setName("hex").setDescription("Example #60DFA1").setRequired(true).setMaxLength(7)));
    cmd.addSubcommand(s=>number(s.setName("retire").setDescription("Stop new assignments without deleting the role"),1));
  }
  if (name==="applications") {
    cmd.setDefaultMemberPermissions(P.ManageGuild);
    cmd.addSubcommand(s=>s.setName("list").setDescription("Show the ten oldest pending applications"));
    for(const key of ["view","accept","decline"]) cmd.addSubcommand(s=>user(s.setName(key).setDescription(key+" a pending application")));
  }
  return cmd;
}
module.exports={groups,descriptions,definition};
