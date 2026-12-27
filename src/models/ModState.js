const { Schema, model, models } = require("mongoose");
const schema = new Schema({
  _id: String, guildId: String, kind: String, target: String, role: String,
  channel: String, count: Number, status: String, reason: String,
}, { timestamps: true });
schema.index({guildId:1,kind:1,target:1});
module.exports = models.ModState || model("ModState", schema);
