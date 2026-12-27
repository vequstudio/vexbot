const {PermissionFlagsBits:P, SlashCommandBuilder, InteractionContextType, ChannelType} = require("discord.js");

const categories = {
  Roles: ["role","myrole"], Chat: ["chat"], Voice: ["voice"],
  Giveaways: ["giveaway"], Groups: ["group"], Security: ["security"], Owner: ["owner"],
};
const specs = {
  role: ["Manage server roles", P.ManageRoles, {
    create: ["Create an empty role","name"],
    rename: ["Rename a role","role","name"],
    icon: ["Upload a PNG role icon","role","image"],
    give: ["Assign one role","role","user"],
    remove: ["Remove one role","role","user"],
    members: ["Browse members of a role","role","page"],
    voice: ["Show visible voice activity for role members","role","page"],
    private: ["Create a personal color role for a member","user","name"],
    here:["Toggle a dedicated Mention Everyone role","role","user"],
    live:["Toggle a dedicated Stream role","role","user"],
    nick:["Toggle a dedicated Manage Nicknames role","role","user"],
    pic:["Toggle a dedicated Attach Files role","role","user"],
    "batch-add":["Review up to ten cosmetic role additions","role"],
    "batch-remove":["Review up to ten cosmetic role removals","role"],
    revoke: ["Remove a personal color role","user"],
  }],
  myrole: ["Customize your personal role",0n,{
    show:["Inspect your personal role"], rename:["Change the name","name"],
    color:["Set a hex color","color"], share:["Share your color with another member","user"],
    unshare:["Stop sharing with a member","user"], delete:["Delete your personal role"],
  }],
  chat: ["Manage this text channel",P.ManageChannels,{
    lock:["Stop @everyone from posting here"], unlock:["Restore the previous send setting"],
    hide:["Hide this channel from @everyone"], unhide:["Restore the previous visibility"],
    "hide-member":["Hide this room from one member","user"],
    "show-member":["Restore a member’s prior visibility","user"],
    "block-files":["Restrict file uploads in this room","user"],
    "allow-files":["Restore a member’s upload permission","user"],
    slowmode:["Set seconds between posts, or zero to disable","seconds"],
    embed:["Publish a formatted announcement as yourself","text"],
  }],
  voice: ["Manage one voice channel",P.ManageRoles,{
    deny:["Block a member from connecting","channel","user"],
    allow:["Restore the previous connect setting","channel","user"],
    hide:["Hide this voice channel from a member","channel","user"],
    unhide:["Restore the previous visibility","channel","user"],
    list:["List explicit member connection denies","channel","page"],
  }],
  giveaway: ["Run a timed giveaway",P.ManageGuild,{
    start:["Open a giveaway in this channel","prize","minutes","winners"],
    list:["List open giveaways here"], end:["Draw winners now","id"],
    reroll:["Draw new winners from remaining entries","id"],
  }],
  group: ["Manage private groups",0n,{
    create:["Create a private role, category and rooms as server staff","name"],
    list:["See your groups"], panel:["Inspect a group","role"],
    add:["Invite a group member","role","user"], remove:["Remove a group member","role","user"],
    transfer:["Transfer ownership to a member","role","user"],
    delete:["Delete a registered private group as server owner","role"],
    archive:["Stop managing a group and preserve its rooms","role"],
  }],
  security: ["Inspect server access",P.ManageGuild,{
    advice:["Show recommendations based on current server settings"],
    backup:["Export a private access snapshot as owner"],
    scan:["Review elevated roles and server safeguards"], bots:["Review installed bots","page"],
    permissions:["Review a member’s elevated permissions","user"],
  }],
  owner: ["Server owner tools",P.Administrator,{
    say:["Post an attributed owner message","text"],
    guild:["Inspect server and bot access"], uptime:["Check this bot session"],
    status:["Set presence for this bot instance as its operator","status"],
  }],
};
const options = {
  role:["Role","Server role"], user:["User","Server member"], name:["String","Name",80],
  image:["Attachment","PNG up to 256 KiB"], color:["String","Hex color, e.g. #60DFA1",7],
  text:["String","Announcement",1200], channel:["Channel","Voice room"],
  seconds:["Integer","Seconds",0,21600], prize:["String","Prize",120],
  minutes:["Integer","Duration in minutes",1,43200], winners:["Integer","Winners (default 1)",1,10],
  id:["String","Giveaway message ID",20], page:["Integer","Page number",1,100000],
  status:["String","Activity text",80],
};
function definition(root) {
  const [description,perm,subs] = specs[root];
  const cmd = new SlashCommandBuilder().setName(root).setDescription(description).setContexts(InteractionContextType.Guild);
  if (perm) cmd.setDefaultMemberPermissions(perm);
  for (const [key,[label,...keys]] of Object.entries(subs)) cmd.addSubcommand(sub=>{
    sub.setName(key).setDescription(label);
    for (const k of keys) {
      const [type,desc,a,b] = options[k];
      sub["add"+type+"Option"](o=>{
        o.setName(k).setDescription(desc).setRequired(!["page","winners"].includes(k));
        if (type==="Integer") o.setMinValue(a).setMaxValue(b);
        if (type==="String") o.setMaxLength(a);
        if (type==="Channel") o.addChannelTypes(ChannelType.GuildVoice);
        return o;
      });
    }
    return sub;
  });
  return cmd;
}
module.exports = {definition,specs,categories};
