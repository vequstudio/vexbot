const {Schema,models,model}=require("mongoose");
function define(name,fields,indexes=[]) {
  const schema=new Schema({_id:String,guildId:{type:String,required:true},userId:String,...fields},{timestamps:true});
  for(const [keys,options] of indexes) schema.index(keys,options);
  return models[name] || model(name,schema);
}
const score={type:Number,default:0,min:0};
const Activity=define("Activity",{text:score,voice:score,total:score,textAt:Date,voiceAt:Date},
  ["text","voice","total"].map(field=>[{guildId:1,[field]:-1,userId:1},{}]));
const Wallet=define("Wallet",{balance:score,nextDaily:Date});
const Transfer=define("Transfer",{recipient:String,amount:Number});
const Application=define("StaffApplication",{answer:String,status:String,reviewer:String,expires:Date},
  [[{guildId:1,status:1,updatedAt:1},{}],[{expires:1},{expireAfterSeconds:0}]]);
const Rating=define("ServerRating",{stars:{type:Number,min:1,max:5},comment:String},
  [[{guildId:1,updatedAt:-1,_id:1},{}]]);
module.exports={Rating,Activity,Wallet,Transfer,Application};
