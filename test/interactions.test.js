const test = require("node:test");
const assert = require("node:assert/strict");
const { MessageFlags } = require("discord.js");
const {
  safeDeferReply,
  safeDeferUpdate,
  safeReply,
  safeEditReply,
  safeFollowUp,
  safeUpdate,
  safeShowModal,
  handleInteractionError,
} = require("../src/utils/interactionResponse");
const { loadSlashCommands } = require("../src/functions/slashHandler");
const interactionCreate = require("../src/events/client/interactionCreate");
const { confirm } = require("../src/moderation/view");

function expiredError(code = 10062) {
  const error = new Error(code === 40060 ? "Interaction has already been acknowledged" : "Unknown interaction");
  error.code = code;
  return error;
}

function mockInteraction(overrides = {}) {
  const calls = [];
  const interaction = {
    id: overrides.id || `id-${Math.random()}`,
    createdTimestamp: Date.now(),
    deferred: false,
    replied: false,
    user: { id: "user" },
    calls,
    async reply(payload) {
      calls.push(["reply", payload]);
      if (this.deferred || this.replied) {
        const error = new Error("InteractionAlreadyReplied");
        error.code = "InteractionAlreadyReplied";
        throw error;
      }
      this.replied = true;
      return payload;
    },
    async deferReply(payload) {
      calls.push(["deferReply", payload]);
      if (this.deferred || this.replied) throw expiredError(40060);
      this.deferred = true;
    },
    async deferUpdate() {
      calls.push(["deferUpdate"]);
      if (this.deferred || this.replied) throw expiredError(40060);
      this.deferred = true;
    },
    async editReply(payload) {
      calls.push(["editReply", payload]);
      if (!this.deferred && !this.replied) {
        const error = new Error("InteractionNotReplied");
        error.code = "InteractionNotReplied";
        throw error;
      }
      this.replied = true;
      return payload;
    },
    async followUp(payload) {
      calls.push(["followUp", payload]);
      return payload;
    },
    async update(payload) {
      calls.push(["update", payload]);
      if (this.deferred || this.replied) throw expiredError(40060);
      this.replied = true;
      return payload;
    },
    async showModal(modal) {
      calls.push(["showModal", modal]);
      if (this.deferred || this.replied) throw expiredError(40060);
      this.replied = true;
    },
    isChatInputCommand: () => Boolean(overrides.commandName),
    isButton: () => Boolean(overrides.button),
    isStringSelectMenu: () => Boolean(overrides.select),
    isAnySelectMenu: () => Boolean(overrides.select),
    isModalSubmit: () => Boolean(overrides.modal),
    isAutocomplete: () => false,
    isUserSelectMenu: () => false,
    isRoleSelectMenu: () => false,
    isChannelSelectMenu: () => false,
    isMentionableSelectMenu: () => false,
    ...overrides,
  };
  return interaction;
}

test("slow database work is acknowledged before the query finishes", async () => {
  const interaction = mockInteraction({ id: "db" });
  const started = Date.now();
  await safeDeferReply(interaction, { flags: MessageFlags.Ephemeral });
  await new Promise((resolve) => setTimeout(resolve, 40));
  await safeEditReply(interaction, { content: "done" });
  assert.equal(interaction.calls[0][0], "deferReply");
  assert.equal(interaction.calls[0][1].flags, MessageFlags.Ephemeral);
  assert.ok(Date.now() - started >= 40);
  assert.equal(interaction.calls.at(-1)[0], "editReply");
});

test("slow image generation defers before canvas work", async () => {
  const interaction = mockInteraction({ id: "canvas" });
  await safeDeferReply(interaction);
  await new Promise((resolve) => setTimeout(resolve, 30));
  await safeEditReply(interaction, { files: [{ name: "card.png" }] });
  assert.deepEqual(interaction.calls.map((entry) => entry[0]), ["deferReply", "editReply"]);
});

test("duplicate acknowledgments are ignored", async () => {
  const interaction = mockInteraction({ id: "dup" });
  assert.equal(await safeDeferReply(interaction), true);
  assert.equal(await safeDeferReply(interaction), false);
  assert.equal(await safeReply(interaction, { content: "second" }), interaction.calls.at(-1)[1]);
  assert.equal(interaction.calls.filter((entry) => entry[0] === "deferReply").length, 1);
  assert.equal(interaction.calls.filter((entry) => entry[0] === "reply").length, 0);
});

test("expired interactions are not retried", async () => {
  const interaction = mockInteraction({
    id: "expired",
    async deferReply() {
      throw expiredError(10062);
    },
    async reply() {
      throw expiredError(10062);
    },
  });
  assert.equal(await safeDeferReply(interaction), false);
  assert.equal(await handleInteractionError(interaction, expiredError(10062)), null);
  assert.equal(interaction.calls.filter((entry) => entry[0] === "reply").length, 0);
});

test("already acknowledged errors do not send another initial reply", async () => {
  const interaction = mockInteraction({ id: "acked" });
  await safeReply(interaction, { content: "ok" });
  await handleInteractionError(interaction, expiredError(40060));
  assert.equal(interaction.calls.filter((entry) => entry[0] === "reply").length, 1);
});

test("modal opening remains the initial response", async () => {
  const interaction = mockInteraction({ id: "modal" });
  const modal = { customId: "example" };
  assert.equal(await safeShowModal(interaction, modal), true);
  assert.equal(await safeDeferReply(interaction), false);
  assert.deepEqual(interaction.calls.map((entry) => entry[0]), ["showModal"]);
});

