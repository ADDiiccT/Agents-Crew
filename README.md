<p align="center">
  <img src="docs/images/hero.svg" width="100%" alt="Agent Crew: a parade of pixel Claude critters dressed as an explorer, wizard, knight, astronaut, engineer, barista, musician and a golden legend" />
</p>

<p align="center">
  <b>Watch your Claude Code agents work, as a crew of pixel critters you dress, level up and collect.</b><br />
  Live cards for every agent and subagent, with XP, levels, rare loot and a game-style dressing room.
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#whats-new">What's new</a> ·
  <a href="#what-you-get">What you get</a> ·
  <a href="#the-dressing-room">Dressing room</a> ·
  <a href="#xp-levels-and-loot">XP and loot</a> ·
  <a href="#fair-play">Fair play</a>
</p>

<!-- SCREENSHOTS
<p align="center">
  <img src="docs/screenshots/crew-pane.png" width="720" alt="The Crew pane with three agents working" />
</p>

| Dressing room | Goals | Compact view |
| --- | --- | --- |
| <img src="docs/screenshots/dressing-room.png" alt="The dressing room" /> | <img src="docs/screenshots/goals.png" alt="The Goals screen" /> | <img src="docs/screenshots/compact.png" alt="The compact view" /> |
-->

---

## Install

You need **Claude Code 2.1.275 or later** (the desktop app or the terminal).

**1. Add the plugin.** In Claude Code, type:

```
/plugin install agent-crew --marketplace ADDiiccT/Agents-Crew
```

**2. Open the crew.** Type `/crew`. That's it. Start any task that uses subagents and the cards appear.

<details>
<summary><b>Other ways to install</b></summary>

**In two steps** (older Claude Code versions):

```
/plugin marketplace add ADDiiccT/Agents-Crew
/plugin install agent-crew@agents-crew
```

**From a local copy:**

```bash
git clone https://github.com/ADDiiccT/Agents-Crew.git
claude --plugin-dir ./Agents-Crew
```

**Updating:** `/plugin marketplace update agents-crew`, then restart Claude Code.

