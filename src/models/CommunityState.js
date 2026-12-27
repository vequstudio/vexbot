const {Schema,model,models}=require("mongoose");
const schema=new Schema({
  _id:String, guildId:{type:String,required:true}, kind:String, role:String, owner:String,
  category:String, chat:String, voice:String, previous:String, status:String,
},{timestamps:true});
schema.index({guildId:1,kind:1,role:1});
schema.index({guildId:1,kind:1,owner:1},{unique:true,partialFilterExpression:{kind:"palette",status:"active"}});
module.exports=models.CommunityState || model("CommunityState",schema);
