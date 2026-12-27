const { MessageFlags, ButtonStyle, ComponentType: C } = require("discord.js");

const text = content => ({ type: C.TextDisplay, content });
const rule = () => ({ type: C.Separator, divider: true, spacing: 1 });
const row = (...components) => ({ type: C.ActionRow, components });
const link = (label, url) => ({ type: C.Button, style: ButtonStyle.Link, label, url });
const button = (label, custom_id) => ({ type: C.Button, style: ButtonStyle.Secondary, label, custom_id });
const media = (url, description) => ({ type: C.MediaGallery, items: [{ media: { url }, description }] });
function heading(content, url, description) {
  if (!url) return text(content);
  return { type: C.Section, components: [text(content)],
    accessory: { type: C.Thumbnail, media: { url }, description } };
}
function panel(items, { privateReply = false, accent = 0x60dfa1 } = {}) {
  return {
    flags: MessageFlags.IsComponentsV2 | (privateReply ? MessageFlags.Ephemeral : 0),
    allowedMentions: { parse: [], repliedUser: false },
    components: [{ type: C.Container, accent_color: accent, components: items.filter(Boolean) }],
  };
}

module.exports = { text, rule, row, link, button, media, heading, panel };
