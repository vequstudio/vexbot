const { MessageFlags } = require("discord.js");
const { commandResponse } = require("./messages");
const { logger, sanitizeError } = require("./logger");

const ACK_WARN_MS = 1500;
const EXPIRED_CODES = new Set([10062, 40060]);
const ackLocks = new Map();

function debugEnabled() {
  return process.env.INTERACTION_DEBUG === "true";
}

function isExpiredError(error) {
  return Boolean(
    error &&
      (EXPIRED_CODES.has(error.code) ||
        error.code === "InteractionAlreadyReplied" ||
        error.name === "InteractionAlreadyReplied"),
  );
}

function interactionLabel(interaction) {
  if (!interaction) return "unknown";
  if (interaction.isChatInputCommand?.() || interaction.commandName) {
    const sub = interaction.options?.getSubcommand?.(false);
    return sub ? `/${interaction.commandName} ${sub}` : `/${interaction.commandName}`;
  }
  return interaction.customId || interaction.type || "interaction";
}

function interactionType(interaction) {
  if (interaction?.isChatInputCommand?.()) return "slash";
  if (interaction?.isButton?.()) return "button";
  if (interaction?.isStringSelectMenu?.()) return "string_select";
  if (interaction?.isUserSelectMenu?.()) return "user_select";
  if (interaction?.isRoleSelectMenu?.()) return "role_select";
  if (interaction?.isChannelSelectMenu?.()) return "channel_select";
  if (interaction?.isMentionableSelectMenu?.()) return "mentionable_select";
  if (interaction?.isModalSubmit?.()) return "modal";
  if (interaction?.isAutocomplete?.()) return "autocomplete";
  return "unknown";
}

function createdAt(interaction) {
  return interaction?.createdTimestamp || Date.now();
}

function markAck(interaction, kind) {
  if (!interaction) return;
  interaction.__vexAck = kind;
  if (!interaction.__vexAckAt) interaction.__vexAckAt = Date.now();
}

function logDiagnostic(event, details) {
  if (!debugEnabled()) return;
  logger.debug(`[interaction] ${event}`, details);
}

function warnSlowAck(interaction) {
  const latency = (interaction.__vexAckAt || Date.now()) - createdAt(interaction);
  if (latency > ACK_WARN_MS) {
    logger.warn(
      `[interaction] Slow acknowledgment (${latency}ms) for ${interactionType(interaction)} ${interactionLabel(interaction)}`,
    );
  }
  return latency;
}

async function withAckLock(interaction, fn) {
  const id = interaction?.id || interaction;
  while (ackLocks.has(id)) {
    await ackLocks.get(id);
  }

  let release;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  ackLocks.set(id, pending);

  try {
    return await fn();
  } finally {
    ackLocks.delete(id);
    release();
  }
}

async function runAck(interaction, kind, action) {
  return withAckLock(interaction, async () => {
    if (!interaction || interaction.__vexExpired) return false;
    if (interaction.deferred || interaction.replied || interaction.__vexAck) return false;

    try {
      await action();
      markAck(interaction, kind);
      warnSlowAck(interaction);
      return true;
    } catch (error) {
      if (isExpiredError(error)) {
        interaction.__vexExpired = true;
        return false;
      }
      throw error;
    }
  });
}

async function safeDeferReply(interaction, options = {}) {
  return runAck(interaction, "deferReply", () => interaction.deferReply(options));
}

async function safeDeferUpdate(interaction) {
  return runAck(interaction, "deferUpdate", () => interaction.deferUpdate());
}

async function safeReply(interaction, payload) {
  if (!interaction || interaction.__vexExpired) return null;

  if (interaction.deferred && !interaction.replied) {
    return safeEditReply(interaction, payload);
  }

  if (interaction.replied) {
    return safeFollowUp(interaction, payload);
  }

  return withAckLock(interaction, async () => {
    if (interaction.__vexExpired) return null;
    if (interaction.deferred && !interaction.replied) {
      return interaction.editReply(payload);
    }
    if (interaction.replied) {
      return interaction.followUp(payload);
    }

    try {
      const result = await interaction.reply(payload);
      markAck(interaction, "reply");
      interaction.replied = true;
      warnSlowAck(interaction);
      return result;
    } catch (error) {
      if (isExpiredError(error)) {
        interaction.__vexExpired = true;
        return null;
      }
      throw error;
    }
  });
}

async function safeEditReply(interaction, payload) {
  if (!interaction || interaction.__vexExpired) return null;

  try {
    if (!interaction.deferred && !interaction.replied && !interaction.__vexAck) {
      return safeReply(interaction, payload);
    }
    const result = await interaction.editReply(payload);
    interaction.replied = true;
    return result;
  } catch (error) {
    if (isExpiredError(error)) {
      interaction.__vexExpired = true;
      return null;
    }
    throw error;
  }
}

