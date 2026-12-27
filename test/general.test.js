const test = require("node:test");
const assert = require("node:assert/strict");
const { createCanvas, loadImage } = require("@napi-rs/canvas");
const { MessageFlags } = require("discord.js");
const { loadSlashCommands } = require("../src/functions/slashHandler");
const { summarize } = require("../src/functions/inviteStats");
const { render } = require("../src/functions/avatarEffects");
const messages = require("../src/events/client/messageCreate");
const client = { modals:new Map(), buttons: new Map(), selectMenus: new Map(), afk: new Map(), ws: { ping: 30 } };
const names = "afk avatar banner circle edit-image help invite invites ping prayer semoji server suggest top-invites user".split(" ");
const body = result => result.components[0].components.map(c => c.content || "").join("\n");
const reply = async data => data;
function interactionMock(props = {}) {
  const interaction = {
    id: props.id || "interaction",
    deferred: false,
    replied: false,
    user: { id: "123", displayAvatarURL: () => "https://cdn.discordapp.com/embed/avatars/0.png" },
    async reply(data) {
      this.replied = true;
      return data;
    },
    async deferReply() {
      this.deferred = true;
    },
    async deferUpdate() {
      this.deferred = true;
    },
    async editReply(data) {
      this.replied = true;
      return data;
    },
    async update(data) {
      this.replied = true;
      return data;
    },
    async followUp(data) {
      return data;
    },
    ...props,
  };
  return interaction;
}
test.before(async () => loadSlashCommands(client));
const execute = (name, props = {}) => client.slashCommands.get(name).execute(interactionMock(props), client);

