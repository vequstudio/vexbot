const test = require("node:test");
const assert = require("node:assert/strict");
const { Collection, MessageFlags } = require("discord.js");
const Case = require("../src/models/ModCase");
const { specs } = require("../src/moderation/catalog");
const { hierarchy } = require("../src/moderation/guard");

function member(id, rank) {
  return { id, user: { id }, permissions: { has: () => true },
    roles: { highest: { rank, comparePositionTo(other) { return this.rank - other.rank; } } },
    kickable: true, bannable: true, moderatable: true, isCommunicationDisabled: () => false };
}
function setup(t) {
  const actor = member("staff", 5), bot = member("bot", 6), target = member("target", 2);
  const channel = { permissionsFor: m => m.permissions };
  const users = { staff: actor, bot, target };
  const replies = [];
  const i = {
    guild: { id: "g", name: "Studio", ownerId: "owner",
      channels: { cache: new Map([["c", channel]]) }, members: { fetch: async ({ user }) => users[user] } },
    id: "123", channelId: "c", client: { user: bot.user }, user: actor.user,
    options: { getString: key => key === "reason" ? "testing" : "456", getUser: () => target.user,
      getInteger: () => 5 },
    deferReply: async function (payload) {
      assert.equal(payload.flags, MessageFlags.Ephemeral);
      this.deferred = true;
    },
    editReply: async payload => {
      replies.push(JSON.stringify(payload));
      return { awaitMessageComponent: async ({ filter }) => {
        const click = {
          id: "click-123", customId: "mod:123", user: i.user, deferred: false, replied: false,
          deferUpdate: async function () { this.deferred = true; },
          editReply: async function () { this.replied = true; },
          update: async () => {},
        };
        assert.equal(filter({ ...click, user: target.user }), false);
        assert.equal(filter(click), true);
        return i.confirm?.(click) ?? click;
      }};
    },
  };
  const create = t.mock.method(Case, "create", async record => record);
  async function run(name) {
    await require("../src/SlashCommands/Moderation/" + name).execute(i);
    return replies.at(-1);
  }
  return { run, actor, bot, target, channel, create, i };
}

test("all moderation commands are guild-only with explicit defaults for staff", () => {
  assert.equal(Object.keys(specs).length, 44);
  for (const [name, [, perm]] of Object.entries(specs)) {
    const data = require("../src/SlashCommands/Moderation/" + name).data.toJSON();
    assert.deepEqual(data.contexts, [0]);
    assert.equal(data.name, name);
    if (perm) assert.equal(data.default_member_permissions, String(perm));
  }
});
test("self, owner, bot and equal roles are protected", () => {
  const actor = member("staff", 5), bot = member("bot", 6);
  for (const id of ["staff", "owner", "bot", "peer"]) {
    assert.throws(() => hierarchy({ ownerId: "owner" }, actor, bot, member(id, id === "peer" ? 5 : 1)));
  }
});
test("recheck role hierarchy after confirmation", async t => {
  const { run, target, create, i } = setup(t);
  target.ban = t.mock.fn();
  i.confirm = click => { target.roles.highest.rank = 8; return click; };
  assert.match(await run("ban"), /highest role/);
  assert.equal(target.ban.mock.callCount(), 0);
  assert.equal(create.mock.callCount(), 0);
});
test("cancel is a no-op", async t => {
  const { run, target, create, i } = setup(t);
  target.kick = t.mock.fn();
  i.confirm = click => ({ ...click, customId: "mod:123:cancel" });
  await run("kick");
  assert.equal(target.kick.mock.callCount(), 0);
  assert.equal(create.mock.callCount(), 0);
});
test("confirmed kick includes audit actor and case", async t => {
  const { run, target, create } = setup(t);
  target.kick = t.mock.fn();
  assert.match(await run("kick"), /Member kicked/);
  assert.match(target.kick.mock.calls[0].arguments[0], /staff.*123/);
  assert.equal(create.mock.calls[0].arguments[0].guildId, "g");
});
test("both sides need permissions", async t => {
  const { run, actor, bot, target } = setup(t);
  target.timeout = t.mock.fn();
  actor.permissions.has = () => false;
  assert.match(await run("timeout"), /lack permission/);
  actor.permissions.has = () => true;
  bot.permissions.has = () => false;
  assert.match(await run("timeout"), /VexBot lacks/);
  assert.equal(target.timeout.mock.callCount(), 0);
});
test("minutes convert correctly and mute never shortens an existing timeout", async t => {
  const { run, target } = setup(t);
  target.timeout = t.mock.fn();
  await run("timeout");
  assert.equal(target.timeout.mock.calls[0].arguments[0], 300000);
  target.isCommunicationDisabled = () => true;
  assert.match(await run("mute"), /already active/);
  await run("untimeout");
  assert.equal(target.timeout.mock.calls[1].arguments[0], null);
});
test("revocation matches guild, user, warning ID and active state", async t => {
  const { run, create } = setup(t);
  const update = t.mock.method(Case, "findOneAndUpdate", async () => null);
  assert.match(await run("unwarn"), /No matching/);
  assert.deepEqual(update.mock.calls[0].arguments[0], {
    guildId: "g", target: "target", _id: "456", action: "warn", revokedAt: null,
  });
  assert.equal(create.mock.callCount(), 0);
});
test("warning survives closed DMs", async t => {
  const { run, target, create } = setup(t);
  target.send = async () => { throw Error(); };
  assert.match(await run("warn"), /Could not deliver/);
  assert.equal(create.mock.callCount(), 1);
});
test("clear excludes pinned, old, newly posted and newly pinned messages", async t => {
  const { run, channel } = setup(t);
  const msg = (id, pinned = false, createdTimestamp = Date.now()) => [id, { id, pinned, createdTimestamp, bulkDeletable: true }];
  const pages = [
    [msg("a"), msg("b"), msg("c", true), msg("d", false, 1)],
    [msg("new"), msg("a"), msg("b", true), msg("c"), msg("d")],
  ];
  channel.messages = { fetch: async () => new Collection(pages.shift()) };
  channel.bulkDelete = t.mock.fn(async () => ({ size: 1 }));
  assert.match(await run("clear"), /Deleted 1/);
  assert.deepEqual(channel.bulkDelete.mock.calls[0].arguments[0], ["a"]);
});
test("voice move respects restricted destinations", async t => {
  const { run, target, i, channel } = setup(t);
  target.voice = { channel, setChannel: t.mock.fn() };
  i.options.getChannel = () => ({ id: "private", guildId: "g", permissionsFor: () => ({ has: () => false }) });
  assert.match(await run("move"), /destination/);
  assert.equal(target.voice.setChannel.mock.callCount(), 0);
});

