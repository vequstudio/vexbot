const { createCanvas } = require("@napi-rs/canvas");
const { registerFonts, loadCachedImage, loadRemoteImage, assetPath } = require("./assetCache");
const { logger } = require("../utils/logger");

const TEMPLATE_PATH = assetPath("Design", "Blank VexBot Glass Profile Card.png");

const LAYOUT = {
  width: 1402,
  height: 1122,
  bannerHeight: 315,
  avatar: { x: 259, y: 521, radius: 164 },
  textX: 470,
  nameY: 492,
  usernameY: 550,
  boxes: [
    { x: 98, y: 762, width: 1208, height: 94 },
    { x: 98, y: 892, width: 1208, height: 94 },
  ],
};

function isArabicText(text) {
  return /[\u0600-\u06FF]/.test(text);
}

function fontStack(weight, size) {
  const latin = weight === "bold" ? "VexSansBold" : "VexSans";
  const arabic = weight === "bold" ? "VexArabicBold" : "VexArabic";
  return `${size}px "${latin}", "${arabic}"`;
}

function drawCover(ctx, image, x, y, width, height) {
  const scale = Math.max(width / image.width, height / image.height);
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  const drawX = x + (width - drawWidth) / 2;
  const drawY = y + (height - drawHeight) / 2;
  ctx.drawImage(image, drawX, drawY, drawWidth, drawHeight);
}

function fitText(ctx, text, maxWidth, startSize, minSize, weight) {
  let size = startSize;
  ctx.font = fontStack(weight, size);

  while (size > minSize && ctx.measureText(text).width > maxWidth) {
    size -= 2;
    ctx.font = fontStack(weight, size);
  }

  if (ctx.measureText(text).width <= maxWidth) {
    return { text, size };
  }

  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }

  return { text: `${clipped}…`, size };
}

function drawFittedText(ctx, text, x, y, maxWidth, startSize, minSize, weight, color) {
  const fitted = fitText(ctx, text, maxWidth, startSize, minSize, weight);
  ctx.font = fontStack(weight, fitted.size);
  ctx.fillStyle = color;
  ctx.direction = isArabicText(text) ? "rtl" : "ltr";
  ctx.textAlign = isArabicText(text) ? "right" : "left";
  const drawX = isArabicText(text) ? x + maxWidth : x;
  ctx.fillText(fitted.text, drawX, y);
  ctx.direction = "ltr";
  ctx.textAlign = "left";
}

function drawInfoBox(ctx, box, title, primary, secondary) {
  const left = box.x + 36;
  const maxWidth = box.width - 72;

  ctx.font = fontStack("regular", 20);
  ctx.fillStyle = "#8aa399";
  ctx.fillText(title, left, box.y + 32);

  drawFittedText(ctx, primary, left, box.y + 62, maxWidth * 0.62, 28, 18, "bold", "#ffffff");

  ctx.font = fontStack("regular", 22);
  ctx.fillStyle = "#9aada4";
  ctx.textAlign = "right";
  ctx.fillText(secondary, box.x + box.width - 36, box.y + 60);
  ctx.textAlign = "left";
}

async function renderProfileCard(profile) {
  registerFonts();

  const template = await loadCachedImage("profile-template", TEMPLATE_PATH);
  const canvas = createCanvas(LAYOUT.width, LAYOUT.height);
  const ctx = canvas.getContext("2d");

  ctx.drawImage(template, 0, 0, LAYOUT.width, LAYOUT.height);

  if (profile.bannerUrl) {
    try {
      const banner = await loadRemoteImage(profile.bannerUrl);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, LAYOUT.width, LAYOUT.bannerHeight);
      ctx.clip();
      drawCover(ctx, banner, 0, 0, LAYOUT.width, LAYOUT.bannerHeight);
      ctx.globalAlpha = 0.38;
      ctx.drawImage(
        template,
        0,
        0,
        LAYOUT.width,
        LAYOUT.bannerHeight,
        0,
        0,
        LAYOUT.width,
        LAYOUT.bannerHeight,
      );
      ctx.restore();
    } catch (error) {
      logger.error("Failed to render profile banner", error);
    }
  }

  try {
    const avatar = await loadRemoteImage(profile.avatarUrl);
    ctx.save();
    ctx.beginPath();
    ctx.arc(LAYOUT.avatar.x, LAYOUT.avatar.y, LAYOUT.avatar.radius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    drawCover(
      ctx,
      avatar,
      LAYOUT.avatar.x - LAYOUT.avatar.radius,
      LAYOUT.avatar.y - LAYOUT.avatar.radius,
      LAYOUT.avatar.radius * 2,
      LAYOUT.avatar.radius * 2,
    );
    ctx.restore();
  } catch (error) {
    logger.error("Failed to render profile avatar", error);
  }

  const textWidth = LAYOUT.width - LAYOUT.textX - 70;
  drawFittedText(ctx, profile.displayName, LAYOUT.textX, LAYOUT.nameY, textWidth, 54, 28, "bold", "#ffffff");
  drawFittedText(
    ctx,
    `@${profile.username}`,
    LAYOUT.textX,
    LAYOUT.usernameY,
    textWidth,
    28,
    18,
    "regular",
    "#9aada4",
  );

  drawInfoBox(
    ctx,
    LAYOUT.boxes[0],
    "ACCOUNT CREATED",
    profile.createdLabel,
    profile.createdAge,
  );

  drawInfoBox(
    ctx,
    LAYOUT.boxes[1],
    "SERVER JOINED",
    profile.inGuild ? profile.joinedLabel : "Unavailable",
    profile.joinedAge,
  );

  return canvas.toBuffer("image/png");
}

module.exports = {
  LAYOUT,
  renderProfileCard,
};