test("all slash commands serialize with distinct names", () => {
  assert.deepEqual(client.slashCommandsData.map(c => c.name).sort(), names.concat(Object.keys(require("../src/members/catalog").descriptions),Object.keys(require("../src/community/catalog").specs),Object.keys(require("../src/moderation/catalog").specs)).sort());
});
test("prefix and mention commands never execute", async () => {
  for (const content of ["!ping", "ping", "<@123> ping"]) {
    await messages.execute({ content, guild: { id: "1" }, author: { id: "2" },
      mentions: { users: new Map() }, reply: () => assert.fail() }, client);
  }
});
test("help excludes guild-only commands in DMs", async () => {
  const result = await execute("help");
  assert.match(body(result), /\/ping/);
  assert.doesNotMatch(body(result), /\/server|\/afk|\/invite/);
  assert.equal(result.flags, MessageFlags.Ephemeral | MessageFlags.IsComponentsV2);
});
test("ping includes latency and suppresses notifications", async () => {
  const result = await execute("ping");
  assert.match(body(result), /30 ms/);
  assert.deepEqual(result.allowedMentions.parse, []);
});
test("invite requires both permission checks and is capped", async () => {
  let options;
  const channel = { isThread: () => false, createInvite: async args => {
    options = args;
    return { url: "invite-url" };
  }};
  const allowed = { has: () => true };
  const denied = { has: () => false };
  await execute("invite", { channel, memberPermissions: denied, appPermissions: allowed });
  await execute("invite", { channel, memberPermissions: allowed, appPermissions: denied });
  assert.equal(options, undefined);
  const result = await execute("invite", { channel, memberPermissions: allowed, appPermissions: allowed,
    deferReply: async function (args) {
      assert.equal(args.flags, MessageFlags.Ephemeral);
      this.deferred = true;
    } });
  assert.match(body(result), /invite-url/);
  assert.equal(options.maxAge, 86400);
  assert.equal(options.maxUses, 3);
});
test("invite stats sum uses per creator and skip unknown creators", () => {
  assert.deepEqual([...summarize([{ inviterId: "x", uses: 2 }, { inviterId: "x", uses: 5 }, { uses: 3 }])], [["x", 7]]);
});
test("suggestion setup rejects users without Manage Server before DB access", async () => {
  const result = await execute("suggest", { options: { getSubcommand: () => "setup" }, memberPermissions: { has: () => false } });
  assert.match(result, /Manage Server/);
});
test("custom emoji preserve animation and deduplicate", async () => {
  const result = await execute("semoji", { options: { getString: () => "<a:one:123456789012345678>".repeat(2) } });
  assert.equal(body(result).match(/\.gif/g).length, 1);
});
test("prayer formats six local times", async () => {
  const result = await execute("prayer", { options: { getString: () => "Tetouan" } });
  assert.equal(body(result).match(/\d\d:\d\d/g).length, 6);
});
test("PNG circle masks corners and invert changes pixels", async () => {
  const canvas = createCanvas(512, 512);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ff0000";
  ctx.fillRect(0, 0, 512, 512);
  const circle = await loadImage(await render(canvas, "circle"));
  const inverted = await loadImage(await render(canvas, "invert"));
  ctx.clearRect(0, 0, 512, 512);
  ctx.drawImage(circle, 0, 0);
  assert.equal(ctx.getImageData(0, 0, 1, 1).data[3], 0);
  assert.equal(ctx.getImageData(256, 256, 1, 1).data[3], 255);
  ctx.drawImage(inverted, 0, 0);
  assert.deepEqual([...ctx.getImageData(256, 256, 1, 1).data], [0, 255, 255, 255]);
});
test("AFK clears on a guild message without Message Content access", async t => {
  const afk = require("../src/models/Afk");
  t.mock.method(afk, "deleteOne", async () => ({ deletedCount: 1 }));
  client.afk.set("g:42", { reason: "Away" });
  let result;
  await messages.execute({ author: { id: "42" }, guild: { id: "g" }, content: "",
    mentions: { users: new Map() }, reply: async data => { result = data; } }, client);
  assert.match(result.content, /Welcome back/);
  assert.equal(client.afk.has("g:42"), false);
});
test("suggestions are guild-scoped and cannot ping roles", async t => {
  const model = require("mongoose").model("SuggestionChannel");
  t.mock.method(model, "findById", id => {
    assert.equal(id, "guild");
    return { lean: async () => ({ channel: "channel" }) };
  });
  const votes = [];
  const channel = { permissionsFor: () => ({ has: () => true }), send: async payload => {
    assert.deepEqual(payload.allowedMentions.parse, []);
    return { url: "post-url", react: async emoji => votes.push(emoji) };
  }};
  const result = await execute("suggest", {
    guild: { id: "guild", members: { me: {} }, channels: { cache: new Map([["channel", channel]]) } },
    options: { getSubcommand: () => "post", getString: () => "@everyone improve this" },
  });
  assert.match(result, /post-url/);
  assert.deepEqual(votes, ["👍", "👎"]);
});
test("help selection refreshes the private menu and formats subcommand links", async () => {
  let result;
  const i = interactionMock({
    guild: {},
    memberPermissions: { has: () => false },
    values: ["Community"],
    message: { id: "help-message" },
    editReply: async data => {
      result = data;
      return data;
    },
  });
  await client.selectMenus.get("vex:help")(i, { ...client, commandIds: new Map([["suggest", "123"]]) });
  assert.match(body(result), /<\/suggest post:123>/);
  assert.doesNotMatch(body(result), /setup|top-invites/);
  assert.equal(result.files, undefined);
  assert.equal(result.flags, MessageFlags.IsComponentsV2);
});
test("help serializes artwork and menu through discord.js", async () => {
  const { Client, MessagePayload } = require("discord.js");
  const discord = new Client({ intents: [] });
  try {
    const result = await execute("help");
    const payload = MessagePayload.create({ client: discord }, result).resolveBody();
    await payload.resolveFiles();
    assert.equal(payload.body.components[0].type, 17);
    assert.equal(payload.body.components[0].components[1].components[0].custom_id, "vex:help");
    assert.equal(payload.files.length, 1);
    assert.equal((await loadImage(payload.files[0].data)).width, 1080);
  } finally { await discord.destroy(); }
});
test("latency button gets fresh data and changes accent", async () => {
  let result;
  await client.buttons.get("vex:ping")(interactionMock({
    editReply: async data => {
      result = data;
      return data;
    },
  }), { ws: { ping: 340 } });
  assert.match(body(result), /340 ms/);
  assert.equal(result.components[0].accent_color, 0xffbd69);
});
test("server breakdown is private and respects channel visibility", async () => {
  const channel = visible => ({ type: 0, isThread: () => false, permissionsFor: () => ({ has: () => visible }) });
  const guild = { channels: { cache: [channel(true), channel(false)] } };
  let result;
  await client.buttons.get("vex:channels")(interactionMock({
    guild,
    editReply: async data => {
      result = data;
      return data;
    },
  }));
  assert.match(body(result), /\*\*1\*\*  Text/);
  assert.ok(result.flags & MessageFlags.Ephemeral);
});
test("server report works without an icon or attachment permission", async () => {
  const result = await execute("server", { guild: {
    iconURL: () => null, bannerURL: () => null, memberCount: 54, name: "Studio",
    ownerId: "123", id: "456", createdAt: new Date(), roles: { cache: new Map([["everyone", {}]]) },
    emojis: { cache: new Map() },
  } });
  assert.match(body(result), /54 members/);
  assert.equal(result.files, undefined);
});
test("user card omits absent banner and unavailable guild dates", async () => {
  const user = { id: "123", createdAt: new Date(), username: "sample", bannerURL: () => null,
    displayAvatarURL: () => "https://cdn.discordapp.com/embed/avatars/0.png" };
  const result = await client.slashCommands.get("user").execute(interactionMock({
    user, options: { getUser: () => null },
  }), { users: { fetch: async () => user } });
  assert.doesNotMatch(JSON.stringify(result), /Banner|Joined this server/);
  assert.doesNotMatch(JSON.stringify(result), /HypeSquad|Discord Staff|Active Developer|Early Supporter/);
  assert.match(body(result), /Account created/);
});
test("community help links subcommands and limits the owner menu",async()=>{
  let out;
  const i=interactionMock({guild:{ownerId:"admin"},user:{id:"viewer"},values:["Roles"],memberPermissions:{has:()=>true},
    message:{id:"help-roles"}, editReply: async data => { out = data; return data; }});
  await client.selectMenus.get("vex:help")(i,{...client,commandIds:new Map([["role","123"]])});
  assert.match(body(out),/<\/role give:123>/);
  assert.doesNotMatch(JSON.stringify(out),/"label":"Owner"/);
  assert.match(body(out),/myrole color/);
});
