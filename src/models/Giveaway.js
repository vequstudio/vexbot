const {Schema,model,models}=require("mongoose");
const schema=new Schema({
  _id:String,guildId:String,channel:String,prize:String,host:String,ends:Date,
  slots:Number,entries:[String],winners:[String],drawn:[String],status:String,
  version:{type:Number,default:0},retryAt:Date,
},{timestamps:true});
schema.index({status:1,ends:1});
schema.index({guildId:1,channel:1,status:1});
module.exports=models.Giveaway || model("Giveaway",schema);
