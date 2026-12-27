const {Activity}=require("./models");
const {logger}=require("../utils/logger");
const cooldown=60000;
const local=new Map();
async function award(guildId,userId,kind,now=Date.now()) {
  const _id=guildId+":"+userId;
  const key=_id+":"+kind;
  if(local.get(key)>now-cooldown) return;
  local.set(key,now);
  setTimeout(()=>{if(local.get(key)===now)local.delete(key);},cooldown).unref();
  const field=kind+"At";
  const xp=kind==="text"?10:5;
  try {
    await Activity.updateOne({_id,guildId,userId,$or:[{[field]:null},{[field]:{$lte:new Date(now-cooldown)}}]},
      {$inc:{[kind]:xp,total:xp},$set:{[field]:new Date(now)}},{upsert:true});
  } catch(e) {
    // Existing _id with a newer timestamp lost the conditional upsert race.
    if(e.code!==11000) { local.delete(key); logger.error("XP", e); }
  }
}
function eligible(v) {
  return v.channelId && v.channelId!==v.guild.afkChannelId && v.member && !v.member.user.bot &&
    !v.deaf && !v.suppress && !v.member.pending;
}
function participants(g) {
  const channels=new Map();
  for(const v of g.voiceStates.cache.values()) if(eligible(v)) {
    if(!channels.has(v.channelId)) channels.set(v.channelId,[]);
    channels.get(v.channelId).push(v.id);
  }
  return [...channels.values()].filter(ids=>ids.length>=2).flat();
}
function schedule(client) {
  let prior=new Map();
  function tick() {
    const current=new Map();
    for(const g of client.guilds.cache.values()) {
      for(const id of participants(g)) {
        const key=g.id+":"+id;
        const channel=g.voiceStates.cache.get(id).channelId;
        current.set(key,channel);
        if(prior.get(key)===channel) void award(g.id,id,"voice");
      }
    }
    prior=current;
  }
  tick();
  setInterval(tick,cooldown).unref();
}
function progress(xp) {
  const level=Math.floor(Math.sqrt(xp/100));
  const current=xp-100*level*level;
  const goal=100*(2*level+1);
  return {level,current,goal,ratio:current/goal};
}
module.exports={award,participants,schedule,progress};
