const { SlashCommandBuilder, escapeMarkdown, time } = require("discord.js");
const { fetchProfileData } = require("../../profile/fetchProfile");
const { panel, media, heading, row, rule, text, link } = require("../../ui/panels");
const { safeDeferReply, safeEditReply } = require("../../utils/interactionResponse");

module.exports = {
  data: new SlashCommandBuilder().setName("user").setDescription("Show account and membership details")
    .addUserOption(o => o.setName("user").setDescription("Defaults to your account")),
  async execute(i, client) {
    await safeDeferReply(i);
    const target = i.options.getUser("user") ?? i.user;
    const p = await fetchProfileData(client, { userId: target.id, guild: i.guild });
    const dates = [["Account created", p.createdAt], ["Joined this server", p.joinedAt],
      ["Boosting here since", p.serverBoost?.since]].filter(([, date]) => date);
    const actions = [link("Open profile", p.profileUrl), link("Avatar", p.fullAvatarUrl)];
    if (p.fullBannerUrl) actions.push(link("Banner", p.fullBannerUrl));
    return safeEditReply(i, panel([
      p.bannerUrl && media(p.bannerUrl, "Profile banner"),
      heading(`## ${escapeMarkdown(p.displayName)}\n@${escapeMarkdown(p.username)}${p.bot ? "  ·  App" : ""}\n-# ID  ${p.id}`, p.avatarUrl, "Profile photo"),
      rule(),
      text(dates.map(([label, date]) => `**${label}**\n${time(date, "D")}  ·  ${time(date, "R")}`).join("\n\n")),
      row(...actions),
    ]));
  },
};
