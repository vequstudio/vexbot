const { SlashCommandBuilder, AttachmentBuilder } = require("discord.js");
const { createCanvas, loadImage } = require("@napi-rs/canvas");
const { safeDeferReply, safeEditReply } = require("../utils/interactionResponse");

const filters = { grayscale: "grayscale(1)", sepia: "sepia(1)", blur: "blur(8px)", invert: "invert(1)" };

function render(image, effect) {
  const canvas = createCanvas(512, 512);
  const ctx = canvas.getContext("2d");
  if (effect === "circle") {
    ctx.beginPath();
    ctx.arc(256, 256, 256, 0, 2 * Math.PI);
    ctx.clip();
  } else {
    ctx.filter = filters[effect];
  }
  ctx.drawImage(image, 0, 0, 512, 512);
  return canvas.encode("png");
}

function avatarEffect(circle) {
  const data = new SlashCommandBuilder().setName(circle ? "circle" : "edit-image")
    .setDescription(circle ? "Crop a Discord avatar to a transparent circle" : "Apply a filter to a Discord avatar");
  if (!circle) data.addStringOption(o => o.setName("effect").setDescription("Image filter").setRequired(true)
    .addChoices(...Object.keys(filters).map(value => ({ name: value, value }))));
  data.addUserOption(o => o.setName("user").setDescription("Defaults to your avatar"));
  return {
    data,
    async execute(i) {
      await safeDeferReply(i);
      const target = i.options.getUser("user") ?? i.user;
      const effect = circle ? "circle" : i.options.getString("effect", true);
      const url = target.displayAvatarURL({ extension: "png", forceStatic: true, size: 512 });
      const response = await fetch(url, { signal: AbortSignal.timeout(8000), redirect: "error" });
      if (!response.ok) return safeEditReply(i, "Could not download the avatar.");
      const image = await loadImage(Buffer.from(await response.arrayBuffer()));
      const png = await render(image, effect);
      return safeEditReply(i, { files: [new AttachmentBuilder(png, { name: effect + ".png" })] });
    },
  };
}
module.exports = { render, avatarEffect };
