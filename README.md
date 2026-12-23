# The Curator

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="images/mark-on-dark.svg" />
    <img src="images/mark-on-light.svg" alt="The Curator" width="96" height="96" />
  </picture>
</p>

<p align="center">
  <a href="#licensing"><img src="https://img.shields.io/badge/License-MIT%20%2B%20source--available-yellow.svg" alt="License: MIT + source-available"></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-18%2B-green" alt="Node.js 18+"></a>
  <a href="#download"><img src="https://img.shields.io/badge/Mac%20app-download-blue" alt="Mac app: download"></a>
  <a href="#download"><img src="https://img.shields.io/badge/Windows%20app-download-0078D4" alt="Windows app: download"></a>
  <a href="docs/install.md#windows--one-line-install"><img src="https://img.shields.io/badge/Windows-one--line%20install-0078D4" alt="Windows: one-line install"></a>
  <a href="docs/install.md#option-c--manual-setup-windows--linux--mac"><img src="https://img.shields.io/badge/Manual%20setup-Linux-lightgrey" alt="Manual setup: Linux"></a>
  <a href="https://github.com/talirezun/the-curator"><img src="https://img.shields.io/badge/Status-Active-brightgreen" alt="Status: Active"></a>
  <br>
  <a href="https://mycurator.xyz"><img src="https://img.shields.io/badge/Website-mycurator.xyz-7C5AF5" alt="Website: mycurator.xyz"></a>
  <a href="https://github.com/talirezun/the-curator/blob/main/package.json"><img src="https://img.shields.io/github/package-json/v/talirezun/the-curator?label=Version&color=blue" alt="Current Version"></a>
  <a href="https://github.com/talirezun/the-curator/actions/workflows/test.yml"><img src="https://github.com/talirezun/the-curator/actions/workflows/test.yml/badge.svg" alt="Tests"></a>
  <a href="https://github.com/talirezun/the-curator"><img src="https://img.shields.io/github/stars/talirezun/the-curator?style=social" alt="GitHub Stars"></a>
</p>

<p align="center"><strong>Your brain → your team's brain → your agents' brain.</strong><br>
A second brain that compiles what you read into a wiki that compounds, shares it with your team, and gives every AI agent you work with the same context, on every computer, as plain markdown in your own GitHub.</p>

<p align="center">Website: <a href="https://mycurator.xyz">mycurator.xyz</a> (ask its assistant anything about The Curator)</p>

<p align="center">
  <a href="https://youtu.be/1QUIppY80x8"><img src="docs/images/curator-video-thumbnail.jpg" alt="Thumbnail of The Curator's two-minute product video. A dark knowledge graph of coloured dots joined by purple links fills the frame, under three labels — Second brain, Company brain, Organizational brain — and a timeline reading Today, 1 year, 2 years. The caption reads 'Every source connects to everything before it. Picture it after one year. After two.' A purple play button sits in the centre, with the label 'Watch the product video · 2 min'." width="800"></a>
</p>

<p align="center">▶ <a href="https://youtu.be/1QUIppY80x8">Watch the 2-minute product video on YouTube</a></p>

## Why

What you read fades, and a search over your files re-derives the same answer every time. Your team's knowledge lives
in people's heads. And each AI tool keeps your context inside its own product, so you leave it behind the day you
switch tool, model or computer. The Curator's answer is structural: **compiled knowledge, not retrieval**, kept as
plain markdown files you own. There is no proprietary store to leave behind.

```mermaid
flowchart LR
    S["What you read<br/>PDF · Markdown · text"] -->|"an AI compiles it"| YB
    T["Your team"] <-->|"Shared Brain"| TB
    subgraph K["One knowledge folder · plain markdown"]
        YB["Your brain<br/>a wiki per domain"]
        TB["Team's brain<br/>a shared wiki"]
        AB["Agents' brain<br/>brief · foundations<br/>handoffs · Tasks"]
    end
    AG["Your agents on any computer<br/>Claude Code · Codex · Antigravity<br/>OpenCode · the Claude app · Cursor …"] <-->|"MCP server"| K
    K <-->|"Backup"| G[("Your private GitHub repository")]
    K --> O["Obsidian reads it as a graph"]
```

## Three brains

| | For | What it holds |
|---|---|---|
| **Your brain** | Knowledge workers, writers, researchers | A wiki per subject (a **domain**): every source becomes a summary plus pages for the people, tools and ideas in it, all linked. A new source deepens the pages that exist instead of adding copies |
| **Team's brain** *(optional)* | A cohort, a research group, a company | A **Shared Brain**: the same wiki written together on a GitHub repository the team owns. Only the domains you opt in leave your computer |
| **Agents' brain** *(the newest)* | Anyone who builds with AI agents | Per **project**: your brief, its foundations (architecture, decisions), the handoff each agent leaves, and Tasks when one agent plans for the others. Any agent harness on any computer continues where the last one stopped |

## What you can do

**Your brain**