**Removing:** `/plugin uninstall agent-crew`. Your progress stays saved in case you come back (see [Your data](#your-data) to delete it).

</details>

## What's new

**0.5.2**
- 💾 **Save button in the dressing room.** Outfit changes (items, dice, Undo, Reset, presets, share codes, mix-ins) are now a draft: the room's preview shows them, your agents keep their saved look until you press **SAVE**. **Discard** drops them. Pressing **Done** with unsaved changes asks whether to save, discard or keep editing. Role settings (label, names, color, cost alert, variety) still save straight away.
- 🧥 **A calmer dressing room that never scrolls.** Your character on the left with its poses, Dice, Undo, Reset and the SAVE box; the slot tabs and a grid of items on the right. Fewer borders and badges, more room to breathe, one accent color.
- 📄 **Pages instead of a scrollbar.** The item grid shows as many tiles as the pane holds, with ◀ 1 / 3 ▶ to turn the page. A slot opens on the page with the item you're wearing. If the pane is too small for the room, it says so (make it a bit wider or taller) instead of cutting things off, and still offers a way on: **← Back**, **Done**, or Save / Discard / Keep editing.
- 🗂️ **Goals, Presets and Role are their own screens**, opened from the header and closed with **← Back**. The header also has the role menu (● marks roles with unsaved changes) and **Done**.
- 🏅 **Items sorted by tier:** Common, Rare, Epic, then Legendary, with locked items mixed in where they belong. A theme menu filters the grid.
- 🏆 **A cooler Goals screen**, styled like a game's progress page: a crew-level emblem with an XP ring and your rank, showcase cards for the next unlocks (item art lit in its tier's color, with a progress bar), a trophy shelf of the 17 legendary milestones (earned ones shine gold, the rest wait as silhouettes with their progress), XP by role for the roles you've played, and a line on how XP is earned where there's room. When the pane can't hold it all, a switcher flips between Crew, Unlocks and Trophies (opening on Unlocks), and the shelf turns pages. Goals also opens in a pane too narrow for the locker, such as a phone. Animations stop if your system asks for reduced motion.

**0.5.1**
- 🐛 Agents started together each get their own name.
- 🐛 Workflow agents finish as **Done** (with XP) instead of showing as Stopped.
- 🐛 A brand-new agent is no longer marked Stopped before the engine lists it.
- 🛡️ Sturdier: odd agent type names, damaged save data and hostile share codes no longer break the panes.
- 🛡️ The Modded mark now stays even if the edited value is deleted, and upgrading never marks an honest crew.
- 📄 A new [Your data](#your-data) section says what is saved and how to delete it.

**0.5.0**
- 🛡️ **Fair play seal:** your XP, unlocks, looks and history are saved signed. Edits made outside Agent Crew still work but mark your crew **🛠 MODDED**. See [Fair play](#fair-play).
- 📦 **One-line install** from GitHub with `/plugin install`.
- 🖼️ **A new README** with an animated banner, the rarity ladder and the legendary gallery.

**To update:** run `/plugin marketplace update agents-crew` and restart Claude Code. Your progress carries over.

<details>
<summary><b>Earlier versions</b></summary>

**0.4.0**
- The dressing room became a dark game-style locker.
- XP and levels per role, plus a Crew level, ranks and a day streak.
- Rarity tiers: rare at level 5, epic at level 10, legendary from milestones.
- A Goals tab and level-up toasts.
- A second wave of 32 items, 9 of them legendary.

**0.3.0**
- The dressing room (`/crew-style`): layered characters in 4 themes.
- Dice with slot locks, and per-agent variety.
- 8 unlockable items, presets and `CREW1-` share codes.

**0.2.0**
- The Crew pane: live cards with pixel critters, names, activity, tokens and cost.
- Compact view, cost alerts and crew history.

</details>

## What you get

**The Crew pane** (`/crew`) shows one card per agent or subagent:

- 🐾 **A pixel Claude critter** dressed for its role: Explore wears a pith helmet and binoculars, Plan a hard hat and blueprint, reviewers a judge's wig, and so on. Critters bob and blink while they work, get a check mark when done, and sweat when an agent fails.
- 🏷️ **A themed name**, what the agent is doing right now, and a trail of its recent steps.
- 📊 **A progress bar** against the role's typical step count, which Agent Crew learns over time.
- 🎨 **The model**, colored by family (Haiku green, Sonnet teal, Opus purple, Fable gold), and the **effort** level, with a red warning at max.
- 💰 **Tokens and cost**, per agent and in totals by model family.
- ⭐ **The role's level** beside the name, and `+N XP` when the agent finishes.

Also included:

- **A live band** above the prompt showing who is working right now, and a **mini widget** when the pane is minimized.
- **Compact view** for big crews: one row per agent.
- **Cost alerts**: set a dollar limit per role and get a one-time toast when an agent passes it.
- **Crew history** (`/crew-history`): past crews across sessions, with tokens and cost.

### Commands

| Command | What it does |
| --- | --- |
| `/crew` | Open the Crew pane |
| `/crew-style` | Open the dressing room |
| `/crew-history` | Open the crew history |
| `/crew-auto` | Open the Crew pane automatically in this project folder (toggle) |

## The dressing room

`/crew-style` opens a dark, game-style locker where you dress each role.

<img align="right" src="docs/images/locker.png" width="300" alt="The dressing room: an Explorer on a spotlit stage, the next unlock, slot tabs and a grid of hats" />

- **Pick a role** from the menu in the header (it shows each role's level) and a **pose** (Working, Waiting, Finished, Failed) to see your character on its card.
- **Eleven slots:** Hat, Outfit, Back, Prop, Face, Mouth, Eyes, Color, Pet, Scene and Effect. Items run from Common to Legendary, with locked ones mixed in, and a theme menu filters them (Adventure, Fantasy, Sci-fi, Cozy, Basics). New items are marked with a dot on their tab.
- **Pages, never a scrollbar:** the grid holds as many tiles as fit and ◀ ▶ turns the page. A slot opens on the page with what you're wearing. A pane that's too small says so with a friendly hint.
- **Try on locked items** to preview them. The preview is never saved, and the line under the grid says exactly how to unlock the item.
- 🎲 **Randomize** from what the role has unlocked. Lock slots to keep them through the dice, and **Undo** if you don't like the result.
- **Goals, Presets and Role** are screens of their own, opened from the header and closed with **← Back**:
  - **Goals:** your crew level emblem and XP ring, showcase cards for the closest unlocks, a trophy shelf of the legendary milestones (paged) and XP by role. A smaller pane switches between Crew, Unlocks and Trophies. In the terminal it's the same in lines of text. It fits narrower panes than the locker does.
  - **Presets & share codes:** save looks, apply them to any role, and share a `CREW1-…` code with friends. Items they haven't unlocked are left off.
  - **Role:** label, name pool and accent color on the left; cost alert and variety on the right. These save as soon as you change them. **Mix-ins** are picked here too: they give agents of the same role small variations, so a crew of five Explorers doesn't look like clones.
- 💾 **Save when you're happy.** Outfit changes stay a draft (marked **Unsaved changes**, and ● in the role list) until you press **SAVE**, which keeps every role you changed. **Discard** throws them away. Your agents keep their saved look until then. Closing with **Done** asks first.
In the terminal, the same room works as plain text with emoji. Minimized to a desktop widget, it shows a glance of the role you're dressing.

<br clear="right" />

<p align="center">
  <img src="docs/images/showcase.png" width="600" alt="Eight critters dressed in the Adventure, Fantasy, Sci-fi and Cozy themes" />
</p>

## XP, levels and loot

Every role levels up from its own agents' work, and all roles together make your **Crew level**.

- A finished agent earns **40 XP** (10 if it failed or was stopped), plus up to **60 XP** for the tokens it used.
- **Bonuses:** +50 for a role's first agent, +30 for the first agent on each model family, and +10 per day of your streak (up to +50).
- **Ranks:** Recruit (1), Scout (3), Veteran (5), Expert (8), Elite (10), Master (15), Legend (20).

<p align="center">
  <img src="docs/images/rarity.svg" width="100%" alt="Rarity tiers: common items are free, rare unlock at role level 5, epic at role level 10, legendary items come from milestones" />
</p>

<p align="center">
  <img src="docs/images/legendary.svg" width="100%" alt="All 17 legendary items, each with the milestone that unlocks it" />
</p>

<details>
<summary><b>The Goals screen</b>: your levels, what's about to unlock, and every milestone</summary>
<br />
<p align="center">
  <img src="docs/images/goals.png" width="420" alt="The Goals screen: crew level, the closest unlocks, XP by role and the legendary milestones" />
</p>
</details>

<details>
<summary><b>A peek at the wardrobe</b>: 32 items from the second wave</summary>
<br />
<img src="docs/images/new-items.png" width="100%" alt="A grid of wardrobe items: mouths, faces, eyes, pets, scenes and effects, each worn by a critter" />
</details>

<details>
<summary><b>Legendary milestones as a table</b></summary>

| Item | Milestone |
| --- | --- |
| Golden idol (prop) | Seasoned explorer: finish 10 Explorer agents |
| Legend's hat (hat) | Trail regular: finish 25 agents in all |
| Flame blade (prop) | Touched by Opus: finish an agent on an Opus model |
| Baby dragon (pet) | Centurion: finish 100 agents in all |
| Golden helmet (hat) | Token millionaire: use 1,000,000 tokens across all agents |
| Mini UFO (pet) | Full crew: have 4 agents working at the same time |
| Night owl (pet) | Night owl: finish an agent between midnight and 5 am |
| Crew sweater (outfit) | Whole troupe: finish an Explore, a Plan and a general-purpose agent |
| Phoenix wings (back) | On fire: finish agents on 7 days in a row |
| Crew banner (back) | Full squad: have 6 agents working at the same time |
| Champion's mask (face) | Flawless: complete 20 agents in a row |
| Flame war paint (face) | All out: run an agent at max effort |
| Lightning grill (mouth) | Speedrun: complete an agent in under 30 seconds |
| Prism eyes | Polyglot: finish agents on Haiku, Sonnet and Opus |
| Nebula (color) | Heavy lifter: have one agent use 1,000,000 tokens |
| Golden aura (effect) | Marathon: have one agent run for over 30 minutes |
| Golden sunrise (scene) | Early bird: finish an agent between 5 and 7 am |

Milestones are read from the crew history, which keeps the latest 200 agents. Once earned, a milestone stays earned.

</details>

## Fair play

Your XP, unlocks, looks and crew history are saved **signed**. If any of them is changed outside Agent Crew (a hand edit of the save file, a script, or asking Claude to "just unlock the dragon"), the change still works, but your crew is marked **🛠 MODDED** in the Crew pane and on the Goals screen. The mark stays until you delete your whole save and start over.

Cheating is allowed; it just shows.

<details>
<summary><b>How it works, and its limits</b></summary>

- Each saved value is kept in an envelope with a SHA-256 signature over its contents ([`hooks/seal.ts`](hooks/seal.ts)). Agent Crew checks every value at session start and every 30 seconds.
- An edited value keeps working, but it is signed again with the **Modded** mark inside it, and within 30 seconds the mark is copied into every other saved value. Removing the mark, or deleting the edited value, doesn't clear it.
- Progress saved by versions before 0.5.0 is trusted once and signed on first start.
- This is a tamper seal, not DRM. Agent Crew runs on your machine and its source is open, so someone who reads the code can get around it (for example by forging a signature, or by making the save look like one from before 0.5.0). It catches casual edits and "just give it to me", which is the point.

</details>

## Your data

Agent Crew keeps everything on your machine, in one file: `~/.claude/plugins/store/agent-crew_inline-….json`. Nothing is sent anywhere.

- **What's in it:** your role styles, presets, XP and unlocks, and the crew history: the latest 200 agents, each with its name, type, **the task description it was given**, model, effort, steps, tokens, cost and start and end times.
- **It stays after uninstalling**, so your progress is there if you come back.
- **To start over or remove it:** quit Claude Code and delete that file. **Clear history** in `/crew-history` clears just the history.

## Development

Agent Crew is a Claude Code plugin with a hooks module, written in TypeScript (no build step).

```bash
claude --plugin-dir .            # run Claude Code with your local copy
claude plugin test .             # run the test suite
claude plugin validate . --strict
node --import ./docs/art/register.mjs docs/art/make-readme-art.mjs   # redraw the README images
```

| Path | What's there |
| --- | --- |
| `hooks/register.tsx` | The Crew pane, band, widget and history |
| `hooks/dressing-room.tsx` | The dressing room |
| `hooks/xp.ts` | XP, levels, ranks and tiers |
| `hooks/unlocks.ts` | Legendary milestones |
| `hooks/seal.ts` | The tamper seal |
| `hooks/wardrobe/` | Every item, by theme |
| `docs/art/` | Draws the README images with the mod's own art code |
| `tests/` | The test suite |

## License

MIT. See [LICENSE](LICENSE).
