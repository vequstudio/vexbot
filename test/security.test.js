const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const util = require("node:util");
const { logger, sanitize, sanitizeError, REDACTED } = require("../src/utils/logger");

const ROOT = path.join(__dirname, "..");
const LOGGER_FILE = path.join(ROOT, "src", "utils", "logger.js");
const CONSOLE_USE = /\bconsole\s*(?:\.(?:log|info|warn|error|debug|trace|dir|table)|\[)/;

function listProductionSources(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      listProductionSources(fullPath, files);
      continue;
    }
    if (entry.isFile() && entry.name.endsWith(".js")) files.push(fullPath);
  }
  return files;
}

function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

const FAKE_TOKEN = "MTk4NjIyNDgzNDcxOTI1MjQ4.Gabcde.abcdefghijklmnopqrstuvwxyz123456";
const FAKE_MONGO = "mongodb+srv://vexbot:SuperSecretPass123@cluster.example.mongodb.net/vexbot";
const FAKE_API_KEY = "sk_test_51FakeApiKeyValueForRedactionOnly";
const TICKET_TEXT = "private ticket message about a billing dispute";
const STAFF_ANSWER = "I can moderate evenings and weekends";

function inspect(value) {
  return util.inspect(value, { depth: 10, breakLength: Infinity });
}

function assertRedacted(value, secrets) {
  const output = inspect(value);
  for (const secret of secrets) {
    assert.equal(output.includes(secret), false, `leaked synthetic secret in: ${output}`);
  }
}

test("token redaction removes Discord bot tokens from strings and objects", () => {
  assertRedacted(sanitize(`login failed for ${FAKE_TOKEN}`), [FAKE_TOKEN]);
  assertRedacted(sanitize({ token: FAKE_TOKEN, authorization: `Bot ${FAKE_TOKEN}` }), [FAKE_TOKEN]);
  assert.equal(sanitize({ token: FAKE_TOKEN }).token, REDACTED);
});

test("MongoDB credential redaction strips userinfo from connection strings", () => {
  const sanitized = sanitize(`connect failed: ${FAKE_MONGO}`);
  assertRedacted(sanitized, ["SuperSecretPass123", "vexbot:SuperSecretPass123"]);
  assert.match(String(sanitized), /mongodb\+srv:\/\/\[redacted\]@cluster\.example\.mongodb\.net\/vexbot/);
  assert.equal(sanitize({ mongoUrl: FAKE_MONGO }).mongoUrl, REDACTED);
});

test("nested sensitive properties are redacted", () => {
  const sanitized = sanitize({
    config: {
      discord: { token: FAKE_TOKEN },
      mongo: { url: FAKE_MONGO, password: "SuperSecretPass123" },
      apiKey: FAKE_API_KEY,
      headers: { authorization: `Bot ${FAKE_TOKEN}` },
    },
  });

  assertRedacted(sanitized, [FAKE_TOKEN, "SuperSecretPass123", FAKE_API_KEY, FAKE_MONGO]);
  assert.equal(sanitized.config.discord.token, REDACTED);
  assert.equal(sanitized.config.mongo.password, REDACTED);
  assert.equal(sanitized.config.apiKey, REDACTED);
  assert.equal(sanitized.config.headers, REDACTED);
});

test("secrets embedded in error messages and stack traces are redacted", () => {
  const error = new Error(`request failed with token=${FAKE_TOKEN} uri=${FAKE_MONGO}`);
  error.stack = `Error: boom\n    at login (${FAKE_TOKEN})\n    at connect (${FAKE_MONGO})`;
  error.url = `https://discord.com/api/v10/interactions/123456789012345678/${FAKE_TOKEN}/callback`;

  const sanitized = sanitizeError(error);
  assertRedacted(sanitized, [FAKE_TOKEN, "SuperSecretPass123"]);
  assert.equal(sanitized.category, "Error");
  assert.equal(sanitized.name, "Error");
  assert.match(sanitized.message, /request failed/);
  assert.ok(sanitized.timestamp);
});

test("circular references are handled without throwing", () => {
  const payload = { operation: "register", token: FAKE_TOKEN };
  payload.self = payload;
  payload.nested = { parent: payload, mongoUrl: FAKE_MONGO };

  const sanitized = sanitize(payload);
  assert.equal(sanitized.self, "[Circular]");
  assert.equal(sanitized.nested.parent, "[Circular]");
  assertRedacted(sanitized, [FAKE_TOKEN, FAKE_MONGO, "SuperSecretPass123"]);
  assert.equal(sanitized.operation, "register");
});

test("sensitive Discord interaction payloads are redacted", () => {
  const interaction = {
    id: "123456789012345678",
    token: FAKE_TOKEN,
    commandName: "ticket",
    content: TICKET_TEXT,
    message: { content: TICKET_TEXT, author: { id: "42", username: "member" } },
    fields: { reason: STAFF_ANSWER },
    answers: { availability: STAFF_ANSWER },
    headers: { authorization: `Bot ${FAKE_TOKEN}` },
  };

  const sanitized = sanitize(interaction);
  assertRedacted(sanitized, [FAKE_TOKEN, TICKET_TEXT, STAFF_ANSWER]);
  assert.equal(sanitized.commandName, "ticket");
  assert.equal(sanitized.id, "123456789012345678");
  assert.equal(sanitized.token, REDACTED);
  assert.equal(sanitized.content, REDACTED);
  assert.equal(sanitized.answers, REDACTED);
});

test("normal non-sensitive logging keeps diagnostic context", () => {
  const details = {
    operation: "slash-register",
    command: "ping",
    guildId: "999",
    latencyMs: 42,
    count: 18,
  };

  assert.deepEqual(sanitize(details), details);

  const lines = [];
  const original = console.log;
  console.log = (...args) => {
    lines.push(args.map((arg) => (typeof arg === "string" ? arg : inspect(arg))).join(" "));
  };

  try {
    logger.info("Registered slash commands", details);
  } finally {
    console.log = original;
  }

  const output = lines.join("\n");
  assert.match(output, /Registered slash commands/);
  assert.match(output, /slash-register/);
  assert.match(output, /ping/);
  assert.match(output, /latencyMs/);
  assert.equal(output.includes(FAKE_TOKEN), false);
});

test("logger error output does not print synthetic credentials", () => {
  const lines = [];
  const original = console.error;
  console.error = (...args) => {
    lines.push(args.map((arg) => (typeof arg === "string" ? arg : inspect(arg))).join(" "));
  };

  try {
    logger.error("Login failed", new Error(`invalid token ${FAKE_TOKEN}`), {
      mongoUrl: FAKE_MONGO,
      interaction: { token: FAKE_TOKEN, content: TICKET_TEXT },
    });
  } finally {
    console.error = original;
  }

  const output = lines.join("\n");
  assert.equal(output.includes(FAKE_TOKEN), false);
  assert.equal(output.includes("SuperSecretPass123"), false);
  assert.equal(output.includes(TICKET_TEXT), false);
  assert.match(output, /Login failed/);
});

test("production source files do not log through console directly", () => {
  const files = [path.join(ROOT, "index.js"), ...listProductionSources(path.join(ROOT, "src"))];
  const offenders = [];

  for (const file of files) {
    if (path.resolve(file) === path.resolve(LOGGER_FILE)) continue;
    const source = stripComments(fs.readFileSync(file, "utf8"));
    if (CONSOLE_USE.test(source)) offenders.push(path.relative(ROOT, file));
  }

  assert.deepEqual(offenders, []);
});
