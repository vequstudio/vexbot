const { ButtonStyle, escapeMarkdown } = require("discord.js");
const { panel, text, rule, button, row } = require("../ui/panels");
const { safeEditReply, safeDeferUpdate } = require("../utils/interactionResponse");
const safe = value => escapeMarkdown(String(value).replace(/[\r\n]+/g, " ")).slice(0, 240);
function card(title, lines = [], tone = "ok", controls = null) {
  return panel([
    text(`-# VexBot  /  Moderation\n## ${title}`),
    lines.length && rule(), lines.length && text(lines.join("\n")), controls,
  ], { accent: { ok: 0x60dfa1, review: 0xffbd69, error: 0xf26d78 }[tone] });
}
async function confirm(i, title, details, file) {
  const key = "mod:" + i.id;
  const controls = row({ ...button("Confirm", key), style: ButtonStyle.Danger }, button("Cancel", key + ":cancel"));
  const preview = card(title, [...details, "-# Expires in 30 seconds"], "review", controls);
  if (file) {
    preview.files = [file];
    preview.components.push({ type: require("discord.js").ComponentType.File, file: { url: "attachment://" + file.name } });
  }
  const message = await safeEditReply(i, preview);
  const click = await message.awaitMessageComponent({
    filter: b => b.user.id === i.user.id && [key, key + ":cancel"].includes(b.customId),
    time: 30000,
  }).catch(() => null);
  if (!click) {
    await safeEditReply(i, card("Confirmation expired"));
    return false;
  }
  const accepted = click.customId === key;
  await safeDeferUpdate(click);
  await safeEditReply(click, card(accepted ? "Checking permissions…" : "Cancelled"));
  return accepted;
}
module.exports = { safe, card, confirm };
