const REDACTED = "[redacted]";
const MAX_DEPTH = 8;

const SENSITIVE_KEYS = new Set([
  "token",
  "tokens",
  "accesstoken",
  "refreshtoken",
  "bottoken",
  "authorization",
  "cookie",
  "cookies",
  "password",
  "passwd",
  "secret",
  "secrets",
  "clientsecret",
  "apikey",
  "mongourl",
  "mongouri",
  "mongodburi",
  "connectionstring",
  "webhook",
  "webhookurl",
  "headers",
  "requestbody",
  "rawerror",
]);

const PRIVATE_KEYS = new Set([
  "content",
  "contents",
  "text",
  "transcript",
  "answer",
  "answers",
  "fields",
  "components",
  "messagecontent",
  "body",
  "reason",
  "ticket",
  "tickets",
  "email",
  "phone",
  "ip",
]);

const DISCORD_TOKEN = /\b[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{20,}\b/g;
const AUTH_HEADER = /\b(Bot|Bearer)\s+[A-Za-z0-9._\-+/=]+/gi;
const DISCORD_SECRET_URL =
  /https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api(?:\/v\d+)?\/(?:webhooks|interactions)\/\d+\/[^\s/]+/gi;
const DISCORD_API_URL = /https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api\/[^\s]+/gi;
const MONGO_URI = /mongodb(?:\+srv)?:\/\/[^\s"'\\]+/gi;
const SECRET_QUERY = /([?&](?:token|password|passwd|secret|api[_-]?key|access[_-]?token|auth)=)[^&\s"']+/gi;
const KEY_VALUE_SECRET =
  /\b(token|password|passwd|secret|api[_-]?key|authorization|mongo(?:db)?(?:_?url|_?uri)?)\s*[:=]\s*([^\s"',}]+)/gi;

function normalizeKey(key) {
  return String(key).toLowerCase().replace(/[_-]/g, "");
}

function isSensitiveKey(key) {
  const normalized = normalizeKey(key);
  if (SENSITIVE_KEYS.has(normalized) || PRIVATE_KEYS.has(normalized)) return true;
  return /(token|secret|password|passwd|authorization|apikey)$/.test(normalized);
}

function redactMongoUri(uri) {
  try {
    const normalized = uri.replace(/^mongodb\+srv/i, "https").replace(/^mongodb/i, "http");
    const parsed = new URL(normalized);
    const scheme = /^mongodb\+srv/i.test(uri) ? "mongodb+srv" : "mongodb";
    const database = parsed.pathname && parsed.pathname !== "/" ? parsed.pathname : "";
    if (parsed.username || parsed.password) {
      return `${scheme}://${REDACTED}@${parsed.host}${database}`;
    }
    return `${scheme}://${parsed.host}${database}`;
  } catch {
    return `mongodb://${REDACTED}`;
  }
}

function redactKnownEnv(value) {
  let output = value;
  for (const key of ["TOKEN", "MONGO_URL"]) {
    const secret = process.env[key];
    if (secret && secret.length >= 8 && secret !== "BOT_TOKEN") {
      output = output.split(secret).join(REDACTED);
    }
  }
  return output;
}

function sanitizeString(value) {
  let output = String(value);
  output = redactKnownEnv(output);
  output = output.replace(MONGO_URI, redactMongoUri);
  output = output.replace(DISCORD_SECRET_URL, (url) => url.replace(/\/[^/]+$/, `/${REDACTED}`));
  output = output.replace(DISCORD_API_URL, "[discord-api]");
  output = output.replace(AUTH_HEADER, `$1 ${REDACTED}`);
  output = output.replace(DISCORD_TOKEN, REDACTED);
  output = output.replace(SECRET_QUERY, `$1${REDACTED}`);
  output = output.replace(KEY_VALUE_SECRET, `$1=${REDACTED}`);
  return output;
}

function classifyError(error) {
  if (!error || typeof error !== "object") return "Error";
  if (error.code === 10062 || error.code === 40060) return "DiscordInteraction";
  if (typeof error.code === "number" && error.status) return "DiscordAPIError";
  if (error.name && /Mongo/i.test(error.name)) return "MongoError";
  if (error.name === "DiscordAPIError" || error.name === "HTTPError") return error.name;
  return error.name || "Error";
}

function sanitizeError(error) {
  if (!error) {
    return {
      timestamp: new Date().toISOString(),
      category: "Error",
      name: "Error",
      code: null,
      message: "Unknown error",
    };
  }

  if (typeof error !== "object") {
    return {
      timestamp: new Date().toISOString(),
      category: "Error",
      name: "Error",
      code: null,
      message: sanitizeString(error),
    };
  }

  const sanitized = {
    timestamp: new Date().toISOString(),
    category: classifyError(error),
    name: error.name || "Error",
    code: error.code ?? null,
    message: sanitizeString(error.message || "Unknown error"),
  };

  if (error.status != null) sanitized.status = error.status;
  if (error.method) sanitized.method = sanitizeString(error.method);
  if (error.stack) sanitized.stack = sanitizeString(error.stack);
  if (error.url) sanitized.url = sanitizeString(error.url);

  return sanitized;
}

function sanitize(value, seen = new WeakSet(), depth = 0) {
  if (value == null) return value;
  if (typeof value === "string") return sanitizeString(value);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "function") return `[Function ${value.name || "anonymous"}]`;
  if (typeof value === "symbol") return value.toString();

  if (value instanceof Date) return value.toISOString();
  if (value instanceof Error) return sanitizeError(value);
  if (typeof Buffer !== "undefined" && Buffer.isBuffer(value)) {
    return `[Buffer length=${value.length}]`;
  }

  if (typeof value !== "object") return sanitizeString(value);
  if (seen.has(value)) return "[Circular]";
  if (depth >= MAX_DEPTH) return "[Truncated]";

  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((entry) => sanitize(entry, seen, depth + 1));
  }

  if (value instanceof Map) {
    return sanitize(Object.fromEntries(value.entries()), seen, depth + 1);
  }

  if (value instanceof Set) {
    return sanitize([...value], seen, depth + 1);
  }

  const output = {};
  let entries;
  try {
    entries = Object.entries(value);
  } catch {
    return "[Unserializable]";
  }

  for (const [key, entry] of entries) {
    output[key] = isSensitiveKey(key) ? REDACTED : sanitize(entry, seen, depth + 1);
  }
  return output;
}

function write(method, args) {
  const timestamp = new Date().toISOString();
  console[method](`[${timestamp}]`, ...args.map((arg) => sanitize(arg)));
}

const logger = {
  info(...args) {
    write("log", args);
  },
  warn(...args) {
    write("warn", args);
  },
  error(...args) {
    write("error", args);
  },
  debug(...args) {
    write("log", args);
  },
};

module.exports = {
  REDACTED,
  logger,
  sanitize,
  sanitizeError,
  sanitizeString,
  classifyError,
};