async function safeFollowUp(interaction, payload) {
  if (!interaction || interaction.__vexExpired) return null;

  try {
    if (!interaction.deferred && !interaction.replied && !interaction.__vexAck) {
      return safeReply(interaction, payload);
    }
    return await interaction.followUp(payload);
  } catch (error) {
    if (isExpiredError(error)) {
      interaction.__vexExpired = true;
      return null;
    }
    throw error;
  }
}

async function safeUpdate(interaction, payload) {
  if (!interaction || interaction.__vexExpired) return null;

  if (interaction.deferred || interaction.replied || interaction.__vexAck) {
    return safeEditReply(interaction, payload);
  }

  return withAckLock(interaction, async () => {
    if (interaction.__vexExpired) return null;
    if (interaction.deferred || interaction.replied || interaction.__vexAck) {
      return interaction.editReply(payload);
    }

    try {
      const result = await interaction.update(payload);
      markAck(interaction, "update");
      interaction.replied = true;
      warnSlowAck(interaction);
      return result;
    } catch (error) {
      if (isExpiredError(error)) {
        interaction.__vexExpired = true;
        return null;
      }
      throw error;
    }
  });
}

async function safeShowModal(interaction, modal) {
  return withAckLock(interaction, async () => {
    if (!interaction || interaction.__vexExpired) return false;
    if (interaction.deferred || interaction.replied || interaction.__vexAck) return false;

    try {
      await interaction.showModal(modal);
      markAck(interaction, "modal");
      interaction.replied = true;
      warnSlowAck(interaction);
      return true;
    } catch (error) {
      if (isExpiredError(error)) {
        interaction.__vexExpired = true;
        return false;
      }
      throw error;
    }
  });
}

function errorPayload(interaction, message) {
  const user = interaction?.user || interaction?.member?.user;
  return {
    ...commandResponse(user, message),
    flags: MessageFlags.Ephemeral,
  };
}

async function handleInteractionError(interaction, error, message = "An error occurred while handling this interaction.") {
  const details = sanitizeError(error);
  if (!isExpiredError(error)) {
    logger.error("[interaction]", interactionType(interaction), interactionLabel(interaction), details);
  } else {
    logger.warn("[interaction] Expired or already acknowledged:", interactionType(interaction), interactionLabel(interaction), details.code);
  }

  if (!interaction || interaction.__vexExpired || isExpiredError(error)) {
    if (interaction) interaction.__vexExpired = true;
    return null;
  }

  const payload = errorPayload(interaction, message);
  const ack = interaction.__vexAck;

  try {
    if (ack === "deferUpdate" || ack === "update") {
      return await safeFollowUp(interaction, payload);
    }

    if (interaction.deferred && !interaction.replied) {
      return await safeEditReply(interaction, payload);
    }

    if (interaction.replied || interaction.deferred) {
      return await safeFollowUp(interaction, payload);
    }

    return await safeReply(interaction, payload);
  } catch (replyError) {
    if (isExpiredError(replyError)) {
      interaction.__vexExpired = true;
      return null;
    }
    logger.error("[interaction] Failed to send error response:", sanitizeError(replyError));
    return null;
  }
}

function startInteractionDiagnostics(interaction) {
  const startedAt = Date.now();
  const created = createdAt(interaction);
  const snapshot = {
    type: interactionType(interaction),
    name: interactionLabel(interaction),
    createdToHandleMs: startedAt - created,
  };

  logDiagnostic("start", snapshot);
  return {
    startedAt,
    snapshot,
    finish() {
      const ackAt = interaction.__vexAckAt || null;
      const ackLatencyMs = ackAt ? ackAt - created : null;
      const totalMs = Date.now() - startedAt;
      const result = { ...snapshot, ackLatencyMs, totalMs };
      logDiagnostic("finish", result);
      if (ackLatencyMs != null && ackLatencyMs > ACK_WARN_MS) {
        logger.warn(
          `[interaction] Slow acknowledgment (${ackLatencyMs}ms) for ${snapshot.type} ${snapshot.name}`,
        );
      }
      return result;
    },
  };
}

module.exports = {
  ACK_WARN_MS,
  debugEnabled,
  isExpiredError,
  sanitizeError,
  interactionLabel,
  interactionType,
  safeDeferReply,
  safeDeferUpdate,
  safeReply,
  safeEditReply,
  safeFollowUp,
  safeUpdate,
  safeShowModal,
  handleInteractionError,
  startInteractionDiagnostics,
};
