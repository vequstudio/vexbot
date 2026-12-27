const mongoose = require("mongoose");
const { logger } = require("../utils/logger");

function resolveMongoUrl(url) {
  if (!url) return null;

  const trimmed = url.trim();
  if (!/^mongodb(\+srv)?:\/\//.test(trimmed)) return null;

  const hasDatabase = /mongodb(\+srv)?:\/\/[^/]+\/[^/?]+/.test(trimmed);
  if (hasDatabase) return trimmed;

  return trimmed.replace(/\/?$/, "/vexbot");
}

async function connectToDatabase() {
  const mongoUrl = resolveMongoUrl(process.env.MONGO_URL);

  if (!mongoUrl) {
    throw new Error("MONGO_URL is invalid. Add your MongoDB connection string to the .env file.");
  }

  try {
    await mongoose.connect(mongoUrl);
  } catch (error) {
    logger.error("MongoDB connection failed", error);
    throw new Error("MongoDB connection failed.");
  }

  logger.info(`MongoDB connected: ${mongoose.connection.name}`);
}

module.exports = { connectToDatabase };
