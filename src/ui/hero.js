const { createCanvas } = require("@napi-rs/canvas");
const { registerFonts } = require("../profile/assetCache");
const { PermissionFlagsBits } = require("discord.js");
const { media } = require("./panels");

// A small, reusable VexBot ribbon, painted locally. Native text remains available
// for screen readers and channels without Attach Files.
function renderHero(title, subtitle) {
  registerFonts();
  const canvas = createCanvas(1080, 246);
  const c = canvas.getContext("2d");
  c.fillStyle = "#071310";
  c.fillRect(0, 0, 1080, 246);
  const glow = c.createRadialGradient(900, 150, 0, 900, 150, 415);
  glow.addColorStop(0, "#1a604b");
  glow.addColorStop(1, "#071310");
  c.fillStyle = glow;
  c.fillRect(0, 0, 1080, 246);
  for (let n = 0; n < 7; n++) {
    c.save();
    c.translate(625 + n * 67, 0);
    c.beginPath();
    c.moveTo(-100, 280);
    c.bezierCurveTo(100, 239, 64, 26, 265, -35);
    c.lineTo(385, -35);
    c.bezierCurveTo(190, 63, 200, 219, 42, 280);
    c.closePath();
    const g = c.createLinearGradient(0, 0, 184, 236);
    g.addColorStop(0, "#071310");
    g.addColorStop(0.48, n === 3 ? "#a6ffd4" : "#298764");
    g.addColorStop(0.74, "#0b3026");
    g.addColorStop(1, "#06120f");
    c.fillStyle = g;
    c.globalAlpha = n === 3 ? 1 : 0.55;
    c.fill();
    c.strokeStyle = "#89ffbf88";
    c.lineWidth = 2;
    c.stroke();
    c.restore();
  }
  c.fillStyle = "#86edb9";
  c.font = 'bold 30px "VexSans", sans-serif';
  c.fillText(subtitle, 52, 82, 490);
  c.fillStyle = "#f2fff9";
  c.font = 'bold 72px "VexSansBold", sans-serif';
  c.fillText(title, 48, 171, 503);
  return canvas.toBuffer("image/png");
}

let commandBanner;
function getCommandBanner() {
  return (commandBanner ??= renderHero("Commands", "VexBot  /  VEQU Labs"));
}

function withHero(i, payload, title, subtitle, { reuseAttachment = false } = {}) {
  if (i.guild && !i.appPermissions?.has(PermissionFlagsBits.AttachFiles)) return payload;
  const name = "vexbot.png";
  payload.components[0].components.unshift(media("attachment://" + name, subtitle + " · " + title));
  if (reuseAttachment) return payload;
  const attachment = title === "Commands" ? getCommandBanner() : renderHero(title, subtitle);
  payload.files = [{ attachment, name }];
  return payload;
}

module.exports = { renderHero, withHero, getCommandBanner };
