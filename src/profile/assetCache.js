const { loadImage, GlobalFonts } = require("@napi-rs/canvas");
const { existsSync } = require("node:fs");
const path = require("node:path");

const imageCache = new Map();
let fontsReady = false;

const FONT_CANDIDATES = {
  sans: [
    "/usr/share/fonts/noto/NotoSans-Regular.ttf",
    "/usr/share/fonts/TTF/DejaVuSans.ttf",
  ],
  sansBold: [
    "/usr/share/fonts/noto/NotoSans-Bold.ttf",
    "/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
  ],
  arabic: [
    "/usr/share/fonts/noto/NotoSansArabic-Regular.ttf",
    "/usr/share/fonts/noto/NotoNaskhArabic-Regular.ttf",
  ],
  arabicBold: [
    "/usr/share/fonts/noto/NotoSansArabic-Bold.ttf",
    "/usr/share/fonts/noto/NotoNaskhArabic-Regular.ttf",
  ],
};

function firstExisting(paths) {
  return paths.find((file) => existsSync(file)) || null;
}

function registerFonts() {
  if (fontsReady) return;

  const sans = firstExisting(FONT_CANDIDATES.sans);
  const sansBold = firstExisting(FONT_CANDIDATES.sansBold);
  const arabic = firstExisting(FONT_CANDIDATES.arabic);
  const arabicBold = firstExisting(FONT_CANDIDATES.arabicBold);

  if (sans) GlobalFonts.registerFromPath(sans, "VexSans");
  if (sansBold) GlobalFonts.registerFromPath(sansBold, "VexSansBold");
  if (arabic) GlobalFonts.registerFromPath(arabic, "VexArabic");
  if (arabicBold) GlobalFonts.registerFromPath(arabicBold, "VexArabicBold");

  fontsReady = true;
}

async function loadCachedImage(key, source) {
  if (imageCache.has(key)) return imageCache.get(key);

  const image = await loadImage(source);
  imageCache.set(key, image);
  return image;
}

async function loadRemoteImage(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to download image: ${response.status}`);
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  return loadImage(buffer);
}

function assetPath(...parts) {
  return path.join(__dirname, "..", ...parts);
}

module.exports = {
  registerFonts,
  loadCachedImage,
  loadRemoteImage,
  assetPath,
};
