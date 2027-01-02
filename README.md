
<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="images/mark-on-dark.svg"><img src="images/mark-on-light.svg" alt="" width="84" height="84"></picture></p>

<h1 align="center">The Curator</h1>

<p align="center"><strong>Your brain. Your team's brain. Your agents' brain.</strong></p>

<p align="center">
  <a href="https://github.com/talirezun/the-curator/releases/latest"><img src="https://img.shields.io/github/v/release/talirezun/the-curator?label=release&color=blue" alt="Latest release"></a>
  <a href="https://github.com/talirezun/the-curator/actions/workflows/test.yml?query=branch%3Amain"><img src="https://github.com/talirezun/the-curator/actions/workflows/test.yml/badge.svg?branch=main" alt="Tests on main"></a>
  <a href="#licensing"><img src="https://img.shields.io/badge/license-MIT%20%2B%20source--available-yellow" alt="License: MIT + source-available"></a>
  <a href="#install"><img src="https://img.shields.io/badge/platforms-macOS%20%7C%20Windows%20%7C%20Linux-lightgrey" alt="Platforms: macOS, Windows, Linux"></a>
</p>

The Curator is an app for your computer that turns what you read into a wiki that grows with every source. Your team can build one with you, and your AI agents read it and continue each other's work, all in plain text files you own.