const State = require("../src/models/ModState");
const { PermissionsBitField: Bits, PermissionFlagsBits:P, ChannelType } = require("discord.js");
const { validateRole } = require("../src/moderation/restrictions");
test("restriction roles reject privilege grants, missing denies and overrides", () => {
  const role = { id:"r",editable:true,permissions:new Bits() };
  const overwrites = new Collection();
  const c = {id:"text",isThread:()=>false,permissionOverwrites:{cache:overwrites},permissionsFor:()=>new Bits(P.ViewChannel)};
  const g = {id:"g",channels:{cache:new Collection([[c.id,c]])}};
  const target = {id:"u",roles:{cache:new Map()}};
  const apply = () => validateRole(g,role,"prison",null,target);
  assert.throws(apply,/denies/);
  overwrites.set("r",{id:"r",deny:new Bits(P.ViewChannel),allow:new Bits()});
  apply();
  overwrites.set("u",{id:"u",allow:new Bits(P.ViewChannel)});
  assert.throws(apply,/conflicting/);
  overwrites.get("r").allow.add(P.ManageChannels);
  assert.throws(apply,/never grant/);
});
test("release removes only the recorded role and closes the entry", async t => {
  const {run,target} = setup(t);
  target.roles.cache = new Map([["r",{}],["other",{}]]);
  target.roles.remove = t.mock.fn(async()=>{});
  const claim = t.mock.method(State,"findOneAndUpdate",async()=>({role:"r"}));
  const finish = t.mock.method(State,"deleteOne",async()=>{});
  assert.match(await run("unprison"),/prison removed/);
  assert.deepEqual(claim.mock.calls[0].arguments[0],{_id:"g:prison:target",status:"active"});
  assert.equal(target.roles.remove.mock.calls[0].arguments[0],"r");
  assert.equal(finish.mock.callCount(),1);
});
test("snipe is channel and guild scoped, metadata by default, expires", t => {
  const deletion = require("../src/moderation/deletions");
  const previous = process.env.MOD_CONTENT;
  delete process.env.MOD_CONTENT;
  t.after(()=>{if (previous !== undefined) process.env.MOD_CONTENT = previous;});
  deletion.execute({guildId:"g",channelId:"a",author:{id:"u"},content:"private"});
  assert.equal(deletion.read("g","a").body,null);
  assert.equal(deletion.read("g","b"),null);
  assert.equal(deletion.read("h","a"),null);
  const now = Date.now();
  t.mock.method(Date,"now",()=>now+600001);
  assert.equal(deletion.read("g","a"),null);
});
test("owner batches reject other staff before fetching bans", async t => {
  const {run} = setup(t);
  assert.match(await run("unban-all"),/Only the server owner/);
});
test("batch cancellation changes no bans", async t => {
  const {run,i} = setup(t);
  i.guild.ownerId = "staff";
  i.guild.bans = {fetch:async()=>new Collection([["1",{user:{id:"1",username:"a"}}]]),remove:t.mock.fn()};
  i.confirm = click=>({...click,customId:"mod:123:cancel"});
  await run("unban-all");
  assert.equal(i.guild.bans.remove.mock.callCount(),0);
});
test("ordinary channels cannot be deleted",async t=>{
  const {run,i,channel} = setup(t);
  i.options.getString = ()=>"12345678901234567";
  i.guild.channels.fetch = async()=>({...channel,type:ChannelType.GuildText});
  assert.match(await run("delete"),/private ticket/);
});
test("ticket export remains on the confirmation and cancellation preserves ticket",async t=>{
  const {run,i,channel} = setup(t);
  const old = process.env.MOD_CONTENT;
  process.env.MOD_CONTENT = "true";
  t.after(()=>{if(old===undefined) delete process.env.MOD_CONTENT; else process.env.MOD_CONTENT=old;});
  i.options.getString = ()=>"12345678901234567";
  const thread = {...channel,type:ChannelType.PrivateThread,name:"ticket-a",parentId:"c",locked:true,archived:true,
    messages:{fetch:async()=>new Collection()},delete:t.mock.fn()};
  i.guild.channels.fetch = async()=>thread;
  t.mock.method(State,"exists",async()=>true);
  i.confirm = click=>({...click,customId:"mod:123:cancel"});
  assert.match(await run("delete"),/attachment:\/\/ticket-12345678901234567.json/);
  assert.equal(thread.delete.mock.callCount(),0);
});