- **Add a source and watch the wiki grow.** An AI reads it once and writes a summary plus entity and concept pages, typically 18–20, all linked; the wiki gets better with every source ([add a source](docs/user-guide.md#8-add-a-source)).
- **Ask it anything**, in plain language, with answers that cite the pages they came from, and keep a good answer as new pages with **Save to wiki** ([Ask](docs/user-guide.md#9-ask-your-brain)).
- **See the answer on the Map** *(the Constellation release, v4.14.0)*: a 3D map beside Ask lights the pages each answer read and quoted, numbered, so you see how they connect; select pages on the map and ask about them ([the Map](docs/user-guide.md#the-map-beside-ask-map)).
- **Keep the numbers**: a source full of figures, prices or specs gets a Key Facts section with each figure as written and its period, so a brain holds how a company or product evolved over years ([what add keeps](docs/user-guide.md#what-add-keeps-from-a-document-full-of-numbers-or-technical-detail)). **Health** finds broken links and duplicate pages, and every fix it writes can be undone for 30 days ([Health](docs/user-guide-reference.md#17-wiki-health)).
- **Read your brain from your phone** *(v4.21.0)*: Claude and ChatGPT on your phone, on claude.ai and on chatgpt.com search and read your pages and your projects, through a small read-only server on your own free Cloudflare account that reads your last backup. Nothing is hosted by us; about 10 minutes to set up ([Claude & ChatGPT, step by step](docs/user-guide-phone.md#15c-your-brain-on-your-phone-claude--chatgpt)).

**Team's brain**

- **Build one wiki with a cohort or a company**: each member keeps a private brain and sends only the domains they opt in; the admin combines them into the shared wiki ([Shared Brain guide](docs/shared-brain-user-guide.md)).
- **Everyone reads the result** as a read-only copy on their own computer, with Ask, the Map and their agents.
- **It runs on the team's own GitHub**, free for everyone, organizations included ([licensing](#licensing)).
- **Work on one project together** *(v4.19.0)*: a **Team project** is one list of tasks for people who trust each other, each with their own agents. The team sees tasks, names and a short handoff, never your brief, full handoffs or pages; a task starts only after its person reads it and presses Accept ([Team projects](docs/multi-harness-guide.md#situation-3-several-people-a-team-project)). Not yet tested with two real people.

**Agents' brain**

- **Use all your AI plans on one project.** One agent stops, another reads its handoff and goes on: another app, another company, another computer.
- **Let one agent plan, others build and review**; give a task to another agent when a plan reaches its limit. One page shows every task, who has it and what waits for you, also at an earlier time, and sees on GitHub when you merged it *(v4.20.0, [what you see](docs/multi-harness-guide.md#what-you-see))*.
- **Keep two or three computers in step**: handoffs and tasks arrive in about 2 minutes, everything else with Backup.
- **Connect an agent harness in one press** from Setup, with a preview and Undo ([details](docs/user-guide.md#5b-connect-an-agent-harness-what-it-needs-and-what-you-do)). An optional icon in the menu bar or tray shows what needs you ([icon](docs/user-guide.md#6b-the-menu-bar-icon-mac-app)).

**New in v4.23.0: two levels.** Pro off shows your knowledge and the next thing to do; Pro on shows the work of all your agents over time. A project is one page. [What changed, and where things went](docs/user-guide-whats-new.md#5f-step-by-step-what-is-new-in-v4230). **v4.22.0: [exact details, a live Backup page, Setup in six blocks](docs/user-guide-whats-new.md#5e-step-by-step-what-is-new-in-v4220).** **v4.21.0: [what changed](docs/user-guide-whats-new.md#5d-step-by-step-what-is-new-in-v4210)** (your brain on your phone, Home's map, the Agent harnesses tab, Settings). **New in v4.20.0, step by step: [the onboarding chapter](docs/user-guide-whats-new.md#5c-step-by-step-what-is-new-in-v4200)**. **Start here: [One project, several AI agents](docs/multi-harness-guide.md)**: a quick start, one computer, several computers, several people, words to copy, and what to do when something is wrong.

> **Honest boundary.** Nothing forces an agent to save. Measured: Claude Code saved in **0 of 4** headless runs with the skill alone;
> the short section **Copy agent instructions** gives you (Setup also writes it for you), in the instruction file your agent harness loads
> every session, took it to 3 of 4 ([the measurement and its limits](docs/working-state.md#activation-put-the-discipline-where-the-harness-cannot-skip-it)).
> A missed save leaves the previous handoff: stale, never corrupted.

## Download

<p align="center">
  <a href="https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe"><img src="https://img.shields.io/badge/Download-Windows-0078D4?style=for-the-badge" alt="Download for Windows" height="36"></a>&nbsp;
  <a href="https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-AppleSilicon.dmg"><img src="https://img.shields.io/badge/Download-Mac%20with%20Apple%20chip-222222?style=for-the-badge" alt="Download for Mac with Apple chip" height="36"></a>&nbsp;
  <a href="https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-Intel.dmg"><img src="https://img.shields.io/badge/Download-Mac%20with%20Intel%20chip-555555?style=for-the-badge" alt="Download for Mac with Intel chip" height="36"></a>
</p>

- **Windows 10 or 11:** if your browser holds the file back, keep it (Edge: **...** → **Keep** → **Show more** → **Keep anyway**). Open it; on
  **Windows protected your PC** click **More info**, then **Run anyway**. [Every screen, and no Run anyway button](docs/windows-app.md#the-install-screen-by-screen).
- **Mac:** drag **The Curator** onto **Applications** and open it. macOS stops it: click **Done**, then **System Settings → Privacy & Security → Open Anyway**,
  **Open Anyway** again, and your Mac password. Some people have to do it twice. [Every screen](docs/mac-app.md#first-start-screen-by-screen).
  (Apple menu → **About This Mac**: *Chip: Apple M…* is an Apple chip, *Processor: Intel…* an Intel chip.)
- **Windows one-line install, Linux and the manual setup:** [install guide](docs/install.md#other-ways-to-install).

Your browser and system ask because the app is not signed with a paid Apple or Microsoft certificate yet. They ask only at the first install. On first launch the **Setup**
panel helps you add an AI key and connect your agent harness ([Setup](docs/user-guide.md#5-first-run--the-setup-panel)).
After that the app updates itself.

## What it costs

The Curator is free and open source. You pay only the AI provider you connect, and only when the app itself calls a
model: adding a source (nearly all of it) and Ask (cents). Agents working over the MCP server, Backup, the fast lane and
Health's structural scan cost nothing. Google Gemini has a free tier to try it. Prices and the per-model measurements:
[cost](docs/user-guide.md#19-api-keys-cost--free-tier) · [choosing a model](docs/user-guide-reference.md#16b-choosing-your-ai-model).

## Documentation

| Start with | Then |
|---|---|
| [User guide: Start here](docs/user-guide.md#start-here-the-curator-in-five-minutes) (five minutes, three paths) | [Glossary](docs/glossary.md) · [Install](docs/install.md) · [Product overview](docs/product-overview.md) · [Use cases](docs/use-cases.md) |
| Your brain: [Add a source](docs/user-guide.md#8-add-a-source) | [Ask](docs/user-guide.md#9-ask-your-brain) · [Health](docs/ai-health.md) · [Domains](docs/domains.md) · [Obsidian](docs/user-guide.md#12-see-your-knowledge-graph-in-obsidian) |
| Team's brain: [Shared Brain guide](docs/shared-brain-user-guide.md) | [How it works](docs/shared-brain.md) · [Admin](docs/shared-brain-admin.md) · [Compliance](docs/shared-brain-compliance.md) |
| Agents' brain: [One project, several AI agents](docs/multi-harness-guide.md) | [Connect an agent harness](docs/user-guide.md#5b-connect-an-agent-harness-what-it-needs-and-what-you-do) · [Working state](docs/working-state.md) · [MCP guide](docs/mcp-user-guide.md) · [Skills](skills/README.md) |
| [Backup](docs/sync.md) and the apps | [Mac app](docs/mac-app.md) · [Windows app](docs/windows-app.md) |
| [The research series](research/README.md): the why, in the author's essays | [Knowledge immortality](research/articles/knowledge-immortality-second-brain.md) · [The context engine](research/articles/the-context-engine.md) · [Constellation](research/articles/constellation-an-answer-you-can-see.md) |
| Developers: [Contributing](CONTRIBUTING.md) | [Architecture](docs/architecture.md) · [Agents, computers and people](docs/multi-harness-architecture.md) · [API reference](docs/api-reference.md) · [On-disk format (spec)](docs/spec/working-state-v1.md) |

## Security

The app runs on your computer and listens on `127.0.0.1` only, with a cross-origin guard on every change. It calls
only the AI provider you chose and GitHub (your own repositories, and the project's releases for updates), and, only if you
set up Claude & ChatGPT, Cloudflare's API with a token you paste for that one press (your own account; the token is not kept). Keys and
tokens stay in owner-only (`0600`) files that are never committed.

## Licensing

**MIT** ([LICENSE](LICENSE)) for the whole app, every test suite and all documentation, with one documented exception:
thirteen Shared Brain backend files, listed in [`LICENSES/ENTERPRISE-FILES.txt`](LICENSES/ENTERPRISE-FILES.txt), are
source-available under the [Curator Enterprise License](LICENSES/LICENSE-ENTERPRISE.txt).

| What | Terms |
|---|---|
| Personal, educational, research, evaluation and development use | Free, always |
| The GitHub-backed Shared Brain (ordinary github.com) | Free for everyone, forever, organizations included (§3.1) |
| Other organizational production use | Free for this release, permanently (§3.3) |
| Two years after any release | That release's enterprise files become MIT (§5); nothing is restricted retroactively (§6) |

The name and logo: [TRADEMARK.md](TRADEMARK.md). The license text has not been reviewed by a lawyer; if a clause blocks
something reasonable, [open an issue](https://github.com/talirezun/the-curator/issues).

## Contributing

Issues and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) covers the setup, the tests
(`npm test`) and how a release is cut.
