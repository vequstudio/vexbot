const { Schema, model, models } = require("mongoose");
const schema = new Schema({
  _id: String, // unique interaction ID, also the case number
  guildId: { type: String, required: true },
  actor: String, target: String, action: String, reason: String,
  detail: String, revokedBy: String, revokedAt: Date, revokeReason: String,
}, { timestamps: true });
schema.index({ guildId: 1, target: 1, createdAt: -1 });
schema.index({ guildId: 1, actor: 1, action: 1 });
module.exports = models.ModCase || model("ModCase", schema);