test("ephemeral defer preserves private visibility", async () => {
  const interaction = mockInteraction({ id: "eph" });
  await safeDeferReply(interaction, { flags: MessageFlags.Ephemeral });
  assert.equal(interaction.calls[0][1].flags, MessageFlags.Ephemeral);
});

test("help category changes keep the existing banner attachment", async () => {
  const client = { buttons: new Map(), selectMenus: new Map(), modals: new Map(), slashCommands: new Map(), commandIds: new Map() };
  await loadSlashCommands(client);
  let payload;
  const interaction = mockInteraction({
    id: "help-select",
    select: true,
    customId: "vex:help",
    values: ["Community"],
    guild: {},
    memberPermissions: { has: () => false },
    appPermissions: { has: () => true },
    message: { id: "help-msg" },
    async editReply(data) {
      payload = data;
      this.replied = true;
      return data;
    },
  });
  await client.selectMenus.get("vex:help")(interaction, client);
  assert.equal(interaction.calls[0][0], "deferUpdate");
  assert.equal(payload.files, undefined);
  assert.equal(payload.attachments, undefined);
  assert.match(JSON.stringify(payload.components), /attachment:\/\/vexbot\.png/);
  assert.equal(payload.flags, MessageFlags.IsComponentsV2);
});

test("rapid help selections only apply the latest category", async () => {
  const client = { buttons: new Map(), selectMenus: new Map(), modals: new Map(), slashCommands: new Map(), commandIds: new Map() };
  await loadSlashCommands(client);
  const edits = [];
  const first = mockInteraction({
    id: "help-1",
    values: ["Community"],
    guild: {},
    memberPermissions: { has: () => true },
    message: { id: "shared-help" },
    async deferUpdate() {
      this.deferred = true;
      await new Promise((resolve) => setTimeout(resolve, 40));
    },
    async editReply(data) {
      edits.push(data);
      this.replied = true;
      return data;
    },
  });
  const second = mockInteraction({
    id: "help-2",
    values: ["Essentials"],
    guild: {},
    memberPermissions: { has: () => true },
    message: { id: "shared-help" },
    async editReply(data) {
      edits.push(data);
      this.replied = true;
      return data;
    },
  });

  await Promise.all([
    client.selectMenus.get("vex:help")(first, client),
    client.selectMenus.get("vex:help")(second, client),
  ]);

  assert.equal(edits.length, 1);
  assert.match(JSON.stringify(edits[0]), /Essentials|\/ping/);
});

test("collector confirmation and cancellation acknowledge immediately", async () => {
  const replies = [];
  const interaction = mockInteraction({
    id: "confirm-cmd",
    deferred: true,
    async editReply(payload) {
      replies.push(payload);
      return {
        awaitMessageComponent: async () => mockInteraction({
          id: "confirm-click",
          customId: "mod:confirm-cmd",
          user: { id: "user" },
        }),
      };
    },
  });

  const accepted = await confirm(interaction, "Ban member?", ["target"]);
  assert.equal(accepted, true);

  const cancelled = mockInteraction({
    id: "cancel-cmd",
    deferred: true,
    async editReply(payload) {
      replies.push(payload);
      return {
        awaitMessageComponent: async () => mockInteraction({
          id: "cancel-click",
          customId: "mod:cancel-cmd:cancel",
        }),
      };
    },
  });
  assert.equal(await confirm(cancelled, "Kick member?", ["target"]), false);
});

test("component errors after deferUpdate do not overwrite the public message", async () => {
  const interaction = mockInteraction({
    id: "public-component",
    button: true,
    customId: "vex:ping",
  });
  await safeDeferUpdate(interaction);
  await handleInteractionError(interaction, new Error("render failed"));
  assert.equal(interaction.calls.some((entry) => entry[0] === "editReply"), false);
  assert.equal(interaction.calls.at(-1)[0], "followUp");
  assert.equal(interaction.calls.at(-1)[1].flags, MessageFlags.Ephemeral);
});

test("global handler ignores collector-owned component interactions", async () => {
  const interaction = mockInteraction({
    id: "collector-owned",
    button: true,
    customId: "mod:confirm-cmd",
  });
  await interactionCreate.execute(interaction, {
    buttons: new Map(),
    selectMenus: new Map(),
    modals: new Map(),
    slashCommands: new Map(),
  });
  assert.equal(interaction.calls.length, 0);
});

test("global handler does not process the same interaction twice", async () => {
  let runs = 0;
  const interaction = mockInteraction({
    id: "once-only",
    commandName: "ping",
    isChatInputCommand: () => true,
  });
  const client = {
    slashCommands: new Map([["ping", { execute: async () => { runs += 1; } }]]),
    buttons: new Map(),
    selectMenus: new Map(),
    modals: new Map(),
    afk: new Map(),
  };
  await interactionCreate.execute(interaction, client);
  await interactionCreate.execute(interaction, client);
  assert.equal(runs, 1);
});

test("safeUpdate falls back to editReply after a deferred component", async () => {
  const interaction = mockInteraction({ id: "update-fallback" });
  await safeDeferUpdate(interaction);
  await safeUpdate(interaction, { content: "updated" });
  assert.deepEqual(interaction.calls.map((entry) => entry[0]), ["deferUpdate", "editReply"]);
});

test("safeFollowUp works after an initial reply", async () => {
  const interaction = mockInteraction({ id: "follow" });
  await safeReply(interaction, { content: "first" });
  await safeFollowUp(interaction, { content: "later", flags: MessageFlags.Ephemeral });
  assert.equal(interaction.calls.at(-1)[0], "followUp");
});
