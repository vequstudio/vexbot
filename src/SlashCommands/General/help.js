const {categories: community,specs} = require("../../community/catalog");
const { groups } = require("../../moderation/catalog");
const { SlashCommandBuilder, ComponentType, PermissionFlagsBits, MessageFlags } = require("discord.js");
const { panel, text, rule, row, media } = require("../../ui/panels");
const { withHero, getCommandBanner } = require("../../ui/hero");
const { safeDeferReply, safeDeferUpdate, safeEditReply } = require("../../utils/interactionResponse");

const categories = [
  ["Essentials", ["ping", "afk", "prayer", "help"]],
  ["Profiles & images", ["user", "avatar", "banner", "circle", "edit-image", "semoji"]],
  ["Community", ["server", "suggest", "invite", "invites", "top-invites"]],
  ...Object.entries(groups).map(([title, commands]) => [title, Object.keys(commands)]),
  ...Object.entries(require("../../members/catalog").groups),
  ...Object.entries(community),
];

const helpSelections = new Map();

function nextHelpSelection(messageId) {
  const generation = (helpSelections.get(messageId) || 0) + 1;
  helpSelections.set(messageId, generation);
  return generation;
}

function isLatestHelpSelection(messageId, generation) {
  return helpSelections.get(messageId) === generation;
}

function menu(i, client, selected, initial) {
  const groups = categories.map(([label, names]) => ({
    label,
    entries: names.flatMap(name => {
      const cmd = client.slashCommandsData.find(c => c.name === name);
      if (!cmd || (!i.guild && cmd.contexts && !cmd.contexts.includes(1))) return [];
      if (cmd.default_member_permissions && !i.memberPermissions?.has(BigInt(cmd.default_member_permissions))) return [];
      const id = client.commandIds?.get(name);
      if (name === "owner" && i.guild?.ownerId !== i.user.id) return [];
      const lines = specs[name] || ["applications","mcolors"].includes(name) ? cmd.options
        .filter(o => name !== "group" || o.name !== "create" ||
          i.memberPermissions?.has([PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageRoles]))
        .filter(o => i.guild?.ownerId === i.user.id || !["group delete","security backup","role batch-add","role batch-remove"].includes(name+" "+o.name))
        .filter(o => name !== "owner" || o.name !== "status" || i.user.id === process.env.BOT_OWNER_ID)
        .map(o => [name + " " + o.name, o.description]) : name === "suggest"
        ? cmd.options.filter(o => o.name !== "setup" || i.memberPermissions?.has(PermissionFlagsBits.ManageGuild))
          .map(o => [name + " " + o.name, o.description])
        : [[name, cmd.description]];
      return lines.map(([path, description]) => {
        const ref = id ? `</${path}:${id}>` : `**/${path}**`;
        return `${ref}\n-# ${description}`;
      });
    }),
  })).filter(g => g.entries.length);

  const active = groups.find(g => g.label === selected) ?? groups[0];
  const selector = {
    type: ComponentType.StringSelect, custom_id: "vex:help", placeholder: "Browse commands",
    options: groups.map(g => ({ label: g.label, value: g.label, default: g === active })),
  };
  const payload = panel([
    row(selector), rule(), text(active.entries.join("\n\n")),
  ], { privateReply: initial });
  if (!initial && i.message?.attachments?.some((attachment) => attachment.name === "vexbot.png")) {
    payload.components[0].components.unshift(media("attachment://vexbot.png", "VexBot commands"));
    return payload;
  }
  return withHero(i, payload, "Commands", "VexBot  /  VEQU Labs", { reuseAttachment: !initial });
}

module.exports = {
  data: new SlashCommandBuilder().setName("help").setDescription("Browse commands by category"),
  async execute(i, client) {
    getCommandBanner();
    await safeDeferReply(i, { flags: MessageFlags.Ephemeral });
    return safeEditReply(i, menu(i, client, null, true));
  },
  selectMenus: {
    "vex:help": async (i, client) => {
      const messageId = i.message?.id || i.id;
      const generation = nextHelpSelection(messageId);
      await safeDeferUpdate(i);
      const payload = menu(i, client, i.values[0], false);
      if (!isLatestHelpSelection(messageId, generation)) return;
      await safeEditReply(i, payload);
      return payload;
    },
  },
};
