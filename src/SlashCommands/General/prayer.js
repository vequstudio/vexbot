const { SlashCommandBuilder, time } = require("discord.js");
const { Coordinates, CalculationMethod, PrayerTimes } = require("adhan");
const { panel, text, rule } = require("../../ui/panels");
const { safeReply } = require("../../utils/interactionResponse");

const cities = {
  Tetouan: [35.57, -5.37, "Africa/Casablanca"],
  Nador: [35.17, -2.93, "Africa/Casablanca"],
  Zaio: [34.94, -2.73, "Africa/Casablanca"],
  Tangier: [35.76, -5.83, "Africa/Casablanca"],
  Oujda: [34.68, -1.91, "Africa/Casablanca"],
  Casablanca: [33.57, -7.59, "Africa/Casablanca"],
  Rabat: [34.02, -6.84, "Africa/Casablanca"],
  Marrakech: [31.63, -8, "Africa/Casablanca"],
  Fez: [34.03, -5, "Africa/Casablanca"],
  Riyadh: [24.71, 46.68, "Asia/Riyadh", "UmmAlQura"],
  Mecca: [21.42, 39.83, "Asia/Riyadh", "UmmAlQura"],
  Cairo: [30.04, 31.24, "Africa/Cairo", "Egyptian"],
};

module.exports = {
  data: new SlashCommandBuilder().setName("prayer").setDescription("Estimate today's prayer times in a selected city")
    .addStringOption(o => o.setName("city").setDescription("City for local prayer times").setRequired(true)
      .addChoices(...Object.keys(cities).map(value => ({ name: value, value })))),
  async execute(i) {
    const city = i.options.getString("city", true);
    const [lat, lon, timeZone, method = "MuslimWorldLeague"] = cities[city];
    const now = new Date();
    const day = new Intl.DateTimeFormat("en-GB", { timeZone }).format(now);
    const [d, m, y] = day.split("/").map(Number);
    const times = new PrayerTimes(new Coordinates(lat, lon), new Date(y, m - 1, d), CalculationMethod[method]());
    const clock = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" });
    const prayers = ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"];
    const next = prayers.find(name => name !== "Sunrise" && times[name.toLowerCase()] > now);
    const upcoming = next ? times[next.toLowerCase()] :
      new PrayerTimes(new Coordinates(lat, lon), new Date(y, m - 1, d + 1), CalculationMethod[method]()).fajr;
    const schedule = prayers.map(name => {
      const line = `\`${clock.format(times[name.toLowerCase()])}\`   ${name}`;
      return name === next ? `**${line}**  ·  Next` : line;
    });
    return safeReply(i, panel([
      text(`-# ${city}  ·  ${day}  ·  Local time\n## ${next ?? "Fajr"} ${time(upcoming, "R")}`),
      rule(), text(schedule.join("\n")),
      text(`-# Estimates · ${method} · Check your local timetable.`),
    ], { privateReply: true }));
  },
};