**[Install](#install)** · [First five minutes](#your-first-five-minutes) · [Find your way](#find-your-way) · [Website](https://mycurator.xyz) · [Video, 2 minutes](https://youtu.be/1QUIppY80x8)

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/curator-ask-dark.png"><img src="docs/images/curator-ask.png" alt="Ask: an answer with numbered sources, the pages it used, and the Map beside it" width="860"></picture></p>

## Which one are you?

| You … | The Curator gives you | Start with |
|---|---|---|
| **read, write or research** | A wiki per subject. Every source adds to the pages you have, and Ask answers with the sources named | [Your first source](docs/guide/first-source.md) |
| **work with AI agents** | One memory for all of them. One agent stops, another reads where it stood and goes on: another app, another company, another computer | [One project, several agents](docs/multi-harness-guide.md#quick-start) |
| **learn or work in a group** | One shared wiki on the group's own GitHub. Everyone keeps a private brain and sends only the subjects they choose | [Shared Brain](docs/shared-brain-user-guide.md) |

<a id="download"></a>

## Install

| | |
|---|---|
| **Windows 10 or 11** (64-bit) | **[Download for Windows](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe)** |
| **Mac with Apple chip** (M1 or newer) | **[Download for Mac, Apple chip](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-AppleSilicon.dmg)** |
| **Mac with Intel chip** | **[Download for Mac, Intel](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-Intel.dmg)** (not yet tried on a real Intel Mac) |
| **Linux, or a terminal** | [Other ways to install](docs/install.md#other-ways-to-install) · [let a coding agent do it](docs/user-guide.md#20-install-with-a-coding-agent) |

Which Mac? Apple menu › **About This Mac**: *Chip: Apple M…* or *Processor: Intel…*.

**Your computer will warn you, once.** The app is not signed with a paid Apple or Microsoft certificate yet.

- **Windows, "Windows protected your PC":** click **More info**, then **Run anyway**. If the browser holds the file back, choose **Keep**. [Every screen](docs/windows-app.md#the-install-screen-by-screen)
- **Mac:** drag The Curator onto Applications and open it. When macOS stops it, click **Done**, then **System Settings › Privacy & Security › Open Anyway**. Some people have to do it twice. [Every screen](docs/mac-app.md#first-start-screen-by-screen)

Later updates arrive inside the app, without these warnings.

## Your first five minutes

1. **Open the app.** Setup opens beside it and shows what is left.
2. **Add an AI key.** The app needs one to read your sources and answer you. Google Gemini has a free tier to try it. *Only here for your agents? Then you need no key.* [How to get a key](docs/user-guide.md#4-get-your-api-key-gemini-claude-or-openrouter)
3. **Make a domain**, one subject, and add a file: PDF, Markdown, text or CSV. You get a summary and a page for each person, tool and idea in it, all linked.
4. **Ask** a question. The numbers in the answer lead to its sources.

**For agents:** in Setup, press **Connect** for Claude Code, the Claude app, Codex, Antigravity or OpenCode. You see a preview first and can undo it. Then make a project and say "continue" to any of them. Other MCP apps connect with a text you paste. Then use **See that it works**: paste one sentence into the agent and watch The Curator say what it read. [Step by step](docs/user-guide.md#5b-connect-an-agent-harness-what-it-needs-and-what-you-do)

## See your agents at work

Turn on **Pro** and the same app draws it: who is working where, on your computers and in the cloud, what got saved this week, and how your knowledge moves. What an agent in the cloud does, and what is left of each plan, show once your agents report it.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/curator-pro-home-dark.png"><img src="docs/images/curator-pro-home.png" alt="Pro's Home: the computers and agents at work, the week of handoffs, and how your knowledge moves" width="860"></picture></p>

## How it fits together

```mermaid
flowchart LR
    S["What you read"] -->|"an AI reads it once"| YB
    T["Your team"] <-->|"its own GitHub"| TB
    subgraph K["One folder of plain text files"]
        YB["Your brain<br/>a wiki per subject"]
        TB["Team's brain<br/>a shared wiki"]
        AB["Agents' brain<br/>brief · handoffs · tasks"]
    end
    AG["Your AI agents"] <-->|"on your computer"| K
    K <-->|"Backup"| G[("Your private GitHub")]
    G -->|"reads; saves if on"| PH["Claude & ChatGPT<br/>on your phone"]
```

With two computers, **Keep your computers in step** brings your agents' handoffs to the other one in about 2 minutes ([how](docs/user-guide.md#the-fast-lane-keep-your-computers-in-step-v4180)).

**On your phone or the web:** when you switch saving on, Claude and ChatGPT can save notes, plans, pages and new brains on your own server, and **Back up now** on your computer brings them home.

**Why files, and why a wiki?** A search looks through your documents again for every question. The Curator reads each source once and keeps what it learned, so the next source has something to build on. The files open in any editor, and in Obsidian as a graph. If you stop using The Curator, you keep everything.

## Find your way

| I want to … | Go here |
|---|---|
| **Your brain** | |
| add a source, or many | [Add a source](docs/user-guide.md#8-add-a-source) |
| ask, and see the answer on the map | [Ask](docs/user-guide.md#9-ask-your-brain) · [the Map](docs/user-guide.md#the-map-beside-ask-map) |
| repair links and double pages | [Wiki health](docs/user-guide-reference.md#17-wiki-health) |
| use my brain on my phone | [Claude & ChatGPT, step by step](docs/user-guide-phone.md) |
| **Agents** | |
| start a new project by talking to your agent | [Just talk](docs/user-guide.md#5j-just-talk-start-a-new-project-by-saying-it) |
| give one agent one job | [One job for one agent](docs/guide/agents-together.md) |
| go on when one agent reaches its limit | [Continue…](docs/multi-harness-guide.md#continue-pick-up-where-an-agent-stopped) |
| leave, and let cloud agents go on with my tasks | [Take it to the cloud, bring it back](docs/user-guide-cloud.md) |
| let one agent plan and others build | [Let one agent plan](docs/multi-harness-guide.md#let-one-agent-plan-orchestrate) |
| see every project at once | [All projects](docs/user-guide.md#all-projects-every-project-at-once) |
| **Team** | |
| build one wiki together | [Shared Brain guide](docs/shared-brain-user-guide.md) · [for the admin](docs/shared-brain-admin.md) |
| work on one project with others | [Team projects](docs/multi-harness-guide.md#situation-3-several-people-a-team-project) |
| **Everyday** | |
| see what is new, and where things are now | [What is new in v4.27.0](docs/user-guide-whats-new.md#5o-step-by-step-what-is-new-in-v4270) · [in v4.26.2](docs/user-guide-whats-new.md#5m-step-by-step-what-is-new-in-v4262) · [in v4.26.1](docs/user-guide-whats-new.md#5l-step-by-step-what-is-new-in-v4261) |
| back up, or add a second computer | [Backup](docs/sync.md) · [several computers](docs/multi-harness-guide.md#situation-2-one-person-two-or-three-computers) |
| know what it costs | [Cost and keys](docs/user-guide.md#19-api-keys-cost--free-tier) |
| choose which AI model is used | [Choosing your AI model](docs/user-guide-reference.md#16b-choosing-your-ai-model) |
| know what leaves my computer | [Privacy](docs/guide/privacy.md) |
| undo something, or remove the app | [Undo and remove](docs/guide/undo-and-remove.md) |
| get help | [It does not work](docs/guide/help.md) · [error messages](docs/errors.md) · [open an issue](https://github.com/talirezun/the-curator/issues) |
| **Look things up** | |
| read everything about a feature | [The full user guide](docs/user-guide.md) · [words used](docs/glossary.md) |
| understand or change the code | [Architecture](docs/architecture.md) · [API](docs/api-reference.md) · [file format](docs/spec/working-state-v1.md) · [MCP guide](docs/mcp-user-guide.md) · [Contributing](CONTRIBUTING.md) |
| read the thinking behind it | [Research](research/README.md) |

<a id="what-it-costs"></a>

## Cost and privacy

**The app is free.** You pay your AI provider when the app itself uses AI, nearly all of it for adding sources; the app shows an estimate first. Agents reading your brain, and Backup, cost nothing extra in The Curator.

**There is no Curator server and no account.** Your files and keys are on your computer. Text goes only where you send it: a source or question to the AI provider you chose, a backup to your own GitHub, a shared subject to your team's GitHub, and, only if you set up your phone, a server on your own Cloudflare account (read only unless you switch saving on for Claude or ChatGPT). What an agent reads goes to that agent's own provider.

## What it does not do

- **It cannot make an agent save its work.** If one forgets, the previous handoff stays: old, never damaged. In our first test Claude Code saved in **0 of 4** headless runs with the skill alone, and 3 of 4 with the short section **Copy agent instructions** gives (Setup also writes it); in a later test it was 1 of 4 and 0 of 4, and 4 of 4 with hooks ([the measurement](docs/working-state.md#activation-put-the-discipline-where-the-harness-cannot-skip-it)).
- **It cannot start an agent in another app.** You open it and say what to do.
- **It finds words and figures, not every meaning.** Check a number that matters: its source is one press away.
- **Team projects** are not yet tested by two real people working together.

<a id="licensing"></a>

## Licence

[MIT](LICENSE), except [thirteen Shared Brain files](LICENSES/ENTERPRISE-FILES.txt) under a [source-available licence](LICENSES/LICENSE-ENTERPRISE.txt). Personal use is always free, and a Shared Brain on ordinary github.com is free for everyone, organizations included. [Name and logo](TRADEMARK.md).

Built by [Dr. Tali Režun](https://talirezun.substack.com) with Co-Lab at COTRUGLI Business School and its first users.
