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

<p align="center"><strong>The multi-harness context engine: one shared context under every AI agent harness and every computer you work on, kept as plain markdown in your own GitHub.</strong></p>

<p align="center">Website: <a href="https://mycurator.xyz">mycurator.xyz</a> (ask its assistant anything) · ▶ <a href="https://youtu.be/1QUIppY80x8">2-minute product video</a></p>

## The problem

You work with Claude Code, the Claude app, Codex, Antigravity, OpenCode or Cursor, often several of them, on more than one computer.
Each agent harness keeps its own memory, so the next session, model or computer starts from zero, or from a stale copy.
And when two agents work on one project, nobody holds the plan.

## How it works

```mermaid
flowchart LR
    subgraph YOU["Your agents, on any of your computers"]
        A1["Claude Code"]
        A2["Codex"]
        A3["Antigravity · OpenCode<br/>the Claude app · Cursor …"]
    end
    subgraph CUR["The Curator (one copy per computer)"]
        B["Brief"]
        F["Foundations"]
        H["Handoffs"]
        T["Tasks"]
    end
    G[("Your private GitHub repository<br/>plain markdown")]
    A1 <-->|"read at the start<br/>save as they work"| CUR
    A2 <--> CUR
    A3 <--> CUR
    CUR <-->|"Backup · the fast lane"| G
```

Every agent reads the same **brief**, **foundations** and newest **handoff** when it starts, over The
Curator's MCP server, and saves where the work stands when it stops. With **Tasks**, one agent plans and the
others build. Everything is markdown files in a folder on your computer and in your own GitHub repository:
no account, no database, no service in between. Switch harness, model or computer and nothing is left behind.

## Three brains, one folder

| | What it holds | How it behaves |
|---|---|---|
| **Your brain** | A wiki built from what you read (PDF, Markdown, text): a page per person, tool and idea, all linked | Every new source updates the pages that exist; ask it questions in plain language |
| **Team's brain** *(optional)* | The same wiki, written together with a team ([Shared Brain](docs/shared-brain-user-guide.md)) | Only the domains you opt in leave your computer |
| **Agents' brain** | Per project: the brief, foundations, handoffs and, if you orchestrate, Tasks | A save replaces the last one; foundations are kept word for word |

## What you can do

- **Connect any agent harness in one press.** Setup previews the change, keeps a copy of every file and offers Undo for 30 days; or let your agent do it with one prompt ([what a harness needs](docs/user-guide.md#5b-connect-an-agent-harness-what-it-needs-and-what-you-do)). Remove from this computer is the same press in reverse.
- **Continue any agent from any other's handoff**: Codex picks up where Claude Code stopped, on the same computer or another ([working state](docs/working-state.md)).
- **Orchestrate several agents with Tasks**: one agent plans and reviews, the others build and report; Home shows who is working where ([how](docs/user-guide.md#13f-orchestrate-a-project-several-agents-one-plan)).
- **Keep two or three computers in step**: Backup carries your brain and your projects to your other computers; the optional fast lane brings handoffs and Tasks in about 2 minutes ([how](docs/user-guide.md#the-fast-lane-keep-your-computers-in-step-v4180)).
- **Build a team's shared brain** on a GitHub repository the team owns ([Shared Brain](docs/shared-brain-user-guide.md)).
- **Keep it healthy and backed up**: Health finds broken links and duplicate pages, and every fix it writes can be undone for 30 days ([Health](docs/user-guide.md#17-wiki-health), [Backup](docs/sync.md)).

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

- **Windows 10 or 11:** open the file; on **"Windows protected your PC"** click **More info**, then **Run anyway**.
- **Mac:** drag **The Curator** into **Applications** and open it; the first time, open **System Settings → Privacy & Security** and click **Open Anyway**.
  (Apple menu → **About This Mac**: *Chip: Apple M…* is an Apple chip, *Processor: Intel…* an Intel chip.)
- **Windows one-line install, Linux and the manual setup:** [install guide](docs/install.md#other-ways-to-install).

The app is not signed by Apple or Microsoft yet, hence the one-time confirmation. On first launch the **Setup**
panel helps you add an AI key and connect your agent harness ([Setup](docs/user-guide.md#5-first-run--the-setup-panel)).
After that the app updates itself.

## What it costs

The Curator is free and open source. You pay only the AI provider you connect, and only when the app itself calls a
model: adding a source (nearly all of it) and Ask (cents). Agents working over the MCP server, Backup, the fast lane and
Health's structural scan cost nothing. Google Gemini has a free tier to try it. Prices and the per-model measurements:
[cost](docs/user-guide.md#19-api-keys-cost--free-tier) · [choosing a model](docs/user-guide.md#16b-choosing-your-ai-model).

## Documentation

| Start with | Then |
|---|---|
| [User guide: Start here](docs/user-guide.md#start-here-the-curator-in-five-minutes) (five minutes, three paths) | [Glossary](docs/glossary.md) · [Install](docs/install.md) · [Product overview](docs/product-overview.md) |
| [Connect an agent harness](docs/user-guide.md#5b-connect-an-agent-harness-what-it-needs-and-what-you-do) | [MCP guide](docs/mcp-user-guide.md) · [Working state](docs/working-state.md) · [Skills](skills/README.md) |
| [Orchestrate a project](docs/user-guide.md#13f-orchestrate-a-project-several-agents-one-plan) | [Backup and the fast lane](docs/sync.md) · [Several harnesses and computers](docs/multi-harness-architecture.md) |
| [Shared Brain](docs/shared-brain-user-guide.md) | [Use cases](docs/use-cases.md) · [Mac app](docs/mac-app.md) · [Windows app](docs/windows-app.md) |
| Developers: [Contributing](CONTRIBUTING.md) | [Architecture](docs/architecture.md) · [API reference](docs/api-reference.md) · [On-disk format (spec)](docs/spec/working-state-v1.md) |

## Security

The app runs on your computer and listens on `127.0.0.1` only, with a cross-origin guard on every change. It calls
only the AI provider you chose and GitHub (your own repositories, and the project's releases for updates). Keys and
tokens stay in owner-only (`0600`) files that are never committed.

## Licensing

**MIT** ([LICENSE](LICENSE)) for the whole app, every test suite and all documentation, with one documented exception:
ten Shared Brain backend files, listed in [`LICENSES/ENTERPRISE-FILES.txt`](LICENSES/ENTERPRISE-FILES.txt), are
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
