![VexBot by VEQU Labs](docs/images/vexbot.webp)

# VexBot

VexBot is a self-hosted Discord bot by [VEQU Labs](https://vequstudio.com/labs). Moderators can review a member’s history before acting, community managers can run giveaways that survive a restart, and members can track their progress in text and voice channels. Everything runs inside Discord through slash commands, forms, buttons and menus.

**82 slash commands** · **136 actions including subcommands** · **JavaScript** · **discord.js v14** · **MongoDB**

[Quick start](#quick-start) · [All commands](docs/commands.md) · [Server guide](docs/server-guide.md) · [Contributing](#contributing)

## What can I do with VexBot?

| Area | What it does | Try it |
| --- | --- | --- |
| Moderation | Record warnings, review cases, time out members and preview message cleanup. | `/warnings` · `/timeout` · `/clear` |
| Roles and colors | Assign roles, share a personal color and offer a numbered server palette. | `/role give` · `/myrole color` · `/colors` |
| Chat and voice | Lock a text channel or restrict a member’s access to a voice room. Restore the previous setting afterward. | `/chat lock` · `/chat unlock` · `/voice deny` |
| Private groups | Create a role, category, text channel and voice room together. Group owners can manage membership. | `/group create` · `/group add` |
| Giveaways | Collect entries with buttons, draw winners on a schedule and reroll from remaining entrants. | `/giveaway start` · `/giveaway reroll` |
| Levels and profiles | Track text and voice XP separately and compare scores on a server leaderboard. | `/rank` · `/profile` · `/top` |
| Virtual credits | Claim a daily reward, check a private balance and confirm transfers within one server. | `/daily` · `/credits` · `/send` |
| Applications and feedback | Collect staff applications privately, review decisions and read member ratings. | `/apply` · `/applications list` · `/feedrate` |
| Access reviews | Inspect elevated roles and bot permissions. Server owners can export a permissions snapshot. | `/security scan` · `/security backup` |
| Everyday tools | Set an AFK notice, preview avatars, share suggestions and check invite activity. | `/afk` · `/avatar` · `/suggest post` |

Open **`/help`** in Discord to browse categories and jump to a command. The menu filters commands by permissions. The [full reference](docs/commands.md) includes arguments for every action.

### A member’s view

Run `/rank` to see your overall position and progress toward the next text and voice levels. The bot renders this card locally with Canvas. The example uses sample data.

<img src="docs/images/rank.webp" width="600" alt="Nova is seventh overall with 1,945 XP, text level 3 and voice level 2.">

### A moderator’s workflow

1. Run `/warnings user:@Nova` to check active warnings.
2. Use `/warn user:@Nova reason:Repeated spam` to record a case. VexBot attempts to notify the member by DM.
3. If the warning was a mistake, use `/unwarn` with the member and case ID. The case history keeps the reversal.

Moderation replies are private. Actions such as bans, kicks and message cleanup require confirmation from the requester within 30 seconds.

## Quick start

You need **Node.js 20.19 or newer**, npm, MongoDB, a Discord bot application and a server where you can install it. The project has been tested locally on Node.js 24.

### 1. Prepare a test server

Create a bot in the [Discord Developer Portal](https://discord.com/developers/applications). Install it in your test server with the `bot` and `applications.commands` scopes. Start with View Channels, Send Messages and Attach Files. Grant additional permissions only for the features you use.

For role or moderation actions, place VexBot’s highest role above the roles and members it needs to manage.

### 2. Install dependencies

```bash
git clone https://github.com/vequstudio/vexbot.git
cd vexbot
npm ci
cp .env.example .env
```

### 3. Configure your local environment

Edit `.env` in the project root. Replace the placeholders with your own values. Keep bot tokens and database credentials out of Git, screenshots and issue reports.

```dotenv
TOKEN=your_discord_bot_token
GUILD_ID=your_test_server_id
MONGO_URL=mongodb://127.0.0.1:27017/vexbot
```

> [!IMPORTANT]
> On startup, VexBot replaces the application's command list for the server in `GUILD_ID`. Leaving it blank replaces the global command list. Use a separate development application to isolate message and voice events too.

The local MongoDB example works for basic setup. **`/send` requires a replica set or a transaction-capable cluster** so the debit, credit and receipt commit together.

<details>
<summary>Optional environment variables and privileged intents</summary>

| Variable | When to use it |
| --- | --- |
| `CLIENT_ID` | Override the application ID. The bot user ID is the default. |
| `BOT_OWNER_ID` | Allow the specified bot operator to change global activity with `/owner status` in a server they own. |
| `MOD_MEMBERS=true` | Enable Server Members Intent for complete member lists, role batches and bot enumeration. |
| `MOD_PRESENCES=true` | Enable Presence Intent alongside Server Members for offline bot review. Invisible accounts may appear offline. |
| `MOD_CONTENT=true` | Enable Message Content Intent for ticket exports and short deleted-message excerpts. Inform your community before enabling it. |

Enable each corresponding privileged intent in the Developer Portal before setting its flag. Restart VexBot after changing the environment.

</details>

### 4. Test and start

```bash
npm test
npm start
```

The tests use mocks and local image rendering. They do not log into Discord or connect to a live database. After startup, check the registration message in your terminal, then run `/ping`, `/help` and `/rank` in the test server.

## Hosting and privacy

- Run one bot process. It checks pending giveaways every 30 seconds and tracks voice participation at one-minute intervals.
- MongoDB stores server-specific records including moderation history, XP, balances, feedback and giveaway entries. Restrict database access and decide how long to retain those records.
- Staff application answers are removed on review. Application records have a 30-day expiry. By default, `/snipe` keeps only the author and time of the latest cached deletion per channel in memory for ten minutes.
- Security commands provide reports and recommendations. Automatic enforcement and a web dashboard are outside this release.

Read the [server guide](docs/server-guide.md) before enabling restrictions, closing tickets or running member batches. It covers required permissions, storage and recovery after interrupted actions.

## Contributing

Use a feature branch and test with a dedicated bot. Keep changes focused, add a regression test for behavior changes and run `npm test`. In your pull request, include the command you tested, the permissions you used and what you observed.

| Code | Where to start |
| --- | --- |
| Slash command registration | [Command loader](src/functions/slashHandler.js) and [command modules](src/SlashCommands/) |
| Buttons, forms and menus | [Interaction handler](src/events/client/interactionCreate.js) |
| Moderation and case history | [Moderation](src/moderation/) |
| Roles, groups and giveaways | [Community](src/community/) |
| XP, credits and applications | [Member features](src/members/) |
| Panels and profile art | [UI helpers](src/ui/) and [profile rendering](src/profile/) |

If you add or rename a command, update the [command reference](docs/commands.md) and check its category in `/help`.

## License

See [LICENSE](LICENSE) for the license text. Copyright © 2026 VEQU Labs.
