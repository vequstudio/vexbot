# VexBot command reference

[Quick start](../README.md#quick-start) · [Server guide](server-guide.md)

Choose a command in Discord and fill in its named options. Angle brackets mark required options and square brackets mark optional ones. Run `/help` for shortcuts available to your account.

[General utilities](#general-utilities) · [Member tools](#member-tools) · [Moderation](#moderation) · [Community](#community)

## General utilities

| Command | What it does |
| --- | --- |
| `/afk [reason]` | Set your AFK status with a reason |
| `/avatar [user]` | Display a user's profile card |
| `/banner [user]` | Show a user's profile banner |
| `/circle [user]` | Crop a Discord avatar to a transparent circle |
| `/edit-image <effect> [user]` | Apply a filter to a Discord avatar |
| `/help` | Browse commands by category |
| `/invite` | Get a private invite valid for 24 hours and 3 uses |
| `/invites [user]` | Count uses of a member's active invite links |
| `/ping` | Check Discord gateway latency |
| `/prayer <city>` | Estimate today's prayer times in a selected city |
| `/semoji <emoji>` | Get image links for up to 10 custom emoji |
| `/server` | Explore this server and its channels |
| `/suggest post <text>` | Send a public suggestion with voting |
| `/suggest setup [channel]` | Select a channel or leave blank to disable (Manage Server) |
| `/top-invites` | Rank inviters by uses of active links |
| `/user [user]` | Show account and membership details |

## Member tools

| Command | What it does |
| --- | --- |
| `/applications list` | Show the ten oldest pending applications |
| `/applications view <user>` | View a pending application |
| `/applications accept <user>` | Accept a pending application |
| `/applications decline <user>` | Decline a pending application |
| `/apply` | Apply to the staff team |
| `/color <number>` | Choose a numbered color or remove yours with 0 |
| `/colors` | Browse the server color palette |
| `/credits` | See your private server balance |
| `/daily` | Collect your daily server credits |
| `/feedrate [page]` | Review member feedback and average score |
| `/id [user]` | Show a member’s server rank card |
| `/mcolors create <number> <hex>` | Create a new cosmetic role |
| `/mcolors retire <number>` | Stop new assignments without deleting the role |
| `/profile [user]` | Show a server profile and membership details |
| `/rank [user]` | Show text and voice progress |
| `/rate <stars> [comment]` | Rate the server privately for server managers |
| `/send <user> <amount>` | Confirm a transfer of virtual credits to a member |
| `/top [type] [page]` | Browse this server’s XP leaderboard |
| `/vex` | See VexBot information and project links |

## Moderation

| Command | What it does |
| --- | --- |
| `/addstickers <image> <name> <emoji>` | Upload a PNG sticker |
| `/adminlist [page]` | List human administrators |
| `/aemoji <image> <name>` | Upload a custom emoji |
| `/allbans [after]` | Browse banned accounts by ID, 10 at a time |
| `/ban <user> [reason]` | Ban a current server member |
| `/blacklist <user> <reason>` | Restrict a member to the configured chat |
| `/blocked [page]` | List current VexBot blacklist entries |
| `/blockpic <user> <reason> [role]` | Restrict uploads and link embeds |
| `/clear <count> [reason]` | Review and remove recent unpinned messages |
| `/close` | Archive and lock a private ticket thread |
| `/delete <ticket>` | Export recent messages and delete a closed private ticket |
| `/dinfractions <user> <change> <reason>` | Adjust the manual infraction count by one |
| `/feel <channel> [message]` | Configure a support channel and publish its welcome panel |
| `/infractions <user>` | Summarize recorded actions for a user |
| `/kick <user> [reason]` | Remove a member from this server |
| `/kickofflinebots` | Owner review of offline bots, up to five per batch |
| `/lastvoice` | Show up to ten members currently in voice |
| `/move <user> <channel> [reason]` | Move one member to another voice channel |
| `/moveme <user> [reason]` | Move a member into your voice channel |
| `/mute <user> [reason]` | Apply a one-minute timeout |
| `/mymute` | Check your own timeout |
| `/myprison` | Check your isolation status |
| `/myvmute` | Check your own voice mute |
| `/prison <user> <reason> [role]` | Assign the dedicated isolation role |
| `/records <user>` | Review recent VexBot cases for a user |
| `/remove-blacklist <user> <reason>` | Release a chat restriction |
| `/removeblockpic <user> <reason>` | Restore uploads and embeds |
| `/rooms [page]` | See administrators in voice and out of voice |
| `/setnick <user> [nickname] [reason]` | Change or reset a member's nickname |
| `/setupblacklistchat <channel> <role>` | Configure a dedicated chat and blacklist role |
| `/snipe` | Review the last cached deletion here within ten minutes |
| `/stats [user]` | Count recorded actions by a moderator |
| `/timeout <user> <minutes> [reason]` | Restrict a member for a number of minutes |
| `/unban-all` | Owner review of bans, up to five per batch |
| `/unban <id> [reason]` | Lift a ban using a Discord user ID |
| `/unmute <user> [reason]` | Lift an active timeout |
| `/unprison <user> <reason>` | Release a member from isolation |
| `/untimeout <user> [reason]` | Lift an active timeout |
| `/unwarn <user> <case> [reason]` | Revoke a warning by case ID |
| `/vkick <user> [reason]` | Disconnect a member from voice |
| `/vmute <user> [reason]` | Server-mute a connected member |
| `/vunmute <user> [reason]` | Remove a server voice mute |
| `/warn <user> <reason>` | Record a warning and notify the member |
| `/warnings <user>` | Review active warnings for a user |

## Community

| Command | What it does |
| --- | --- |
| `/chat lock` | Stop @everyone from posting here |
| `/chat unlock` | Restore the previous send setting |
| `/chat hide` | Hide this channel from @everyone |
| `/chat unhide` | Restore the previous visibility |
| `/chat hide-member <user>` | Hide this room from one member |
| `/chat show-member <user>` | Restore a member’s prior visibility |
| `/chat block-files <user>` | Restrict file uploads in this room |
| `/chat allow-files <user>` | Restore a member’s upload permission |
| `/chat slowmode <seconds>` | Set seconds between posts, or zero to disable |
| `/chat embed <text>` | Publish a formatted announcement as yourself |
| `/giveaway start <prize> <minutes> [winners]` | Open a giveaway in this channel |
| `/giveaway list` | List open giveaways here |
| `/giveaway end <id>` | Draw winners now |
| `/giveaway reroll <id>` | Draw new winners from remaining entries |
| `/group create <name>` | Create a private role, category and rooms as server staff |
| `/group list` | See your groups |
| `/group panel <role>` | Inspect a group |
| `/group add <role> <user>` | Invite a group member |
| `/group remove <role> <user>` | Remove a group member |
| `/group transfer <role> <user>` | Transfer ownership to a member |
| `/group delete <role>` | Delete a registered private group as server owner |
| `/group archive <role>` | Stop managing a group and preserve its rooms |
| `/myrole show` | Inspect your personal role |
| `/myrole rename <name>` | Change the name |
| `/myrole color <color>` | Set a hex color |
| `/myrole share <user>` | Share your color with another member |
| `/myrole unshare <user>` | Stop sharing with a member |
| `/myrole delete` | Delete your personal role |
| `/owner say <text>` | Post an attributed owner message |
| `/owner guild` | Inspect server and bot access |
| `/owner uptime` | Check this bot session |
| `/owner status <status>` | Set presence for this bot instance as its operator |
| `/role create <name>` | Create an empty role |
| `/role rename <role> <name>` | Rename a role |
| `/role icon <role> <image>` | Upload a PNG role icon |
| `/role give <role> <user>` | Assign one role |
| `/role remove <role> <user>` | Remove one role |
| `/role members <role> [page]` | Browse members of a role |
| `/role voice <role> [page]` | Show visible voice activity for role members |
| `/role private <user> <name>` | Create a personal color role for a member |
| `/role here <role> <user>` | Toggle a dedicated Mention Everyone role |
| `/role live <role> <user>` | Toggle a dedicated Stream role |
| `/role nick <role> <user>` | Toggle a dedicated Manage Nicknames role |
| `/role pic <role> <user>` | Toggle a dedicated Attach Files role |
| `/role batch-add <role>` | Review up to ten cosmetic role additions |
| `/role batch-remove <role>` | Review up to ten cosmetic role removals |
| `/role revoke <user>` | Remove a personal color role |
| `/security advice` | Show recommendations based on current server settings |
| `/security backup` | Export a private access snapshot as owner |
| `/security scan` | Review elevated roles and server safeguards |
| `/security bots [page]` | Review installed bots |
| `/security permissions <user>` | Review a member’s elevated permissions |
| `/voice deny <channel> <user>` | Block a member from connecting |
| `/voice allow <channel> <user>` | Restore the previous connect setting |
| `/voice hide <channel> <user>` | Hide this voice channel from a member |
| `/voice unhide <channel> <user>` | Restore the previous visibility |
| `/voice list <channel> [page]` | List explicit member connection denies |
