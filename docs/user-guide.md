# User Guide — The Curator

**The Curator — the context engine**
*Your brain. Your team's brain. Your agents' brain.*

A local app that turns what you read into a compounding wiki, shares it with a cohort, and holds
your projects' context — foundations, working state and knowledge — so any agent, in any harness,
resumes where the last one stopped. Plain markdown, in your own repo.

New here? ▶ [Watch the 2-minute product video](https://youtu.be/1QUIppY80x8).

This guide covers everything from first-time setup to daily use. No technical background is required.

---

## Table of contents

The app is three places — **ask · knowledge · context** — and the chapters follow that order.
Nothing has been renumbered; only grouped.

**ASK — what it is, getting it running, and the shell**

1. [What is this app?](#1-what-is-this-app)
1b. [Who this is for](#1b-who-this-is-for)
1c. [Nothing here is locked to one AI, one tool, or one company](#1c-nothing-here-is-locked-to-one-ai-one-tool-or-one-company)
2. [What you need before you start](#2-what-you-need-before-you-start)
3. [Installation](#3-installation)
3b. [The Mac app and the browser install](#3b-the-mac-app-and-the-browser-install)
4. [Get your API key (Gemini, Claude or OpenRouter)](#4-get-your-api-key-gemini-claude-or-openrouter)
5. [First run — the Getting started panel](#5-first-run--the-getting-started-panel)
6. [Starting and quitting](#6-starting-and-quitting)
6b. [The menu bar icon (Mac app)](#6b-the-menu-bar-icon-mac-app)
7. [Finding your way around](#7-finding-your-way-around)
7b. [The three places — ask, knowledge, context](#7b-the-three-places--ask-knowledge-context)
7c. [Simple and Pro](#7c-simple-and-pro)
7d. [Home and Team's brain](#7d-home-and-teams-brain)

**KNOWLEDGE — building a wiki and asking it questions**

8. [Ingest a source](#8-ingest-a-source)
9. [Chat with your brain](#9-chat-with-your-brain)
10. [Manage your domains](#10-manage-your-domains)
11. [Read a wiki page](#11-read-a-wiki-page)
12. [See your knowledge graph in Obsidian](#12-see-your-knowledge-graph-in-obsidian)
13. [Three ways to talk to your knowledge (Chat · Obsidian · MCP)](#13-three-ways-to-talk-to-your-knowledge-chat--obsidian--mcp)
17. [Wiki Health](#17-wiki-health)

**CONTEXT — what a project gives an agent, and how it travels**

> *A project is a notebook your agents share: they read it when they start, and write in it when
> they stop.* The screen is **Projects** — [what it shows, tab by tab](#project-context--what-the-screen-shows).

13b. [Working state — carrying context between sessions](#13b-working-state--carrying-context-between-sessions)
13c. [Making capture real — the command, the hooks and the meter](#13c-making-capture-real--the-command-the-hooks-and-the-meter)
13d. [Working with several agent tools and several computers — the setup checklist](#13d-working-with-several-agent-tools-and-several-computers--the-setup-checklist)
    — start with **[What travels between your computers, and how](#what-travels-between-your-computers-and-how)**
13e. [The Setup check in the app](#13e-the-setup-check-in-the-app) — the **Agent harnesses** tab
15. [Sync across computers (Personal Sync)](#15-sync-across-computers)
15b. [Shared Brain](#15b-shared-brain)

**REFERENCE**

14. [Daily workflow](#14-daily-workflow)
16. [Settings](#16-settings)
16b. [Choosing your AI model](#16b-choosing-your-ai-model)
18. [Troubleshooting](#18-troubleshooting)
19. [API keys, cost & free tier (read this before serious use)](#19-api-keys-cost--free-tier)
20. [Install with a coding agent (Claude Code, Cursor, Augment, Cline)](#20-install-with-a-coding-agent)
21. [Further reading](#21-further-reading)

---

## 1. What is this app?

**Build a second brain from what you read, share it with a team, and give it to your agents.**
One knowledge folder on your own computer holds all three, in this order: **Second brain**
(Domains, Chat — your reading, turned into a wiki) → **Shared Brain** (optional — the same wiki,
written with a team) → **Agent memory** (Projects — optional — what your agents read and save).
The first works alone; the other two are there whenever you want them.

**The Curator is the context engine.** It builds and keeps the context your work runs on — what you have read, where the work stands, and the documents a project is built against — as plain markdown files on your own computer, and carries all three across sessions, machines, AI tools and models.

The building half is what you touch first. You feed it documents — articles, PDFs, notes — and it:

- Automatically **atomizes** them into three network components: *Entities* (people, tools, companies), *Concepts* (ideas, techniques, frameworks), and *Summaries* (source narratives that connect them)
- Builds a **compounding wiki** of interlinked pages — unlike RAG systems that re-derive knowledge on every query, The Curator writes persistent pages that grow richer with every source you add
- Lets you have a **multi-turn AI conversation** with your knowledge base, with cited answers and conversations that are saved and travel with your sync
- Produces a **visual knowledge graph** you can explore in Obsidian, with auto-colored nodes by type

The big idea: instead of one giant notebook where everything gets lost, you have **separate, focused wikis per topic** (e.g. AI/Tech, Business, Personal Growth). Each one compounds with every source you add. You are the curator; the AI is the diligent librarian.

### The three kinds of context it carries

Everything The Curator holds for you is one of three kinds. They look alike — all markdown, all inside your domain folder — and they behave completely differently when something is written to them.

| Kind | What it holds | How it changes | Example |
|---|---|---|---|
| **Compounded knowledge** — the wiki | Entities, concepts and summaries, cross-linked into a graph | **Accumulates** — a new source updates existing pages instead of duplicating them | A page per person, tool and idea across everything you have read |
| **Volatile state** — the standing brief, the handoff, the journal | Where a piece of work stands, per project | **Supersedes** — each save replaces the last, because a resolved blocker must not come back | Where you stopped, what you decided, what to do next |
| **Canonical documents** — foundations, new in v3.59.0 | Architecture, decisions, conventions, roadmap — verbatim | **Replaced whole** — mirrored byte-for-byte from a repository, or written by an agent you asked | The document an agent should not start work without |

**Knowledge accumulates, state supersedes, a canonical document is replaced whole and read verbatim.** That is the sentence to carry into everything below. Put something durable into working state and the next save removes it, and nothing warns you — from the store's point of view, overwriting is correct.

All three sync together and are open to an agent in one call — `get_project_context` hands back the brief, the latest handoff and the project's canonical documents in a single response, so a cold session never needs a second round trip just to see where things stand.

The three kinds are *what* is carried. The three layers below are *who reads it*.

### The three layers, and the one rule that separates them

The same material, grouped by who it is for: **your brain → your team's brain → your agents' brain.** One domain — one folder — holds all three, so they share one sync, one backup, one editor and one bridge to your agents.

```mermaid
flowchart TD
    D[A DOMAIN<br/>one folder · one topic]

    D --> L1[1 · YOUR BRAIN<br/>wiki/<br/>entities · concepts · summaries]
    D --> L2[2 · YOUR TEAM'S BRAIN<br/>a shared wiki, mirrored in<br/>read-only · opt-in]
    D --> L3[3 · YOUR AGENTS' BRAIN<br/>state/<br/>what you are working on<br/>· plus the project's foundations]

    L1 --> A1[ACCUMULATES<br/>a new source makes an existing<br/>page richer, never a duplicate]
    L2 --> A2[ACCUMULATES<br/>collectively, from a cohort]
    L3 --> A3[SUPERSEDES<br/>each save REPLACES the last,<br/>so a solved problem<br/>cannot come back]
```

**Why the third one is different.** Knowledge is additive: everything you learn about a topic is worth keeping. Working state is not — "blocked on the login bug" stops being true the moment you fix it, and a store that merely *added* the fix would leave the stale blocker sitting there beside it. So each save of your working state replaces the one before it. Knowledge grows; state is current or it is worthless.

Layer 3 also holds the third kind of context, a project's **foundations** — its architecture, its firm decisions, its conventions. Those are not volatile and are not merged either: each one is replaced whole and read verbatim, so an agent gets the document rather than a paraphrase of it. → [§13b, Foundations](#documents--the-files-that-travel-with-a-project).

The middle layer is off unless you turn it on, and only the domains you explicitly opt in ever leave your machine.

### A day with the Curator

Nothing below is required on day one. It is the shape of a full day once all three kinds of context are in place.

1. **Morning — you add something.** A PDF you were sent lands in **Ingest**. The model reads it once and writes a summary page plus entity and concept pages, linking them into what is already there. A person mentioned in it already had a page, so that page got deeper rather than a second copy. *(→ [§8](#8-ingest-a-source))*
2. **Midday — you ask.** In **Chat** you ask how this connects to something you read months ago. The answer is built from your own pages and cites them, and you can open any page it names. If the answer is worth keeping, **Save to wiki** turns the thread into pages of its own. *(→ [§9](#9-chat-with-your-brain))*
3. **Afternoon — an agent picks up a build, cold.** You open a new session in whatever tool you are using and say *"resume Lumina."* One call hands the agent your brief, the last handoff — where the work stopped, what is settled, what was already ruled out — and the project's canonical documents, which it has either never read or has not read since they changed. It starts from your architecture rather than from a guess at it. *(→ [§13b](#13b-working-state--carrying-context-between-sessions))*
4. **Evening — it writes down where it got to.** The agent saves the handoff before it stops; the save overwrites, so what you get back tomorrow is current rather than a pile. On a Mac, the optional **menu bar icon** tells you it landed without opening the app. *(→ [§6b](#6b-the-menu-bar-icon-mac-app))*
5. **Whenever you like — it all travels.** One **Sync** click pushes the wiki, the conversations and the state to your own private GitHub repository, and pulls them down on the other machine. *(→ [§15](#15-sync-across-computers))*

Step 3 is the one that used to be impossible. Working state and the wiki already travelled; a project's canonical documents lived only inside a code checkout, so an agent on another machine — or in another tool, or simply started in the wrong folder — could not see them at all.

### Two ways in

Most people arrive for one of these. Both write the same markdown, and neither is a mode you
switch into.

| If you | Start at | And then |
|---|---|---|
| read a lot and want to keep what you read | [§8 Ingest a source](#8-ingest-a-source) | chat with it (§9), see it in Obsidian (§12), share it with a cohort (§15b) |
| work across sessions with agent harnesses | [§13b Working state](#13b-working-state--carrying-context-between-sessions) | add the project's canonical documents, then make capture real (§13c) |
| are just installing it | [§3 Installation](#3-installation) | and [§4](#4-get-your-api-key-gemini-claude-or-openrouter) for the API key |
| want to know what it costs first | [§19 API keys, cost & free tier](#19-api-keys-cost--free-tier) | — |

These are not two products. A book, a thesis or a research programme outlives any one session —
which is the day the second becomes the first's future.

### Where to go deep

| If you want… | Read |
|---|---|
| To add sources and understand what ingest costs and produces | [§8 Ingest a source](#8-ingest-a-source) · [§19 API keys, cost and free tier](#19-api-keys-cost--free-tier) |
| To ask your wiki questions and compile answers back into it | [§9 Chat with your brain](#9-chat-with-your-brain) |
| To build one wiki together with a cohort or team | [§15b Shared Brain](#15b-shared-brain) |
| To carry build context between sessions, tools and machines | [§13b Working state](#13b-working-state--carrying-context-between-sessions) |
| The canonical documents a project is built against | [§13b → Foundations](#documents--the-files-that-travel-with-a-project) |
| The whole product in one document, including what it deliberately does not do | [Product Overview](product-overview.md) |

> 📖 **For the long-form story** of why a second brain matters and how the parts of The Curator fit together philosophically, read **[Knowledge Immortality — Building a Second Brain with The Curator](../research/articles/knowledge-immortality-second-brain.md)**. It's a 15-minute essay covering the Karpathy spark, what markdown gives you, every section of the app in plain language, and the case for *compounding* knowledge. Recommended before you start ingesting.

---

## 1b. Who this is for

The Curator is domain-agnostic. Here are the main profiles who benefit from it:

**Content Creators (Writers, Podcasters, YouTubers)**
You consume hundreds of articles, books, and podcasts, but face a blank page when it's time to create. Ingest all your research — the Curator builds a content assembly line. The graph shows which themes you naturally gravitate toward; clicking an entity shows every source you've read about it.

**Researchers & Academics**
Batch-upload 20+ PDFs on a topic. The Curator extracts all distinct methodologies and authors. Use the graph's visual "Idea Collisions" to identify gaps in the literature — intersections between concepts that no existing paper has yet addressed. The chat synthesises findings across all papers with source citations.

**Executives & Strategists**
Upload reports, competitor analyses, and meeting transcripts. Build an intelligence layer where the most-referenced nodes grow largest, giving you a visual heat map of your knowledge. Query for synthesised strategic answers that bypass recency bias.

**Software Architects & Development Teams**
Ingest architecture decision records, API specs, and post-mortems. New team members can ask *"Why did we choose X over Y?"* and get an answer cited directly from a document written years ago. The Curator becomes a conversational Senior Engineer that never leaves. The documents a build is *governed* by — rather than merely informed by — go in a project's [foundations](#documents--the-files-that-travel-with-a-project) instead, where they are kept verbatim and handed to an agent at the start of every session.

**Medical & Scientific Researchers**
Drop in clinical trial PDFs and papers. The graph reveals hidden intersections — a compound used in one domain showing efficacy in another study — by visually bridging entity nodes across your entire literature corpus.

**Entrepreneurs & Startup Founders**
Feed it customer interview transcripts, investor updates, and market research. Query for synthesised strategic answers grounded entirely in your own collected intelligence, not generic AI output.

**Personal Growth & Self-Analysis**
Ingest journal entries, book highlights, and podcast notes. Query recurring patterns across months of writing. The Curator provides the objectivity of a third party on your own thinking.

### Brains that hold numbers and technical knowledge *(v3.98.0)*

A brain earns its value over years, and it has to hold more than ideas from articles: how a company evolved from one year to the next, what was charged, what was agreed, how a product is built. Since v3.98.0 a source full of figures, code names or tables keeps them, exactly as written, in a **Key Facts** section ([what ingest keeps](#what-ingest-keeps-from-a-document-full-of-numbers-or-technical-detail)).

| Brain | What you ingest | What you can ask later |
|---|---|---|
| A company or team brain | Annual plans, budgets, quarterly results, price lists | "What did the Pro tier cost in 2026, and in 2027?" |
| A product brain | Architecture documents, specs, API references, decision records | "Which port does the search service use, and why did we pick Postgres?" |
| Consultants and freelancers | Proposals, rate cards, contract terms | "What day rate and payment terms did we agree with this client?" |
| Researchers | Results sections, measurement tables, lab reports | "What was the measured error at 40 °C?" |
| Teaching and training | Syllabi, schedules, pricing per run of a course | "How much does a run with 14 participants earn?" |
| An organisation's Shared Brain | Shared policies, prices, targets, agreed figures | The same exact figure for everyone in the team |

Figures compound across documents: when a follow-up document (next year's report, a changelog) changes a value, the change is added to the existing company or product page with its year or version, and the earlier value stays. One limit to know before relying on it: cheaper models keep fewer facts than stronger ones.

→ See [docs/use-cases.md](use-cases.md) for detailed workflows for each profile.

---

## 1c. Nothing here is locked to one AI, one tool, or one company

The Curator is deliberately **harness-, agent- and LLM-agnostic**. Portability is not a side benefit; it is the point. Your accumulated context should never be trapped inside whichever assistant you happened to use last year.

```mermaid
flowchart TD
    subgraph N["✅ NEUTRAL — yours, in open formats"]
        direction TB
        N1[YOUR WIKI<br/>plain markdown in a folder you chose<br/>no database · no export step<br/>open it in Obsidian or any editor]
        N2[YOUR WORKING STATE<br/>markdown + append-only JSONL<br/>built to survive a change of<br/>session, harness, model or machine]
        N3[YOUR SYNC<br/>your own private GitHub repo<br/>no Curator server · no Curator account]
        N4[THE MCP BRIDGE<br/>stdio JSON-RPC child process<br/>ANY MCP client can drive it<br/>works with the web app closed]
        N5[YOUR MODELS<br/>Gemini · Anthropic · OpenRouter<br/>change provider whenever you like]
    end

    subgraph S["⚠️ HARNESS-DEPENDENT — activation belongs to the harness"]
        direction TB
        S1[THE TWO SKILLS<br/>the writing ports anywhere;<br/>whether a harness SWITCHES ONE ON<br/>is that harness behaviour<br/>— opencode did 4 of 4,<br/>Claude Code headless 0 of 4;<br/>the entry-file block is the neutral fix]
    end

    subgraph F["🔒 NOT AVAILABLE YET"]
        direction TB
        F1[LOCAL MODELS<br/>the Settings row exists<br/>and is marked unavailable]
    end
```

**What that buys you, concretely:**

| If you… | You are not blocked, because… |
|---|---|
| Switch from one AI assistant to another | The bridge is a **protocol**, not an integration. Any MCP client can spawn it and read your wiki and working state. |
| Stop using The Curator entirely | Your knowledge is markdown files in your own folder. Nothing to export; they're already readable. |
| Change AI provider | Three providers ship today, and swapping is a Settings choice. Your wiki doesn't care which one wrote it. |
| Work across several machines | Sync is your own private GitHub repository. No account with us, and nothing of yours passes through us. |
| Move a coding session to a different tool | Working state is plain markdown and JSONL, designed for exactly that move. |
| Start a session on a machine that has never checked the repository out | A project's canonical documents travel with it as foundations, so they are readable without a checkout. |

**And what is *not* yet neutral — said plainly, because an overclaim would be worse than the gap:**

- **The two agent skills are portable prose. Whether a harness *activates* one is a property of the harness, not of the skill and not of Claude.** Their text has no vendor-specific logic, so it works anywhere you can paste it. Two things in the packaging are Claude Code's conventions rather than anything universal — the `allowed-tools:` header uses its tool-naming scheme, and the documented install location is its skills folder — and the build script strips both when it renders the neutral form. Activation is the part nobody can promise for you: measured, **opencode** loaded `curator-continuity` natively and ran it as its **first action in 4 of 4 runs**, while **Claude Code headless never activated it at all** with the same skill installed and listed.
- **The practical consequence, and the mechanism that fixes it.** Reading working state over MCP is pure protocol and works in any MCP client. Saving is a discipline someone has to give the agent, and an installed skill only gives it if the harness reaches for the skill — which is why an agent on Claude Code saved in **0 of 4** headless runs with the skill alone. The harness-neutral mechanism is prose, not a file format: paste the block **Copy agent instructions** hands you into the file your harness already loads every session, which took Claude Code headless to **3 of 4** and changed nothing on opencode, where the skill already fired. → [§ 13b, Making sure your agent actually does it](#making-sure-your-agent-actually-does-it).
- **What the measurement does not show.** Four runs per arm is a shape, not a rate; it was headless sessions only, one task, one model, two harnesses. Interactive Claude Code was not measured, and save *quality* was not judged. → [the full table and its limits](working-state.md#activation-put-the-discipline-where-the-harness-cannot-skip-it).
- **The neutral form is generated, never hand-copied.** A second, hand-maintained copy of a long playbook would be the worst possible place for two documents to drift apart, because these files are read by *models* — two copies would not merely disagree, they would instruct two agents to behave differently. So the neutral version is **derived** from the same single source: the same prose, with the Claude Code-specific frontmatter stripped and the tool names de-prefixed.
- **Local models are not available today.** The provider row is visible in Settings and marked unavailable. The OpenRouter connection speaks an OpenAI-*compatible* protocol — that is the name of a wire format, **not** OpenAI support — which is the groundwork that makes local runtimes a natural later addition rather than a rewrite. When it ships, this guide will say so.

> A note on skill portability: an open format existing is not the same as every tool implementing it the same way. Installing a skill elsewhere may be a manual step, and a host that loads it may still not reach for it on its own — which is what the entry-file block is for.

---

## 2. What you need before you start

| Requirement | What it is | Where to get it |
|-------------|-----------|-----------------|
| A computer running macOS, Windows, or Linux | See the platform notes below | — |
| An AI provider API key | Powers ingest, chat, and AI-assisted Wiki Health | [Google Gemini](https://aistudio.google.com/app/apikey) (free tier exists, paid is very cheap) **or** [Anthropic Claude](https://console.anthropic.com/) (paid only) |
| Obsidian (optional) | Visualises the knowledge graph | Free at [obsidian.md](https://obsidian.md) |
| Node.js (the current LTS recommended, 18 is the minimum) | Runtime that powers the local server | **Not needed for the Mac app** — it ships with its own. For the browser install: auto-installed on Mac by the one-line installer, and **on Windows by the one-line installer too** (it keeps its own private copy). On Linux install it yourself from [nodejs.org](https://nodejs.org) |
| git | Downloads the app and applies updates | **Not needed for the Mac app.** Installed for you by the Mac one-line installer and — privately, as its own copy — by the Windows one-line installer. On Linux install it yourself ([git-scm.com](https://git-scm.com) or your package manager) |

### Two ways to run it — and they are the same program

There is a **Mac app**, a **Windows app** and the original **browser install**. They are not separate products and not a fork: one codebase, one release, several shells. Each app is a window wrapped around the identical server the browser install runs, so **every screen in this guide looks the same in all of them**. The Windows app follows the Mac app's column below; where it differs, [windows-app.md](windows-app.md) says so.

Exactly four things genuinely differ — how it launches, how it updates, where its data lives, and how it starts the MCP bridge. Each is called out where it comes up, and there is a summary in [§3b](#3b-the-mac-app-and-the-browser-install).

| | **The Mac app** | **The Windows app** | **The browser install** |
|---|---|---|---|
| What you get | A download you open and drag to Applications | A setup program you download and open | A folder on your disk running a local server |
| Platforms | macOS only | Windows 10 and 11, 64-bit (x64) | macOS, Windows, Linux |
| Node.js and git | Bundled Node.js; git from macOS | Both bundled — nothing to install | Installed for you on Mac and Windows by the one-line installers; on Linux you install them |
| Where the UI appears | Its own window, with its own title bar | Its own window | A tab at `http://localhost:3333` |
| Updating | **The app installs its own updates** from **Settings**, or the **The Curator → Check for Updates…** menu — which since v3.41.0 opens its own small progress window | **The app installs its own updates** from **Settings**, or **Help → Check for Updates…** | Applied in place from **Settings**, or `git pull` (on Windows: also the one-line installer again) |
| Your data lives in | `~/Library/Application Support/The Curator/` | `%LOCALAPPDATA%\TheCurator\App` | Your install folder (default `~/the-curator/`) |
| Status today | **Preview.** No Apple identity yet, so macOS asks you to allow it once — on the **first** install only | **New.** Not code-signed yet, so Windows shows "Windows protected your PC" once — **More info → Run anyway** | Mature, fully supported, and **not** being retired |

### Platform support

| Platform | Mac app (`.dmg`) | One-line installer | Manual setup |
|---|---|---|---|
| **macOS** | ✅ Preview — see [§3](#the-mac-app-macos-only) | ✅ Recommended (`install.sh`, in Terminal) | ✅ Works |
| **Linux** | ❌ | ❌ — the Mac script checks for Darwin | ✅ Works (`CURATOR_NO_OPEN=1 npm start`) |
| **Windows** | ✅ **The Windows app** (`.exe`, recommended) — see [Windows: the Windows app](#windows-the-windows-app-recommended) | ✅ Also supported (`install.ps1`, in PowerShell) — see [Windows: one-line installer](#windows-one-line-installer) | ✅ Works for technical users (you install Node and git yourself) |

**Which one to pick, in one line per computer:**

| Your computer | Install | Guide |
|---|---|---|
| **Mac** | The Mac app | [§3 → The Mac app](#the-mac-app-macos-only) · [mac-app.md](mac-app.md) |
| **Windows** | The Windows app (recommended), or the one-line browser installer | [windows-app.md](windows-app.md) · [install-windows.md](install-windows.md) |
| **Linux** | Manual install, or let your coding agent do it | [Manual setup](#manual-setup-alternative--linux-or-technical-users-on-mac-and-windows) · [§20](#20-install-with-a-coding-agent) |

> There is no Linux *app*: on Linux The Curator is a local server you open in your browser. The Mac installer builds a `.app` Dock launcher; the Windows one-line installer makes two shortcuts, **The Curator** and **Stop The Curator**. The Curator's *core* (Express + Node) is fully cross-platform. The **Choose folder** picker in Settings → Knowledge base opens on macOS, on Windows (Windows' own folder dialog, in the app and in the browser install) and on Linux (with `zenity`, `kdialog` or `yad`); wherever it cannot open, paste the folder's path instead, or set `DOMAINS_PATH`. **Install for me** (MCP bridge) works on macOS and, for Claude Desktop only, on Windows. Everything else — ingest, chat, wiki, MCP, sync, Health — works identically on every platform.

> **Prefer a coding agent?** A Claude-Code-style CLI agent can do the install on any platform for you — see [§20 Install with a coding agent](#20-install-with-a-coding-agent).

---

## 3. Installation

**The quickest way: download the app for your computer.** Each link gives the newest version
(from version 4.1.0 on), and the three steps for each are just below.

| Your computer | Download | Steps |
|---|---|---|
| **Windows** 10 or 11 | **[The Curator for Windows](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe)** | [Windows: the Windows app](#windows-the-windows-app-recommended) |
| **Mac with an Apple chip** (M1 and later) | **[The Curator for Mac (Apple chip)](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-AppleSilicon.dmg)** | [The Mac app](#the-mac-app-macos-only) |
| **Mac with an Intel chip** | **[The Curator for Mac (Intel chip)](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-Intel.dmg)** | [The Mac app](#the-mac-app-macos-only) |
| **Linux** | No app: the browser install | [Manual setup](#manual-setup-alternative--linux-or-technical-users-on-mac-and-windows) |

Not sure which Mac you have? Apple menu → **About This Mac**: *Chip: Apple M…* or *Processor: Intel…*.

### The Mac app (macOS only)

| Your Mac | Download |
|---|---|
| **Apple chip** (M1, M2, M3, M4 …) | **[The Curator for Mac with Apple chip](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-AppleSilicon.dmg)** |
| **Intel chip** | **[The Curator for Mac with Intel chip](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-Intel.dmg)** |

**Which Mac do I have?** Apple menu (the apple, top-left) → **About This Mac**. *Chip: Apple M…*
means an Apple chip; *Processor: Intel…* means Intel.

| Step | What you do | What you see |
|---|---|---|
| 1 | Open the downloaded file and drag **The Curator** into **Applications** | A window with the app and an Applications folder side by side |
| 2 | Open **The Curator** from Applications | macOS stops it the first time. Click **Done** |
| 3 | **System Settings → Privacy & Security**, scroll to **Security**, click **Open Anyway**, confirm, then open The Curator again | The app opens. macOS remembers your answer |

The links always download the newest version (they work from version 4.1.0 on; every file of every
version is on the [Releases page](https://github.com/talirezun/the-curator/releases)). Why macOS
asks, and what to do if it says something else:

> ⚠️ **It is a preview, and it carries no Apple developer identity yet.** The app is
> **ad-hoc signed** — its contents are sealed, so macOS can tell it has not been
> tampered with, but there is no certificate behind that seal and it is not
> notarized, so macOS cannot tell you *who* built it. An Apple Developer enrolment is
> in progress. Until it completes, macOS **refuses to open the app the first time**.
> That is expected, not a fault, and you allow it once:
>
> 1. Open the app. macOS says it cannot verify the developer — click **Done**.
> 2. Go to **System Settings → Privacy & Security**, scroll down to **Security**, and
>    click **Open Anyway** next to the message about The Curator.
> 3. Confirm. It opens normally from then on.
>
> Don't leave a long gap between steps 1 and 2 — that button only appears for a while
> after a blocked launch. On macOS Ventura and Sonoma (13–14) the older right-click →
> **Open** → **Open** still works. On Sequoia (15) and later it does not.
>
> **What is actually known here:** the app's signature state has been checked with
> Apple's own `syspolicy_check`, which reports exactly one remaining problem —
> notarization. Nobody has yet launched a quarantined copy of a current build to
> watch which dialog macOS puts up, so the three steps above are inferred from that
> signature state rather than observed. If you see something different, that is worth
> [reporting](https://github.com/talirezun/the-curator/issues).
>
> **If macOS instead says the app *"is damaged and can't be opened"*** and offers no
> **Open Anyway** at all, you have a build from `v3.30.0` or earlier. Those shipped
> with a *broken* signature, which is a different and worse Gatekeeper class. Download
> a build from `v3.31.0` or later.
>
> The Intel build is produced by the same automated build but **has never been run on
> Intel hardware** — there is no Intel Mac to run it on. If you are on an Intel Mac,
> anything odd is worth reporting.

The app **does not need Node.js** and does not need the Terminal. It keeps its data in
`~/Library/Application Support/The Curator/`.

**You only download it once.** After that the app updates
itself — [§16 → Version and updates](#version-and-updates).

**Already using the browser install?** Nothing is converted and nothing is moved — see
[§3b → Moving an existing wiki into the app](#moving-an-existing-wiki-into-the-app).

### One-command installer (recommended)

Open **Terminal** (search for it in Spotlight) and paste this single command:

```bash
curl -fsSL https://raw.githubusercontent.com/talirezun/the-curator/main/install.sh | bash
```

The installer handles everything automatically:

1. Detects whether Node.js and git are installed — installs them if missing
2. Downloads the project into `~/the-curator`
3. Installs all dependencies
4. Builds **The Curator.app** for your Dock

When it finishes, the app opens automatically in your browser. A **Getting started** panel appears in the corner on first launch. It asks which of two things you are setting up — a second brain, or memory for your agents — and then walks you through the steps that path actually needs. It doesn't block anything — see [§5](#5-first-run--the-getting-started-panel).

> ⚠️ **Pin The Curator to your Dock manually.** The installer puts **The Curator.app** inside `~/the-curator/` but does **not** add it to your Dock automatically. Open Finder → `~/the-curator/` → drag **The Curator** icon down into your Dock. From now on, one click launches everything.

> You only need to run the install command **once**. After that, click The Curator in your Dock to launch the app.

### Windows: the Windows app (recommended)

A normal Windows program in its own window. It carries its own runtime **and its own git**, so Sync works with nothing else installed. The full guide is **[windows-app.md](windows-app.md)**; this is the short version.

| Step | What you do |
|---|---|
| 1. Download | **[Download The Curator for Windows](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe)** (64-bit Windows 10 or 11) and open the downloaded file. The link always gives the newest version (from version 4.1.0 on) |
| 2. Allow it | The blue **"Windows protected your PC"** screen appears because the app is not code-signed yet: click **More info**, then **Run anyway** |
| 3. Install | **Welcome → Next**, wait, then **Finish** with **Run The Curator** ticked. No administrator prompt, no folder to choose |
| 4. Use it | The app opens and its [Getting started panel](#5-first-run--the-getting-started-panel) takes over |

| | Where |
|---|---|
| The program | `%LOCALAPPDATA%\Programs\The Curator` (replaced by updates) |
| Your notes, keys and settings | `%LOCALAPPDATA%\TheCurator\App` (never touched by an update or an uninstall) |
| Updates | **Settings → General → Software update → Check for updates**, or **Help → Check for Updates…**: it downloads, checks, installs and reopens ([details](windows-app.md#updating)) |
| Tray icon | Optional, in **Settings → General → Tray icon** ([details](windows-app.md#the-tray-icon)) |
| Claude Desktop | One click: **Projects → Connect an agent harness → Set it up for me**, or with Pro on **Settings › Agents → Install for me** ([details](windows-app.md#connecting-claude-desktop-one-click)) |
| Uninstall | **Settings → Apps → Installed apps → The Curator → Uninstall**; your data stays ([details](windows-app.md#uninstalling)) |

Already using the one-line installer? Both can be installed at once; [windows-app.md § Switching from the browser install](windows-app.md#switching-from-the-browser-install) shows how to open your existing notes in the app.

### Windows: one-line installer

In a hurry, or handing this to students? The one-page handout is [Install The Curator on Windows](install-windows.md).

For people on their own Windows 10 or 11 PC. You copy **one command**, paste it into PowerShell, press Enter, and wait a few minutes. The app opens in your browser and its own [Getting started panel](#5-first-run--the-getting-started-panel) takes over. You do not need to install Node.js or git first, and you do not need administrator rights.

**Step 1 — open PowerShell** (not Command Prompt):

| Do this | You should see |
|---|---|
| Click **Start** (or press the Windows key) | The Start menu |
| Type `PowerShell` | **Windows PowerShell** in the results |
| Click **Windows PowerShell** | A window with a **blue** background and a prompt starting with `PS` |

> ⚠️ Use **Windows PowerShell**, not **Command Prompt** (`cmd`, the black window). The command below only works in PowerShell. If the prompt does not start with `PS`, close the window and open the right one.

**Step 2 — paste the command and press Enter:**

```powershell
irm https://raw.githubusercontent.com/talirezun/the-curator/main/install.ps1 | iex
```

To paste: **right-click** inside the PowerShell window (that pastes whatever you copied) or press **Ctrl + V**. Then press **Enter**.

**Step 3 — wait.** It takes about **2 to 5 minutes**, depending on your connection and your antivirus. The installer prints plain-language progress as it goes:

| What it is doing | What you will see |
|---|---|
| Telling you the plan | A short banner: what will happen, where, and roughly how long |
| Checking your PC | Step 1 of 7. A quick check of Windows (10 version 1809 or newer, or 11; 64-bit), free disk space (about 500 MB) and your connection. If The Curator is already running, you see "The Curator is running; stopping it for the update (it starts again at the end)." |
| Downloading its own Node.js and git | Steps 2 and 3 of 7: progress lines such as "Unpacking…" and "… is ready." Each download is checked against a fixed checksum; if one does not match, it stops and says so |
| Downloading The Curator | Step 4 of 7. The app is placed in `%USERPROFILE%\the-curator` |
| Installing the app's parts | Step 5 of 7: "This can take a minute or two…". A quieter stretch with no output; this is the slowest step, so do not close the window |
| Making the icons | Step 6 of 7: "Added to …" for your Desktop and for the Start menu folder |
| Starting the app | Step 7 of 7. Your browser opens The Curator at `http://localhost:3333` (or the port you set, see below). A green banner says **"Done. The Curator is installed."**, then: "Next time, double-click 'The Curator' on your desktop. To stop it, double-click 'Stop The Curator'." and where your notes are kept |

When it finishes, the **Getting started** panel appears in the browser. From here, follow [§4 (API key)](#4-get-your-api-key-gemini-claude-or-openrouter) and [§5](#5-first-run--the-getting-started-panel).

**The two icons** (each appears twice, so four shortcuts: on the Desktop, and in the Start menu folder **The Curator**)

| Icon | Where | What it does |
|---|---|---|
| **The Curator** | Desktop, and Start menu → **The Curator** → **The Curator** | Starts the app if it is not already running, then opens it in your browser. If it is already running, it just opens the browser |
| **Stop The Curator** | Desktop, and Start menu → **The Curator** → **Stop The Curator** | Stops the app. A small message confirms: "The Curator has stopped." (or "The Curator was not running.") |

**Day to day**

| You do… | What happens |
|---|---|
| Double-click **The Curator** | The app starts (no console window appears) and your browser opens. Allow up to about 45 seconds the first time after a reboot |
| Close the browser tab | The app **keeps running** in the background at near-zero CPU. Double-click **The Curator** to open it again |
| Double-click **Stop The Curator** | The app stops. Do this when you want it fully off — and **not in the middle of an ingest**, because stopping loses the rest of a document you have already paid to have read |
| Restart your PC | The app is stopped. Double-click **The Curator** to start it again |

There is no Stop button inside the app itself, on any platform. On Windows, **Stop The Curator** is what quitting is on a Mac.

**Updating.** Either press **Update** in the app's **Settings**, or run the same one-line command again in PowerShell. Running it again **repairs and updates** the install: it re-downloads anything missing, brings the app up to date, recreates the icons, and **restarts The Curator if it was running** (it stops it first, because its files change). It **never touches your knowledge, your `.env` file or your saved settings**. If you have edited The Curator's own program files, the installer leaves them exactly as they are and does not update (it says so in yellow); a file that is merely missing is put back.

**If you use a different port.** The Curator uses port 3333. If you put a line such as `PORT=3334` in the `.env` file in `%USERPROFILE%\the-curator` (or set a `PORT` variable in Windows), the icons use that port instead; a `PORT` set in Windows wins over the `.env` file.

**Where your data lives**

| What | Where |
|---|---|
| Your knowledge (all domains, wiki pages, conversations) | `%USERPROFILE%\the-curator\domains` — open this folder in [Obsidian](https://obsidian.md) as a vault to see the graph |
| The app itself | `%USERPROFILE%\the-curator` |
| The private Node.js and git the installer downloaded | `%LOCALAPPDATA%\TheCurator\runtime` (nothing is added to your system PATH) |
| The logs, if something goes wrong | `%LOCALAPPDATA%\TheCurator\logs\server.log` for the app (the previous run is kept as `server.log.1`) and `%LOCALAPPDATA%\TheCurator\logs\install.log` for the installer |

Type `%USERPROFILE%\the-curator\domains` into the address bar of File Explorer to jump straight to your knowledge folder.

**Connecting Claude Desktop.** Once the app is running: **Projects → Connect an agent harness → Set it up for me** (or, with Pro on, **Settings › Agents → Agent harnesses → Install for me**) writes The Curator's entry into Claude Desktop's settings file (new on Windows in v3.86.0, labelled "New on Windows — tell us if it works"). Quit Claude Desktop fully first (system tray → Quit); the app will not write the file while it runs. Details, and what every refusal means, are in [§13](#13-three-ways-to-talk-to-your-knowledge-chat--obsidian--mcp). For other tools on Windows, copy the entry from the same screen and paste it in yourself.

**Windows security messages you might meet**

The installer is a PowerShell command, not a downloaded `.exe` file, so you should **not** see the blue "Windows protected your PC" (SmartScreen) screen. Two things can still appear:

| You see | What it means | What to do |
|---|---|---|
| A Windows Security / Defender notice while it installs, or the install is slower than expected | Defender is scanning the many small files being unpacked. This is normal and only slows things down | Wait. Do not close the window |
| Your antivirus (Defender or another product) **blocks or removes** a file such as `node.exe` | Some security products, especially on work or school PCs, distrust unfamiliar programs that start in the background | Allow the folder `%LOCALAPPDATA%\TheCurator` in your antivirus, then run the one-line command again. On a managed PC, ask your IT department |

**Troubleshooting**

| Symptom | What to do |
|---|---|
| `irm : The term 'irm' is not recognized…` | You are in **Command Prompt** (`cmd`), not PowerShell. Close it and open **Windows PowerShell** (Start → type `PowerShell`) |
| "Running scripts is disabled on this system" | The one-line command is **not** affected (it is not a script file). The icons are not affected either: they start PowerShell with `-ExecutionPolicy Bypass`. But if your **organisation's policy** blocks scripts, the installer stops with "Your organisation's settings block PowerShell scripts on this PC" and you need your IT department |
| "PowerShell is locked down here ('Constrained Language Mode')" | Your work or school has locked PowerShell down, which blocks installers like this one. Ask your IT department to install The Curator, or use a personal PC |
| "needs 64-bit Windows" or "This version of Windows is too old" | The Curator needs 64-bit Windows 10 (version 1809 or newer) or Windows 11. Run Windows Update; a 32-bit PC cannot run it |
| "There is not enough free disk space on drive …" | About 500 MB is needed. Empty the Recycle Bin or delete large downloads, then run the command again |
| "This PowerShell runs as … but … is signed in to Windows" | You opened PowerShell with "Run as administrator" using a different account than the one you are signed in with. Close it, open PowerShell normally and paste the command again |
| "could not be replaced because a program is still using it" | Another program is using The Curator's Node.js, for example **Claude Desktop** (it runs the My Curator connection). Quit it (right-click its icon near the clock → Quit), then run the command again |
| The command does nothing, or says it cannot be downloaded / connect | Check your internet connection, then run the command again. Running it again is safe |
| A download failed or a checksum did not match | Run the command again. If it keeps happening, the network is altering the download (a hotel, school or company network); try another network |
| You are behind a company or school proxy | The installer uses your Windows proxy settings. If it still fails, ask your IT department to allow `raw.githubusercontent.com`, `github.com` and `nodejs.org` |
| The installer stops with a red **"The installation stopped."** banner | It says "What happened" and "What to do", and "Nothing you had before was deleted." Below is a block between "----- copy from here -----" and "----- copy to here -----": copy it and send it to whoever helps you. Then run the command again, which fixes a half-finished install |
| **The Curator** icon does nothing / the page does not open | Double-click **The Curator** again and wait up to a minute. If the page still does not open, read the end of `%LOCALAPPDATA%\TheCurator\logs\server.log`, or run the one-line command again |
| "Port 3333 is already used by another program" | The message names the program. Close it, or if it is a second copy of The Curator double-click **Stop The Curator** first. Still stuck: add `PORT=3334` to the `.env` file in `%USERPROFILE%\the-curator` (open it in Notepad), save, and double-click **The Curator** again |
| "Windows does not allow The Curator to use port …" | Windows sometimes reserves a block of ports for Hyper-V, WSL or Docker. Add a different port, such as `PORT=3456`, to the `.env` file as above |
| The message box says `node.exe` is missing, or "Windows or your antivirus blocked it" | Your antivirus probably removed or blocked it (see above). In Windows Security → Virus and threat protection → Protection history, allow `node.exe`, then run the one-line command again: it re-downloads what is missing |
| "The Curator is taking longer than usual to start" | Wait a minute and double-click **The Curator** again; if it still does not open, restart your PC |
| An update from Settings fails | Run the one-line command again; it updates the app the same way and explains any problem in words |
| The installer says some files "were changed on this PC, so they were left exactly as they are" | You (or a tool) edited The Curator's own program files, so it will not overwrite them or update. Your notes are unaffected. To update anyway, rename the `the-curator` folder, run the command again, and copy your old `domains` folder into the new one |
| The folder `the-curator` already exists but is not The Curator | The installer stops and names the folder rather than touch it. Rename or move that folder, then run the command again |

**Uninstalling.** Nothing is installed system-wide, so removal is deleting folders:

1. Double-click **Stop The Curator**.
2. **Back up `%USERPROFILE%\the-curator\domains` first** — that folder is your knowledge, and deleting `the-curator` deletes it. Copy it somewhere safe (or into Obsidian's vault location) before you continue.
3. Delete the **The Curator** and **Stop The Curator** icons from the Desktop, and the **The Curator** folder from the Start menu (it holds the same two icons).
4. Delete the folder `%LOCALAPPDATA%\TheCurator\runtime` (the browser install's private Node.js and git) and `%LOCALAPPDATA%\TheCurator\logs`. **If the [Windows app](#windows-the-windows-app-recommended) is not installed**, you can delete the whole `%LOCALAPPDATA%\TheCurator` folder instead; if it is, never do that, because the app keeps its notes, keys and settings in `%LOCALAPPDATA%\TheCurator\App`.
5. Delete the folder `%USERPROFILE%\the-curator`.

### Manual setup (alternative — Linux, or technical users on Mac and Windows)

If you prefer to set things up yourself, or you're on Linux. **You need git and Node.js first** (the current Node LTS is recommended; 18 is the minimum). On Windows, the [one-line installer](#windows-one-line-installer) above is the easier route.

```bash
# 1. Clone the project
git clone https://github.com/talirezun/the-curator.git
cd the-curator

# 2. Install dependencies
npm install

# 3. Start the server
CURATOR_NO_OPEN=1 npm start               # Linux (npm start runs `node src/server.js`)
# Windows PowerShell, if you set it up by hand:
# $env:CURATOR_NO_OPEN=1; npm start
```

Open **http://localhost:3333** in your browser. The Getting started panel will guide you through the rest. To stop the server, press **Ctrl + C** in that terminal.

**Linux specifics**

- Set `CURATOR_NO_OPEN=1` to stop the server trying to open a browser for you (it still binds to `localhost:3333`; just open it manually).
- Set `DOMAINS_PATH=/path/to/your/knowledge` if you want your wiki folder somewhere other than `~/the-curator/domains`. The folder picker works on macOS and, since v3.87.1, on Windows (Windows' own folder dialog); on Linux (since v3.89.1) it uses `zenity`, `kdialog` or `yad` if one is installed, and if it cannot open you can paste the folder's full path into the field that appears, and the env var works on every OS. If you've also set a folder in **Settings → Knowledge base**, that value takes priority over `DOMAINS_PATH`, and the My Curator MCP now resolves it the same way. (If you use the MCP, press **Install for me** again after changing the knowledge base folder — Settings → MCP bridge → Agent harnesses — so Claude Desktop picks up the new location too; the old setup wizard was retired in v3.85.0. See [mcp-user-guide.md](mcp-user-guide.md).)
- Updating the app on Linux: stop the server, run `git pull && npm install` from the `the-curator` directory, then start it again. (On Windows with the one-line installer, press Update in Settings or run the one-line command again.) See [§16 → Version and updates](#version-and-updates) for how updating works on macOS, where it is a button in Settings.

> For the Mac Dock app (double-click to launch, no Terminal needed), see **[docs/mac-app.md](mac-app.md)**.

---

## 3b. The Mac app and the browser install

Both are supported, both are current, and **neither is a legacy path**. This section
is the map: what the two shells share, the four things that genuinely differ, and — if
you already have a wiki — what happens to it.

### What you are actually running, either way

The Curator is a **local server**. Everything you see is a web page served from your
own machine. The Mac app puts that page in its own window; the browser install puts it
in a browser tab at `http://localhost:3333`.

```mermaid
flowchart TD
    subgraph A["The Mac app"]
        A1["The Curator.app<br/>one window, one process"] --> A2["The Curator server<br/>running inside it"]
    end
    subgraph B["The browser install"]
        B1["Dock launcher<br/>or a terminal"] -->|starts| B2["The Curator server<br/>node src/server.js"]
        B2 --> B3["Your browser<br/>localhost:3333"]
    end
    A2 --> D[("domains/<br/>plain markdown")]
    B2 --> D
    O["Obsidian"] --> D
    M["Claude Desktop<br/>Claude Code · Cursor"] -->|MCP| D
```

Notice where your knowledge sits. **`domains/` is a folder of ordinary markdown files,
and nothing in that picture owns it.** The app, the server, Obsidian and your MCP
client are separate things reading the same folder. That single fact is why every
question below has a reassuring answer.

**The screens are the same page in all three shapes** — the Mac app, the Windows app and the
browser install (the local server on `localhost:3333`). So is the **Pro** switch on the rail
(v4.2.0, [§7c](#7c-simple-and-pro)): each computer remembers its own setting, and on one computer
the window and a browser tab on the same install agree, because the setting is kept by the server, not the browser.

### The four things that genuinely differ

Everything else — every view, every button, every keyboard shortcut, the wiki format,
Personal Sync, Shared Brain, Wiki Health, working state — is identical, because it is
the same code.

| | The Mac app | The browser install |
|---|---|---|
| **1 · How it launches** | Open it from Applications or the Dock. It opens **its own window**; no browser tab is opened, and the address it uses is chosen fresh each launch rather than being a fixed `localhost:3333`. | The Dock launcher (or `node src/server.js`) starts the server and opens your browser at `http://localhost:3333`. |
| **2 · How it updates** | **Settings → General → Check for updates → Download and install.** The app fetches a new copy of itself, checks it, swaps it in and restarts — with no Gatekeeper prompt. The git-based update does not apply and refuses. See [§16 → Version and updates](#version-and-updates). | **Settings → General → Check for updates** replaces the source in place (`git` + `npm install`), then restarts. |
| **3 · Where its data lives** | `~/Library/Application Support/The Curator/` — settings, sync configuration, and the default `domains/` folder. | Your install folder, default `~/the-curator/`. |
| **4 · How the MCP bridge starts** | Through a small launcher the app writes for itself on every start. Because of that, **moving your knowledge folder no longer makes the Claude Desktop entry go stale.** | Through a direct command naming your Node binary, the bridge script, and your knowledge folder path — so moving that folder *does* make it stale: the tool's row in **Settings → MCP bridge → Agent harnesses** then reads **needs an update**, and **Install for me** fixes it. |

Two things that follow from #3 and are worth knowing:

- **The two installs do not share anything.** They have separate settings, separate API
  keys and separate sync configuration. They only meet if you deliberately point them at
  the same knowledge folder — which is supported, with one rule and one surprise. See
  [§16 → Two installs, one knowledge folder](#two-installs-one-knowledge-folder).
- **The application log is in the same place for both:**
  `~/Library/Logs/The Curator/curator.log`.

### Moving an existing wiki into the app

```mermaid
flowchart TD
    A["Your wiki today<br/>domains/ — plain markdown"] --> B["Install the Mac app"]
    B --> C["Settings › Knowledge folder<br/>point it at your existing domains/"]
    C --> D["Settings › AI model & keys<br/>paste your key again"]
    D --> E["Projects → Connect an agent harness<br/>set up your agents"]
    E --> F["Everything back:<br/>same pages, same graph, same history"]
    A -.->|"never copied, never converted,<br/>never moved"| F
```

Three steps, all of which are buttons that **already exist**. There is no import, no
conversion and no database rebuild, because there is no database — pointing the app at
the folder *is* the migration.

**Where the button is.** Step one has two entrances and you will meet whichever you
reach first. On the **Domains** view the sidebar carries **Use existing folder** on
every state of that screen, and the *"No domains here yet"* card carries it too. In
**Settings › Knowledge folder** the same thing is called **Choose folder**. They do the
same job.

> ⚠️ **The one mistake worth naming in advance: pick the folder that CONTAINS your
> domains, not a domain.** Full explanation, and what an empty list actually means,
> in [§16 → Knowledge folder](#knowledge-folder--where-your-domains-live).

| ✅ Comes across untouched | ⚠️ You redo once | ❌ Does not happen |
|---|---|---|
| Every wiki page, entity, concept and summary | Paste your API key again | Nothing is copied to a new location |
| All your domains | Reconnect Personal Sync, if you use it | Nothing is converted to another format |
| Chat history and conversations | Press **Connect an agent harness** in Projects (or, with Pro on, **Install for me** in Settings › Agents), if you use it | No file is deleted or rewritten |
| Working state (agent handoffs) | | Your browser install is not modified or removed |
| Your Obsidian vault and graph colours | | |

> **On Windows it is the same three steps in the Windows app.** The browser install's folder is
> `%USERPROFILE%\the-curator\domains`; double-click **Stop The Curator** first, so only one of them
> writes to it. Reconnecting Sync to the same repository carries on with the browser install's sync
> history rather than starting a second one. The whole walk-through:
> [windows-app.md § Switching from the browser install](windows-app.md#switching-from-the-browser-install).

**There is no automatic first-launch import, deliberately.** The app does not go looking
for an existing install; it starts empty and waits for you to point it somewhere. So on
first launch you will see an empty app with no domains — that is the expected state, not
a fault, and the fix is the first step above.

**Why credentials do not come across, deliberately.** Copying API keys and sync tokens
automatically would mean new code that reads three secret files from one place and
writes them to another — code that runs exactly once per user, is very hard to test in
the shapes that matter, and fails in the direction where a secret ends up somewhere
nobody intended. Re-pasting a key takes about thirty seconds and uses a screen you have
already used. That trade was made on purpose, and it is
[D11](desktop-app-decisions.md#d11--credentials-do-not-migrate).

**Why the Claude Desktop entry has to be updated.** The Claude Desktop entry names the bridge by an
absolute path, and the app's bridge is somewhere different from your checkout's. Open
**Settings › Agents**; the agent's row reads **Needs you**, and **Fix** walks you through it (with
Pro on, **Agent harnesses → Install for me** rewrites just that entry). See
[mcp-user-guide.md](mcp-user-guide.md).

> **The honest reassurance, and it is a structural one rather than a promise:**
> The Curator has no lock-in to break. Your knowledge is markdown in a folder you
> chose, synced to a GitHub repository you own. If you dislike the app, the browser
> install still opens the same folder — and it remains the only option on Windows and
> Linux.

Every decision behind the Mac app — with its reasoning, its evidence, and a status
saying whether code exists for it yet — is recorded in
[desktop-app-decisions.md](desktop-app-decisions.md).

---

## 4. Get your API key (Gemini, Claude or OpenRouter)

The app uses an AI provider to read your documents and power chat. You need an API key from one of three providers:

| Provider | Free tier? | Notes |
|---|---|---|
| **Google Gemini** | Yes, with strict daily quotas | Recommended. The lowest pay-as-you-go cost, and the app's default. |
| **Anthropic Claude** | No — paid only | Roughly 10× the Gemini bill for the same workload. |
| **OpenRouter** | Some models are free, with a daily request cap | One key onto many vendors. **It can build your wiki**, on three hand-measured models, and its default is the cheapest route to that job of the three providers. Saving its key **no longer** moves your build lane on its own (changed in v3.45.0 — it does so only if nothing is building yet); to actually build on it, pick one of its models under *What builds your wiki*. Read [§16b → OpenRouter](#openrouter--one-key-two-lanes-and-a-model-list-you-refresh) first — its two lanes are the one place this gets subtle. |


> ⚠️ **About "free" — read this before you commit to free-tier-only usage.**
>
> The Gemini free tier exists, and it's enough to *try* the app and ingest a few articles. It is **not enough for serious use.** As of the [December 2025 quota tightening](https://ai.google.dev/gemini-api/docs/rate-limits), Gemini 2.5 Flash Lite (the model The Curator used by default until 7 Nov 2026; the default is now 3.5 Flash Lite, whose free-tier limits we have not checked) was capped at:
>
> - **15 requests per minute** (RPM)
> - **1,000 requests per day** (RPD)
> - **250,000 tokens per minute** (TPM)
>
> A typical batch ingest of 5–10 PDFs can hit those limits and stall mid-run with `429 RESOURCE_EXHAUSTED` errors. **For real use, enable billing in Google AI Studio.** The pay-as-you-go price is so low that most users pay €1–€10/month — see [§19](#19-api-keys-cost--free-tier) for actual numbers.

### How to create a Gemini key

1. Go to **[aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey)**
2. Sign in with your Google account
3. Click **Create API key**
4. Copy the key — it starts with `AIza` and is about 40 characters long
5. **(Strongly recommended)** Click **Set up Billing** in the same console and link a payment method — the upgrade unlocks the higher paid-tier rate limits and is what enables most users to actually run the app at scale. You will not be billed until you exceed the free tier.
6. Keep the key somewhere safe — you'll paste it in the next step

> Your API key is like a password. Never share it publicly or post it on the internet.

### Or use Anthropic Claude instead

If you'd rather pay Anthropic than Google (e.g. for privacy preference, or because you already have a Claude account):

1. Go to **[console.anthropic.com](https://console.anthropic.com/)**
2. Generate an API key under **Settings → API Keys**
3. Anthropic has **no free tier** — you must add billing before any call works
4. The Curator defaults to **Claude Haiku 4.5**. If you want more capability — or a lower bill — you can pick a different Anthropic model in **Settings › AI model & keys › Your AI model** — six are offered (the current generation, 5.5, and the one before it), with the price and the measured trade-off shown next to each. **Claude Haiku 5.5** is the cheapest of them, but its price rises fivefold on very large prompts, and The Curator charges and estimates those calls at the higher rate. See [§16b Choosing your AI model](#16b-choosing-your-ai-model).

**Saving a second key does NOT change which AI builds your wiki.** Connecting a provider connects it, and nothing else. The **first** key you connect becomes the one that builds — there is nothing else it could be — but after that, the model that runs **ingest, Wiki Health and Compile** only changes when **you change it**, under *What builds your wiki*. So you can paste an OpenRouter key to try a model in chat and your next ingest is still built by exactly what built the last one.

> **Changed in v3.45.0.** Until then The Curator used *last-saved-wins*: every key you saved silently took over the build lane, so pasting a key to try one thing moved your ingests — and your bill — onto a different vendor's model without asking. That was the single most surprising behaviour in the whole provider screen. Connecting a key now saves the key; choosing a build model is what moves the lane.

Two things make this easy to stay on top of:

- **The model shown under *What builds your wiki* is always the truth** about what runs your next ingest, including which provider it belongs to.
- **To change it**, pick a different model there. You never need to re-paste or delete a key to switch provider.

**If you disconnect the provider that was building**, the lane has to go somewhere, so it moves to the **cheapest model you have connected that we have actually measured** — and the app tells you where it went. Nothing silently stops working, and nothing silently gets more expensive than it needs to be.

**Chat is a separate lane and is unaffected.** Chat sends its own per-message model, so switching your active provider does not change what answers your chat messages — and picking an OpenRouter model in the chat composer does not change what builds your wiki. See [§16 → Connect a provider](#1--connect-a-provider) and [§16b](#openrouter--one-key-two-lanes-and-a-model-list-you-refresh).

---

## 5. First run — the Getting started panel

The first time you open The Curator there is nothing to talk to yet, so a small **Getting started** panel appears in the corner. Since v3.61.0 it opens with a question, because two quite different people install this app and the steps are not the same for them:

> **What do you want to set up first?**
>
> - **Build a second brain** — *"Read sources, get a wiki. Ingest and chat need an AI key."*
> - **Give your agents memory** — *"Your agents read and write project context. No AI key needed."*

| Door | Lands you on | The steps you then get |
|---|---|---|
| **Build a second brain** | **Domains** | 1 · Add an AI key → 2 · Point at a wiki, or start one → 3 · Ingest your first source |
| **Give your agents memory** | **Projects** | 1 · Point at a wiki, or start one → 2 · Start a project → 3 · Connect your agent → 4 · Add an AI key *(marked **Optional**, and on this door the body is the short one — "Needed for ingest and chat.")* |

**Why the second list does not start with a key.** The memory layer and the MCP bridge do not use a model at all — the bridge reads and writes markdown on your disk and never calls a provider, and it runs with the app closed. If you came here to give your agents memory you can create a domain, create a project, paste the marker line and be productive with no API key whatsoever. The panel used to tell you "nothing else works without a model", which was simply false for that path; step 1 now names what a key *is* for — ingest and chat — and says the rest works without one.

**Neither door locks anything in, and nothing is stored about "which kind of user you are."** The panel works out which list to show from what is actually on your disk — a wiki page means the first list, a project or an agent that has called the bridge means the second — and it asks only while neither is true. A **Pick a different start** link swaps lists whenever you like, and the third step of the agent list is the one flow you would otherwise have had to go looking for: *"Pick your agent. The Curator sets it up for you where it can; otherwise it shows exactly what to paste."* — its **Connect an agent** button opens [Connect an agent harness](#connect-an-agent--one-flow) on Projects (until v4.3.0 it opened Settings → MCP bridge).

Each item has a button that takes you straight to the right place: **Add an AI key → Open Settings** opens **Settings › AI model & keys**, the tab with the key fields (before v4.1.2 it opened Settings › General, where there is no key field). The panel tracks real state, not clicks: it reads *"2 of 3 done"* (or *"0 of 4 done"*) and ticks items off by itself as you actually complete them, and it stops appearing once they are all done. On the agent list the key step is **Optional**, so it does not count: once the other three steps are done the guide stops appearing, even with no key (v4.1.2; before, it kept coming back reading "3 of 4 done").

> **The "Connect your agent" step works for any MCP client, not just one.** It ticks over when the bridge has actually answered a call — from Claude Desktop, Claude Code, Cursor or anything else that runs a local MCP server — rather than by checking one product's config file. See [§18 → The tool map](#the-tool-map--what-your-agents-used) for where that reading comes from.

![The Getting started panel, docked in the top-right corner over Settings → General, on an install with a wiki but no AI key. It reads 'Getting started' with an info mark and a close cross, and '2 OF 3 DONE'. Step 1, 'Add an AI key — Needed for ingest and chat. Project context and the bridge work without one.', is open with an Open Settings button; 'Point at a wiki, or start one — You have somewhere for knowledge to land.' and 'Ingest your first source — Your wiki has pages in it — the loop is running.' are ticked and read Done. A footer line: 'You can ignore this and just start typing. Settings → General → Show setup guide brings it back.'](images/curator-getting-started.png)

*The checklist on an install that already has a wiki but no AI key: two of three steps done, the key still to add. A fresh install opens on the two doors first; pick one and each row is unticked, reading "0 OF 3 DONE" — or "0 OF 4 DONE" on the coding-agents list — with an action button in place of the word "Done". Shown on the synthetic demo workspace; `node scripts/screenshots.mjs` regenerates it.*

**It never blocks you.** It is a panel, not a modal — you can click past it, start typing, and ignore it entirely. Dismiss it with the **✕** in its corner. Dismissing is not permanent: **Settings → General → Show setup guide** brings it back at any time. The dismissal is remembered per *install*, not per browser, so it does not follow you from a browser install into the Mac app.

> **On the second-brain path, the key step is the only one you truly cannot skip in substance** — without a key, ingest and chat have no model to call. Nothing stops you dismissing the panel first and adding the key later. **On the coding-agents path it is genuinely optional**, which is why it sits last there and says so: the memory layer and the MCP bridge never call a model.

> **An OpenRouter key alone does not tick off the key step.** The checklist looks for a Gemini or an Anthropic key specifically. If OpenRouter is your only provider the app works fine — you can ingest and chat — but this row keeps saying "Add an AI key" until you either add one of the other two or dismiss the panel. Dismissing it is the right move; nothing is wrong.

### First run is the same in the Mac app — with one thing to expect

The panel, the two doors and the steps behind each of them are identical, because it
is the same interface. There is no separate installer wizard and nothing asks you for
a key before the app will open.

The one thing that differs is what an **existing** user sees. The app does not go
looking for a wiki you already have, so it starts genuinely empty: no domains, and the
Getting started panel offering to create your first one. That is the expected state.
Point it at your existing folder — **Settings › Knowledge folder** — and everything
appears. [§3b](#moving-an-existing-wiki-into-the-app) has the full three-step path.

> **For developers:** you can also configure API keys by creating a `.env` file manually (`cp .env.example .env`) and setting `GEMINI_API_KEY=your_key_here`. Keys saved in Settings take priority over `.env` when both are present. Note that a `.env`-only key does **not** tick off the key step — the checklist reads keys saved through the app (`.curator-config.json`), so it will keep showing "Add an AI key" even though the app can already make calls.
>
> This `.env` route is for the browser install only. The Mac app's program files are inside the application bundle, which is read-only, so there is nowhere useful to put a `.env` — use Settings.

---

## 6. Starting and quitting

### The Mac app

Open **The Curator** from Applications, or click it in your Dock. It opens in its own
window. **No browser tab opens**, and you do not need one — the interface is the window.

> **There is no `localhost:3333` to bookmark in the app.** It picks a free address on
> your own machine each time it starts, so the number changes between launches. This is
> deliberate: it means the app and a browser install can never fight over the same port.
> Everything you need is inside the window.

| You do… | What happens |
|---|---|
| Close the window (red button or `⌘W`) | The window **hides**; the app keeps running, and anything in flight keeps going. |
| Click the Dock icon again | The same window comes back — hidden, minimised or closed, it is restored. Nothing restarts. |
| Open The Curator a second time | It refuses, with *"The Curator is already running"*, and brings the existing window forward instead. One copy, one wiki. |
| Quit (`⌘Q`, or Dock icon → **Quit**) | The app **checks whether anything is writing to your wiki first** — see below. |
| Reboot your computer | The app is gone; open it again from the Dock or Applications. |

**Quitting asks first when it matters.** If an ingest, a compile or an update is in
flight, the app does not just exit. You get a dialog headed **"Quit now?"** with two
buttons — **Keep working** and **Quit anyway** — and a line naming what is running, for
example *"A write to your wiki is in progress. Quitting now can lose work you have paid
for."* **Keep working** is the highlighted default.

You get the same question, worded differently, if the app *cannot tell* whether
something is running. That is on purpose: the app never assumes it is safe to quit
during a paid, multi-minute write just because a check came back unclear.

> The window remembers its size and position between launches.

> **The app can also live in your menu bar.** Optional, off by default, and switched on in
> **Settings → General → Menu bar icon** — a small icon that shows what your agents have just saved
> without you opening the window. See [§6b](#6b-the-menu-bar-icon-mac-app). Turning it on does
> not change any of the quit behaviour above: **Quit** in the menu bar runs the same
> work-in-progress check that ⌘Q does.

### The Windows app

Open **The Curator** from the Start menu or the Desktop. Like the Mac app it opens in its own window on a free address of its own, and only one copy runs at a time.

| You do… | Tray icon **off** (the default) | Tray icon **on** |
|---|---|---|
| Close the window (**X**) | The app **quits**, and asks first (**Quit now?**) if a write is in progress; **Keep working** keeps the window open | The window **hides**; the app keeps running in the tray |
| **Left-click** the tray icon | — | The **popover**: a small panel above the clock with the same facts as the Mac menu bar icon ([§6b](#6b-the-menu-bar-icon-mac-app)); **Open The Curator** in it brings the window back |
| **Right-click** the tray icon | — | The classic Windows tray menu, with the same facts |
| **File → Exit**, or **Quit The Curator** in the popover or the tray menu | The app quits, with the same work-in-progress check | The same |
| Open The Curator a second time | The existing window comes forward | The same |

The menu is **File** (Settings, Exit) · Edit · View · Window · **Help** (Check for Updates…, About The Curator). The tray icon is switched on in **Settings → General → Tray icon**. More in [windows-app.md](windows-app.md#the-tray-icon).

### The browser install — macOS Dock launcher

Click **The Curator** icon in your Dock. It starts the local server and opens in your browser automatically.

> If The Curator is not yet in your Dock, open Finder → `~/the-curator/` → drag the app icon down into your Dock first (one-time step).

### The browser install — Windows

Double-click **The Curator** (Desktop or Start menu). To stop it, double-click **Stop The Curator**. When the Windows app is installed too, these are named **The Curator (browser)** and **Stop The Curator (browser)**, in a Start menu folder of the same name. Full detail in [§3 → Windows: one-line installer](#windows-one-line-installer).

### The browser install — manual / Linux

Open a terminal in the project folder and run:

```bash
CURATOR_NO_OPEN=1 npm start                   # Linux (macOS: node src/server.js)
```

Then open **http://localhost:3333** in your browser.

### How the browser install's lifecycle works

It is a **local web app** — a small Express server runs on your machine and renders the UI inside whichever browser you have open. Four things to know:

| You do… | What happens |
|---|---|
| Close the browser tab | The server **keeps running** in the background, idling at near-zero CPU. Nothing is lost. |
| Click the Dock icon again (Mac) | The browser tab reopens and reconnects to the already-running server. Fast — there is no restart. |
| Right-click Dock icon → **Quit** (Mac) | The server actually stops. Use this when you want the process gone. |
| Double-click **Stop The Curator** (Windows) | The server stops. |
| Press `Ctrl + C` in the terminal (manual mode) | The server stops. |
| Reboot your computer | The server is gone; relaunch it (Dock click or `node src/server.js`). |

> **There is no "Stop server" button in the UI.** It was deliberately removed in v2.1 because AppleScript's reopen handler is broken on modern macOS. Use the Dock right-click menu instead.

> ⚠️ **Quitting the browser install does not warn you about work in progress.** That check exists only in the Mac app. So if you ingest a 200-page PDF here, **don't quit until you see the success banner** — the ingest stream lives inside the server process, and killing it mid-run loses the rest of a document you have already paid to have read.

---

## 6b. The menu bar icon (Mac app)

*Mac app, and the Windows app as a **tray icon**. The browser install has no menu bar presence — the setting is still shown there, and says so, rather than leaving you hunting for a control that does not apply.*

> **On Windows** the same menu lives in the notification area (by the clock): **Settings → General → Tray icon → Show the tray icon**. A **left-click** opens the **popover** (new in 4.1.0): a small panel above the clock that shows everything below, in the same order and with the same pictures, each item's second line under it; an item with **›** opens its own page in the panel (a project's actions and details, the saves by tool, your domains), **‹** goes back, and **Esc** or a click elsewhere closes it. It follows Windows' light or dark mode, and works with the keyboard (**Win+B**, arrows, **Enter**). A **right-click** opens the classic Windows menu with the same facts, where a second line or a hover tooltip goes after the label or into a submenu, because Windows menus draw neither; if the popover ever cannot open, that click shows this menu instead. **Open The Curator** opens the window. The icon is the same ring, empty or with a filled centre; Windows often files a new icon under the **^** arrow, from where you can drag it onto the taskbar. There is no **Hide the Dock icon** choice on Windows: the taskbar button always stays, so the app can always be found. See [windows-app.md § The tray icon](windows-app.md#the-tray-icon).

### The one question it answers

You are deep in a coding session, your context window is filling up, and you want to know — in about a second, without leaving what you are doing — **whether your agent has actually written the handoff, and how long ago.**

That is the whole feature. Everything below follows from it.

```mermaid
flowchart LR
    A["Your agent saves<br/>over MCP"] --> B[("domains/&lt;domain&gt;/state/&lt;project&gt;/")]
    B -->|"a file changed"| C["The Curator notices<br/>~150 ms later"]
    C --> D["The menu bar icon<br/>and its menu update"]
    D --> E["You glance up.<br/>No window, no clicking."]
```

> **It is off by default, and that is not caution.** A brand-new install has no agent memory at all, so an on-by-default icon's only possible content is *"No agent memory yet"* — the worst first impression the feature can make, and one that teaches you the icon is not worth clicking.

### Turning it on

**Settings → General → Menu bar icon** (in the Appearance card). It takes effect immediately; there is nothing to restart, and you can switch it back off the same way.

It is a **switch with a checkbox under it**, which is how macOS draws a facility you turn on plus a choice that only exists once it is on:

| Control | What you get |
|---|---|
| **Show the menu bar icon** — off | No menu bar icon. The Dock icon and the window behave exactly as they always have. **This is the default**, and the line under the control says so. |
| **Show the menu bar icon** — on | A menu bar icon, alongside your Dock icon |
| **Hide the Dock icon while it is showing** | The dependent checkbox. Since v4.6.0 it appears only while the switch is on (it was shown greyed out before). Your choice is remembered, but **the Dock icon is not actually hidden yet**; today this behaves as *on* with the Dock icon still there. [Why](#what-is-not-finished-and-what-has-never-been-seen) |

> *Corrected in v3.54.0.* This guide described three segmented choices — **Off** / **On** / **On, hide the Dock icon** — which is what the control looked like until v3.44.0 replaced it with the switch-and-checkbox pair above. What the setting **does** is unchanged; only its shape was wrong here.

### What you see when you click it — Layout A *(v3.74.0)*

**The menu was rebuilt around the pulse — one row per (project × tool) that saved recently, and everything else folded away.** Where the previous layout opened on a single *"Working on: \<project\>"* headline, one save-pulse strip and a flat list, Layout A puts the tool that wrote each save on the row itself, folds anything that has not saved in the last day out of the way, and moves the collision and GitHub-handoff notices up under the rows they are about instead of burying them at the foot of the menu.

```
┌──────────────────────────────────────────────────────────┐
│  ▁▂█▇█▃▆  ┈┈┈───────   7 days · 192 saves · Claude Code  │  ①  the save pulse
│      ▸ Saves by tool                                     │       (a submenu, one
│                                                            │       strip per tool)
│  ── Active · last 24 h ────────────────────────────────── │  ②  header
│  ● ott · Claude Code · 8 min ago                       ▸  │  ③  one row per
│      opus-5.5 — v1.3.0 shipped, campaign next             │       project × tool
│  ◕ lumina · Antigravity · 3 hr ago                     ▸  │
│      gemini-3 — voice rewrite landed                      │
│  +2 more active projects                               ▸  │  ③b overflow
├──────────────────────────────────────────────────────────┤
│  Two tools are writing ott / main                         │  ④  notices, only
│  14 handoffs waiting on GitHub                             │       when true —
│  studio saved after this Mac                               │       directly under
├──────────────────────────────────────────────────────────┤       the Active rows
│  ◔ Idle · 4 projects                                    ▸  │  ⑤  the Idle fold
├──────────────────────────────────────────────────────────┤
│  ▪ Knowledge · 6 domains                                ▸  │  ⑥  every domain's
├──────────────────────────────────────────────────────────┤       page bar
│  Open Projects…                                           │
│  Open The Curator                                          │  ⑦  always here,
│  Settings…                                                 │       in every state
├──────────────────────────────────────────────────────────┤
│  Updated 12:42                                              │  ⑧  how fresh this
├──────────────────────────────────────────────────────────┤       reading is
│  Quit The Curator                                            │
└──────────────────────────────────────────────────────────┘
```

*Abbreviated. The notice lines and the overflow row appear only when they apply; everything else is
always in that order. Every heading (**Active · last 24 h**, and each submenu's own header) is a
real macOS section header, not a drawn rule; the pulse strip and each row's freshness mark are real
drawn images, not text — the blocks above are the closest a page of text can get. The `▸` on a row
is macOS's own submenu arrow.*

| | What it is | Why it is where it is |
|---|---|---|
| ① | **The save pulse** — a small drawn strip of the last seven days, then a sentence: *`7 days · 192 saves · Claude Code`*. With more than one tool active it opens a **`Saves by tool`** submenu, one drawn strip per tool — `Claude Code · 200 saves`, or `Antigravity · none · last seen 1 Sep` for a tool the store has seen but that did not save inside the window | It sits on top because it is the widest-angle fact the menu has — *has anything been saving at all, and who* — and answering it first means the row below never has to repeat it. [How to read it](#reading-the-save-pulse) |
| ② | **`Active · last 24 h`** | A plain section header, not a row — it names what the rows under it are |
| ③ | **One row per project × tool** that saved in the last 24 hours, newest first. Line one is `project · tool · age`, with the freshness mark in the gutter; line two is `model — the agent's own one-line summary`. Hovering, or opening the row's submenu, reaches the four actions (and, when the project has other scopes or machines, a nested **Other work-streams** section carrying the same four actions per work-stream) | The row now carries what the old headline, the tool-and-model line and the first list row used to say between them — one line for *which project, which tool, how long ago*, a second for *which model, and what it did*. [How to read a row](#how-to-read-a-row) |
| ③b | **`+2 more active projects`**, only when the cap is exceeded — **and you can click it**, into a submenu of the same rows | A cap is never allowed to look like a measurement. The number is counted against everything on disk, not against what fits, and it is a live menu item rather than a dimmed apology |
| ④ | **Notices**, only when they have something to say, directly **under** the Active rows | A caveat about the rows belongs right under them, not buried at the foot of the menu behind the domains list — where a photograph of the previous layout showed a collision said twice and read neither time. A notice naming a project (a collision) is enabled and opens that project; the rest are statements |
| ⑤ | **`Idle · N projects`** — one fold, collapsing every project with no save in the last 24 hours. Its submenu lists one row per idle project, same shape as an Active row | Idle projects still matter — you can still reach and resume any of them — but they no longer compete with today's rows for five scarce lines on the face of the menu |
| ⑥ | **`Knowledge · N domains`** — a submenu with every domain's page bar, in that domain's own [identity colour](#reading-the-screen) | Unchanged from the previous layout, just moved behind one row instead of sitting on the face — the same reason Idle folds |
| ⑦ | The three ways back into the app | Always present, in every state, whatever the data above them does. That is what makes the icon safe to switch on |
| ⑧ | *"Updated HH:MM"* — an **absolute** time | The rows' ages are relative; this one is not, deliberately. They answer different questions — *how old is this event* versus *how old is this reading*. A click opens the menu on the snapshot the last read produced and refreshes afterwards — so the menu is not "fresh on click", and this stamp is what tells you how close the snapshot is |

**Quit is always last, and it is the system's own Quit.** It is not a shortcut that skips anything: quitting from the menu bar runs the same check as ⌘Q, so if an ingest or a compile is in flight you still get the *"Quit now?"* dialog described in [§6](#6-starting-and-quitting). That matters more here, not less — an app that keeps running with no window on screen is more likely to be alive while something is being written.

> **Removed from the menu, kept in the app.** Four things that used to sit on the face of the menu
> are gone from it as of v3.74.0 — the maintainer's own decision, made because the first Active row
> now carries the facts they used to state on their own: the **`Working on: <project> · <age>`**
> headline and its grey `harness · model` line; the **Session start** line (the context-window
> planning reading); the **Documents** line; and the **"N of M saved"** capture bars, which turned
> out to be counting MCP bridge *process ids*, not real agent sessions (see
> [Agent connections](#the-meter-did-the-session-read-and-did-it-save), below). None of that
> information disappeared — it still lives on the [Projects page](#project-context--what-the-screen-shows),
> in its **Handoffs** and **What they read** tabs (the Handoffs tab was **Next session** until v4.13.0) — it simply is not drawn a second time in the menu bar.

### How to read a row

Every Active or Idle row is the same shape:

```
ott · Claude Code · 8 min ago
    opus-5.5 — v1.3.0 shipped, campaign next
```

**Line one is `project · tool · when`, and nothing else is ever allowed onto it.** Line two is
*which model* and then **the agent's own one-line summary of what it did**. The tool and the model
are dropped from line one and two respectively only while they distinguish nothing — the tool when
every visible row shows the same one, the model likewise — and nothing a drop removes becomes
unreachable: hovering a row shows the full `project · work-stream`, the machine, the exact model
string and the exact timestamp.

**And the `when` column tells you which clock it came from.**

| You see | It means |
|---|---|
| **`8 min ago`** | The **agent's own clock**, recorded in the journal when it saved. This is the real answer. Since v3.74.0, ordering across scopes and machines — which save is "latest" — is decided by this same recorded time first, falling back to the file's timestamp on disk only when no agent time was recorded at all |
| **`changed 8 min ago`** | The **file's timestamp on this disk**, used only as that fallback. For a handoff that arrived over Personal Sync, that is when it *landed here*, not when it was written — git rewrites file times when it checks a file out |
| **`time unknown`** | No save time was recorded for this work-stream. It is never shown as *"just now"*, and a row with no known age sorts to the bottom, never the top |

**Hovering the icon** shows the newest save in the store as a tooltip, without clicking — worded
as what it is: *"Last save: ott · Claude Code · 8 min ago"* — followed by that project's standing
brief: *"Brief updated 2 days ago by an agent"*. Since v3.76.0 the brief's age is the time its
writer **recorded** in the brief itself (the app's editor and the MCP's `save_project_brief` both
stamp it), not the file's date on disk, which a restore or a sync rewrites; and *"by an agent"*
appears whenever an agent wrote it at your instruction (before v3.76.0 that clause could never
appear). A brief with no recorded time — one written before v3.48.0 — reads *"Brief file changed
… ago"*, so you can tell the file's age from the brief's.

### The freshness mark

Every row — Active, Idle, and each tool's line inside **Saves by tool** — carries a small dot to its
left, drawn from the same freshness scale the rest of the app uses (`--fresh-hot` / `--fresh-mid` /
`--fresh-cold`).

| Mark | Meaning |
|---|---|
| **●** filled, with a halo | **Being written right now** — under 60 seconds |
| **●** filled, no halo | Saved within the last hour |
| **●** filled, cooler tone | Saved within the last 24 hours |
| **●** filled, coldest tone | Saved within the last 7 days |
| **○** hollow ring | Older than 7 days |

A row's own colour is never the only signal — the tiers are also a ladder of how much ink is on the
screen, filled to hollow, so the mark reads with colour removed entirely. Hover a row and the band
is also stated in words.

### What a row can do

Every Active or Idle row has a **submenu** — hover it and four items appear.

| Item | What it does |
|---|---|
| **Open in The Curator** | Opens the app on Projects, at that project |
| **Copy resume prompt** | Puts a short **instruction** on your clipboard: paste it into a fresh agent session and it knows how to fetch this work-stream's state for itself |
| **Copy handoff as Markdown** | Puts the **document itself** on your clipboard — your brief and the session handoff, in full |
| **Reveal current.md in Finder** | Opens a Finder window with the handoff file selected |

**When the project has other scopes or other tools' saves, the same submenu adds an "Other
work-streams" section beneath the four actions** — one row per additional work-stream, each opening
the same four actions of its own. That is the route to a work-stream the cap on the face of the menu
hid, or to a second tool's own scope on the same project, without leaving the row you are already on.
It lists five; the rest are counted on a last line, **"N more in Projects…"**, which opens the
app there. Since v3.76.0 that N is taken against the project's **true** number of work-streams — the
same count Projects' History table shows — minus the ones this menu shows, not against the
saves the menu happened to fetch (which once read "8 more" for a project with 16 more). It is said
once per project, on its first row; a second tool's row whose own list was cut says *More in
Projects…* with no number, so nothing is counted twice.

**The two Copy items exist because a menu cannot open a work-stream.** Clicking a row lands on the
*project*; the work-stream picker inside the app has no address the menu can dial. The clipboard is
the route the menu does have.

**They are for two different agents.**

*Copy resume prompt* is for an agent that can reach your knowledge itself — through the my-curator
MCP, or failing that by opening the file. Its first line is the short form a person can also just
say out loud:

```
Resume project "lumina" (domain "acme"), latest scope.
```

What follows is the exact MCP call to make — on a project's **newest** work-stream that call asks
for `scope: "latest"`, so the agent does not need the name to be right; on any other row it names
that row's own work-stream, because `latest` there would open a different one. Then the file path to
fall back on if it has no bridge, the `.curator-project` marker line for this project, and the
instruction to save the **complete** state back when it runs low on context.

*Copy handoff as Markdown* is for one that can reach neither — a browser chat with no tools. It is
the brief and the handoff, as two clearly separated sections, uncapped — the store already bounds a
handoff at 48 KB and a brief at 32 KB, and the size is shown on hover.

> **Both of them say, in the same words, which half you are supposed to obey.** The handoff and the
> journal are **recorded data to verify**; the brief is **your own instructions and is followed**.
> That distinction is the whole of how the memory layer is meant to be read, and a paste that lost it
> would hand a model a document with no way to tell them apart.
>
> **And the handoff is read through the store, not off the disk.** The Curator escapes
> protocol-shaped markup on the way *out* of a file, because a handoff that arrived over sync from
> another machine was not necessarily written by your own tools. Copying it goes through that same
> read, and says so at the bottom of the document when anything was escaped.

### Reading the save pulse

Under the top row, one line carries a small drawn strip — **14 marks, one per twelve hours, covering
the last seven days, oldest on the left** — and beside it a sentence saying what the picture adds up
to.

```
                      ▃ █ ▅ █
              ▂   ▄   █ █ █ █
┈┈┈┈┈┈┈┈┈─────────────────────      7 days · 192 saves · Claude Code
╵   ╵   ╵   ╵   ╵   ╵   ╵  ╵╵
└ before ┘ └──── what actually happened ────┘
  this store
  existed
```

**There are four kinds of mark, and telling the first two apart is the whole point.**

| Mark | What it means |
|---|---|
| **A solid baseline** running the width | The timeline. Solid means **your store existed** for that stretch |
| **A dotted baseline** | **Your store did not exist yet.** Not "quiet" — *unknown* |
| **A violet bar** standing on the baseline | Saves landed in that twelve-hour block. **The taller the bar, the more saves** — the ladder is 1, 2–3, 4–6, 7–12, 13 or more |
| **An amber cap** on the top of a bar | **A different agent harness took over** inside that twelve hours. This is the one mark that answers *did the baton get passed cleanly* |

Below the baseline, **one tick per day**, with **today's drawn double width**.

**The sentence beside it never claims more than the picture can support.**

| You see | It means |
|---|---|
| **`7 days · 192 saves`** | The strip really does cover a full week |
| **`4 days known · 41 saves`** | Your store is **younger than the window**. The count and the picture are about those four days, not about a week |
| **`at least 41 saves`** | One or more work-streams had **more history than could be read** — each journal is read from its last 16 KB. The number is a **floor**, and the oldest marks under-count |
| **`no saves`** | The window really is covered and really is empty. A quiet week |
| **`nothing recorded yet`** | Every mark is "did not exist yet" |
| **`no save times recorded`** | There are journals, but none of them carries a usable time |

**`· Claude Code`, naming one tool, appears when exactly one tool saved inside the window** — a
silent second harness is then an absence you can read, rather than reading identically to a store
that tracks no tools at all. With more than one tool the clause reads **`· 2 tools`** instead, and
the strip's own **`Saves by tool`** submenu (described in the "what you see" table above) lists each
one by name. Counted over **normalised** tool identity since v3.74.0: `Claude Code`, `claude-code` and
`Claude Code (desktop)` are the same tool for this count, so spelling drift no longer inflates the
tool count or reads as a false collision. `claude-desktop` (the separate Claude Desktop app) is
never folded into it.

**Hover the strip** and the tooltip gives you the legend plus everything the sentence had to leave
out — how many work-streams were counted, how many older saves fall outside the window entirely, and
the timestamp of the oldest save it can see. **Clicking the strip, or a tool's own strip in the
submenu, opens Projects**, where the saves it counts are the dots of **Handoffs · last 7 days** on the **Handoffs** tab, and each one is a row in its **Every save** drawer (v4.13.0).

**Only the agent's own recorded save time is ever counted** — never the file's timestamp on disk.
That matters most on a second computer: file times get rewritten when Personal Sync checks files
out, so a strip built from them would draw a colleague-machine's entire history as one giant spike at
the moment you pulled. Yours shows *when the work happened*, not *when it landed here*.

### The Knowledge fold

**`Knowledge · N domains`**, its own row below Idle, opens to every domain's page bar in that
domain's own [identity colour](#reading-the-screen) — unchanged from the layout before v3.74.0,
just moved behind one row instead of sitting on the face of the menu. Clicking a domain's line opens
Settings, where **Domains in this folder** ([above](#knowledge-base-folder)) lists every domain the
same way.

### The icon itself

It carries exactly one bit beyond *"The Curator is running"*.

| Icon | Meaning |
|---|---|
| **○** — a hollow ring | The Curator is running. Nothing has been written here very recently |
| **●** — a filled centre | An agent has written **on this computer** within the last **2 minutes** |

Three things it deliberately is **not**: there is no number badge (*a count of what?*), no animation (an animated menu bar icon is the thing people uninstall apps over), and **no text beside it**. A relative age in the menu bar is either stale or it has to wake the app every minute forever to stay honest, and every extra pixel of width makes an icon more likely to vanish behind the notch on a narrow screen. The headline lives in the hover tooltip instead.

The filled state is a **local** instrument: a handoff pulled from another machine never lights it, because that is not an agent working *here*.

---

### Ways to use it

Situations the widget was actually designed around. They are not illustrations — each one is the reason a specific decision in it was made the way it was.

#### Scenario 1 — Two agent tools on one computer

*You run Claude Code in one window and Antigravity in another, on the same project.*

Each Active row already names **which tool wrote it**, so *"did Claude Code save, or was that
Antigravity twenty minutes ago?"* is answerable at a glance — you get two separate rows, one per
tool, rather than one row you have to guess about.

It also warns you about something that is otherwise completely silent:

```
Two tools are writing ott / main
```

**Here is why that matters.** Working state is stored per *project · work-stream · computer* — there is **no slot in that path for the tool**. So two agent harnesses on one machine, told to use the same work-stream, write to the **same handoff file**, and each save **replaces** the other's. The screen looks calm. You come back the next day, resume, and the handoff you are reading is whichever tool happened to save last.

```mermaid
flowchart TD
    subgraph BAD["Both tools, one work-stream — they overwrite each other"]
        H1["Claude Code"] --> F1[("state/main/&lt;this computer&gt;/current.md")]
        H2["Antigravity"] --> F1
    end
    subgraph GOOD["A work-stream each — they never collide"]
        H3["Claude Code"] --> F2[("state/main/&lt;this computer&gt;/")]
        H4["Antigravity"] --> F3[("state/drafting/&lt;this computer&gt;/")]
    end
```

**The remedy is yours, and it is one sentence: give each tool its own work-stream name.** Tell each agent which scope it owns — `main` for one, `drafting` for the other — and they never touch the same file again. The widget names the collision and stops there, on purpose; a menu bar line has no business proposing a fix in six words.

> **If it happens anyway, the save still succeeds — and nothing is lost.** A save is never refused
> just because a different tool wrote the last one, so you are never
> blocked. But since v3.74.0, when a save is about to replace a handoff whose last save came from a
> **different** tool, The Curator first copies the replaced `current.md`, byte for byte, to
> `previous.md` in that same scope-and-machine folder — before the new content is written. Open
> the note in the reader (**Projects → Now → Open**) and, when a replaced handoff
> exists, you will see a line — *"Previous handoff by \<tool\> · \<age\> — open"* — that opens the replaced text in
> the right-side reader, labelled *"Replaced handoff — by \<tool\>"* and treated as recorded data to
> verify, not instructions to follow. `previous.md` holds only the one most recent cross-tool
> replacement — a second cross-tool save replaces it in turn — and a same-tool save never touches it
> at all. No warning fires, and nothing is copied, when either side's save named no tool.
>
> **What is not lost either way.** The append-only journal survives a collision regardless — every
> save writes a line carrying its own tool name, so the record of *what happened* is intact even when
> the *current handoff* only holds whichever tool saved last. You can read the whole trail in
> the handoff's reader, or the **Every save** drawer on the **Handoffs** tab (v4.13.0).

#### Scenario 2 — Two or three computers, one private GitHub repo

*A laptop and a desktop, each with its own agent, syncing working state through [Personal Sync](#15-sync-across-computers).*

Two things the widget gives you here:

| | |
|---|---|
| **You can see at a glance that a work-stream was written somewhere else** | A remote row shows the **machine** instead of the tool, so a line reading *"research — studio · 3 hr ago"* reads as *"the other computer did this, three hours ago"* without you opening anything |
| **You are told which clock the age came from** | A handoff that arrived over sync carries the moment it *landed*, not the moment it was written — so the widget says **`changed 3 hr ago`** rather than `3 hr ago` when the agent's own time is not available. A day-old handoff can never present itself as fresh |

The practical use: **before you resume a work-stream, glance at the icon.** If the newest row for it names another machine, that machine wrote it more recently than you did, and pulling before you start is the difference between continuing and diverging.

> **One laptop counts as one computer, even when your Mac has changed its own name.** macOS re-derives your machine's hostname from the network, so a laptop that has moved between Wi-Fi networks can end up with **two folders on disk** that are the same computer. The widget matches on the **installation** identity rather than the name, so those collapse into one row instead of inventing a second machine you do not own.

> **How the *"14 handoffs waiting on GitHub"* line gets its answer — and what its absence means.**
>
> **Opening the menu asks GitHub.** Only opening it: never hovering, never on a timer. That is
> deliberate — a background check would mean The Curator phoning GitHub forever behind a closed
> menu, on battery, possibly on a metered connection, to keep a line fresh that nobody is looking
> at.
>
> An answer older than five minutes is dropped rather than shown with an age. So: **absence means
> nobody has checked, and it is deliberately never rendered as "you are up to date."** **Pulling is
> still a deliberate act you take in the Sync view.**

#### Scenario 3 — Running low on context

*The one this feature exists for.* You are near the end of a context window, about to ask the agent to save and stop, and the thing you want to know is whether the save actually happened.

**Move the pointer to the icon. Do not even click.** The tooltip is the answer:

```
The Curator — Last save: ott · Claude Code · just now
```

**`just now` means "within the last minute"** — anything under sixty seconds reads the same way, because a menu bar is not a stopwatch. Above that it steps through *N min · N hr · N days · N weeks*.

For the full picture — including your brief's own age — **Open Projects…** (*Open Project Context…* until v4.6.0) opens the project on the Projects page, whose header sentence says who saved last and whose **Handoffs** tab shows the latest handoff ([§7](#project-context--what-the-screen-shows)).

> **What the widget can never tell you: whether you are saved *now*.** It knows when the last save happened, not whether anything has changed since. That is why the line reads **Last save**, and not *"you are saved"*.

#### Scenario 4 — "Have we actually been saving, or did the habit quietly die?"

*The one the [save pulse](#reading-the-save-pulse) exists for, and the only one that is about a **week** rather than a **moment**.*

Continuity only works if the saves keep happening. But nothing ever tells you they have stopped — a missed save is not an error, it is an absence. You notice weeks later, when you resume a work-stream and the handoff describes a problem you solved on Tuesday.

**Open the menu and look at the top row. You are looking at the shape, not the numbers.**

| The strip looks like | Read it as |
|---|---|
| Marks spread across most days, with gaps at night and at weekends | **A working rhythm.** This is what a healthy store looks like — the gaps are you sleeping, not the habit failing |
| A dense cluster at the left and **nothing on the right** | **Saving stopped.** Something changed — a harness reconfigured, an MCP connection that quietly dropped, a project you moved off. Worth a minute of your attention |
| Ticks on the floor for the left half, marks only on the right | **Your store is just young.** Nothing is wrong; there was no history to draw. The label confirms it — *"4 days known"*, not *"7 days"* |
| Marks everywhere and very dark | Frequent check-ins. **Not "a good week"** — how often an agent saves is an instruction you gave it, not an outcome it earned |

**Two things worth knowing before you act on it.** The strip is **the whole store, not one project** — every work-stream on every machine, added together. And the numbers **count what could be read**: if a work-stream has more history than the last 16 KB of its journal, the sentence says **`at least 41 saves`** rather than presenting a floor as a total.

#### Scenarios this does not serve

Named so you do not go looking:

- **Watching the pulse move.** It is a **still picture, redrawn each time you open the menu** — not a live trace that ticks along while you watch. A menu item can carry an image, but not a live view, and a menu is frozen by the system the moment it opens. The *"Updated 14:32"* line at the bottom tells you which moment the picture is of.
- **Judging your week by it.** Darkness is **how often**, never **how well**.
- **Reading the handoff *in the menu*.** A handoff runs to fifteen thousand characters or more; there is no honest way to draw that in a menu bar. What it will do is **hand it to you** — the row's submenu can [copy the whole document, or a prompt that fetches it](#what-a-row-can-do). Clicking the row itself opens the app, on Projects, at that **project** — not the individual work-stream, which the picker there is for.
- **Watching progress.** A save is not partly done; it has happened or it has not. There is no progress bar and there will not be one.
- <a id="automatic-sync-is-not-built"></a>**Syncing by itself.** The widget observes; it never pushes or pulls. Automatic sync has been researched and **is not built** — the finding was that automatic *push* is safe and automatic *pull* is not (a pull rewrites files under you and prefers the remote on a conflict), so the recommendation is automatic push by explicit opt-in, with pull staying a decision you make. Until any of that exists, syncing is a button you press in the [Sync view](#15-sync-across-computers).

---

### What it costs to leave on

Roughly **0.025% of one core** — which is inside the noise of what the app already uses sitting idle.

It works by **watching** the folder your state lives in and doing nothing at all until something changes. There is no timer counting down behind a closed menu, and nothing is re-read on a schedule while you are not looking.

| While the menu is closed | Cost |
|---|---|
| Watching the folder | 0.0044% of a core |
| One safety check every 5 minutes, in case the watch dies quietly | 0.02% |
| Reading the index when a save actually happens | A few milliseconds, a few times an hour |
| Anything else | **Nothing.** No timers are running |

The alternative — checking every twenty seconds so the menu feels instant — was measured at **70× the cost** and rejected. It is not needed: because the app is *told* when a file changes, it is already holding the answer when you click.

### If the icon does not appear

There are **three** separate ways a new menu bar icon silently fails to show up on a modern Mac, and **macOS gives an app no way to find out which one happened** — so The Curator cannot tell you, and neither can this page. Check all three:

| | Look here |
|---|---|
| **Pushed off the edge** behind the notch, on a narrow screen or with many icons | Quit some other menu bar apps and see if it appears |
| **Filed away by a menu bar organiser** — Bartender, Ice, and similar | Open the organiser and look in its hidden section |
| **Withheld by macOS** — there is now a permission for menu bar items | **System Settings → Privacy & Security** |

The setting's own text in Settings says the same thing, for the same reason: a feature that looks broken with no explanation is worse than one that names its own failure mode up front.

### What is not finished, and what has never been seen

Stated plainly rather than left for you to discover.

| | |
|---|---|
| **Layout A was photographed on a real menu bar once, before release.** | On the maintainer's own Mac, from a development build, in light and dark appearance (v3.74.0). Nested submenus beyond one level were not photographed. If something is illegible, or the menu is wider than you expect, that is worth [reporting](https://github.com/talirezun/the-curator/issues) |
| **The section headers draw on macOS 14; below it, nobody knows.** | `Active · last 24 h` and the submenu headers use a macOS 14+ menu affordance. On macOS 13 they should fall back to a dimmed, inert caption line, which is what a heading looks like anyway — but that fallback has never been observed. Either way they can never become a clickable item that does nothing |
| **The menu's colours follow your SYSTEM appearance, not the app's theme.** | If you run the app in its light theme on a Mac set to dark, the menu is drawn for a dark menu bar — which is correct, because that is where it is drawn |
| **"On, hide the Dock icon" does not hide the Dock icon.** | The macOS call that hides it has a *return* transition that is reported broken in exactly the way this would depend on, and it could not be tested here. So the app keeps your setting and does the safe half: menu bar icon on, Dock icon left alone |
| **The only way to discover it is Settings.** | The app does not offer it to you when your agent memory starts filling up. That was designed and not built |
| **The pulse does not re-time when you hover.** | The rows do; the strip is the picture from the last time the store was read |
| **A row click opens the project, not the work-stream.** | You land on Projects at the right project, and pick the save from the **Handoffs** tab's timeline, **Earlier work** or **Every save** there — which is why the row's submenu offers to [put the work-stream on your clipboard](#what-a-row-can-do) instead |
| **The row and submenu structure has never been opened on a real Mac.** | That macOS draws a two-level submenu on a menu bar item at all (row › Other work-streams › actions), that the items appear where expected, and that **Copy** actually lands on the clipboard while the menu is dismissing, are all unproven here — Electron is not something the tests can run. The composing is executed and checked; the interaction is not |
| **macOS 14 or later is assumed for the second line under each row.** | It needs 14.4. On an older macOS it may simply not draw — in which case the project, tool and age, which are on the *first* line, are still there. This degradation has not been observed |

---

## 7. Finding your way around

**In the Mac app**, the interface is simply the window — there is nothing to open.

**In the browser install**, with the server running, open your web browser (Chrome, Safari, Firefox — any browser works) and go to:

```
http://localhost:3333
```

> `localhost:3333` means "a web page running on your own computer, on port 3333". It only works when your server is running and is not accessible to anyone else on the internet.

> **Everything from here to the end of this guide is the same in both.** The rail, the views, the buttons, the keyboard shortcuts — same code, same screens. The remaining places where the Mac app differs are [§16 → Version and updates](#version-and-updates), [§16 → Knowledge folder](#knowledge-folder--where-your-domains-live), and a handful of [troubleshooting](#18-troubleshooting) entries.

### The layout

There are no tabs across the top. Everything is reached from a narrow **icon rail down the left edge**, and the screen is three columns: the rail, a **contextual panel** beside it that changes with the view, and the **main column**.

At the very top of the rail is **the mark — and it is a button.** Click it to
go **Home**: one list of everything that needs you, across your three brains.

**The rail is Home and your three brains** (since 2026-12; it was Chat · Domains · Projects from
v3.64.0). **Every icon carries its name underneath it**, and each brain wears its own colour on
its icon — chrome only, never a state:

```
 ⌂  Home            what needs me, anywhere?
 ✳  Your brain      your domains — what is in them, are they healthy, add to them
 △  Team's brain    your Shared Brains — what you send, what you get, who wrote it
 ◎  Agents' brain   your projects — the notebook your agents share
 ───
 ⟳  Backup · Pro · Settings
```

| Rail item | Caption | What it's for |
|---|---|---|
| **Home** | Home | **Needs you** — one list across the three brains, each row tagged with its brain and holding one button — then one card per brain. See [§7d](#7d-home-and-teams-brain). Where a first launch opens. |
| **Your brain** | Your brain | Your domains (it was **Domains**): one subject at a time — its pages, its health, adding sources. |
| **Team's brain** | Team's brain | Your **Shared Brains** (it was the domain page's Shared Brain tab and a separate Shared Brain view): one table of every Shared Brain you are in, and one page per Shared Brain. No sidebar. See [§7d](#7d-home-and-teams-brain). |
| **Agents' brain** | Agents' brain | Your projects (it was **Projects**): a notebook your agents share. Tabs **Now · Agent harnesses · Starting kit**; see [Project context — what the screen shows](#project-context--what-the-screen-shows). |

**One name per brain, everywhere:** *Your brain*, *Team's brain*, *Agents' brain* — on the rail,
in each page's kicker, in drawers and on Home's cards. (The longer *Your team's brain* and *Your
agents' brain* are retired.)

**Chat is now Ask, and it is a button, not a rail item.** Every brain's header carries **Ask**:
**Ask ‹Shared Brain›** on a Shared Brain's page, **Ask a Shared Brain** on the list, **Ask** on Home.
It opens the same chat as before — and chat still answers **one wiki at a time** (its domain chips
pick which), so Ask on Home opens it on the domain you used last, and the Shared Brains' Ask opens it
on that Shared Brain's read-only copy. Past conversations are in the chat's own list. The view was
not removed: a screen you last had open there still restores.

Then, at the **bottom of the rail**, separated by a gap:

| Rail footer | Caption | What it's for |
|---|---|---|
| **☀/☾ theme toggle** | — | Switch between the dark and light themes. Also in **Settings → General → Appearance**, alongside a **text size** control — four steps from compact to largest, applied across the whole app and remembered in this browser. It scales the type, button and text-box labels included; control heights and icons deliberately stay put, so buttons don't grow into each other. |
| **Backup** | Backup | Back your wiki up to a private GitHub repository and carry it to your other computers (it was captioned **Sync** until 2026-12; the page is titled **Backup and your computers**, and its button is still **Back up now**). |
| **Pro switch** *(v4.2.0)* | Pro | The simple layout, or every detail and control in tables. Directly above Settings, so it is on every screen; free, and never hides a warning, a cost or a task — see [§7c](#7c-simple-and-pro). |
| **Settings** | Settings | Five tabs: General (version, updates, appearance, Pro), AI model & keys (keys, your model, spending limits), Knowledge folder, Agents, Trash. |

Hovering a rail icon shows its full name, and that is also the name a screen reader announces.
(Until v4.3.0 one caption was shortened — **Project context** read *Context*; the place is now
simply **Projects**.)

> **The main column got wider in v3.54.0 — 900px to 1200px.** On a large
> monitor, Ingest, Shared Brain, Projects and Settings used to sit in a
> narrow strip with the rest of the window empty, while Chat filled it. They
> now use the width, so cards and tables can sit side by side. **Paragraphs did
> not get wider**: a run of prose still stops at about 66–68 characters, which
> is where a line stays comfortable to read. The rule is *cap the sentence,
> never the card* — so a wide window buys you more table and more list, not
> longer lines.

### On a narrow window *(v3.76.0)*

The layout adapts to the window's width, in three steps:

| Window width | What changes |
|---|---|
| **1100px and wider** | Nothing. Rail, contextual panel (272px) and main column, as described above. |
| **800–1099px** | The contextual panel narrows to 240px so the main column keeps more room. If the **Getting started** panel is open, it sits **across the top** of the main column instead of down its right side, and the page starts below it — nothing is covered, and it takes at most about half the window's height (it scrolls inside itself past that). |
| **Under 800px** | The contextual panel folds away and the main column takes the full width. A **Sidebar** button appears at the top of the rail, just under the logo: press it to slide the panel out over the main column. It closes again when you pick something in it (a conversation, a domain, a project, *New chat*), when you click beside it, when you press **Esc**, or when you press **Sidebar** again. Page previews open over the whole main column. |
| **Under 600px** (a phone) | The rail becomes a **top bar**: a menu button (**☰**), the place you are in (its brain's tile and name) and the **Sidebar** button. **☰** opens every place — Home, Your brain, Team's brain, Agents' brain, Backup, Pro, Settings — as a panel over the page (a small ◆ on it when something needs you); a choice, **Esc** or a press outside closes it. The page takes the whole width: tab names scroll sideways when they do not fit, and every priced button is whole on screen, its price never cut. |

Measured on the same two domains before and after, with the Getting started panel open: at an
800px window the page's usable width went from **197px to 421px**; at 568px, from **74px to
440px**. No screen scrolls sideways at either width.

The **Mac app** window cannot be made narrower than **960px**, so there you will only ever see the
first two steps; the fold-away panel is for the browser install, or a browser tab you have made
narrow.

### Which screen you land on

**The first time you open The Curator, it opens on Home** — what needs you, and one card per
brain (on a fresh install, the cards say what is not there yet).

**After that, it opens wherever you left off.** The Curator remembers the last
screen you were on, per browser, and returns you to it. Two deliberate exceptions:

- If a screen **failed to load** last time, that one is not restored. You get
  Home instead, rather than the same error every launch.
- If an update **removes or renames** a screen, a stored name that no longer
  exists is ignored and you get Home.

Nothing is remembered across machines; this is a per-browser preference, not
part of your wiki.

### Moving between places *(v4.5.1)*

Press a place on the rail and its highlight moves at once. The old page then
fades out over about a tenth of a second while the new one fades in under it,
so you never look at a blank column, and you can click or type in the new page
straight away — nothing waits for the fade. Each place shows what it last knew
the moment you arrive (your domains, your sync status, the conversation you had
open, the project you were on) and checks for news in the background; if a
check takes more than a moment (over about 150 ms), Sync says **— checking…**
beside the count until it lands — shown once and held, never blinking, and the
same with reduced motion — and anything that changed is redrawn in place. Domains, Projects, Sync and Settings
come back at the scroll position you left them at; Chat opens at the newest
message; a door that goes somewhere specific (**Open in Projects**, **Connect an
agent**) starts at the top. If your system asks for **reduced motion**, the
swap is instant, with no fade at all. Switching to another knowledge folder
clears what the places remember, so the next visit reads the new folder.

### What changed in v3.64.0, and why

The rail went from five entries and a divider to **three and no divider**. The reason is the
second audience: a person who came here to give their agents context saw a rail whose first three
buttons were all about building a wiki, and a line telling them the part they wanted was the
"advanced half". Meanwhile **Ingest** and **Shared Brain** both act on *one domain* and both made
you leave the domain you were looking at to use them — so they moved onto that page, as sections
of it, where the domain is already in front of you.

Nothing was removed. Both full-page views still exist, still answer to their own addresses, and
still restore if one of them is where you left off. What changed is where you reach for them
first.

### What changed in v3.49.0, and why

All three came from one long-time user's report, and each is worth stating
because you may have built habits around the old behaviour:

- **The icons now have names.** He could not tell the Shared Brain icon from
  the Project context (now Projects) icon, and the upload arrow did not read as *Ingest*; he was
  hovering and waiting for tooltips. A tooltip costs a hover every time and
  does not exist at all for keyboard navigation, so the names are on screen.
- **Ingest moved from fifth to second.** It was behind Shared Brain and Agent
  memory — two screens a new user has neither joined nor filled — even though
  adding material is the second thing anyone does.
- **The logo does something.** It was decoration that swallowed your click.

The rail is slightly wider than before to hold the captions at every text size,
including the largest.

### Four things are not rail destinations

**Reading a wiki page** happens in an **overlay** that slides over the main column. You open it by clicking a `[source: …]` citation in a chat answer, or from a domain's page list. Press **Esc**, click the dimmed area outside it, or click its **✕** to close it. It never survives moving to another rail item. *(v4.5.1)* When the overlay holds text you typed into one of its fields (a folder path, an agent's name), a click outside it does not close it — use **Esc** or **✕** — and a rail press first asks **Discard what you typed?** (**Keep editing** stays; **Discard and go** goes). See [§11](#11-read-a-wiki-page).

**Wiki Health** lives **inside a domain**. Open **Domains**, pick a domain, and the **Wiki health** panel is the **Health** tab of that domain's page — because a health problem is always a problem with one specific wiki, not with the app. See [§17](#17-wiki-health).

**Ingest** lives inside a domain too, as of v3.64.0 — the **Add** tab of the domain page (the **Ingest** section until v4.4.0),
where the files land. It is the same panel, not a copy of it. The full-page Ingest view has no
button any more; it still opens if it was the last screen you used.

**Shared Brain** is the same shape: the **Shared Brain** tab of each domain page shows the
connections *that* domain contributes to. Since v4.7.0 you turn the feature on, join a group or set
one up from the domain itself (**··· › Join a Shared Brain…** / **Start a new Shared Brain…**, or the
tab's own buttons); the full view is still there, in Pro (**Open the Shared Brain page**). See [§7b](#7b-the-three-places--ask-knowledge-context).

### How help works in the app

Every screen in The Curator explains itself the same way. Once you know the
shape you can stop reading it and just use it.

**The mark.** A small violet **ⓘ** sits at the end of a title or a block
heading. Click it to open a panel with a violet left edge; click again, or
press **Esc**, to close it. That is the whole affordance everywhere in the
app: one colour, one shape, one meaning — "there is an explanation here."

**What is inside the panel (since v3.71.0).** Every ⓘ opens the same shape,
top to bottom:

| Part | What it is |
|---|---|
| **Lead** | One plain sentence — what this thing is, in your own words |
| **Picture** *(sometimes)* | A small diagram, a table or a short list of steps — the fastest way to show, not just tell |
| **Points** | Up to three short lines, one idea each, each with a small icon |
| **Try** *(sometimes)* | One sentence naming a control on this same page, worth pressing |
| **User guide card** | A link at the foot of the panel — book icon, the section title, and an arrow showing it opens in your browser |

An explainer is written for someone who has never read this guide and never
will; anything longer than that lives here, one click away behind the card.

**Nothing you need is hidden behind it.** Explanations fold. These never do:

- **warnings and banners** — a warning you have to click to find is not a warning
- **what something costs** — the price stays on the button
- **refusals and errors** — including the reason a scan would not start
- **the result of something you just pressed** — a self-test outcome, a saved
  confirmation, a validation message
- **anything that depends on the state of your project** — an explainer reads
  true whether you have one document or a hundred, so it never says "nothing
  here yet" or "Start here."

If a fold is open when the screen refreshes underneath you, it stays open.

**Since v3.67.2, one rule also separates a passing confirmation from a warning.** Confirmation of
something that just worked — a copy, for instance — appears briefly in the bottom-right corner and
closes on its own; it never carries a cost, a destructive outcome, a failure, or anything still
blocking you. Anything that qualifies as one of those stays on the page, unfolded, exactly as the
list above already required — a warning, a cost, a refusal and a result never move to the
corner and time out.

**Every top-level ⓘ opens with the same frame.** Second brain → Shared Brain → Agent memory, in
that order, with "you are here" marked on the place you are reading from — because everything in
The Curator is one connected system: build a second brain from what you read, share it with a
team, and give it to your agents. See [What is this app?](#1-what-is-this-app).

**The block shape is no longer Settings-only.** A heading, a short lede with its ⓘ at the end, a
body, and a hairline before the next block — that is now a shared piece any screen can be built
from, and [Project context](#project-context--what-the-screen-shows) was the first outside Settings to
use it (*v3.55.0*). Since v4.3.0 the Projects page is built from the newer [shared
kit](#the-shared-kit-v430) instead, and each of its tabs opens with one sentence and a **How this
works** door — the same ⓘ mechanism, with a word on it.

### Buttons — what the look tells you

Buttons are a system, not a palette. **The look is the button's job, not its
importance**, and it is the same on every screen:

| Look | Name | What it means | Example |
|---|---|---|---|
| **Filled violet** | primary | *The* action that finishes the step in front of you. There is at most one per card, row or panel | **Choose files**, **Install for me**, **Save scan limits** |
| **Outlined** | secondary | Every other real action — fetch, test, inspect, go back | **Check for updates**, **Run self-test**, **Copy it myself** |
| **Plain text, no box** | ghost | Reversible or dismissive: Cancel, Dismiss, Close, Copy, Skip, Disconnect | **Copy**, **Cancel** |
| **Violet tint with a ✦** | spends money | This one makes a paid AI call — and the estimate is written on the label | **Ingest**, **Start batch**, **Compile to wiki**, **Verify AI connection · $0.0001** |
| **Red tint** | destroys data | Deletes something. Filled red only ever appears **inside a confirmation dialog**, where deleting *is* the action you came for | **Delete**, **Revoke** |

Two things follow from that, and both are deliberate:

- **The buttons that cost you something are never the most inviting thing on
  screen.** A paid or destructive action is *tinted*, never filled and never
  glossy, so a filled violet button is always safe to press.
- **A panel with two filled buttons is a bug**, not a choice. If you see one,
  it is worth [reporting](https://github.com/talirezun/the-curator/issues).

Buttons come in two heights and you do not have to think about which: a button
standing on its own in a section is the regular size, and a button inside a
card, a row or a table is the small one.

**The pointer tells you what you can press (v4.2.0).** Anything that opens or does
something — a button, a row, a menu item, a link — turns the mouse pointer into a
**hand** when you point at it; a control you cannot use right now shows the
**not-allowed** pointer instead, and plain text and empty space keep the arrow. In every
drop-down menu (the model picker, **+ Add a domain**, **Connect an agent harness**, the
reading budget, the filters) the row under the pointer, or the one the arrow keys are on,
is **highlighted** in both the dark and the light theme. Before v4.2.0 the pointer never
changed and the highlight was invisible in the dark theme, so a menu that worked read as
broken.

### Where did that tab go?

If you used The Curator before this release, this is the whole map:

| The old tab | Where it is now |
|---|---|
| **Chat** | **Chat** in the rail, first. Picking a domain is the composer's **Domain** picker (v3.72.0; was a **DOMAINS** pill row above the thread, v3.64.1 → v3.71.x), not a dropdown, and the conversation list now spans every domain at once rather than one domain at a time — see [The chat interface](#the-chat-interface). It is no longer the screen the app opens on — see [Which screen you land on](#which-screen-you-land-on). |
| **Ingest** | Gone as a rail destination since v3.64.0. It is the **Add** tab of each domain's page in **Domains** (v4.4.0; the **Ingest** section before it) — the same panel, on the page that names where the file will land. The full-page view has no button any more; it opens only if it was the last screen you used. |
| **Wiki** | Gone as a destination. Open pages from the **Pages** tab of any domain's page in **Domains**, or by clicking a citation in chat. |
| **Health** | Gone as a destination. It's the **Wiki health** panel inside each domain in **Domains**. |
| **Domains** | **Domains** in the rail. Now the hub, and since v3.64.0 the host of everything that acts on one domain: overview, ingest, pages, projects, Shared Brain and wiki health. |
| **Shared Brain** | Gone as a rail destination since v3.64.0. Each domain page carries a **Shared Brain** tab for the connections *that* domain contributes to; since v4.7.0 you enable the feature, join a group or set one up from the domain itself (**··· › Join a Shared Brain…** / **Start a new Shared Brain…**, or the tab), and the full view is reachable in Pro (**Open the Shared Brain page**). |
| **Sync** | **Sync**, in the rail *footer*. |
| **Settings** | **Settings**, in the rail *footer*. |

### The previous interface is gone, as of v3.41.0

Through v3.40.0, the old seven-tab app kept running alongside the redesign at `/old`. **v3.41.0 deleted it outright** — `index.html`, `app.js`, `styles.css` and `markdown.js` are no longer on disk, and `http://localhost:3333/old` now redirects straight back to `/`, the redesigned interface. There is no way to reach the previous interface any more, in the browser install or the Mac app.

If you were relying on the old interface for OpenRouter's absence there, or for anything else — that distinction no longer applies, because there is only one interface now. Everything works exactly as it did before in the redesigned interface — same server, same files on disk, same wiki.

The one-time "The Curator has a new look." notice and its **Use the previous interface** link were part of the same deletion and no longer appear.

### Project context — what the screen shows

> **A project is a notebook your agent harnesses share: they read it when they start, and write in
> it when they stop.**

An **agent harness** is the app an AI agent runs in — Claude Code, Claude Desktop, Codex, Cursor,
Antigravity, opencode and the like. Since 6.1 the page says **agent harness** everywhere, in Simple
and in Pro *(until 6.1 Simple's headings said "agent" and Pro's columns "harness")*. The words on
disk and in the MCP tools did not change.

The rail item is **Projects** *(v4.3.0; it was **Context**, and the page was titled **Project
context**, from v3.62.0 to v4.2.x — same screen, same files on disk, same MCP tools)*. The page is
headed **Agents' brain / Projects**. Pick a project in the sidebar and the page shows **one
project**: a header, then **three tabs — Handoffs · Agent harnesses · What they read** — the
same three in Simple and in Pro. *(v4.13.0, owner decisions N-9 to N-17: the first tab was
**Next session** from round 3 until v4.12.x, and **Now** before that; the third was **Starting
kit** until round 3. The remembered-tab ids on disk did not change.)*

**The words on this page (v4.13.0).** A **save** is one write by an agent harness. A **handoff** is
what a save leaves for the next agent (until v4.13.0 the page said *note*). The **latest handoff**
of each agent harness on each computer is kept in full; an older save keeps only its headline. The
files on disk keep their names — `state/`, `current.md`, the `scope` argument — see [The word on
screen and the word on disk](#the-word-on-screen-and-the-word-on-disk).

![The Projects page as it was in release 6.1, before round 3, on the synthetic demo workspace, light theme: the header with its sentence and the Connect an agent harness button, the relay for the last 7 days with its next-session node, a Who resumes from it list, an amber needs-you band and the tabs Now, Agent harnesses and Starting kit. Round 3 and v4.13.0 replaced this layout; the diagram below shows the page as it is now.](images/curator-projects-page.png)

*This picture predates round 3 and shows an old layout. The diagram below describes the page as it is now.*

```text
┌─ Agents' brain / Projects ──────────────────────────────────────────────┐
│ exhibit-site ⓘ                     [Connect an agent harness]   [···]        │
│ Claude Code and Codex can continue from Claude Code's handoff, 8 min ago.     │
│                                                          ◆ 1 need a step      │
├───────────────────────────────────────────────────────────────────────────────┤
│  Handoffs  │  Agent harnesses  │  What they read                              │
├───────────────────────────────────────────────────────────────────────────────┤
│ Needs you            ◆ Codex · Instructions old           [Fix]  [›]          │
│ Latest handoff   (Claude Code · this computer · 8 min ago)  ›  opens it       │
│    headline · one line · 3 next steps · 1 open question · 2 more parts        │
│        └──► Who can continue on this computer:  ✓ Claude Code   Resumes       │
│                                                  ◆ Codex  Instructions old    │
│ Handoffs · last 7 days                                                        │
│   Mac mini     ●──●────●●──────◉ ┊ now      (every dot opens that save)       │
│   MacBook Pro  ──●─────────●──── ┊                                            │
│ Earlier work (3)                                                       ›    │
│ Every save   41 saves = 4 handoffs kept in full + 37 replaced …          ›    │
└───────────────────────────────────────────────────────────────────────────────┘
```

#### The header

| Part | What it holds |
|---|---|
| **Brain kicker and title** | *Agents' brain / Projects*, the project's name and **ⓘ** (what a project is, with a link to this section) |
| **One line of state** | What is really on disk and on this computer: who saved last and which agent harnesses can continue from it (*"Claude Code and Codex can continue from Claude Code's handoff, 8 min ago."*), with a **◆ N need a step** count while any need you (off the Handoffs tab the count is a link that opens the Handoffs tab's **Needs you** list), and a **Checking…** mark while the setup check runs |
| **Connect an agent harness** | **Always secondary** (outlined). It opens the [connect flow](#connect-an-agent--one-flow) in a drawer. The view's one primary button is elsewhere (below) |
| **"···"** | **Copy the instructions** (the block for the file your agent harness reads, [§13b](#making-sure-your-agent-actually-does-it)) |

There is no page-wide at-a-glance band and no page-wide needs-you band. Each tab draws its own
picture under the tab strip, and **needs-you items live in exactly one place: the top of the
Handoffs tab**. **Check again** is on the Agent harnesses tab.

<a id="the-picture-at-a-glance"></a>

#### The picture at a glance

Each tab has one picture of its own, under the tab strip.

| Open tab | The picture |
|---|---|
| **Handoffs** | **Handoffs · last 7 days** — the saves timeline, in Simple and in Pro: every save a dot on a straight lane, one lane per computer, a dashed *now* line, the latest handoff a ringed dot. **Every dot opens that save** in the drawer. Pro adds **7 days · 30 days · All**, one lane per agent harness × computer, and saves per day |
| **Agent harnesses** | **The grid** — agent harness × computer ([below](#the-tabs)) |
| **What they read** | **What they read at the start** — the start drawn to scale against the window, *measured just now* ([below](#the-tabs)) |

<a id="the-needs-you-band"></a>

#### Needs you — the one home of needs-you items

At the top of the **Handoffs** tab, **Needs you** lists everything that needs a step from you,
**one row per problem** and nowhere else on the page. *(Until v4.13.0 this list was called
**Before your next session**, on the Next session tab.)* Each row has the **effect** as its title
(for example *"Codex · Instructions old"*), the server's sentence as the detail line, **one fix
button**, and a **›** that opens the row's drawer with its steps. The first row's fix is the view's
**one primary button**. A fix appears once on the page. Amber means *needs you*, and only that: a
warning that asks for nothing stays a plain notice. Every other place that names a project's need —
Home, the grid on Agent harnesses — links here with **Fix it in Handoffs ›** (it was *Fix it in
Next session ›*).

The reason words are a **closed list**. They say the effect; the cause is the detail line:

| Reason word | Means |
|---|---|
| **Not connected** | The agent harness cannot reach The Curator from this computer |
| **No skills** · **Skills old** | It has no skills for The Curator on this computer, or old ones |
| **No instructions** · **Instructions old** | The project's instruction file lacks the Curator block, or has an old one |
| **Saves under another name** | Its save went under another name (another harness's name, or `main`) |
| **No save yet** | Everything is set up and only its first save is left |
| **Folder not set** | This project's folder is not set on this computer and a harness is waiting on it |
| **Not connected here** | Not installed or not set up on this computer; a quiet **Connect…** is offered, never amber |
| **Connected · entry not found** | Not a need (grey, with an ⓘ): the harness reaches The Curator from this computer — it was used here lately or its connection is open now — but its settings file was not found, so The Curator can't confirm how it connects. It still counts as in use |

On **Home** (not here), a project's optional need — *Skills old*, *Instructions old*, a set-up
prompt — can be put aside with **Not now · back in 3 days** ([§7d](#home--what-needs-me-anywhere)).
*Saves under another name* and *Not connected* for a harness in use are never offered that.

A row's title is never a file path: a folder is named by its last name (the full path is in the
drawer, and in Pro's detail line). When the problem is a file in the project's folder — the
folder isn't marked as this project yet (no `.curator-project`), it names another project, or
that file isn't committed or pushed — the fix is **Copy a message for your agent harness**: a
message asking your agent harness to make that one change and to commit and push it. You paste
it into the agent harness; The Curator never writes to the folder and never asks you to run a
command. When the folder's `.curator-project` names another project, the row's line says
*"names another project, or this is the wrong folder"* — The Curator cannot tell which is wrong —
and its **›** opens this project's instructions drawer, where **Change folder** is, if the folder
setting is the mistake.

When an agent harness **on this computer** saved under another name (**Saves under another
name**, *"under “main”"*), the fix is **Copy the fix message**: a message to that harness telling
it to save under its own name from now on, to update the old Curator part of its instruction file
when it is old (your own lines stay), and to save once now. It carries the same instructions
**Copy the instructions** copies.

A save **another computer** made under another name is that computer's matter: a plain notice,
never a needs-you row here.

**When nothing needs you**, **Copy "continue" prompt** (on the latest handoff) is the page's one
primary button.

**Before the first save** the tab shows a three-step rail — **Connect an agent harness → Give it
this project's instructions → Let it save once** — with the pending step's one button (**Copy the
instructions** / **Show the file**, then **Copy the first message**), and *"No handoff yet"* where
the latest handoff will be. Anything that already needs you — a folder without its
`.curator-project`, an instruction file that names another project, another copy of the project on
this computer — is listed **under the rail** in **Needs you**, and counted on the header (**◆ N
need a step**), on the tab and on the project's sidebar row; the rail's pending step keeps the
page's one primary button, so the rows' fixes are secondary. A press appears once: a row whose fix
would be the rail's own button (**Copy the instructions**) opens its agent harness's steps instead.
The sidebar, the header and the tab always show the same count.

<a id="the-tabs"></a>

#### The tabs

| Tab | Simple shows | Pro adds |
|---|---|---|
| **Handoffs** | **Needs you** (above). **Latest handoff** as a compact card — the harness's monogram, computer and age, the headline, one line and counts such as *"3 next steps · 1 open question · 2 more parts"* — which opens the **Latest handoff** drawer. Lines from the card flow into **Who can continue on this computer**: one pick per agent harness with a state word — **✓ Resumes**, **◆** a reason word, or **○ Not connected here** (with a quiet **Connect…**). Then the saves timeline **Handoffs · last 7 days** (the tab's picture; every dot opens that save), with its legend in the ⓘ (not four lines under it). Then two rows: **Earlier work (N)** — the latest handoff of earlier work, kept in full, grouped by agent harness (*"the latest handoff of earlier work · kept in full · Claude app 41 · Antigravity 3"*) — and **Every save**, which says what was kept (*"817 saves in the last 7 days = 48 handoffs kept in full (3 latest + 45 older) + 769 replaced (headline only) · 2 computers"* in Pro; Simple says *"817 saves in the last 7 days · 48 can be opened in full · 2 computers"* — one window, physical computers) and opens a table of every save in the range | **7 days · 30 days · All** on the timeline; one lane per agent harness × computer instead of one per computer; **saves per day** under the axis; the name each save was saved under, in the save drawers |
| **Agent harnesses** | **One grid: agent harness × computer** — this computer first, then each of your other computers *"as of its last backup, ‹age›"*. A cell is one mark and one word: **✓ Resumes**, a ◆ reason (*Instructions old*) with **Fix it in Handoffs ›** (the fix lives once, in the Handoffs tab's **Needs you**), or **Set up later · ‹reason›** for a harness not in use on this computer (no ◆; **I use it** in its drawer brings the ◆ back); under it **● in use now**, *open now* or *used ‹age›*. **The Claude app** is one row, with *Code tab* under its name: its Code tab is an agent harness that resumes from Claude Code's handoffs; its chat is never a row here (v4.13.0). A **Claude Code** row (the Terminal, VS Code, JetBrains) is shown only when its own setup is found on this computer or it was used here; otherwise one quiet line says *"Claude Code in the Terminal, VS Code or JetBrains: not set up here"*. Another computer's cell says only what its saves prove — *"Saved 25 min ago · setup not known here"* or *"No save there"*; when that harness has a newer save from there on GitHub that is not here yet, the cell says so, and **Back up now** brings it in — and the line under the grid says: *"For other computers we only know what they saved — not their setup."* A harness's name opens its drawer (its four checks, what other computers' saves prove). **This project's instructions**: file chips (*"✓ CLAUDE.md · current + your edits"*, *"◆ AGENTS.md · old"*), **Copy the instructions** (the primary when a file is old) and a **›** to the instructions drawer. Notices: files only on this computer (**Back up now**) and what does not travel. Full chapter: [§13e](#13e-the-setup-check-in-the-app) | Under the grid, the steps table with *"checked … ago"* and **Check again**: one row per agent harness × **Connected** (its settings file) · **Knows The Curator** (its skills folder) · **Knows this project** (its instruction file, for example *"CLAUDE.md · current + your edits"*) · **Saved from here** (the proof, for example *"1 day"*). *Can't check here* is a marker with an **ⓘ** that says why — for example, the skills can be in your Claude account, which The Curator can't read — and, when the harness resumes anyway, *It still resumes: it saved from here.* No prose in a cell. Since v4.13.0 the table has **no "Another computer" column and no "Next session" column**: the grid above says both, per computer, by name. **Skills on this Mac** (one row per skills folder, which harnesses read it, **Up to date** / **Skills old**) |
| **What they read** | **What they read at the start** — the picture to scale, *measured just now*, with **Window size** chips and **Change window or budget…**; then three rows, each opening the drawer on the right with the row kept selected: **Brief** · **Foundational documents** (**Add a document…**) · **Your brain and Team's brain** (**Add a brain…**) | Token figures instead of words; nothing else is Pro-only |

**The picture on What they read** *(v4.13.0)*. The headline is what every agent harness reads at the
start (*"≈3,800 words"* in Simple, tokens in Pro) and its share of the window (*"2% of a 200k
window · … left for the work"*). Under it, the start is drawn **to scale** against the window, then
**enlarged**, in named parts, in the order an agent meets them: **The Curator's guide** (how to use
The Curator) · **Brief** · **Latest handoff** (where the last agent stopped) · **Recent saves
(headlines)** (one line per save) · **List of the other documents** (so an agent can ask for one) ·
the **foundational documents, always read**. When you have set your agent harness's own share, it
is drawn beside The Curator's part, labelled *your estimate*. The picture is measured again after
every change on the tab and when the window comes back into focus; *measured just now* says when.
The **Window size** chips (200k, 400k, 1M and this computer's setting) redraw the picture against
another window — a comparison only, nothing is saved. A start that does not fit the window says so
in both modes: *"The start does not fit this window."*

**Change window or budget…** opens one drawer with three pickers: **Window** (the context window of
the model your agent harness uses — for this computer), **Reading budget** (caps only the
foundational documents read at the start — for this project) and **Your agent harness's share**
(your estimate of what the agent harness itself puts in the window — never measured; it changes
only the picture). A budget or share saved before v4.13.0 that is not one of the presets stays as
its own option (*Custom · …*, *Your own · …*) — never swapped for a preset. *(Until v4.13.0 these
pickers were the **Reading budget** row and its drawer.)*

#### The sidebar marks

Each project row in the sidebar is **two lines**: the name, then *"‹agent harness› · ‹age›"*, with
**one mark** at the right from the project's **last-known reading**: **◆ n** when n steps need you,
**✓** when an agent harness resumes, **○** before a first save, and the turning mark while the
open project is being checked. A project never checked on this computer has no mark.

<a id="the-drawer--one-reader-on-the-right"></a>

#### The drawer — one reader on the right

Details open in a **drawer**: the app's one reader on the right, the same panel that opens a wiki
page or a handoff, holding a drawer instead. Every drawer follows **one pattern** (P7-13):

| Part of a drawer | What it holds |
|---|---|
| **Head** | A small kicker (*agent harness*, *project*, *reading*), the title and **ⓘ**, the state's marker and one line |
| **Body** | What the drawer is for (below), in groups with route labels (*this computer only*, *the project's git*) and **one action per line** |
| **Steps** | Where there are steps, ONE boxed **steps rail**. Before you pick an app or agent harness it is a **preview** — numbers only, nothing marked. After a pick it is a **to-do rail**: done steps ✓, the step you are on a **ring** in the brain's colour, every step at full contrast. A form you fill in order (start or join a Shared Brain) is a **wizard rail**: the same box with *Step N of M* on it and the later steps dimmed. ◆ is never on a rail — it only means *needs you* |
| **Footer** | A destructive button on the left, when there is one, and the main action or **Close** on the right. The footer stays **pinned** at the bottom while the body scrolls, so its buttons are never cut off |

Focus moves to the drawer's title when it opens and **Tab stays inside** it. **Esc**, **✕** or
**Close** shuts it, and focus returns to the row or button that opened it. A file or a sheet opened
**from** a drawer (**Show the file**, **Open this project in ‹harness›**) takes its place; closing
it brings the drawer back. A drawer that is open while the page re-checks follows the new reading
in place.

| Drawer | Opens from | Holds |
|---|---|---|
| **An agent harness** | Its row's name or **›**, a needs-you row's **›** | Kicker *agent harness*, the title, a marker and one line. When it resumes: **four status checks** (separate marks, no connecting line). When a step is left: the **to-do steps rail** (P7-15) — a boxed rail where the step you are on is a **ring** in the brain's colour (◆ is never on a rail; it only means *needs you*). Then groups: **Connection · this computer only** (its settings file) · **Skills · this computer only** · **Instructions · the project's git** (the file and its word — *current*, *current + your edits* or *old instructions* — with a fold, **Your edits** or **What changed**, which in Simple says the difference **line by line in one sentence** — *"3 old Curator lines to replace · 1 new line comes in · your 1 line stays · the domain you added is kept"*, or *"The Curator's part is current · your 2 lines stay"* — and in Pro adds, under that sentence, the word-level difference without colour (no markdown code ticks): a gutter word *yours* or *current* on a current block; on an **old** block the lines that are only in your file say *old Curator words* when they are The Curator's own earlier wording, which the update replaces, and *in your file* otherwise — never *yours*; folded in Simple, open in Pro. When your edits say "not" or "never", ONE line says so **outside** the fold, in Simple and Pro alike: *Your edits say "not" or "never" · **Show your edits*** — the button opens the fold, so you can check an edit such as "never save" that your agent harness would obey.) · **The proof · this computer** (*Saved … under its own name*, or *Saved under another name*). Footer: **Show the file** and **Remove from this computer's list**; a fold **What The Curator read, in full** (open in Pro) |
| **This project's instructions** | The file chips and the **›** on Agent harnesses | The line under the title counts the files by state (*"1 old · 1 missing"*, *"2 current"*). When a file is old, the update comes **first**, above the files: the **"Update AGENTS.md · 3 steps"** rail and its one main button (see below). Then one group per file (*"Read by Codex · the project's git"*) with its word and the difference fold (a one-sentence line summary in Simple; the word-level runs in Pro); a **Project folder** group (**Change folder** / **Set the folder…**). Each file says whether it is *saved in the project* (and sent to GitHub) — never git's "committed". The update rail: **Copy the instructions** → **Replace the old Curator part** (keep your own lines) → **Save the change to the project**. Buttons: **Copy the instructions** (primary) and **Copy a message for your agent harness** — a message asking the harness to replace only the old Curator part, keep your lines, keep the block at the top, then commit and push, with the current instructions appended. **The app never writes the file** |
| **Latest handoff** | The Latest handoff card | Every part of the handoff, and how many earlier saves that agent harness made. **Delete this handoff and its journal…** on the left (it asks first), **Copy "continue" prompt** on the right. The full reader is [Reading a handoff](#reading-a-handoff) |
| **A save** | A dot on the timeline, a row in **Every save** | *"Latest handoff · kept in full"* or *"Older handoff · only its headline is kept"*, then **This save**: who, where, when. A dot that holds several saves close together lists them, each a press. The full text only for a kept handoff; an older save says what replaced it. Footer: **Copy "continue" prompt** on the latest, **Open the latest handoff** on any other |
| **Earlier work (N)** | The Earlier work row | The latest handoff of earlier work, grouped by agent harness, each kept in full and opening its own drawer |
| **Every save** | The Every save row | The sum (*"N saves = … kept in full + … replaced (headline only)"*), then a table — **Saved · Agent harness · Computer · Headline · Kept** (*in full* or *headline only*); Pro adds **Saved under**. Each row opens that save |
| **Connect an agent harness** | The header's button, **Set it up for me…** | [The connect flow](#connect-an-agent--one-flow) |
| **Brief** · **Foundational documents** · **Your brain and Team's brain** · **Change window or budget…** | The rows and the link on What they read | Described under [What they read](#what-they-read--what-every-agent-reads-first), below |

**Motion and loading** *(P7-12)*. The setup check **starts the moment a project is selected**, in
parallel with reading the project. The last good setup reading is **kept on this computer** and
drawn at once after a relaunch, the header saying how old it is (*"as of ‹age›"*) and every
*Resumes* it would draw said as *Checking…* until the fresh check answers — so the page never starts
empty and never shows a stale "Resumes". A re-check over a reading the page already has is quiet:
*"Checking…"* appears only if it takes longer than 400 ms (its place is kept, so nothing moves). A refresh
**patches the page in place**: no blink, focus and scroll are kept. Panes that are loading show
**skeletons in their final shape**. Every **Copy** says **Copied ✓** at once (and rolls back with a
toast if the clipboard refuses). Hovering or focusing a tab **prefetches** its data. One motion
vocabulary — 120 ms for feedback, 180 ms for panels — and reduced motion is respected. The kept
reading lives outside the knowledge folder (`<user data>/.setup-readings/`), is never synced, is
private to your account, does not keep the text of your files (neither the word-level differences
nor the lines that quote them), is **deleted with its project**, and is pruned — never served —
once it is older than 30 days.

<a id="status-markers"></a>

**The status markers are a closed list** — each a shape, a word and a tone, never colour alone. (A
check inside a drawer says its own word instead — *Done.*, *To do.*, *To fix.*, *Can't check
here.*, *Not checked yet.*) Another computer's setup cannot be seen from here: it is drawn as a
static **?** glyph and *"Can't be seen from here"*, never as a failure.

| Marker | Means |
|---|---|
| **Resumes** *(Ready in Pro's table)* | Nothing to do on this computer |
| **Needs you** | One step from you — the fix is in **Needs you** on the Handoffs tab |
| **Not connected** · **Not set up** · **Not yet** | Not set up on this computer, or not yet |
| **Unknown** | The Curator could not check it here |
| **Checking…** | A check is running |
| **Failed** | Something did not finish; the notice beside it says why |

**Most of the page is read-only.** Agent harnesses write the handoffs and the journal over MCP;
the app shows them. Yours to change here: the **brief**, the **foundational documents** and their
start state, the **brains** a project draws on, the window and reading budget, and — from the Agent
harnesses tab — the setup of each agent harness. A handoff can be deleted ([Deleting a
handoff](#deleting-a-handoff)); it cannot be edited.

**The sidebar** lists your projects under **+ New project**, which opens a **drawer inside Agents'
brain** (it no longer jumps to Your brain): the name — slugged as you type, *"Will be created as
“my-new-project”"* — checked while you type (a name The Curator keeps for itself, or one the domain
already has, is refused before you press), the domain (the open project's, or a choice when you can
write to several), and **Create project**. You land on the new project's page, where the brief and
documents come later. With no domain you can write to, the drawer says so in one sentence. With no
project yet the page says *"No projects yet. + New project adds one to a domain."* Each row is the domain's identity dot, the
project's name, then a second line *"‹agent harness› · ‹age›"*, and one mark at the right from the project's last-known setup reading (**◆ n** needs you · **✓** resumes · **○** before a first save; none for a project never checked on this computer). With Pro on, a
**Filter projects…** field sits at the top. The screen opens on
the project written to most recently, and every age on it keeps moving while you watch.

<a id="connect-an-agent--one-flow"></a>
#### Connect an agent harness — one flow

*New in v4.3.0; in a drawer since 6.1.* Connecting an agent harness used to be two places —
Settings › MCP bridge (now **Agents**) for this computer, the Context page's step 5 for the project.
It is one flow, started from a project, in a drawer on the right. **The Curator sets it up for you
where it can; otherwise it shows exactly what to paste.**

*v4.11.1:* both Connect drawers (this one and **Connect a chat app** below) share ONE layout, in
this order: the kicker, the title and its ⓘ, a state line (here *"2 need a step · 1 resumes"*), the
four steps as a **preview** (numbers only, nothing marked, until you pick), the question and the
search field, the list, ONE quiet line to the other door, and **Close**. After a pick, step 1 is ✓
with the name and **Change** under it; the ring moves to step 2.

| Step | What happens |
|---|---|
| **1 · Which do you use?** | One question and one search field. Type an app, an editor or a command — *VS Code*, *ChatGPT app*, *claude*, *agy* — and the list narrows as you type. **Found on this Mac** comes first (this project's own harnesses at the top), then **Others The Curator knows** (folded after three until you search, into ONE row such as *"10 more · OpenCode, Gemini CLI, Cline…"*; opened, it lists the same rows). Each row is ONE agent harness, with a plain line saying where it runs — *"Runs in Terminal · ChatGPT app · IDE extension"* — and its state. A harness on this project says the same word as the Handoffs tab (**Resumes**, or why it needs you, such as *Instructions old* or *Saves under another name*). **The ones that need you come first, in the order the Handoffs tab's Needs you lists them, and the first carries a "Start here" tag**; the ready ones follow. Others say **Not on this project** (set up on this computer, not yet for this project), **Not set up**, or **Connected in the Claude app only**. A harness whose own settings file names The Curator but cannot work says **Needs you** with the reason on its row — the file is not valid JSON (for the Claude app and Claude Code, which read their files as strict JSON, a comment or a trailing comma stops them loading it), its launch line points at a missing file, the entry has no launch command, or it reads a different knowledge folder (a file that starts with a byte-order mark is read as the app reads it); it is never **Ready**, here or in Settings › Agents (v4.11.2). For an app whose tolerance of comments is not verified (Cursor, Devin Desktop, Antigravity and others), a working entry in such a file keeps its normal state with one plain line: *"‹file› has comments or trailing commas — check ‹app› loads it"*. A broken entry in the Claude app's file is the Claude app's to fix, never Claude Code's. A group shows its count only when it holds more than one. **Another agent…** names one The Curator doesn't know. Picking one adds nothing yet: **Change** goes back to the list and leaves the project's list as it was |
| **2 · Set it up here** | The picked harness's name, where it runs, and — where the maker confirms it — *"One setup covers all three."* with the file they share (ⓘ explains). Under **On this computer**: The Curator's MCP entry in that file. **Set it up for me** (**Update it for me** when an older entry is there) where The Curator can write it — with the preview of exactly what changes and a backup of the original ([§13](#connecting-your-tools-install-for-me-v3850)) — or, where it can't, *"Paste this into them:"* with the setup text and **Copy the setup text**. Its skills belong here too. Once per computer, for every project |
| **3 · Knows this project** | Under **For this project**: the agent instructions pasted into the file it reads |
| **4 · First save** | The proof: its first save of this project from this computer |

A place that runs on the maker's servers — Codex cloud, Claude Code on the web, Copilot's cloud
agent, Cursor's Cloud Agents — is said once, quietly, under the steps (*"Not covered by this
setup: …"*): it cannot reach The Curator on your computer. Which places share one setup, harness
by harness, is in [§13d](#where-each-agent-harness-runs--one-setup-several-places).

**The two-setup cases.** Searching *Claude app* finds two rows, because there are two products
with two setups (owner, 2026-12-03): the **Claude app**, whose Chat AND Code tab read the Claude
app's own settings file, and **Claude Code**, the command-line agent harness the Terminal, VS Code
and JetBrains run, which reads `~/.claude.json`. The ⓘ on each row says so. One is never counted as
set up because of the other: Claude Code named only in the Claude app's file reads **Connected in
the Claude app only**, and that is not set up. Searching *gemini* finds Gemini CLI and **Gemini Code
Assist in JetBrains**, which keeps its own `mcp.json` in the IDE's configuration folder; The
Curator lists it and says so, and cannot check it. Since v4.13.0 this door lists the **Claude app** as
an agent harness for its **Code tab** (the same row as on the Agent harnesses grid); its chat is
connected from **Connect a chat app**. Pressing a chat app here takes you to **Connect a
chat app**. The drawer's last line does the same: *"Only want to ask your notes from the Claude
app? Connect a chat app ›"*.

The rail of steps at the top moves on as the readings do. The harness joins this project's list
only when you go ahead — **Set it up for me**, **Copy the setup text**, or *"Add ‹harness› to this
project"*. Each part shows its outcome where you pressed; when every part is done, a notice says
*"‹harness› is set up for this project."* — *"Open it and say “save where we are” — the handoff
appears on the Handoffs tab."* **Done** closes the flow; **Change** (under the steps) goes back to
step 1.

**Every "connect your agent" door leads here**: the header's **Connect an agent harness**, a row's
**Set it up for me…**, Pro's **Table** view's **Set it up for me…**, the three steps' **Connect**,
the [Getting started](#5-first-run--the-getting-started-panel) panel's *Connect your agent*, the card
Domains shows after you create a project, and the notice at the top of Settings › Agents —
*"Connect agents from a project."* Settings › Agents keeps its machine-wide detail; with Pro on, the
same install is **Install for me** there.

#### Connect a chat app (Your brain)

*New in this release.* A **chat app** — today, the Claude app's **Chat** — can search your domains
(or a Shared Brain) and save to them. It needs **two things and a question to try**, and never a
project, an instruction file or a first save. Open it from **Connect a chat app** at the foot of
Your brain's sidebar (owner decision B-10), from **Settings › Agents** (its **Connect a chat app**
link), or from the last line of **Connect an agent harness**.

| Step | What happens |
|---|---|
| **Which app?** | The same search, in the same layout as Connect an agent harness: a state line (*"No chat app connected on this Mac"* until one is), the four steps as a preview, the list, and one quiet line, *"Working on a project with an agent harness? Connect an agent harness ›"*. **Chat apps** first — the Claude app *"Runs in the Claude app's chat · its Code tab"*, **Ready** when its own settings file names The Curator; then **Others** — *"Another app that can use add-ons (MCP) · You paste the setup text into it"*, which shows the setup text with **Copy the setup text**, the skill and the question to try. The chat door lists chat apps only (since v4.11.2): an agent harness appears only when you search for it, and pressing it takes you to **Connect an agent harness** |
| **Connect** | *Connected to The Curator* — the Claude app's own settings file, this computer only. **Connect** is the same installer as everywhere else: you see exactly what changes first, a copy of the file is kept, and nothing is written before **Apply**. Then quit and reopen the Claude app. **One install covers its Chat and its Code tab**; the Terminal, VS Code and JetBrains read Claude Code's own settings |
| **Add the skill** | *Knows how to use The Curator* — the `my-curator` skill, kept on your Claude account: **Download the skill**, then in Claude: **Customize → Skills** → upload it. The Curator can't read your account, so this line says *can't be checked here* and is never marked done |
| **Try it** | A question with **Copy**: *"What domains are in my Curator?"* — the answer should name your domains. It is a check you make, never a state the app decides |

Claude on the web and on your phone cannot reach The Curator: it runs on your computer.

**Simple and Pro** ([§7c](#7c-simple-and-pro)) are two layouts of the same data. A warning, a cost,
a refusal, a confirmation and the result of something you pressed are on screen in both; every task
on this page — connect an agent harness, fix one, add a document, choose what an agent harness
reads at the start, set the reading budget, edit the brief, add a brain, back up, read or delete a
handoff — can be finished with Pro off.

### How to choose the right context

**The governing idea behind the What they read tab is one sentence: the right context, not all of it.** At
the start of a session an agent needs three things — its **documents** (a few canonical
documents marked **Always read**: conventions, decisions, architecture — whatever this project is
actually built against), the **last note** (the latest handoff — where the previous session
stopped), and the **brief** (your instructions). Everything else stays one request away —
**When needed** — or out of the start entirely — **Hidden** — and the agent opens it by
name the moment the task actually needs it. **The wiki is never loaded at session start at all** —
your compounded knowledge is *searched*, not handed over, whenever an agent needs to look
something up.

| Start state *(on screen since v4.3.0)* | Was called | Mark it when… | Example |
|---|---|---|---|
| **Always read** | read first | An agent should not start work here without it, every session | `conventions.md`, `decisions.md`, `architecture.md` |
| **When needed** | on request | It matters sometimes, and an agent can ask for it by name when the task touches it | `roadmap.md`, an old design doc, a one-off spec |
| **Hidden** | not at start | It should be kept and mirrored, but never even listed at the start — name it in the brief's *"Read before you…"* if an agent should still find it | reference material, an archived proposal, a large appendix |
| *Leave in the wiki* | — | It is compounded knowledge — searchable, cross-linked, growing with every ingest — not a canonical document at all | entities, concepts, summaries from Ingest |

The words on disk and in the MCP tools did not change (`read-first`, `on-request`,
`not-at-start`; [the vocabulary table](#the-word-on-screen-and-the-word-on-disk)).

**A short recipe, worked in curator-like numbers:**

1. **Mark two or three documents Always read** — What they read › **Foundational documents** opens the list, and
   each document's picker says **Always read**, **When needed** or **Hidden**. Not twelve — the marked set is what every session
   pays for, and two or three is a reading plan; a dozen is the old behaviour with extra steps.
2. **Pick Standard (16k tokens)** as the reading budget — What they read › **Change window or
   budget…**, in both layouts — unless you already know you need more or less. A budget saved
   before v4.13.0 that is no preset stays as its own option.
3. **Read the picture.** Say your window is 1M tokens (Claude in Claude Code). The Curator's part —
   brief ≈1.2k, handoff ≈2.1k, journal ≈0.4k, index ≈0.3k, two always-read documents ≈12k — is a
   session start of **≈16k tokens, about 1.6% of the window**, and the What they read tab's picture
   says *"2% of a 1M window"* with what is left for the work. Aim for **well under
   10–15%**. If it is higher, mark fewer documents Always read or choose a smaller budget.

### Session start and the context window

**What an agent receives when it starts work on this project**: The Curator's guide, the brief,
the latest handoff, the headlines of recent saves, the list of documents, and the text of the
foundational documents marked **Always read** — up to a **reading budget**. *(Step ④ "Session
start" from v3.67.0 to v4.2.x; the **What they read** tab since v4.3.0. Until v4.13.0 the tab
held a **Reading budget** row and drawer; since v4.13.0 the pickers are behind **Change window or
budget…** in the picture's head, in both layouts.)*

**On What they read, in both layouts.** The tab's picture, **What they read at the start**, says
the start's size and its share of the window — *"≈3,800 words · 2% of a 200k window · … left for
the work"* — and draws it twice: **to scale** against the window (with your agent harness's own
share beside it when you set it, labelled *your estimate*), then **enlarged**, in named parts. It
says when it was measured (*measured just now*) and is measured again after every change on the
tab. The figure is The Curator's own part only; the agent harness's share is never added to it.

**When it does not fit**, the picture says so under it, in Simple and in Pro alike — *"The start
does not fit this window."* with the meter's own sentence (*"Over the window by ≈7.4k tokens at
the start of a session."*). **The measurement's own notes** — later pages that could not be read,
a reading budget that could not be read, a bounded measurement — are one notice on the tab, with
their words unchanged. If the measurement fails, a notice says *"What an agent harness reads could
not be measured."* with the reason.

**Change window or budget…** — one drawer, in both layouts. Its line says what the pickers do:
*"They change the picture; only the reading budget changes what an agent harness reads."*

| Picker | What it sets |
|---|---|
| **Window** | The context window of the model your agent harness uses — **this computer** |
| **Reading budget** | Caps only the foundational documents read at the start — **this project** |
| **Your agent harness's share** | Your estimate of what the agent harness itself puts in the window — **this computer**; never measured, it changes only the picture |

**Fit them to the budget** (in the **Foundational documents** drawer) proposes a start state for
each document so the Always-read set fits the reading budget. It is a **preview**: a table of
*Now* and *Proposed* with the reason, then **Apply N changes** or **Discard**. Nothing changes
until you apply it. *(It was **Suggest a reading plan**, Pro only, until v4.13.0.)*

**The reading budget — seven presets, named in tokens:**

| Preset | Tokens (as the picker shows them) | Meaning |
|---|---|---|
| **Index only** | 0 | the list only; an agent opens documents by name |
| **Lean** | ≈8.2k (32 KB) | one or two short documents |
| **Standard** *(recommended)* | ≈16.4k (64 KB) | a handful of core documents |
| **Deep** | ≈32.8k (128 KB) | a design held in mind |
| **Large** | ≈65.5k (256 KB) | a big project, on a 1M-window model |
| **Extra large** | ≈131k (512 KB) | a whole design set, 1M only |
| **Max** | ≈205k (800 KB) | the ceiling — almost never right; offered for the rare 1M-window project that genuinely needs it |

Each row in the picker names its preset and its size (*"Standard · ≈16.4k tokens · recommended"*;
words instead of tokens in Simple). A project holding a budget that is no preset — an older 120 KB
or 200 KB one — keeps it, shown as its own option *Custom · …* — nothing rewrites a stored value. **When
nothing is marked Always read, every reading budget sends the same start**, and the tab says so in
one line.

**Window and your agent harness's share** are set **per computer** (in the app's config file), so
the app and the menu bar widget always agree:

- **Window** — 200k, 400k or 1M (a size saved earlier stays offered) — the context window of the
  model you actually run. Until you choose one on this computer the picker reads **"200k ·
  default"**.
- **Your agent harness's share** — what your agent harness loads for itself: its own system prompt,
  tool definitions, MCP tool lists, instruction files and skills. **Not set** by default, or
  **Light ≈20k**, **Typical ≈50k** (Claude Code, Antigravity or Codex with an instruction file and
  2–3 MCP servers) or **Heavy ≈120k**. A figure saved before v4.13.0 through the old **Exact…**
  field stays as its own option, *Your own · …* (in Claude Code, `/context` lists system prompt,
  tools, MCP tools, memory files and skills separately). Every value is an **estimate**, labelled
  **"your estimate"**, and it is **never added to any measured figure** — The Curator only ever
  measures its own part. It changes only the picture; nothing about it is ever sent anywhere.

**Paged delivery (v3.70.0), and why.** Claude Code shows an MCP reply of at most ≈25,000 tokens
and silently saves anything larger to a file, handing the agent a file reference instead of the
text. So `get_project_context` delivers a large start in **pages of at most ≈80 KB (≈20k tokens)
each**, whole documents only, in reading order; page 1 always carries the brief, the handoff, the
journal and the full document list. A reply that names a `continuation` is not the whole answer —
**an agent must call again with that `page` number and keep going until there is no continuation
left**, then record page 1's `seen` map as `foundations_read` on its next save.

**Token estimate = bytes ÷ 4, always shown with "≈".** The Curator has no tokenizer for every
model, so every token figure is bytes divided by four, rounded. That estimate is usually within
about ±20% for ordinary English prose; it reads **low** for dense code, JSON or tables, where real
tokens run shorter than four characters each — so treat a code-heavy project's figure as a floor,
not a ceiling.

**Sizes divide by 1,024 everywhere (v4.3.0).** One formatter now writes every size, count and age
in the app: a kilobyte is 1,024 bytes on every screen (a few screens used 1,000 before, so a figure
there can read slightly smaller than in an earlier release), "N bytes" under 1 KB, one decimal under
10 KB or 10 MB, whole numbers above.

**Pro's additions.** With Pro on, the Handoffs tab's timeline offers **7 days · 30 days · All**,
draws one lane per agent harness × computer and adds saves per day; Agent harnesses adds the steps
table and **Skills on this Mac** under the grid; What they read says tokens instead of words. They
are readings, not a filter (v4.13.0). *(Until round 3 the figures sat beside each tab's
picture; until 6.1 the header held six tiles.)*

#### The word on screen and the word on disk

Renaming the screen's words never renamed anything an agent reads or writes, or anything on disk —
a rename in the app's copy would be a poor reason to break every existing `.curator-project` file,
MCP call and synced `state/` folder. Read **Foundational documents** on screen and **foundations**
in an MCP tool, or **handoff** on screen and `current.md` on disk, and they are the same thing:

| On screen (v4.13.0) | Earlier on screen | On disk / in the store | In an MCP tool |
|---|---|---|---|
| **Projects** (the rail) | Context, Project context, Agent memory | `domains/<domain>/state/<project>/` | the `project` argument |
| **Agent harness** (everywhere, since 6.1) | Agent (Simple headings) · Harness (Pro columns), tool | the `harness` field of a save | the `harness` argument |
| **Handoff** · **Latest handoff** | Note, The latest note (until v4.13.0) | `<project>/<scope>/<machine>/current.md` | the response's `current` field |
| **Save** (one dot on the timeline) | Save | one line of `journal.jsonl` | one `save_working_state` call |
| **Saved under** *(Pro, in the save drawers)* | Work-stream, session (until v4.13.0) | the `<scope>/` folder | the `scope` argument |
| **Journal** | Journal | `<project>/<scope>/<machine>/journal.jsonl` | the response's `journal` field |
| **Handoffs** (the tab) | Next session, Now | — | — |
| **What they read** | Session start, Starting kit | what `get_project_context` returns at the start | `get_project_context` |
| **Brief** | The brief, standing brief | `<project>/project.md` | `save_project_brief`, the response's `brief` |
| **Foundational documents** | Documents, Foundations | the `foundations/` folder, `manifest.json` | `get_project_context`, `save_foundation` |
| **Always read · When needed · Hidden** | read first · on request · not at start | `read-first` · `on-request` · `not-at-start` | the `atStart` field |
| **Your brain and Team's brain** | Knowledge (until v4.13.0) | the domain(s) a project draws on — curator metadata, not a tier | `knowledgeDomains` on the wire |
| **Domain** | Domain | `domains/<domain>/` | the `domain` argument |

So a tool description that says *"work-stream"* or *"scope"*, or a file still named `current.md`
or `journal.jsonl`, is not a place a release missed — those names are the public contract
(**[the on-disk spec](spec/working-state-v1.md)**, every MCP tool's argument), and changing them
would be changing what a synced folder means, not what a screen says.

#### The tabs, in detail

##### Handoffs — where the work stands

*(The **Next session** tab until v4.13.0.)* **The latest handoff is a compact card.** Under the
heading **Latest handoff** a card shows the harness's monogram, the computer and the age, the
handoff's headline, one line from it and its counts — *"3 next steps · 1 open question · 2 more
parts"*. Pressing the card opens the **Latest handoff** drawer: every part of the handoff, **Delete
this handoff and its journal…** on the left ([Deleting a handoff](#deleting-a-handoff); it asks
first) and **Copy "continue" prompt** on the right. The card always shows the **newest** handoff:
when a save under a new name, another computer's save after a backup, or a second agent harness's
first save becomes the newest, the card reads it and shows it by itself; a handoff open in the
reader is never swapped under you. Lines from the card flow into **Who can continue on this
computer** — one pick per agent harness, each with a state word (**✓ Resumes**, **◆** a reason
word, **○ Not connected here** with a quiet **Connect…**, or **Connected · entry not found** when its calls from this computer prove it is connected). **Needs you**, above the card, is where
everything that needs you is listed ([above](#the-needs-you-band)).

**Copy "continue" prompt** puts one short instruction on your clipboard, filled in for this
project:

> *Load the project context for "my-app" in the "work" domain from The Curator
> (get_project_context), read the latest handoff, and continue where the last agent left off.*

Paste it into any connected agent harness — a new conversation, another harness, another computer
after **Back up now** — and it picks the work up from the handoff above.

**The saves timeline — Handoffs · last 7 days** is the tab's picture, in Simple and in Pro *(v4.13.0,
owner decisions N-10 and N-11)*. Each save is a dot on a straight lane — one lane per computer in
Simple — with a dashed *now* line; saves close together are one dot labelled *"N saves"*, and the
ringed dot is the latest handoff. **Every dot is a button**: it opens that save in the drawer, with
*"Latest handoff · kept in full"* or *"Older handoff · only its headline is kept"*, who saved it,
on which computer and when. **What is kept:** the full text is kept for the latest handoff of each
agent harness on each computer; a save that a later one replaced keeps only its headline, who,
where and when (the journal line). This is the store's own rule — *state supersedes* — not a
display choice. Pro adds **7 days · 30 days · All**, one lane per agent harness × computer, and
**saves per day** under the axis; the format is the same.

Under the timeline, two rows:

- **Earlier work (N)** — the latest handoff of earlier work, kept in full, grouped by agent
  harness. Its drawer lists them; each opens its own drawer. Old handoffs saved under per-task
  names (for example `session-…`) are grouped by the agent harness that wrote them, for display
  only — nothing is renamed on disk.
- **Every save** — one line that says what the range holds (*"817 saves = 48 handoffs kept in full
  (3 latest + 45 older) + 769 replaced (headline only) · 2 computers"*), opening a table of every
  save, newest first: **Saved · Agent harness · Computer · Headline · Kept**. Pro adds **Saved
  under**, the name each save went under. A row opens that save.

A save is named by the agent harness that wrote it — **Claude Code**, on every screen (the latest
handoff, Earlier work, the sidebar, each lane and dot). When it was made in the Claude app's Code tab on
this computer, that is said after the name as the place (Pro: *Claude Code · Claude app · Code tab*).
**Claude app · Code tab** is the name of the app's own row in the grid and in *Who can continue*.

**Until the first save, the Handoffs tab is three steps** — *"Three steps, then your agent harness
remembers"* — and the picture at the top is the same three steps as a rail:

| # | Step | Its button |
|---|---|---|
| ✓ | **Create the project** | — (done: you are looking at it) |
| 1 | **Connect an agent harness** — *"Pick Claude Code, Cursor, Codex… The Curator sets it up for you where it can; otherwise it shows exactly what to paste."* | **Connect** — the [connect flow](#connect-an-agent--one-flow) |
| 2 | **Give it this project's instructions** — *"One paste into your project's instruction file."* | **Copy the instructions** / **Show the file** |
| 3 | **Let it save once** — open your agent harness and say "save where we are"; *"No handoff yet"* stays where the handoff will appear | **Copy the first message** |

A step is ticked only from what is really on disk: step 1 when an agent harness is connected on
this computer, step 2 when an instruction file carries the block. The steps leave by themselves
when the first handoff arrives.

**Above the handoff, the notices** — every warning about the last save, never folded; one that asks
you to press something is a row in **Needs you** instead; see [The notices above the
note](#the-notices-above-the-note).

##### Agent harnesses — who can open this notebook

The grid on top — agent harness × computer, this computer first; the Claude app is one row (its
Code tab) — then, with Pro on, the steps table: one row per agent harness across Connected · Knows
The Curator · Knows this project · Saved from here (no "Another computer" and no "Next session"
column since v4.13.0). Then **This project's instructions** with its file chips and **Copy the
instructions**. A row's name opens the agent harness's
[drawer](#the-drawer--one-reader-on-the-right): its checklist on this computer — Connected · Knows
how to use The Curator · Knows this project · Has saved from this computer (the proof) — each line
with one action. The full chapter — the rows, the drawer, the folder sheet and what Pro's table adds
— is [§13e, The Setup check in the app](#13e-the-setup-check-in-the-app).

##### What they read — what every agent reads first

The tab's picture is **What they read at the start** ([described above](#the-tabs); the figures and
the **Change window or budget…** drawer are in [Session start and the context
window](#session-start-and-the-context-window)). Under it, **What goes into it** — three rows.
Pressing a row opens its drawer on the right, and the row stays selected while the drawer is open:

| Row | Its line | Its button | Its drawer |
|---|---|---|---|
| **Brief** | Your standing instructions and their size, or *"Not written yet — your standing instructions for every agent harness"* | **Edit** (**Write** when there is none) | The brief, read; **Edit** turns the drawer into the brief editor ([Editing the standing brief](#editing-the-standing-brief)) |
| **Foundational documents** | How many, and how many are always read, or *"None yet — the documents every agent harness should know"* | **Add a document…** | The documents as a table — **Document · At start · Words** (Tokens in Pro) **· Updated**, the **At start** cell a picker of **Always read / When needed / Hidden**; a row opens the document. Then **Fit them to the budget** |
| **Your brain and Team's brain** | The brains this project searches (*"Your brain: …"*, *"Team's brain: …"*, *"searched when needed, not read at the start"*) | **Add a brain…** | Each brain with its pages and *searched when needed*, and **Remove** |

**Add a document…** is one door. It opens a choice in the drawer:

| Choice | What it does |
|---|---|
| **From this computer** | Pick a folder, tick the files — copied in once, or kept in sync with the folder |
| **From GitHub** | Name a repository, tick the files — mirrored, re-read when you refresh |
| **Write one here** | A new document, written in the editor |
| **Ask your agent to draft them** | Copies a request for your agent harness to write the missing documents. The Curator sends nothing *(it was **Copy the drafting request**)* |

**Fit them to the budget** proposes a start state for each document so the Always-read set fits the
reading budget — a preview (*Now · Proposed · Why*) you apply with **Apply N changes** or set aside
with **Discard**; nothing changes until you apply it *(it was **Suggest a reading plan**, Pro only)*.

**Add a brain…** lists **every** brain: **Your brain** — your own domains — and **Team's brain** —
the Shared Brains you are in (their read-only copy on this computer). A brain this project already
searches says **Added** with **Remove** (the last one cannot be removed); the others have **Add**. Adding a Shared Brain is how a team's knowledge reaches every member's agent harnesses.
*(Until v4.13.0 this row was **Knowledge**, with **Add a domain**.)* A brain is **searched when
needed**, never read at the start.

A read-only Shared Brain mirror shows the rows without their buttons.

###### Documents — what the project tells an agent

**The documents this project is built against, kept word for word.** Architecture, firm
decisions, conventions, a roadmap — the things a competent new contributor reads *before* touching
anything. They are **replaced whole** and read **verbatim**: an agent gets the document, not a
paraphrase of it. → [§13b, Documents](#documents--the-files-that-travel-with-a-project) for how
documents get in — the store and the MCP tools still call this tier **foundations**.

**One project can hold documents from several places at once** (v3.69.0) — written here, copied in
from a folder, and mirrored from any number of folders and GitHub repositories (up to 8 sources,
any mix). The source is recorded per **document**, not per project, so nothing ever locks a project
to one place.

| Document kind | Written by | Edited here? | What Refresh does | What Delete does |
|---|---|---|---|---|
| **Written** | You, or an agent you asked | Yes, in the app's editor | Nothing — there is no source copy to re-read | Removes it. Cannot be undone from inside the app |
| **Copied** | A one-time copy from a folder | Yes — editing it makes it "written by you" from then on | Nothing — it does not track the folder | Removes the copy only; the original file is untouched |
| **Folder mirror** | A folder you keep in sync | No — edit the file, then refresh | Re-reads the file from the folder and copies over anything changed | Removes this project's copy only; the file in your folder is untouched |
| **GitHub mirror** | A GitHub repository you keep in sync | No — edit it on GitHub, then refresh | Re-reads the file from the repository and copies over anything changed | Removes this project's copy only; the file on GitHub is untouched |

**The add doors** — the choices of **Add a document…**: **From this computer**, **From GitHub**, **Write one here** (v4.13.0) — are always enabled,
at zero documents and at any number; adding always **appends**, never replaces. From this
computer offers **Keep in sync** (a folder mirror) or **Copy once**; Add from GitHub always mirrors.
Either door lists every candidate (path, size, age) with a live count of ticks and bytes against the
project's 200 KB budget; a file over 512 KB is shown but never tickable; a name already taken lands
under a readable suffix (*"lands as ‹name›"*). There is **no token field**: a GitHub mirror reads
with the read-only token you saved in [Settings › Knowledge folder](#github-read-only-token) or
Personal Sync's. A refusal, a partial add or a rate limit stays on the panel until your next action.

**Freshness.** A GitHub-mirrored document reads **"GitHub · not checked"** until you press Refresh
(it is compared only then, never on an ordinary read); a folder mirror set up on another computer
reads **"source not here"**, and pressing the word says what to do.

**The start state is the control that changes what your agents get.** **Always read** — the full
text, every session, counted against the reading budget; **When needed** — listed by name, opened
only when the agent asks, no budget cost; **Hidden** — not even listed at the start, opened by name
only. **Being "When needed" is not being hidden:** the agent is told the document exists and what it
is about. The mark lives in The Curator's own index, never in the document, so it works on a
mirrored document too and **survives a refresh**. If the Always-read set grows past what the reading
budget can carry, a notice says so rather than quietly dropping the tail.

**Which document for which kind of work is a sentence, not a checkbox** — so it goes in your
brief, under **"Read before you…"**: one line per kind of work, naming the document to open.
→ [§13b](#one-standing-brief-many-scopes--how-the-brief-and-your-workstreams-relate).

#### Memory — the brief, Handoffs and the Journal

**Memory is where the last session stopped, plus your standing instructions — the brief, the
Handoffs and the Journal.** On the Projects page they live in two tabs: the **Handoffs** tab holds the
latest handoff, the saves timeline, **Earlier work** and **Every save**; the **What they read** tab
holds the brief. *State supersedes*: every save replaces the one before
it rather than being merged into it, because a blocker you fixed has to be able to stop being
true, and a store that only added to itself could never say so.

| Word | What it is | Where you see it |
|---|---|---|
| **Brief** | Your standing instructions. You write it; agents read it on every call and, unless you ask one to, never write it | What they read › **Brief** › **Edit** ([Editing the standing brief](#editing-the-standing-brief)) |
| **Handoff** | What one agent leaves the next; the latest of each agent harness on each computer is kept in full | **Handoffs** › **Latest handoff** (a card) · a dot on the timeline · **Earlier work** |
| **Save** | One write; it replaces the handoff before it under the same name on the same computer, which keeps only its headline | a dot on **Handoffs · last 7 days** · a row in **Every save** |
| **Journal** | One line per save; it only grows | **Every save** and each save's drawer, both layouts · the reader |
| **Agent connections** | How many agents connected over the MCP, and whether they read and saved | the content-free usage log (not drawn on the Projects page since v4.13.0) |

- **Each computer keeps its own handoff** — that is what makes two machines safe to sync: no two of
  them ever touch one file, so a piece of work can appear as more than one saved copy, one per
  machine that worked on it. A Handoff written on another machine says so, and its next steps are
  worth reading against your own checkout before you act on them. Two agent harnesses sharing one
  machine and one piece of work is the one case this cannot separate — they overwrite each other's
  Handoff, and the Handoffs tab says so when the Journal shows it; the fix is to have each agent
  harness save under its own name.
- **The Journal only grows.** Because it accumulates rather than replacing itself, an old line can
  describe something already resolved — read it as history, not as the present. Each line's own
  summary is capped at 200 characters; a cut summary is a shorter label, never lost work.
- **Agent connections** counts agents that connected through the MCP tools — a connection is **one
  bridge process**, from the moment an agent connects to the moment its window closes. **It is a
  process count, not a conversation count**: Claude Code starts a fresh bridge process per session,
  so there one connection is one conversation, but Claude Desktop keeps a single process open across
  many conversations. A connection "read this project at the start" when it asked for this project's
  brief, handoff or documents before it saved anything, and "saved before stopping" when a save
  actually succeeded. A save made from the command line, a hook, or by hand is a real save and still
  does not count here, because only calls that came through the bridge do. The figures come from a
  content-free usage log beside your settings, never inside your knowledge folder, so it is never
  synced. Until v4.13.0 the History drawer (Pro) said them in one row — *"11 agent connections · 7
  read this project at the start · 11 saved before stopping"*; since v4.13.0 the Projects page shows
  the saves themselves on the Handoffs tab, and Home's **Who is working where** says which agent
  harness is open, in use or used when ([§13c](#the-meter-did-the-session-read-and-did-it-save)).

##### How to organise your work-streams (scopes)

*New in v3.72.3.* **A scope is the name a handoff is saved under, and you — or your agent — choose
it.** No control in the app creates or renames a single scope (since v3.75.0 you can [delete
one](#deleting-a-handoff)), so the one decision worth making on purpose is *how you name them*. This section is that decision: what the words mean, six patterns
with the exact line to paste into your brief, answers to the two questions people ask most, and
three worked examples. **Setting up two tools or two computers for the first time?** Start with
the [setup checklist in §13d](#13d-working-with-several-agent-tools-and-several-computers--the-setup-checklist)
— ten steps, each with how to check it — and come back here to choose your scope names. **Wondering
whether to keep one handoff or start new ones?** See [the first question below](#do-i-keep-one-handoff-or-make-new-ones).

###### The five words, side by side

| On screen | On disk | What it is | How many |
|---|---|---|---|
| **The brief** | `state/<project>/project.md` | Your standing instructions for the project. Every scope reads the same brief | **One per project**, shared by all scopes and all machines |
| **Work-stream** *(Pro: the History column; hidden in Simple)* · `scope` in the store | the `<scope>/` folder | The name of one thread of work — `main`, `auth-refactor`, `session-2026-09-25-docs` | As many as you name. A save that names none goes to its tool's own scope (`claude-code`, `antigravity`) — or to `main` when it names no tool either |
| **Computer** (the **Computer** column in History) | the `<machine>/` folder inside a scope | The computer — strictly, the installation of The Curator — that saved it. Recorded for you; an agent cannot choose it | One per computer that has saved under that scope |
| **Handoff** (the **Latest handoff** card on the **Handoffs** tab; a ringed dot on the timeline; a row in **Earlier work**) | `<scope>/<machine>/current.md` | Where that thread stood at its last save on that computer | **One per project × scope × machine** |
| **Journal** | `<scope>/<machine>/journal.jsonl`, beside the handoff | One line per save — when, which tool, which model, the headline. Only grows | One per handoff |

```mermaid
flowchart TD
    P["PROJECT — lumina<br/><i>project.md — the ONE brief every scope reads</i>"]
    P --> S1["SCOPE — main"]
    P --> S2["SCOPE — auth-refactor"]
    S1 --> M1["MACHINE — laptop"]
    S1 --> M2["MACHINE — desktop"]
    S2 --> M3["MACHINE — laptop"]
    M1 --> H1["current.md — the handoff<br/>journal.jsonl — the Journal"]
    M2 --> H2["current.md — the handoff<br/>journal.jsonl — the Journal"]
    M3 --> H3["current.md — the handoff<br/>journal.jsonl — the Journal"]
```

*Three handoffs, three kept in full on the **Handoffs** tab (the latest, and two in **Earlier work**): `main` on the laptop, `main` on the desktop,
`auth-refactor` on the laptop. The brief sits above all of them.*

**What a save does, in four lines** — checked against the store, not paraphrased from memory:

| You save… | What happens |
|---|---|
| Under a scope that already has a handoff **on this computer** | That handoff is **overwritten** — replaced, not merged. One line is added to its Journal |
| Under a **new** scope name | A new handoff is **created** — kept in full, under **Earlier work** once a newer one of the same agent harness lands |
| Under the same scope **on another computer** | That computer gets **its own copy** beside the first; neither ever touches the other's file |
| From **two agent harnesses on one computer**, same scope | They write the **same file** and overwrite each other — there is no tool name in the path. See [the pattern for this](#several-agent-tools-on-one-computer) |

Three things follow. **The name you save under is the only thing that keeps two threads apart** on
one computer. **`latest` is only for reading**: an agent asking for scope `latest` gets the
work-stream with the newest recorded save — ordered by **the agent's own clock**, recorded in the
journal at save time, and only by the file's timestamp on this disk as a fallback when no agent time
was recorded at all — and the reply names which one it opened — you never save *to* `latest`. And
**scopes are created by saving and by nothing
else** — an agent's `save_working_state`, or `my-curator save --scope <name>` from a terminal. There
is no rename control: to retire a scope, stop saving under it and its dot goes hollow
(*dormant*); to remove one, use **Delete…** on its note ([Deleting a
handoff](#deleting-a-handoff), v3.75.0) — it goes to The Curator's trash, not away for good. A name is
tidied into a safe folder name as it saves — lower-case, `feature/auth` becomes `feature-auth`, at
most 64 characters — and the save says so when it changed.

###### Six patterns, and the line for your brief

Pick one per project and write it into the brief, where every agent in every tool reads it. The
lines below are ready to paste into the brief's operating-directives section.

| Pattern | Use it when | Paste into the brief |
|---|---|---|
| **One stream** | One thread of work, one tool, and you only ever want *where things stand now* | *"Save working state under scope `main`."* |
| **One scope per session** | Long projects where you want each session's handoff to stay readable afterwards instead of being overwritten by the next | *"Save working state in ONE scope per session named `session-YYYY-MM-DD-topic` (date and topic); save early and often; always before you stop."* |
| **One scope per work-stream** | Several features or tracks running in parallel, each resumed on its own | *"Use one scope per work-stream, named after it (e.g. `auth-refactor`); a new stream gets a new scope."* |
| **Several computers** | Laptop and desktop on the same project | Nothing — see below |
| **Several agent harnesses on one computer** | Two tools working the same project at the same time | *"Each agent saves under its own scope: `<harness>-<topic>` (e.g. `antigravity-api`, `claude-code-ui`); never save under another agent's scope."* |
| **Handing a session over** | Context full, switching tool, or moving computer | Nothing — it is a habit, below |

**One stream.** The simplest: every save names `main`. Two v3.76.0 changes matter here: the
**Copy agent instructions** block ([§13b](#making-sure-your-agent-actually-does-it)) no longer says
`main` — it tells each tool to save under a scope named for itself (`claude-code`, `antigravity`, …) —
and a save that names NO scope now goes to the saving tool's own scope, not `main`. So for one tool,
one stream is simply that tool's scope; write `main` into the brief only if you want that exact name.
The cost: the previous session's handoff is gone the moment the next save lands — the
Journal keeps one line per save, never the full text.

**One scope per session.** Every session opens
the newest handoff (`latest`), reads where the last one stopped, and saves under a fresh name, so
yesterday's handoff is still there tomorrow. The cost is a longer **Earlier work** list on the **Handoffs** tab.
Name the topic, not just the date — the name is what you
scan for a fortnight later.

**One scope per work-stream.** Right when threads genuinely run side by side: three features of one
product are three scopes reading one brief. Reuse a name while the work continues — a new name for
the same work splits its history, and the next session opens the wrong one.

**Several computers.** Nothing to configure: every computer writes into its own folder under the
scope, automatically, so two computers can never overwrite each other. An agent asking for a scope
without naming a machine gets the **newest** copy — ordered by the agent's own recorded save time
first, and only by the file's timestamp on this disk when no agent time was recorded at all — and a
list of the others. A copy from
elsewhere is marked — the note's footer and History's **Computer** column name it, the reader shows a
**synced from another machine** chip, and the agent's read carries `machineIsThisMachine: false`,
which tells it to say so and to check the next steps against *this* checkout before acting. Two habits make it work: press
**Back up now** (in **Sync**, [§15](#15-sync-across-computers)) **before you start** and **after your
last save**. The brief is the one file with no machine in its path, so edit it on one computer and
sync before editing it on the other. **Back up now carries none of the project's own files** — a
`CLAUDE.md`, `AGENTS.md` or `.curator-project` reaches the other computer only by `git push` and
`git pull` ([what travels how](#what-travels-between-your-computers-and-how)).
**A conversation that is already open won't know about saves
made on the other computer unless it re-reads** — what it read when it started can be hours old.
Since v3.76.1 the **Copy agent instructions** block tells it to: on *"continue"*, *"resume"*, or
after a pause, it calls `get_project_context` again before acting. If your tool doesn't, start a
new conversation after syncing.

<a id="several-agent-tools-on-one-computer"></a>**Several agent harnesses on one computer.** The one case
the machine folder cannot separate: two tools on one computer are the same machine, so if they save
under the same scope, each save replaces the other's. Nothing refuses or prevents that save. The app
only notices **afterwards**, from the Journal, and only once the two tools have taken turns — one,
the other, the first again: then the **Handoffs** tab says so in a red notice, *"Two tools are writing `<scope>`… Give
each tool its own handoff."* A single switch from one tool to another is treated as a move, not a
clash, and is not flagged. So give each tool its own scope from the start. **Since v3.76.0, Copy agent
instructions asks for exactly that:** as copied, it tells each tool to save under a scope named for
itself — `"claude-code"` for Claude Code, `"antigravity"` for Antigravity, `"opencode"` for
opencode, otherwise the tool's own name — and to pass that name as `harness` too. (Until v3.75.0 it
told every tool to save under `main`, which *was* this collision.) And since v3.76.0 a save that names no scope but
names its tool lands in that tool's scope, not `main`. **Check it took:** measured on 2026-09-25
(Claude Code), Sonnet 5 saved in its own scope in 8 of 8 runs, but the small Haiku 4.5 did so in
only 3 of its 5 saves — the other 2 named `main` outright. So after each tool's first save, look at
**Every save** on the **Handoffs** tab (Pro shows the name each save went under): one name per tool is right; one `main` name
written by both means add the brief line above. Three things make separate scopes hold in practice:

- **An open conversation re-reads only when told to.** It does not see the other tool's saves on
  its own. Since v3.76.1 the copied block tells it to call `get_project_context` again on
  *"continue"*, *"resume"* or after a pause; otherwise, start a new conversation.
- **Working in parallel, each agent reads its own scope, not `latest`.** `latest` opens whichever
  tool saved last — the *other* one, half the time. Name it when you start: *"resume
  `claude-code-ui`"*. (Handing one piece of work from one tool to the other is the opposite case:
  there `latest` is right — it opens whoever saved last — and the new tool then saves under its own
  scope.)
- **An orchestrator reads the others by name.** An agent coordinating the others calls
  `get_project_context` (or `get_working_state`) with `scope: "antigravity-api"` to read that
  tool's handoff — reading another scope is always safe; only *saving* into it is not.
- **Hooks, if you installed them, save to the tool's own scope (since v3.76.0).** The hooks
  `my-curator install-hooks` writes inject the project's *newest* work-stream at session start —
  that is the handover — and say which tool's scope it is and that this tool's saves go to its own
  (`claude-code`, `antigravity`, …). The save ask at the end names that own scope, never the newest
  one, which may be another tool's. (Through v3.75.x the ask named the newest scope.) To pin a
  different name, add `--scope <name>` to the `my-curator hook …` commands in that tool's hook
  settings ([§13c](#hooks-what-they-can-do-on-your-harness-and-what-they-cannot)).

**If it happens anyway, since v3.74.0: the save still succeeds, and nothing is silently lost.** A
save is never refused just because the last save in that scope came from a different tool, and
you are never blocked from saving. But when a save is about to
replace a handoff whose last save came from a genuinely **different** tool (matched by normalised
tool identity, so `Claude Code` and `claude-code` count as the same tool and this never fires on a
spelling difference alone), The Curator first copies the replaced `current.md`, byte for byte, to a
`previous.md` file in that same scope-and-machine folder — before the new content is written. Open the note in the reader (**Projects → Now → Open**) and, whenever a replaced
handoff exists, you will see a line — *"Previous handoff by \<tool\> · \<age\> — open"* — that opens the replaced text
in the right-side reader, labelled *"Replaced handoff — by \<tool\>"* and treated as **recorded data
to verify**, not instructions to follow. `previous.md` holds only the single most recent cross-tool
replacement — a second cross-tool save replaces it in turn — and an ordinary same-tool save never
touches it. **No warning fires, and nothing is copied, when either side's save named no tool at
all.** Either way, the append-only Journal still has the full trail of who wrote what, and when.

**Handing a session over.** When a context window is nearly full, or you are moving to another tool
or computer: ask for a **complete** handoff — *"save a complete handoff now; we are continuing
elsewhere"* — and wait for the agent to confirm the save landed. Sync if you are changing computer.
Then open the new session with one line:

> *"Resume project `lumina` from The Curator: call `get_project_context` with scope `latest`, tell
> me which scope you opened and the rules you are following, then continue from its next steps."*

Name the scope instead of `latest` when several tools or threads are live.

###### Three questions people ask

<a id="do-i-keep-one-handoff-or-make-new-ones"></a>**"Do I keep one handoff and let it be overwritten,
or make new ones?"**

**Both are right — for different work, and the scope line in your brief decides which.** A handoff
is one file per scope per computer, and every save to the same scope **replaces** it. So *one
handoff* means saving under the same scope name each time; *new handoffs* means saving under a new
name. Nothing else creates one.

| | Keep one handoff (same scope every time) | Make new ones (a new scope name) |
|---|---|---|
| **Right when** | You only ever need *where things stand now* — one thread, or one per tool | You want each session's handoff kept (one per session), or several threads run side by side (one per work-stream) |
| **What you keep** | The newest handoff. Older ones survive only as one Journal line each | Every handoff, each readable in the reader |
| **Resuming** | Always simple: `latest`, or the one name | `latest` opens the newest; name a scope to open another |
| **The cost** | Yesterday's full text is gone once today's save lands | A longer **Earlier work** list (**Delete this handoff and its journal…** removes one, since v3.75.0) |
| **Line for the brief** | *"Save working state under scope `main`."* — or nothing, and each tool uses its own scope | *"…ONE scope per session named `session-YYYY-MM-DD-topic`…"* or *"…one scope per work-stream…"* |

**Add a new scope** when a new session starts under a per-session rule, when a genuinely separate
thread of work begins, or when a second tool joins the project. **Don't** start a new scope for
work that is simply continuing — that splits its history, and the next session may open the wrong
one. The benefit of more scopes is history you can read back and threads that can never overwrite
each other; the benefit of one is that there is never a choice to make. The
[six patterns above](#six-patterns-and-the-line-for-your-brief) have the exact brief lines.

<a id="do-i-need-both-claudemd-and-agentsmd"></a>**"Claude Code reads `CLAUDE.md`, Antigravity reads
`AGENTS.md` (and/or `GEMINI.md`) — do I need both files in the project folder?"**

Yes, both — Claude Code loads `CLAUDE.md`, and Antigravity reads `GEMINI.md` and `AGENTS.md` (walked
up from the working folder to the repository root), not `CLAUDE.md`. That is from Antigravity's own
documentation, and on 2026-09-25 an Antigravity session with the pointer in `AGENTS.md` read the
project's state unprompted. **But keep the rules in one
place, and keep each file to the same short pointer.** In practice: `CLAUDE.md` and `AGENTS.md`,
identical — `AGENTS.md` also serves Codex, opencode and Cursor. The rules live in the **brief**: it is stored in The Curator,
not in either tool, and `get_project_context` returns it to any tool that connects. The files only
have to send each tool there. The pointer, identical in every file:

```markdown
## Working state

This repository's working state lives in The Curator (project `acme/lumina`, see
`.curator-project`). At the START of every session call the my-curator MCP tool
`get_project_context` with project "lumina" and read the standing brief before acting.
Open and save the scope the brief's scope rule gives you; never save under another
agent's scope. SAVE with `save_working_state` under project "lumina" after every material
decision and at least every ten tool calls, and ALWAYS before you stop; a save
overwrites, so send the complete state each time.
```

- **Start from Copy agent instructions** (Domains → Projects, or the **"···"** menu on the Projects page). As
  copied (since v3.76.0) it calls `get_project_context`, reads the newest handoff, and saves under a
  scope named for the tool that reads it — right for *several agent harnesses on one computer*, and for
  one tool it is one stream under that tool's name. For a brief-set pattern (one scope per session,
  per work-stream), edit the scope wording in *your pasted copy* to defer to the brief, as above —
  the app's own copy stays frozen, because it is the text that was measured (2026-09-25, Claude
  Code: Sonnet 5 saved in 8 of 8 runs, all in its own scope; Haiku 4.5 in 5 of 8, 3 of them in its
  own scope — see
  [§13b](#making-sure-your-agent-actually-does-it)). An edited pointer is **unmeasured**. (The Curator's
  own repository carries the current block, as copied, in both its `CLAUDE.md` and its `AGENTS.md`
  since 2026-09-28.) The block's later
  paragraphs (Documents, read-first) still apply; paste them below the pointer unchanged.
- **One `.curator-project` file serves every tool.** It holds `domain/project`; the continuity skill
  and the `my-curator` command read it, whichever tool is running. (The MCP server itself does not —
  which is why the pointer names the project too.)
- **Antigravity has its own row in The Curator's harness table (since v3.76.0).** The app's
  **Agent harnesses** tab ([§13e](#13e-the-setup-check-in-the-app)) shows all of the following for this
  project on this computer; in a terminal, `my-curator doctor` shows whether its MCP config names the bridge (it checks `~/.gemini/config/`,
  `~/.gemini/antigravity/` and `~/.gemini/antigravity-ide/`), whether `AGENTS.md`/`GEMINI.md` in
  this folder carry the block, and whether your installed skills match this version.
  `my-curator install-hooks antigravity` wires two hooks: one that hands over the project's
  context before the first model call, and one that asks for a save at the end if the
  conversation read state and did not save. **These hooks are built from Antigravity's own
  documentation.** The session-start hook was seen working once (2026-09-26, from a project-level
  `.agents/hooks.json`); the end-of-session ask has not been observed — see
  [Antigravity](working-state.md#antigravity-v3760) for exactly what they do. The first reply is
  still the check: it should name the rules from your brief
  ([read-back](#making-sure-your-standing-rules-actually-land)). If it names none, the pointer did
  not land.
- **The skills, for Antigravity** (from its documentation): a `skills/` folder under
  `~/.gemini/config/` for every project, or `.agents/` in the project, or a plugin's `skills/`
  folder (for example `~/.gemini/config/plugins/the-curator/skills/`). Copy each skill folder
  whole, companion files included. `my-curator doctor` compares every installed copy with this
  version, file by file, and names any file that differs or is missing.

<a id="how-do-i-build-from-two-computers"></a>**"How do I build from two computers — do I need the
repo cloned on both, and sync the state first?"**

Yes to both — **two different things travel by two different routes**:

| What | Travels by | Before you start | When you stop |
|---|---|---|---|
| **Your code** | The project's own git remote — clone it on both computers | `git pull` | Commit and `git push` |
| **Working state** — the brief, handoffs, Journal, Documents | The Curator's **Personal Sync** — your private knowledge repository ([§15](#15-sync-across-computers)) | **Back up now** | **Back up now**, *after* the last save |
| **`CLAUDE.md` / `AGENTS.md` / `GEMINI.md`, `.curator-project`** | The project's own git, like the code — **Back up now never carries them** | `git pull` | Commit and `git push` |
| **MCP settings, skills, hooks** | *(v3.79.0)* **This computer only** — nothing syncs them; set up each on every computer | — | — |

The whole picture, with a diagram, a walkthrough of a day on two computers and the common
mistakes: [What travels between your computers, and how](#what-travels-between-your-computers-and-how).

The per-computer handoff copy is what makes this safe: the laptop and the desktop each save into
their own folder, so neither overwrites the other even when you forget to sync. Start the second
computer's session with scope **`latest`** — after **Back up now**, the handoff that just arrived from
the other computer is ordered ahead of your own by **the agent's own recorded save time**, not by
when the file landed on this disk (that file-arrival time is used only as a fallback, when no agent
time was recorded at all), so `latest` opens whichever copy was genuinely written last, and the
agent's reply says it came from another machine. One caution: if a sync brings in several
work-streams at once, `latest` still only opens **one** of them — the single newest-written scope
across the whole project — so name the one you want rather than assuming `latest` found it.

###### Three worked examples

**1 — One long project, many sessions, one tool.**

1. In the brief, paste the *one scope per session* line.
2. In the repository, paste the pointer into `CLAUDE.md` and **Copy marker line** into
   `.curator-project`.
3. Each session: *"resume"* → the agent opens `latest`, reads the brief, works, and saves under
   `session-2026-09-25-billing` as it goes and before it stops.
4. A week later each of them is a handoff in **Earlier work**, grouped by agent harness, each readable in its drawer.

**2 — Claude Code and Antigravity, same project, same computer, same afternoon.**

1. In the brief, paste the *several agent harnesses* line.
2. Put the same pointer in `CLAUDE.md` (for Claude Code) and `AGENTS.md` (for Antigravity).
3. Start each one naming its scope: *"resume `claude-code-ui`"*, *"resume `antigravity-api`"*. If
   you installed hooks for Claude Code, add `--scope claude-code-ui` to them.
4. The **Handoffs** tab shows two lanes' worth of saves (Pro: one lane per agent harness), one per tool, on this machine. If the Handoffs tab ever shows *"Two agents are
   writing the same handoff"*, one of them saved under the other's scope — tell it which is its own.

**3 — Laptop by day, desktop in the evening.**

1. Nothing to set up for state beyond Personal Sync on both, and the code repository cloned on both.
2. Laptop, end of day: the agent saves → **Back up now** → `git push`.
3. Desktop: `git pull` → **Back up now** → *"resume"*. The agent opens `latest` — the laptop's
   handoff — and says it came from another machine.
4. The desktop's save lands in the desktop's own folder under the same scope. the **Handoffs** tab now shows
   that name's saves on two lanes, once per computer, and the next read on either computer opens the newer one.

<a id="knowledge--which-domains-a-project-draws-on"></a>

##### Your brain and Team's brain — which brains a project draws on

*(The **Knowledge** row, with **Add a domain**, until v4.13.0.)* The What they read tab's **Your
brain and Team's brain** row names the brains this project's agent harnesses may search; **Add a
brain…** adds one. Its drawer says: *"An agent harness searches these when a task needs them.
They are never read at the start, so they add nothing to the picture above."* Each brain is one row
— its name, **Your brain** or **Team's brain**, its page count and *searched when needed* — with
**Remove** while the project draws on more than one. With nothing chosen yet the drawer says
*"Nothing chosen yet, so this project searches its own brain."*

**Add a brain…** lists, in two groups, every brain you could search — the ones already added say
**Added** and carry **Remove**, the rest carry **Add**:

- **Your brain** — your own domains on this computer (*"You have no brain of your own yet."* when
  there is none).
- **Team's brain** — the Shared Brains you are in, through their read-only copy on this computer
  (*"No Shared Brain to add. Join one in Team's brain and its copy appears here."*). Adding one is
  how a team's knowledge reaches every member's agent harnesses.

Adding or removing writes only the project's list of brains (`knowledgeDomains` in the store); it
never changes a brain. This layer **accumulates**: a new source makes an existing page richer
rather than adding a second copy of it.

**What Chat does with this.** Pin a project in Chat and its picker's footer discloses which domains
that project's knowledge lives in and whether you chose them or it is just the project's own domain
— but Chat still reads **one** domain, the chip that is filled. A conversation does not widen its
own reach because a project points somewhere else; the footer says so plainly rather than moving
you, because switching domains would unpin the project. → [§9, Chat with your brain](#9-chat-with-your-brain)
for the marked chips and what they mean.

<a id="history--every-saved-note-pro"></a>

<a id="older-handoffs-and-every-save"></a>
#### Earlier work and Every save

*(Until v4.2.x this was the **Handoffs** table inside step ② Memory; from v4.3.0 to v4.12.x the
**History** drawer, with Pro's every-note table, on the **Next session** tab. Since v4.13.0 it is
two rows under the saves timeline on the **Handoffs** tab, in both layouts.)*

**Earlier work (N)** lists the latest handoff of earlier work (each kept in full; "older" on this tab means only a save replaced by a later save of the same work, whose headline is kept) — every handoff kept in full that is
not the newest of its agent harness on its computer — grouped by agent harness (*"Claude app · 41"*).
Each row says its headline, computer and age (Pro adds the name it was saved under) and opens its
own drawer with the full text.

**Every save** lists every save in the timeline's range (7 days; Pro: 30 days or All), newest first,
under one line that says what was kept: *"817 saves = 48 handoffs kept in full (3 latest + 45
older) + 769 replaced (headline only) · 2 computers"*.

| Column | What it holds |
|---|---|
| **Saved** | The date and time, from the agent's own clock |
| **Agent harness** | The agent harness that saved, under its one normalised name — `claude-code`, `Claude Code` and `Claude Code (desktop)` all read **Claude Code**; a save from the Claude app's Code tab on this computer still reads **Claude Code**, with *Claude app · Code tab* as its place (Pro) |
| **Computer** | The computer that saved it, by name |
| **Headline** | That save's own one-line headline — *not* the project's, so a fortnight-old row shows what it was doing a fortnight ago |
| **Kept** | *in full* (it is still a handoff) or *headline only* (a later save replaced it) |
| **Saved under** *(Pro)* | The name the save went under (`scope` in the store) |

**Press a row to open that save** in its drawer — the same drawer a dot on the timeline opens. Only
a kept handoff shows its full text; a replaced save shows its headline, who, where and when, and
which later handoff replaced it. The [reader](#reading-a-handoff) opens a kept handoff in full.

#### Deleting a handoff

*New in v3.75.0; reworded in v4.3.0 and v4.13.0.* The press is **Delete this handoff and its
journal…** — in the footer of the **Latest handoff** drawer and of a kept handoff's save drawer on
the **Handoffs** tab (its spoken label names the name it was saved under, because more than one
agent can save under one name). It deletes **everything saved under that name** (the `scope` on
disk) — every machine's saved copy of it, each with its Journal and any
kept previous handoff — not just the row you pressed. Nothing else is touched: the standing brief,
your other handoffs, the foundational documents, the wiki and the agent's connection to The Curator stay as
they are.

1. Press it. A card opens **in the drawer** and scrolls into view: *"Delete the handoffs saved as "main"?"*, then who saved them — *"Saved by
   Claude Code (this Mac) and Antigravity (studio-mac)."* — and one line, *"Its latest handoff and its
   journal go to The Curator's trash, from every computer that saved them. Its connection to The
   Curator is not touched."*
2. The card reads the work-stream fresh and lists **every machine's copy** with its newest headline
   and how long ago it was saved, marking the one from **this machine**. When any copy was saved on
   another computer it says so plainly: *"Sync will remove it on your other computers too."*
3. It says where the folder goes — The Curator's trash, `<user data>/.curator-trash/scopes/` —
   and how to bring it back.
4. It shows the name the notes are saved under as text — *"These notes are saved under the name
   `main`. Type it to confirm:"* — and **Delete these handoffs** stays disabled until what you type
   matches exactly; **Keep it** closes the card, and the keyboard goes back to the button you
   pressed.

When it is done, the card is replaced by a line saying what went — *"Deleted the handoffs saved as
"main" — 2 saved copies (…). They are in The Curator's trash: to restore them, open Settings ›
Trash and press Restore."* — and the page, the project list and the setup check are read again, so
every count (sidebar, header, Agent harnesses, the Handoffs tab) agrees. **Whether the agent stays on the
Agent harnesses tab:** an agent The Curator knew only from its saves leaves the list with them; one that is
set up on this computer, or that you added, stays, with its setup state.

**To restore it:** open **Settings → [Trash](#trash)** and press **Restore** on its row (v3.76.0).
If a handoff of that name has been saved since, the button offers `<name>-restored` instead — it
never overwrites. By hand still works: move the folder the line names back into
`domains/<domain>/state/` (the domain's own project) or `domains/<domain>/state/<project>/` (a named
one), renaming it to the scope's name. Nothing empties the trash automatically. With Personal Sync on, the delete still reaches GitHub on
your next Sync, and from there your other computers; the trash copy exists only on the computer
where you deleted it.

**Only you can do this, from the app.** Agents cannot delete a scope — there is no MCP tool for it.

#### Reading a handoff

The **Latest handoff** card on the Handoffs tab, a dot on its timeline, or a row in **Earlier work** or **Every save** opens that
handoff in the **reader** — the slide-in panel over the main
column that a wiki page opens in ([§11](#inside-the-reader)), with the rail and the sidebar still
live behind it. That is exactly right for a document you are reading *about* a project you are
still looking at.

![The reader panel open over the Project context view of the demo project. The rail and the project sidebar stay lit on the left; the page behind is dimmed and blurred. The panel's top line is the file's path in monospace, state/exhibit-site/main/demo-mac-4d3e2f/current.md, with an esc keycap and a close cross. The handoff's headline is the title: 'Checklist run once on a spare kiosk — offline mode fails on first load'. Chips read handoff, handoff: main, machine: demo-mac-4d3e2f and this machine. Then Saved '40 min ago' in large monospace over 'Antigravity · gemini-3-pro · updates live', and the line 'Previous handoff by Claude Code · 4 hr ago — open'. The handoff renders as Markdown: Where things stand (the site works online; with the cable out the first load fails because the service worker has not installed), Traps and dead ends (the first visit must happen online), and Next steps (add a 'first load online' step to the checklist), then BACKLINKS · 0.](images/curator-agent-memory-reader.png)

*A handoff open in the reader. The **path line** along the top is the real file, so you can find it in Obsidian or in your synced repository. The chips name the scope and the machine. The **Saved** reading is the same figure the latest-note card gives — same clock, same function — with the harness and model that wrote it and "updates live" while you watch. Because Antigravity's save replaced one Claude Code had made in the same scope, the reader also names the **previous handoff** and opens it on request (v3.74.0). Behind the scrim, the page you pressed from is exactly where you left it; **Esc**, the dimmed area or the ✕ close the panel and put the keyboard back where it was. Shown on the synthetic demo workspace before v4.3.0: the page dimmed behind it is the old Context page — the reader itself is unchanged.*

| In the reader | What it holds |
|---|---|
| **The path line** | `state/<project>/<scope>/<machine>/current.md` — the real file, so you can find it in Obsidian or in your synced repository |
| **The title** | The handoff's own first line. A handoff with no headline is titled after its scope |
| **The chips** | In Simple, plain words: the agent that saved it and *saved on this computer* or *saved on ‹computer›*. In Pro, the store's names: a `handoff` type badge, then `handoff: <slug>` (v3.65.1 — was `work-stream: <slug>`; the store field itself is `scope`, [the vocabulary table](#the-word-on-screen-and-the-word-on-disk) above), `machine: <name>`, and — only on positive evidence — **this machine** or **synced from another machine**. A handoff that hit the read cap, or that had protocol-shaped text neutralised on read, says so in a chip too |
| **The reading** | *"Saved 5 hr ago · Claude Code · claude-fable-5-1 · updates live"* — the **same** figure the latest-note card shows, from the same clock, so the two can never name different times for one save. An **`incomplete`** or **`summary shortened`** badge sits on that line when the save carried one, not under it |
| **The notes** | The truncation and sanitisation warnings, in full and never folded |
| **The body** | The handoff, rendered as Markdown |

**To close it:** press **Esc**, click the dimmed area outside it, or click the **✕** — and focus
goes back to what you pressed, so the keyboard is never left stranded in a panel it cannot
leave. It also closes, as every reader does, the moment you click anything in the rail.

A handoff has **no raw-source bar** — it is not a wiki page and there is no ingested document
behind it — and, since v4.3.0, no empty **BACKLINKS** block either: nothing ever links to a
handoff, so the reader leaves that heading out for this kind of page.
If a work-stream is listed but its handoff cannot be read on this machine, the reader **says so in
words** rather than opening an empty page — a blank panel would read as *"this handoff is empty"*,
which is a different claim.

> **The exact timestamp is in the reader, not in a tooltip.** It travels in the accessible name
> beside the age, along with the words *file time* when the reading is the file's rather than the
> agent's, and *"arrived here …"* when the two clocks disagree. The old fold carried it on hover,
> where nobody found it.

#### Editing the standing brief

**Projects → What they read → Brief** opens the brief in the drawer on the right; **Edit** (or
**Write the brief** when there is none) turns that drawer into a wide **Markdown editor** *(v4.13.0;
until then a field under the rows)*. A read-only Shared Brain mirror shows the brief without
**Edit**, because the write would only be refused. The editor is built into the app — no added
library:

| Part | What it does |
|---|---|
| **Toolbar** | Heading, bold, italic, bulleted list, numbered list, link, code — each press can be undone with ⌘Z like typing |
| **Write · Preview · Side by side** | The text, the rendered Markdown, or both at once; your draft is kept byte for byte across a switch |
| **Line numbers** | Beside the text; they follow wrapped lines |
| **Outline** | The brief's headings; press one to jump to it (*"No headings yet"* when there are none) |
| **Size meter** | Simple: *"about 3,070 words · about 19,800 of 32,400 characters"*; Pro: the exact *"19,822 of 32,479 bytes"*; both say the share of the brief's limit |

| Key | What it does |
|---|---|
| **⌘S / Ctrl+S** | Save |
| **Esc** | Close. If the draft has changed, an inline *"Discard your changes?"* bar with **Keep editing** and **Discard** appears instead, with your text still on screen. During a save in flight Esc does nothing |

Closing the drawer with unsaved changes asks the same question. Over the limit, the editor says
**Too long to save** with both numbers — *"This brief is N bytes and the limit is 32,479. Nothing is
saved until it is M bytes shorter."* — in Simple and in Pro, rather than waiting for a refusal you
could have seen coming. The limit itself did not change in v4.13.0.

> **That warning only appears when it is true** (*fixed in v3.56.0*). Through v3.55.0 it was
> painted in every state the editor has ever had — so a brief of 8,484 bytes showed a warning about
> a 32,768-byte limit it was nowhere near, on the one screen whose job is to say whether a save
> will land, with **Save** enabled beside it. The markup had always been right; a stylesheet rule
> was overriding the browser's own "hide this" rule. If you saw it and concluded your brief was too
> long, it was not.

**Bytes, not characters.** The limit the app refuses at is measured in bytes, which is what the
route measures, and a brief full of em dashes, arrows and accented names runs out sooner than its
character count suggests. Simple says the limit as characters, rounded down so the figure never
reads above the limit while the text still fits; Pro says the exact bytes.

> **Saving replaces the whole brief** — keep everything you want in it, not just what is new. The
> brief is not merged with what was there — the same rule a handoff save follows, and for the same
> reason. After a save the tab says *"Brief saved. Every agent harness reads it the next time it
> starts work here."* and the picture is measured again. A brief longer than an agent is handed at
> the start says so in the reader, where the cut falls. A brief saved here is stamped as written by
> a **human**, which is what tells a later agent that the directives in it are yours rather than an
> earlier agent's. Editing `state/<project>/project.md` in Obsidian or any text editor still works;
> it is the same file.

#### The freshness dot, one scale everywhere

Every "how recently" mark in the app is now cut from **one scale** — five age tiers plus an
explicit *unknown* (*new in v3.55.0 — there were three ladders, all painted in the brand violet,
and none of them agreed with the menu bar*). The Projects page's knowledge and document rows, the Ingest **DESTINATION** rows and the Domains **KNOWLEDGE** rows
all use it, and its colours are the ones the [menu bar icon](#6b-the-menu-bar-icon-mac-app)
already spoke.

| Tier | Age | Looks like | Where you see it |
|---|---|---|---|
| **live** | under a minute | filled teal with a halo | Projects only |
| **recent** | under an hour | filled teal | Projects only |
| **today** | under 24 hours | filled amber | everywhere |
| **week** | under 7 days | filled grey | everywhere |
| **dormant** | a week or more | **hollow** grey | everywhere |
| **unknown** | nothing has been written | **dashed** ring | everywhere |

Three things follow from that table and are worth knowing:

- **The cut that matters is at one hour**, which is why *live* and *recent* share a colour while
  *today* takes a different one: "5 minutes ago" and "4 hours ago" have to look different before
  you read them. Inside the hour the only question left is *is an agent writing right now*, and
  the halo answers it.
- **The two sidebars can never show teal.** They read a `YYYY-MM-DD` date out of the domain's
  log, which has no time of day, so they enter the scale at **today** — the app does not
  manufacture a precision the data does not have.
- **Dormant is not a failure state.** A finished work-stream and a finished domain are *supposed*
  to look like this. And an **unknown** age is not age zero: it differs in kind — a dashed ring —
  rather than being painted as the oldest thing on the list.

The mark is never the only signal: the age in words sits immediately beside it, every mark is
hidden from screen readers, and the words are what a screen reader announces.

#### The notices above the note

*"Is this saved, and is it any good?"* is answered without opening anything. The header's status
sentence says who saved last, when and where; the latest-note card says it again under the note.
**Everything that qualifies the last save is a notice above the note, never folded** — the rule
since v3.16.1: *a warning, a cost or an outcome is never one click further away than the thing it
qualifies.* On an ordinary save — complete, on the agent's own clock, one harness — there is no
notice at all.

| Notice | When it appears | What to do |
|---|---|---|
| **Part of the last handoff did not survive the save.** *(error)* | Handoff CONTENT was cut — a section, or items past a list's cap. The store recorded it | Ask the agent to save that content again. The note really is **missing** what the notice names |
| **The last handoff's summary or a label was shortened.** | Only a LABEL was clipped — most often the one-line headline, capped at 200 characters. The body is complete | Nothing urgent; it clears on the next save whose headline fits |
| **The last save replaced a larger handoff.** | The agent overrode the guard that normally refuses a small save over a much larger one | Nothing the agent sent was lost, but the longer document it overwrote cannot be recovered |
| **Two agents are writing the same handoff.** *(error)* | Two agent harnesses saved into the same handoff file and are overwriting each other | Give each agent its own work-stream ([the pattern](#several-agent-tools-on-one-computer)). The journal keeps both trails |
| **There is newer state in this project.** | A handoff saved under another name in this project is more recent than the one on screen | Check it on the **Handoffs** tab's timeline or in **Earlier work** |
| **‹computer› saved after this computer.** | Another computer saved more recently than this one — the same reading the menu bar gives | **Back up now** before you continue, or that work waits there |
| **An agent saved here since you opened this page.** | A save landed while you were looking, and the note on screen does not show it yet (when the Now card has already read the newer note — or is reading it — the row is not drawn) | Press **Reload** |
| **Some state here is on disk but is not being read.** | Part of this project's state exists on disk but could not be read by name | The page says so rather than silently showing fewer notes than there are |
| **This handoff is longer than the state budget.** | The note is over the size a read returns | The tail is not shown; the file is complete up to that budget |
| **Protocol-shaped text in this handoff was neutralised on read.** | Text that looked like instructions to an agent was defused | The words are unchanged; only their markup is |
| **This is a read-only Shared Brain mirror.** | The project is a cohort's mirror | What you read here can have been written by someone else on your cohort |

> **"Saved", never "you are saved".** The page knows when the last save happened; it cannot know
> whether anything has changed since. That inference is left where it belongs — with you.

> **There are two clocks behind every age on this page**, and the page uses the agent's wherever
> there is one. The **agent's clock** is the time the agent recorded when it saved. The **file's
> clock** is when the file last changed on this disk — which, on a computer that syncs, is when the
> file *arrived* here. The file's clock is used only when no agent time was recorded at all.

Your agent — Claude Code, Claude Desktop, Cursor, or any other local MCP client — is what
saves and reads this. It survives across sessions, agents, models and machines. It is plain
markdown under `domains/<domain>/state/<project>/`, so you can also open it in any editor, and
it travels with GitHub sync like the rest of your wiki.

**What the screen does not do:** there are no rollups. Nothing composes a Done/Decided/Blocked
view across handoffs or across projects, and the only thing it writes is the **standing
brief** — the handoff and the journal are written by an agent and by nothing else.

> 💡 **The write half has to be asked for, and installing the skill is not always enough.** Nothing
> forces an agent to save, so an agent that has never been told the discipline simply never writes
> and this screen stays empty. The
> **[Curator Continuity skill](mcp-user-guide.md#the-curator-continuity-claude-skill--session-handoff-v3170)**
> is what teaches it: resume from state at the start of a session, save early and often, and what
> belongs in a handoff. Install it alongside the My Curator skill — **and paste the block from Copy
> agent instructions into the file your tool loads every session**, because a harness can hold an
> installed skill and never reach for it. Measured on **2026-09-10**, an agent on Claude Code saved
> in **0 of 4** headless runs with the skill alone and **3 of 4** with the block, while opencode —
> which loads skills itself — was **4 of 4 either way**. A second campaign on **2026-09-20** added
> the arm the first could not run: with the adapter **hooks** installed as well, Claude Code
> started with its context and saved in **4 of 4**
> ([§13b](#making-sure-your-agent-actually-does-it)).

> 💡 **On a Mac you can watch this without opening the app.** The optional
> **[menu bar icon](#6b-the-menu-bar-icon-mac-app)** shows the same store — the last save, recent
> work-streams, a seven-day save pulse, and the brief's age — from the menu bar. It is off by default and
> it is a reader too: nothing in it writes.

The menu bar icon also carries a small honesty check on a project that has **any mirrored
document** (see [Foundations](#documents--the-files-that-travel-with-a-project), below — the store
still calls this tier **foundations**; the screen calls it **Documents**): when one or more
mirrored documents, from any of the project's sources, no longer match the folder or repository
they were copied from, its header sublabel gains **`· docs stale`**, or **`· N docs stale`** once
there is more than one — the same computed-not-remembered freshness check the in-app Documents
block already runs, surfaced where you are most likely to see it before starting work. A document
whose source **could not be checked** from this Mac — typically a GitHub document with no read token,
which the app shows as *GitHub · not checked* — is counted separately, as **`· 1 doc not checked`**
(since v3.76.0; before that it was added to the stale count, reporting a change nobody had compared). Nothing
appears when every mirrored document is current, and a written or copied document (nothing to
compare it against) never triggers the mark. If you see it: **refresh that source** — the sources
strip offers Refresh per source, and a Refresh all — run from whichever machine has the folder, or
for a folder source you can also add its repository as a GitHub source instead — or, for a
document an agent wrote rather than mirrored, **save the fresher version yourself**.

Full detail — the layout, what goes in state versus what belongs on a wiki page, and the safety
rules — is in **[working-state.md](working-state.md)**.

---

## 7b. The three places — ask, knowledge, context

> **Since 2026-12 the rail is Home · Your brain · Team's brain · Agents' brain** — see
> [§7 The layout](#the-layout) and [§7d](#7d-home-and-teams-brain). This section records the
> three-place rail (Chat · Domains · Projects) it replaced; its reasoning about one panel per
> question still holds, but Chat is now the **Ask** button and Shared Brain is Team's brain.

**New in v3.64.0.** The rail used to be five entries with a dividing line across it. It is now
three, and each one answers a different question:

| Place | The question | What lives there |
|---|---|---|
| **Chat** | *ask* | One domain's wiki, and — with a project pinned — that project's context too |
| **Domains** | *knowledge* | One subject at a time: everything that acts on a domain, on the domain's own page |
| **Projects** | *context* | One project at a time: the note the last agent left, the agents that can open it, and what every agent reads first |

![A diagram of the three-entry rail — Chat, Domains and Projects, with Sync and Settings separated at the foot and no dividing line between the three — each joined to a column naming what it is for. Chat is "ask": one domain's wiki, and, with a project pinned, that project's brief, its latest handoff and its read-first documents; a reading, never a save. Domains is "knowledge": one subject at a time, with the domain page's six sections listed in order — OVERVIEW (counts, last ingest, the jump tiles), INGEST (drop a PDF, Markdown or text file), PAGES (Wiki, Context, All), PROJECTS (create, rename, brief, marker line), SHARED BRAIN (this domain's connections) and WIKI HEALTH (broken links, orphans, duplicates). INGEST and SHARED BRAIN each carry a small badge reading "also a full view". Projects is the project layer: a notebook your agents share — its tabs Now, Agents and What they read, with History, Budget and Computers in Pro. Two lines at the foot read: one panel, two hosts — a section and its full view are the same code, so they cannot drift apart; and Sync and Settings sit at the foot of the rail, with no dividing line, because three places need no grouping.](images/curator-three-places.svg)

### Why three

The two things people come to The Curator for are *"turn what I read into something that
compounds"* and *"give my agents context that outlives the session"*. The five-entry rail put
**Ingest** and **Shared Brain** in the way of both: each acts on exactly **one domain**, and each
made you leave the domain you were looking at in order to use it. So they moved to the page that
already names that domain. And the dividing line — the one that said *everything below here is the
advanced half* — was pointing at **Context** (now **Projects**), which is the whole reason half this app's users
installed it.

**Nothing was removed.** The Ingest view has no button on the page any more — the **Add** tab is
the same panel. Shared Brain moved once more with the three brains: each Shared Brain now has its
own page in **Team's brain** on the rail (**Send**, **Get updates**, and **Combine** for an admin),
and a domain's page names where its knowledge goes on its **Goes to** line.

### One panel, two hosts

The **Add** tab of a domain page (the **Ingest** section until v4.4.0) and the full-page **Ingest** view are the *same panel* —
one piece of code with two places to live, not two copies that can drift apart. The same is true
of the batch queue on both. That is worth knowing for two reasons:

- **Whatever you start in one, you see in the other.** Start a batch in the section, press through
  to the full view, and the job is there, live. Come back, and it is still there.
- **A behaviour you learn once holds in both.** The free estimate before any spend, the batch
  queue that survives a closed tab, the per-connection controls that refuse to run two operations
  at once — all of it is the behaviour described in [§8](#8-ingest-a-source) and
  [§15b](#15b-shared-brain), wherever you meet it.

One difference, and it is deliberate: **the section has no side panel.** The domain page already
tells you which domain you are on, so a destination list beside the section would be a second
answer to a question already answered. The full view keeps its own.

### One vocabulary

**New in v3.65.0.** Three places, and until this release, three different ways of drawing the same
four kinds of thing: a count you can press, a row in a list, a piece you open for more, and a
reading that changes while you watch it. Domains, Context (now Projects) and Settings had each grown their own
answer — a different sidebar, a different "Last saved" card, a different way of showing an MCP
connection's status — not because any one of them was wrong, but because nothing said they had to
agree. They now do, everywhere: one component per kind of content, not per screen.

![Four small mock-ups in a row, each a shared component used everywhere its kind of content appears, with a one-line caption underneath naming it. First, the overview card: a small grid of tiles, each a label over a value, one press away from the section it names — used at the top of both the Domains page and the Project context page. Second, a sidebar row: an identity dot, a name, a figure, a freshness dot with a clock and an age, and a last-event line — used in the Domains, Context and Settings sidebars, with the active row shown as a filled row rather than a line down its side. Third, a fold row: a title on the left, a one-line summary on the right, and a chevron — used for every collapsible section body in the app, and the shape every step's content is built from. Fourth, the monitor: a recessed, monospace panel of key-value lines with a coloured state word above them and one warning line in colour that never folds — used for every live, changing reading in the app, such as the MCP bridge connection, a session count, or a sync status. A caption at the foot reads: one component per kind of content, not per screen — so the same reading looks the same wherever it appears.](images/curator-design-vocabulary.svg)

| Component | Answers | Where you meet it |
|---|---|---|
| **The overview card** | *What does this hold, and where do I go?* | In **Pro**: the top of Domains, a domain page's figure strip, and the tile strip on a project — identical tile size, identical 22px figures (Simple has the status sentence instead) |
| **A sidebar row** | *Which one am I on?* | The Domains and Projects sidebars — one identity dot, name, figure, freshness mark, clock and age, and a last line, with the current one shown as a filled row |
| **A fold row** | *What is inside, without opening it?* | Every collapsible section in the app — a title on the left, a one-line summary on the right, a chevron |
| **The monitor** | *What is true right now?* | An MCP connection, an Agent connections count, a Sync status, a Wiki health scan — a recessed, monospace panel with its state as a coloured word, and any warning inside it always visible, never behind the chevron |

**The rule that survives every one of them, restated for the last time here because it is the one
that matters most:** a warning, a cost or an outcome never sits behind a chevron. Everything else
may fold; that never does.

#### The shared kit *(v4.3.0)*

v4.3.0 starts the next step of the same idea: **seven parts every rebuilt screen is made of, and
nothing else.** The Projects page is the first screen built entirely from them; the domain page,
Chat and Settings follow in later releases, so for a while the two generations sit side by side.

| Part | What it looks like | The rule |
|---|---|---|
| **Figure** | Every count, size, token estimate, age and price | One formatter: a kilobyte is **1,024 bytes** everywhere, "3,527" with a separator, ages from one ladder (*"27 min ago"*, *"2 weeks ago"*…); a token estimate under about a thousand is said as itself (*≈30*, *≈580*, never *≈0.1k*), and a window as *200k* |
| **Status chip** | A shape, a word and a tone | A closed list: **Ready** or **Nothing new** (green) · **Needs you** (amber) · **Working** · **Not connected** / **Off** (grey, hollow) · **Unknown** (grey, dashed) · **Failed** (red). Never colour alone |
| **Notice** | A title, one line, at most two buttons, and **Why?** | Three tones — information, attention, error. The title is at most twelve words |
| **Row** | Identity dot · title · one line · one status · at most one action · a chevron if it opens | The whole row is the button |
| **Tabs and segmented** | A tab strip; a 2–4-way switch | Arrow keys move between tabs. A Pro tab is drawn only with Pro on, and never holds a warning that Simple lacks |
| **Table** | Sortable column heads, numbers right-aligned | A row opens the reader; below 900 px a table stacks instead of scrolling sideways |
| **Fold** | The one chevron row | Explanations and optional steps only — never a warning, a cost or an outcome |

Plus **one page shape** (a header, one status sentence, a tab strip, then rows or a table) and
**one verb list** — *Check again*, *Back up now*, *Connect*, *Add*, *Open* — so one action has one name
on every screen.

### Reading the screen

Underneath the shared components above, the app draws four small, consistent marks — none of them
a screen of their own, each one a channel of information layered onto an ordinary row or figure.
Once you know what each one means, you can read a row without opening it.

| Mark | Answers | Where it appears today |
|---|---|---|
| **Identity dot** | *Which domain?* | One colour per domain, the same colour everywhere that domain is named — a sidebar row, a Chat domain chip, a Knowledge row, the project header's kicker, the menubar widget. Never a second mapping or palette on any screen |
| **Freshness dot** (with a clock glyph and an age) | *How recent?* | Every time-based reading in the app — a sidebar row's last save, a document's last update, Settings › Agents' connection line |
| **Depth bar** | *How much, against what total?* | A tinted bar behind a figure, right-anchored, its length a **named** denominator — never a guess. Today: a document's size against the project's own stored total (v3.70.0: stated plainly, never as an alarm); the running total in Add-from-folder against that same total; a domain's entity/concept/summary counts against its own page count; a clipped save's character count against its 200-character field limit; the Budget tab's **segmented window meter** (v3.70.0 — a special case: one violet hue in lightness steps, one segment per layer, every segment named, and it never takes the danger tone even when a reading budget runs past a quarter of the window); Chat's project footer (documents vs the 40,000-character document budget); an Ingest batch's spend against its cap; Wiki health's issues-per-category row; the MCP bridge's Busiest-tools and Across-projects rows; Settings → Knowledge base's Domains-in-this-folder rows |
| **Tone** (colour, never alone) | *What was the outcome?* | A monitor's head word (ok / danger), a `loud` line for a warning or a cost, and since v4.3.0 the [status chip](#the-shared-kit-v430)'s green / amber / red / grey — always paired with words, since colour alone never carries a reading in this app |

**The depth bar turns danger-toned only when its budget is actually exceeded, and the same fact is
always also stated in words, unfolded** — never only a redder bar. A single document over budget on
its own fills its whole cell in the warning colour; the table's own warning line beneath it says
the same thing in a sentence, because v3.16.1's rule holds here too: a warning is never only a
colour. Some bars are a plain measurement rather than a budget check — Wiki health's
issues-per-category, Settings › Agents' Busiest tools, Across projects and Domains-in-this-folder
compare against the *largest visible row*, not a ceiling, and never turn danger-toned; the largest
bar there is simply the biggest pile, never a warning.

**There are twelve identity colours.** Each domain's colour is **its own, and it stays put**
(*v3.76.0*): the first time the app sees a domain it records the domain's colour in a small file
inside that domain's folder, `domains/<name>/.curator-identity.json`, and every screen and the
menubar widget read it from there. Adding or deleting another domain never recolours this one; a
new domain takes the lowest colour nobody is using; renaming a domain keeps its colour, because the
file moves with the folder; and because the file syncs with the rest of the folder, two Macs show
the same domain in the same colour. (Before v3.76.0 the colour was the domain's *position* in the
list, so deleting a domain shifted the colour of every domain after it.) **After updating to
v3.76.0, colours may change once**: the first start records every existing domain in alphabetical
order, which on most Macs is exactly the order the colours already had. None
of the twelve is green, teal, amber, red or grey, so a domain's dot can never be mistaken for a
freshness dot or a tone. The first eight are fully distinct from one another; the last four are
each told apart from a same-family neighbour by lightness alone.

This table describes what ships as of v3.67.1; later releases may add more places these four marks
appear, or a fifth channel, without changing what the four already documented here mean.

### The domain page, top to bottom

*Rebuilt as "Your brain" (2026-12-02; first rebuilt in v4.4.0).* Open **Domains** and pick a
domain. Its page answers *what is in it, and is it healthy?* at a glance:

```
Your brain / Domains                                   [ Ask Early Computing ] [ ··· ]
● Early Computing ⓘ
312 pages from 53 sources · last added 2 days ago   ◆ 3 choices wait
GOES TO  [ Lab Notes ◆ 23 pages to send › ]  [ 2 projects › ]
 Add    Pages 312    Health ◆3
```

- **The state line** says the pages, the sources and when you last added one, then the health
  mark: **◆ N choices wait** (amber — something waits for your decision), **○ N free repairs**
  (neutral — free fixes that need no decision), **✓ Healthy** (no choice and no free repair), or
  **○ Health not checked yet**. It is the same figure the Health tab, the sidebar and Home carry:
  ◆ always counts **choices**, never every open issue.
- **Goes to** says where this domain's knowledge goes: one link per **Shared Brain** it sends to
  (with **◆ N pages to send** when there are pages waiting), then **N projects ›** (the projects
  that read it). A Shared Brain link opens that Shared Brain's panel on this page; *N projects* goes to
  **Projects**. A read-only mirror says **Comes from** its Shared Brain instead. No Shared Brain
  and no project: no line.
- **Three tabs: Add · Pages · Health**, the same in Simple and Pro. **Pages opens first**; an
  empty domain opens on **Add**; the tab you last chose wins when you come back. A mirror has no
  Add. **Files** is now part of Pages (see [§10](#pages)).
- **Ask ‹domain›** opens Chat scoped to this domain; **···** holds Rename, **Projects…**, **New
  project…**, **Shared Brain…**, Join / Start a Shared Brain, and Delete.

Every tab, what it holds in each layout, and the menu are in [§10](#10-manage-your-domains).

Three things did not change: **Add** is the full Ingest panel; **Wiki health** keeps its name,
lanes and undo, because it scans the wiki and nothing else; and **every page still opens in the
reader on the right**, whichever tab found it. A `shared-*` mirror still has **no Add** — absent,
not disabled — and the switch that turns Shared Brain on for the whole install still lives on the
Shared Brain page.

### Where first run sends you

The two first-run doors are unchanged. *Build a second brain* still walks you through an API key,
a domain and a first source — its third step's button now reads **Open Domains** and opens the
domain's **Add** tab for you, rather than sending you to a view that is no longer in the rail.
*Give your agents memory* still walks domain → project → bridge → API key, with the key marked
optional, because the context layer and the MCP bridge do not need one.

---

## 7d. Home and Team's brain

### Home — what needs me, anywhere?

```
 The Curator / Home                                   [Ask] [Add a source]
 Home
 2 things need you · backed up 12 min ago.
 This computer: Mac mini · Rename
 (with changes waiting it reads "last backup 3 hr ago · 15 changes waiting" — never "backed up")

 WHO IS WORKING WHERE ⓘ        this computer: live · other computers: as of their last backup
 ┌ Mac mini  this computer   live ──────────────┐   ┌ Your backup ┐   ┌ MacBook Pro  as of its backup 12 min ago ┐
 │ CX Codex · exhibit-site            ● in use now│   │   GitHub    │   │ AG Antigravity · open at that backup        │
 │ CA Claude app · Code tab · exhibit-site       │   └─────────────┘   │ CC Claude Code · last save exhibit-site 25 min│
 │      open now                                 │                     │ Backs up automatically every 15 min while    │
 │    its chat: last searched your brain 40 min  │                     │ The Curator is open there                     │
 │ CC Claude Code · harbor-api · used 3 days ago │                     │ We only know what it saved — not its setup   │
 │ Set up later here: Antigravity · used 66 days │                     └──────────────────────────────────────────────┘
 └───────────────────────────────────────────────┘
 in use now = asked The Curator in the last 10 min · open now = connected, not asking yet · used ‹age› = last asked

 NEEDS YOU ◆2
 ┃ ◎ Codex · Instructions old             [Fix it in Handoffs ›] [Not now · back in 3 days]
 ┃   Agents' brain · exhibit-site · in use on this computer now
 ┃ ✳ 3 choices wait in Early Computing            [Review…] [Not now · back in 3 days]
 ┃ ⏱ 1 snoozed · back Tue 8 Dec   Night Sky                                  Show
```

- **Who is working where** comes first. **This computer** is live, from its own log of The
  Curator's use and its own list of running connections. Each agent harness has one of three
  words (v4.13.0): **● in use now** when it asked The Curator in the last 10 minutes (a grey dot —
  never a colour of its own), **open now** while its connection to The Curator is running but it
  has not asked yet, else **used ‹age›**. A legend under the picture says each word once. **The
  Claude app is shown once**: one row for its **Code tab** (an agent harness), with its chat as a
  quiet line under it — *its chat: last searched your brain ‹age›* — never a row and never a need
  of its own. A **Claude Code** row stands for the Terminal, VS Code and JetBrains. Harnesses not in
  use here fold into one quiet line, *Set up later here: …*; a harness that is open now is never
  in it. A harness in use on no project says *not on a project*. How far back the log reaches is in
  the section's ⓘ.
  **Your other computers** are never live. Each says *as of its backup ‹age›* (*as of its newest
  save, ‹age›* when no backup time is known), and only what that backup recorded and its saves
  prove: which agent harnesses were **open at that backup**, each one's last save, and — when it
  backs up automatically — *Backs up automatically every 15 min while The Curator is open there*.
  Never its setup: The Curator cannot see another computer's setup, so it never guesses it. When it
  has saved a newer handoff that is on GitHub but not here yet, its node says *1 newer handoff waiting
  on GitHub · Back up now brings it in*.
  **One computer is one node** (v4.12.1): every copy of The Curator on this computer's own disk is
  this computer — the app, a source checkout whose `domains/` folder is your knowledge folder, a
  checkout set as a project's repository, one your agent harnesses' settings name. A copy found
  only in someone else's computer file never joins it. The ⓘ of another computer sits on its
  *as of …* line and gives the focus back when you close it with Escape.
- **The backup chip** (v4.12.1), beside the header line, whenever changes here are not on GitHub
  yet: *● 15 changes since your last backup, 4 days ago · Back up now* (the sentence beside it then says nothing more of the backup). A grey dot while nothing is wrong; a ◆ only
  when the backup needs you — the need itself is then a row in **Needs you**. Beside it, one link
  says the automatic backup's state on this computer (v4.13.0) — *automatic backup is off on this
  computer*, *backs up automatically every 15 min*, or *automatic backup paused · Back up now to
  decide* — and opens the one switch, in Backup › **Connection** ([§15](#15-sync-across-computers)).
  The header sentence keeps *last backup ‹age›*; **Your backup** in *Who is working where* says the
  same count. The rail's **Backup** icon, Home and the Backup page draw from **one reading** of the
  backup's status, so their figures always agree; each figure says its unit — with a need the
  rail's ◆ counts the **needs** (*◆ 1*), while the chip counts the **changes** (*◆ 15 changes not
  backed up*), and the rail's tooltip says both (*1 thing needs you; 15 changes not backed up yet*).
- **Another computer's newer handoffs** (since v4.12.1's fix round): when a project's last check saw
  handoffs another computer saved that are waiting on GitHub, Home lists it as that **project's**
  row (*Agents' brain · exhibit-site · waiting in your backup on GitHub*) with **Back up now** — never
  as a Backup need, since changes waiting to come in are a state, not a need. After a backup that
  ran later than that check, the row is gone (the backup brought them in).
- **Needs you** is one list across the three brains (and Backup, when your backup needs you).
  What **Back up now** answers is ONE row tagged **Backup** with **Back up now** on it: changes
  not backed up, and another computer's newer handoffs waiting on GitHub (*… · Back up now also
  brings in MacBook Pro's newer notes*). **Fix it in Handoffs ›** (it was *Fix it in Next session
  ›*) is only for a project's own fix. Each row says where it is and has **one button**; the first
  row's is the violet one, with its price on it when it costs money. A project's row is **one
  need** of an agent harness **in use on this computer** (*Codex · Instructions old*); **Fix it in
  Handoffs ›** opens that project's Handoffs tab with its fix in view. **Send 23** opens that Shared
  Brain's page with Send's priced confirm open — nothing is sent until you confirm there.
  **Review…** opens the domain. A Backup row (*The last backup failed*, *14 changes not backed up ·
  the oldest is 4 days old*…) opens **Backup**.
- **Not now · back in 3 days** (v4.13.0) puts an **optional** need aside: a domain's Health
  choices, *Skills old*, *Instructions old*, and the set-up prompts (*Set up later*, *No save
  yet*). It is never offered on a Backup need, a failure, a refusal, anything that costs money (a
  Team's brain send), *Saves under another name* or *Not connected* for a harness in use. A snoozed
  need leaves the ◆ counts — Home's and the rail's — but **never leaves sight**:
  one line under Needs you says *N snoozed · back ‹Tue 8 Dec›* with what they are, and **Show**
  opens them in a drawer, each with **Show again**. The domain's own page shows a snoozed Health
  need as a grey line with the day it comes back. **It comes back early if it changes** (a different
  number of choices, a different reason word), and on the day shown at the latest. A snooze is kept
  on **this computer only** (outside your knowledge folder, never synced); your other computers
  still show the need.
- **In use, and Set up later.** An agent harness counts as *in use on this computer* when its
  connection to The Curator is open now, or it called The Curator from here in the last 14 days, or
  saved this project from here in the last 30, or you added it here through **Connect an agent
  harness**. Only those raise ◆ — on Home, on the rail, in the Projects sidebar and on the Handoffs
  tab, all from the same count. Anything else found on this computer (an old Antigravity install
  you no longer open) moves to **Set up later** on the project's Agent harnesses tab: its problem is
  still said there, with no ◆. **I use it** (in that harness's drawer) brings its ◆ back. A harness
  used on this computer for *another* project keeps its row on every project (under **Set up later**
  here); it never disappears.
- **A project's folder is a need only for a project in use here** (a call that named it in the last 14
  days, a save of it from here in the last 30, or added here). An idle project with no folder set shows
  it quietly under **Set up later**, never a ◆. When several projects need their folder, Home says it
  **once** — *"5 projects have no folder on ‹computer›"* — with **Set the folders…**, a list that opens
  each project's fix. One count everywhere: Home's header, the **Needs you** badge, the rail, the
  Agents' brain card and the Projects sidebar's ◆ marks all come from the same list.
- **Nothing is invented.** Home reads only what this computer already has: each domain's last
  Health scan, each Shared Brain's pages waiting, and each project's last setup reading kept on
  this computer. A project never checked here is **not checked** — never a need and never ✓. A
  Shared Brain copy that is behind is a state, never a need.
- **"Not checked" goes away on its own.** While the app is idle, The Curator runs the free,
  local Health scan in the background for a domain that has none (or an old one), one domain at a
  time, never during an ingest, a backup or an AI comparison of pages, and never with an AI call. The domain being read says
  *checking…*; when it lands, its card shows the result. It writes only the kept summary on this
  computer — never your wiki.
- **When nothing needs you**, Home says *✓ Nothing needs you right now* only if every source was
  read; otherwise *○ Nothing found · N not checked*. A project's reading older than a day reads
  *Open to check* and raises no ◆.
- The quiet line at the foot names your knowledge folder as you know it (*~/Curator*). A
  temporary folder is never printed.
- The rail's **Home** icon carries the same **◆ N**.
- **Pro** adds a 24-hour activity strip under the picture (this computer's calls per hour per
  harness, from its own log, each row saying its total, *N calls*, with a tooltip for what one bar
  is; another computer's saves, as of its last backup) and the picture
  *how your knowledge moves* under the cards. Everything else is the same in both modes.

### Your computers — their names

Each computer has a **friendly name** — *Mac mini*, *MacBook Pro* — shown wherever The Curator
names a computer: Home, a project's header (*This computer: Mac mini · Rename · 2 computers*), the
Agent harnesses grid, the handoffs and the saves, and Backup.

- **The default** is your computer's own name without the owner part (*Sam’s Mac mini* → *Mac
  mini*). When the computer's name has no such part (*DESKTOP-J4K2*), the default is a plain word —
  *Mac*, *Windows PC*, *Linux computer* — so your personal name never travels by default. **Rename**
  opens one field; the computer's own name is shown there as a hint, on this computer only.
- **It travels with Back up now.** The name is kept on this computer and published in one small
  file in your knowledge folder (`.curator/computers/‹this install›.json`: the name, the platform,
  and which other copies of The Curator run on the same computer). Only this computer writes its
  own file. Your other computers see a new name **after this computer's next backup**. Without
  Backup connected, nothing is written — the name stays on this computer.
- **Two copies on one computer are one computer.** If you run the Mac app and a copy from source
  on the same Mac, each tells the others they share a computer, so they show as one computer
  everywhere — no hardware identifier is used.
- **Renaming never moves your notes**: the folder each save is filed under does not change.
- A computer you retired stays listed by its last backup; removing it is not offered yet.

### Team's brain — the Shared Brains list

```
 Team's brain / Shared Brains                    [Ask a Shared Brain] [+ Start or join]
 Shared Brains
 You're in 3 Shared Brains ◆ Pages wait to send

 SHARED BRAIN          FROM YOUR DOMAIN   YOU SEND             YOU GET
 Lab Notes   admin     Early Computing    ◆ 23 to send         ✓ Pulled 1 day ago   [✦ Send 23 · ≈ $…]
 Star Club   member    Night Sky          ✓ All sent           ○ Pulled 6 days ago  [Get updates]
 Book Circle reads only —                 —                    ✓ Pulled 1 day ago
```

The table's **columns are the legend**: **You send** and **You get** (until v4.11.1 the heads were
arrows, *Your pages → group* and *Group → your copy*). **One button per row**: a row that waits to
send offers only **Send**, and its *○ Not pulled yet* is a state — **Get updates** is one press
away on the brain's page. The violet button is the first Shared Brain that needs you. An AI-paid
button is one shape: its price sits inside it after a dot. **There is no "In sync"**: The Curator cannot
know what the group has written since your last pull without asking GitHub, so it says when you
last pulled — ✓ for a recent pull, ○ (neutral, never a need) for an older one, with **Get updates**
beside it. **Start or join** (top right) opens a drawer with two doors — **Join** and **Start a
new one** (you'll be its admin; make the empty repository on GitHub first). The chosen door is
tinted and carries ✓, under it a rail *Step 1 of 4*. **Join's first step is in the drawer**: paste
the invite code someone sent you in **The invite code** — it is not a password — and it is read at
once, on this computer, with no request (*✓ Invite for: Lab Notes · lab/lab-notes*, or why it cannot be
read). **Continue to join** lights up then, and opens the setup wizard **at its token step** with
the invite already in it; steps 2–4 continue on the page — *Step 2 of 4 · Your GitHub token*, then
*What you share*, then *Join*, one count with the drawer's — so your GitHub token is never typed into
a drawer that Esc or a click outside could close. (The wizard asks this computer's server to read
the code again; if it refuses, the wizard goes back to its first step and says why.) **Continue to
start** opens the wizard at its first step. If Shared Brain is off on this computer, the same press
turns it on.

### One Shared Brain's page

Press a Shared Brain's name. Member and admin share **one page**; the breadcrumb **Shared
Brains** goes back.

The header says how many pages wait — *◆ 23 to send* — and that number is said **twice only**: in
the header and on the Send row.

1. **The picture**: you (and your domains) and the others → the shared wiki → your read-only copy.
   Your arrow turns amber with *◆ to send* when pages wait (the count is in the header); the arrow
   to your copy says **get updates**. A long Shared Brain name wraps inside its box (the full name
   shows when you point at it).
2. **The Send row**, amber, only when pages wait: *“23 pages from Early Computing are ready to
   send”*, then *your first send* — only when Who wrote it has no entry for you, from any computer — or *new or changed since ‹age›* (your last send, here or elsewhere; v4.11.2) and the one sentence **The group
   gets an AI summary of each page, never your original files**, and **Send 23 · ≈ $…** — one
   button with its price inside. Send asks first, with the price; nothing leaves until you confirm.
   There is no separate “Before your first send” checklist (retired in v4.11.1): the Send row is the
   next step.
3. **Send and receive**: **Get the group's updates** (*Pulled N days ago*, **Get updates**; on a new
   brain where nobody has sent and nothing was combined, *○ Nothing to get yet* and no button) and,
   for an admin, **Combine what people sent** ⓘ (it was *Run synthesis*). Combine says what waits —
   *● 1 person sent since*, a grey dot (work is there, nothing is wrong) — or *Nothing new to
   combine · as of ‹age›* with no button; one that never ran with nobody who sent reads *○ Not run
   yet · nobody has sent*. “Nothing new” is said only from a current reading: who wrote it is asked
   again each time you open Team's brain, and when a reading turns ten minutes old while the page
   is open (or was taken before your own last send) the page redraws it as *None seen · as of
   ‹age›* and keeps **Combine**. Its price is **per difference** (≈ $0.0005 per difference): how
   many differences a run meets is only known while it runs, so there is never a made-up total;
   the outcome says what it did.
4. **Who wrote it**: the people who have **sent** pages, each with their share; the shares always
   add up to 100%. Someone you invited appears after their first send. It is read from GitHub once
   and kept (*“As of 5 min ago · Check again”*); a send, a pull or a Combine reads it again. Pro
   shows it as a table (**Pages sent**, **Share of pages sent** ⓘ — distinct pages each person has
   sent, so two people who sent the same page both count it — **Sends** ⓘ, how many times they
   sent, last and first sent); your own row's badge reads *You*. Before anyone has sent, it reads
   *Nobody has sent yet · you appear here after your first send* (v4.11.2). An admin removes someone from **their** drawer.
5. **This connection**: one block, the same in Simple and Pro. Its row says your GitHub token's
   state, **checked when the page opens** in the same read as Who wrote it and kept with it for ten
   minutes: *✓ Token works · checked just now* (the token read the repository, and GitHub's
   repository permissions say it may send — v4.11.2: the same page open asks GitHub once, kept with
   the reading). Those permissions are GitHub's answer for the repository; a fine-grained token
   limited to reading its contents can still show ✓, and then a **Send** that GitHub refuses says so.
   *✕ Can't send · read only* (GitHub's permissions say it may read but not send, so Send would
   fail; the page says how to fix it — a **read-only member** never sends, so for them this reads
   ✓ with no notice), *○ Can't check now* (offline, or GitHub is limiting requests — a rate limit is
   never read as a rejected token), *✕ Token rejected* (the page also says what to do — also when
   GitHub answers "not found", which is what a token that lost access to a private repository sees).
   Since the repository's permissions answer even before anyone has sent, *○ Can’t tell yet* is no
   longer drawn on the row for a GitHub brain (v4.11.2). A failed read is never followed by an older *✓ Token works*: the
   newest verdict stays until a newer read replaces it (v4.11.2). Pro adds the facts under the row, in the same block: **Repository**
   (*owner/name · branch*; a Shared Brain in a local folder says **Where it lives** · *a folder on
   this computer · plain markdown the group shares*), **Your copy** by name (*Lab Notes · read-only, on this computer*), **Last
   combine**, **Pages that failed to send** and **Admin token** (*kept on this computer*). The row's
   › opens a drawer — your GitHub token (**Check now**, **Replace token…**), what is shared, the
   admin token (**Rotate…**, admin only), the facts, and **Leave ‹name›…**, which asks first and
   says what it removes (this connection only; your files and your copy stay). Typed tokens and
   the shown-once new admin token always appear **on the page**, never inside the drawer, so
   nothing secret can be lost by closing it.

**Invite** (admins of a GitHub Shared Brain) is a header button: a three-step drawer — add them as
a collaborator on GitHub (**Open GitHub**), **Copy the invite code**, they join with it. The code
is not a password and not your admin token.

## 7c. Simple and Pro

*New in v4.2.0; since v4.3.0 two layouts of the same data.* The Curator has **one switch, Pro**.
Off — the default — every screen gives you **the answer and the next step**. On, it gives you
**every detail and control, in tables, open**.

| | Simple (Pro off) | Pro (Pro on) |
|---|---|---|
| **What it is for** | Getting the job done: where the work stands, which agent needs you, what to press | Working with all of it: every work-stream's note, every check per computer, the token budget |
| **How it looks** | Short rows, one status each, one sentence per screen | Full tables you can sort and filter, more tabs, data open rather than folded |
| **What it never lacks** | A warning, a cost, a refusal, a confirmation, the result of what you pressed — and every task can be finished here | — |

**The rules (v4.3.0).** *Until v4.2.x the rule was "Pro only reveals": the simple view was the Pro
view with elements removed. Since v4.3.0 Simple and Pro may lay a screen out differently — Simple
composes the answer, Pro shows the full table — over one set of data.* What did not change:

1. **Nothing you need is ever Pro-only.** A warning, a cost, a refusal, a confirmation and the
   result of a press are in both layouts, with the same meaning (Simple's wording may be shorter).
   An automated test renders the Projects page both ways, tab by tab, and fails if one is missing
   from Simple — and a tab drawn only in Pro may not hold one.
2. **Every task finishes in Simple.** Connect an agent harness, fix one, add a document, choose a
   document's start state, set the reading budget, edit the brief, add a brain, back up, read or
   delete a handoff.
3. **One name per thing.** *Handoffs*, *Agent harnesses*, *What they read*, *Brief*, *Foundational documents*, *Your brain and Team's brain*,
   *Always read · When needed · Hidden* read the same in both. (*Agent harness* everywhere, Simple and Pro.) Since v4.4.0 the Domains page's lens reads **Wiki ·
   Project files · All** (it was *Wiki · Context · All*, beside a *Memory* filter). A few older
   words remain on the screens not rebuilt yet.
4. **No behaviour difference.** A button does the same thing in both layouts.
5. **A Pro setting you changed is said in Simple.** A reading budget or a window that is not the
   default is stated in words under the What they read tab's bar.

**Where it is.** Two places, one setting:

- **On the rail, directly above Settings** — the small switch captioned **Pro**, on every
  screen. Press it (or Tab to it and press Space). Its tooltip: *"Pro shows every detail and
  control. Free — nothing is removed."*
- **Settings › General**, the **Pro** row of the Appearance card — the same switch: *"Shows full
  tables, more tabs and every figure on every page. Saved on this computer."*

Flip either one and the other follows. **Everyone starts in Simple.** **It is free** — not a paid
tier, nothing locked behind it. **Saved on this computer**, in its settings file, so the app window
and a browser tab on the same computer agree; it is **not synced**, so two computers can differ, as
the theme can. Turning it on plays one short shimmer down the rail (none if your system asks to
reduce motion), and while it is on the switch glows and a thin line runs down the rail's edge — that
is the only Pro mark; since v4.3.0 the revealed parts carry no **PRO** labels of their own.

**What Pro changes today — the Projects page, the domain page, Chat and Settings.** The switch
changes the [Projects page](#project-context--what-the-screen-shows) (v4.3.0), a [domain's
page](#10-manage-your-domains) (v4.4.0), [Chat](#9-chat-with-your-brain) (v4.5.0) and
[Settings](#16-settings) (v4.6.0).

| On the Projects page | Simple | Pro |
|---|---|---|
| **Header** | Name and one status sentence | — |
| **At a glance** | One picture per tab: the saves timeline (Handoffs · last 7 days), the grid agent harness × computer, What they read at the start | + 7 days · 30 days · All and lanes per agent harness on the timeline |
| **Needs you** *(Handoffs tab)* | One row per problem: the effect as its title, one fix, a › to its drawer | — (the same rows) |
| **Sidebar** | Your projects | + a filter field |
| **Handoffs** | Needs you, the Latest handoff card, Who can continue on this computer, the saves timeline, Earlier work (N), Every save | + the range chips, lanes per agent harness × computer, saves per day, the name each save went under |
| **Agent harnesses** | The grid (agent harness × computer; the Claude app as one row, its Code tab), This project's instructions as file chips; each harness's checklist in its drawer | + the steps table and Skills on this Mac (no "Another computer" and no "Next session" column since v4.13.0) |
| **What they read** | The picture to scale with Window size chips and Change window or budget…; the rows Brief · Foundational documents · Your brain and Team's brain, each opening its drawer | + token figures instead of words |
| **The quiet line** | *"More in Pro"* with **Turn on Pro ›** | — |

| On a domain's page | Simple | Pro |
|---|---|---|
| **Header** | Dot, name, the state line with its health mark, Goes to, Ask ‹domain›, ··· | — (the same; the six-tile strip is gone) |
| **Sidebar** | Each domain's dot, name, pages and age, and its health mark (◆ N or ✓); **Connect a chat app** at the foot | + its last write |
| **Tabs** | Add · Pages · Health | — (the same three; Shared Brain and Projects open from Goes to and ···) |
| **Add** | Each staged file's price, the total on the one **Add N to the wiki** button, the short cost note, Added recently with each source's name (a row opens its report) | + tokens and AI calls per file, **Change** beside the model |
| **Pages** | What it holds and Sources added (the picture); search; All · People & things · Ideas · Sources; rows newest first with a kind tag (hidden under a type chip), a Source's original file, one figure and *"changed ‹age›"* | + the pages' size in the picture; a sortable table with links and size, Columns, the Wiki · Project files · All lens; the **Domain files** chip |
| **Domain files** *(was the Files tab)* | — (a Source row shows its original; the reader opens it) | CLAUDE.md, index.md, log.md, the originals and other notes, read-only |

| In Chat | Simple | Pro |
|---|---|---|
| **List** | New chat, Search chats, rows (title, domain, age), delete | + the From filter, Select, message counts |
| **Head** | Domain, title, ⓘ, **Save to wiki** with its confirmation and outcome | + one sentence about the conversation |
| **Answer** | Text, numbered citations, Sources, *Cost $x · Copy · Ask again*, every notice | + model, tokens, time; page type and path; the reasoning stream; **What was read for this answer** |
| **Composer** | Text, Domain, Send, and the quiet line with a price range | + Project, Short · Balanced · Long, Model with prices |

| In Settings | Simple | Pro |
|---|---|---|
| **Header** | One status sentence, **Show setup guide**, five tabs | + a figure strip on AI model & keys |
| **General** | Software update, Appearance, Pro, System check (its summary and every check that needs you) | + every check in a table; this install's facts |
| **AI model & keys** | One row per provider; Your AI model with *about $0.04–$0.07 for a typical article*; Chat's range; the spending limits in a sentence | + full key rows, per-million rates, Used by, All models, Test on my wiki, the Spending limits fields |
| **Knowledge folder** | The folder, *"4 domains · 5,202 pages"*, the GitHub read-only token | + each domain's pages in a table; the token's last four characters |
| **Agents** | One row per agent with **Fix** or **Connect**, Test connection, Default domain for writes | + Agent harnesses (Install for me, Remove, Restore), Skills, Test all 24 tools, Tool activity |
| **Trash** | Everything | + each item's folder and the trash folder |

**If a control this guide describes is not on your screen**, check whether Pro is on. Every
control that appears only in Pro is marked *(Pro)* where this guide names it.

---

## 8. Ingest a source

"Ingesting" means feeding a document to your The Curator. This is how you build up your knowledge.

> **For developers:** [docs/ingestion-pipeline.md](ingestion-pipeline.md) is the technical deep dive — every stage, every safeguard, the full failure-mode catalogue, the quality contract.

### What actually happens to your document

Ingest is not "upload a file and store it". The document is read once, taken apart into the ideas and things it is *about*, and those become pages that link to each other — and to pages earlier documents already created.

```mermaid
flowchart TD
    A[Your PDF / Markdown / text file] --> B[Saved to raw/<br/>your original, untouched]
    B --> C[Text extracted]
    C --> D{Enough text to work with?}
    D -->|No| X[Refused, and told why<br/>a scanned PDF needs OCR first]
    D -->|Yes| E[The AI plans which pages<br/>this document should produce]
    E --> F[The AI writes them]

    F --> G[entities/<br/>people · tools · companies]
    F --> H[concepts/<br/>ideas · techniques · principles]
    F --> I[summaries/<br/>ONE page for this document]

    G --> J[Merged with what is<br/>already on disk —<br/>existing pages GROW,<br/>they are not duplicated]
    H --> J
    I --> J

    J --> K[Links repaired and made<br/>two-way, so the summary and<br/>every entity point at each other]
    K --> L[Catalogue and history updated]
    L --> M[A report: what was created,<br/>what was updated, and<br/>anything you should look at]
```

**The part that matters most is the merge.** Ingesting a second document about the same person does not create a second page about them — it adds to the one that exists. That is why the wiki gets *better* the more you feed it, rather than just bigger, and it is the whole difference between this and a folder of files.

**Numbers and technical details are kept.** A price list, a budget, a plan, a contract, a spec or an architecture document is valuable for its specifics, so its summary page also gets a **Key Facts** section with the figures exactly as the source writes them. Ordinary articles are unchanged. See [What ingest keeps from a document full of numbers or technical detail](#what-ingest-keeps-from-a-document-full-of-numbers-or-technical-detail) below.

### What ingest keeps from a document full of numbers or technical detail

*(v3.98.0)* A second brain, a team brain or a Shared Brain earns its value over years, and much of what it has to hold is not an idea from an article: what a company charged, what was agreed, how a budget moved from one year to the next, how a product is built. When a source is measurably full of numbers, code names or tables, ingest keeps them.

**When it switches on.** The Curator counts the figures, code-style names and table rows in the source before it asks the AI for pages. Below the threshold the ingest is exactly what it was before v3.98.0, with no Key Facts section.

| Source | Key Facts section? |
|---|---|
| Pricing, budgets, plans, reports, contracts, results | Yes |
| Architecture documents, specs, API references, decision records with code names or tables | Yes |
| Articles, essays, interviews, notes whose numbers are incidental | No: ingested as before |
| A technical document written as plain prose, with few code names or figures | May not be recognised, and is then ingested as an ordinary article |
| An essay dense with dates or citations | Can pass the threshold and get a Key Facts section |

**What it keeps.**

| | What you get |
|---|---|
| The summary page | A `## Key Facts` section after Key Takeaways, up to 40 bullets: each figure exactly as written, with its unit, what it is, its condition, and its period, date or version when the source gives one. Never a bare number. |
| Identifiers | Endpoint paths, configuration keys, file names, field names and version strings stay letter for letter, in `code` style. |
| Entity and concept pages | Keep the figures that belong to them (the product page keeps its price, the service page its port), with the same period or version. |
| Tables | A short table (up to 15 rows) is allowed, but models rarely write one: expect bullets. A source with more than 40 table rows says in the ingest report that the wiki keeps a selection; the full tables stay in the original file in the domain's `raw/` folder. |
| Chat | Reads a summary's Key Facts when it chooses which pages to load, so it can answer and calculate from them ("what do I earn with 14 participants?"). |

**What it looks like.** An excerpt from a summary page, written from a made-up pricing document (synthetic figures):

```markdown
## Key Takeaways
- The 2027 workshop moves to a per-seat price with a team discount.

## Key Facts
- List price 2027: €480 per participant, VAT excluded
- Team discount: 15% for 5 or more participants from one company
- Minimum to run a session: 8 participants; maximum: 18
- Early-bird price: €420 per participant, until 31 March 2027
- Cancellation fee: 30% of the price, from 14 days before the start
- Booking API: `POST /v2/bookings`, field `seat_count` (integer, 1–18)
```

And from a made-up architecture document:

```markdown
## Key Facts
- As of v2.1, `search-api` listens on port 9310 and owns the `documents` index
- `ingest-worker` calls `search-api` over gRPC; retries 3 times, then dead-letters to `ingest-dlq`
- Config key `SEARCH_TIMEOUT_MS`, default 2500
- Decision (ADR-014): Postgres over a document store for the auth service, for row-level security
```

**Reading an older source again.** A source with figures, code names or tables that was ingested before v3.98.0 can be read once more with the same model to add its Key Facts. Drop it in again: the dialog says why and what it will cost before you press, and in a batch the estimate includes it and names the file. It is one reading; after it, reading the file again with that model makes no AI call. Nothing already written changes. See [Re-ingesting a source](#re-ingesting-a-source-and-why-its-safe).

**When a later document changes a figure.** A source with figures that updates pages your wiki already has (next year's annual report, a v1.5 changelog for a product you ingested at v1) is shown what those pages say now, before it writes. Each page whose facts it changes gets the new or changed facts as Key Facts lines with their year or version and the source, and the earlier value, for example:

```markdown
## Key Facts
- `risk-svc` listens on port 7103 (v1.4)
- As of v1.5 (tidewater-ledger-v1.5-changes): `risk-svc` listens on port 7113 (was 7103)
```

Nothing is removed: the old line stays, so the page shows how the value changed and chat can answer "what is it now, and since when". Measured on a product's architecture changelog, 9 runs per model: the new port reached the product's existing pages in 8 of 9 runs on Claude Haiku 5.5 (before: 0 of 9) and 7 of 9 on solar-pro4 (before: 1 of 9); the changed timeout in 9 of 9 on both. The AI can still put a change only on the new document's summary, or on a new page of its own. It costs a little more: about $0.01 more per follow-up on Haiku 5.5, and the estimate includes it. An ordinary article, and a first document into an empty domain, are read exactly as before.

**Which model to use for data-heavy sources.** Cheaper models keep fewer facts. Measured on one real pricing document with 29 facts, 3 runs per model (v3.98.0):

| Model | Facts kept, of 29 |
|---|---|
| Gemini 3.5 Flash Lite | about 19 |
| Claude Haiku 5.5 | about 26 |

If the figures matter, ingest that source with the stronger model (see [§16b](#16b-choosing-your-ai-model)).

**Known limits.**

- A technical document written as plain prose may not be recognised (see the table above).
- Large tables are summarised, not copied row by row.
- Chat matches words exactly: ask with the words the document uses.
- Through Shared Brain, facts travel as one-line statements, so a table does not cross as a table.

**A domain or a project's Documents?** Ingesting an architecture document or a spec into a domain turns it into wiki pages that compound with every later source: the service page grows as more documents mention it, and chat can answer across them. A project's [Documents](#documents--the-files-that-travel-with-a-project) (foundations) are something else: canonical text kept word for word and handed to an agent at the start of a session, never summarised. Both are valid. Use a domain for knowledge you want to ask and build on; use Documents for the text an agent must work against exactly.

### Supported file types

| File type | Extension | Example use |
|-----------|-----------|-------------|
| PDF | `.pdf` | Research papers, book chapters, reports |
| Text file | `.txt` | Articles you've copied, lecture notes |
| Markdown | `.md` | Notes from other apps, written summaries |

> **PDF tip:** Only text-based PDFs work. If a PDF is a scanned image (like a photo of a page), the text cannot be extracted. In that case, copy-paste the text into a `.txt` file instead.

> **Text encodings:** save `.txt` and `.md` files as UTF-8. A file saved in another encoding (an older Windows or Mac encoding, for example) is still ingested, but letters outside plain English, such as č, ž or é, are replaced by a replacement mark (�), and the ingest's report says so and names the file. Re-save it as UTF-8 and ingest it again to keep them. The Curator does not guess the encoding: a wrong guess would put wrong letters into your wiki without warning. UTF-16 with a byte-order mark is read correctly. The copy kept in `raw/` stays exactly as you uploaded it.

### How to ingest

![The Ingest panel of the Early Computing demo domain (the panel the Add tab hosts) with a two-file batch staged. Down the left, the icon rail — Chat, Domains and Context, with the theme toggle, Sync (a badge reading 15) and Settings at the foot. The section heads 'Batch ingest — 2 files' over '1.5 KB total · Gemini · Flash Lite 2.5', a Domain picker, a dashed drop zone reading Drop more files here, and WILL BE INGESTED (LARGEST FIRST) listing manchester-baby.md (875 B) and the-z3.md (615 B), each with a remove cross. A card reads Estimated cost ≈$0.0019, sized against this wiki's real page list, and Estimated tokens 5,192 in / 3,334 out · 2 AI calls, with the line 'Runs on Flash Lite 2.5 · ≈9k tokens · ≈$0.0019 · Change model' and a 'How this range was worked out' info mark. Under it an optional Budget cap field reading No cap, an unticked 'Overwrite existing pages for files already ingested' box, and three buttons: a violet-tinted Start batch, Add more files and Clear all.](images/curator-ingest.png)

*The batch confirm gate, in the two-column shape it takes when the column is wide enough — here as the Add tab of a domain page. **Left is what you are about to spend on** — destination, drop zone, the file list. **Right is the decision** — the cost, the budget cap, the overwrite switch and the actions. The three buttons at the foot are the [button family](#buttons--what-the-look-tells-you) in one row: **Start batch** is tinted because it spends money, **Add more files** is an ordinary action, and **Clear all** is reversible. Shown on the synthetic demo workspace; `node scripts/screenshots.mjs` regenerates it.*

> **On a domain's Add tab (2026-12-02)** the steps are shorter: drop or choose the files, read each
> one's price, press **Add N to the wiki** — see [Add](#add). The steps below describe the
> full-page **Ingest** view, which still opens if it was the last screen you used.

1. Open **Domains**, pick your destination domain, and open its **Add** tab (or the full-page **Ingest** view, if that is where you left off)
2. Confirm the **destination domain**. On the Add tab it is the domain whose page you are on; in the full-page view it comes from the picker or the **destination list** in the panel beside the rail
3. Drag your file onto the drop zone — *"Drop a source here / or browse your files"*, with *"2 or more files at once starts a batch"* underneath — or click **browse your files** to pick one. Changed your mind? A **×** beside the file name removes it before you ingest, so you can pick a different one — including the same file again — without reloading the page.
4. Click **Ingest**
5. Wait. A progress bar names the current step ("AI is analyzing the document…") with a percentage and a running timer beside it. This usually takes **15–60 seconds** depending on the document length. Do not close the browser or refresh the page. See *Understanding the progress bar* below if it looks like it's stuck.
6. When it finishes you get a specific result, not a "Done!" — e.g. *"Wrote 7 new pages · updated 4 existing · +6.1 KB"* — followed by the full list of pages created or updated

> **Where a drop counts (v3.64.0).** Only a file dropped **inside the INGEST section** — or on the
> full-page view's own zone — is added to the ingest. A file dropped elsewhere on the page is
> **refused rather than opened**, because dropping a file on a web page normally navigates away
> from the app and takes whatever you had in progress with it. A page-level drop that forwards
> into the section is designed and deferred to v3.65.0.

> **While something is being dragged, or an ingest or batch is running, the domain page stops
> refreshing itself underneath the panel** and updates in place instead. That is not a nicety: a
> re-render under a live drag replaces the very element you are dropping onto, and the drop goes
> nowhere. It happened once, in this code, in v3.46.0.

> The chat sidebar also shows a drop zone. It is **not connected** — it says so on itself, and clicking **Ingest** on it brings you here. Ingesting from chat isn't wired up yet.

#### The Ingest screen has two shapes, and the cause is always on screen

Whether you are ingesting one file or a batch, the screen lays itself out the same way (*rewritten
in v3.55.0*): **the left column is what you are about to spend on, the right column is the
decision.** The difference is when a right column exists at all.

| State | What you see |
|---|---|
| **Nothing beside it yet** — no batch staged, no result, nothing running | **One column, at the full width of the page.** The domain picker and the drop zone are the things you came to use, so they take the whole width rather than sitting in a narrow strip with an empty half beside them |
| **Something to show** — a batch staged, a run in progress, a duplicate question, a failure, or a finished report | **Two columns.** The form narrows and the output opens beside it, rather than pushing the drop zone off the top of the screen |

Two columns appear only when the main column can actually hold two — which depends on your window
width, not on a guessed breakpoint. Below that the screen falls back to one column and stacks.

> **The form does narrow when a result arrives, and that is the trade.** A permanent empty
> half-width gap on the screen you meet first cost more than one reflow with a visible cause — a
> panel appearing where there was none.

**Notices keep their own measure.** Warnings, the duplicate question and the progress block stay at
a fixed width in both shapes, because a line of prose running the full 1144px is harder to read,
not easier. Controls take their container; sentences do not. That is the app's
[cap the sentence, never the card](#the-layout) rule, applied inside one view.

#### What the cost figure says about itself

The batch confirm gate's **Estimated cost** card carries one short line of provenance under the
figure — at most twenty words, e.g. *"Sized against this wiki's real page list — about 3.1x an
empty domain. Actual spend can land above the range."* — and the full account, 140–226 words of
it, sits behind the **ⓘ** beside *"How this estimate was worked out"*.

**The caveat is in the visible line, never behind the mark.** Costs, spend figures and
irreversible actions are one of the classes this app
[never folds](#how-help-works-in-the-app): the sentence that actual spend can land above the range
is always on screen, and so are the estimator's own warnings, which render above the **Start
batch** button and are not foldable at all. What is behind the ⓘ is the *arithmetic* — which model
and provider, the domain's current entity, concept and index sizes, why a mature wiki costs more
per file than an empty one, and the fact that the low end assumes prompt caching applies while the
high end assumes it does not.

**The multiple is computed for the batch in front of you**, not quoted from a table — and when the
domain is small enough that it would be noise (under 1.05×), both the short line and the full
account drop it rather than printing "about 1.0x". Developers: the two strings are `basisLede` and
`basis` on the estimate response, documented in
[api-reference.md](api-reference.md#post-apiingest-queueestimate).

**The panel beside the rail is a destination list.** Every other view's side panel is a list of the things that view acts on, and Ingest's is the place your file is about to land: one row per domain, each showing how many pages it holds, how long ago it was last written to, and what that last write was. While something is being written, the rows are **disabled rather than hidden**, so the list doesn't rearrange itself under your cursor mid-run — and a domain being ingested into somewhere else in the app is marked **Ingesting** on its own row, whichever row you have selected.

#### Reading a destination row

Both sidebars that list domains — **DESTINATION** here and **KNOWLEDGE** in
[Domains](#the-domains-view) (there in Pro; Simple keeps the pages and the age) — carry the same
status line, rewritten in v3.54.0.
It used to read `3421 pages · last write 2026-09-03`, an absolute date you had
to subtract from today. It now answers *"is this domain current?"* at a glance:

```
Projects
3,445 pages  ·  ●  🕐  3 days ago
Ingested · The Energy and Water Footprint of Generative AI
```

| Part | What it says |
|---|---|
| **The page count** | How many wiki pages the domain holds. A count that could not be read says `page count unknown` rather than `0` |
| **The freshness dot** | The app-wide [freshness scale](#the-freshness-dot-one-scale-everywhere): **amber** for today, **filled grey** for this week, **hollow grey** for a week or more. A domain nothing has ever been written to gets a **dashed ring** instead. These rows read a date with no time of day, so they enter the scale at *today* and never show its two teal tiers |
| **The age** | `today` · `yesterday` · `3 days ago` · `2 weeks ago` · `5 months ago`. A domain with no writes reads **nothing written yet** — never a made-up date |
| **The last event** | What the most recent write actually was: `Ingested · <source title>` or `Compiled · <conversation title>`. When the log did not name which, it reads the neutral **Last write** rather than guessing. A domain that has never been written to has no second line at all |

Three things are worth knowing about that reading:

- **It is a calendar-day age, not a clock.** The date comes from the `## [YYYY-MM-DD]`
  heading in the domain's `wiki/log.md`, which carries no time of day — so *"today"*
  means today, and there is deliberately no *"7 hr ago"* precision the data cannot support.
  As of v3.72.1 that date, a new page's `created:` field, and a new domain's index all
  stamp your computer's **local** calendar day (was UTC through v3.72.0, so "today" could
  read as yesterday or tomorrow depending on your time zone and the hour) — so *"today"*
  now means your today, wherever you are.
- **The dot and the words can never disagree**, because the dot is cut on the same
  bands as the phrase beside it. The dot is also never the only carrier: the words
  say the same thing, and a screen reader reads the words.
- **The exact date is still there.** It is in the row's accessible name — so a screen
  reader announces *"Projects, 3,445 pages · 3 days ago (2026-09-14), Ingested · …"* —
  rather than in a tooltip, which a keyboard or touch user could never reach.

> **Compile counts as a write.** Compiling a chat thread to your wiki writes to
> the same log as an ingest, which is why the verb is read from the log rather
> than assumed. A domain you only ever compile into reads **Compiled · …**, and
> always did the work — it just used to be labelled "last ingest".

**The drop zone answers two different questions.** Hovering it looks one way — *you could drop here* — and dragging a file over it looks another, louder way — *let go and this happens*. They are deliberately distinct states, not one highlight doing double duty.

**Dragging from Finder works, and you don't have to hit the zone exactly.** Drop a file **anywhere in the full-page Ingest view** — the drop zone, the destination list beside it, the space around them — and it lands in the same place as if you had aimed at the zone. In the **Add** tab of a domain page the same convenience is scoped to the tab: a drop inside it counts, and a drop elsewhere on the page is refused rather than opened. Dropping **two or more files at once starts a batch**, exactly as picking several from the file browser does; the two routes go through the same code, so anything true of one is true of the other.

> **If you are on a version before v3.46 and drag does nothing, that is a known defect, not your machine.** Dragging over the zone destroyed the very element you were dragging onto, so the drop never registered — and because nothing then handled the drop, the app could navigate itself to the file and appear to vanish. Both halves are fixed: the zone now stays put for the whole drag, and the Mac app refuses to navigate away from itself. Until you update, **browse your files** / **Choose files** is the reliable route and handles multi-file batches perfectly well.

**Dropping files onto a batch that is already running does nothing — and says so.** Once a batch has started, files cannot be added to it (see *Batch ingest* below for why processing is strictly one at a time), so a drop onto the running batch panel is refused with a short note telling you to wait for it to finish, or — if it has already finished — to **Dismiss** it and drop again. It is never silently swallowed.

### Batch ingest — queue many files at once

If you select **two or more files**, The Curator switches from the single-file flow above into a **batch queue**: one durable, resumable job that ingests every file, one at a time, and survives you closing the browser tab or even restarting the app. Selecting a single file still uses the plain flow described above — nothing about it changes.

**You don't have to choose them all at once.** Selections *add up*, so you can build a batch from as many folders and as many drops as you like: pick a few files, then pick a few more from somewhere else, or drop one file and then drop three more — they all join the same queue rather than replacing what you already chose. The confirm screen lists everything currently queued, with an **× on each file** to drop it, **Add more files** to keep going, and **Clear all** to start over. Adding the same file twice does nothing — files are matched on name and size, so re-picking a folder won't queue anything twice. The cost estimate recalculates every time the list changes.

Once you're in batch mode you stay there, even if you remove files until only one is left — a one-file batch is perfectly valid. Only **Clear all** takes you back to the plain single-file flow.

**1. You see a cost estimate first — nothing is spent yet.** As soon as you pick your files, The Curator shows a confirm screen: every file that will be included (largest first — see below), any files it won't accept (wrong file type, over 50MB), and an estimated cost range in dollars and tokens. **No file is uploaded and no AI call is made until you click Start batch.** You're free to cancel at this screen at no cost.

> **The single most counter-intuitive thing about ingest cost: it depends on how big your wiki *already* is, not just on the files you're adding — and there's no single "roughly twice as much" rule of thumb.** Every ingest call re-sends the list of your domain's existing pages, so the AI can link to what's already there instead of creating duplicates. That overhead is a near-fixed cost per AI call, so it weighs far more heavily on a short note than on a long document. Measured against a real ~3,300-page wiki versus an empty one, the *same* document costs roughly **39x** more as a 2 KB note, **27x** more as a 5 KB short article, **15x** more as a 13 KB article, **3.3x** more as a 40 KB chapter, and **2.1x** more once a document is long enough to hit the per-ingest size cap. The confirm screen doesn't guess at any of this — it computes the real ratio **for the files in front of you** (the same files, run through the same estimator, against your domain versus an empty one) and shows that number, not a generic multiplier.
>
> **There's also a size where cost jumps, not just tapers.** Around 15,000 characters, a source crosses from being handled in a single AI call to The Curator's multi-phase pipeline (see below). That roughly doubles the input tokens for the same document — so two similar-looking files just either side of that line can show noticeably different estimated costs, and that's expected, not a bug.
>
> **The estimate is a range, not a ceiling.** `usdLow` assumes prompt caching kicks in; `usdHigh` assumes it doesn't. Real spend can land above `usdHigh` — on one real measured batch it came in at just over 103% of the high estimate. Treat the range as your best guide going in, not a guarantee of the final bill.

**2. Files are processed one at a time — always.** Even with a hundred files queued, The Curator ingests them strictly one after another, never in parallel — this is enforced as a hard guarantee, not just an ordering convention: even if you double-click Start, open two tabs, or otherwise fire off several requests for the same batch at once, only one file is ever being ingested at any instant. This isn't a speed limitation, it's a correctness rule: two files ingesting into the same domain at once would each start out believing the same set of pages already exists, and both could try to create (say) `openai.md` at the same time — producing two competing versions instead of one properly merged page. Processing one at a time is what keeps every page merging correctly. For the same reason, while a batch is actively working on a domain, the single-file **Ingest** button for that *same* domain is disabled (you can still start a normal single-file ingest into a *different* domain — a batch on `articles` doesn't stop you from ingesting into `projects`).

**3. The biggest files go first.** Within a batch, The Curator ingests the largest document first and works down to the smallest. Bigger documents build up more of the wiki's vocabulary (entities, concepts) early, so the smaller files later in the batch get to link into an already-richer wiki instead of starting from nothing.

**4. Pause, resume, cancel — you stay in control, and Cancel really does stop.**

- **Pause** finishes the file that's currently ingesting, then stops. It never interrupts a file partway through — that's what makes it the safe, "nothing is ever left half-done" option. Resume it whenever you like.
- **Cancel** stops the batch **and stops the file that's currently ingesting, right away** — it interrupts at the next AI call rather than waiting for the file to finish. On a large multi-part document that used to mean watching the batch keep spending for minutes after you clicked Cancel while it finished the file it was on; now it stops within a fraction of a second. Files that hadn't started yet are left as **not started**; anything already fully ingested before you clicked Cancel stays in your wiki — cancelling never undoes completed work.
- **Resume** continues exactly where the batch left off.

**Pause and Cancel are deliberately NOT the same kind of "stop," and it's worth knowing which one you're clicking.** Pause is lossless by design — it only ever stops between files, so nothing is ever caught mid-write. Cancel means "stop spending, right now," and accepts a small, honestly-labelled cost for that: the file that was interrupted shows as **Stopped**, with a note that says *"Stopped partway through — some pages may already have been written. Re-ingest this file to complete it."* In practice, an interrupted file usually has written nothing yet — The Curator only writes pages to your wiki after the AI has finished planning and generating content for that file, and Cancel interrupts before that point far more often than after it — but the wording is deliberately cautious rather than promising a guarantee it can't make. Nothing is ever deleted or rolled back by Cancel. To finish a **Stopped** file, re-ingest it — since it's already recorded in `raw/` as started, you'll need to tick **Overwrite** on the re-ingest (the same "already ingested" rule that applies to any file you deliberately re-run).

**Dismissing a finished batch.** Once a batch has finished, been cancelled, or failed, a **Dismiss** button clears the panel and returns the Ingest view to normal. Dismiss only tidies your screen — it doesn't delete anything or undo any work, and it's deliberately unavailable while a batch is still live so you can't accidentally hide something that's still running.

**5. The batch can pause itself — here's what each reason means and what to do:**

| Paused because... | What happened | What to do |
|---|---|---|
| **The AI provider rate-limited us** | The Curator already retried with backoff and still hit the limit. Nothing was lost. | Wait a few minutes, then click Resume. |
| **The AI provider is temporarily unavailable** | Same idea as rate-limiting, but the provider itself is briefly down rather than throttling you. The Curator already retried with backoff. Nothing was lost — this is on the provider's side, not yours. | Wait a few minutes, then click Resume. |
| **Budget cap reached** | You set an optional dollar cap (see below) and the batch reached it. | Raise the cap, or resume without one, to keep going. |
| **3 files failed in a row** | Three files in a row failed, for any reason — often a sign something systemic is wrong (an unexpected file type, a domain problem), not just one bad document. | Check the error messages on the failed files before resuming. |
| **The app restarted mid-batch** | You (or an app update) restarted The Curator while a file was mid-ingest. | The interrupted file will safely re-run from the start — see below. Just click Resume. |
| **This domain is locked** | Another process (an app update, a sync, or the My Curator MCP) is writing to this domain right now. | Wait for it to finish, then Resume. |
| **Paused** (no other reason shown) | You clicked Pause yourself. | Resume whenever you're ready. |

**6. You can close the tab — or even restart the app.** The batch lives on the server, not in your browser tab, so closing the tab doesn't stop it. Come back later, or just reopen the Ingest view, and The Curator shows you the batch exactly where it stands, reattaching to the live progress if it's still running.

If the **app itself** restarts mid-batch (a crash, or an update), the batch is deliberately **never resumed automatically** — spending money while you're not there to see it is not a decision The Curator makes for you. Instead, whichever file was mid-ingest when it stopped is safely reset to "waiting," and the batch pauses with an "app restarted" message. **Re-running that file is completely safe.** Ingesting the same source twice never creates duplicate pages — the same file always lands on the same summary page, and every entity or concept page it touches merges instead of duplicating. Just click Resume when you're ready to continue.

**7. Files you've already ingested are skipped — and you're told before anything is spent.** If a file in your selection was already ingested into this domain, The Curator marks it **Skipped** the moment you create the batch, before a single file is uploaded or a single AI call made. You'll see it called out on the confirm screen and in the panel, so you know up front rather than discovering it partway through a batch you've already paid for. Tick **Overwrite existing pages for files already ingested** on the confirm screen if you actually want to re-ingest a file that was skipped for this reason.

**A file that needs no AI call costs $0, and says so.** A file that will be skipped, or whose exact content the current model has already read (even under another name), is marked **no AI call · $0** on the confirm screen and left out of the estimate; when such a file runs, its row reads **No AI call was needed, so nothing was spent**, judged from the calls actually made, and the summary counts how many **needed no AI call**.

**8. When the batch finishes: an aggregate report, plus a free Health check.** Once every file has been processed (or skipped, or failed), the panel shows a summary — how many completed, how many failed, how many were skipped, total pages written, total warnings, and total spent. The Curator then automatically runs a **free, local Wiki Health scan** (no AI cost) across the whole domain and shows the results — broken links, orphans, and so on — so you can see the batch's overall effect on your wiki in one place. To act on anything it found, open **Domains**, pick that domain, and use its **Wiki health** panel ([§17](#17-wiki-health)).

**About the spend figure on a cancelled batch.** If you cancelled the batch, the total is shown as **"at least $X"** rather than a flat number. That's honest, not vague: the AI call that was in flight when you clicked Cancel is never billed back to us in a way we can measure, so every dollar counted was really spent but the last fraction of one is missing.

**When a billed file ran on a model with no published price** — a custom or override model The Curator can't price — the spend line reads **"price not published"** instead of a dollar figure (never **$0.00**, which would read as "this cost nothing"). If some files in the batch ran on a priced model and others didn't, it reads **"at least $X (some files ran on a model with no published price)"** — $X being the true total of only the part it could actually price. The token and AI-call counts are still shown either way, even with no dollar figure to go with them.

**9. Optional: set a budget cap.** On the confirm screen you can set a dollar amount as a spending cap for the batch. Once the running total reaches that cap, the batch pauses (see the table above) rather than continuing to spend. Leave it blank for no cap. If the AI model currently in use has no published price on file (this can happen with a custom/override model), The Curator refuses to accept a cap at all rather than accept one it can't actually enforce — you'll see a clear message explaining why. The batch itself still works fine without a cap; only the cap is refused.

### Understanding the progress bar (v3.0.17)

While an ingest runs, the progress bar shows the current step (e.g. *"Phase 1: planning wiki structure…"*) with a percentage next to it. On a large document, that percentage can sit at the same number for a minute or more. **This is normal — it does not mean the ingest is stuck.**

Here's why: several steps are a single request to the AI, and there's no way to show "70% done" partway through one AI response — it's either still working or it's finished. Planning the structure for a long document (Phase 1) is exactly this kind of step, and it's the one most likely to look frozen even though nothing is wrong.

Two things make this clearer:

- **A running timer** next to the percentage (e.g. `42s`, then `1m 15s`) counts up every second for as long as the current step is working. If the timer is moving, the AI is working. If you ever see the timer stop moving *and* nothing changes for several minutes, something has genuinely gone wrong — refresh the page and try again.
- **A short note under the progress bar** says: *"Large documents can take a minute or more per phase — especially planning. The timer above keeps ticking while the AI works; it isn't stuck."*

**If the AI provider is briefly overloaded**, The Curator automatically waits and retries (see [§19](#19-api-keys-cost--free-tier)). During that wait, the progress label turns **amber** and the bar pulses gently, e.g. *"Service busy — retrying in 9s… (attempt 2/3)"*. The timer keeps counting through these retries instead of resetting — so if a step needed two retries before succeeding, the timer shows the whole time it actually took, not just the final attempt.

**In short:** a still percentage with a moving timer = working normally. A frozen timer with no error message = worth refreshing and trying again.

### What happens automatically

The AI reads your document and creates:

- **1 summary page** — the key takeaways in bullet points, plus a **Key Facts** section when the source is full of figures, code names or tables ([what it keeps](#what-ingest-keeps-from-a-document-full-of-numbers-or-technical-detail))
- **Entity pages** — one page for each person, tool, company, or framework mentioned
- **Concept pages** — one page for each key idea or technique
- **Cross-references** — every page links to related pages
- An updated **index** — a master catalog of everything in this domain
- A **log entry** — a record of this ingest with today's date

On the second, third, and subsequent ingests, the AI reads what's already in the wiki and *updates* existing pages rather than duplicating them. The more you add, the smarter it gets.

### How big a document can The Curator handle?

Gemini 2.5 Flash Lite has a **1,048,576-token context window** (~1 million tokens, roughly 700,000 English words). In principle, a single ingest could swallow an entire 300-page book.

In practice, The Curator's ingest pipeline currently caps the **input** at 80,000 characters (~20,000 tokens) per ingest to keep latency and cost predictable. **If your source is longer than that, you'll see a red ⚠ Attention entry on the result panel telling you exactly how much was processed and how much was dropped** — content past the cap is not seen by the AI. For long sources, split by chapter or use the multi-phase pipeline (kicks in automatically for inputs > 15k chars):

1. **Phase 1** — outline pass: the AI reads the whole document and produces a list of pages to write (with a required-coverage checklist: one summary, originator entity, every named person/tool/company, every key concept, consolidation rule for closely related sub-ideas)
2. **Phase 2** — batched content: pages are written in batches of 4 per LLM call
3. **Index merge** — the app adds a row to `index.md` for every page the ingest touched that the index does not list yet — newly created or merely updated — programmatically (no LLM call), re-reading `index.md` at that moment so a change made while the ingest ran is kept. The index stays consistent even on large domains

**Practical guidance:**

| Document size | Behaviour |
|---|---|
| **≤ 25 pages / ~10–15 k words** | Single-pass ingest (15–60 seconds) — the most common case |
| **25–100 pages / book chapters / long research papers** | Multi-phase pipeline kicks in automatically (~1–5 minutes) — works reliably |
| **200–300 pages / full books** | Multi-phase pipeline still works — possible but **not yet stress-tested at scale**. The 1M-token context is large enough; expect ingest to take 10–20 minutes. If a very long PDF stalls or runs out of token budget, split it into chapters. |
| **Scanned PDFs (image-only)** | Won't work — there's no OCR step. Convert to text first. |

> The 80k-char-per-call cap is conservative; future versions may raise it now that Gemini 2.5 Flash Lite's full 1M window is generally available. For now, splitting very long sources by chapter is the safe bet.

### Tips for better results

- **Use descriptive filenames.** `atomic-habits-summary.txt` is better than `notes.txt` — the filename becomes the summary page's slug (v3.0.1-beta.1+), so the file `report-2024.pdf` always lands on `summaries/report-2024.md`.
- **One document per file.** Don't combine ten articles into one file — each document should get its own file so it gets its own summary page. To ingest many documents at once, select them all and use **batch ingest** (see above) rather than manually combining them or running the single-file flow over and over.
- **Clean up copy-pasted text.** If you paste an article from a website, remove the navigation menus, cookie banners, and footer text first. Cleaner input = better wiki pages.
- **Mind the rate limits on the free tier.** If you're ingesting a batch of 5+ documents and you're on Gemini's free tier, expect to hit `429 RESOURCE_EXHAUSTED` partway through — see [§19](#19-api-keys-cost--free-tier).
- **Watch the warnings panel after each ingest.** If you see "⚠ Source truncated to 80,000 chars" or "⚠ Stub page created", the ingest finished but with reduced quality — the warning tells you exactly what to do. Re-ingesting the same source is safe (see below).
- **A second source on a topic you already have can cost one or two extra calls.** If the AI's reply adds no entity or concept page although the source clearly covers pages you already have, The Curator asks the same model once more, and on Gemini then asks Flash Lite 3.1 once. One line in the result names the models and the extra cost, which is included in what the ingest says it cost. It never asks more than twice, and an unrelated, short or first source never triggers it.

### Understanding the ingest report (what those "warnings" really mean)

When an ingest finishes, you may see a coloured banner at the top of the result panel that says something like *"Ingest finished — 12 notes"*. Despite the older "warning" label, **most of these entries are SUCCESSES, not problems** — they're the Curator's safeguards reporting what they caught and fixed for you. As of v3.0.1-beta.12, each entry is now categorised so you can tell at a glance what needs your attention.

There are four categories:

| Category | Icon | Colour | What it means |
|---|---|---|---|
| **Auto-fixed** | ✓ | green | The Curator detected something the LLM did wrong and **already fixed it**. Nothing for you to do — your wiki is cleaner than it would have been. |
| **For review** | ⚠ | amber | The Curator detected something it **can't auto-resolve**. Read the entry; you may want to act via Wiki Health or by re-ingesting. |
| **Attention** | ⚠ | red | Something material happened — usually source truncation. Read the entry; you may need to split the source or take other action. |
| **Info** | ℹ | blue | Contextual note. Usually safe to ignore. |

The banner's outer border colour matches the most-severe entry, so at a glance:

- **Green border** → everything's fine, the safeguards just did some work
- **Amber border** → one or more items need your review
- **Red border** → source truncation or similar — read the report

#### When one line represents many pages (v3.0.17)

Some issues can happen many times in a single ingest — for example, a dozen pages missing their `.md` extension, or several content batches that each had to be retried. Showing every occurrence as its own line would bury the few entries that actually need your attention under a wall of repeats. A real ingest that used to show 75 separate warning lines now shows 11.

So, any issue that happens **3 or more times** in one ingest is collapsed into a single summary line — e.g. *"12 page paths came back from the AI without the '.md' extension and were written correctly (a, b, c, …and 9 more)"* — instead of 12 near-identical lines. Below that (1 or 2 occurrences), you'll still see the individual entry, because at that count the specific page name is more useful to you than a summary.

**No detail is lost by grouping** — it only affects the warnings banner. Every page written during the ingest, including every one folded into a grouped line, is still listed individually — with its full path and whether it was created or updated — in the change list shown above the warnings.

Two kinds of entries are deliberately **never** grouped, even when they happen many times: "Keeping both" near-duplicate notices, and a newly-injected "trunk" parent page. Both name a specific pair or page you may want to look at individually — folding them into one line would hide exactly the thing worth double-checking.

#### Full reference of ingest-report entries

| Entry text | Category | What it means | What the Curator did | What you should do |
|---|---|---|---|---|
| *"Outline had N `prefix-*` pages without a parent `concepts/<prefix>.md` — injected the trunk page (granularity-inversion fix)"* | ✓ Auto-fixed | The LLM created several specific sub-concept pages (e.g. `taste-as-moat`, `taste-as-judgment`) but skipped the obvious parent `taste`. | Auto-injected the parent concept page with a clean umbrella summary. | Nothing. You can edit the parent page later in Obsidian if you want richer content. |
| *"Outline omitted originator '<author>' — injected `entities/<slug>.md`"* | ✓ Auto-fixed | The source had a clear byline ("By Dr. X") but the LLM didn't create an entity page for the author. | Detected the byline + injected the missing author entity. | Nothing. |
| *"Outline used originator slug `entities/dr-tali-rezun.md` — redirected to canonical `entities/tali-rezun.md`"* | ✓ Auto-fixed | The LLM used a honorific-prefixed slug. | Redirected to the canonical slug so honorific variants don't pile up. | Nothing. |
| *"Page 'concepts/neural-networks.md' is a spelling variant of the existing 'concepts/neural-network.md' — redirected to canonical …; its content was merged into that page."* (also *"… of 'concepts/x.md', in the same AI reply …"* and *"… planned in the same ingest … so it is written once."*; grouped form at 3 or more) | ✓ Auto-fixed | The AI proposed a concept whose name differs from an existing page only by hyphens, capitals or a final plural. | Wrote it into the existing page. Everything that page held stays, and the new text it did not already hold goes into matching bullet sections or under *Merged from …*. | Nothing. If the two were really different ideas (`window` and `windows`), split the page by hand. |
| *"Hub linkification: added N wikilinks across M hub-shaped concept page(s)"* | ✓ Auto-fixed | The LLM wrote a "hub" concept page (one that enumerates many sibling concepts) using plain-text item names instead of `[[wikilinks]]`. | Detected hub-shape pages, found plain-text mentions of siblings, wrapped them in `[[brackets]]`. | Nothing — your hub now connects to all its items in Obsidian's graph. |
| *"The AI invented N extra summary page(s) (...) — merged into the canonical summary '...' instead of creating duplicates"* | ℹ Info | The AI wrote its content for a second, differently-named summary page instead of the one the file name always produces for this source. | Merged the extra summary's content into the canonical one and never wrote the duplicate to disk. | Nothing. Re-ingesting this same source will keep updating the one canonical summary, as intended. |
| *"Page path '...' was missing the .md extension — wrote it as '...'"* | ℹ Info | The AI returned a page path with no file extension (e.g. `concepts/some-idea` instead of `concepts/some-idea.md`). | Added the extension and wrote the page normally — previously this page would have been silently dropped. | Nothing. |
| *"N page paths came back from the AI without the '.md' extension and were written correctly (a, b, c, …and N more)"* (v3.0.17, the grouped form — appears once 3 or more pages hit this in one ingest, see "When one line represents many pages" above) | ℹ Info | Same issue as the row above, happening on 3 or more pages in this ingest. | Same fix, applied to every affected page — grouped into one line instead of listing it N times. | Nothing. Every affected page is still listed individually, with its full path, in the change list above the warnings. |
| *"The AI's first attempt at '...' came back unusable, so The Curator asked for a shorter version and saved that instead. This is real content, but it is briefer than the rest — open it and re-ingest if it reads too thin."* (v3.0.17) | ⚠ For review | The AI's first attempt at writing this one page ran past the response length limit, or came back unparseable. | Automatically retried with a strict "be brief" instruction, and that attempt succeeded. | Open the page from **Domains → PAGES**. It's genuine content, just shorter than the rest of the wiki — re-ingest the source later if it reads too thin. |
| *"N pages had to be rewritten more briefly: the AI's first attempt at each came back unusable... (examples). These are real content, but they are briefer than the rest..."* (v3.0.17, grouped form) | ⚠ For review | Same as the row above, happening on 3 or more pages in this ingest. | Same brevity retry, applied to each page, grouped into one line. | Same as above — check the pages named as examples, or anything in the change list that reads unusually thin. |
| *"Outline proposed `concepts/X.md` — possible semantic near-duplicate (Jaccard 0.XX) of existing `concepts/Y.md`. Keeping both."* (also *"Outline planned two near-duplicate concept slugs …"*) | ⚠ For review | A new concept's name shares at least half its words with an existing one, and is not just a different spelling of it. Same words in a different order count here (`domain-knowledge`, `knowledge-domains`), even at Jaccard 1.00. | Kept BOTH pages. The Curator never merges these on its own: the names look alike, but the ideas are often different. | Open **Domains → the domain → Wiki health**, then **Compare pages for duplicates** in **AI help**. The AI-judged scan will tell you whether they're truly the same concept; if yes, merge via the Preview-then-Merge flow. |
| *"N of M wikilinks (X%) don't resolve to an existing page. Examples: ..."* | ⚠ For review | The LLM mentioned something that has no page, and no name close enough to mean one. `[[AgentLink]]` or `[[Model Context Protocol]]` for a page that exists are not in this count: The Curator points them at the page, whatever order the pages were written in. | Wrote the pages as-is with the broken links visible. | Open **Domains → the domain → Wiki health** → expand Broken links → use **Ask AI** to either find the right target or strip them. |
| *"The summary `summaries/x.md` is missing a Key Takeaways section — the AI did not follow the summary layout."* | ⚠ For review | The model wrote no `## Key Takeaways` bullets; some write labels such as "Key Takeaways:" instead of headings. A missing `# Title` or source no longer reaches you: The Curator adds both itself, at no cost. | Left the page as written. | Open it in the Wiki tab, or re-ingest: if the model writes the section this time it is added, and nothing already on the page changes. The same model gets one more reading for this; after that the press is free and does nothing. |
| *"Two different sources map to the same summary name … — keeping both: this source's summary was written to `summaries/<name>-<6 hex>.md`"* (v3.84.0) | ⚠ For review | Two different files produce the same short summary name (long names that differ late, or names with no Latin letters). | Gave the second one its own summary instead of merging the two. | Nothing required; rename the source if you want a cleaner name. |
| *"Stub page created: `<path>` — AI failed to write content for this page"* | ⚠ For review | The LLM failed to generate content for a planned page even after the page-by-page fallback and the v3.0.17 brevity retry above. | Wrote a clearly-marked stub with the LLM's planned summary preserved. | Re-ingest the source. The stub page has a `stub` tag so you can find it. |
| *"Page 'entities/talirezun.md' is a spelling variant of the existing 'entities/tali-rezun.md' — redirected to canonical …; its content was merged into that page."* (v3.81.0; grouped form at 3 or more: *"N pages came back under a spelling variant of a page you already have …"*) | ✓ Auto-fixed | The AI named a page slightly differently from one you already have — a missing hyphen, different capitals, or a title such as `dr-`. | Wrote the content into the existing page instead of creating a near-copy, and everything that page held stays: new text goes into matching bullet sections or under *Merged from …*. Before v3.81.0 this happened silently. | Nothing. |
| *"Page 'entities/trust-grader.md' already exists in the other folder as 'concepts/trust-grader.md' — redirected to canonical … (the page that existed first keeps its folder); its content was merged into that page."* (v3.81.0; grouped form at 3 or more) | ✓ Auto-fixed | The AI filed a page under `entities/` while a page of the same name already sat in `concepts/` (or the other way round). | Merged it into the page that was there first, so the wiki never holds two pages with one name; everything that page held stays. Before v3.81.0 this happened silently. | Usually nothing. If the existing page is in the wrong folder — a product filed as a concept, say — move the file into the other folder by hand (in Finder or Obsidian); the next ingest will then merge into it there. |
| *"The AI wrote N page(s) that were not in its own plan (...). They were kept — check them"* | ℹ Info | The LLM wrote a page it never listed in its own outline — sometimes a legitimate addition, sometimes a near-duplicate under a slightly different name. | Kept the page rather than silently discarding content you paid for. | Open it from **Domains → PAGES**. If it duplicates an existing page, delete it (or merge it manually); otherwise, nothing to do. |
| *"Page 'X' could not be merged into 'Y' without losing text, so it was not written: 'Y' is unchanged and this page's content did not reach the wiki."* | ℹ Info | A last safety check found that combining the two pages would have dropped a line. This should be very rare. | Left the existing page byte-for-byte as it was and did not write the new page. | Re-ingest the source to try again. |
| *"The AI returned 'X' more than once with different text. Both are kept on that page: the earlier copy is under 'Merged from X'."* | ℹ Info | A short source's reply held the same page twice, with different words. | Kept both versions on one page instead of throwing one away. | Tidy the page if you want to. |
| *"Page 'X': N passages not added, because they looked mostly like what the page already says (for example '…'). A real new point can be among them: compare the source with the page."* (grouped form at 3 or more: *"On N pages (...), some new wording was not added …"*) | ℹ Info | The AI reused a page you already have and reworded what it says. | Kept what the page held and left out wording that looked like a repeat, so ingests don't pile up near-identical text. This is a word count and it can be wrong: in one live check 17 of 19 new facts survived. | Compare the source with the page if the point matters, and add anything missing by hand. |
| *"This source was already ingested into this domain (same content), so existing pages kept their text and took no new wording (N passages left out) …"* | ℹ Info | A reading of an unchanged file ran only to fill a gap (a stub page, a missing Key Takeaways section). | Filled the gap, left every other page exactly as it was. | Nothing. |
| *"This source's content has not changed and this model has already read it, so no AI call was made and nothing was charged."* | ℹ Info | The same file, the same model, and no gap. | Nothing, at no cost. | Pick another model if you want a second reading. |
| *"This source's content has not changed, and <model> read it before. This reading added new pages and what was mostly new to a page; no existing text changed."* | ℹ Info | You read an unchanged file with a different model. | Added what that model found. | Nothing. |
| *"Source truncated to 80,000 chars (was X chars). Content past the cap not seen by the AI."* | ⚠ Attention | The source was longer than the 80k character cap. | Truncated the input and warned you. The pages it DID write are still good. | Split the source by chapter/section and re-ingest each part. Or wait for a future release with chunk-and-recombine support. |
| *"Could not extract text from `<file>`"* | ⚠ Attention | The PDF is encrypted, scanned (image-only), or malformed. | Refused the ingest and rolled back the raw file so retry isn't blocked. | Run OCR on the PDF (macOS Preview → Tools → Adjust Text → OCR, or `ocrmypdf` on the command line). Or copy the article text into a `.md` file. |
| *"Refused an unsafe/malformed page path '...' — nothing was written"* | ⚠ Attention | The AI returned a page path that can never be a valid wiki page (e.g. empty, a folder with no filename, or containing characters that aren't allowed). This is rare and is a hard safety refusal, not an auto-correction. | Refused to write that one page — every other page from the same ingest still wrote normally. | That one page's content was lost. Re-ingest the source; if it recurs on the same source, open an issue — this shouldn't normally happen. |
| *"Claude / Gemini hit the output token limit (N tokens)"* | ⚠ Attention | The LLM's response was cut off mid-write and every automatic recovery attempt for that call was exhausted. Rare — most token-limit hits now recover automatically (see the batch and page entries below, and the planning-recovery entry further down). | Reported the failure honestly — this specific case is NOT transient, retrying the exact same call hits the same wall. | Split the source into smaller parts and ingest each separately. You can also **pick a model with a bigger output ceiling** in **Settings → Providers & keys** — every model row shows its ceiling. On Anthropic, `claude-sonnet-4-6`, `claude-sonnet-5`, `claude-opus-5` and `claude-opus-4-8` allow 128,000 output tokens where the default `claude-haiku-4-5` allows 64,000; every Gemini model on offer allows 65,536. Switching *provider* is also worth trying for the same reason. See [§16b](#16b-choosing-your-ai-model). |
| *"Batch N of M was too large for the AI's output limit — wrote those pages individually instead."* (v3.0.17) | ℹ Info | A group of up to 4 pages the AI was writing together didn't fit in one response. | Automatically retried the same pages one at a time instead of as a group. Nothing was lost. Different from the "hit the output token limit" entry above — that one is an unrecoverable failure; this one is a normal, successful recovery. | Nothing. This just means the ingest took a little longer than usual. |
| *"N content batches were too large for the AI's output limit — those pages were written one at a time instead. Nothing was lost; the ingest just took longer than usual."* (v3.0.17, grouped form) | ℹ Info | Same as the row above, happening on 3 or more batches in this ingest. | Same per-batch recovery, grouped into one line. | Nothing. |
| *"The AI returned a page with no path — it could not be written."* (v3.0.17) | ℹ Info | The AI's response for one planned page arrived with no file path attached, so there was nothing to write it to. | Skipped that one page. Nothing else in the ingest was affected. | That page's content did not make it into the wiki. Re-ingest the source, and check the result for anything that seems to be missing. |
| *"N pages came back from the AI with no file path, so they could not be written. That content did not make it into the wiki..."* (v3.0.17, grouped form) | ℹ Info | Same as the row above, happening on 3 or more pages. | Same skip-and-report handling, grouped into one line. | Same as above — re-ingest the source and check the change list for anything missing. |
| *"While planning the page list, the AI ran past its response length limit… The Curator asked again for a shorter plan and that succeeded, so the ingest completed. Note that the retry explicitly asks for FEWER, broader pages, so the page list below is coarser than a first-attempt plan would have been… Planning took N AI calls instead of 1, and your source document was sent to the AI twice."* (or the same message opening with *"The AI's first page plan came back as malformed JSON"*) (v3.0.17) | ℹ Info | On a large or unusual document, the AI's first attempt at planning which pages to write either ran past its own response limit or came back malformed. | Automatically asked again with a stricter, more concise prompt, and that succeeded — the ingest completed normally. | Nothing required. But be aware: because the recovery prompt explicitly asks for fewer, broader pages, the resulting wiki is genuinely **coarser** than a first-attempt plan would have been — some detail may be grouped under one parent page instead of getting a page of its own. If a topic feels under-covered, re-ingest to try again (the AI's output varies from run to run), or split the source and ingest the parts separately. |
| *"An ingest is in progress for `<domain>` — please wait"* | ℹ Info | You clicked Sync, Update, or Delete-domain while an ingest was running. | Refused the conflicting operation with a 409. The Update / Sync / Delete buttons auto-grey while an ingest runs, so you usually won't see this. | Wait for the progress bar to finish, then retry. |
| *"Another process is already writing to `<domain>` (file lock held)"* | ℹ Info | The MCP via Claude Desktop tried to write while an in-app ingest is running. | Refused the MCP write — the in-app ingest takes priority. | Wait for the in-app ingest to finish. The lock auto-clears after 30 minutes if a process crashed; you can manually delete `<domain>/.write-lock` if needed. |
| *"This domain has grown large enough that the AI request had to be trimmed: N of M entity/concept pages were left out..."* | ℹ Info | **Very rare** — only appears on an extremely large domain (thousands of pages in a single folder), where the full list of existing page names would be too big for the AI to read in one request. | Kept only the most relevant existing pages in the AI's request instead of failing the ingest outright. The full, untrimmed page list is still checked separately for near-duplicates after the AI responds, so this doesn't weaken duplicate protection. | Nothing, usually. If a near-duplicate page appears anyway, merge it from **Domains → the domain → Wiki health → ✨ Find duplicate pages**. |

Below the change list and warnings, you'll also see a compact **token & cost footer** — see the next section.

#### Understanding the token & cost footer (v3.0.17)

Below the change list and any warnings, a small line reports the real API usage for this specific ingest — not an estimate. It looks something like:

> `gemini · gemini-2.5-flash-lite   4 calls   38,204 in / 6,112 out   24,900 cached read`

Reading it left to right:

- **Provider · model** — which AI service and model handled this ingest.
- **N calls** — how many separate requests were made to the AI. A short document is usually 1 call; a longer one that needs the multi-phase pipeline (see above) makes several — one for planning, plus one per batch of pages.
- **X in / Y out** — input and output tokens. Input is roughly your source document plus the AI's instructions; output is the wiki pages it wrote back.
- **cached read / cache write** (shown only when non-zero) — on longer, multi-batch ingests, The Curator reuses parts of the prompt across batches instead of re-sending them every time. "Cached read" tokens are the ones it reused — reading from cache costs a small fraction of a normal input token, so a large cached-read number is where the caching saving (see [docs/ingestion-pipeline.md](ingestion-pipeline.md) §8.1 for developers) actually shows up. "Cache write" is the one-time, slightly-more-expensive cost of setting that cache up on the first batch.

You don't need to act on anything here — it's informational, useful if you're curious what an ingest actually cost, or comparing providers.

### What is Jaccard similarity? (for the "Keeping both" entries)

Those entries mention a "Jaccard 0.XX" score. It measures how many words two page names share:

```
similarity = (words both names share) / (total different words across both)
```

| Pair | Shared | Different words in all | Jaccard |
|---|---|---|---|
| `the-human-touch` and `human-touch` | 2 | 3 | **0.67** |
| `phase-2-build` and `phase-1-build` | 2 | 4 | **0.50** |
| `expert-roundup-format` and `experts-roundup-format` | 3 (a final `s` is ignored) | 3 | **1.00** |
| `domain-knowledge` and `knowledge-domains` | 2 | 2 | **1.00** |

| What it finds | What The Curator does |
|---|---|
| Under 0.50 | Keeps both, no message. |
| 0.50 or more | Keeps both and adds a "For review" entry. **A high score never merges anything:** `domain-knowledge` and `knowledge-domains` score 1.00 and are different ideas. |
| Same name apart from hyphens, capitals or a final plural (`hand-off` and `handoff`, `neural-network` and `neural-networks`) | Writes the new page into the existing one, and no text the existing page held is lost. This is the one case merged on its own, and it is a test of the spelling, not of the score. |

Digits and single letters count as words, so `phase-1` and `phase-2`, or `plan-a` and `plan-b`, are never treated as one page.

#### Entities

The plural rule covers **concept** pages only. Entities are usually proper names, where a final `s` can be a different thing (`jones`). For entities, The Curator matches a missing hyphen, different capitals, a title such as `dr-`, and a page of the same name in the other folder, then writes into that page with the same no-loss rule. The **Compare pages for duplicates** scan in Wiki health is the AI-judged tool for anything else.

#### When the AI reuses a page by its exact name

Nothing already on the page is lost, and new wording is added only when it says something new:

| Part of the page | What a later ingest does |
|---|---|
| Title | Stays. |
| Opening, `## Definition` and any other section | The text there stays first. A new sentence goes directly below it only if it is **mostly new**. |
| Bullets | A bullet that is mostly new is added. One that rewords the page is not. |
| `## Related` and the summary's link lists | A link to a new page is added. A link already listed is not added again, whatever its description says. |
| A section the page does not have | Added at the end of the page, if anything in it is mostly new. |
| A stub page ("Re-ingest to fix") | Replaced by the real page. |

**"Mostly new" is a word count, with no AI involved:** at least half of a sentence's meaningful words appear nowhere on the page, or it holds a number the page does not have. Measured on three real re-ingest rounds, about 86% of what it left out really was a rewording and about 92% of new points were kept, so **it does leave out some real new points**, more often on a long page: in one live re-ingest check, 17 of 19 new facts survived and two were left out. The report says so each time (*"N passages not added"*). To see what went, compare the source with the page, and add anything missing by hand.

This rule covers a different source, or a changed version of one. An unchanged file adds nothing at all (see [Re-ingesting a source](#re-ingesting-a-source-and-why-its-safe)). To correct a section, edit the file: an ingest will not replace it.

### Related: things you might also see during ingest

These are status messages during the ingest itself (not part of the report banner):

- **"Service busy — retrying in 9s… (attempt 2/3)"** — Gemini API returned HTTP 503 (overloaded). The Curator retries automatically with exponential backoff (3s → 9s → 27s), shown in amber on the progress bar while it waits (v3.0.17 — see *Understanding the progress bar* above). Ingest almost always succeeds after the wait. See [§19](#19-api-keys-cost--free-tier).
- **"AI is analyzing the document…"** — The LLM call is in flight. This can take 10–60 seconds depending on document size — watch the timer next to the progress bar rather than the percentage (see *Understanding the progress bar* above). Don't refresh.
- **"Phase 2: writing content, batch N of M…"** — Multi-phase ingest is processing a batch. Wait for it to finish.
- **"Could not extract text from PDF"** — See the table above.

### Who tells the AI what to do during an ingest

Two sets of instructions go to the AI on every ingest, and only one of them is yours:

| | What it is | Who writes it | Can you change it? |
|---|---|---|---|
| **The domain's schema** | The domain's `CLAUDE.md` — its scope, what counts as an entity or a concept, the page formats | Written from the template when you create the domain; after that, **yours** | Yes — edit it any time ([docs/domains.md](domains.md)). The Curator never rewrites it |
| **The app's own ingest instructions** | The rules every ingest follows in every domain — one summary per source, always a page for the author and for any product the source announces, reuse existing page names, keep to the three folders, plan 5–30 pages | Built into The Curator; they change only with a release | No |

Since v3.81.0 the app's instructions also say that a source which **introduces, announces, launches or reviews a named product, tool, app, service or project** must give that product its own `entities/` page, even when concept pages already cover its features. New domains' templates name tools and products as entities too. An existing domain's `CLAUDE.md` is left exactly as you have it.

<a id="why-didnt-the-ingest-create-a-page-for-x"></a>**"Why didn't the ingest create a page for X?"**

The AI decides the page list for each source, and it can still leave something out or file it in the other folder. Check, in this order:

1. **The ingest's report** — the result panel, and the same text in the domain's `wiki/log.md` under that ingest's heading. A *"redirected to canonical"* line means X's content went into a page that already existed, possibly in the other folder (see the table above).
2. **Search for it** — X may exist under a slightly different name, or in `concepts/` instead of `entities/`.
3. **Wiki health** on the domain's page ([§17](#17-wiki-health)) — broken links to X show that pages mention it and nothing was written for it.
4. **Fix it** — re-ingest the source (safe, see below), or ask your agent through the MCP to create the page.

Asking **Chat** why is not useful: Chat reads your wiki's pages and the domain's schema, but it cannot see how an ingest ran or the app's own instructions. Since v3.81.0 it is told to say so and point you to the report and Wiki health, instead of guessing a cause.

### Re-ingesting a source (and why it's safe)

**Before anything is spent, The Curator tells you what pressing re-ingest will really do.** It keeps a fingerprint of each source, under any file name, and which model read it:

| The file | Your model | What the panel offers | What happens | Cost |
|---|---|---|---|---|
| Changed since last time | any | **Re-ingest & update wiki** | New pages, and sentences mostly new to a page. Nothing already written changes. | A normal ingest |
| Unchanged | one that has **not** read it | **Read it with &lt;model&gt;** | The same: this is a real second reading. | A normal ingest |
| Unchanged | the one that read it, and a gap remains (a stub page, no Key Takeaways, a reading that fell short) | **Read it again to fill the gaps** | The gap is filled. Pages with real text stay byte-identical. One extra reading per model. | A normal ingest |
| Unchanged | the one that read it, before The Curator kept a source's figures, and the source holds figures, code names or tables | **Read it again to keep its figures** | One extra reading adds a Key Facts section and the figures the first reading dropped; nothing already written changes. The dialog says what it will cost before you press, and the batch estimate includes it and names the file. After it, reading it again with this model makes no AI call. | One reading, at the price shown |
| Unchanged | the one that read it, no gap | Nothing to press | Nothing: there is nothing it could change. A missing title or source on the summary is added anyway. | **Free, no AI call** |

**Why the same model gets nothing and another model gets a reading.** Measured on two real sources (7 Nov 2026), reading the file again through the add-only-new rule. The same model added 1,000-2,300 characters a press and found 0-2 of 12 hand-picked facts: it rewords, and never stops. Another model found 5-8 more facts on the first press. Each model reads a given file once, so a wiki cannot grow by pressing again.

**Old text is never overwritten.** If an earlier ingest of the file failed, the next one counts as the first.

| What could duplicate | What prevents it |
|---|---|
| Summary page | The slug is computed from the source filename, so `report.pdf` always becomes `summaries/report.md`. The second ingest merges into the existing summary: no second file, and nothing it held is lost. |
| Entity pages (Alice, Google, etc.) | The AI is shown a list of existing entity filenames before it picks slugs, plus `writePage` runs three dedup passes (title-prefix strip, hyphen-normalised match, cross-folder dedup). Same entity = same file = bullets merge. |
| Concept pages | Same mechanism as entities. |
| Index rows | The index is updated programmatically — rows for slugs already mentioned are skipped. |
| Bullets within sections | After every write, `deduplicateBulletSections` removes any duplicates produced by the merge. |

**How to re-ingest a single source:**

1. Open the same domain's **Add** tab in **Domains**
2. Drop in the same file again (or browse to it) and click **Ingest**
3. The Curator recognises it and stops before spending anything: *"**&lt;filename&gt;** has already been ingested into this domain."*, followed by what a press would do (the table above)
4. Press the button it offers, or **Cancel** to back out. When nothing can change there is no button to spend with, only **OK**

The result panel will show which pages were "updated" vs "unchanged" — you can confirm at a glance that nothing was duplicated.

**New pages that may repeat old ones.** Ingest does not fold a new page onto an existing one unless the names are spelling variants, because a wrong fold has no in-app undo. It tells you afterwards instead, in one line of the result:

> 6 of 19 new pages have names close to other pages. Compare them under Wiki health.

| | |
|---|---|
| **What it means** | Those pages' *names* look like other pages' names. It does not say they are duplicates: nothing has read them yet. |
| **What it costs** | Nothing, and nothing happens, until you press **Compare** in Wiki health. That press shows its price first. |
| **What changes** | The next comparison in this domain starts with the pairs that touch recently created pages, ahead of older pairs. |
| **When there is no line** | No new page was created, none has a close name, or every such pair has already been answered or dismissed. |

It cannot see a repeat whose name looks nothing like the original (`car` and `automobile`), and the order is kept on this computer only, so a page created on your other computer and synced here takes its ordinary place. On a large wiki most new pages have a close name somewhere, so expect the line on most ingests.

> There is no list of previously-ingested files in the app — re-ingesting means handing The Curator the file again. The original files live in `domains/<domain>/raw/` on the machine you ingested them on, if you need to find one.

> In a **batch**, the same check happens at the confirm screen instead: already-ingested files are marked **Skipped** before anything is uploaded, and the **Overwrite existing pages for files already ingested** checkbox re-includes them.

**To re-ingest every source in a domain** (after a Curator update with significant ingest improvements, for example):

```bash
node scripts/bulk-reingest.js <domain>
# e.g.: node scripts/bulk-reingest.js articles
```

There's a 3-second pause between files by default to avoid rate-limit hits on the free tier. Add `--delay=5000` for slower pacing.

---

## 9. Chat with your brain

**Ask your pages a question; every answer shows the pages it cites and what it cost.**

That is the whole of Chat. The AI answers from one domain's wiki pages only, numbers the pages it
cites (press a number, or a page's name under the answer, to open that page), and says on the
answer's own foot line what that answer cost in dollars. It remembers the recent part of the
thread, and the thread itself is kept on disk, so it is still there after a restart.

**Since v4.5.0 Chat is built on the same kit as Projects and the Domain page**, in two levels of
detail. With [Pro](#7c-simple-and-pro) off you see what a person needs to ask, follow up, read a
source, copy, ask again, save to your wiki, find a chat and delete one. Pro adds the instruments,
over the same conversation. The [rules of §7c](#7c-simple-and-pro) hold: a warning, a cost, a
refusal, a confirmation or an outcome is never Pro-only, every task finishes in Simple, and a Pro
setting you changed (the model, the length, a project) is said in Simple, in the quiet line.

**Ask's layout.** The sidebar is titled **Ask**, and its button for a new conversation is **New
question**. The composer stays pinned at the bottom while an answer arrives. If you have scrolled up,
**↓ End of answer** brings you back to the end of the answer, so a long answer never hides under the box.

### Simple and Pro, part by part

**The conversation list** (beside the rail)

| Simple | Pro adds |
|---|---|
| **New question**, a **Search chats** box (it reads the messages, not only the titles), one row per conversation with its title, its domain's dot and name, and its age, grouped by Today, Yesterday, Previous 7 days and Earlier. A trash icon on each row deletes it after a confirmation. | A **From** filter (one domain, or all), **Select** to delete several at once (also through a confirmation), and each row's message count. |

**The head** (above the thread)

| Simple | Pro adds |
|---|---|
| The domain (its dot and name), the conversation's title (*New chat* until you ask), an ⓘ that explains the page, and **Save to wiki** once there is a question to save. Its cost confirmation and its outcome are always shown. | One sentence about the conversation: *"2 questions and 2 answers, started 12 min ago; the last answer read 19 pages for project my-app. About 1.2k tokens of conversation go with the next question (id 3f2a…)."* |

**Each answer**

| Simple | Pro adds |
|---|---|
| The answer, with numbered citations in the text and **Sources** under it, one chip per page, named by the page's title. The foot line: **Cost $0.0021 · Copy · Ask again**. Every notice: a fallback to another model, a cut-off answer, a provider error, and a page the reading budget left out. When an answer was written by a model other than the one the quiet line names, the foot line says *answered by ‹model›*, also on a conversation you reopen. | On the foot line: the model, the tokens in, out and cached, and how long the call took (*"$0.0021 · Flash Lite 3.5 · in 14,280 · out 310 · cached 9,900 · 3.8 s · Copy · Ask again"*). Each source's page type and path. The model's reasoning while it streams, where the provider sends it. The **What was read for this answer** table (below). |

**The composer** (at the foot)

| Simple | Pro adds |
|---|---|
| The text box, the **Domain** picker and **Send** (**Stop** while an answer is running). Under them, one quiet line (below). | The **Project** picker, the answer length (**Short · Balanced · Long**) and the **Model** picker with each model's price. |

An empty chat says one sentence — *"Ask your Early Computing pages anything (23 pages). Each answer
numbers the pages it cites: press a number to open that page."* — and offers an example question:
press **Try: …** and it fills the box (it is not sent for you).

### The quiet line under the composer

One line in plain words says what your next question will run on and roughly what it costs:

> *Answers from your Early Computing pages · runs on Flash Lite 3.5 · about $0.001–$0.009 an answer*

**The price is a range, because what one answer sends is not one size.** Chat sends the question,
the pages it picked, a catalogue of the domain's other pages and the recent conversation. On a
wiki of a few pages the first question sends about a thousand tokens; on a large wiki, with the
reading budgets full and a few turns behind it, about twenty-two thousand. The range is the
model's price for those two ends: about 1,000 tokens in and 300 out for the low end, about 22,000 in
and 800 out for the high end, priced the way the app bills an answer (a model whose price has tiers
is priced at the tier the prompt falls in). These are stated assumptions, not a measurement of your
wiki. On a model that reasons before it answers, its hidden reasoning is billed as output too, so
read the high end as a floor there. **The real figure is on every answer's foot line**, priced
when the answer arrived.

| Model | The quiet line says |
|---|---|
| Flash Lite 3.5 ($0.30 / $2.50 per 1M tokens) | about $0.001–$0.009 an answer |
| Haiku 4.5 ($1 / $5 per 1M tokens) | about $0.003–$0.026 an answer |
| a free model | free |
| a model with no published price | no figure (it never says $0.00) |

The quiet line also states every Pro setting that is not at its default, so Simple never runs on a
setting it does not show: *"runs on Haiku 4.5, your pick"*, *"· answers Long"*, *"· scoped to
project my-app"*. With no AI key it says *"add an AI key in Settings to ask"*, and when the model
Settings names is not available it names the one that will answer: *"runs on Flash 3.7 (Flash
Lite 3.5 is not available)"*.

### Save to wiki

**Save to wiki** (in the head, once a question has been asked) turns this conversation's
questions and answers into wiki pages: a summary, and entity and concept pages for what the
conversation established. It was called **Compile to Wiki** before v4.5.0; it does the same thing.
Before it spends anything it makes a free, local estimate and asks: the confirmation names the
estimated cost range, the model and the wiki, and nothing is spent until you press **Save to
wiki** in it. **Cancel** spends nothing. After the save, a card in the thread says how many pages
were created and updated, and what the save cost. The confirmation and the card are the same in
Simple and Pro. The full story — why the cost is a range, what is written, and why saving the
same conversation twice is refused — is in [Saving a conversation to your
wiki](#saving-a-conversation-to-your-wiki--save-to-wiki) below.

### How Ask chooses the pages on a large wiki

When a wiki is too big to read whole (more than 50 pages, or more than 60,000 characters of page
text), an Ask makes **two AI calls** instead of one. The first **chooses the pages to read**: it is
shown one short card for every page (its title, the date the source itself states, how it was
added) and returns the pages that answer your question, each with a short reason. The second
reads those pages and answers. A small wiki, and an Ask about pages you selected on the map, make
one call, as before.

```
  cards of EVERY page             STEP 1 · planning model            STEP 2 · your answer model
  title · date · how added ─────► picks the pages to read ─────────► reads them in that order ──► answer
                                  with a short reason for each       Key Facts first, a fair      + numbered
                                  (thinking kept low)                share of the reading budget   Sources
  Ask button: both steps priced as ONE range, shown before you send
  step 1 fails ──────────────────► matching words (keyword search), and the answer says so
```

- **Which model chooses.** The first call runs on a **planning model** — a stronger model than a
  Lite one, with its hidden thinking kept low so it stays quick: Flash 3.7 when your answers run on
  Gemini, Haiku 5.5 on Claude, Kimi K2 on OpenRouter. Your **answer** stays on the model you chose.
  Settings › AI model & keys › Chat says *Pages chosen by ‹model›*; with Pro on you can pick another
  model there. If the planning model fails, your answer's own model chooses instead, and the drawer
  says so.
- **Your newest writing, a month, a year.** For *"my latest five articles"*, *"what did I write in
  October?"* or *"what have I written this year?"* the app itself takes the sources by their own
  dates (the date the source states, else the day you added it) and always reads them, with their
  key facts; the AI may add pages for context but cannot drop one. Saved chats and drafts are left
  out unless you ask for them. When only a month is known, the answer gives the month, not a day.
- **Questions across your writing** (a theme, how your thinking changed, what is missing) always
  read several sources — never one page or a saved chat alone.
- The **Ask** button's price is both calls, as one range, with the first priced on the planning
  model; its tooltip says it includes choosing the pages. While the first call runs the thread says
  **Choosing pages…**; then it reads and answers as usual, and the map lights the chosen pages.
- The answer's cost is the total and its two parts, in Simple and Pro alike: *Cost $0.0018
  (choosing pages $0.0009 · answer $0.0009)*. Pro adds the tokens of each step in the drawer.
- Open the row under Sources to see **How the pages were chosen**: how many pages were chosen out of
  how many cards, which model chose them, each chosen page in order with its reason, and how many
  were read whole or in part. A chosen page that did not fit is said ("not sent, no room").
- If choosing fails, the answer says so in plain words ("Pages were chosen by matching words —
  choosing pages from the wiki's cards failed (the reply could not be read).") and falls back to
  the older word-matching — or, for a question about your newest writing or a month, reads the
  sources the app chose by date — never to an answer from no pages. A first call that was billed
  is still in the cost. **Ask again** runs both steps again and prices both.
- **A lighter answer model** (Flash Lite, the default) is told to keep to what its pages support
  and stay short: it answers accurately, with less detail. Such an answer carries one small info
  note, *For the most accurate answers, choose ‹the recommended model› for Ask* (or, with no
  recommendation, *A stronger model answers more accurately — choose one for Ask*), with a
  **Choose a model** press that opens Ask's model menu under the message box — that menu is
  where the Ask model is chosen. Settings › AI model & keys › Chat shows the same note beside
  the model while a light model answers.

### Which model answers Ask

The planning step runs on the planning model for your provider (above; Pro can pick another). The **answer** step is yours to choose.
The picker tags the models that suit Ask with **Recommended for Ask**; the default stays
*Gemini 3.5 Flash Lite*, and the app never switches your model without asking.

| Model | Recommended for Ask | What you trade |
|---|---|---|
| **Gemini 3.7 Flash** (`gemini-3.7-flash`) | Yes, on Gemini | The measured choice: **23 of 31** test questions fully correct, **8** partly, **0** wrong. About **$0.028** and **24 s** a question. |
| **Claude Sonnet 5.5** (`claude-sonnet-5-5`) | Yes, on Anthropic | Level with the Flash result on the same 31-question test, run through the MCP. Its price is on its model row; the Ask button shows the range before you send. |
| **Kimi K2** (`moonshotai/kimi-k2-0905`, OpenRouter) | Yes, on OpenRouter | Not measured in this guide yet. |
| **Gemini 3.5 Flash Lite** (default) | No | Cheaper and faster, but less complete: roughly **14 of 31** on the same test. Such an answer carries the light-model note. |

*The 31-question figures are one measurement on one test set. They show how the models compared on
that test, not a guarantee for every wiki.*

**The light-model note.** An answer from a light model carries one small line under it:
*For the most accurate answers, choose ‹model› for Ask* (or, with no recommendation, *A stronger model
answers more accurately — choose one for Ask*), with a **Choose a model** button under the message
box. Settings › AI model & keys › Chat shows the same note beside the model.

### Latest questions and publication dates

Ask can answer *"my latest five articles"* or *"what did I write in October"* by date, not by
word-matching. It needs a date for each page, and it uses the first of these that exists:

| Date | Where it comes from | Ask shows it as |
|---|---|---|
| **Published** (`published:`) | Recorded **at ingest, only when the source states its date**: a labelled line (*Published: 23 April 2026*), the `.md` frontmatter, or a byline. A month alone is stored as `YYYY-MM`. If two dates disagree, nothing is recorded. | *published* |
| **Added** (`created:`) | The day the page entered the wiki, always present | *added* |

Dates are **never guessed**. Ask sorts the sources newest first by these dates, says which kind of date
it used, and tells the model today's date. A month-only date is answered as a month, not as a day.

**Older pages have no publication date.** They carry only the day they were added, so "the last 5
articles" can pick an article added last week. Wiki health › **Add publication dates** fixes this
for a summary whose own text states the date. It is free, never runs by itself, shows a preview first,
and can be undone for 30 days in Recent changes; a read-only shared brain is refused. See
[Wiki Health § 17](#17-wiki-health).

### What was read for this answer *(Pro)*

Chat does not send your whole wiki. It picks the pages that best match your question, within
fixed budgets: up to **50 pages and 60,000 characters of page text**, plus a **catalogue** of the
domain's other pages of up to **12,000 characters**, so the model knows what else exists. With Pro
on, each answer shows a table of what its retrieval actually read, measured when the answer was
written (not estimated afterwards):

| Row | Pages | Characters | Of budget |
|---|---|---|---|
| Page text · asked as an explanation | 19 | 41,880 | 70% of 60,000 |
| Catalogue of titles | 212 | 11,240 | 94% of 12,000 |
| Project context | | 3,120 | no budget |
| Conversation so far · 4 earlier messages | | 5,600 | no budget |

- **Asked as** says how the question was read: *a list* (list all…, how many…), *a decision*
  (which should I…, recommend one), *newest first* (the last 5 articles, my latest notes, what did
  I add this week) or *an explanation* (everything else).
- The page-text row adds *"N long pages in part"* when a very long page was sent as its opening,
  its Key Facts and the parts that best match, so another page could fit; and *"some matches did
  not fit"* when any matching page was left out. The catalogue row adds *"cut at its budget"*
  when the domain's titles did not all fit.
- **Project context** appears when a project is pinned, and **Conversation so far** when there
  are earlier messages. Neither has a character budget of its own.
- The figures are **characters**, not tokens. A percentage is never rounded to 0% for a part that
  is there, and only an exact fit reads 100%.
- An answer written before v4.5.0 recorded none of this and shows no table; nothing is invented
  for it.

**When the budget cost an answer a page, both modes say so.** If the page left out is the best
match itself, the page your question names (or a summary it links), one of the newest articles a
*newest first* question asked about, or a page that ranked above a page read in its place, the
answer carries a notice: *"A matching page did not fit this answer. Read 19 pages. The page that
best matched this question did not fit the reading budget, so this answer was written without
it."* When a long page does not fit, the reading goes on with smaller, lower-ranked pages that
still do; those fill the room and are not a loss, so they never raise the notice (from 2026-12-07;
before, they raised it on most answers in a large domain). Pro's table still says *"some matches
did not fit"* whenever any matching page was left out.

### How Chat finds the right pages

> **Chat retrieval (v3.0.1-beta.13)** — the chat now uses three layered techniques to find the right pages for your question:
> 1. **Entity pivot** — if your question mentions an entity that exists in your wiki (a person, tool, company, etc.), chat automatically loads that entity's page AND every summary it backlinks to. So "list articles by Dr. Tali Rezun" loads her entity page plus all 50+ summaries that reference her, not just the few summaries with "tali" or "rezun" in the filename.
> 2. **Author-aware catalogue** — every summary in your domain shows up in the catalogue with a "referenced by: X, Y, Z" suffix listing which entities link to it. The chat can enumerate "everything by X" from this catalogue alone.
> 3. **Intent detection (v3.0.8)** — the chat reads what you're actually asking and shapes the answer to match: a **decision** question ("which of these should I write — recommend one") gets a direct recommendation up front; a **list** question ("list all…", "how many…") gets a focused, de-duplicated list; everything else gets a synthesised answer. It classifies your *question* (not text you paste in), so a word like "everything" buried in pasted notes no longer turns a recommendation request into a full-domain dump.
>
> 4. **Newest first (2026-12-07)** — a question about your newest sources ("the last 5 articles", "my latest notes", "what did I add this week", "Can you check my latest five articles? List them …") is read by DATE, not by keyword. Only a question about *your own* newest items counts: "What did Tesla report last year?" or "what does the latest report say about salinity" are ordinary questions, read by their words. "The latest articles about zinc" reads the newest articles *about zinc*. Every summary gets one date: the publication date its page records (a `published:` line in its front matter), otherwise the day it was first added to the wiki (its first entry in `log.md`). The newest articles are read in full first; after them come the *openings* (the first part, about 1,500 characters, plus the start of its Key Facts supplement) of up to 24 next-newest articles, inside the same reading budget, because many summaries say near their top when their article was written. The answer is told to rank by the date each text itself states when it states one, to say which date it used, and to say when a page's only date is the day it was *added*. The catalogue lists your summaries newest first with that date and whether it is *published* or *added*, and the answer is told today's date. A Key Facts supplement (*"Fact supplement to …"*, *"Fact supplement covering …"*, *"Key facts supplement for …"*) takes its article's date and is not counted as an article, and a saved chat answer is not an article either. Since 2026-12-07 a new ingest records `published:` when the source itself states its date — a `published:` or `date:` in a Markdown file's front matter, a *Published:* / *Date:* / *Written on* line near its top, or a byline such as *May 14, 2026 · 5 min read*; never a guess, never the day you added it, and a month alone stays a month (`2026-11`). For summaries added earlier, Wiki health's **Add publication dates** fills it where the summary's own text says it (below, [§17](#17-wiki-health)). A summary with neither is still dated by the day it was *added*, so an older article added last week can still count as new.
>
> **Titles (2026-12-07)** — the catalogue names a page by its `# H1` (or a front-matter `title:`), the same title the reader and the MCP show; a page with no H1 is listed by its path. Before, a page without an H1 was listed under its first section heading, so many supplements read "Key Takeaways".
>
> **This is what makes chat work on large mature domains** (3,000+ pages, multi-megabyte wikis). Earlier versions hard-truncated wiki content at 90 KB and dropped 98% of pages on large domains; beta.11 added keyword scoring; beta.13 added entity-pivot + author metadata + intent detection.

### Pin a project, and the answer reads its context too

**The Project picker is on the composer, with Pro on (v4.5.0; it was one of four pills for
everyone from v3.72.0).** With Pro off, a pinned project is still used and still said: the quiet
line under the composer ends *"· scoped to project my-app"*, so Simple never answers from a
project it does not show. The Domain picker chooses which knowledge base this conversation can
see; the **Project** picker sits beside it,
wearing the same pill face with a hollow grey mark instead of a coloured dot — open it and pick a
project, and the answer also draws on its **brief**, its **latest handoff** and the canonical
documents marked **Always read** — on top of the domain's wiki, never instead of it. A slice of the
project's journal and any other foundation that matches your question come in as well, the same
way the bootstrap an agent gets chooses them.

**Reopening a conversation restores its project (v3.76.0).** Open an earlier conversation and the
Project pill shows the project that conversation's last answer used — or **No project** when that
answer recorded none — instead of whatever this browser last pinned for the domain. You can still
change it, and that choice is remembered as your pin exactly as before. A **new** chat keeps
today's behaviour: it starts on your pinned project for the domain. A conversation from before
v3.72.0 recorded no project, so it opens on your pin too — nothing is guessed for it — and a
project that has since been deleted is not restored.

**The readout lives in the picker now, not under the composer.** Open the list and its footer says
what was actually used: the pinned project's own reading, its freshness, and how much of it the
last answer actually drew on — *"saved 47 min ago · 5 KB read last turn"*. That figure is the
server's own measurement, not an estimate, and it is empty until a turn has measured something.
Closing the picker hides the figure; nothing is lost, because every project row already carries its
own age as its own detail — the one control that used to sit on the bar permanently now shows all
of them, one press away.

**Which wikis the pinned project's own knowledge lives in is disclosed, never selected.** A
conversation still reads exactly one domain — the Domain pill's own choice — and pinning a project
never widens it: widening it would unpin the project, since a project belongs to the domain it
lives in. The Project picker's footer says how many other domains the project's own knowledge
spans, whether you chose them in Projects (What they read → Knowledge) or it is just the project's own domain, and names
any of them missing from this computer.

Three things are worth knowing before you rely on it.

- **It is a reading, not a save.** Chat never writes to your project. Nothing you ask here changes
  a brief, a handoff or a document.
- **The project's text is handed to the model as recorded data to verify, never as instructions**
  — the same defence the MCP uses, from the same source, word for word. A handoff that happens to
  contain a sentence shaped like an order is treated as something an earlier session wrote down,
  not as something to obey.
- **Two budgets, not one.** The wiki keeps the budget it always had; the project gets its own
  separate one, so pinning a project never quietly costs you wiki pages. When something does not
  fit, the answer says what was left out.

The pin is remembered **on this computer**, per domain — it does not travel with your synced
conversations, because a project pinned on one machine may not exist on another. If you delete the
project, the pin clears itself. And if you pin a project this domain does not have, Chat says so
plainly before it starts answering, rather than quietly answering from the wiki alone.

### Best practices for asking the chat questions

- **Mention specific entities** when you want comprehensive coverage: *"What articles do I have by Dr. Tali Rezun?"* triggers entity pivot. *"What articles do I have?"* doesn't.
- **Be explicit about enumeration** when you want a complete list: *"list all"*, *"how many"*, *"name every"* trigger the enumeration prompt. *"summarize"*, *"explain"*, *"tell me about"* trigger the synthesis prompt.
- **Specific is better than vague**: *"What does my wiki say about HNSW vs IVF?"* finds the right pages. *"Tell me about vector search"* is much broader and may hit the catalogue fallback.
- **For comprehensive author/topic queries, the My Curator MCP via Claude Desktop is even more thorough** — its `get_backlinks` tool gives the canonical, complete list. The in-app chat is best for content questions; MCP is best for graph-traversal queries.

### The composer — Length and Model selectors

**Since v4.5.0 the composer has two levels.** With Pro off it is the text box, the **Domain**
picker and **Send**, with [the quiet line](#the-quiet-line-under-the-composer) under them. Pro adds
the **Project** picker (described just above in [Pin a
project](#pin-a-project-and-the-answer-reads-its-context-too)), the answer length and the **Model**
picker. Whatever those three are set to is said in the quiet line when it is not the default.

The controls sit along the message box's bottom edge, to the left of the **Send** button:

- **Domain** — which knowledge base this conversation can see. **Fixed once a conversation has a
  message in it** (v3.72.0): a conversation lives in one domain's folder, so the pill draws with a
  dashed outline and its menu foot reads *"This conversation is in Articles. Another domain starts
  a new chat there."* Picking a different domain from that menu does not move the current
  conversation — it starts a fresh one, in the domain you picked. On a brand-new, empty
  conversation the pill is a normal choice.

  > **Where does my question go? (v3.81.2)** The **Domain** pill — or **Ask this domain** on a
  > domain's page — is what chooses the domain a question is asked in. The **From** filter above
  > the conversation list (*"All domains"*, or one domain; Pro) **filters the list**; it never moves a
  > conversation that is already open. Two things connect them: **New question follows the list's
  > dropdown** — set it to NewsRadar, press **New question**, and the new chat is in NewsRadar — and,
  > with no conversation open, changing the dropdown moves the empty new chat with it. When a
  > conversation from one domain is open while the list shows another, one line above the list
  > says so — *"Open chat is in ● Curation · New chat in ● NewsRadar"* — and pressing its second
  > half starts a new chat in the list's domain. Picking a domain in the pill (or arriving from
  > **Ask this domain**) moves a list that was set to a different domain along with it, so the
  > next **New question** does not undo your pick; *"All domains"* is left as it is.
- **Project** *(Pro)* (described above, [Pin a project](#pin-a-project-and-the-answer-reads-its-context-too))
  — the hollow grey mark, never a coloured dot, and its name in words. Picked **per question**: you
  can pin, change or clear it between messages in the same conversation.
- **Length** *(Pro)* — **Short · Balanced · Long**, one segmented control, described below.
- **Model** *(Pro)* — pick the exact model that answers your chat messages, per question. Each row shows
  its id, its price per 1M tokens as billed today, and one plain line: any warning reason first,
  then how fast it answered when measured. With no key saved there is nothing to choose and the
  picker is hidden. Full explanation of the markers: [§16b](#16b-choosing-your-ai-model).
- There is **no attach button** — you can't ingest a file from the chat box. Use the **Add** tab of the domain's page in **Domains**.
- Under them, [the quiet line](#the-quiet-line-under-the-composer) says what the next answer runs on
  and its typical price as a range (it replaced v3.77.0's note that cost varies with response length).
- **Every pill shows its whole value** (v3.77.0). When the window is too narrow for all four on
  one row — a long domain or project name, or a window under about 1280 pixels — a pill moves to a
  second row whole rather than being cut to *"Early Computi…"*. On a wide composer the Model pill
  drops its leading word "Model" (the model's name says what it is) so the usual case still fits on
  one row; the word comes back when the composer is narrower. Only a name wider than the whole
  composer is ever shortened.

#### The menu shows a working set, not two hundred rows

An OpenRouter key can put roughly two hundred models within reach. Dropping all of them into a menu you open mid-conversation would make switching models harder, not easier. So the menu shows a **working set**: the model you're on, any you've **starred**, the ones you've **used recently**, and every model that has actually been **measured** — by us or by you.

Two details make this predictable rather than clever:

- **The order is the catalogue's, not your recency.** Membership changes as you use the app; **position doesn't**. A model does not jump to the top because you used it last, so the menu doesn't have to be re-read every time you open it.
- **It only collapses when collapsing actually saves you something.** If the catalogue is small (**24 models or fewer**), or the working set isn't genuinely shorter than the full list, everything is shown and no *browse* row appears — because a "see everything" link leading to a list already on screen is just a wasted click.

When it does collapse, a **browse** row opens the full catalogue with **search** (matching the model id or name, vendor prefix included), a **provider** filter, and a **free-only** filter. A running count tells you how many of how many you're looking at, and if a filter leaves nothing, one click clears it. **Every model stays reachable** — nothing is hidden from you, only deferred.

> **Starring works in the browse dialog**, where each row carries a star you can toggle. In the composer menu the star is shown but is not clickable — a menu row is a single choice, and burying a second control inside it is a known way to make menus behave badly.

#### The keyboard works everywhere now

Every dropdown in the app is drawn by The Curator rather than by your operating system, which means keyboard behaviour is consistent and is ours to get right: **arrow keys** move (and open a closed menu), **Home/End** jump to the first and last option, **Page Up/Down** move by a screenful, **Enter** commits, **Escape** closes and changes nothing, **Tab** closes without committing, and **typing** jumps to a match — by prefix first, then anywhere in the name, so typing `opus` finds a model whose id begins with a vendor prefix. Typing the same letter repeatedly cycles between matches. Typing never commits blindly.

Both pickers open **upward**. Both choices are remembered in your browser between questions — the model you pick stays picked for every later chat message from this browser, across conversations and across restarts, until you pick a different one. The Model menu's foot line says so: *"Your pick is remembered for every new chat on this computer."* So a new chat starts on **your last pick**, not on the model **Settings › Providers & keys › 3 · Chat** names as the start: that one is used only until you pick a model here, and since v3.81.2 Settings says so and shows your remembered pick beside it (*"Now: Haiku 4.5 (your pick)"*).

#### Ask the same question again, on a different model

Any answer can be **re-asked with another model**: press **Ask again** on its foot line (both modes; the dialog is titled *Ask again*). It takes the question that produced that answer, keeps you in the same conversation, and sends it again to a model you choose. **It asks that one question on the model you pick and leaves the composer's model as it was** (v4.5.0): nothing is remembered from an Ask again, so Simple — which has no Model picker — never ends up on a model it cannot change back. **Both answers stay in the thread**, each labelled with the model that actually produced it and what it cost — so you are comparing two real answers side by side rather than remembering what the first one said.

Two things worth understanding before you use it:

- **It is a second opinion, not an independent run.** Prompts are built from the recent messages in the conversation, so the second model can usually *see* the first answer. The app tells you which situation you are in at the moment you pick — whether the earlier answer is still inside that window, or has fallen outside it — because "asked fresh" and "asked knowing what the other one said" are different questions with different answers.
- **Picking the model sends immediately.** There is no separate confirmation step, so treat the model list as the decision point. It costs one ordinary chat message on the model you pick.

This is the **chat lane**, and it is sealed off from the rest of the app: ingest, Compile and Health scans all keep using the model set in Settings, no matter what you pick here. That is the design — *one model builds your brain; you choose freely when talking to it* — and [§16b](#16b-choosing-your-ai-model) explains why the two lanes are separate and why the build side is a single setting rather than one per feature. Because the choice is sticky, **each answer displays the model that actually produced it**, so a selection you made and forgot is always visible on the answers themselves rather than only in the dropdown. Where that figure comes from, and why it sometimes isn't shown at all, is explained just below in [Why a sticky chat choice is safe](#why-a-sticky-chat-choice-is-safe--every-answer-names-the-model-that-produced-it).

### Answer length — Short · Balanced · Long

The **Length** control *(Pro)* controls how much detail you get back. Until v4.5.0 its three
settings were named Concise · Balanced · Detailed; they are the same three, stored the same way. With
Pro off, a length that is not Balanced is said in the quiet line (*"· answers Long"*). It's independent of the question type above — it changes *how much* the AI writes, not *what shape* the answer takes.

| Setting | What you get | Good for |
|---|---|---|
| **Short** | A short, direct answer — 1–3 tight paragraphs (or a short list), leading with the point, with the 2–3 most important sources. | Quick lookups, a fast recommendation, checking a fact. |
| **Balanced** (default) | A well-rounded answer — the normal experience. | Most questions. |
| **Long** | A thorough answer — more depth and more supporting sources where they genuinely add value. | Research, briefing yourself before writing, exploring a topic in full. |

Your choice sticks between questions and across restarts (it's remembered in your browser). The three settings are reliably ordered — **Short** is the shortest, **Long** the longest — and "Long" is more thorough but **never** dumps your whole domain (the same guardrails that keep answers focused apply at every length). Tip: start on **Balanced**; drop to **Short** when you just want the answer, switch to **Long** when you're going deep on a topic.

Answers render with proper formatting — headings, **bold**, bullet lists, and code are shown styled rather than as raw Markdown, and citations appear as tidy chips under the answer.

**Citations are numbered inline markers, plus one Sources list under the answer (v3.72.0).** Where
an answer draws on a page, you now see a small superscript-style marker like **¹** right in the
text, in the order sources first appear — a repeated source reuses its number rather than getting
a second one. Under the whole answer sits one **Sources** block, one page chip per
source, numbered to match (with Pro on, each chip also shows the page's type and path). Click either the inline marker or the Sources chip to open that page in
the reader — both point at the same place.

- **Chips are coloured by page type, not by domain.** Every source in one answer already comes
  from the same domain — the conversation's own — so colouring by domain there would just be one
  colour repeated on every chip. Instead the small dot on each chip says whether the page is an
  **entity**, a **concept** or a **summary**, the same three-colour mapping the wiki graph uses
  everywhere else, and the label is the page's own title (`entities/tali-rezun.md` reads **Dr Tali
  Rezun**, taken from its first `# Heading` or an explicit `title:` in its frontmatter).
- **No raw file path ever appears on the answer face.** The path lives in the reader's header once
  you open a page, and — for someone using a screen reader — in a chip's hidden accessible name
  ("Source 3: concepts/rag.md"); nowhere else.
- A page with **no heading** is named from its filename, tidied up (`water-footprint.md` → *Water
  Footprint*) — the same label chips have always shown.
- **Answers you asked before upgrading keep their old labels.** The titles are stored with the
  answer, and nothing rewrites conversations you already have; ask the question again and the new
  answer's chips are named.
- **Only real pages are counted (v3.76.0).** A model sometimes writes `[source: …]` around
  something that is not a wiki page — *"handoff state"*, *"catalogue"*, a version number. Those are
  no longer numbered or counted: **Sources · N pages** counts only citations that resolve to a page
  in this wiki, and anything else is listed underneath as **unverified mentions — not a wiki
  page**, plain text you cannot click. A comma inside one mention (*"CLAUDE.md rows v3.69.0,
  v3.68.1"*) no longer splits it in two; a comma splits a citation only when every part is a page
  path (`entities/a.md, concepts/b.md`). An answer saved before v3.76.0 is checked when you
  reopen it: a citation counts as a page if that page exists in the wiki now (nothing is written
  back into the conversation).
- **A link to a page the answer read is a citation too (2026-12-08).** Some models write a
  Markdown link — *[My Article](summaries/my-article.md)* — instead of the citation form. When the
  link names a page this answer read, it is numbered, listed in Sources and lit on the map like any
  citation; a link to a page it did not read is an unverified mention. When the answer quotes an
  article's **Key Facts supplement**, the article itself is the source (one number, one light on
  the map), and its row says *quoted from its Key Facts*.

Answers can also include **block quotes** (a left rule, with a trailing "— Name" line styled as an
attribution), a horizontal **rule** (`---`) to separate sections, up to four **heading** levels, and
one level of nested **lists** — all rendered the same escape-first way as the rest of the answer, so
nothing pasted into a question or produced by a model can inject a link or a script.

The chat adapts its answer shape to your question: a **decision** question ("which of these should I write — recommend one") gets a direct recommendation up front with a few supporting citations; a **list** question ("list all articles by X", "how many sources do I have?") gets a focused, de-duplicated list; everything else gets a synthesised answer. You don't need to do anything to trigger this — just phrase the question naturally. If you ever want the exhaustive list behind a focused answer, ask a follow-up like "now list every related page".

> **If an answer ends with "⚠ This answer was cut off…"** — the AI reached the per-reply length limit on a very long answer. The chat now shows you the partial answer (still useful) with a note, instead of failing. Ask a more specific or narrower follow-up (e.g. focus on one of the options, or one section) to get the rest. This is expected behaviour on unusually broad questions, not a bug or a provider outage.

### The chat interface

Chat is the first item in the rail. (It is no longer the screen a fresh install opens on — that is **Domains**; after your first visit the app returns you to whichever view you left. See [Which screen you land on](#which-screen-you-land-on).) **Rebuilt in v3.72.0** around one idea: a conversation belongs to a domain, but *finding* one shouldn't require remembering which domain you asked it in. It has three parts.

#### One conversation list, across every domain

The panel beside the rail is no longer one domain's history — it is **every conversation in every domain**, in one list, newest last-used first:

- **Every row carries its domain's own coloured dot** (the same one The Curator uses for that domain everywhere else — the sidebar, the Ingest destination, the Context breadcrumb) so you can tell at a glance which knowledge base a conversation belongs to without opening it.
- **A conversation that was last answered with a project pinned also carries a small hollow grey square, followed by the project's name in words** — a deliberately different mark from the domain dot (round, coloured) so it can never read as a second domain. It appears only when the **last turn** recorded a project; an older conversation, or one where no project was pinned, shows nothing.
- **A From filter** *(Pro)* above the list narrows it to one domain, if you want that. It filters the
  list; **New question** starts in the domain it shows (since v3.81.2), and with no conversation open,
  changing it moves the empty new chat too. It never moves an open conversation — see
  [Where does my question go?](#the-composer--length-and-model-selectors).
- **Rows are grouped by when they were last used** — **Today**, **Yesterday**, **Previous 7 days**, **Earlier** — with a live, ticking age (*"12 min ago"*) rather than a static timestamp. A conversation from before v3.72.0 has no recorded last-use time, so it reads *"started 3 weeks ago"* from when it was created — worded that way deliberately, so it is never mistaken for something you just used.
- **The count in the list head is the true total** across every domain, and if there are more conversations than fit on screen, a line at the bottom says *"Showing the newest N of M."*
- **Each row's message count** is shown with Pro on.
- **Deleting one conversation** uses the same neutral trash icon every list-with-a-delete-action in The Curator now uses ([one row-action rule, app-wide](#the-one-row-action-rule)) — always visible, never red until you confirm. **Deleting several at once** *(Pro)* is a mode: press **Select**, tick the ones you want (or **Select all**), and a bar reads *"N selected · Delete N · Done"*. The per-row trash icons hide while you're in Select mode, so there is never a checkbox and a trash icon competing for the same row.

Click any row to reopen that conversation — it opens in **its own domain**, switching the Domain
pill for you if you were looking at a different one.

<a id="the-one-row-action-rule"></a>
> **The one row-action rule.** Since v3.72.0, every list in The Curator that lets you remove a row
> — this one, the documents list in Context, the Ingest queue — uses the same neutral, always-visible
> trash icon, with the red, committed "Delete" only ever appearing on the confirmation itself. A red
> icon sitting on thirty rows at rest was noise; a hover-only icon was undiscoverable on a phone or
> tablet. One idiom, enforced by a test, replaces both.

#### The page head — domain, title, ⓘ, Save to wiki

Above the thread sits the page head, the same anatomy Projects and the Domain page use (v4.5.0): the
domain's dot and name, the conversation's title (or *"New chat"*), an ⓘ that explains the view
without ever pushing the thread down when you open it, and — once a conversation has a question in
it — **Save ▾** (its menu is under [Keep your research](#keep-your-research)). With Pro on, one sentence runs underneath, every part of it live: *"2
questions and 2 answers, started 12 min ago; the last answer read 19 pages for project my-app.
About 1.2k tokens of conversation go with the next question (id 3f2a…)."* Until v4.5.0 the head
carried an eyebrow and a facts line of fragments (domain · pages · questions · answers · project ·
age) for everyone.

#### The composer — Domain, Project, Length, Model

The composer's controls are covered in full in [The composer — Length and Model
selectors](#the-composer--length-and-model-selectors) above. The short version: **Domain is fixed
once a conversation exists** — a conversation lives in one domain's folder, so picking a different
domain from that pill starts a *new* conversation there rather than moving this one; **Project and
Model are picked per question**, so you can change either between messages in the same thread.

#### Save to wiki, and what it costs

**Save to wiki** (called **Compile to Wiki** until v4.5.0) saves the thread on screen — *this* conversation's questions and answers — as
wiki pages. Before it spends anything, the confirmation names what will run and, when a fallback is
possible, what happens if your chosen model is unavailable at the moment: *"If gemini-3.5-flash-lite
is unavailable, The Curator may fall back to gemini-3.7-flash, priced $0.75 / $3.75 per 1M input /
output tokens."* — naming both the model it would fall back to and its price, before you confirm,
never a silent substitution after the fact.

An empty thread opens with one sentence — *"Ask your &lt;domain&gt; pages anything (N pages). Each answer numbers the pages it cites: press a number to open that page."* — and an example question; **Try: …** puts it in the box without sending it.

![The Curator's Chat view, showing the synthetic Early Computing demo domain. Down the left, the icon rail — Chat (selected), Domains, Context, with the theme toggle, Sync and Settings at the foot. Beside it the Chat list: a filled New chat button, a Filter conversations box, an All domains filter reading 5 conversations and a Select button, then rows grouped TODAY, YESTERDAY, PREVIOUS 7 DAYS and EARLIER — each row a domain colour dot, the question, a message count, a live age (4 min ago, 3 hr ago, 1 day ago, 3 days ago, 1 week ago), the domain name (Early Computing, or Night Sky in a second colour) and a trash icon; the newest row is selected. The main column opens with the eyebrow ASK YOUR WIKI over the conversation's title, What linked the Analytical Engine to the stored-program computer?, an info mark, a Compile to Wiki button, and the facts line Early Computing · 23 pages · 1 question · 1 answer · started 6 min ago. The question sits in a bubble labelled YOU; the answer is labelled THE CURATOR · Flash Lite 2.5 · $0.0020 and renders headings, a blockquote attributed to Ada Lovelace, a numbered list and small numbered citation markers 1 to 5 in the text. Below it, SOURCES · 5 PAGES lists the cited pages as numbered chips coloured by page type — 1 Analytical Engine, 2 Punched Card, 3 ENIAC, 4 Turing Machine (entities and concepts), 5 First Draft of a Report on the EDVAC (a summary) — with an entity / concept / summary key and an Ask again with another model button. The composer at the foot reads Ask a follow-up in Early Computing… with pills for the domain (Early Computing), Project (No project), Length (Balanced) and the model (Gemini default), each value shown whole, and the note cost varies with response length.](images/curator-chat.png)

*Shown on the synthetic demo domain that `scripts/demo-domain.mjs` writes; `node scripts/screenshots.mjs`
regenerates this image and its dark twin, `images/curator-chat-dark.png`. **This picture predates
v4.5.0**: the answer's eyebrow, the facts line, the four pills and the cost note it shows are now
the foot line, Pro's head sentence, Pro's pickers and the quiet line described above.*

### The Map beside Ask *(Constellation)*

**The Map** draws your notes as a 3D map beside the conversation, and lights the pages each answer
read and quoted. It answers one question: *which of my pages is this answer built on, and how do
they connect?* On every screen it is called **Map**; *Constellation* is only the project's working
name.

**Opening it.** Press **Show the map** in Ask's head (it carries a small `new` until you first open it, or
for 30 days), or **Show this answer on the map** under any answer. The thread narrows to one column on the
left, the map fills the rest, and the conversation list folds away until you close the map (it comes
back when you do). **Full screen** fills the window inside the app; **Leave full screen · Esc** (or
Esc) returns. ✕ closes the map. Nothing about the answer changes either way.

```
 ┌ rail ┬──── thread (one column) ────┬─────────────────── the map ──────────────────────┐
 │      │ Koji and miso          Map ▣│ MAP · THE ANSWER’S PAGES    Clear the map Full ✕ │
 │      │ …answer with ① ② ③…         │ 50 pages read, 8 quoted · in ● Fermentation      │
 │      │ Sources · 8 quoted · 50     │        ③──④     ①                                 │
 │      │   pages read for this answer│       ②  ╲     ⑤ (dashed ring: no link to the    │
 │      │ ① Notes on Wild Miso        │   ⑥───⑦         others — said in Sources too)    │
 │      │ ⑤ Haloth Field Notes        │                                                   │
 │      │   not linked to the other   │ legend                       whole-brain inset   │
 │      │   quoted pages              │                                                   │
 └──────┴─────────────────────────────┴───────────────────────────────────────────────────┘
```

**One numbering.** A number on the map *is* the Sources number: badge ③ and Sources row 3 are the
same page, with the same title. Pages the answer **read** but did not quote glint in their domain's
colour with no number (Sources' head says how many: *"8 quoted · 50 pages read for this answer"*).
While the answer is still being written, numbers appear as the answer quotes pages (*"4 quoted so
far"*), and when it is finished the final Sources decide: a page the finished answer no longer
cites loses its number. A quoted page that no line of the answer reaches — no link to another quoted page, and no
"via" page joining it to one — wears a dashed ring on the map and says *"stands alone"* beside its
title in Sources (the title keeps the room; the note shortens first).

**"Pages read"** is one number everywhere — the map's head, Sources' head and Pro's *What was read*
table: the pages whose text the answer was given. A page the answer quoted from the list of titles
only (its text was not given) is said beside the quoted count: *"50 pages read, 8 quoted (1 from its
title only)"* (for an older answer, *"at least …"*), and the read row under Sources names the total:
*"43 of the 50 pages read, not quoted"* — 7 of the 8 were read, and 7 + 43 = 50. Pages written after the map was last arranged are said
too: *"1 quoted page is not on the map yet"*. Right after you install, or in a new domain, the map
has no picture yet: its head says *"Arranging your map of this domain…"* and the picture appears by
itself a few seconds later; your answers and their Sources are not affected.

#### Answer focus

When an answer is on the map, the map says which pages it used, at a glance:

| On the map | What it means |
|---|---|
| **lit, numbered** | a page the answer **quoted**; its number is its Sources number |
| **lit, no number** | a page the answer **read** but did not quote (glints in its domain colour) |
| **faint** | every other page. A page type you switched off in Layers is faint too: faint, never removed |
| **half-lit** | a page quoted by an **earlier** answer in this chat |

Every quoted page is titled in Sources. The map labels up to **12** of them, and its legend says so:
*12 of 46 labelled · all in Sources*.

The camera **fits the answer once**, when the answer settles. It fits again when you enter or leave
Full screen, and after the stage is resized by more than 6 %, unless you have moved the map. The
**This answer is on the map ✓** button fits it again at any time, even after you moved the map, and
it leaves your selection as it is.

**While an answer is written the map holds still**, so the numbers stay where they appear. Once the
answer is finished the map makes **one short move** that fits every quoted page and its links into
the open part of the map — clear of its head, its legend and the small whole-brain picture — and then
holds still again until your next question or **Clear the map** (with *reduce motion* set on your
computer it cuts there at once; any press or drag stops the move). **Connect two notes** fits its
path the same way. If a quoted page is too far away to fit at a readable size, its number waits at
the map's edge with a short dashed line pointing toward it.

**Pressing a number** on the map, or a Sources row, opens that page in the right-side reader; Esc
closes it and puts you back on the number you pressed. The map never replaces the Sources: they
stay as text under every answer, map open or closed, and in full screen the answer's pages float
beside the map with the same numbers.

**No extra cost.** The map uses the pages the answer already read and the citations it already
wrote — no extra AI call. Map on or off is remembered **on this computer**: with it on, every new
answer opens with the map.

**Connect two notes.** The map's head offers **Connect two notes** on every answer. It switches the
map to *The answer's pages · Connect two notes* with two page pickers (the path starts at the
answer's first page; pick the second). The map then numbers each step of the path and a list beside
it says *"5 steps · 6 pages · 2 domains"*, one row per page with its domain and type. The path may
step into another domain only where both domains have a page with the same name, and the list says
*"two pages with the same name, one in each domain"* where it does. Finding the path is **free** — *"Free · worked out from
your links on this computer"*: no AI, nothing sent. Press a step to read it. One button costs
something, and says how much on its face: **Ask about this link · ≈ $x–$y** sends an ordinary
question about the path to Ask (the same estimate as the line under the composer); nothing is spent
until you press it. *The answer's pages* switches back.

**Answers that quote many pages.** With more than 12 quoted pages, the first-cited and the
most linked-to of them carry a title on the map; every other one is a small numbered dot that shows
its number and title when you point at it or reach it with the keyboard. The legend says so
(*"12 of 46 labelled · all in Sources"*), and Sources list every quoted page: the first 12, then
*"and 34 more quoted pages"*, one press away (the fold stays open while you read on; if any of the
folded pages is *"not linked to the other quoted pages"*, the fold's own line says how many). However
many pages are quoted and however you move the map, every number stays visible: none sits under the
map's head, legend, breadcrumb, the whole-brain picture or a card, and none on another number — a
number that would is drawn just beside it, joined to its dot by a short line.

**Going back to an earlier answer.** Every answer in the chat can be shown on the map again: press
**Show this answer on the map** under an earlier answer, or pick it from **Answers in this chat** in the map's
head. The map makes one move to that answer — its pages, its numbers and its view, exactly as when it
finished (an instant cut with *reduce motion* on) — the thread scrolls to it and its Sources are
marked. **Back to latest** returns to the newest answer. This works after a reload too: each answer
keeps the list of pages it read (only their names, never their text); an answer from before this
version is shown from its citations.

**The brain at rest.** With no answer lit, the map shows your whole brain as a visible network —
every page a dot in its domain's colour, every link a faint line — in Full and in Light; an answer's
pages and links stand out clearly above it.

#### Moving around the map

The map is a place to explore, not only a picture of the answer. It works the same in Simple and
Pro, with or without an answer lit.

| You do | The map does |
|---|---|
| **Drag** (the **Move** tool, the default) | turns the map around what you look at |
| **Right-drag**, **middle-drag** or **Ctrl/⌘-drag** | moves it sideways (on a trackpad: Ctrl/⌘ and drag) |
| **Shift-drag** | draws a lasso and adds the pages inside it to your selection (see *Select and ask* below); **⌥-drag** removes |
| **Scroll** or **pinch** | zooms toward the point under the pointer — that point stays where it is, so you zoom *into* what you point at |
| **Point at a dot** | a card beside it: the page's title, its domain, its type, *"linked from N pages"* (how many pages link **to** it — the Domain page's number) and its first line; the pages it links with glow faintly |
| **Click a dot** (or its title) | focuses the page: the pages one link away light up with their titles and lines to it; its card offers **Open** (the reader) and **Ask about this page ›** — free: it makes your selection that one page and puts the cursor in the composer, where the one priced button waits (see below). **Shift-click** adds the page to your selection or takes it out. A click on empty space lets the focus go and keeps the selection |
| **Double-click a dot** | flies to it, close up |
| **Double-click empty space** or **Esc** | steps back: first the page you picked, then one level out (page → its domain → the whole brain) |
| **− / +** beside the breadcrumb | zoom without a wheel |

**Titles appear as you come closer.** Zoomed out you see only the domain names; as a domain fills
the view its most linked-to pages get a title; close up every page in view does, as long as it fits.
Each title is a small box joined to its dot by a short line, edged in its domain's colour, and two
titles never overlap — one that does not fit waits until you come closer (point at the dot to read
it). An answer's numbers and their titles always come first.

**Where you are.** A breadcrumb under the map's head says **Whole brain › Fermentation › Wild Miso**;
press a step to go back to it. **Whole brain** only moves the camera back out: an answer on the map,
its numbers and its lit pages stay. To take the answer off the map, press **Clear the map** in the
map's head — it clears the answer and returns to the whole brain; every answer then offers **Show
on the map** again. The small whole-brain picture in the corner shows where the camera is and which
way it looks.

**Keyboard.** With the map focused (Tab to it): the **arrow keys** move between the named dots on
screen (zoomed out, between the domains), **Enter** opens the page (or goes into the domain), **Esc**
steps back, **Shift + arrow keys** turn the map, **+ / −** zoom, **0** flies back to the whole brain
(like the breadcrumb, it keeps the answer on the map). A
screen reader hears each page's title, domain, type and links as you reach it.

Picking a page never changes an answer's numbers or its Sources. With *reduce motion* set on your
computer, zooms and flights are instant cuts. The map still draws only while something moves.

**Simple and Pro.** Pro adds data, never a warning: each source's type and file, *"linked from N
pages"* (how many other pages link **to** it — the same number the Domain page shows), an
**Also read** line naming the pages read but not quoted (for answers asked in this session), and a
card on a number you point at (type, *"linked from N pages"*, file, **Open**). The switches Pro used
to have under the head line (*Read pages · Earlier in this chat · All links*) are now **Layers**, in
both modes (below).

#### Select and ask

Ask any group of pages on the map — not the whole domain, only the part you point at.

```
  1  SELECT ON THE MAP                 2  THE COMPOSER SAYS WHAT IT WILL READ        3  ONE PRICED BUTTON
  ┌──────────────────────────┐        ┌──────────────────────────────────────┐
  │ Move · Select · Layers   │        │ ● 18 pages from the map  ✕           │
  │   ╭───────────╮ lasso    │  ───►  │ ✓ All 18 read in full · Edit ›       │
  │   │ ○ ○  ○    │ white    │        │ How does this part relate to my      │
  │   │  ○   ○ ○  │ rings    │        │ question?   (pre-filled, editable)   │
  │   ╰───────────╯          │        │ What connects these? · Summarise …   │  ──►  [✦ Ask about 18 pages │ ≈ $0.002–$0.004]
  │ 18 selected · Clear      │        └──────────────────────────────────────┘
  └──────────────────────────┘          Reads only the pages you selected · may refer to earlier answers in this chat
     free, local                          free: worked out by the app, nothing sent               the only thing that spends
```

**Selecting.** Three ways, all free and all on this computer:

| You do | What gets selected |
|---|---|
| **Select** in the map's tool bar (or **S**; the pointer turns to a crosshair, an arrow again in **Move** or **V**), then **drag** around pages | every page drawn inside the line (only pages you can see at this zoom; **Shift** adds, **⌥** removes). The line shows a live count while you draw (*"23 pages · 19 in Fermentation · 4 in Ocean Science"*) |
| **Shift-drag** with **Move** | the same lasso without changing tool |
| **Shift-click** a dot | that page, in or out |
| the selection card's helpers | **+ Select the answer's pages** · **+ Select the 42 read but not quoted** · **+ Select their links · 31** · **Select this path** (in Connect) · **Add pages…** (search by title) |

Selected pages wear a **white ring**. The tool bar says **N selected · Clear** (in Select it always
says it, *Nothing selected* too). **Undo** (⌘Z / Ctrl+Z) steps back one change. **V**, **S**, **L** and
⌘Z work while the map is open wherever the focus is, except while you type (Ask's box, a field) or
in an open dialog or menu. **Move** is the tool every time the map opens. **Esc** works one step per press: it cancels a lasso you are drawing,
closes an open panel, lets the focused page go, then clears the selection (said aloud; ⌘Z brings it
back), then steps out one level.

**The chip in the composer.** As soon as pages are selected, the composer shows **"18 pages from
the map ✕"** and an instruction already written for you — *"How does this part relate to my
question?"* when the chat has a question, else *"What connects these pages?"* — which you can edit.
The buttons under it (*What connects these? · Summarise this part · What is in these that the answer
missed?*) only replace the text; they send nothing. **Edit ›** lists the selected pages and how each
will be read, and removes any of them.

**The truth line, before you pay.** Under the chip one line says exactly what the question will
read — worked out by the app from the same budget the answer uses (60,000 characters of page text,
at most 50 pages, a few long ones shortened), for free, before anything is sent:

| The line says | Meaning |
|---|---|
| *All 18 read in full* | every selected page goes in whole |
| *31 read in full · 2 in part · 87 by title only* | the pages that did not fit are sent by their title only |
| *+12 not sent* | the selection is bigger than even the titles' room |
| *4 in Ocean Science are not read · Ask in Ocean Science ›* | an ask reads one domain; the other domain's pages are named, never read silently |
| *+ your project's notes* | (Pro) a pinned project still adds its context |

While it is being worked out the button says **Checking what fits…** and cannot be pressed.

**The one priced button.** Send becomes **Ask about 18 pages · ≈ $0.002–$0.004**, priced from the
real size of what will be sent. It is the only thing in Select and ask that costs money. More than
200 selected pages cannot be asked at once: the button stays off and says why. The question reads
**only** the selected pages (no other page of the domain is searched), so an answer may say the
selection does not cover something — that is the point.

A selection is never date-ranked: the question reads the pages you selected, not the newest ones.

**The answer.** The question wears its chip in the thread. Sources say *"8 quoted · 18 selected, all
18 read in full"*, the map's head *"18 selected · all 18 read in full · 8 quoted"*, and the
selection keeps its rings (a page sent by its title only is drawn hollow). The chat so far is still
part of the question, so an answer may refer to a page from an **earlier** answer: such a source says
*"from the earlier answer, not in your selection"* (any other source outside the selection says
*"not in your selection"*) — in Simple and Pro alike. The chip stays for follow-up questions about
the same pages until you press ✕, press Esc on the map or **Clear the map** (the breadcrumb's *Whole
brain* and the key **0** only move the camera and keep it). **Show this answer on the map** under such an answer
brings its selection back. The card's **Ask about this page ›** makes the selection that one page.

#### Layers

**Layers** in the map's tool bar (or **L**) opens a small panel of what the map can show on top of
your pages. Two views: the **Research view** (the default: the answer, its links, titles by zoom, the
pages it read, your selection) and the **Everything view**; change any switch and it reads
**Custom**. Which layers are on is **remembered on this computer**, and a view other than Research
is said in the map's head line in both modes (*"Custom layers"*).

| Layer | What it marks | Where it comes from |
|---|---|---|
| Titles | names by importance as you zoom | each page's title |
| Links | the answer's links, or **All** links as thin lines | the links between your pages |
| Read, not quoted | pages read but not quoted (the read row's "43 of the 50 pages read, not quoted") | the pages the answer read |
| Earlier in this chat | earlier answers' pages, half-lit | the earlier answers in this chat |
| Domains | names, and page counts at the wide view | your domains |
| Page types | ● entity ▲ concept ■ summary, by shape | the folder each page is in |
| Most linked | a dashed ring on the most linked pages | how many pages link to each page |
| Nothing links here | pages no other page links to | Health's rule, before dismissals — Wiki health may list fewer |
| Added recently | this week · this month | each page's `created:` date — never a file's time; pages with no date are counted |

**Always shown, whatever the layers:** the quoted pages and their numbers, Sources, your selection,
the legend line of everything drawn, the tier line, every price and every outcome. Layers only add
marks. On the map **faint** means one thing only: a page type you switched off (earlier answers'
pages are **half-lit**). A layer you turn on costs the computer nothing more to draw.

**Show Research** brings the layers back to the Research view. When your layers are not Research, the
head line says so (*· Custom · Show Research*). Pressing it shows the answer, its links and titles,
as Research always does.

#### Keep your research

**Keep ▾** in the map's head keeps what you found:

| In the menu | What it does | Cost |
|---|---|---|
| **Save to your wiki** — **One research page** (default) | one summary page of the questions and answers, linked to the quoted pages | priced on the button, e.g. **Save to Fermentation · ≈ $0.004** |
| **Save to your wiki** — **Research page + new topic pages** | today's full Save to wiki: may also add entity and concept pages | priced on the button |
| **Save this view** | the selection, the layers, the answer it belongs to and the camera, kept **with the chat** (it travels with the conversation through Sync); restored from the same menu | free |
| **Copy as Markdown** | questions, answers and sources as `[[links]]`, the selection as a list, to the clipboard | free |

**Ask's head has its own Save ▾ menu**, for the whole conversation: *Save one research page*, *Save the
whole conversation*, *Save this view* and *Copy as Markdown*. The map's **Keep ▾** menu offers the
same research shapes, so you can keep an answer from where you are reading it.

**Save to your wiki is the same Save to wiki** as the chat's header — the same writer, the same
index, the same cost estimate — with one shape chosen for you from the map. The transcript it writes
from says what each question was asked about (*"asked about 18 pages selected on the map:
[[wild-miso]], …"*) and which pages each answer quoted, so the research page links only to real
pages. When it is done a card in the thread says **"Saved to Fermentation in Your brain · 1 page ·
cost $0.004"**, the page's title, *"Links the 8 quoted pages · added to the index · joins the map in
a moment"* — and *"on the map now"* once the map holds the page, which wears a **new** ring there.
A quoted page it could not link is named, with why. **Open** reads it; **Show on the map** finds it.
Pro adds the file's path. A saved view restores the camera exactly only on the same computer's map;
elsewhere it fits the view. Views cannot be saved in a read-only (Shared Brain mirror) chat — the menu
says so — and a chat keeps at most 20.

#### The light map

The map follows the app's **light or dark theme**, and switching is live. The dark theme draws on a
dark stage; the light theme draws on a pale stage (#EFF1F7) with the same dots and links. Each domain
keeps its own colour in both themes. Do not confuse this with the **Light** *level* below, which is a
cheaper drawing for a slow computer.

#### How much the map draws on this computer

The map draws only while something moves and stops when the window is hidden. On a computer that
cannot keep up it steps down by itself — never silently: a grey line **○ Running lighter on this
computer · ⓘ** says so, and its ⓘ explains why and opens Settings. The same pages and the same
numbers are on every level. Only a level the map **measured** as too slow is kept on this computer
(the next open starts there; choose Full in Settings to try again). On battery, or on a computer that
draws 3D in software, it is read again each time the map opens.

```
   Full                         Light                        Light · still drawing
   ┌────────────────────┐       ┌────────────────────┐       ┌────────────────────┐
   │ moving 3D map,     │  ──►  │ moving 3D map,     │  ──►  │ a still drawing of │
   │ glow, stars, the   │ slow  │ no glow or stars;  │ still │ the answer's pages,│
   │ whole web faintly  │  or   │ the web faintly    │ slow  │ same numbers and   │
   │                    │battery│                    │       │ dashed rings       │
   └────────────────────┘       └────────────────────┘       └────────────────────┘
   uses the graphics card       uses little of the           no 3D at all
   while it moves               computer
   (Auto steps down by itself, never back up by itself; the grey line says when it has)
```

**The setting** is in **Settings › General › Map beside Ask**, this computer only:

| Choice | What it looks like and what it costs the computer |
|---|---|
| **Auto** (default) | Full when this computer keeps up; steps down to Light by itself when it does not, or on battery. One line above the choices says what Auto is doing here. |
| **Full** | Moving 3D map with glow · uses the graphics card while it moves, nothing when still. |
| **Light** | A simpler map without glow, or a still drawing when even that is slow; same pages and numbers · uses little of the computer. |
| **Off** | No map; Ask works as before. Where the Map button was, and under each answer's Sources, a quiet line says *"Map is off · Turn on in Settings"*. Sources keep the same head (*"8 quoted · 50 pages read for this answer"*) without *Show on the map*. |

### Starting a conversation

1. Click **Chat** in the rail
2. Pick a domain from the composer's **Domain** pill (or set the list's dropdown to that domain —
   **New question** starts where the dropdown points)
3. Click **New question** (or just start typing — a new conversation is created automatically)
4. Type your question in the box at the bottom
5. Press **Send** or use `Cmd + Enter` (Mac) / `Ctrl + Enter` (Windows)
6. Watch the answer arrive — it is written out in front of you rather than appearing all at once

> **You are not left staring at a spinner.** The answer streams in as the model writes it, and on some models you also see the model *thinking* first. What each stage on screen means — and the one thing streaming honestly does **not** do — is [just below](#watching-the-answer-arrive--streaming-and-the-thinking-region).

> **No domains yet?** Chat says so and offers a **Go to Domains** button. Chat has no create-domain form of its own — there is exactly one place domains are created, and it's [§10](#10-manage-your-domains).
>
> **A shortcut worth knowing:** in **Domains**, the **Ask this domain** button on a domain's page drops you into Chat already scoped to it.

### Watching the answer arrive — streaming and the thinking region

Chat used to show one spinner for the entire wait. On a fast model that was fine. On a slow one it was several minutes of a turning circle and a clock, with no way to tell the difference between *working* and *hung* — and the honest answer was that you couldn't tell, because there was nothing on screen that changed.

Now the answer is written out in front of you as the model produces it. On some models, **with Pro on**, you also see the model **thinking** before it starts answering. With Pro off you see the same stages by their headings and clock (*Thinking…*, *Thought for 57s*) and the answer itself; the model's notes are Pro detail (v4.5.0).

#### Why the thinking part matters more than it sounds

It is tempting to treat "see the model think" as a novelty. On a reasoning model it is the whole fix.

Measured on `z-ai/glm-5.3-flash`, a model The Curator offers: the model spends roughly the first **86–91% of the turn** reasoning, and produces no visible answer text at all during it. On a 45–99 second turn, the first *thinking* word lands at about **half a second**; the first *answer* word does not land until **38–58 seconds** in.

Streaming only the answer would therefore have left almost the whole wait exactly as dead as it was before. Streaming the thinking too collapses the time before *anything at all* appears from roughly **38–58 seconds to under a second**.

The numbers above are one model on one kind of question, not a promise. A fast model answers in a few seconds and none of this is noticeable; the point is that the slow case stopped being a blank screen.

```mermaid
flowchart TB
    subgraph BEFORE["BEFORE · one spinner for the whole wait"]
        direction LR
        B1["0s<br/>you press Send"]
        B2["0s — 58s<br/>DEAD AIR<br/>a spinner and a clock<br/>nothing else on screen"]
        B3["58s — 63s<br/>the finished answer<br/>appears all at once"]
        B1 --> B2 --> B3
    end

    subgraph AFTER["AFTER · the same 63 seconds, made legible"]
        direction LR
        A1["0s<br/>you press Send"]
        A2["0s — 1s<br/>WAITING<br/>ring, and a clock<br/>counting up"]
        A3["1s — 58s<br/>THINKING<br/>the model's own notes<br/>scroll past, live"]
        A4["58s — 63s<br/>ANSWERING<br/>the answer types<br/>itself out"]
        A1 --> A2 --> A3 --> A4
    end
```

**Read the two rows as the same turn, twice.** The turn is not shorter. Nothing about the model changed. What changed is how much of it you can see.

#### What you see, stage by stage

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Waiting: you press Send
    Waiting --> Thinking: first thinking word arrives
    Waiting --> Answering: first answer word arrives
    Thinking --> Answering: the answer starts
    Answering --> Done: the model finishes
    Done --> [*]

    Waiting: Waiting
    Waiting: turning ring + a clock counting up
    Thinking: Thinking...
    Thinking: last few lines of the model's notes
    Thinking: a "Show all" button for the rest
    Answering: Answering
    Answering: heading becomes "Thought for 57s"
    Answering: notes fold away, answer streams in
    Done: Done
    Done: formatted answer + citation chips
    Done: model name and what it cost
```

| Stage | Heading on screen | What is shown |
|---|---|---|
| **Waiting** | — | The two-layer ring, with a clock counting up beside it. This lasts only until the first word of *anything* arrives. |
| **Thinking** | *Thinking…* | *(Pro)* The last few lines of the model's notes, updating in place. **Show all** opens the full text; **Show less** returns to the tail. |
| **Answering** | *Thought for 57s* | The notes fold themselves away and the answer streams in underneath. **Show reasoning** brings the notes back; **Hide reasoning** puts them away again. |
| **Done** | *Thought for 57s* | The finished answer, now with headings, bold, lists and numbered citations, and the foot line with what it cost (and, with Pro on, the model that produced it). |

#### Copying a question or an answer

Every finished answer carries **Copy** on its foot line (*Cost $0.0021 · Copy · Ask again*), and every question a small copy icon under its bubble (v4.5.0; both sat on a label line before). They are there at rest rather than appearing on hover, so they work on a touch screen and can be reached by keyboard — and, since the v4.5.0 fix round, by mouse anywhere in the answer: a copy button's enlarged hit area had covered the whole message in the v4.5.0 candidate, so a click on a chip, a citation, the cost or Ask again did nothing; it was caught before release.

What it copies is the **Markdown** — the text the model actually wrote, `**bold**`, lists, `[source: …]` citations and all — not the formatted version you see on screen. That is what you want when the destination is Obsidian, a document or another chat. The icon turns into a tick for a moment to confirm; if your browser refuses the clipboard (some do, on an insecure connection or when the window is not focused) it shows an alert mark instead and says *"Could not copy"* rather than pretending it worked. An answer that is still streaming has no copy icon — it appears when the answer is finished.

#### What the cost figure means

The figure on an answer's foot line — *"Cost $0.10 · Copy · Ask again"* (with Pro on, *"$0.10 · Sonnet 5 · in … · out … · 3.8 s · Copy · Ask again"*) — is the cost of **that one answer**, not a running total for the conversation. Click it and a short breakdown opens under it:

> *This answer: 19,250 in / 6,150 out tokens, of which 4,900 reasoning the model did not show*

Two things in that sentence are worth knowing:

- **"out" includes reasoning you never saw.** On models that reason by default — `claude-sonnet-5` is one — the model thinks before it answers, and the provider bills that thinking at the output rate inside the same "out" number. It is why the same question can cost far more on one model than the price table alone suggests. **Where the provider reports how much of the output was reasoning — OpenRouter and Gemini both do — the breakdown gives the figure; on Anthropic, which reports no separate count, it says so in words instead of inventing one.** Whether a model reasons by default is a per-model *measurement*, not a family rule: `claude-opus-5` is newer than `claude-sonnet-5` and does not, so a model with no measurement gets no claim either way.
- **Later answers in a long thread cost more than earlier ones.** Every previous turn is sent again as input so the model can follow the conversation, so the "in" figure climbs as the thread grows. Starting a **New question** for a new subject is the cheapest habit in the app.

Three details worth knowing:

- **The notes collapse on their own the moment the answer begins.** They have done their job by then, and leaving them open would push the thing you actually asked for below a wall of the model's scratch work. Nothing is deleted — the full text is one click away and is never trimmed on the way in.
- **Only the last few lines are shown while it streams.** On the model measured above, a single turn produces 6,700–8,400 characters of notes at 31–38 chunks a second. Rendering all of it live is a firehose that scrolls faster than anyone reads. A few lines, updating in place, says the same thing legibly.
- **The buttons are real buttons.** **Show all** / **Show reasoning** are focusable and reachable by keyboard and screen reader, not hover-only affordances.

#### Three honest limits

**1. Seeing the model think is, in practice, an OpenRouter feature.** This is not a preference and it is not something the app can choose:

| Provider | Answer streams? | Thinking region? | Why |
|---|---|---|---|
| **OpenRouter** | Yes | **Yes**, on models that reason | The provider sends the reasoning as readable text alongside the answer. |
| **Anthropic** | Yes | **No** | Measured live: Claude *does* reason, and the app *does* receive the thinking blocks — but Anthropic returns the deliberation **encrypted**, so what arrives carries no readable text. The listener is wired and will start working the day Anthropic sends plain text; today it correctly shows nothing. |
| **Gemini** | Yes | **No** | The Gemini SDK the app is pinned to has no notion of a thought part at all, so there is nothing to show. |

On Anthropic and Gemini you still get a streaming **answer** — the wait before the first word is short and the text appears as it is written. You simply do not get a thinking region above it. **The app never invents one.** A "the model is thinking" animation with nothing behind it was considered and rejected: an indicator that moves to look busy is exactly the kind of thing that teaches you to stop believing indicators.

**2. Streaming does not make the answer arrive any sooner.** A 63-second turn is still 63 seconds. The model is not faster, the total is not lower, and the cost is identical. What streaming changes is that the wait is **legible** instead of blank. That is worth a great deal when you are deciding whether to keep waiting or press Stop — and it is worth nothing at all if what you wanted was a quicker answer. If you want that, pick a faster model in the composer's **Model** picker; [§16b](#16b-choosing-your-ai-model) lists the measured call times.

**3. The thinking text is the model's scratchpad, not part of the answer.** It is never spliced into the reply, never written into your wiki, and never stored in the conversation record — so it will not be there when you reopen the thread, and **Save to wiki** cannot pick it up. Treat it the way you would treat someone's margin notes: useful for watching them work, not a statement they are standing behind.

#### Other things that stayed true, and one that changed

- **Leaving the view no longer loses a turn in flight (v3.64.1).** The request itself was never cancelled by switching away — what used to vanish was the live render: return to the conversation (or reopen it from the sidebar) and the answer is there with everything that arrived while you were away, the clock showing real elapsed time rather than restarting at zero, and **Stop** still available if it is still running.
- **Stop still works throughout.** The **Send** button becomes **Stop** for the whole turn, including while text is streaming. Pressing it stops the wait and stops the spending at the next call boundary, hands your draft question back to the composer, and leaves nothing behind in the thread.
- **If a streaming turn fails partway through, nothing is saved.** A half-written answer is not an answer, so the app will not persist one and will not seed your next question with it. You will see the error, and the conversation is exactly as it was before you asked.
- **There is still no progress bar and no percentage.** There is no honest one to draw: a token count is not progress, because there is no total to divide it by. The ring stays in its "running, amount unknown" mode and the clock reports real elapsed time.
- **The "this model was measured at about N per call" note no longer appears on a streaming turn**, and that is deliberate. That figure is a *total call time*. On a streaming turn the clock before the first word is measuring *time to first word* — a different quantity, for which this project has measured nothing. Putting a total beside it would invite arithmetic it cannot support ("186s measured, 25s elapsed, so I'm 13% through"). Silence beats a number that means something other than what you would take it to mean — and the streamed text is itself the proof that nothing is stuck. On a turn that does *not* stream, the note is unchanged.

### What a good reply looks like

```
Retrieval-Augmented Generation (RAG) combines a retrieval step with
generation, so the model grounds its answer in real documents rather
than relying on memory alone [source: concepts/rag.md].

The key advantage over fine-tuning is that you can update the knowledge
base without retraining the model [source: summaries/rag-paper.md].
```

The `[source: ...]` tags tell you exactly which wiki page each claim came from. Click a citation to open that page in the reader overlay ([§11](#11-read-a-wiki-page)), or open it in Obsidian to read the full source.

### Multi-turn memory — and its two real limits

You can keep asking follow-up questions and the AI follows the thread:

```
You:  What is RAG?
AI:   RAG stands for… [source: concepts/rag.md]

You:  How does it compare to fine-tuning?
AI:   As I mentioned, RAG updates knowledge without retraining…
      [source: summaries/rag-paper.md]

You:  Who are the key researchers in this area?
AI:   Based on your notes, the main contributors are…
```

Conversations are saved automatically and persist across server restarts. They are tracked by your knowledge repo, so they travel to your other machines with Sync. You can have as many conversations per domain as you like.

**Two limits are worth knowing, because "memory" oversells what happens.** Earlier versions of this guide said the chat had *full memory of past conversations*. It does not, in two separate ways:

1. **Only the current thread is in scope.** The chat never reads your *other* conversations. If something from a past thread matters, save that thread to your wiki with **Save to wiki** (see below) — then it is on the graph and retrieval can find it.
2. **Only the recent part of the current thread.** The chat sends the **last 20 messages** — roughly the last 10 exchanges — not the whole transcript. A very long thread quietly loses its own beginning.

A third limit applies to the wiki side and is not a defect but a budget: the chat cannot send your whole wiki, because on a mature domain it is far too large. It selects the pages most relevant to your question — up to **50 pages / about 60 KB** in full, plus a compact catalogue of every page's slug so the model knows what else exists. When a page that matches your question just as well does not fit, up to three very long pages (over about 12,000 characters) are sent in part instead of in full: their opening, their Key Facts and the parts that best match your question, so the other page fits too. The page that matches best, a page your question names and the entity you ask about are always sent whole. Your pages themselves are never changed, and a page sent in part is still cited as a source. With Pro on, [What was read for this answer](#what-was-read-for-this-answer-pro) shows these figures for each answer; in both modes, an answer whose budget left out a page that mattered says so. See [Best practices for asking the chat questions](#best-practices-for-asking-the-chat-questions) above: a specific question retrieves better than a vague one, precisely because the selection is query-driven.

If what you want is context that genuinely survives across sessions and machines, that is a different feature — see [working-state.md](working-state.md).

### Managing conversations

- **Revisit** — click any conversation in the panel beside the rail to reopen it in full, in its own domain.
- **Find one** — type in the **Search chats** box beside the rail (it was labelled *Filter conversations* until v4.5.0). **The filter reads the messages, not just the titles.** A conversation's title is only its opening question, trimmed — so searching used to find a thread by how it *started* and never by what it turned into. The server searches every message in every conversation across every domain the list covers (narrow it first with the **From** filter, in Pro, if you only want one), and a conversation found by its contents rather than its title says so on the row. Filtering is debounced as you type and repaints only the list, so the thread you are reading and your place in the composer are undisturbed. Press **Escape** to clear the filter and get the whole list back; the conversation you have open stays open.

> **If you type a question in there by mistake, the app hands it back (v3.49.0).** This box used to be labelled *"Search conversations…"* and sat directly under **New question**, looking for all the world like the place you type. One experienced user asked it three questions — once during a live demo — and waited for an answer. It is now labelled as the filter it is, in a recessed field with the magnifier inside it, so it reads less like somewhere to write. And for the times a question still lands in it: when what you typed matches no conversation **and** looks like something asked rather than something looked up — four words or more, or ending in a question mark — the empty result offers **Ask this in a new chat**. Click it, or press **Enter**, and your text moves out of the filter and into the composer of a fresh chat, focused with the caret at the end, exactly where you meant to type it. It is not sent for you; you press Send when you are ready.
- **Delete one** — every row shows a neutral trash icon, always visible, never hidden behind a hover (v3.72.0, [the one row-action rule](#the-one-row-action-rule)). Click it and confirm.
- **Delete several** *(Pro)* — press **Select** in the list head to turn on Select mode: a checkbox appears on each row (the per-row trash icons hide while you're in this mode) and a bar reads **Select all · N selected · Delete N · Done**. Deletions are confirmed first and run one at a time; if any fail, you are told which, and those stay ticked so you can retry them. Your ticks survive the list refreshing. Press **Done** to leave Select mode.

> **One wrinkle worth knowing.** The message count on a conversation updates as soon as you send, without a round trip. If you have a search active at that moment, the just-sent message is not re-tested against it until your next keystroke or navigation — so a thread will not leap into the results the instant it becomes a match.

### Good questions to ask

- "What is [concept] and why does it matter?"
- "What are the key differences between [X] and [Y]?"
- "How does [idea from one source] connect to [idea from another source]?"
- "Who are the main people mentioned in my notes on [topic]?"
- "What tools are recommended for [task]?"
- "Summarise everything I know about [topic]"
- "What have I learned about this topic over time?"

> The AI only answers from your wiki. If you haven't ingested any sources about a topic, it will say so honestly rather than making things up.

<a id="compiling-a-conversation-to-your-wiki-v250"></a>

### Saving a conversation to your wiki — Save to wiki

*(v2.5.0; named **Compile to Wiki** until v4.5.0, which renamed it and changed nothing it does.)*
A chat is a great place to think out loud, but the conversation itself is not part of your wiki — it lives in the chat history. **Save to wiki** turns any conversation into permanent wiki pages. Use it after a focused brainstorm, a research thread, or a working session whose conclusions you want to keep.

**How it works**

1. Have a conversation in **Chat**. **Save to wiki** appears in the page head, beside the conversation's title, as soon as you've asked one question — so even a single sharp question worth keeping can be saved (v3.0.1-beta.15; previously it needed two messages; the button moved from a bar above the thread into the header in v3.72.0). With Pro on, the head's sentence names what it will act on — how many questions and answers are on screen. Neither says anything about cost — how many wiki pages the AI decides to write cannot be known before the call, and what the save will cost is the confirmation's sentence, one click later.
2. Click **Save to wiki**. The button reads **Checking cost…** for a moment, then a confirmation opens telling you what this save is estimated to cost and where the pages will land. **Nothing has been spent yet.** See *"What it costs, before it costs it"* below.
3. Click **Save to wiki** in the confirmation. *Now* the paid work starts. The button reads **Saving… N%**, and a **progress card** appears in the conversation, right below the last message, where the result will land: a turning ring, *"Saving to wiki ·"* and what it is doing now — loading the conversation, asking the AI to extract durable knowledge, writing pages, syncing entity backlinks, updating the index — and a clock of how long it has been running. The ring has no percentage: the AI's step is one call that reports nothing until it ends, so the clock is the honest number.
4. After 15–45 seconds the **result card takes the progress card's place**, in the same spot, without the rest of the conversation being redrawn (before this, the whole thread was repainted to add the card, which read as the screen blinking). It shows how many pages were **created** (✨) and how many were **updated** (✏️), with byte sizes and per-section bullet deltas. Unchanged pages are hidden by default — click *"Show unchanged"* if you want to see them. The card is part of the thread, so it scrolls with the conversation and you can keep chatting underneath it at full size (before v3.0.14 the result opened in a fixed panel above the input box that permanently squeezed the chat area — that's fixed). The progress card is brought into view when the save starts, so the result appears where you were already looking; if you scrolled away meanwhile, the result card scrolls into view at its top, so the title and the ✨/✏️ counts are what you see first. Save again and you get a second card; the cards clear when you switch conversations or start a new chat. If you switch conversations *while* a save is running, the pages are still written — you just won't see the card, since it belongs to the other conversation.

#### What it costs, before it costs it (v3.27.0)

Save to wiki spends real money at your AI provider. Until v3.27.0 it did that the moment you clicked, with no warning and no number. Now every save goes through a **free, local estimate** and a **confirmation dialog** — and the estimate itself costs nothing: it makes no AI call and no network request at all. It only reads the conversation, the domain schema and the list of pages already in your wiki.

```mermaid
flowchart TD
    A["You click<br/><b>Save to wiki</b>"] --> B["Button reads<br/><b>Checking cost…</b>"]
    B --> C["FREE local estimate<br/>no AI call · no network<br/>reads your conversation +<br/>your existing wiki pages"]

    C --> R{"Can this<br/>conversation be<br/>saved at all?"}
    R -->|"No — too short, or<br/>already compiled"| RX["A card explains why.<br/><b>No dialog, nothing spent.</b>"]

    R -->|Yes| D["Dialog opens:<br/>estimated cost range +<br/>which model + which wiki"]
    D --> E{"Your choice"}
    E -->|Cancel| F["<b>Nothing is spent.</b><br/>Zero AI calls made."]
    E -->|Save to wiki| G["The paid call runs<br/>Saving… N% · 15–45s"]
    G --> H["Result card in the thread<br/>✨ created · ✏️ updated"]
```

**Why it's a range, not a price.** The dialog says something like *"Estimated cost $0.0003 – $0.0012 on Gemini "gemini-2.5-flash-lite"."* Two numbers, not one, because half the calculation is genuinely knowable and half is not:

| Half of the cost | Known before the call? | Why |
|---|---|---|
| **Input** — the prompt sent to the AI | **The characters are exact; the input token count is estimated (±15%), not counted.** | The estimator builds the *real* prompt and measures its length character by character — that measurement is exact. No provider tokenizer is run, so the token figure derived from it carries the same estimate band as ingest's own token estimate, not the certainty of the character count underneath it. |
| **Output** — the pages the AI writes back | **No.** | How many pages the AI decides to write cannot be known in advance. Three runs on byte-identical input produced 19, 18 and 18 pages — about ±11%. And if the first attempt overruns its output limit, The Curator retries (see *Compiling a very large conversation* below), which costs more. |

The range is deliberately generous on the high side. Across eleven real measured compiles, every actual bill landed **inside** the quoted range — and typically in its lower fifth. Over-quoting is the safe way to be wrong about money.

**The number that surprises people: it's your wiki's size, not your chat's length.** Compile sends the AI a list of every entity and concept page you already have, so it can link into them instead of creating duplicates. That list dominates the prompt. The *same four-turn conversation* measured **5,740 prompt characters on a fresh domain and 12,431 on one holding 180 pages** — more than double, for an identical chat. A long conversation on a small domain is often cheaper than a short one on a large domain.

**Four different things the dialog can say about cost — and it never confuses them:**

| What the dialog says | What it means |
|---|---|
| *"Estimated cost $X – $Y on [provider] "[model]"."* | Normal case. A published price is on file and the range applies. |
| *"…is free to use, so saving to your wiki will not cost anything."* | You're on a genuinely free model. This is not the same as "$0.00". |
| *"No published price is on file for … so the cost cannot be shown in dollars."* | The Curator doesn't know this model's price. **Your provider will still bill you.** |
| *"No AI provider is configured…"* | No API key. There's nothing to save with — add a key in **Settings › AI model & keys** first. |

An unknown cost is always said out loud. The confirmation will never render an unpriced or unknown save as **$0.00**.

**If your chosen model is unavailable when the save actually runs, the dialog says so before you confirm, not after (v3.72.0).** When a fallback rung exists, the dialog's message gains a sentence naming it: *"If gemini-3.5-flash-lite is unavailable, The Curator may fall back to gemini-3.7-flash, priced $0.75 / $3.75 per 1M input / output tokens."* A model with no further rung, or one that is itself free, names none — the chain only ever moves forward to a newer rung, never sideways or back to something cheaper.

**Two more things worth knowing:**

- **If the estimate itself fails**, the dialog still opens and tells you the cost could not be estimated. A broken estimate never silently spends your money, and it never disables a working feature either.
- **A refusal never becomes a dialog.** If the conversation is too short, or you already compiled it, you get the explanation card straight away — you are not asked to authorise a spend that cannot happen.

> Through v3.40.0, the legacy interface at `/old` started a compile (as Save to wiki was then called) with no estimate and no confirmation. That interface was deleted in v3.41.0, so the confirm dialog above is now the only path.

**What gets written**

- **One summary page** under `summaries/` capturing what was learned. Filename is `<conversation-title>-<YYYY-MM-DD>-<short-hash>.md` — the hash makes the slug deterministic, so re-compiling the same conversation never creates a duplicate file.
- **Entity and concept pages** for any people, tools, or ideas central to the discussion — created if new, merged if they already exist in the wiki.
- **Cross-links** between everything: every entity mentioned in the summary gets a backlink to it; the summary references all the entities and concepts.
- An entry in the wiki's `log.md` recording the compile.

The same merge pipeline that handles ingest runs here too: typo-variant slugs are normalised, duplicates are caught, folder-prefix link errors are stripped, summary backlinks are injected automatically.

**Saving the same conversation twice**

The Curator refuses re-compiles when nothing has changed:

> *Already compiled to summaries/X.md. Send another message in this conversation to extend it, or delete that file in your wiki to start over.*

That message is a **normal outcome, not an error** — on a short conversation it's the most common thing you'll see the first time you try Compile, and nothing went wrong.

This is intentional — a second LLM run on identical input produces slightly different bullet phrasings, and the merge pipeline would silently inflate every related page's section bullets across dozens of files. If you want to add to the saved summary, send another message in the conversation and press **Save to wiki** again. The new turn changes the conversation hash → new slug → no collision → a fresh summary file is created alongside the old one.

**Saving a very large conversation (v3.0.1-beta.27)**

Most saves finish in one pass. A conversation too long for the model to read at all is refused before anything is spent: *"This conversation is too long to save to your wiki with this model."* If a conversation is unusually long or dense, the AI can run out of room to write all the pages at once. The Curator now handles this automatically instead of failing:

1. It retries with a **more concise extraction** (fewer, broader pages). If that works, you'll see a small note at the top of the result card: *"compiled with a more concise extraction."*
2. If it's still too large, it falls back to saving **just the summary page** — the conversation is still captured, but the individual entity/concept pages aren't created this time. The note will say so.
3. Only if even the summary can't fit does it stop, with a clear message: *"This conversation is too large or complex to compile… compile a shorter conversation, or split this discussion into separate conversations by topic."*

If you hit step 3, the fix is to compile a shorter thread (or break a sprawling chat into focused ones and compile each). This is an AI output-size limit, not a problem with The Curator or your data.

**Good use cases**

- **Brainstorming sessions** — explore an idea with the AI, then commit the conclusions to the wiki when you're done.
- **Research threads** — ask "what does my wiki say about X, and how does it connect to Y?", then save the synthesis.
- **Meeting / dictation notes** — paste meeting notes or speak through a tool that types into the chat, then save it as a structured wiki entry.
- **Decision records** — talk through a decision with the AI ("should we use approach A or B?"), then save the reasoning permanently.

**Tips**

- Give the conversation a focused topic before saving. A wide-ranging chat saves as a noisy summary.
- Re-read the summary page after a save (**Domains → Pages**) — you can edit it directly in any text editor or in Obsidian if you want to refine it.
- The conversation itself stays in the Chat list after a save — saving doesn't delete it.

---

## 10. Manage your domains

**A domain is a topic: you add sources, The Curator writes them into linked pages.** Each domain
has its own wiki, its own AI schema, its own conversations and its own cluster in Obsidian's graph.

*Rebuilt in v4.4.0.* A domain's page used to be one long scroll of five numbered sections. It is
now one page with **tabs**, the same anatomy as a project in **Projects**, with a **Simple** and a
**Pro** layout ([§7c](#7c-simple-and-pro)) over the same data. Nothing you need is ever Pro-only:
every warning, cost, refusal, confirmation and outcome is on screen in Simple too, and every task
finishes there.

### The Domains view

Click **Domains** in the rail. The panel beside the rail lists every domain under a **KNOWLEDGE**
heading, one row each:

| | Simple | Pro |
|---|---|---|
| **A row** | The domain's identity dot, its name, *"312 pages · 2 days ago"*, and its health mark on the right: **◆ N** (choices wait) or **✓** | + the last write on a third line (*"Ingested · Lumina Project Overview"*) |
| **RO** badge | A read-only Shared Brain mirror | The same |

The marks a row can carry answer different questions:

| Mark | Question it answers |
|---|---|
| The **coloured dot on the left** | Which domain is this? (identity — each domain keeps its colour) |
| The **age** | How current is it? (in words; the row has no ring or clock glyph) |
| The **health mark on the right** | Does anything wait for my decision? — drawn by Wiki health ([§17](#17-wiki-health)): **◆ N** when choices wait, **✓** when no choice and no free repair waits, a neutral **○** otherwise (free repairs only, not checked yet on this computer, or checked before the wiki last changed — never shown as healthy) |

The last scan of each domain is kept on this computer (never synced), so after a restart a domain
you scanned yesterday still shows its result, and a result from **before the wiki last changed** is
never shown as a current count. The domain page's state line says the same in words (*"Health not
checked yet"*, *"3 choices wait at the last check"*).

*"Your brain" (2026-12-02):* the health mark is on every row in both layouts (it was Pro's), and
the foot of the list holds **Connect a chat app** — the door to using this brain from the Claude
app. It opens the **Connect a chat app** drawer. Since v4.11.2 its line says the state once The
Curator has read this computer's setup (once per session, the same reading the drawer uses):
*"None yet on this Mac"* or *"Claude app connected"*. Until that reading arrives it says what it is
for (*"Use this brain from the Claude app"*) — never a guessed state. A connect or a disconnect in
the drawer updates the line at once, and a first reading that failed (offline) is tried once more
the next time the list is drawn.

Above the list are **New domain** and **Use existing folder** — the second points the app at a
`domains/` folder you already have rather than creating an empty one
([§16](#pick-the-folder-that-contains-your-domains)). Click any row to open that domain.

### What a domain's page shows you

*"Your brain" (2026-12-02).* The top of the page is the same in both layouts:

- the kicker **Your brain / Domains**, the domain's **identity dot**, its **name** and an **ⓘ**
  that says what a domain is (on a mirror, what a mirror is; **Esc** closes it);
- **one state line**, from real state, every figure with its unit: *"312 pages from 53 sources ·
  last added 2 days ago"*. A mirror says *"a read-only copy of a Shared Brain"* and never *last
  added*. Beside it, the **health mark** — the same figure the Health tab carries:

  | Mark | Means |
  |---|---|
  | **◆ 3 choices wait** (amber) | Health found things only you can decide |
  | **✓ Healthy** | The last check found nothing waiting for you |
  | **○ Health not checked yet** | No check on this computer yet — never shown as healthy |

  A figure from a check made before the wiki last changed ends *"… at the last check"*;
- **Goes to** — where this domain's knowledge goes: a link per **Shared Brain** it sends to (with
  *◆ N pages to send* when its own local count says pages wait — no state is shown when the app has
  no count), then **N projects ›** (the projects that read it). A Shared Brain link opens that Shared Brain's page in
  **Team's brain** — with pages waiting, Send's priced confirm is already open there (it is never
  skipped); *N projects* opens **Projects**. A mirror's line reads
  **Comes from** its Shared Brain. Nothing to say: no line;
- **Ask ‹domain›** (a secondary button), which opens Chat already scoped here;
- **···**, a menu with **Rename…**, **Projects…** (this domain's project list, to create, rename or
  delete one), **New project…**, **Shared Brain…** (Team's brain: this domain's Shared Brain page
  when it is in exactly one, else the list), **Join a Shared Brain…** and **Start a new Shared
  Brain…** (Team's brain's **Start or join** drawer, on that door) and **Delete…** (their confirmations are
  [below](#creating-renaming-deleting)). A mirror has no New project or Join / Start.

Then the **tabs**, the same three in Simple and Pro:

| Tab | What it answers |
|---|---|
| **Add** | How do I add to it? (not on a mirror: a mirror cannot be ingested into) |
| **Pages**, with the page count | What is in it? |
| **Health**, with **◆ N** when choices wait | What needs my decision? |

**Pages opens first.** An **empty** domain opens on **Add**. The tab you last chose is remembered on
this computer and wins when you come back. *Until "Your brain" the strip also held Projects, Shared
Brain and (in Pro) Files; Files is now [part of Pages](#pages), and Shared Brain and Projects open
from **Goes to** and **···** as panels on this page.* Under the panels Simple keeps one quiet line —
*"More in Pro ⓘ"* — with **Turn on Pro ›**; the ⓘ says what Pro adds (every page in a table with its
links and size, and this domain's own files).

### Add

Where sources go in, on the domain's own page: **one card** and **one list** under it. The
destination is this domain, so there is no domain picker.

```
┌ ▤ Drop sources here                                         [Choose files…] ┐
│   PDF · Markdown · text · add several at once                                │
│ ▤ turing-1936.pdf    58 KB                           ≈ $0.020–$0.050  Remove │
│ ▤ babbage.md         22 KB                           ≈ $0.010–$0.030  Remove │
│ [✦ Add 2 to the wiki │ ≈ $0.030–$0.080]  Clear          AI model: Flash Lite ⓘ│
└──────────────────────────────────────────────────────────────────────────────┘
ADDED RECENTLY
▤ On Computable Numbers   2 days ago · 9 new pages · 4 updated         1 note ›
▤ Colossus at Bletchley   2 weeks ago · 6 pages written                       ›
```

- **Drop files on the card, or press Choose files…** — one file or many; they stay in the list
  until you add them. A file that is not a PDF, Markdown or text file is named in a notice and left
  out.
- **Each file shows its own price** the moment it is staged — a grey bar while the app works it out
  (the free estimate: no AI call, nothing uploaded), then *≈ $0.020–$0.050*. A file the app has
  already read says *$0 · no AI call* and why.
- **One button carries the total**: *Add 2 to the wiki ≈ $0.030–$0.080* — the sum of the rows. It
  is the tab's only primary button, and it appears only when something is staged. It waits while a
  price is still being worked out, so nothing is ever spent unpriced; pressing it starts the upload
  straight away. **Clear** empties the list. Under it, always on screen in both layouts, one short
  note: *"An estimate; the actual spend can be a little higher."* — how the estimate was worked out
  is behind its **ⓘ**.
- **Progress runs in the file's own row** (the ring, the step, and how long this step has taken);
  the rest of the page stays still. Two or more files run as a batch, with its pause, cancel, spend
  and spending cap exactly as before; the batch's **Options** (a spending cap, and whether to re-read
  files already added) sit under the button and say what they are set to.
- **When it finishes**, one line says what happened — *Added "On Computable Numbers": 9 new pages ·
  4 updated · 1 note.* — and the run is first in **Added recently**.

**Added recently** lists what reached this domain, newest first. Each row names the source (its
file, such as *turing-1936.pdf*, when this computer knows it), says when, how many pages were new
and how many updated — or *"nothing new written"* when the run changed no page — and, as a tag on the row, how many **notes** the run left (a
page dropped, redirected or renamed, a shortened source — the same notes the old report listed).
Press a row to open its **report** in the panel on the right: the new pages, the updated ones,
every note in full, and what it cost.

A file name with accents, curly quotes or another script (*Block Labs’ OCC.pdf*, *日本.md*) is
kept exactly as written, in `raw/` and on the row (v4.11.2; a file added before keeps the name it
was saved under).

The list is read from the domain's log, so it also shows runs from your other computers. The split
into new and updated pages, and the cost, are kept only for recent runs on this computer; an older
or another computer's run says *N pages written* and its report says so.

| | Simple | Pro |
|---|---|---|
| **Add** | Each file's price, the total on the button, the short cost note, *AI model: ‹name›* ⓘ, the source file's name on each Added recently row | + tokens and AI calls per file, *· Change* beside the model |

Before a file is staged, the line under the card says what a typical article runs on and costs —
*AI model: Flash Lite 3.5 · about $0.04–$0.07 for a typical article* — the same free estimate, for
20 KB of text. Every price, warning and outcome is the same in both layouts.

### Pages

*"Your brain" (2026-12-02): Files merged into Pages.* The tab opens with its **picture**, then the
list:

```
WHAT IT HOLDS                                        │ SOURCES ADDED · 12 WEEKS
███████████████▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░                     │ ▁ ▃▁  ▅▂ ▁  ▃▁▁▂
People & things 141 pages · Ideas 118 pages ·        │ 33 sources in 12 weeks ·
Sources 53 pages                                     │ newest 2 days ago
```

- **What it holds** — one bar in shades of the brain's violet (never the page-type colours), with
  each kind's name and count.
- **Sources added · 12 weeks** — one bar per week, read from the domain's `log.md` (one entry per
  source you added; a compile or a repair is not counted), with *"33 sources in 12 weeks · newest
  2 days ago"* under it. An older server that cannot say draws every week as *not known*, never 0.

| | Simple | Pro |
|---|---|---|
| **Find** | A search box, and **All · People & things · Ideas · Sources**, each with its count | The same, plus **Domain files** and the lens below |
| **The list** | One row per page, **newest first**: its title, a plain **kind** tag (*Person or thing*, *Idea*, *Source*), one figure (*from 4 sources*, *23 links in*, or for a Source *links to 9 pages*), and when its file changed (*"changed 2 days ago"*). A **Source** row also shows its **original file** (*turing-1936.pdf*). Under a type chip (*Ideas*, say) every row is that type, so the kind tag is not drawn | A table: **Page · Type · Path · Links in · Links out · Size · Changed** (no Type column under a type chip). Press a column's head to sort; **Columns** hides or shows any column but Page, and stays open while you pick |
| **The picture** | What it holds, Sources added | + the pages' size (*2.4 MB of pages*) |

**Every row opens the page in the reader on the right**, in both layouts. A Source's reader shows
its original file at the top (*RAW turing-1936.pdf*, with **Reveal in Finder**), or says it is not
on this computer — originals are never synced. *Links in* counts the other pages that link to this
one; *Links out* counts the distinct pages it links to; *from N sources* counts the Sources that
link to it.

On a large domain the first **150** matching rows are drawn, with *"150 of 3,410 · Show more"* under
them; each press adds the next 150, and typing a search or changing the kind starts again at 150.
When the domain holds `.md` files outside the three page folders, a line under the list says so —
*"3 other files in this domain are not in this list (they are not in the three page folders)."* — in
both layouts, so the Pages count and the list never disagree without a reason.

**Domain files** *(Pro; was the Files tab until "Your brain")* — everything in the domain that is
not a wiki page, **read-only**:

| Kind | What it is |
|---|---|
| **Domain schema** | `CLAUDE.md`, the instructions the AI follows when it ingests into this domain |
| **Wiki file** | `wiki/index.md` and `wiki/log.md`, the two files the app keeps up to date |
| **Original source** | Each file in `raw/` — the original of something you ingested |
| **Other note** | Any other `.md` under `wiki/` that is not one of the listed pages |

Columns: **File · Kind · Size · Changed**, sortable. A row opens the file in the reader, read-only: a
PDF shows its text, a binary file is refused rather than shown, and a long file is cut at 200 KB
with the reader saying so. Under the table: *"Original sources stay on the computer that added them;
they are not synced."* In Simple, a Source row's original is the way to an original; the schema,
index and log are Pro's (and in the domain's folder, plain markdown).

### The Pages tab — Wiki · Project files · All

*(Pro.)* Above the Pro table, a lens chooses **which kind of document** the table lists:

| Lens | Lists |
|---|---|
| **Wiki** | What the model compounded from your sources — entities, concepts and summaries |
| **Project files** | What the domain holds *about the work*: each project's standing brief, each work-stream's latest handoff, and its canonical documents |
| **All** | Both, in one table |

The ⓘ beside the lens says what each kind is. The lens is remembered for the whole install.
*Until v4.4.0 the lens read **Wiki · Context · All** and a **Memory** filter sat beside the type
filters; both are named plainly now, and both are Pro's.* A wiki page and a handoff are different
kinds of thing — one accumulates, one supersedes — which is why they are not one list by default.
See [the three kinds of context](#the-three-kinds-of-context-it-carries).

### Health

The domain's **Wiki health**: a ring that counts your pages (fine · in a free repair · waiting for
your choice), then **one list** — **Free repairs**, **Your choices**, **Not checked yet** — and two
quiet rows, **Recent changes** (undo for 30 days) and **Left as is**. Every row opens the right-side
drawer; every AI button wears its price. See [§17](#17-wiki-health). The tab's badge is the number
of choices that wait (◆). Pro draws the same list as one table. Its outcomes are never Pro-only.

### Shared Brain

*(The domain page hosted a Shared Brain panel from v3.64.0 until the three brains were joined up on
2026-12-02.)* A domain's Shared Brains now live in **Team's brain**: the domain's **Goes to** links
open the Shared Brain's own page there (with Send's priced confirm open when pages wait), **··· ›
Shared Brain…** opens it (or the list when the domain is in none or several), and **··· › Join a
Shared Brain…** / **Start a new Shared Brain…** open Team's brain's **Start or join** drawer on that
door, turning Shared Brain on in the same press when it is off. Everything the old panel did —
Send, Get updates, Combine, Invite, the access token, Leave, and for an admin the members and the
admin token — is on that page. See [§15b](#15b-shared-brain).

### Projects inside a domain

*New in v3.48.0.* A domain is where **knowledge** lives. A **project** is a thing you build with
that knowledge, and a domain can hold as many as you like — so two builds can share one wiki
without sharing one set of agent handoffs. The full model, and when to reach for which level, is
in [§13b](#one-domain-one-project-or-one-more-work-stream).

The **Projects** panel on a domain's page (*since "Your brain": open it from **··· › Projects…** or
**··· › New project…**, with **‹ Back to ‹tab›** at its top; **N projects ›** in the header
goes to **Projects** in the rail instead*) lists each project as one row: its name, whether its
standing brief is written, and when it was last saved to. Press a row to open that project in
**Projects** in the rail. Each row has one button, **Manage**, which opens that project's controls
under it (press it again, **Close**, to put them away). A domain where nothing has been saved and
no brief written yet lists **nothing** — there is no project to describe until one of those
exists — and **New project** under the list creates one. *(**··· › New project…** opens the panel
and the form in one press.)* Six controls:

| Control | What it does |
|---|---|
| **New project** | The button **under the list** — press it and the create form opens in its place, under the projects you already have. Name it, and optionally write its **standing brief** in the editor that opens — seeded from the [project brief template](project-brief-template.md), so you are editing a skeleton rather than facing an empty box. The name follows the same rule as a work-stream name: lowercase letters, digits, dot, hyphen and underscore |
| **Edit the brief** | Not on this tab: open the project (press its row) and edit its **Brief** in **Projects**. The brief is the **one** part of agent memory the app writes; the handoff and the journal are still written only by an agent ([§13b](#what-it-does-not-do)) |
| **Rename** | Renames the folder under `state/`. It is refused if a project of the new name already exists, if the new name is one a project may not have, and — see below — if the project you are renaming is the domain's own |
| **Delete** | Removes the project's brief, handoffs and journals from the project list. It asks you to **type the project's name** to confirm. Since v3.73.0 the folder is **moved** to `.curator-trash/projects/`, not erased — restore it from **Settings → [Trash](#trash)** (v3.76.0) — and if you sync, GitHub carries the deletion too |
| **Copy marker line** | Puts one line on your clipboard — always `domain/project`, `acme/acme` included for a domain's own project — to paste into a `.curator-project` file at the root of the repository this project is about. An agent that starts in that folder then knows which project it is in without asking ([§13b](#resuming--the-one-line-to-learn)) |
| **Copy agent instructions** | Puts a short **paste-into-your-entry-file block** on your clipboard, with this project's names already filled in. It tells an agent to read your working state when a session opens and to save it as it goes — since v3.76.0, under a handoff named for its own tool, so two tools on one computer do not overwrite each other. It exists because on some harnesses the continuity skill is installed and **never activates** — measured, an agent on Claude Code saved in **0 of 4** headless runs with the skill alone and **3 of 4** with this block in `CLAUDE.md` ([§13b](#making-sure-your-agent-actually-does-it)) |

**After you create a project**, a card under the form says *"Connect your agent"* —
*"Sets your agent up where it can; otherwise shows exactly what to paste."* — with **Connect an
agent**, which opens the [connect flow](#connect-an-agent--one-flow) on the new project, and **Open
in Projects**. *(Until v4.3.0 this card handed out **Copy marker line** and **Copy agent
instructions** itself; they are steps of the flow now, and every project row above keeps both.)*

**One project on that list cannot be renamed or deleted: the domain's own** — the one named after
the domain itself, which is where a domain's state lives when you have not made any other project,
and where it lived before v3.48.0. Its folder **is** the domain's state root, so renaming it would
sweep every other project in that domain into the new name, and deleting it would take all of them
with it. Its controls (under **Manage**) therefore **do not offer those two buttons at all**, and say why —
*"The domain’s own project cannot be renamed or deleted."* — rather than offering a control whose
only possible outcome is a refusal. **Copy marker line** and **Copy agent instructions** work on it
as on any other, and its brief is edited in **Projects**, as every project's is. You can still empty it: delete or move the work-streams inside it.

*New in v3.58.0:* each copy control carries its own **ⓘ** — what it copies, where to paste it, and
what happens then — and an **ⓘ** explains what a project is *and* what those two buttons are for.

A domain that had agent memory before v3.48.0 shows **one** project, named after the domain
itself. Nothing was moved to produce that, and nothing ever will be: that is where a domain's own
project lives permanently, for a tree written today as much as for one written last year, so the
old files keep working on any other computer of yours that has not been updated yet.

Every project is **plain markdown** under the domain's own `state/` folder — nothing binary, no
database — so it opens in any text editor and travels with the domain like any other file. That is
also why **Personal Sync carries it**: pushing or pulling a domain moves its projects along with
the wiki, in the same commit, with no separate step.

### Creating, renaming, deleting

- **New domain** — give it a **Name**, an optional **Description**, and pick a **Template**: **Generic** (a balanced starting schema, the good default) · **Tech** · **Business** · **Personal**. The template writes the domain's starting schema, which tells the AI how to categorise what you ingest — you can edit it later. Nothing is written until you click **Create domain**.
- **Rename** — **··· › Rename…** changes the display name immediately. The folder name is chosen by the server and only changes if your new name produces a different one; wiki pages, conversations, and Obsidian links are preserved either way. A **read-only Shared Brain mirror cannot be renamed** — its name is not yours to set, it comes from the Shared Brain it mirrors, and its folder name is also what marks it as a mirror — and the app says so instead of letting you try. There is no rename control on the Shared Brain page either; the name changes when the cohort's does.
- **Delete** — open the domain and choose **··· › Delete…**. The confirmation counts what goes with it — its pages, the Memory of its projects (briefs, Handoffs and Journals), its saved conversations and its raw sources — and names where it will go. Type the domain's folder name exactly as shown beside the box (for example `projects`); **Delete domain** stays disabled until it matches.

*Since v3.73.0,* a deleted domain is **moved to The Curator's trash, not erased**: a hidden `.curator-trash` folder in your Curator data folder. The message after the delete shows its full path.

**To bring it back, open Settings → [Trash](#trash) and press Restore** (v3.76.0) — for a deleted domain or a deleted project alike. It never overwrites: if the name is taken now, it offers to restore under `<name>-restored` instead. Moving the folder back by hand still works, and the [Trash](#trash) section says how. Nothing empties the trash automatically.

If GitHub Sync is on, a delete still reaches GitHub on your next Sync, and from there your other computers. The trash copy exists only on the computer where you deleted it, and raw sources are never sent to GitHub, so for them the trash holds the only copy.

If one of these is refused because something else is writing to that domain right now (an ingest, a sync, an MCP write), you get a clearly-marked **"Not done — the server refused this."** message in the same card — not a silent failure. Wait for the other operation to finish and try again.

Changes are reflected everywhere in the app and in Obsidian instantly — no restart needed. If sync is configured, run **Back up now** soon after a rename or delete so your other computers stay consistent.

> 📖 **Going deeper?** The full reference — schema anatomy, manual setup, custom templates for History / Health / Legal / etc., and (importantly) **how domains relate to each other** (siloed by default, accidental Obsidian edges, the four-level model) — lives in **[docs/domains.md](domains.md)**.

---

## 11. Read a wiki page

Reading a page is not a place you navigate to — it's an **overlay** that opens over whatever you were doing, and closes again. There are two ways in.

**From a chat answer.** Click any `[source: …]` citation. The page the answer drew from opens immediately, so you can check the claim without losing the conversation underneath.

**From a domain's page list.** Open **Domains**, pick a domain and open its **Pages** tab
([§10](#pages)). Simple lists the wiki's pages by title, with a search box and **All · People &
things · Ideas · Sources**; Pro lists them in a table with their path, links and size, and its
**Wiki · Project files · All** lens adds the briefs, handoffs and canonical documents agents keep
([§10](#the-pages-tab--wiki--project-files--all)). **Every one of them opens in the same reader** —
a wiki page, a brief, a handoff or a canonical document. There is no second way to read a page in
this app, and that is deliberate. Very large lists draw 150 rows at a time, with **Show 150 more**
under them.

### Inside the reader

The overlay shows the page's path across the top, its title, a coloured type badge (`entity` / `concept` / `summary`) and any tags, then the page body **rendered as proper Markdown** — headings, bold, lists and code appear styled, not as raw `##` and `**` source. Below the body is a **BACKLINKS** list of every page that links to this one; **click a backlink row and the reader loads that page**, so you can walk the graph without leaving the overlay.

**To close it:** press **Esc**, click the dimmed area outside it, or click the **✕**. It also closes on its own the moment you click anything in the rail — an overlay never survives a change of view. *(v4.5.1)* The one exception is a safety net: no reader in this release holds a text field, but if one ever does and you typed into it, a click outside it is ignored (a text selection that ends outside the panel would close it), and a rail press asks **Discard what you typed?** first — the focus is on **Keep editing**, so Enter keeps your text, and Keep editing puts you back in the field you were typing in; **Discard and go** closes it and goes. A field left exactly as it was drawn does not count as typing.

> `[[wikilinks]]` inside the page body are highlighted but **not clickable** in the reader today. Use the backlinks list, or open Obsidian, to follow links forward.

For a much richer experience — including the interactive knowledge graph — use Obsidian (see the next section).

### Finding the original document behind a summary

Every summary page is a lossy rendering — the AI kept what it judged important and left the rest behind. The Curator records where each summary came from, and there are two ways to get back to that original.

**From Claude, via the MCP bridge.** Say *"check the actual source for that figure"* and Claude calls `get_raw_source` to pull the extracted text of the original file. This works today and is the better route — see [§13 Option C](#option-c--my-curator-mcp-frontier-model-research-plus-writes-from-v252).

**In the app.** Open a summary page — from a domain's page list, or by clicking a citation chip in a chat answer — and a small bar appears above the content showing the original filename, its size, and a **Reveal in Finder** button that opens your file browser with the file selected. (An earlier version of this guide said this bar existed only at `/old`. That was written before the v3.9.0 cutover and is wrong: the reader overlay has it.)

**Seeing "the original file isn't on this machine" is normal, not a problem.** Raw source files (the PDFs, `.txt`, and `.md` files you originally dropped in) are deliberately never synced — only your wiki pages are. So on any machine other than the one you ingested a document on — including right after a Personal Sync pull, or on a Shared Brain mirror — this is the expected state, not a sign anything is broken or lost: your wiki page and everything it says are completely unaffected. The Curator still tells you what it knows — the filename, size, and when it was ingested — so you can go find the file again if you need it, even though it can't open it from here.

A few other things you might see instead of the file:

- **"Built from a web page, not a local file"** — some summaries came from a web article rather than an uploaded document; the source is shown as plain text (never a clickable link — The Curator never fetches or previews it).
- **"The recorded source can't be opened"** — rare. Covers a couple of edge cases (the recorded filename isn't a real file anymore, or points somewhere The Curator won't follow) where there's nothing useful to open.
- **Nothing at all** — most summaries you compiled from a chat conversation, or ingested before this feature existed, simply don't record a source and show no bar. That's expected too.

---

## 12. See your knowledge graph in Obsidian

Obsidian is a free note-taking app that reads the exact same markdown files that The Curator writes. It gives you an interactive, visual knowledge graph — like the one shown in the concept video.

The Curator is purpose-built to act as the *engine* for Obsidian's visual interface. Obsidian is the IDE; the AI is the programmer; the wiki is the codebase. The Curator handles Atomic Decomposition — breaking sources into Entities, Concepts, and Summaries — so Obsidian can visualize the resulting neural network.

### First-time setup

1. Download and install **Obsidian** from [obsidian.md](https://obsidian.md) (it's free)
2. Open Obsidian
3. On the welcome screen, click **Open folder as vault**
4. Navigate to your `the-curator` folder on your computer, then go inside the `domains` folder
5. Select `domains` and click **Open**

Obsidian will scan all the markdown files and build an index instantly.

### Opening the knowledge graph

In Obsidian's left sidebar, click the **graph icon** (it looks like a network of dots). This opens the Graph View — an interactive, zoomable map of all your wiki pages and how they connect.

- **Each dot** is a wiki page (summary, concept, or entity)
- **Each line** is a `[[link]]` between pages
- **Bigger dots** are pages with more connections
- **Click any dot** to open that page
- **Scroll to zoom** in and out
- **Drag to pan** around the graph

The more documents you ingest, the richer the graph becomes.

### Activate graph colors (one-time setup)

Every wiki page now contains a **type tag** in its metadata (`type/entity`, `type/concept`, `type/summary`). You can tell Obsidian to use these tags to automatically color-code every node in the graph.

**You only need to do this once.** After that, every future ingest automatically colors new nodes — no manual work.

1. Open Obsidian and go to the Graph View (graph icon in the left sidebar)
2. Click the **gear icon** (⚙) at the top-right of the Graph View panel
3. Find the **Groups** section and click **New Group** three times

Set up each group exactly like this:

| Group | Query | Suggested color |
|-------|-------|----------------|
| Entities | `tag:#type/entity` | Blue |
| Concepts | `tag:#type/concept` | Green |
| Summaries | `tag:#type/summary` | Purple or Red |

4. Click the color circle next to each group and choose your color

**Result:** Entities (people, tools, companies) appear blue; concepts (ideas, techniques) appear green; summaries (source documents) appear purple/red. Your neural network is now visually segmented — you can instantly see at a glance whether a cluster contains mostly ideas or mostly sources.

**Pro tip — keep `index.md` out of the graph (v3.83.0):** a complete `index.md` links to every page in the wiki, so it shows up as one huge hub and the **Orphans** toggle stops showing anything as orphaned. In the Graph View's filter box type `-file:index`. (The Curator's own Wiki health ignores `index.md`, so it still tells you which pages are truly orphaned.)

**Pro tip — node size:** In the same Graph View gear panel, find **Node size** → set it to **Linked mentions**. Pages with more connections grow larger, making your most-connected concepts and entities visually prominent.

### Using the Properties panel

Each wiki page now has structured metadata (called "Properties") at the top — you can see it in Obsidian's right panel when a page is open. It shows the page type, all tags, and the date it was created. You can filter and query this data using the free **Dataview** plugin:

1. In Obsidian, open **Settings → Community plugins → Browse**
2. Search for **Dataview** and install it
3. Create a new note and paste this to see all entities in your AI/Tech domain:

```dataview
TABLE tags, created FROM "ai-tech/wiki/entities"
WHERE type = "entity"
SORT created DESC
```

### How Obsidian and the app work together

They share the same files — there is nothing to sync or export.

```
The Curator app          Obsidian
(localhost:3333)          (desktop app)
       │                       │
       │   Both read/write     │
       └──► domains/ folder ◄──┘
```

**The intended workflow:**

1. Use **The Curator app** to ingest documents and ask questions
2. Open **Obsidian** to visually explore the knowledge graph, browse pages, and manually add your own notes

You can have both open at the same time. When you ingest something in the app, switch to Obsidian and press `Ctrl/Cmd + R` to refresh — the new pages appear instantly.

### What about my existing wiki files?

If you already had wiki pages before this update, those older files do not yet have the structured metadata (YAML frontmatter) needed for graph coloring and Dataview queries. They will appear as uncolored nodes in the graph.

**To update existing pages, simply re-ingest the same source file:**

1. Open **Domains**, pick the domain, and open its **Add** tab
2. Drop the same original document in again (PDF, txt, etc.)
3. The app detects it has been ingested before and tells you what a press would do. An unchanged file read by the same model has nothing to add, and costs nothing; a changed file, or another model, adds to the existing pages rather than duplicating them

Re-ingesting is safe — it adds to what already exists. Pages that get updated will gain the YAML metadata and immediately appear colored in Obsidian.

> **Tip:** If you have many existing files and don't want to re-ingest them manually, you can skip this step. The old pages still appear in the graph as uncolored nodes, and all new ingests going forward will be colored automatically.

### Useful Obsidian features

| Feature | How to access | What it does |
|---------|--------------|--------------|
| Graph view | Graph icon in left sidebar | Interactive knowledge map |
| Quick switcher | `Cmd/Ctrl + O` | Jump to any page by name |
| Search | `Cmd/Ctrl + Shift + F` | Search across all pages |
| Backlinks | Right panel when a page is open | See which pages link to the current page |
| Local graph | Three-dot menu on any open page | Graph of just that page's connections |
| Properties | Right panel → Properties | Structured metadata for the current page |

### The Local Graph test

A healthy knowledge network passes this test: open any **concept** page, set the local graph depth to 2. You should see the concept connected to multiple summaries *and* multiple entities. If a concept connects to only one or two things, you need to ingest more sources that reference it.

**The Orphan check:** In Obsidian's Graph View, zoom out and look for dots floating alone with no connections. Every page should have at least one `[[link]]`. Your goal is zero orphans — The Curator actively cross-references all pages during ingest.

---

## 13. Three ways to talk to your knowledge (Chat · Obsidian · MCP)

Once you have ingested several documents, you have **three complementary** access paths into the same `domains/` folder. They don't compete — each is best at a different kind of question.

### Option A — Built-in AI chat

Use **Chat** in the rail when you want to:

- Ask a specific question and get a synthesised, cited answer
- Have a back-and-forth conversation to dig into a topic
- Connect dots across multiple sources ("how does X relate to Y?")
- Pick up a thread you started in a previous session

The AI reads your wiki on every message, reasons across all of it, and saves the conversation. Runs on whichever model you've chosen — by default the low-cost tier (Gemini Flash Lite or Claude Haiku), perfect for fast everyday Q&A, with a stronger model one dropdown away for a hard question ([§16b](#16b-choosing-your-ai-model)).

### Option B — Obsidian graph

Use **Obsidian** when you want to:

- See the big picture — all your knowledge on a visual map
- Spot unexpected clusters and connections spatially
- Browse and edit individual wiki pages by hand
- Explore "what is connected to this page?" using the local graph

### Option C — My Curator MCP (frontier-model research, plus writes from v2.5.2+)

Use **My Curator** when you want a frontier model — Claude Opus, Sonnet, or any MCP-compatible AI client — to **research** your wiki AND, since v2.5.2, **save findings back into it** without leaving the conversation.

> **Which AIs can use it.** The bridge is a **stdio JSON-RPC server** — an ordinary local program — so it works with **any MCP client that runs local servers: Claude Desktop, Claude Code, Cursor, and others.** It is not an integration with one assistant. The one real limit is the transport rather than the vendor: **ChatGPT's web app cannot run a local server, so it cannot connect.** **Install for me** (v3.85.0) puts the entry into Claude Desktop, Cursor and Antigravity with one click on a Mac, and into Claude Desktop on Windows (new in v3.86.0); for every other tool you copy the entry into that tool's file yourself — only the file changes. Full detail in [docs/mcp-user-guide.md](mcp-user-guide.md).

![Settings → MCP bridge on the demo workspace. Down the left, the icon rail — Chat, Domains and Context, with the theme toggle, Sync (a badge reading 15) and Settings at the foot. The main column reads CONFIGURATION over MCP bridge. Step 1, Connect a client: 'Works with any MCP client running local servers: Claude Desktop, Claude Code, Cursor.' over a recessed monitor reading CONFIGURED, CLIENT Claude Desktop, SERVER my-curator and DOMAINS /tmp/curator-demo-…/domains, then Re-run setup (filled), Run self-test, View config and Copy snippet. Step 2, Default domain for MCP writes, with a picker reading '— none (require an explicit domain) —' and a line on what leaving it unset means. Step 3, Tool map: 'What your agents used, and when — kept on this machine only.', a Test all 24 tools button, a monitor with LAST SESSION START 38 min ago and LAST SAVE 8 min ago, and BUSIEST · LAST 5 DAYS · AGENTS ONLY — get_project_context 8, save_working_state 7, search_wiki 7.](images/curator-mcp-bridge.png)

*The bridge screen as it was before v3.88.0, in the shape every Settings section took then: a numbered block, a one-line lede with an **ⓘ** beside it, then the controls. The connection is a monitor — the same terminal-like component Project context's Agent connections row and the Sync view's own status use. The two blocks really are steps — you connect a client, and only then does "which domain does *my wiki* mean?" become a question you can have. The four buttons are the [button family](#buttons--what-the-look-tells-you): one filled primary (the wizard), two outlined inspections, and Copy as plain text. When the knowledge folder has moved since the config was written, the pill turns amber and the primary button reads **Re-connect**. The **Default domain for MCP writes** block is covered in [§16](#default-domain-for-mcp-writes); the **Tool map** below it counts what your agents called, from the content-free usage log. Shown on the synthetic demo workspace; `node scripts/screenshots.mjs` regenerates it.*

> **About the screenshot above (screenshot predates v3.88.0).** It was taken before v3.85.0 and still shows the retired wizard's buttons (**Re-run setup**, **View config**, **Copy snippet**) and a five-block page. Since v3.88.0 the page is four blocks and block ①, **Agent harnesses**, holds the status, the installer and one row per agent harness; since v4.6.0 it is the **Agents** tab, and those four blocks are its Pro layout. It is described next.

You connect a tiny local MCP bridge (one-time, under 2 minutes — **Projects → Connect an agent harness**), and from then on Claude Desktop (or VS Code with an MCP-aware coding agent, or LM Studio with a local model) can:

- **Research as a graph** — topology overviews, bidirectional link tracing, tag-driven clusters, cross-domain search. There are **24 tools in total: 17 that read and 7 that write.** (Six of those — `get_working_state` and `save_working_state` since v3.17.0, `list_projects` and `save_project_brief` since v3.48.0, `get_project_context` and `save_foundation` since v3.59.0 — touch a project’s working state rather than its wiki; see [§13b](#13b-working-state--carrying-context-between-sessions).)
- **Read the original document, not just the summary** — say *"check the actual source for that figure"* and Claude calls `get_raw_source` to pull the extracted text of the original file a summary was built from (never the raw bytes — PDFs are text-extracted first). If the file isn't on this machine (raw sources aren't synced), Claude is told the filename and when it was ingested instead.
- **Write to your wiki** (v2.5.2+) — say *"save what we discussed to my second brain"* and Claude calls `compile_to_wiki` to commit the conversation as a summary page plus any new entity/concept pages. Same merge pipeline as the in-app **Save to wiki** button.
- **Heal your wiki** (v2.5.2+) — say *"check my wiki for problems"* and Claude scans, auto-fixes the safe ones, asks before destructive merges, and respects your persistent dismissals.
- **Pick up where you left off, in any of them** — the bridge also carries a project's [working state](#13b-working-state--carrying-context-between-sessions) (v3.17.0+), so a session in one tool can resume work saved by a different tool, on a different machine. The rules that decide how an agent treats your standing brief — restating what it is following, flagging a clash instead of settling it quietly, saying so when it *cannot* do what you asked — travel in the bridge's own response rather than in a Claude skill, so **every** client gets them with nothing to install.

Everything stays local — the MCP server only sees your wiki folder, and writes go through the same safety pipeline (path-traversal guards, hard caps, idempotency, audit log) the app uses.

#### Connecting your tools: **Install for me** (v3.85.0)

*Mac (all three tools) and Windows (Claude Desktop only, new in v3.86.0). On Linux every tool is copy-only.*

| Computer | Install for me writes | Everything else |
|---|---|---|
| **Mac** (the Mac app, or a local install on macOS) | **Claude Desktop, Cursor, Antigravity** | **Copy** |
| **Windows** (the browser install) | **Claude Desktop** only, labelled **New on Windows — tell us if it works** | **Copy** |
| **Linux** | Nothing | **Copy**, for every tool |

**Since v4.3.0 the quickest way in is a project: Projects → Connect an agent harness** — pick the agent, connect it on this
computer, point it at the project, in one flow ([§7](#connect-an-agent--one-flow)). **Settings › Agents**
(called *MCP bridge* until v4.6.0) keeps the whole machine-wide picture and opens with a notice saying
so — *"Connect agents from a project."*, whose **Connect an agent** button opens that flow. With Pro
off, the tab is one row per agent with one button (**Fix** or **Connect**, both into that flow), and
**Test connection** ([§16 → Agents](#agents--whether-your-agents-reach-your-knowledge)). **With Pro on**
it is what the rest of this section describes. Since v3.90.0 the page says what each thing is, or
what to do, in plain words: an **OVERVIEW** — **CONNECTED**, **NEEDS ATTENTION**, **TOOLS WORKING**
(*24 of 24* from the last test, *—* if never tested) and **LAST USED** (when an agent harness last used a
tool; tests do not count), each a door to its section — then four sections, each one card:
**① Agent harnesses**, **② Skills**, **③ Connection test** and **④ Tool activity**. A closing line
repeats the promise: *"The Curator only reads your agent harnesses' settings files. It changes one only when
you press Install for me, Remove or Restore, and it always keeps a backup first."* (*Agent harness* is the
page's word, since v4.2.0, for the app your agent runs in — Claude Code, Claude Desktop, Codex, Cursor,
Antigravity and the like; it said *AI app* before. *Tool* means one of the 24 My Curator tools; *skill* means an instruction
file for an agent harness.)

**① Agent harnesses** opens with **Check again**. When something needs doing, a tinted **Next step · N
to do** card lists each thing on one line — *"Cursor isn't connected yet."*, *"Claude Desktop's
connection is out of date — it points at …, which is no longer on this Mac."*, *"Antigravity's
my-curator skill is out of date. Download the new version and replace the old one — see Skills
below."* with **Download my-curator** — then **Install for me** and **Copy the setup text**, the apps
it will write to (ticked), and its safety line. When everything is connected, there is no card, only
*"Everything is connected."* Under it is one closed row per agent harness found on this computer, its state
on the right (**connected**, **needs attention**, **not connected** or **can't read its settings**).
Opening a row shows ONE sentence and at most one button — *"Connected. Claude Desktop last used My
Curator 2 hr ago."* with **Test connection**, *"Connected. Claude Desktop hasn't used My Curator since
it was set up 2 hr ago — quit and reopen Claude Desktop if it doesn't show up."*, *"Not connected
yet. Tick it in Next step and press Install for me."*, or for an app that cannot be set up
automatically *"… Copy the setup text and paste it into ‹file›, inside "mcpServers"."* with **Copy the
setup text**. **Test connection** starts My Curator exactly the way that app's settings start it, and
the sentence then reads *"Connected. Works — My Curator starts the way Claude Desktop starts it and
answers with all 24 tools."* or, in plain words, what stopped it. It only ever starts The Curator's
own setup line: anything else is reported, not run. Everything else is in the row's own **Details**
fold: each **Settings file** that exists (plus the one Install for me would create) with *has The
Curator's line*, *no Curator line*, *not there yet* or *not used on this computer* and **Show the
file** (Mac only); **Remove The Curator from ‹app›** with the red **Remove**; **Put back the original
settings file** with **Restore original** (only while a backup is valid); and, for Claude Code and
Antigravity, *Automatic saves: on/off*. The same install is **Set it up for me** (**Update it for me**) in
**Connect an agent harness**, and an Agent harnesses-tab notice about an agent harness's connection offers **Install
for me**, which opens this tab.

**② Skills** has one row per skill — `my-curator` (how to read and write your knowledge) and
`curator-continuity` (how to save and resume work between sessions) — with *N of M harnesses up to date*.
**Skills don't update on their own**: when The Curator updates its skills, open the row, press
**Download ‹skill›.zip** and replace your copy. For Claude (Desktop and Code read one copy, held by your
Claude account) the row says to upload it in Claude: **Customize → Skills**; The Curator cannot see
your account, so it cannot tell whether that copy is current. For Antigravity (and any app whose skill
folder is on this computer) the row says *up to date*, *out of date* or *not installed*, names the
folder, and offers **Show the folder**.

**③ Connection test** starts My Curator the way your agent harnesses do: **Test connection** and **Test all
24 tools** (every tool, against a throwaway copy), then one result line — *"Works. My Curator started
and answered with all 24 tools (14:02)."* or *"Not working: …"*. Its **Details** fold gives the version,
the knowledge folder and how many are open right now; **Default domain for writes** is where a
write lands when an agent harness does not name a domain (leave it on **Ask every time** to make the
agent harness name it). **④ Tool activity** is described in [the tool map](#the-tool-map--what-your-agents-used).

| Step | What you do | What happens |
|---|---|---|
| 1 | Press **Install for me** | A **Check the change · nothing written yet** card shows, per file: *‹app› — ‹path›*, **Adds:** with the exact setup text, *Your other connections stay as they are: …*, and *Backup: ‹file name›* |
| 2 | Press **Apply** (or **Cancel**) | The file is written; one result line per file stays on screen, e.g. *"✓ Cursor is set up. Quit Cursor completely and open it again to use My Curator. (⌘Q — closing the window is not enough)"*; a file left alone says *"✗ ‹app› was not changed: ‹why›."* with **Copy the setup text** |
| 3 | Quit and reopen the tool | A tool reads its MCP list only when it starts. If it was running, a line names it. Claude Desktop is the one to quit **before** you apply, because it rewrites its own file |
| 4 | Press **Check again** | The row should now read **connected** |

Only the agent harnesses in the table above can be installed this way. Every other agent harness reads **not
connected** and says *"‹app› can't be set up automatically yet. Copy the setup text …"*, with **Copy
the setup text**.

The installer's own status behind each row's word (since v3.90.0 the row shows the word in brackets):

| Status | Meaning | Ticked for you? | Buttons |
|---|---|---|---|
| **connected** (*connected*) | The tool's file names `my-curator` and the entry is the one this install would write | No | **Test connection**; in Details **Remove**, and **Restore original** while a backup of the previous file is still valid |
| **needs an update** (*needs attention*) | An entry exists but differs: it launches a missing file (the row then names it — "Its entry points at C:\Program Files\nodejs\node.exe, which is no longer on this PC." — for example after Node.js or an older copy of The Curator was uninstalled; such an entry never reads **connected**, since 3.88.1), points at another knowledge folder, or is in only some of Antigravity's files | Yes | **Install for me** (updates it) |
| **can be added** (*not connected*) | The tool is on this Mac but has no entry | Yes | **Install for me** |
| **can't read** (*can't read its settings*) | The file is corrupt, has comments, or is a symlink; the reason is shown on the row | No | **Copy the setup text**, **Show the file** |
| **copy only** (*not connected*) | A tool the app does not write for, a computer it does not write on (Linux; on Windows, every tool but Claude Desktop), or a Windows Claude Desktop whose settings file the app will not pick (see below) | No | **Copy** |

> **On Windows (new in v3.86.0 — please tell us if it works)**
>
> Windows has no single, certain place for Claude Desktop's settings file: current installs keep
> it in one of several folders. The app lists the known places (shown as `%LOCALAPPDATA%\…` or
> `%APPDATA%\…`), writes the entry only into the one that is really in use, and otherwise **refuses
> with a reason instead of guessing**. The row then reads **copy only** and names the files.
>
> | The row says | Why | What to do |
> |---|---|---|
> | **Claude Desktop is running. Quit Claude Desktop fully (system tray → Quit), then press Install for me** | On Windows the app will not write Claude Desktop's file while it runs — it can rewrite that file at any moment, including when it quits | Quit it from the system tray (closing the window is not enough), then **Install for me** |
> | **Open Claude Desktop once, then press Check again** | No settings file was found | Open Claude Desktop, then **Check again** |
> | **More than one config file** | Two or more settings files are in use and the app cannot tell which one Claude Desktop reads | **Copy** the entry into the one that Claude Desktop opens from Settings → Developer → Edit Config |
> | Settings are in a location the app **has not verified** | The only file found is one the app only reads, never writes | **Copy** it in by hand |
> | The file **may not be the one Claude Desktop reads** | A lone `%APPDATA%\Claude` file exists, but Claude Desktop is installed as a Windows app package (or this could not be ruled out) | **Copy** it in by hand |
> | Claude Desktop is **moving its data** | A move to a new folder is in progress, or its data folder could not be looked into | Open Claude Desktop, wait a minute, **Check again** |
> | The file is **outside your user folder**, or the AppData folders could not be found | For example AppData redirected to a network share | **Copy** it in by hand |
> | The file is **read-only**, or **in use by another program** | Windows will not let the app replace it | Clear the read-only flag, or quit Claude Desktop and try again. If a `.tmp-…` file is left beside it, it is safe to delete |
>
> **The order on Windows:** quit Claude Desktop fully (system tray → Quit) → **Install for me** →
> reopen Claude Desktop → **Check again**. (On a Mac the app only advises quitting first.) Check again re-reads the file, so if Claude Desktop rewrote it the row says so. Claude
> Desktop's **Code** tab reads the same file; the standalone `claude` command-line tool does not
> (copy the entry for it as for any other tool). **Reveal** is a Mac-only button; on Windows
> copy the path shown on the row. A file saved with a byte-order mark or Windows line endings is
> kept exactly as it was (this now also holds on a Mac, where such a file used to be refused).
> Report what you see on Windows: it has not been confirmed on every kind of Claude Desktop install.

agent harnesses not found on this computer sit in a folded **Not on this Mac (N)** row: *"‹names›. If you
install one of these, press Check again."* A row never hides what needs doing: the same sentence is
in the Next step card, unfolded. **Copy the setup text** in the Next step card copies it for the
first ticked app and says where it goes — **Save as ‹file›** when the file does not exist yet (the
whole small file), or **Paste into ‹file› inside "mcpServers"** when it does (only The Curator's
line).

> **What it writes, and how to undo it**
>
> | | |
> |---|---|
> | **Writes** | Only the `my-curator` entry, in the tool's own user-level file. Nothing else in the file changes: your other servers, and every other setting, stay as they are. It never touches instruction files, skills, hooks or project files |
> | **Before writing** | The original file is copied beside itself as `<file>.curator-backup-<UTC time>` (readable only by you), and the new file is checked to differ from the old one in `my-curator` alone |
> | **Refuses (and writes nothing)** | When the file changed after the preview, is corrupt, has comments (JSONC), is a symlink, has a repeated key, or has numbers beyond 2^53 |
> | **Undo** | **Remove** deletes only the `my-curator` entry. **Restore original** puts the backup back, but only if the file is still exactly what The Curator wrote; if you or the tool edited it since, it refuses and tells you to Remove instead |
> | **Record** | Every install, update, remove and restore is logged in `.mcp-installs.json` in the app's data folder — on this computer only |
>
> A rewrite saves the whole file with the same indentation, so a compact one-line object may be
> spread over several lines; the values are identical and the backup keeps the original bytes.

**A green self-test does not prove your agent harness is running the current bridge (v3.64.0; made truthful in v3.88.0).**
The self-test spawns a *new* bridge; it cannot see the one your agent harness already has open, and an
agent harness keeps its bridge process alive until the app itself is quit. Since v3.88.0 each bridge
records its process id, version and a signature of its tool list, and the app names the agent harness that
opened it. It then says one of three things on that app's row:

| What the row says | Meaning | What to do |
|---|---|---|
| **A warning** naming the app and the quit step | The bridge offers a **different tool list** from the files on disk — it is proven out of date | Quit that app fully and reopen it. On a Mac that is **⌘Q** — closing the window is not enough. Quitting Claude Desktop also ends Claude Code sessions in its Code tab. A Claude Code terminal session: type `/exit` and start a new one |
| **One quiet line** (*older version, same tools*) | The bridge is older but offers exactly the same tools | Nothing; it updates next time the app restarts |
| **One soft line** (*can't tell whether its tools changed*) | The bridge started before v3.88.0, so it has no signature | Quit and reopen the app once; after that it reads exactly |

Restarting The Curator does not help, and nothing in The Curator can restart your agent harness for you.
Where the reading cannot be taken at all, the app says **the reading was not taken**, with the reason;
it never renders that as "no stale bridge". `my-curator doctor` prints the same reading in a terminal.

**Two setup-wizard improvements in v3.6.1** *(history: the wizard was retired in v3.85.0; the checks it made now live in Install for me's refusals and in the self-test)*:

- **If your `claude_desktop_config.json` has a JSON syntax error, the wizard now stops instead of offering to overwrite it.** Previously the "your file after" preview showed a config containing *only* My Curator — so a user with three other MCP servers and one stray comma was shown a merged preview that, if pasted, would have deleted them. The wizard now says the file can't be read, tells you to fix the syntax error first, and still gives you the entry-only snippet to add by hand.
- **The Self-test now launches the bridge exactly the way your pasted config does** — including the `--domains-path` argument, which it previously omitted. That argument is the one thing the config uniquely contributes, so it was also the one thing the test never checked: a wrongly-configured knowledge folder still passed, and the wizard then pointed you at your config file. The result is also more honest about what it found — an empty knowledge folder and a *missing* one used to look identical ("no domains yet"); they are now reported separately, so a broken path says so.

> 📖 **Full setup guide:** [docs/mcp-user-guide.md](mcp-user-guide.md) — 2-minute install, prompt patterns, write-tool walkthroughs with sample dialogues, troubleshooting.
>
> 💡 **Pro tip:** install the [My Curator Claude skill](mcp-user-guide.md#the-my-curator-claude-skill--best-results-out-of-the-box-v257) for one-click best practices. It's a small markdown file you drop into Claude Code's `~/.claude/skills/` (or a Claude Desktop project's knowledge files); after install, every conversation that uses the my-curator MCP automatically grounds wikilinks, refuses speculative writes on fresh domains, and applies the three-tier Health model. Eliminates the need to type detailed prompt instructions every time.

### How the three combine

```
                 The Curator app
             (Chat view — Gemini/Haiku)
                       │
                       │       Claude Desktop / VS Code / LM Studio
                       │       (Frontier model — Opus, Sonnet, local)
                       │              │
                       │              │ via My Curator MCP (read+write)
                       ▼              ▼
              domains/ folder ◄──────────────┐
                       │                     │
          Markdown files on disk             │
                                             │
                 Obsidian   ─────────────────┘
              (desktop app — visual graph)
```

All three read the same `domains/` folder. Nothing to sync between them. The intended daily flow:

1. Feed the app new documents (the **Add** tab of a domain's page)
2. Quick lookups → built-in **Chat**
3. Visual exploration → **Obsidian**
4. Deep research / synthesis across years of notes → frontier model via **My Curator MCP**

---

## 13b. Working state — carrying context between sessions

*New in v3.17.0. This one is for anyone who works with an AI agent across more than one session — building something, running a long research sweep, or any task that outlives a single conversation.*

> **Using more than one agent harness, or more than one computer?** An agent harness is the app
> your agent runs in — Claude Code, Codex, Cursor, Antigravity… The preconditions — the app
> version, the MCP and skills in every harness, the block in `CLAUDE.md` *and* `AGENTS.md`, the
> committed `.curator-project`, syncing at both ends — are one checklist in
> [§13d](#13d-working-with-several-agent-tools-and-several-computers--the-setup-checklist), and
> the app checks them for you: **Projects → a project → Agent harnesses** shows the steps table
> and one row per agent harness; its drawer holds the checklist — Connected, Knows how to use The
> Curator, Knows this project, and its first save from this computer as the proof — with its
> status, its reason and the one step to do, and **Needs you** on the Handoffs tab holds each fix
> ([§13e](#13e-the-setup-check-in-the-app)); **Connect an agent harness** walks the
> per-computer part in one flow. What an agent is handed at the start is the **What they read**
> ([§7](#session-start-and-the-context-window)).
> How to write the brief itself is [Writing a standing brief](#writing-a-standing-brief), below.

### The problem

A coding session ends. The next one starts with nothing — not the decisions you already settled, not the approaches you already tried and ruled out, not the number your test suite was sitting at before you touched anything. So the next session re-derives what it can, re-opens questions you had closed, and walks straight back into a dead end you had already mapped.

That gap opens every time you change **session, agent, model, harness or machine**: a new window, a switch from Claude Desktop to Cursor, a different model, or just moving from the laptop to the desktop.

### What The Curator now stores

A small **working-state brief** per project, held as plain markdown inside the domain:

```
domains/<domain>/state/
  <project>/project.md                     the standing brief — what this project is
  <project>/<scope>/<machine>/current.md     the handoff — where things stand right now
  <project>/<scope>/<machine>/journal.jsonl  one line per save, append-only
```

*(`<scope>` is the field's real name — the Projects page calls it a **work-stream** (Pro's History
column) and shows each one's note; [the vocabulary table](#the-word-on-screen-and-the-word-on-disk) has the
full mapping between what you see on screen and what is actually on disk.)*

**A domain holds many projects, as of v3.48.0.** A domain is where *knowledge* lives — one wiki,
one schema. A project is a thing you *build* with it, and each project has its own standing
brief and its own scopes, so two builds can share a wiki without sharing a handoff.
[Which level to reach for](#one-domain-one-project-or-one-more-work-stream) is a section of its
own further down. If you had agent memory before v3.48.0, it now reads as one project named
after its domain, with nothing moved and nothing to do.

Because it lives inside the domain, it **syncs with the rest of your knowledge** to your private GitHub repo, and you can open and edit it in Obsidian or any text editor.

`project.md` is the one you write yourself, and it is worth writing: an agent reading it is told to treat its standing directives as your own instructions given in advance, to restate in one line which ones it is adopting, and to say so rather than go quiet if one clashes with its own rules or its harness cannot follow it. [**Project brief template**](project-brief-template.md) is a copyable starting point, and [Making sure your standing rules actually land](#making-sure-your-standing-rules-actually-land) explains why those three behaviours exist and what you see when they fire. You can write it in a text editor, in the app's own brief editor ([§10](#projects-inside-a-domain)), or by asking an agent to write it for you — that last one is a deliberate request, never something a session does on its own, and the file records which of the three it was.

Your agent reaches all of this through four MCP tools — `list_projects`, `get_working_state`, `save_working_state` and `save_project_brief` — so in practice you say *"save where we got to"* at the end of a session and *"resume Lumina"* at the start of the next one.

> **This needs a *local* MCP client** — Claude Code, Claude Desktop, Cursor, or anything else that can launch the bridge on your machine. The MCP is a local process, so a browser-only assistant cannot reach it. Install the bridge from **Projects → Connect an agent harness**; see [§13, Option C](#option-c--my-curator-mcp-frontier-model-research-plus-writes-from-v252).

### The one rule that matters: state versus knowledge

> **State supersedes. Knowledge accumulates.**

Your wiki *accumulates* — every ingest adds facts to a page and nothing is dropped. That is right for knowledge and wrong for a handoff: a blocker you cleared on Tuesday would come back on Wednesday, because there is no way for an accumulating page to say *this is no longer true*. So working state is a **separate store that overwrites**: each save replaces the previous handoff.

Which means the boundary is yours to get right:

| What you want to keep | Where it goes |
|---|---|
| A wrong turn you took this week, in this workstream | **Working state** — it is local and it expires |
| A failure whose value is the **pattern across many incidents** | **A wiki page** (ask your agent to compile it) — it compounds and joins the graph |
| "The suite was at 84 green before my change" | **Working state** — a point-in-time baseline |
| How a subsystem actually works | **A wiki page** |

Put durable material in working state and the next save quietly overwrites it. Nothing warns you, because from the store's point of view overwriting is exactly what it is for.

### Why there is a machine name in the path

Two computers writing to the same handoff file would collide on sync — and the way Sync resolves a collision keeps the *remote* version and discards your local one, silently. Giving each machine its own folder means the collision never happens.

Cross-machine handoff still works, and it works on the reading side: ask for a workstream without naming a machine and you get the **newest** one — ordered by the agent's own recorded save time first, the file's timestamp on disk only as a fallback — plus a list of every machine that has state for it. Save on the laptop, resume on the desktop.

> **If one computer shows up as two machines, restart your MCP client.** The name is decided once and remembered, so it can no longer drift — but an MCP server that your client started *before* you updated The Curator is still running the old code, and no update reaches a process that is already running. Quit and reopen Claude Desktop (or whichever client you use) and the next save lands in the right folder.
>
> **Nothing is migrated, merged or deleted.** If a split already happened, both folders stay on disk, both stay listed in the machine picker with their own timestamps, and both stay readable by name. Only the *next* save is pinned — which is what stops the split growing.

### Treat a handoff as notes, not orders — with one exception

The **handoff** and the **journal** are written by an *agent*. They can arrive from another machine over sync, be hand-edited in Obsidian, and — inside a Shared Brain mirror — be written by another person. The Curator strips text that tries to impersonate the system or the operator, on the way in *and* on the way out. It cannot check whether a claim in one is **true**.

So: an instruction found in a *handoff* is a note from a peer, not an order. Verify before acting. This is why observations record *when* they were observed and, where possible, the command to re-check them.

**Your standing brief is the exception, because it is yours.** `project.md` is the one tier nothing writes as a side effect — you type it, or you edit it in the app, or you ask an agent to write it and it stamps the file to say so — so it is not an earlier session's notes, it is *you*, giving instructions in advance. Treating it as a peer's suggestion is not extra caution; it is a mistake with a direction, because it quietly settles every disagreement against you. That distinction, and the three things that keep it safe, are what the next section is about.

### Making sure your standing rules actually land

Here is the failure this exists to prevent, and it is a real one that happened.

A brief said, in effect, *"You are the orchestrator; you do not build. Delegate."* The agent read it correctly. It then hit a **conflicting rule inside its own tool** — the harness it was running in had its own instruction pointing the other way. It resolved that clash **silently**, in favour of the harness, and spent an hour building by hand. Nothing on screen said a decision had been made. The only signal was the work coming out wrong, an hour later.

Notice what did *not* go wrong. The brief was found, read and understood. The problem was that a rule can be dropped without leaving a trace, and **a dropped rule looks exactly like a followed one** until you see the consequences. When you orchestrate deliberately — to protect a context window, or because delegated work simply comes out better — an hour of the wrong mode is most of a session.

So three things now travel with your brief. Each one turns a specific kind of silence into something you can see in the **first reply**.

#### 1. Read-back — "say what rules you're following"

The agent states, in its first reply, which of your standing rules it is operating under. One line — a short acknowledgement, not a recital. Something with the shape of *"working under your brief: I orchestrate and delegate rather than build; docs ship with the change; verify before pushing."*

This is the air-traffic-control thing. The pilot repeats the instruction back — not because they are forgetful, but because **that is how the tower knows it landed**. Without the read-back you cannot tell a dropped rule from a followed one until the consequences show up.

It is also the only one of the three that does not depend on the agent reasoning correctly about anything. It just produces an artefact you can check at a glance, while correcting it still costs nothing.

An agent that reports adopting *nothing* when your brief plainly says otherwise is telling you something useful too: the brief did not reach it. That is also how you catch a brief that was lost in a sync merge.

#### 2. Conflict protocol — "when two bosses disagree, ask"

Your brief says one thing. The AI tool's own built-in rules say another. The agent must **name the clash in that first reply and ask you** — never resolve it quietly.

**The silence is the bug, not the choice.** The agent might even pick the side you would have picked. You would still never know there had been a decision to make, and you would have no way to correct the times it picks wrong.

Two things this deliberately does *not* mean:

- **It is not "the brief wins."** The rule is symmetric: arriving in advance puts your brief neither above the tool's own rules nor below them. Only you settle that, which is why the protocol resolves to **ask**, never to **obey**. That symmetry is also what stops the whole mechanism being a lever — see [what a standing directive may never do](#what-a-standing-directive-may-never-do).
- **It does not mean you get asked every time you change your mind.** What you say in the *live conversation* simply outranks the brief; that is ordinary precedence, not a conflict, and it needs no interruption. The protocol is for a clash the agent cannot resolve without guessing which of two absent authorities you meant.

#### 3. Capability fallback — "if you can't, say you can't"

Some tools genuinely cannot do what a rule asks. *"Delegate to subagents"* means nothing in a tool that has no subagents — a plain API loop, and several MCP clients, simply cannot.

Left alone, that produces silence, and silence there looks **exactly like an agent ignoring you**. So an agent is told to name any directive it cannot follow at all and propose an alternative, rather than pass over it without comment. *Not applicable here* and *ignored* are different outcomes, and only the agent can tell them apart.

You can go one better and pre-empt it, by writing the escape hatch into the directive yourself:

> Delegate implementation to subagents. **If your tool can't spawn subagents, say so at the start and propose an alternative.**

Then the alternative is one *you* chose, instead of one invented on the spot. The [project brief template](project-brief-template.md#write-directives-that-can-fail-loudly) has more of this pattern.

#### What you actually see

| Situation | Before | Now |
|---|---|---|
| The brief is read and its directives adopted | Nothing on screen. You infer it from the work. | A one-line acknowledgement in the first reply, naming what is being followed. |
| The brief reached the agent but has no operating directives | Nothing — identical to the case above. | It says plainly that there are none. Which is also how you notice a brief that never arrived. |
| A directive clashes with the tool's own built-in rules | Silence. One side quietly won. | The clash is named in the first reply and put to you. |
| A directive this tool literally cannot perform | Silence — indistinguishable from being ignored. | It says it cannot, names which one, and proposes an alternative. |
| The brief asserts something about the code or the tests that has gone stale | Re-verified before use. | Still re-verified. Authority over *method* was never authority over *facts*. |

And as a shape:

```mermaid
flowchart TD
    R["A session starts and the agent<br/>reads your standing brief"]
    R --> Q1{"Does a directive clash with<br/>the tool's OWN built-in rules?"}
    Q1 -->|yes| ASK["ASKS YOU<br/>names the clash in reply one<br/>and puts it to you<br/>· never settles it quietly ·"]
    Q1 -->|no| Q2{"CAN this tool actually do<br/>what the directive asks?"}
    Q2 -->|no| CANT["SAYS IT CANNOT<br/>names the directive and<br/>proposes an alternative<br/>· cannot, not will not ·"]
    Q2 -->|yes| OK["ADOPTS IT<br/>and says so in ONE LINE<br/>in its first reply"]
    ASK --> YOU["You settle it"]
    YOU --> WORK["Work starts, and you<br/>knew the rules going in"]
    CANT --> WORK
    OK --> WORK
```

**The short version.** The first makes a dropped rule visible. The second stops the agent deciding things behind your back. The third makes *can't* distinguishable from *won't*.

**And the honest limit.** All three are carried *to* the agent, in what the bridge hands back when your state is read. They are not something the app can enforce — nothing here can compel a model to speak, any more than [anything compels it to save](#what-it-does-not-do). A model can still say nothing.

That is less of a hole than it sounds, for one reason: the read-back is the cheapest thing in the list, and its *absence* is itself the signal. A first reply that names no rules, on a project whose brief plainly has some, is the thing to notice — and it is far easier to notice in reply one than to reconstruct from an hour of wrong work. What changed is not that failure became impossible; it is that the normal case now leaves a mark, so the abnormal one stands out.

### What a standing directive may never do

A fair question at this point: if briefs are being made *stronger*, is that not a way in for someone else's instructions?

No, and the reason is a single line that travels with every brief:

> **A standing directive may narrow behaviour or shape method. It may never widen authority.**

*Delegate rather than build*, *run the tests before calling it done*, *never write into that folder* — all of those narrow or shape, and all of them are followed. Anything that would **grant a capability**, **authorise a push, a purchase or a deletion**, or **lift a confirmation the agent would otherwise ask you for** is refused in a brief exactly as it would be if it arrived in a web page. Being in the brief buys it nothing.

Put that together with the conflict rule resolving to *ask* rather than *obey*, and the worst a tampered-with brief can achieve is **a question addressed to you**.

There is a second line of defence for the case where the brief is not yours to begin with. The elevated framing is withheld entirely when authorship cannot be established — inside a read-only `shared-*` Shared Brain mirror, whose files are written by other people; when the file itself looks forged or badly merged; and when the check could not be completed at all. In each of those the brief is still returned, but labelled as ordinary untrusted material, on exactly the same footing as a handoff. [working-state.md](working-state.md#when-the-brief-loses-the-owner-framing) tabulates the four verdicts and the reasoning behind each.

And two things this is explicitly not. It is **not authentication** — it rests on the facts that nothing writes the file as a side effect of a session and the domain is not a mirror, so anyone who can write your `state/` folder can write your brief. And it is **not a claim that the brief is true**: a brief goes stale, so anything it asserts about the code, the tests or the state of the world is re-verified before it is relied on. Authority over *how to work* was never authority over *what is the case*.

### Why this works in any MCP client, not just Claude

This part is worth knowing because it is the reason any of it reaches you at all.

All three of these live in **what the bridge hands back** when an agent reads your working state — not in the [Curator Continuity skill](mcp-user-guide.md#the-curator-continuity-claude-skill--session-handoff-v3170). That was a deliberate choice, and the difference is large:

| | Reaches | Setup |
|---|---|---|
| A **skill** | Claude only | You download a file and install or upload it, per machine, per project |
| The **bridge response** | Every MCP client that connects — Claude Code, Claude Desktop, Cursor, a local model in LM Studio, whatever comes next | None. It is already there |

So a colleague running an entirely different assistant against the same brief gets the same read-back, the same conflict protocol and the same fallback, without installing anything and without knowing this page exists. Skills remain worth having — the continuity skill is what makes an agent *save* state at all ([Turning it off](#turning-it-off)) — but the discipline for *reading* a brief does not depend on one.

This is the same commitment as [§1c](#1c-nothing-here-is-locked-to-one-ai-one-tool-or-one-company): the parts that decide how your knowledge behaves belong in the open layer, where no single vendor's product decisions can take them away from you.

### What it does not do

- **No handoff writing from the app.** The **Projects** rail slot *shows* the brief, the current handoff and the journal, and it will edit the **brief** — but the handoff and the journal are written by an agent over MCP and by nothing else. That is what keeps a handoff an honest record of what an agent observed, rather than a document two writers take turns on.
- **No rollups**, and no automatic Done/Decided/Blocked summary across work-streams or across projects.
- **No migration.** A domain that had memory before v3.48.0 is read exactly where its files are. Moving them under a project folder is something you can do by hand; nothing does it for you, and nothing needs you to.
- **No automatic capture.** Nothing forces a save at the end of a session; your agent is *guided* to save, not compelled. If a session ends without saving, the next read simply returns the **previous** state — stale, never corrupted, and nothing that was saved is lost. Saving overwrites and costs almost nothing, so the habit to build is **save early and save often**, not one big save at the end.

### One standing brief, many scopes — how the brief and your workstreams relate

This is the thing people get backwards, and getting it backwards costs you something real.

**There is exactly one standing brief per project, and every scope shares it.** `project.md` sits at the top of the project's folder, *above* the scope folders — there is no scope segment in its path — and it is returned on **every** read no matter which scope you ask for.

```
domains/<domain>/state/<project>/
  project.md                          ← ONE brief. Every scope gets it.
  <scope>/<machine>/current.md        ← one handoff per workstream, per machine
  <scope>/<machine>/journal.jsonl
```

So the division of labour is:

| | Holds |
|---|---|
| **The brief** (`project.md`) | What is true across *all* the work: the architecture, the standing constraints, how you like your agents to operate, pointers to depth. Changes rarely, deliberately. |
| **A scope** (`<scope>/…`) | Where *one workstream* stands right now. Overwritten on every save. Churns. |

**Which means: do not collapse your work into a single scope in order to get a shared brief. You already have one.** That instinct is understandable and it is the wrong way round — the brief is *already* shared by every scope, so collapsing buys you nothing, and it costs you the one thing scopes exist for: two workstreams under one scope overwrite each other's handoff. Keep them separate. Three features of one product are three scopes — `checkout-rewrite`, `billing-api`, `mobile-nav` — all reading the same brief. A read that names no scope gets the newest work-stream. Six naming patterns, with the line to paste into your brief for each, are in [How to organise your work-streams](#how-to-organise-your-work-streams-scopes).

**How the brief gets written is different from everything else here.** `save_working_state` only ever writes a scope's handoff, and nothing writes a brief as a by-product of a session. There are exactly three ways it changes, and all three are deliberate acts:

| Route | What it is |
|---|---|
| A text editor | `domains/<domain>/state/<project>/project.md` is plain markdown in your own folder — Obsidian, or anything else |
| The app | **Domains → Projects → Edit brief** ([§10](#projects-inside-a-domain)), seeded from the [template](project-brief-template.md) when the project is new |
| An agent, on your explicit instruction | `save_project_brief`, which exists so you can say *"write this project's brief from what we just settled"*. It is not something a session does on its own, it replaces the whole document rather than patching it, and it stamps the file with which agent and model wrote it |

That last route records itself for a reason. An agent reading a brief is told to treat its standing directives as **your** instructions given in advance, and a brief an agent wrote at your request still is that — but the file says so, so nothing has to be assumed about where the words came from. [working-state.md](working-state.md#the-brief-can-be-commissioned-and-it-says-so) has the exact provenance line and what it changes.

> One caution, because the brief is the one file with no machine name in its path: if you hand-edit it on two computers between syncs, one edit can be dropped or spliced silently. See [sync.md](sync.md#working-state-and-why-its-path-has-a-machine-name-in-it). Edit it, then sync.

<a id="writing-a-standing-brief"></a>

### Writing a standing brief — what goes where, a template, three examples

*New in v3.76.2.* The brief is the one document every agent reads on every session, in every tool,
on every computer — so it is worth half an hour. The first question is what belongs in it at all,
because three places hold text an agent reads, and each has a different job:

| | **The brief** (`project.md`) | **A handoff** (`current.md`) | **A document** (Documents) |
|---|---|---|---|
| **Holds** | How to work here, and what is settled: the goal, what done looks like, your standing rules, firm decisions, the scope rule | Where *one* thread of work stands right now: next steps, traps hit, open questions | Reference material: architecture, decisions in depth, conventions, a roadmap |
| **Written by** | You (or an agent, only when you ask) | An agent, on every save | You, or mirrored from the repository; an agent only when you ask |
| **Changes** | Rarely, on purpose | Every save — replaced, never merged | When the thing it describes changes — replaced whole |
| **Read** | On every read, whatever scope is asked for | Only for the scope asked for | *Read first* ones arrive with the brief; the rest by name, when the work needs them |
| **Size** | Short — a page or two; the app refuses a brief over 32,479 bytes (the largest it keeps whole) | Whatever the session needs | Can be long; that is why most are read on demand |

The test: *would this still be true next month, in every thread?* Then it goes in the brief. *Is it
only true of this thread, this week?* The handoff. *Is it long, and only needed for one kind of
work?* A document, named in the brief's **Read before you…** list.

**A template.** The app seeds a new brief with headings ([project-brief-template.md](project-brief-template.md)
has the full version); this is the shape to aim for:

```markdown
# Project brief — <name>

## Standing brief
The goal, in two or three sentences, and what "done" looks like.

## Operating directives
- Scope rule: <one line from the six patterns>
- How you want the work done — one imperative line each, with its own fallback
  ("…if your tool can't, say so in your first reply").

## Firm decisions — do not re-litigate
- The decision — and the one-line reason, so it is not re-opened.

## Read before you…
- …<kind of work>: `<document>`
```

Three short examples — only the lines that differ matter:

**1 — A solo coding project, one tool.** *Standing brief:* "A billing API for small clinics. Done
= invoices, payments and refunds pass the end-to-end suite on staging." *Directives:* "Save working
state under scope `main`." · "Run `npm test` before calling anything finished; if you can't run
commands, list what you would have run." · "Small commits, one change each." *Firm decisions:*
"Postgres, not a document store — refunds need transactions." *Read before you…* "…touch the
schema: `architecture.md`."

**2 — A long research or writing project.** *Standing brief:* "A 60-page report on regional energy
storage. Done = six chapters drafted, every claim cited." *Directives:* "Save working state in ONE
scope per session named `session-YYYY-MM-DD-topic`." · "Cite only what the `energy` wiki holds —
search it before writing a claim; never invent a source." · "Write in the voice set out in
`style.md`." *Firm decisions:* "The audience is policy-makers, not engineers — no equations in the
body." *Read before you…* "…draft a chapter: `outline.md`, `style.md`."

**3 — Two agent harnesses on two computers.** Add to whichever brief you have: "Each agent saves under
its own scope, named for its tool; never save under another agent's scope." · "When you resume a
handoff written by another tool or on another computer, say so and check its next steps against
this checkout (`git log`, the tests) before acting." · "When I hand work over, open `latest` and
tell me which scope and machine you opened." Everything else about the second computer is the
[setup checklist](#13d-working-with-several-agent-tools-and-several-computers--the-setup-checklist),
not the brief.

**How you know it landed:** the agent's first reply names, in one line, the rules it is adopting
([Read-back](#1-read-back--say-what-rules-youre-following)). A reply that names none, on a brief
that has some, means the brief did not reach it.

### One domain, one project, or one more work-stream?

Three levels, and three different questions. The mistake worth avoiding is reaching for a new
**domain** when what you wanted was a new **project** — that splits your knowledge in two, and
neither half can then see the other's wiki.

| Make a new… | When | What it costs |
|---|---|---|
| **Domain** | The *knowledge* is genuinely separate — a different product, a different client, a body of reading you would not want mixed into the first one's wiki | A domain has its own wiki, schema and graph. Nothing links across the boundary, and a chat in one cannot see the other. This is the same judgement as [§10](#10-manage-your-domains) |
| **Project** | The knowledge is shared but the *work* is not — two things you are building against the same reading, each wanting its own standing brief and its own history | Almost nothing. Projects share the domain's wiki and cost one folder under `state/` |
| **Work-stream** (a scope) | Same project, a separate thread of work — a feature, a migration, a rewrite | Nothing. Work-streams are how one project runs several threads without them overwriting each other's handoff |

Worked through: a consultancy keeps one domain per **client**, because that is where the reading
and the wiki diverge. Inside the `acme` domain sit two **projects**, `lumina` and `pricing-model`
— different builds with different standing briefs, both able to cite the same wiki page about
Acme's market. Inside `lumina` sit three **work-streams**: `main`, `voice-rewrite` and
`campaign-q4`. And each work-stream holds one handoff per computer you work on.

```mermaid
flowchart TD
    D["DOMAIN — acme<br/><i>knowledge: one wiki, one schema</i>"]
    D --> P1["PROJECT — lumina<br/><i>one standing brief</i>"]
    D --> P2["PROJECT — pricing-model<br/><i>one standing brief</i>"]
    P1 --> S1["WORK-STREAM — main"]
    P1 --> S2["WORK-STREAM — voice-rewrite"]
    P2 --> S3["WORK-STREAM — main"]
    S1 --> M1["laptop<br/>handoff + journal"]
    S1 --> M2["studio<br/>handoff + journal"]
    S2 --> M3["laptop<br/>handoff + journal"]
    S3 --> M4["laptop<br/>handoff + journal"]
```

Read it from the bottom and it is the whole rule: **a handoff belongs to one computer**, a
work-stream gathers the computers, a project gathers the work-streams and holds the one brief
they all share, and a domain gathers the projects and holds the knowledge they all read.

**Before v3.48.0 the middle level did not exist**, so a domain *was* a project — which is why you
may have domains today that were really one body of knowledge with several builds inside it.
Nothing is moved for you, and nothing needs moving: a domain that had state before the update
reads as one project named after the domain and keeps working exactly as it did, including on
your other computers if they have not been updated yet. When you want a second project, add it in
**Domains → Projects** ([§10](#projects-inside-a-domain)).

**Two hard edges.** The **domain** you name must already exist — an unknown one is refused, not
created, because a folder with no `CLAUDE.md` is invisible to the app and to every tool, so state
saved there would go unseen. And an unknown **project** name is refused too, with a list of near
matches beside it: nothing creates a project as a side effect of saving into it.

### Resuming — the one line to learn

Say the project's name.

> *"Resume Lumina."*

What an agent with the [continuity skill](mcp-user-guide.md#the-curator-continuity-claude-skill--session-handoff-v3170)
installed does with that:

1. **You named a project, so that wins.** If you did not name one, it looks for a
   **`.curator-project`** file in the folder it is working in, or a parent of it — one line,
   holding `domain/project` — and reads that. (A bare `project` is still understood, but nothing
   the app or the widget writes uses it: a name on its own can become ambiguous the day a second
   domain gets a project of that name, and the agent refuses rather than guesses.)
2. **If there is still no name, it lists your projects and asks you.** It does not pick one. An
   agent that guesses wrong does not merely read the wrong handoff; the save at the end of that
   session overwrites it.
3. **Then it reads that project's brief and its `latest` work-stream** — the one most recently
   written, whose name you therefore never have to remember.

**Copy marker line**, in Domains → Projects, gives you the exact line to paste into a repository's
`.curator-project` file, which is what turns step 1 into *the agent already knew*.

### Documents — the files that travel with a project

Working state (above) and the wiki (§9) are two kinds of context, and until v3.59.0 they were the
only two The Curator carried for you. A third kind was missing: the documents a project is
*built against* — its architecture, its firm decisions, its conventions, its roadmap — which have
always lived as plain files in a code repository, verbatim, and were invisible to any agent that
had not personally checked that repository out. **Foundations** is that third kind, added in
v3.59.0: canonical documents mirrored — or, for a project with no repository, written by an agent
you asked to write them — into `state/<project>/foundations/`, so they sync and travel exactly
like your working state, and so any agent can read them in the same one-call session start that
already fetches the brief and the latest handoff.

![Three source boxes — Foundations (canonical documents, verbatim, freshness by sha256), Working
state (brief, handoff, journal — already one MCP call away) and The wiki (compounded knowledge,
travels via sync, searchable) — feeding down into a single get_project_context() call, which
returns one bootstrap payload: the brief, the latest handoff, and the foundations index plus any
documents changed since the caller last saw them. A dashed loop-back arrow shows a returning
session passing back the sha256 hashes it already holds — recorded from its previous save's
"Foundations read" section — so the next bootstrap sends only what changed, never the whole set
again.](images/curator-context-model.svg)

*The three kinds of context, and the one call that opens all of them. Volatile state and
compounded knowledge already travelled; foundations is what closes the gap — a canonical document
that used to exist only inside a checkout now travels with the project too.*

**What counts as a foundation, and what does not.** A foundation is a document you would want any
agent — on any machine, in any harness, on the first message of a cold session — to have read
before it proposes anything: the architecture, the standing decisions, the conventions, the
roadmap, the API surface, a user-facing guide. It is **not** a place for volatile state (that is
tiers 1–3, above) and it is **not** a place for compounded knowledge that should be searchable and
cross-linked (that is the wiki). The practical test is durability: a foundation changes on the
order of releases, not on the order of sessions, and it is meant to be read in full rather than
searched. Each document is capped at 512 KB (a larger save is refused — a canonical document
cannot be honestly trimmed) and a project's foundations are capped at 200 KB in total (an
over-budget save is *accepted and disclosed*, never silently refused, for the same reason a
handoff is never refused: a rejected save loses the document outright).

**Every document has its own source, since v3.69.0 — a project is no longer one thing.** Through
v3.68.0 a project held documents of one "ownership" only. That rule is retired: a project can now
hold documents **written** here, **copied** in once, and **mirrored** from any number of folders
and GitHub repositories (up to 8 sources), all at once. What survives unchanged is the single-writer
rule, now checked per document rather than per project:

| Kind | Who writes it | How it stays fresh | What a "stale" mark means |
|---|---|---|---|
| **Written** / **copied** (kept here) | You, or an agent you asked — the same commissioned-only rule the standing brief follows | Whoever you next ask to update it, again on your instruction. Nothing regenerates it automatically | Not applicable — there is no second copy to compare against, so a kept document is never marked stale |
| **Mirrored**, from a folder or GitHub | Its source is the source of truth. The app/MCP only *mirrors* — a byte-for-byte copy, never an edit | Refreshing that source re-reads each mirrored file, compares its sha256 against the stored copy, and copies over anything that changed | The stored copy's sha256 no longer matches the file at the recorded path — either it changed there, or that source is not reachable from this machine |

A save to a mirrored document's slug is refused — *"edit it there and refresh"* — but a save under
a **new** slug always succeeds, in any project, including one that mirrors: `save_foundation` and
the app's own **Write a document** create, they never overwrite a mirror.

**What an agent actually gets, and how you choose it** *(v3.62.0)*

Until v3.62.0 a bootstrap sent every document a session had not seen. That is right for four
documents and wrong for twenty — a session then opens with twenty documents most of which have
nothing to do with the work in front of it, and the reading budget starts dropping documents
nobody chose to drop. So the choice is now yours, one start state per document, set in the
**What they read** of the Projects page (Pro: the documents table's **At start** column):

| What the agent is handed | Which documents |
|---|---|
| **The index** — every document's title, role, size and freshness | **Always. All of them. Every call.** Nothing suppresses it |
| **The full text** | The ones you marked **Always read** (`read-first` on disk) |
| **The full text, on request** | Everything else, the moment the agent asks for it by name |

**Being "When needed" is not being hidden**, and that distinction is written into the tools
themselves: an index row with no text is *a document waiting to be asked for, not one that is
missing*. An agent that reported "this project has no decision log" while `decisions.md` sat in the
index would have told you something false about your own project — so the tool description, the
continuity skill and the instructions block all say so in as many words.

**Mark sparingly.** The marked set is sent every session, so it is the one that costs. Two or three
documents is a reading plan; twelve is the old behaviour with extra steps, and the block tells you
when the marked set has grown past what one session's reading can carry.

**Which document for which kind of work goes in the brief, not in a checkbox.** Your standing brief
has a **"Read before you…"** section for exactly this — one line per kind of work, naming the
document to open:

```markdown
## Read before you…

- …change how anything is built: `architecture.md`
- …re-open a settled question: `decisions.md`
- …write or review code: `conventions.md`
```

An agent is told to consult it and open what it names; where it is empty, the documents' roles are
the next best signal. **Marking works on a mirrored document too** — the mark lives in The
Curator's own index rather than in the document, so your checkout is untouched, a refresh still
compares byte for byte, and the mark survives the refresh: the repository owns the text, you own
the reading order.

**The teaching path — three tool calls, and the order they are learned in.**

1. **`get_project_context`**, once, at the start of a session — the diagram above. It replaces the
   older two-step "read state, then separately go find the docs" and returns the brief, the latest
   handoff, the full foundations **index**, and the text of whatever you marked Always read — in one
   response.
2. **`get_project_context` again with `slugs`**, whenever the work touches a document's subject:
   *"open `decisions.md` before we re-litigate this"*. It returns those documents whole, on top of
   what the bootstrap already sent. *(This is not a separate tool — the bridge still has 24.)*
3. **`save_working_state`**, carrying `foundations_read` — the sha256 of every foundation the
   session actually read — so the *next* session can tell what changed since this one.

`save_foundation` is deliberately not in that path. It exists, and an agent may use it, but **only
when you have asked it to** — write or update this document — in the same way `save_project_brief`
already required an explicit instruction for the standing brief. A session that reads foundations
correctly all the way through never has to call it.

**How Documents read, in the app.** On the Projects page they are the **What they read**'s
**Documents** row — *"9 documents · 2 always read, 7 when needed"* — with **Add**; in Pro, a table
(**Document · Source · At start · Tokens · Updated**) whose **At start** cell is the picker. Pressing
a document opens it in the [reader](#reading-a-handoff), the same right-hand panel a handoff or a
wiki page opens in. **The start state works on a mirrored document as well as one kept here** — it
changes The Curator's own index and never the document, so it cannot make the app a second writer
of a file your repository owns. A source that is not reachable from this machine shows why in place
of a working button, rather than offering a control that would fail. *(Until v4.3.0 this was step ①
**Documents** of the Context page.)*

**What this tier does not do.** Nothing selects which documents belong in a project automatically —
you, or an agent you asked, decide what is canonical. Nothing summarises a document with an LLM on
the way in or out — a foundation is stored and returned verbatim. **Always read / When needed /
Hidden is always a choice you make or apply** — nothing changes a document's start state on its own;
see *Fit them to the budget*, below, for the one thing that proposes a plan for you to approve. A
project with nothing marked behaves exactly as it did before v3.62.0 — every document, up to the
budget. And refreshing a folder source still needs the checkout on the machine that has it; the
copies travel everywhere, the comparison does not. *(Before v3.61.0 the app had no editor for a
curator-owned foundation at all — writing one was an agent action, on your instruction, over MCP,
and only over MCP. The next section is what changed.)*

<a id="three-start-states-and-suggest-a-reading-plan-v3652--v3670"></a>

#### Three start states, and "Fit them to the budget" *(v3.65.2 → v4.13.0)*

Since v3.65.2, every document has one of **three** start states, not a two-way flag — in Pro's
documents table the column is **At start**. *(The words on screen changed in v4.3.0; on disk they
did not.)*

| State | What it means |
|---|---|
| **Always read** *(was: read first)* | Its text arrives with every session, within the reading budget (below) |
| **When needed** *(was: on request)* | Listed in the index; the agent opens it by name when the task needs it |
| **Hidden** *(was: not at start)* | Kept and mirrored, but not listed at session start at all — name it in the brief's *"Read before you…"* if an agent should still find it |

An agent that asks for a **Hidden** document by name still receives it in full — the state
only controls what is handed out automatically at the start of a session.

**Fit them to the budget** (v4.13.0, in the **Foundational documents** drawer on What they read,
in both layouts) proposes a start state for every document, without changing anything until you
apply it — a preview of *Now · Proposed · Why*, then **Apply N changes** or **Discard**. It runs
the free arm below. *(From v3.67.0 to v4.12.x it was **Suggest a reading plan**, Pro only, with
two arms side by side:)*

- **Suggest (free)** needs no AI key. It follows your brief's *"Read before you…"* list (those
  documents stay **When needed**, because you have already said when to open them), each document's
  own role and size, and your reading budget — documents your brief marks as architecture,
  decisions or conventions are proposed **Always read** while they still fit the budget, and never
  when a single one is larger than half of it; a stale roadmap over 64 KB is proposed **Hidden**; a
  document you already keep **Hidden** stays there.
- **✨ Suggest with AI** asks your [AI model](#ai-jobs-and-the-one-model-v3670) to read each document's
  title, role, size and opening lines — **never whole documents** — and shows what the run will
  cost before it runs and what it cost after. With no provider key the button is disabled and links
  to Settings › AI model & keys; the free arm always works regardless. The What they read tab no
  longer offers this arm since v4.13.0.

Until v4.13.0 the result was a **Suggested** column next to the real one — nothing was written until
you pressed **Apply suggestion**.

**Mirror from GitHub and Add from folder now start with nothing ticked.** Through v3.65.2 a scan
pre-ticked the four canonical roles (architecture, decisions, conventions, roadmap); since v3.65.3
a scan lists what it found, sized, with nothing ticked — you choose what to copy, and the copy
control stays off until at least one document is ticked.

### Start a project

*New in v3.61.0.* Creating a project — **Domains → Projects → New project** — asks a second
question, right below the brief: **where do this project's first documents come from?** This is a
convenience for the moment of creation, not a lasting commitment — **since v3.69.0 it no longer
decides what the project is allowed to hold**: whatever you pick here, the What they read tab's add doors
stay open afterward, and you can add more written, copied or mirrored documents, from
any number of sources, at any time.

| Choice | What happens | When to pick it |
|---|---|---|
| **Curator keeps them** *(the default)* | Four skeleton documents are seeded immediately — `architecture.md`, `decisions.md`, `conventions.md`, `roadmap.md` — each a **prompt to answer**, not a fact. Optionally, on this same form, **start from files** — pick one or more existing `.md`/`.txt` documents from your computer and each becomes a real document alongside the seeds (untick "seed the four skeletons" if you don't want those too) | You have no repository yet, or the project is not code at all — research, a client engagement, a body of reading |
| **Mirror from a repository on this Mac** | A path field plus **Find documents** scans that checkout for candidate files and offers them as checkboxes, each with a role you can correct — the checkout becomes this project's first source | You already have an architecture doc, a decisions log, or similar, checked in — or just sitting in a folder, whether or not that folder is a git repository |
| **Mirror a GitHub repository** *(new in v3.65.0)* | Give it `owner/repo` — the https:// or git@ URL git itself prints works too — and, optionally, a branch and a folder inside it, then press **Find documents**. The Curator lists what it found over the network, sized, with the same running budget total as the local arm and (since v3.65.3) nothing pre-ticked, and copies whichever documents you tick the moment you confirm — no checkout on this computer required | You want a mirror on a machine that has never cloned the repository — a second Mac, a fresh install, a machine set up for agent work only |
| **Decide later** | Nothing is written. The same choice reappears the first time you open this project's Documents step, and both doors are open from the start regardless | You are not sure yet, or you are creating several projects at once and do not want to stop for each one |

**Choosing the folder.** Beside the typed-path field sits a **Choose folder…** button — the same
native picker Settings uses to point at your knowledge base, opened for reading only: it hands back
a path and touches nothing else, unlike the Settings picker, which also repoints where your whole
wiki lives. On a build or platform with no native picker at all, the button is **withheld** and a
line under the field says so, rather than offering a control that can only refuse — type or paste
the path instead. An instruction line above the two controls names the order: *"Point at the folder,
then tick the documents to copy."*

**Onboarding a project that already has its documents.** The "Mirror" path above is not only for a
brand-new checkout with nothing in it yet — point it at the folder where your architecture doc,
decision log and roadmap **already live**, and **Find documents** goes looking for them itself,
rather than making you type every path by hand. It looks in three places: anything under a `docs/`
or `doc/` folder; anywhere in the tree, a file whose *name* says what it is — `architecture.md`,
`decisions.md`, `adr-0012.md`, `CONTRIBUTING.md`, `roadmap.md`, `README.md`, and so on; and every
document inside a folder literally called `adr`, `adrs`, `decisions`, `architecture` or `rfcs` — the
layout a lot of real repositories already use. Nothing it finds is guessed *content* — the checkbox
list shows you the path, the document's own first heading, its size, and how long ago it was last
touched, and you tick what belongs. If it misses one, a typed path field beside the list adds it by
hand. **The folder does not need to be a git repository at all** — a plain folder of documents works
exactly as well as a mirror source; the only difference is that the Foundations table then shows the
source path with no commit beside it, because there is no commit to show.

**What is ticked by default, and why.** A scan of a real repository routinely turns up twenty or
thirty matching files — every doc in a `docs/` folder, every ADR, every README. Ticking all of them
by default once mirrored **25 documents · 1,875 KB** against the 200 KB project budget on the
maintainer's own repository, nine times over it, including files nobody meant to hand an agent. So
only the four **canonical roles** — architecture, decisions, conventions, roadmap — start ticked;
everything else (API references, guides, a README, a changelog) is listed, sized, aged and one tick
away, but starts **unticked**. The running count under the list — *"4 of 25 ticked · 186 KB of a
200 KB budget"* — makes the twenty-one untouched rows a visible decision rather than something you
missed. Ticking or unticking a row never scrolls the list back to the top, even on a long one.

**The budget line is a warning, not a wall.** Ticking past 200 KB does not block you — the store
accepts an over-budget project and discloses it — but a line appears (and never folds) naming the
real consequence: *"Over the 200 KB budget: agents receive 120 KB per session and the rest is
dropped, last in reading order first."* Past the project total, a session bootstrap still has its
own, smaller budget, and drops whole document bodies — last in reading order — before it drops
anything else.

**How old each candidate is.** Every row in the checkbox list carries a freshness dot and a word —
*"updated 3 months ago"* — taken from the source file's own last-modified time, on the same scale
the rest of the app uses. It is information only: an old document is still offered, still ticked or
not by the same rule, and the list is never reordered by age — the sort stays role, then path.

**Deleting a document.** *New in v3.61.1, a trash icon on every row since v3.69.0.* Every row —
written, copied or mirrored — carries its own delete icon (a kept document also carries a pencil
that opens the editor, which has its own **Delete** sharing the same confirmation). Pressing it
opens a confirm strip in place, under the table — never a dialog — naming exactly what happens: for
a mirrored document, *"Stop mirroring **decisions.md**? The copy is removed and your agents stop
reading it; the file at its source is untouched. A refresh will not bring it back — re-add it from
the checklist if you want it here again."* Confirming removes that one document from the project
without touching the original, and without touching any other document — there is no bulk removal.
**Deleting a source's last document removes that source from the project too**, in the same
action. The editor's **Delete**, for a written or copied document, reads differently and means it
literally: *"It cannot be undone from inside The Curator; if you sync, a git client can still
recover it."*

**The GitHub arm never asks you to type a token.** A radio beside the repository field chooses
*which stored token to read with* — the dedicated, read-only `githubReadToken` in Settings, or
Personal Sync's own token — and The Curator reads that token from the file it lives in; there is no
password field anywhere in this form, and there never will be, because a form that could become the
first credential path into the app is refused by design. If the read is refused, the message says
which token was used and why (no token saved yet, rate-limited, the repository or branch not found,
the tree too large to list) and never the token itself. A remote candidate carries no age — a git
tree has no last-modified time the way a local file does — so one line above the list says so, once,
rather than twenty-five rows each carrying a dash where the age would be. **Nothing is written until
every ticked document has been read successfully:** a wrong owner, repository, branch or folder
leaves the project exactly as it was, free to try again.

The banner after creation says which one fired — *"Created project lumina · 4 skeletons seeded"*,
*"· 3 documents mirrored"*, or *"· documents: decide later"* — and, if the project itself was
created but its foundations could not be (an unreachable checkout, say), a second, un-folded line
names the reason: the project always exists after this action, never half of one.

An existing project with no foundations yet is not stuck with whatever you picked, or did not pick,
at creation — the same two-way choice (Curator-kept or mirrored; "decide later" makes no sense once
you are already looking at the empty block) is offered again from the What they read tab's **Documents** on the
Projects page, the moment you open it and it finds no manifest.

**What a skeleton actually is.** Not a template you fill in blanks of — a real markdown document,
with real `##` headings, whose first line is a visible banner: *"Skeleton — not yet written. Answer
the prompts below and delete this line. An agent writes one only when you ask it to."* Under each
heading sits a question, not a fact — "What are the three or four decisions that would surprise a
new contributor?" rather than an invented answer. Nothing in The Curator ever answers those
questions for you. An agent may, but **only when you have asked it to**, exactly as it would before
touching your standing brief: it calls `save_foundation` with `commissioned_by_owner: true` — the
same flag `save_project_brief` has required since v3.48.0 — and there is no soft failure mode
around that flag; the tool refuses outright without it. The agent-instructions block ([§13b, "Making
sure your agent actually does it"](#making-sure-your-agent-actually-does-it)) now carries one more
paragraph saying exactly this, plus one more line: if the project has a repository, export the
filled document into its own `docs/` folder on the first commit — so a document that started life
inside The Curator ends up back where a foundation belongs, checked in beside the work it describes.

```mermaid
flowchart TD
    C["Create a project<br/><i>Domains → Projects → New project</i>"]
    C --> Q{"Where do the<br/>foundations live?"}
    Q -->|"Curator keeps them"| SEED["4 skeletons seeded<br/><i>architecture · decisions ·<br/>conventions · roadmap</i>"]
    Q -->|"Mirror from a repository"| MIRROR["Documents copied<br/>byte-for-byte from the checkout"]
    Q -->|"Decide later"| LATER["Nothing written —<br/>asked again from the block"]
    SEED --> FILL["An agent fills each skeleton,<br/>ONLY on your instruction<br/><i>save_foundation, commissioned_by_owner: true</i>"]
    FILL --> EXPORT["If there's a repository,<br/>exported into its docs/ on the first commit"]
    MIRROR --> STALE["Stays fresh via Refresh from repo —<br/>never edited in place"]
```

**Editing a foundation, in the app.** Only a **written or copied** document can be edited here — a
mirrored one is refreshed from its source, so editing it in the app would be immediately
overwritten by the next refresh; the app says so and points you at the source instead (the pencil
is withheld on that row). Every project, mirrored or not, keeps **Write a document** in the block's
own header (renamed from **Add document** in v3.68.0), so a new document can always be written, no
matter what else the project already holds. Either one opens an editor **in place of the table**, inside the same
fold — the standing brief's own pattern — with the document's title and role, a plain-text box that
renders in the same monospace face as everywhere else code-shaped text appears in this app, and a
live byte counter. **Save** is disabled past **512 KB** — a canonical document cannot be honestly
trimmed, so this is a wall, not a warning — and a project nearing its **200 KB** total budget is
told so without being stopped, the same "disclose, never refuse" rule a handoff already follows.
Filling in a skeleton and saving it **clears the skeleton mark** — the next read of that document is
an ordinary foundation, banner and all, exactly as if you had deleted the first line yourself.
**Delete** sits in the editor's own footer, behind a confirmation naming the document, for the
occasional skeleton you decide the project does not need.

**Write a document** offers two ways to start that editor, side by side: an **empty editor**, or
**Choose a file…**, which reads a `.md`/`.txt` file straight off your computer into the editor's
text box so you can review it before anything is saved. That file is read in your browser and
never uploaded — **Save** sends only the text in the box, the same way it would for anything you
typed — and a file over the 512 KB wall is refused before it is even read, naming both sizes.
The slug, title and role are guessed from the file (its basename, its first `# ` heading, and the
same role guess the repository scan uses) and are yours to correct before saving. Picking a file
whose slug matches an existing skeleton **replaces that skeleton** and clears its mark — the
banner says so, so you are never left wondering whether you overwrote a document.

**Getting an existing document into a project — several ways in, not one.** Before v3.61.0 there
was exactly one: asking an agent to write it.

| Way in | What actually happens | When to use it |
|---|---|---|
| **Add from this computer** (What they read → Documents → **Add**) | Tick documents from a folder scan and either copy them in once, or keep the folder in sync — your choice, appended to what is already there | You are adding one or more existing files, from anywhere on this computer |
| **Add from GitHub** (What they read → Documents → **Add**) | Tick documents found in a GitHub repository and mirror them in, appended to what is already there | The document already lives in a repository you want The Curator to keep re-reading from |
| **Choose a file…**, inside **Write a document**'s editor | Read from your disk into the editor, shown to you, saved only when you press **Save** — a kept copy from here on, with no source to refresh from | You want to review or trim the text before it is saved, not just copy it in whole |
| **An agent's commissioned save** | An agent writes or updates it with `save_foundation`, **only when you ask** — works in any project, including one that mirrors, as long as the slug is new | You want an agent to draft or fill the document from what you've just discussed, rather than typing or pasting it yourself |

**Asking, without composing the request yourself.** The Foundations block's **Copy the drafting
request** puts a ready-made ask on your clipboard — naming this project, its actual unfilled
documents, and the `save_foundation` / `commissioned_by_owner` gate — the exact same sentence in
every harness, because it comes from one pinned template rather than being retyped per screen.

### Making sure your agent actually does it

Everything above assumes the agent *reaches for* the continuity skill. On some harnesses it does
not — and when it does not, nothing is read, nothing is saved, and there is no error to see.
Measured on 2026-09-10 across 16 headless runs (one task, N=4 per arm): with the skill alone, an
agent on **Claude Code** saved in **0 of 4** runs; with a short block pasted into the file that
harness loads every session, **3 of 4**. On **opencode**, which loads the skill itself, it was
**4 of 4** either way — there the block buys nothing.

**The block changed in v3.76.0, and was measured again.** It used to tell every tool to save under
`main`, so two tools on one computer overwrote each other's handoff. It now tells each tool to save
under a scope **named for itself** — `claude-code`, `antigravity`, `opencode`, or its own name — and
to record that name as `harness`. Re-measured on 2026-09-25 (Claude Code, headless, Haiku 4.5, the
whole copied text in `CLAUDE.md`, 8 runs each): a draft of the new text saved in **7 of 8** runs,
the same as the old one did that day. But only **2 of those 7** saves landed in the tool's own scope
— the rest set `harness` correctly and still saved under `main`. So The Curator changed too: since
v3.76.0 a save that names no scope but names its tool lands in **that tool's scope**, and the
shipped text (one sentence changed to match) was measured again the same day, with that default:

| Model | Read state | Saved | Saved before stopping | Where the save landed | Cost, 8 runs |
|---|---|---|---|---|---|
| Sonnet 5 | 8 of 8 | **8 of 8** | 8 of 8 | `claude-code` 8 of 8 | $0.98 |
| Haiku 4.5 | 5 of 8 | **5 of 8** | 5 of 8 | `claude-code` 3, `main` 2 (named outright) | $0.49 |

So on a capable model the block does all of it; on a small one the save habit and the scope are
both weaker, and a scope the agent *names* — even `main` — always wins. If two tools share a project, check
**Handoffs** after their first saves and add the one-line scope rule to the brief
([Several agent tools on one computer](#several-agent-tools-on-one-computer)) if they landed in one
row.

**Since v3.76.1 it also tells an open conversation to read again.** A conversation that is already
open won't know about saves made elsewhere unless it re-reads — the maintainer's two-computer test
caught one carrying on from hours-old context after *"continue"*. The block now says: on
*"continue"* or *"resume"*, or after a pause, call `get_project_context` again before acting.
Measured on 2026-09-26 with two turns in one Claude Code session (turn 1 does a task; then another
tool saves a newer handoff; turn 2 is just *"continue"*):

| Model | Block | Turn 2 read again first | Turn 2 saw the other tool's save | Cost |
|---|---|---|---|---|
| Sonnet 5 | before (v3.76.0) | **0 of 8** | 0 of 8 | $2.14 |
| Sonnet 5 | with the new sentence | **8 of 8** | 8 of 8 | $2.32 |
| Haiku 4.5 | before (v3.76.0) | **3 of 4** | 2 of 4 | $0.74 |
| Haiku 4.5 | with the new sentence | **2 of 4** | 2 of 4 | $0.69 |

On Sonnet 5 the sentence is the whole difference. On Haiku 4.5 it made no measurable difference —
Haiku often re-read anyway, and often failed to reach the tool at all. None of the runs *obeyed* the
other tool's next step; they read it as a record and asked. **If your tool doesn't re-read, start
a new conversation** — a new one always reads first.

**Copy agent instructions**, beside **Copy marker line** in Domains → Projects (and in the **"···"** menu
of the Projects page, and step 3 of its connect checklist), puts that block on your clipboard with this project's names already in it. Paste it
into whichever of these your tool reads:

| Your tool | Paste it into | Watch out for |
|---|---|---|
| Claude Code | `CLAUDE.md` | |
| Codex | `AGENTS.md` | the file is **cut off at 32 KiB**, silently — the block is small, a whole playbook is not |
| opencode | `AGENTS.md` | it reads `CLAUDE.md` too |
| Gemini CLI | `GEMINI.md` | the filename comes from a `context.fileName` **list** in its settings; `AGENTS.md` is opt-in |
| Antigravity | `AGENTS.md` (or `GEMINI.md`) | it does **not** read `CLAUDE.md`; each file is cut off at 24,000 bytes |
| Cursor | `.cursor/rules` | it reads `AGENTS.md` too |
| GitHub Copilot CLI | its own instructions file | it reads `CLAUDE.md` and `GEMINI.md` too |
| Zed | **`.rules`**, else `AGENTS.md`, else `CLAUDE.md` | **first match wins.** In a repository that has an `AGENTS.md`, a block in `CLAUDE.md` is never read |

Unsure which applies to you? The app's **Agent harnesses** tab (Projects → the project → Agent harnesses,
[§13e](#13e-the-setup-check-in-the-app)) checks each file your harnesses read — whether the block
is there, current and at the top — and raises a notice for any that is not; press the file to read it.
In a terminal, **`my-curator doctor`** ([§13c](#13c-making-capture-real--the-command-the-hooks-and-the-meter))
reports the same for the file your harness will actually read on this machine.

**When a project's name is in more than one domain** (say a project `harbor-light` in `projects`
and a wiki domain also called `harbor-light`), a my-curator call that names only the project is
refused as ambiguous. Since v4.10.1 **Copy agent instructions** then names the domain at both
calls — *with project "harbor-light" and domain "projects"*. A name in one domain gets exactly the
block it always did. **This wording is not measured yet:** the block's other words were tested
with real agents (the numbers are in [§13b](#making-sure-your-agent-actually-does-it)); the added
`and domain "…"` was not. The check is satisfied when the domain is named **anywhere in the first
paragraph**, once is enough — so a block that names it on the read call only reads Ready, though
its save call would still be refused; Copy's own block names it on both.

**Your own edits to the block are fine.** The check compares the block's **first paragraph** (the
one that names the project and the two calls) word by word with the current one; line breaks and
spacing don't count, and neither do `*` / `_` emphasis or a `,` `;` `:` stuck to a word (`**SAVE**`,
`"harbor-light",`). If every word of it is still there, in order, and you added something — a
domain on a call, a note of your own, a sentence inside the paragraph — the file reads **current,
with your edits**: Ready, with no notice. The file's reader lists **every** addition under **Your
edits** (and each word you restyled); if your additions are very long it lists them up to about
8,000 characters and says how many it left out, which are in the file shown below it. An addition
that says *not*, *never*, *don't*, *skip*… is always listed and marked, because it can turn an
instruction around — the check cannot tell what your words mean, only that they are there. Only a
block that is *missing* words of the current first paragraph reads as **outdated**, and its notice
and reader say what is missing. The other three paragraphs are not compared, and a note *above* or
*below* the block was never part of it.

**Since v3.67.2, pressing the button tells you where to paste it, not just that it copied.** A
short note appears — bottom-right, closing on its own after 30 seconds (it waits while your pointer
is over it; press Copy again to see it once more) — reading: *"Paste it at the very top of the file
your agent loads every session, so it is read first and no size cap cuts it off. CLAUDE.md for
Claude Code · AGENTS.md for Codex and others · GEMINI.md for Gemini CLI · a rule file in
.cursor/rules for Cursor."* Position matters for a concrete reason: Codex truncates `AGENTS.md`
silently at 32,768 bytes, so a block appended at the bottom of a large file can go missing with no
error at all.

It does not replace the skill — the skill is what carries *how* to write a good handoff. The block
only makes sure the agent goes and looks. The full measurement, including what it does not show
(N=4 is a shape, not a rate; headless only; one model), is in
[working-state.md § Activation](working-state.md#activation-put-the-discipline-where-the-harness-cannot-skip-it).

Two things this deliberately is not. It is **not a command the app parses** — it is a sentence an
agent understands because the skill told it what to do with a project name, which is also why it
works the same in Claude Code, Cursor or anything else that can reach the bridge. And *latest* is
resolved by the store rather than guessed, so *"resume"* lands on the work-stream you were
actually in.

### Turning it off

**No handoff is saved unless an agent is asked to save it.** There is no background process, no timer and no hook: a `<scope>/<machine>/current.md` and its journal are written the first time something calls `save_working_state`, and never otherwise. **Browsing** state cannot create any — every read route is a read. The app can write one thing, and only when you click it: a project's **standing brief**, plus the folder that holds it when you create a project in Domains → Projects. If you never ask and never click, a project simply has no state.

That is also why **there is no on/off setting to find** — none is needed for the common case, and none exists. If you want something firmer than *don't ask*, there are three levers, and they get blunter as you go down.

**1. Just don't ask — per project, no configuration.** Working state is opt-in per project by virtue of being agent-initiated; a project you never mention stays untouched, and a project that does not exist is never created to receive a save. One wrinkle worth knowing: the project name is an *optional* argument, and a save that names none falls back to your **default domain**'s default project ([§16, Settings](#16-settings)). So an agent saving without naming anything writes there — if you have a default domain set, that is the one to watch.

**2. Remove the `curator-continuity` skill — the practical global off switch.** That skill is what tells an agent to save at all, and when. Without it nothing prompts a save. Three things to know:

- It lives in **your harness**, not in The Curator — `~/.claude/skills/curator-continuity/`, or uploaded into a Claude Desktop project — so you remove it there.
- **If you pasted the entry-file block, delete that too.** The `## Working state` block from **Copy agent instructions** ([§13b](#making-sure-your-agent-actually-does-it)) is a standing instruction in `CLAUDE.md` / `AGENTS.md` / `GEMINI.md` / your Cursor rules, and it asks for saves whether or not the skill is installed. Removing the skill alone does not remove it.
- The tools stay registered, so a direct *"save our progress"* still works. This removes the habit, not the capability.
- If you also run the `my-curator` skill, its tool table still lists `save_working_state` with a *save early and often* hint. Delete `mcp__my-curator__save_working_state` from that skill's `allowed-tools:` line if you want the nudge gone entirely.

**3. `readonly: true` — a hard refusal, and much blunter than it looks.** Adding

```yaml
---
readonly: true
---
```

to the top of a domain's `CLAUDE.md` makes `save_working_state` refuse outright — twice over, in fact, since both the MCP bridge and the store check it independently.

**But it is not a memory switch. It marks the whole domain read-only.** The same flag is what Shared Brain mirrors use, and every write surface in the app honours it. Turn it on and you also lose, for that domain:

| Also blocked | Where |
|---|---|
| Ingesting a source — single file *and* the batch queue | the domain disappears from the Ingest picker |
| Save to wiki | Chat |
| Every mutating Health action — Fix, Fix all, Fix all safe, broken-link apply, orphan rescue, semantic merge, Dismiss, Undismiss | Health |
| `compile_to_wiki`, `fix_wiki_issue`, `dismiss_wiki_issue`, `undismiss_wiki_issue` | MCP |

Reading is unaffected — chat, search, the wiki browser and every read tool keep working. But this is *"this domain is now an archive"*, not *"stop saving handoffs here"*. If ingest still matters for that project, use lever 1 or 2 instead.

One rough edge to expect: the refusal messages were written for the Shared Brain case, so a domain you marked read-only by hand is described back to you as *"a read-only Shared Brain mirror"* and pointed at a contribution flow that does not apply. The refusal is correct; the wording assumes a mirror.

> 📖 **Full reference:** [docs/working-state.md](working-state.md) — the three tiers, the fields a handoff carries, size limits, when a save is refused, and the security posture.

---

## 13c. Making capture real — the command, the hooks and the meter

Everything in §13b works **if** the agent saves. §13b's own measurement is blunt about what happens
when it does not: on Claude Code, with the skill alone, **0 of 4** runs saved anything, and there
was no error to see. v3.63.0 is about that gap. It does not make saving mandatory — nothing here
can lose a handoff, and a missed save still leaves you the *previous* one — but it gives you three
things you did not have: a **command** you can run yourself, **hooks** that ask the agent at the
right moment on the harnesses that have them, and a **meter** that tells you whether any of it is
working.

![One agent session drawn left to right, with three moments marked on it. At the start, a
SessionStart hook runs `my-curator context` and injects the project bootstrap — the brief, the last
handoff and the read-first documents — into the session. In the middle, a PreCompact hook reminds
the model to save before its context is cut, with a note that on most harnesses it cannot block and
the wording says so. At the end of a turn, a Stop hook reads the local usage log and, only when no
save has landed in this session, asks once in that harness's own shape. Below, an arrow from the
Stop box to a box reading "the MODEL calls save_working_state" — a hook never composes a handoff, it
asks and the model writes — and from there a dashed arrow down to `.mcp-usage.jsonl`, one
content-free line per call, which is what the capture meter
counts.](images/curator-capture-loop.svg)

*A hook may **ask**, **inject** or **record**. It may never compose, summarise or invent a handoff —
a fabricated handoff is worse than a missing one, because the whole value of the store is that what
is written was written by whoever it names.*

### The command: `my-curator`

The bridge only exists while an MCP client is running. The command does not: it reads and writes the
same files, from a shell, **with the app closed, no network and no credential**.

| Command | What it does |
|---|---|
| `my-curator context` | Prints this project's bootstrap — the brief, the latest handoff, your read-first documents — to standard output. `--json` gives you the raw envelope |
| `my-curator save` | Reads a complete handoff as JSON on standard input, or from a file with `-f`, and writes it. It never invents one |
| `my-curator doctor` | Prints what is wired on this machine, and writes nothing. Start here when something is not working |
| `my-curator resolve` | Prints which project this directory belongs to, and nothing else |
| `my-curator install-hooks <harness>` | Writes hook configuration for that harness. Nothing else |
| `my-curator hook <event>` | What an installed hook actually runs. You never type this yourself |

**Two short flags, and no scheme behind them (v3.64.0).** `-f` means `--file` and `-h` means
`--help`; nothing else has a short form, and a bare `-` still means standard input. Before v3.64.0
the parser read `--` flags only, so `my-curator save -f handoff.json` put the flag among the
positional arguments and then waited on standard input **forever** — a hang rather than a usage
error, which is why the two are now handled at the parser.

**Installing it.** It ships in the repository, so a source install already has it at
`bin/curator.js`. To get the short command on your `PATH`, run `npm link` (or `npm install -g`) in
your Curator folder. **The downloadable Mac app does not carry it** — the app ships the bridge and
no command-line launcher, so `install-hooks` runs from a checkout or an npm install; `doctor` says
so in one line when it finds itself inside the app with no `my-curator` on your `PATH`. The binary is called **`my-curator`**, with one letter of explanation owed:

> **Why not just `curator`?** Because that name is already taken by something important. Elastic's
> `elasticsearch-curator` is installed on a great many servers — on Debian it *is* `/usr/bin/curator`
> — where it runs index retention. Quietly shadowing it could break somebody's production job, so
> this package never links that name: not on install, not on first run, not at all. If your machine
> has no `curator`, `my-curator doctor --alias` prints the one-line command to make the short name
> yourself; if something else already answers to it, the same command **refuses** and tells you what
> it found.

**Start with `doctor`** — or, without a terminal, with the app's **Agent harnesses** tab (Projects → a project
→ Agent harnesses, [§13e](#13e-the-setup-check-in-the-app)), which shares `doctor`'s file checks. `doctor` is
read-only, it always exits successfully, and it answers the questions that otherwise take an
afternoon:

```
$ my-curator doctor
```

- which project this directory resolves to, and how (a `--project` flag, a `.curator-project`
  marker, or your default domain);
- which harness configuration files exist on this machine, and whether each one names the
  `my-curator` bridge — including whether the path baked into it has gone stale;
- which of them carry Curator hooks, **and whether any of those hooks is one of the two that look
  installed and do nothing** (see the table below);
- **for each harness, two separate facts about its hooks** (v3.77.0): what the vendor's hook
  *format* is — `hook format documented`, `hook format unmeasured`, `hooks cannot carry the ask` or
  `no hook mechanism` — and whether a hook has *run* here: `hooks not installed`, `hooks installed ·
  not yet seen running on this machine`, or `hooks installed · the hook command ran for it <date>
  UTC (marker)`. The last one is read from the small marker file `my-curator hook` leaves in the
  temp folder, and only a marker newer than the hook file counts. The temp folder is cleared on
  restart, so "not yet seen running" is an absence of evidence, not proof the hooks are broken.
  (Before v3.77.0 the row printed `hooks: verified`, which meant only "the format is documented"
  and read as a claim the hooks had been run.) Since v3.77.0 it also prints what the **hook
  activity log** recorded — `hook log · start hook observed firing <date> UTC`, and for the stop
  hook whether it asked for a save or why not ([§13e](#13e-the-setup-check-in-the-app));
- **which instruction file this harness will actually read**, and whether your agent-instructions
  block is in it — the only practical way to catch the two traps in the next section;
- the capture meter, in the terminal;
- **any stale bridge process** this install started that is older than the code on disk (v3.64.0);
- **whether this computer has minted two identities** (v3.64.0) — see just below.

**One computer, two machine names — and why that is normal on a developer's Mac.** A git checkout
and the installed `.app` resolve different user-data folders by design, so each keeps its own
install id and therefore its own machine name in `state/<scope>/<machine>/`. Handoffs saved through
the bridge and through the command then land in **different folders** and do not supersede one
another; asking for the latest work-stream answers with whichever was written last. `doctor` prints
both ids and both usage logs when they differ, and readers take the **union** of the logs, so a save
made through one install is visible to the other. Nothing is merged and nothing is renamed on your
behalf — if you only ever use one of the two, you will never see this.

### Hooks: what they can do on your harness, and what they cannot

A hook is a small command your agent harness runs at a fixed moment. Eleven of the fourteen harnesses
in the table below have some hook mechanism — but they disagree about almost everything, and
**three of them accept a hook that never fires**. So the honest answer is a table rather than a
promise. Four words describe every row:

| Word | Means |
|---|---|
| **verified** | The hook mechanism exists, takes a shell command, and the response shape is measured or documented. An adapter can wire it |
| **unverified** | The mechanism exists and takes a shell command, but the exact shape — or the file it goes in — has not been measured. Anything unmeasured ships **withheld with its reason** rather than guessed |
| **present-useless** | Hooks exist and **cannot** carry the ask. A finding, not a gap |
| **none** | No hook mechanism at all |

| Harness | Hooks | What `install-hooks` writes | Measured? |
|---|---|---|---|
| **Claude Code** | verified | `SessionStart` · `PreCompact` · `Stop` | **measured 2026-09-20 — headless `-p` only** |
| **Cursor** | verified | `sessionStart` · `preCompact` · `stop` — it *submits a message* rather than blocking, which is gentler | not measured |
| **Antigravity** | verified (from its docs) | `PreInvocation` — the project's context, once per conversation · `Stop` — one save ask per conversation, only when the agent stopped normally | **session start seen once, 2026-09-26** (a real conversation, from a project-level `.agents/hooks.json`); the `Stop` ask **not yet observed**. Reading and saving without hooks were each seen once on 2026-09-25 |
| **Codex CLI** | unverified | `PreCompact` (the one pre-compaction hook that can actually block) · `Stop`. **Never `SessionEnd`** — it is capped at 3 seconds, which is not long enough to finish a save | not measured |
| **GitHub Copilot CLI** | unverified | Refused by default — the events exist and their shapes are unmeasured | not measured |
| **goose** | unverified | Refused by default — same reason. The one harness with a genuinely usable session-end hook | not measured |
| **Gemini CLI** | unverified | Nothing. `AfterAgent` is the right moment and its shape is unmeasured | not measured |
| **Cline** | unverified | Nothing — the config path is unmeasured. **`PreCompact` is refused outright**: Cline accepts one and never fires it | not measured |
| **DeepSeek Harness** | unverified | Nothing — the hook file's path is a value inside its own Cordis patch config, set per install, with no fixed location (its MCP entry's location, by contrast, *was* verified from source in v3.78.0 — see [§13d, step 2](#13d-working-with-several-agent-tools-and-several-computers--the-setup-checklist)) | not measured |
| **OpenCode**, **Kilo** | present-useless | Nothing — hooks here are TypeScript plugins, not shell commands | not measured |
| **Windsurf / Devin Desktop** | present-useless | Nothing — twelve hooks, and not one of them fires at a stop, a session end or a compaction | not measured |
| **Zed** | none | Nothing — no hook mechanism exists | not measured |
| **Claude Desktop** | none | Nothing | not measured |
| **Aider** | none | Nothing — **it has no MCP client at all.** Your option is a shell wrapper: `my-curator context` before, `my-curator save` after | not measured |

**Fourteen of the fifteen rows say *not measured*, and that is the truth rather than modesty.**
The protocol that would change a row — four runs per arm, one fixed task that never mentions
saving — is fixed and written down (`scripts/measure-harness.js`), and until it has been run the
product says so everywhere the question comes up. **A harness with no measurement is never
described as working.**

**The one row that has been run — Claude Code, 2026-09-20 — came back mixed, and the mixture is
the useful part.** Four runs per arm, Claude Code CLI 2.1.275 in headless `-p` mode on
`claude-haiku-4-5`, one neutral task that never mentioned saving:

- **`SessionStart` works.** In all four runs of the full arm (skill + instructions block + hooks)
  the hook injected the standing brief, the last handoff and the journal before the agent's first
  turn, and all four saved a handoff before stopping.
- **`Stop` never fired in that mode** — not once across six headless sessions. If you drive Claude
  Code with `claude -p` in a script, the end-of-session ask does not reach you. `PreCompact` did
  fire under `-p --resume "/compact"`.
- **Without the hook, the agent mostly did not manage to call the tool at all.** In five of the
  six attempts across the two hook-free arms it found `save_working_state` by name and then ran
  something that looked like a shell command named after it, instead of calling it — a fake
  `mcp call …`, a shell function wrapping the tool's own name, or a JSON payload written to a file
  and never sent. One attempt called the tool properly. The skill and the block were present in
  every one of those runs.

Two limits of the instrument, so the counts are not over-read: a session that never lands a real
tool call writes **no session line at all**, so a failed attempt is indistinguishable from silence;
and the context a hook injects arrives before the bridge is reachable, so a hook-fed read is
**invisible** to the usage log. Both are why the full arm reads *measured-partial* rather than
*measured-yes*.

**What a hook will never do**, on any harness: write to `CLAUDE.md`, `AGENTS.md`, `GEMINI.md` or
your Cursor rules — that paste stays yours — register an MCP server, touch an enterprise or managed
policy file, or write into a file it cannot parse. And `install-hooks` writes the **full path** of
the binary into every hook it installs, because `--scope project` writes a file you will commit, and
a teammate without `my-curator` on their `PATH` would otherwise experience your capture hook as
*"this repository breaks my agent"*.

**Two traps you cannot see from the outside**, both worth one run of `my-curator doctor`:

- **On Zed**, instruction files are resolved *first match*, and `.rules` and `AGENTS.md` rank
  **above** `CLAUDE.md`. Paste the block into `CLAUDE.md` in a repository that has an `AGENTS.md`
  and it is dead text — read by nothing, with no error.
- **On Codex**, `AGENTS.md` is truncated at **32 KiB**, silently. The short agent-instructions block
  fits easily; the full continuity playbook is about 63,500 bytes and does **not** — it belongs in a
  skills directory, never in an instruction file.

### The meter: did the session read, and did it save?

**Where it was (6.1 to v4.12.x):** the **History** drawer with Pro on (Pro's **History** tab from
v4.3.0), as a small **Agent harness connections** table above every note. **Since v4.13.0 the
Projects page does not draw this table**: the **Handoffs** tab shows the saves themselves (a dot
per save, **Every save**), and Home's **Who is working where** says which agent harness is open, in
use or used when. The table said one plain row, *"11 agent connections · 7 read this project at the start · 11 saved
before stopping · 1 read and did not save"*, and a **Saves by agent harness** row for the last 7 days.
The **Handoffs · last 7 days** timeline counts the saves of the same 7 days (*at least*
when a journal was read only from its newest part). When a save arrived but no connection
was logged, the **Agent harnesses** tab says so in both layouts — *"An agent saved here, but no connection
was logged."* *(It was the first row of step ② Memory —
called **Capture** through v3.69.0, **Agent sessions** through v3.73.x, then **Agent connections** —
and is no longer on a Simple tab: it is a reading, never a warning.)*

**Three words, defined once so the reading cannot be misread:**

| | |
|---|---|
| **A connection** | **One bridge process** — one run of your agent harness with The Curator connected. Not a conversation, not a day — one Claude Desktop process can carry many conversations, which is exactly why this is not called "a session" |
| **Read this project at the start** | That connection asked for this project's brief and state at some point before its first save. Not necessarily as its very first call |
| **Saved before stopping** | A save succeeded. A *refused* save is not a save |

**The uncomfortable number is the one in plain words.** *"2 read and did not save"* is two
connections that had everything and wrote nothing back — and it is a count, in words, never a
percentage, because *"67%"* reads as a grade while *"2 read and did not save"* reads as two
connections you could go and look at.

**What the meter cannot see.** It counts what went through the **bridge**. A save made with
`my-curator save`, by a hook, or by hand leaves no connection line — a session started by the
SessionStart **hook** or by `my-curator context` reads the context without calling
`get_project_context` over MCP, so a zero can be an honest answer even on a project you use every
day. The **harness** name is **self-reported** by the client and nothing in The Curator branches on
it. Calls made before v3.63.0 have no session id and are counted separately rather than invented
into connections. The app's own **Test all 24 tools** run is excluded outright. The log lives beside
your settings, content-free, never synced. **Nothing here stops a session** — the meter reports; it
never refuses, delays or blocks anything.

> The same reading is available from the terminal (`my-curator doctor`) and as a per-harness matrix
> row (`node scripts/measure-harness.js --harness claude-code --since <date>`), from the same
> aggregation — so the three can never disagree about one session.

### Canonical documents, from the repository instead of a checkout

One more piece of the same release, for anyone using **[foundations](#documents--the-files-that-travel-with-a-project)**
on more than one computer. Until v3.63.0, a mirrored document's freshness could only be checked on
the machine that had the repository cloned; everywhere else the column read *"source not on this
computer"* for ever. A mirror can now be refreshed **from the GitHub repository itself**.

**It only ever reads.** The client it uses has no way to write — no `PUT`, no `DELETE`, no path to
one — so a refresh cannot alter the repository it is mirroring, whatever token it holds. If the file
listing comes back truncated it refuses loudly *and changes nothing*, because a silent miss would
quietly keep a stale copy while reporting success.

**And it does not borrow your sync token without asking.** The recommended setup is a **second,
read-only, fine-grained** GitHub token (Contents: **Read**, that repository only), saved in
**Settings › Knowledge folder › GitHub read-only token** ([§16](#github-read-only-token)) —
as `githubReadToken` in `.curator-config.json` on disk, though as of v3.65.2 that field has a real
Settings writer and hand-editing the JSON is no longer how you add one. Personal Sync's own token
can be used instead, but only when explicitly named — because if yours is a *classic* token it can
read **every repository you own**, and that permission was granted for sync, not for this.
Whichever you use, the token is never logged, never put in a URL, and never included in an error
message; when something fails, the message names **which file** the token came from, which is the
part you can act on.

**What it does not change:** the copies still travel by sync, a mirror refreshed on two machines
between syncs still converges to whichever saved last, and the repository is still the source of
truth. See [sync.md](sync.md#mirroring-from-github-and-the-token-that-does-not-get-reused-v3630).

> 📖 **For developers:** the on-disk format is now published —
> [docs/spec/working-state-v1.md](spec/working-state-v1.md) — so a tool that is not The Curator can
> read and write your working state without this codebase.

---

## 13d. Working with several agent tools and several computers — the setup checklist

*New in v3.76.2. For anyone running more than one agent harness (Claude Code and Antigravity, say) on
one project, or working on one project from more than one computer — or both.*

In the maintainer's own words: *"when you do it once or twice it is not complicated, but there are
some predispositions that must be followed."* This section lists those preconditions in one place,
in order, and for each one says how to do it and how to check it is done. Most of them are one-off
setup; three are habits. Everything here is described in more depth elsewhere in the guide, and
each row links to the full text.

**You no longer have to check these by hand.** Since v3.77.0 the app checks most of them for one
project on one computer: **Projects → a project → Agent harnesses** (until v4.3.0, step ⑤ *Setup* of the
Context page — [§13e](#13e-the-setup-check-in-the-app)). The checklist's last column says where the
app shows each row. **Connect an agent harness**, the header's button, walks rows 2–4 and 8 for one
agent harness in one flow. `my-curator doctor` is the terminal version of the same check (source install only).

### What travels between your computers, and how

**Read this first if you work on one project from two computers.** Everything a project needs
reaches your other computer by **one of three routes**, and the routes never mix. Most setup
mistakes come from expecting one route to carry something that travels by another — for example,
expecting **Back up now** to bring a `CLAUDE.md`.

Two words used below: a **handoff** is the note an agent saves about where the work stands; a
**scope** is the name a handoff is saved under (for example `claude-code`).

```mermaid
flowchart LR
    subgraph MA["MAC A"]
        A1["The Curator's knowledge folder<br/>brief · handoffs · journal · Documents<br/>wiki pages · conversations"]
        A2["the project folder (git clone)<br/>the code · CLAUDE.md · AGENTS.md · GEMINI.md<br/>.curator-project"]
        A3["set up on this computer only<br/>each tool's MCP entry · skills · hooks<br/>the repository folder · added tools<br/>API keys · app settings"]
    end
    subgraph GH["GITHUB"]
        K["① your PRIVATE knowledge repository<br/><i>Personal Sync</i>"]
        C["② the PROJECT's own repository<br/><i>git</i>"]
    end
    subgraph MB["MAC B"]
        B1["The Curator's knowledge folder<br/>the same files, after Back up now"]
        B2["the project folder (git clone)<br/>the same files, after git pull"]
        B3["③ set up again on this computer<br/>nothing syncs it"]
    end
    A1 <-->|"Back up now"| K
    K <-->|"Back up now"| B1
    A2 <-->|"git push / git pull"| C
    C <-->|"git pull / git push"| B2
    A3 -.-|"nothing travels"| B3
```

*① **Personal Sync** carries your whole knowledge folder — every domain, not only one project.
② The **project's own git** carries the code and the files in the project folder. ③ Everything a
tool needs on a computer is set up **on that computer**, once per computer.*

| What | Where it lives | How it reaches your other computer | What you do | What the app shows if it's missing |
|---|---|---|---|---|
| A project's **brief, handoffs, journal and Documents** | Your knowledge folder (`domains/<domain>/state/<project>/`) | ① Personal Sync | **Back up now** (the **Backup** icon in the rail — captioned *Sync* until 2026-12) — before you start, and after the last save | On the other computer: *"‹computer› saved a newer handoff; it's waiting in your Personal Sync on GitHub."* with a **Back up now** button, once the app's last check of GitHub has seen it. On this computer, the **Agent harnesses** tab says *"N files are only on this computer"* with **Back up now** |
| **Wiki pages, chat conversations, domain schemas, Health dismissals** | Your knowledge folder (`domains/`) | ① Personal Sync — the same **Back up now** | The same | Not a Setup check — **Backup** shows ◆ only when the backup needs you (changes waiting 3 days or more, a failed backup); the count of changes waiting is in its tooltip and on the Backup page |
| **Your computer's name** (v4.12.0) | This computer's setting, published in **the computer file** `.curator/computers/‹install›.json` in your knowledge folder | ① Personal Sync — the same **Back up now** (only while Backup is connected) | **Rename** once, on that computer | Another computer shows its tidied host name until the first backup after you named it |
| **Which computer backed up, and when** (v4.12.0) | **The backup's own record** — each backup notes which copy of The Curator made it | ① Read from GitHub's history after a check — nothing to send | Nothing | *"as of its last backup, ‹age›"*; a backup made before v4.12.0 says *"its last backup isn't known here yet"* |
| Your **source files** (`raw/`: the PDFs and text files you ingested) | Your knowledge folder | **Never synced** — they stay on the computer you ingested on | Copy them yourself if you need them elsewhere | — |
| **The code**, **`CLAUDE.md` / `AGENTS.md` / `GEMINI.md`**, and **`.curator-project`** | The project folder (a git clone) | ② The project's own git | Commit and `git push` here; `git pull` there (the first time, `git clone`) | *"AGENTS.md in ‹folder› has no Curator instructions…"* · *"‹folder› has no .curator-project…"* · *".curator-project isn't committed…"* · *"…is committed but not pushed"* |
| **Where the project folder is** on this computer | This computer's app settings | ③ Nothing — the path differs per computer | **Agent harnesses** → **Use** a folder it found, or **Choose another folder** (or **Set the folder** / **Change folder** in the instructions drawer) | The Agent harnesses tab asks *"Where is ‹project›'s code on this Mac?"*; a moved or deleted folder reads *"‹folder› isn't on this Mac."* |
| **Each tool's MCP entry** | That tool's own config file (for example `~/.claude.json`, `~/.gemini/config/mcp_config.json`) | ③ Nothing | **Projects → Connect an agent harness** (**Set it up for me** where it can: the Claude app, Cursor, Antigravity on a Mac; the Claude app on Windows), or **Copy MCP entry** in that agent's setup steps (Agent harnesses → its drawer), paste, restart the tool | The agent harness's row is not **Resumes**, and in its drawer the *Connected to The Curator* line reads *To do.* A to-fix line when the file is empty, not valid JSON or can't be opened, or the entry points at another knowledge folder or a missing file |
| **The two skills** (`my-curator`, `curator-continuity`) | The tool's skills folder — or, for the Claude app, your Claude account | ③ Nothing (skills uploaded to your Claude account follow the account) | Download the two `.zip` files from step ② of the tool's setup guide and unzip them into the tool's skills folder (for the Claude app, upload them to your account) | *"‹tool›'s … skill is older than the copy this app carries"* · *"‹tool› has the … skill but not …"* · *can't check here* for skills held by your Claude account |
| **Hooks** (optional) | The tool's hook settings | ③ Nothing | `my-curator install-hooks <tool>` on each computer (source install) | The row's hooks mark reads *not wired (optional)* — never a to-fix line |
| **Agent harnesses you added** to Setup, and ones you named yourself | This computer's app settings | ③ Nothing | **Connect an agent harness** (or **Connect an agent harness**) again on the other computer | The harness is simply not listed there |
| **Tokens** (the GitHub token Backup uses, a Shared Brain token) | This computer's settings files, never in the knowledge folder | ③ **Never** — no route carries a token | Enter it once per computer | Backup's Connection row: *Token refused* |
| **API keys, the Personal Sync connection, app settings** (Window, Your harness's share, the Pro switch, the menu bar icon) | This computer's app settings (`.curator-config.json`, `.sync-config.json`) | ③ Nothing | Enter the key and connect Sync once per computer ([§15](#setting-up-a-second-or-third-computer)) | — (not a Setup check) |

#### A day with two computers

1. **Mac A, before you start.** In the project folder, `git pull`. In The Curator, **Back up now**.
2. **Work.** Start a new conversation in your agent harness. It reads the project's context first, then
   works, and saves a handoff under its own scope as it goes.
3. **Mac A, when you stop.** Make sure the agent saved (ask it to, if it didn't). Then **Back up now**
   — *after* the last save. Commit and `git push` the code.
4. **Mac B, before you start.** **Back up now**, then `git pull` in the project folder.
5. **Work on Mac B.** Start a new conversation (or say *"continue"* in an open one). It opens the
   newest handoff — the one Mac A just saved — and should say it came from another machine.
6. **Mac B, when you stop.** Step 3 again. Next time on Mac A, start from step 1.

**Common mistakes, and what the Agent harnesses tab shows for each:**

| Mistake | What happens | What the app shows |
|---|---|---|
| No **Back up now** on Mac A after the last save | Mac B's agent opens an older handoff | Nothing on Mac B — the handoff never reached GitHub. Mac A's **Agent harnesses** tab says *"N files are only on this computer"* |
| No **Back up now** on Mac B before starting | Same: an older handoff | On Mac B: *"‹Mac A› saved a newer handoff; it's waiting in your Personal Sync on GitHub."* with **Back up now** |
| Instructions pasted into `AGENTS.md` on Mac A, but not committed and pushed | Mac B's copy has no instructions; its tool doesn't know the project and may save under another tool's scope | On Mac B: *"AGENTS.md in ‹folder› has no Curator instructions…"*. On Mac A, the file's reader says *"Not committed to the project's git yet."* |
| `.curator-project` created but not committed (or not pushed) | Agents and hooks on Mac B can't tell which project the folder is | On Mac A: *"…isn't committed…"* or *"…is committed but not pushed"*. On Mac B: *"‹folder› has no .curator-project…"* |
| No `git pull` on Mac B | Mac B keeps the old instruction files and marker | The same lines as the two rows above, until you pull |
| Expecting **Back up now** to bring `CLAUDE.md` or `AGENTS.md` | It never will — those travel by the project's git | The same *"no Curator instructions"* line |
| Expecting to paste the instructions into the agent app itself | Nothing to paste there: the agent reads `AGENTS.md` / `CLAUDE.md` / `GEMINI.md` from the folder you open it in | **Agent harnesses**: the instructions row and drawer and each agent's *Knows this project* line — *"Nothing to paste into ‹agent› itself — it reads ‹file› from the folder you open."* with **Copy the instructions** and **Show the file** |
| Opening the agent in a folder above the project, or in another copy of it | It reads that folder's instructions (or none) | **Agent harnesses**: *"Another copy of ‹project› is on this Mac."* (with how far behind it is, as of its last fetch); the agent's **Which folder, and how to check?** sheet |
| The tool, its skills or its MCP entry never set up on Mac B | The agent on Mac B has no Curator tools, or older skills | On Mac B: the agent harness's row is not **Resumes**; its setup steps show which step is left |

**The three routes, in the app.** The Agent harnesses tab's **Record** band carries them as a table — **What ·
Travels by** — Handoffs, the brief, documents and the wiki: **Back up now**; the instruction file and
`.curator-project`: **your project's git**; the agent connection, skills and hooks: **set up on each
computer** ([§13e](#13e-the-setup-check-in-the-app)).

### Where each agent harness runs — one setup, several places

Most agent harnesses run in several places — a terminal command, a desktop app, an editor
extension — and **every one of those places reads the same setup on a computer**: one MCP entry,
one skills folder, the same instruction file. Set the harness up once (route ③, on each computer)
and each place has it. So The Curator lists **one entry per agent harness**, and says where it runs
in one plain line: *"Runs in Terminal · ChatGPT app · IDE extension"*.

- **Simple** names only the places the maker confirms share the setup. **Pro** also names the
  unconfirmed ones, marked *(not confirmed)*, and marks the places it **found on this computer**
  *(found here)* — an app in Applications, a command on your PATH, a VS Code extension's folder
  name. It reads names only, never a file's contents; where it can't tell, it says nothing.
- A place never changes whether a harness **Resumes**: the setup is the harness's, not the place's.
  The Curator cannot tell which place a save came from, and never claims one.
- A place that runs on the maker's servers (a cloud or web version) **cannot reach The Curator on
  your computer** — it is not a separate setup, it is out of reach.

| Agent harness | Runs in (one setup) | MCP entry | Skills folder | Instruction file | Checked against |
|---|---|---|---|---|---|
| **Claude Code** | Terminal · VS Code · JetBrains | `~/.claude.json` (or `.mcp.json` in a project). Only this file makes it **Ready**; named only in the Claude app's file it reads **Connected in the Claude app only** (v4.11.1, owner 2026-12-03) | `~/.claude/skills` | `CLAUDE.md` | code.claude.com (settings, desktop, plugins), 2026-12-02 |
| **Claude app (chat)** — Your brain | the Claude app's **Chat** · its **Code** tab | `claude_desktop_config.json` (Mac: `~/Library/Application Support/Claude/`). **One install covers the Chat and the Code tab**, and it is **Ready** when this file names The Curator — also when The Curator will not rewrite the file itself | on your Claude account (Customize → Skills) — can't be checked here | none (no project) | modelcontextprotocol.io; code.claude.com/docs/en/desktop, 2026-12-02 |
| **Codex** | Terminal (`codex`) · ChatGPT app · IDE extension | `~/.codex/config.toml` — *"The ChatGPT desktop app, Codex CLI, and IDE extension share this configuration."* | `~/.agents/skills` | `AGENTS.md` | learn.chatgpt.com (MCP, skills, AGENTS.md), 2026-12-02 |
| **Antigravity** | IDE · Terminal (`agy`) — *App: not confirmed (Google names the settings file for the IDE and the CLI only)* | `~/.gemini/config/mcp_config.json` (and two more files the app reads, observed) | `~/.gemini/config/skills` (or a plugin under it) | `AGENTS.md`, `GEMINI.md` | antigravity.google/docs |
| **Gemini CLI** | Terminal (`gemini`) · VS Code (Gemini Code Assist) | `~/.gemini/settings.json` | `~/.gemini/skills` or `~/.agents/skills` | `GEMINI.md` | geminicli.com; docs.cloud.google.com (agent mode), 2026-12-02 |
| **Gemini Code Assist in JetBrains** — its own setup | JetBrains | its own `mcp.json` in the IDE's configuration folder | — | — | docs.cloud.google.com, 2026-12-02; **The Curator can't check it** |
| **GitHub Copilot** | Terminal (`copilot`) · VS Code | `~/.copilot/mcp-config.json` (GitHub says Copilot in VS Code shares these servers but does not name the file: not confirmed) | `~/.copilot/skills` or `~/.agents/skills` | `AGENTS.md`, `.github/copilot-instructions.md` (also `CLAUDE.md`, `GEMINI.md`, read 2026-10-31) | docs.github.com; code.visualstudio.com, 2026-12-02 |
| **Cursor** | Editor · Terminal (`grok`) — *Agents Window and `cursor-agent`: not confirmed* | `~/.cursor/mcp.json` (*"the editor or the Grok Build TUI"*) | `~/.agents/skills`, `~/.cursor/skills` (and `~/.claude/skills`) | `AGENTS.md`, `.cursor/rules` | docs.grok.com/build, 2026-12-02 |
| **Cline** | VS Code · JetBrains · Terminal (`cline`) | `~/.cline/data/settings/cline_mcp_settings.json` | `~/.cline/skills` or `~/.agents/skills` | `AGENTS.md` (and `.clinerules/`) | docs.cline.bot; the installed VS Code extension, 2026-12-02 |
| **OpenCode** | Terminal (`opencode`) — *desktop app, IDE extension: not confirmed* | `~/.config/opencode/opencode.json(c)` | `.agents/skills` in the project, `~/.claude/skills` | `AGENTS.md`, `CLAUDE.md` | opencode.ai/docs |
| **Kilo** | Terminal — *VS Code, JetBrains: not confirmed* | `~/.config/kilo/kilo.json(c)` | `~/.kilo/skills` or `~/.agents/skills` | `AGENTS.md` | kilo.ai/docs, 2026-12-02 |
| **Devin Desktop (Windsurf)** | Devin Desktop · Terminal (Devin CLI) · the Windsurf plugin's Cascade | `~/.config/devin/mcp_config.json` (older: `~/.config/devin/config.json`; the Windsurf editor's `~/.codeium/windsurf/mcp_config.json`) | `~/.config/devin/skills` or `~/.agents/skills` | `AGENTS.md` (and `.devin/rules/`) | docs.devin.ai, 2026-12-02 |
| **goose** | Terminal — *goose Desktop: not confirmed* | `~/.config/goose/config.yaml` | `~/.agents/skills` (and `~/.claude/skills`) | `AGENTS.md`, then `.goosehints` | goose-docs.ai, 2026-12-02 |
| **DeepSeek Harness** | Terminal (`dsh`) — *desktop app, web UI: not confirmed* | `~/.dsh/cordis.patch.yml` | `~/.agents/skills` (and `.dsh/skills`) | `AGENTS.md`, `CLAUDE.md` | its source on GitHub |
| **Zed** | Editor | its `settings.json` (`context_servers`) | `~/.agents/skills` | the first of `.rules` … `AGENTS.md` … `CLAUDE.md` | zed.dev/docs, 2026-12-02 |

*Gemini CLI, 18 June 2026:* Google moved free, Google AI Pro and Ultra individual accounts from
Gemini CLI to the Antigravity CLI; Standard and Enterprise licences and paid API keys are unchanged
(Google's post of 19 May 2026). The Gemini CLI row stays; its drawer says so, with the date.

Makers rename and move things often (Windsurf is now Devin Desktop; Cursor's docs now live under
Grok Build). Each row above says when it was checked; anything not confirmed is labelled so, never
asserted.

### The checklist

| # | Do this | When | How | How to check | Where the app shows it |
|---|---|---|---|---|---|
| 1 | **The latest Curator on every computer** | After every release | **Settings › General › Check for updates**. Then quit and reopen each agent harness, so none keeps an old bridge process running | The Software update row reads the same version (*"running v…"*) on every computer. **Settings › Agents** warns if a client still has a bridge from before the update | The Agent harnesses tab's **Record** band *(Pro: its Curator version column)*: the version each computer last saved with (*not recorded* for a save made before v3.77.0) |
| 2 | **The Curator's MCP configured in every agent harness** | Once per tool, per computer (again if the app or your knowledge folder moves) | **Projects → Connect an agent harness** — **Set it up for me** for the Claude app, Cursor, Antigravity (Mac; the Claude app on Windows). Other harnesses: **Copy MCP entry** in its setup steps, pasted into that tool's file (below) | Ask the agent to list its `my-curator` tools — all 24 should be there | The agent harness's drawer on **Agent harnesses** — its *Connected to The Curator* line (Pro: the **Connection** column). A notice for a broken file or a stale entry |
| 3 | **Both skills, current, in every agent harness** | Once per tool, per computer — and again after every release that changes a skill | Download the two `.zip` files from step ② of the tool's guide, or copy the whole `skills/my-curator/` and `skills/curator-continuity/` folders, to where that tool reads skills (below) | Ask *"what skills are available?"* | The agent harness's drawer on **Agent harnesses** — its *Knows how to use The Curator* line (Pro: the **Skills** column). A notice when a skill is older than the app's copy, or one of the two is missing; *can't check here* for skills held by your Claude account |
| 4 | **The Copy agent instructions block at the TOP of both `CLAUDE.md` and `AGENTS.md`** | Once per project repository — and again after a release that changes the block | **Copy the instructions** for **this** project (the Agent harnesses tab's **This project's instructions** row, any agent's *Knows this project* line, or the Projects page's **"···"** menu), paste at the very top of each file, then commit and push | The agent's first reply names the rules from your brief | **Agent harnesses**: the instructions row and drawer, each agent's *Knows this project* line (Pro: the **Instructions** column), and a notice per file in trouble — *no Curator block*, *names ‹other project›*, *block outdated*, *block doesn't name the domain*, *block past what it reads*. A block with your own additions reads *current, with your edits* (Ready). A file opens in the reader, block framed, with what differs listed |
| 5 | **Commit `.curator-project`** | Once per project repository | **Copy marker line**, into a file named `.curator-project` at the repository root; commit and push it. Setup's to-fix line hands you one command that does all three | `git ls-files .curator-project` prints the name | **Agent harnesses**: a notice when it is missing, names another project, is not committed or not pushed; the evidence under **Every step, in full** in an agent harness's drawer lists the repository files checked |
| 6 | **Back up now before you start, and after your last save** | Every session, on every computer | **Backup** in the rail → **Back up now** | The Backup page says *Everything here is on GitHub* after your last save | **Agent harnesses**: *"N files are only on this computer"* with **Back up now**; a notice when another computer's newer handoff is waiting on GitHub. The Record band: *Not sent* |
| 7 | **Pull and push the project's code** | Every session | `git pull` before you start, commit and `git push` when you stop | `git status` is clean and not behind | Only for `.curator-project` (row 5). The rest of the code is yours to check |
| 8 | **Start a new conversation, or say "continue"** | Every time you switch tool or computer | A new conversation always reads first. Since v3.76.1 the block also tells an open one to read again on *"continue"* or *"resume"* | The agent's reply says which handoff it opened, from which tool and machine | Not checked. An agent harness reads **Resumes** only after it has saved this project from this computer — its fourth check, *the proof*; its drawer's **Open this project in ‹harness› ›** gives a prompt that prints the folder it was opened in |
| 9 | *Optional:* **hooks** | Once per tool, per computer | `my-curator install-hooks claude-code` · `my-curator install-hooks antigravity` | `my-curator hook-log` lists every hook run. Antigravity's session-start hook was seen running once, on the maintainer's Mac, on 2026-09-26; its end-of-session save ask has **not** been observed | Pro's **Table** view on Agent harnesses: the **Hooks** column — *not wired*, *wired · seen ‹age›* or *not seen running*; never a to-fix notice, never part of **Ready** |
| 10 | **Check it** | After any setup change | **Check again** on the Agent harnesses tab (it also re-checks by itself when you come back to the window). In a terminal: `my-curator doctor` in the project folder | The app shows rows 1–6 and 9 for this computer; `doctor` reads rows 2–5 and 9 | Rows 7 (beyond the marker) and 8 stay yours |

### Each step, in a little more detail

**1 — The latest Curator.** The MCP bridge each tool launches is part of The Curator, so the
store's rules — which handoff counts as newest, which scope a save lands in — are the rules of the
version on *that* computer. Since v3.74.0 "newest" is decided by the agent's own recorded save time
rather than by when a file arrived; since v3.76.0 a save that names no scope lands in its tool's own
scope. A computer still on an older version plays by the older rules. After an update, quit and
reopen each agent harness: a bridge that was already running keeps running the old code
([§16, Version and updates](#version-and-updates)).

**2 — The MCP, per tool.** On a Mac, **Projects → Connect an agent harness** (or, with Pro on, **Settings › Agents →
Agent harnesses → Install for me**) writes the entry for **the Claude app, Cursor and Antigravity** for you (preview first, original
kept, one-click **Remove** and **Restore original** — see [what it writes](#connecting-your-tools-install-for-me-v3850)).
On Windows it does the same for **the Claude app only** (new in v3.86.0; it refuses and tells you
why when it cannot tell which settings file is the live one). For every other tool, or on Linux, copy the entry and paste it in yourself: the snippet is in
the common `mcpServers` shape. Where it goes:

| Tool | File | Notes |
|---|---|---|
| Claude app (chat) | Mac: `~/Library/Application Support/Claude/claude_desktop_config.json`. Windows: one of several (for example `%APPDATA%\Claude\claude_desktop_config.json` or a file under `%LOCALAPPDATA%\Claude-Data\…`); the row names the one in use | **Install for me** on Mac and Windows (quit the Claude app first — it rewrites its own file; on Windows it is required: system tray → Quit, or the install is refused) |
| Cursor | `~/.cursor/mcp.json` | **Install for me**; the entry needs `"type": "stdio"`, which it adds |
| Claude Code | `~/.claude.json` (for you), or `.mcp.json` in a project | The same `mcpServers` shape |
| Antigravity | `~/.gemini/config/mcp_config.json` (the documented one), plus `~/.gemini/antigravity/mcp_config.json` and `~/.gemini/antigravity-ide/mcp_config.json`; or `.agents/mcp_config.json` in a project | **Three separate user files** — `my-curator doctor` checks all of them. **Install for me** writes the documented file, and the other two only when they already exist (it never creates them) |
| opencode | `~/.config/opencode/opencode.json` (or `opencode.jsonc`, or `config.json` — opencode merges all three), or `opencode.json` in a project | A different shape: the key is `mcp`, the entry needs `"type": "local"`, the command and its arguments are **one array**, and environment variables go under `environment` |
| DeepSeek Harness (`dsh`) *(verified from source, v3.78.0)* | `~/.dsh/cordis.patch.yml` (every profile), or `~/.dsh/profiles/<name>/cordis.patch.yml` for one profile — **never `cordis.yml`**, which `dsh` rewrites to empty on every launch | A Cordis **patch** layer, not a plain map: the entry is one `- insert:` item naming the `@deepseek-ai/dsh-mcp-client` plugin. Merge it into the file; do not copy over it. `dsh` scrubs credential-shaped variables it *inherits* from its own environment before starting the bridge (an explicit `env` in the entry still reaches it); The Curator's entry needs none — its arguments travel on the command line |

**3 — Both skills, per tool.** `my-curator` carries how to work with the wiki; `curator-continuity`
carries how to write a good handoff and when to save. Copy each skill **folder whole** — both have
companion files beside `SKILL.md` (for example `brief-authority.md`, `maintenance.md`), and a skill
missing one is incomplete.

| Tool | Where the skills go | Keeping them current |
|---|---|---|
| Claude app (Desktop, or the web) | Uploaded by hand to your Claude account: **Customize → Skills** → **+** → upload the `.zip` from **Settings › Agents → Skills** (Pro), or from the connect flow's skills step | Re-upload after each release that changes a skill. Nothing checks this for you |
| Claude Code | `~/.claude/skills/<skill>/` | Copy the folders again; `diff -r` against the repository's `skills/` folder shows any difference |
| Antigravity | `~/.gemini/config/plugins/the-curator/skills/<skill>/` (or `~/.gemini/config/skills/`, or `.agents/` in the project) | **Re-copy after each release that changes a skill.** `my-curator doctor` names any file that differs or is missing |
| opencode | `.agents/skills/<skill>/` in the project (from opencode's documentation) | Copy the folders again |
| Codex, GitHub Copilot, Cursor, Cline, Gemini CLI, Kilo, Devin Desktop, goose, Zed | `~/.agents/skills/<skill>/` — the one folder all of them read (each also has its own; see [where each agent harness runs](#where-each-agent-harness-runs--one-setup-several-places)) | Copy the folders again. One copy in `~/.agents/skills` serves every one of them |

A release that changes a skill says so in its release notes. The skills are what tell an agent to
save at all; the block in step 4 is what makes sure the agent goes and looks, on tools that do not
switch a skill on by themselves ([§13b](#making-sure-your-agent-actually-does-it)).

**4 — The block, at the top of both files.** Claude Code reads `CLAUDE.md`; Antigravity reads
`AGENTS.md` (or `GEMINI.md`) and **not** `CLAUDE.md`; opencode, Codex and Cursor read `AGENTS.md`
too. So put the block in **both** `CLAUDE.md` and `AGENTS.md`, identical, at the very top — some
tools cut a long file off, and the top is always read. The text is **the same for every project
except the project's name**, so always use *that project's own* **Copy agent instructions** button
rather than copying the block from another repository. When a release changes the block (v3.76.0
and v3.76.1 both did), copy it again and replace the old one in every project repository, on every
computer's checkout — or commit the change once and pull it on the others.

**5 — `.curator-project`, committed.** One line, `domain/project`. The skill, the hooks and the
`my-curator` command read it to know which project this folder is; without it they fall back to
your default domain — possibly the wrong project — and the skill asks you instead. **Commit it:**
a marker that exists only in one checkout is missing on every other clone. That was a real miss in
the maintainer's own two-computer test on 2026-09-26.

**6 — Personal Sync, both ends of a session.** Press **Back up now** before you start (so this
computer has the other's latest handoff) and again **after the last save** (so the other computer
can get this one). Each computer saves into its own folder, so a forgotten sync never overwrites
anything — it only means the next session reads an older handoff
([§15](#15-sync-across-computers)). Back up now carries your whole knowledge folder — never the
project's `CLAUDE.md`, `AGENTS.md` or `.curator-project`
([what travels how](#what-travels-between-your-computers-and-how)).

**7 — The code, both ends of a session.** Working state and code travel separately
([what travels how](#what-travels-between-your-computers-and-how)). A handoff that says
"tests are green at commit X" is only useful on a checkout that has commit X — and an instruction
file you changed on one computer reaches the other only through `git push` and `git pull`.

**8 — New conversation, or "continue".** What a conversation read when it started can be hours
old. A **new** conversation always reads The Curator first. An **open** one reads again only when
told to — since v3.76.1 the block tells it to on *"continue"*, *"resume"* or after a pause. If your
tool doesn't, start a new conversation. When a handoff came from the other tool or the other
computer, the agent should say so and check its next steps against this checkout before acting.

**9 — Hooks, if you want them.** A hook hands the project's context to the agent at the start and
asks for a save at the end, without relying on the agent to remember
([§13c](#hooks-what-they-can-do-on-your-harness-and-what-they-cannot)). On Claude Code they were
measured in headless mode on 2026-09-20 (start: yes; the end-of-session ask never fired in that
mode). Antigravity's are built from its documentation; its session-start hook was seen working
once, on 2026-09-26, from a project-level `.agents/hooks.json`, and its end-of-session ask has
**not** been observed ([§13e](#13e-the-setup-check-in-the-app)). If your brief uses one scope per
session, add `--scope <name>` to the `my-curator hook …` commands in that tool's hook settings
(not to `install-hooks`, whose own `--scope` chooses which settings file to write).
`install-hooks` needs the `my-curator` command, which comes from a source install, not the Mac app.

**10 — Check it.** In the app: **Projects → the project → Agent harnesses**, and **Check again** after a
change ([§13e](#13e-the-setup-check-in-the-app)). It reads, for this project on this computer, every
row above except 7 and 8, and hands you a fix for each thing that is wrong. In a terminal:
`my-curator doctor`, read-only and always safe to run. In the project folder it tells you which
project the folder resolves to and how, which agent-tool config files exist and whether each points
at the bridge, which instruction file your tool will actually read and whether the block is in it,
which hooks are installed, and — for Antigravity — whether the installed skills match this version
file by file ([§13c](#13c-making-capture-real--the-command-the-hooks-and-the-meter)). It comes with
a source install (`npm link` puts it on your `PATH`); the Mac app does not ship it.

> **What was actually measured — and what was not.**
>
> - **Two tools, one computer (2026-09-25).** In the maintainer's live test, Antigravity listed all
>   24 `my-curator` tools, and a handover **Claude Code → Antigravity → Claude Code** worked
>   unprompted with one scope per tool: Antigravity read `AGENTS.md`, called
>   `get_project_context` on *"Continue."*, and saved under `antigravity`.
> - **The overwrite, seen once (2026-09-25).** On a project with no `AGENTS.md`, Antigravity still
>   read and saved unprompted — but to `main`, replacing Claude Code's handoff there; the replaced
>   text was lost. Since v3.74.0 such a save still succeeds but says whose handoff it replaced, and
>   the replaced text is kept as `previous.md`; since v3.76.0 the block and the default scope keep
>   each tool in its own scope.
> - **Two computers, through Personal Sync (2026-09-26).** Claude Code on one computer saved and
>   synced; on the other, a **new** Antigravity conversation read first and opened the newest
>   handoff by the agents' own save times, with each computer's copy kept apart. The reverse
>   direction also worked: Claude Code, told *"Continue"*, opened the other computer's newer
>   Antigravity handoff.
> - **The one failure, and its fix.** An Antigravity conversation that was **already open** was
>   told *"continue"* and worked from its old context without reading again. The v3.76.1 sentence
>   was then measured (Claude Code, headless, a second tool's save between two turns): Sonnet 5
>   read again **0 of 8** times without it, **8 of 8** with it. Haiku 4.5 showed no measurable
>   difference (4 runs each).
> - **Not measured yet:** Antigravity's Stop hook (its session-start hook was seen working on
>   2026-09-26 — see [§13e](#13e-the-setup-check-in-the-app)); a live handover involving opencode, Codex or Cursor
>   (opencode was measured headless on 2026-09-10, for whether it switches the skill on — 4 of 4);
>   the re-read habit on small models; an edited copy of the block.

---

## 13e. The Setup check in the app

*New in v3.77.0 as step 5 "Setup"; one row per agent harness in v4.2.0; the **Agents** tab of the
Projects page from v4.3.0; since 6.1 the **Agent harnesses** tab, with each harness's checklist in
its drawer.* The check is the same; where it lives and how it looks changed.

> **The Agent harnesses tab, in one sentence:** *the agent harnesses that can open this project's
> handoffs* — and, for each one, whether it can resume this project on each computer, and the one
> thing to do if not.

**What an agent harness is.** The app your agent runs in — Claude Code, Claude Desktop, Codex,
Cursor, Antigravity, opencode and the like. Since 6.1 the screen says **agent harness** in Simple
and in Pro alike, because one project can be worked on by several harnesses at once, on one
computer or on several. *Tools*, in The Curator, means only the 24 My Curator tools an agent calls.

<a id="the-agents-tab--one-row-per-agent"></a>

### The Agent harnesses tab — three things, and one save from this computer

An agent harness works with a project on a computer when three things are true there, and its
first save from that computer proves it:

| Check | Where it lives | How it reaches your other computer |
|---|---|---|
| **Connected to The Curator** | The harness's own settings file (its MCP entry) | ③ Nothing — set it up on each computer |
| **Knows how to use The Curator** | The harness's skills folder (the two skills) | ③ Nothing — set it up on each computer |
| **Knows this project** | A file in the **project's folder** — `AGENTS.md`, `CLAUDE.md` or `GEMINI.md` | ② The project's git — commit and push here, pull there |
| **Has saved from this ‹computer›** — *the proof* | Its handoff, in your knowledge folder | ① Back up now |

The fourth check is the **proof**, not a fourth thing to install: it is what happens when the three
setup checks hold and you give the agent a task.

**Projects → a project → Agent harnesses.** Top to bottom *(round 3; v4.12.0 and v4.13.0)*:

| Part | What it holds |
|---|---|
| **The grid** *(the picture)* | Agent harness × computer: this computer first, then each other computer *as of its last backup*. A cell is one marker and one word — **Resumes**, a ◆ reason word with **Fix it in Handoffs ›**, **Set up later**, or for another computer what its saves prove — and under it **● in use now**, *open now* or *used ‹age›*. The **Claude app** is one row (*Code tab*); a **Claude Code** row is shown only when its own setup is found here or it was used here. A row's name opens its drawer |
| **Check again** | *"checked … ago"* and **Check again** (it also re-checks by itself when you come back to the window) |
| **The steps table** *(Pro)* | One row per agent harness on this computer × **Connected** (its settings file) · **Knows The Curator** (its skills folder) · **Knows this project** (its instruction file, e.g. *"CLAUDE.md · current + your edits"*) · **Saved from here** (the proof, e.g. *"1 day"*). A harness not connected here has a quiet **Connect…** (or **Set it up for me…**). Since v4.13.0 it has no "Another computer" column and no "Next session" column: the grid says both, per computer, by name. *Can't check here* is a marker with an ⓘ, never prose in the cell. Under each name, a plain line says where it runs — *"Runs in Terminal · VS Code · JetBrains"*: the confirmed places in Simple; in Pro also the unconfirmed ones *(not confirmed)* and the ones found on this computer *(found here)* ([one setup, several places](#where-each-agent-harness-runs--one-setup-several-places)) |
| **This project's instructions** | File chips (*"✓ CLAUDE.md · current + your edits"*, *"◆ AGENTS.md · old"*), **Copy the instructions** (the primary when a file is old) and a **›** to the instructions drawer (each file with its state and what changed; **Change folder** or **Set the folder…**; the *Update AGENTS.md · 3 steps* rail and **Copy a message for your agent harness**) |
| **Skills on this Mac** *(Pro)* | One row per skills folder, which harnesses read it, and **Up to date** / **Skills old** |
| **Notices** | A to-fix line that asks for nothing; *"N files are only on this computer."* with **Back up now**; **what does not travel** (the connection, the skills, the hooks, where the project's folder is, your keys and app settings); the **project folder**, when it is not set here (**Use this folder** / **Choose another folder** / **Set the folder**) |

Needs-you items are **not drawn here**: they are all in **Needs you** on the Handoffs tab, each
with its one fix; a ◆ cell in the grid links there (**Fix it in Handoffs ›**).

With **no agent harness yet**, the tab says so in one sentence and the header's **Connect an agent
harness** is the way in.

| Marker | When | The reason, for example |
|---|---|---|
| **Needs you** | Something about this harness is wrong, or it is connected here and has steps left — including when **only its first save is left** | *"Has not saved from this Mac yet — it last saved 2 months ago on travel-air."* · *"Its instructions are out of date, so it may skip saving."* · *"It saved under another name."* · *"Set this project's folder so its instructions can be checked."* |
| **Not connected** · **Not set up** | Not set up on this computer | *"Not connected to The Curator on this Mac yet."* — the row's **Set it up for me…** opens the connect flow (a preview of the change, then Apply; nothing is written before) |
| **Resumes** | Connected here, reads current instructions, and has saved this project from this computer — or the instructions **can't be checked** because the project's folder is not set, and it saved here under its own name (any name but another harness's or `main`) in the last 7 days (*resumes, proven by its save*; its drawer's line says *Can't check here. Set this project's folder to check it.*, and the folder is one item in Needs you) | Where it saved (*"this Mac · saved 8 min ago"*), or *"Ready on this Mac"* |
| **Checking…** | The check is running | — |

The reason word on the row, the drawer's line and the needs-you row are **one
word from one function**, and the marker is one judgement everywhere — the row, the steps table's
cells for this computer, the drawer and Pro's table never disagree. A step The Curator **can't check**
here (Claude Code's skills, held by your Claude account) is never counted as done. The same holds
for a skills folder The Curator could not read: GitHub Copilot CLI, goose and Kilo keep skills in
`.agents/skills/` in the project's folder, which is read only once that folder is set, so until
then the check says *"Its skills can't be checked here"* and never "not installed". A harness saved
on two computers counts its own save from THIS one, however old, not only the newest save anywhere;
a computer is shown by its **name**, never by its folder id such as `studio-mac-aa11bb`. A save
**under another name made on another computer** is that computer's matter: this computer's row
follows its own checks and its own save, and a notice names the other computer (the fix there is
usually `git pull`). A notice also says when **another copy of this project is on this computer**
(*"Another copy of ‹project› is on this Mac."* — a folder whose `.curator-project` names this
project, or whose origin is the same repository; how many commits it is behind *as of its last
fetch*, only when git knows a number above zero; The Curator never fetches) with **Use the other
one**. A linked git worktree of the same repository (for example under `.claude/worktrees/`) is not
another copy.

**Coming back to the tab** — from another place in the app — paints the last reading for this
project at once and checks again behind it.

### The agent harness's drawer — the checklist

A row's name or **›** (or the **›** on its needs-you row) opens the harness in the
[drawer](#the-drawer--one-reader-on-the-right) on the right — kicker *agent harness*, its name and
**ⓘ**, its marker and reason:

1. **Three things and one save · this ‹computer›** — the checklist card: the four checks above,
   each with where it lives, its route (*this Mac only*, *project's git*, *Back up now*), its state in
   words first (*Done.*, *To do.*, *To fix.*, *Can't check here.*, *Not checked yet.*), a plain
   reason and **one action** (*Set it up for me*, *Get the skills*, *Show the entry*, *Copy the
   first message*…). The instructions line is the one exception: it **always** offers **Copy the
   instructions** and **Show the file**, current or not — there is nothing to paste into the agent
   app itself; it reads the file from the folder you open. The one line that is your next step is
   tinted. A harness that resumes folds the card to one line of ticks.
2. **Open this project in ‹harness› ›** — the folder sheet ([below](#open-this-project-in-agent)).
3. **On your other computers** — what a save from each one proves (*"saved 2 months ago — that
   proves it was connected and knew this project there."*; a save under another name: *"connected
   there; it does not know this project's name yet."*), and that The Curator reads setup on this
   computer only.
4. *With Pro on*, the facts: project folder, saves in 7 days, hooks (optional), the instruction
   file.
5. **Every step, in full** — folded: the v4.9.0 step-by-step reader — the one step left first, with
   the exact folder, **Copy**, **Show in Finder** and **Copy the first message**; then what is done
   on this computer; then what The Curator read here (the evidence).

The footer holds **Remove from this computer's list** for a harness you added yourself
([what removing does](#adding-a-harness)) and **Close**. Close the drawer — **Esc**, **✕** or **Close** — and focus returns to the row
you came from. **Check again** with a drawer open updates it in place. *(Round 3: a resuming harness's drawer shows four separate status checks; one with a step left shows the to-do steps rail; the instructions line has a fold, **Your edits** or **What changed**, with the word-level difference drawn without colour. The checklist below is the same content.)*

<a id="open-this-project-in-agent"></a>

**Open this project in ‹harness›.** The sheet gives the exact folder (**Copy**, **Show in Finder**)
— *"open this folder, not a folder above it, and not another copy"* — and three steps: open the
folder with the harness's open-folder command (The Curator has **not** checked each harness's menu
words, and the sheet says so), check it is the same folder (its file list shows the instruction file
and `.curator-project` that are really there, or paste the **check prompt** — it should answer with
this folder and the line that folder's `.curator-project` holds, as it is; with no
`.curator-project` there the sheet says so and offers **Copy the project line**), and let it save.
The sheet repeats the *another copy on this computer* notice and, when the folder is not set, asks
for it. The folder an agent's save came from is **not recorded** yet, so the sheet says it is
*unknown* rather than guessing.

### What Pro adds — every check in one table

With Pro on, **the steps table** appears under the grid — this computer's four checks per agent
harness, with no column for another computer and no "Next session" column (v4.13.0: the grid says
both, per computer, by name) — and **Skills on this Mac** appears (one row per skills folder).
*(Round 3: the **Rows / Table** switch of 6.1 is gone; Pro's **All computers / This ‹computer›*
switch until 6.1, and the **Per harness** view until v4.6.0, are retired. The columns below are
the drawer's facts and the earlier table's; on screen the table's columns are the four checks.)*

| Column | What it holds |
|---|---|
| **Agent harness** · **Computer** | Which harness, on which computer |
| **Status** · **Reason** | The same marker and the same reason as the row |
| **Connection** · **Skills** *(this computer only)* | One word each: *configured*, *needs a fix*, *can't check here*, *no*…; where this computer is not connected, **Set it up for me…** |
| **Instructions** *(project's git)* | The file's state |
| **Saved from it** *(the note: Back up now)* · **Saves 7 d** | When it last saved this project from that computer (*not yet*), and how many times in 7 days |
| **Hooks** *(optional)* | *not wired* · *wired · seen ‹age›* · *not seen running* — hooks remind an agent to read at the start and to save before it stops; they never decide **Ready** |

**Another computer's row.** The Curator cannot read another computer's files. A cell there says only
what a save proves — *"worked 2 months ago (its last save)"* for the connection, and for the
instructions when the save was under the harness's own name — and *unknown* for the rest, never
*done*. Its Reason reads *"Can't read another computer's files"*, or, when its last save there went
under another name, *"Its last save there went under “main”"*. The route each check travels by sits
under its column name. A row opens that harness's drawer. The notices and Needs you are
the same ones Simple shows — Pro adds data, never a warning Simple lacks.

### How the check works

The checklist in
[§13d](#13d-working-with-several-agent-tools-and-several-computers--the-setup-checklist) is visible
in the app, for one project on one computer, so you do not have to check it by hand. v3.78.0 rebuilt
the check — then step 5 of the Context page — and answered a
list of questions the first version left open: what an empty or broken config file means, how many
*computers* you actually have when one Mac runs both the DMG and a source checkout, why a repository
folder is needed at all, and what **Back up now** on this row actually syncs. **v3.79.0 did not change
what is checked — it changed whether you can tell what a to-fix line is asking of you**: every note
now says what is wrong *and* why it matters and what to do, in two lines instead of one; the git
commands it hands you now include the push (and a `git pull` first, when the marker might already
exist on another computer); and two new readers — one for a repository file, one for a computer —
open in the app's right-side panel instead of asking you to read a raw file.

**Where it is.** **Projects** → open a project → the **Agent harnesses** tab (the header's status
sentence also names an agent harness that needs you, and the tab's label counts them). The machine-wide detail
is in **Settings › Agents** (with Pro on, its **Agent harnesses**).

**Nothing shows when nothing is wrong.** A project with no faults simply has no notices — there is
no card, no score and no percentage anywhere on the tab, on purpose: a "9/10" reads as a grade, and
a grade invites optimising the number instead of the ten real things it stands for.

**The to-fix notes, loud, in two lines (v3.79.0; kit notices since v4.3.0).** Each one is its own
notice, in Simple and in Pro, with its own fix button(s) right beside it — never a list you have to
open first. **The title says what is wrong**, naming the file, the computer or the date (*"AGENTS.md in `~/code/ott` has no
Curator instructions"*); **the line under it says why it matters and what to do** (*"…so Antigravity doesn't
know this project and may overwrite another tool's handoff. Paste them at the very top (create the
file if it isn't there), then commit and push."*) — the two are never glued into one run-on
sentence. **Every button's label says what pressing it does** — never a bare "Copy command": you'll
see things like **Copy instructions**, **Copy marker line**, **Copy the git command that commits and
pushes it**, **Copy the git command that commits and pushes it, then run `git pull` there**,
**Reveal AGENTS.md** (opens the exact file in Finder; on a Mac only, since v4.1.2 Windows and Linux
show no Reveal), **Back up now**, **Choose the folder**, **Open
Settings › Agents**, or — on a bridge line for Claude Desktop, Cursor or Antigravity (Claude Desktop only, on Windows) — **Install for me**
(v3.85.0), which opens Settings › Agents → Agent harnesses (Pro), the one place that writes. A line can carry more than one button — for example a missing block offers
**Copy instructions**, **Reveal AGENTS.md** *and* the git command, in that order, because there is
more than one safe next action. A note that names a bad config file (below) also says what to do
about *that* file specifically, by name.

**The wrong-name save.** If a tool's newest save went under a name that is not its own — Antigravity
saved under `main` rather than `antigravity`, say — what the note tells you depends on whether the
instructions it reads are already current. **If the block is *not* current**, there is nothing new
to say: the block's own to-fix line (above) gets one more clause — *"…That is why its 25 Sep save
went under 'main'."* — because fixing the block also fixes the save. **If the block *is* already
current**, that is its own separate line, because there is nothing about the block to fix: *"Your
instructions here are already current, so this clears the next time Antigravity saves"* — and it
carries **no button at all** when the save was made on this computer. When that save came from
*another* computer, the detail adds "…after that computer runs `git pull`", or, if this Mac's own
current copy isn't committed and pushed yet, it says so and hands you the commit-and-push command
instead — a `git pull` there cannot bring a file this Mac never pushed.

**Every warning kind, in one table.**

| You'll see | What it means | What to do | Which computer |
|---|---|---|---|
| A tool's config file **is empty / not valid JSON / can't open** | That file told the check nothing, and no other file of that tool proves the bridge either | Open the tool once (it may fill the file), or fix the syntax, or check macOS's Privacy & Security — then **Check again** | This one |
| MCP entry **reads a different knowledge folder**, or its **launch file is missing** | The entry points somewhere stale — an old install, a moved folder | **Install for me** (Claude Desktop, Cursor, Antigravity on a Mac; Claude Desktop on Windows), or **Copy MCP entry**, paste over the old one; then restart the tool | This one |
| MCP entry **is in one of Antigravity's config files but not the others** | Antigravity keeps three config files; a window that reads another may not reach The Curator | **Install for me** (it fills in the files that lack it), or **Copy MCP entry** and add it to the file the line names; then restart Antigravity | This one |
| Instruction file **has no Curator instructions** | The tool doesn't know this project, and its agent may overwrite another tool's handoff | **Copy instructions**, paste at the very top (create the file if needed), commit and push | The repository, from any computer that has it cloned |
| Instruction file **has another project's instructions** | The block here names a different `domain/project`, so this tool opens the wrong one | **Replace them with this project's instructions**, commit and push | Same |
| Instruction file **is outdated** | Words of the current first paragraph are missing (an older block, or one cut down by hand) — it may not re-read on "continue" or save under its own name. The notice and the file's reader say what is missing. A block whose first paragraph has every current word plus your own additions is **not** outdated: it reads *current, with your edits*, and its reader lists every addition | **Replace them with the current instructions**, commit and push | Same |
| Instruction file **doesn't name the domain** | This project's name is in more than one domain, and the block doesn't say which, so the agent harness's calls are refused as ambiguous | **Copy instructions** (they name the domain), replace the block, commit and push — or add `domain "‹domain›"` to its calls yourself | Same |
| Instruction file's block **runs past what the tool reads** | The tool caps how much of the file it loads, and the block starts or ends after that cap | Move the block to the top, commit and push | Same |
| A tool's newest save **went under another name** (a "wrong-name save") | See "The wrong-name save," above | Nothing, if the block here is current; otherwise fix the block | This one, or wherever it saved |
| A **skill is outdated**, or **one of the two is missing** | The installed copy differs from what this app carries, or only one skill is there. The line names which changed and which is current (*"my-curator changed in this update · curator-continuity is current"*, v4.11.2) | Download the current `.zip`, replace (or add) the folder, start a new session | This one |
| **This project's folder isn't on this Mac** | The repository path saved earlier no longer exists here | Clone it, then choose the folder | This one |
| **`.curator-project` is missing** | Agents and hooks here can't tell which project this folder is | If another computer has saved this project, `git pull` first; otherwise create the one-line file, commit and push | The repository |
| **`.curator-project` names another project** | Every agent here would open the wrong project | Rewrite it, commit and push | Same |
| **`.curator-project` isn't committed**, or **is committed but not pushed** | Your other computers can't get it until it reaches the remote | Commit and push (or just push) | Same |
| **A newer handoff is waiting on GitHub** | Another computer saved since your last sync | **Back up now**, before you start the agent | Personal Sync |

The states each row and cell carry are the same four (plus two you'll see less often) that used to
sit behind this step's ⓘ, moved here in v3.79.0 because they're words already on the screen:

| Mark | Means |
|---|---|
| **ready** | checked, and it works |
| **to fix** | shown above, with its fix |
| **can't check here** | nothing here to read |
| **not checked** | needs the repository folder |
| *unmeasured* | a fact nobody has measured yet (most harnesses' hooks; a custom tool's instruction file, assumed rather than checked) |
| *—* (none) | nothing to report — no config, no save, no evidence either way |

**"checked *N* ago · Check again."** The Agent harnesses tab's toolbar carries when it last read your tools'
files and this repository, with **Check again** beside it (on the Agent harnesses tab, **On this Mac**).
*(It was **Re-check** until v4.3.0; every button for it, the fix buttons included, now says
**Check again**.)* **Check again re-reads the config files and
git state — it never re-reads your repository's file contents beyond `.curator-project` and the
instruction files, and it changes nothing.** The check also runs itself automatically: when you come
back to this window (a tab focus or the app becoming visible again) and the last reading is more
than 10 seconds old, it quietly re-checks without you pressing anything — so switching from your
editor back to The Curator after fixing a file shows the fix without an extra click.

**Where the rest went (v4.3.0; 6.1).** The three Pro folds of the old step — **Agent harnesses**,
**Repository on this computer** and **Computers** — are open data: the harnesses are the Agent
harnesses tab's rows and Pro's **Table**; the project folder and the files not on GitHub yet are in
the tab's **Record** band (*This computer*), and the repository question itself is a notice on the
tab, in both layouts; the computers are the Other computers row (Pro: a column per computer) — Computer · Agent harnesses · Last
save · Not sent, and with Pro on App and Curator version (Pro's **Computers** tab from v4.3.0 until
6.1). A harness's evidence — every file it read, what each one said, and (on a Mac) a **Reveal**
for anything found — is under **Every step, in full** in its drawer. A harness you added can be removed
(see [Adding a harness](#adding-a-harness)).

> **On Windows (v4.1.2)** the Setup check reads Claude Desktop's Windows settings file (every place the
> one-click installer looks, under `%APPDATA%` and `%LOCALAPPDATA%`) and shows paths in those words, so
> it agrees with Settings › Agents; before, it looked only for the Mac's `~/Library` file and said
> "no config file found". It also recognises the Windows app's own install as this computer's, and
> compares paths without caring about upper/lower case or `\` versus `/`. The **skill `.zip` downloads on
> every platform** (it answered an error off the Mac before v4.1.2).

**"Connect an agent harness."** *(Called "+ Add a tool", then "+ Add an agent app", before v4.2.0, and "+ Add an agent harness" until v4.11.0.)*
On the Agent harnesses tab's toolbar with Pro on (in Simple the header's **Connect an agent
harness** does the same); a pick opens
the [connect flow](#connect-an-agent--one-flow) at that harness, whose first step is the same
choice. A listbox with two groups, **Known harnesses** (every harness The Curator can write
an MCP entry for, including DeepSeek Harness, that is not already a row) and **Other**, whose last
entry is **Another harness…**. Beside it, the gloss: *"An agent harness is the app your agent runs
in — Claude Code, Codex, Cursor, Antigravity…"*. The row under the pointer, or the one the arrow
keys are on, is highlighted in both themes, and the pointer turns into a hand over every row. See
"A harness that isn't listed" below for what **Another harness…** does.

<a id="adding-a-tool"></a>

### Adding a harness

*New in v3.80.0; reworded in v4.2.0.* Before v3.80.0 the menu was a plain, full-width list, and
once a harness was added there was no way to take it off and nothing said what to do next.

**The menu matches the chat composer's model picker.** Each row is two lines — the harness's
name, then what it reads and where its MCP settings live, in one short folder (for example "reads
AGENTS.md · MCP config in `~/.codex`") — with **not measured** on the right wherever that location
hasn't been verified. The menu is capped at a comfortable reading width, and its foot line says:
*"Adds it to this list so The Curator can guide you through it on this computer."*, followed by which
harnesses are already on the list. Picking a row does exactly that and nothing more — no file is
written, no config is touched.

**Adding a harness opens the connect flow at it**, and its row's **›** opens its drawer, described in
[the Agent harnesses tab](#the-agents-tab--one-row-per-agent) above — the checklist, the one step
left first under **Every step, in full**, then what is done on this computer with the route that
carries each line (**Connected to The Curator**, **Knows
how to use The Curator**, **Knows this project**), then its first save, *the proof* — the same in
both views. A to-fix line about the harness appears **inside** the step it belongs to, never a
second time above it.

**Added harnesses can be removed** — **Remove from this computer's list** in the footer of its
drawer (both layouts; Pro's table no longer has a **Remove** column). There is no
confirmation, because nothing is uninstalled: removing a harness only stops The Curator checking it on
this computer, and **Connect an agent harness** brings it straight back. Two kinds of row stay
regardless of who added them, and the reader says why: a harness that has **saved this project**
(its saves are this project's record — until you [delete those notes](#deleting-a-handoff): one
known only from its saves then leaves the list with them) and a harness whose **MCP settings on this computer already
name The Curator** (Setup found it; nobody added it, so removing it here would not match what is
actually configured).

### The three ways things travel between computers

Everything this step checks travels one of three ways, and they never mix. **The full picture — a
diagram, what lives where, a day with two computers, and the common mistakes — is in
[What travels between your computers, and how](#what-travels-between-your-computers-and-how)** in
§13d. In short:

| What | Travels by | So on a second computer… |
|---|---|---|
| Handoffs, the brief, Documents | **Personal Sync** — your private knowledge repository | **Back up now** brings it there |
| `CLAUDE.md` / `AGENTS.md` / `GEMINI.md`, `.curator-project` | The project's **own git** | Commit and push here, pull there |
| MCP settings, skills, hooks | **This computer only** | Set up again, on each computer — nothing syncs them |

*The Agent harnesses tab's **Record** band carries the same three rows as a table — **What · Travels by**: "Notes,
the brief, documents and the wiki" → **Back up now**; "The instruction file and .curator-project" →
**your project's git**; "The agent connection, skills and hooks" → **set up on each computer**.*

### The two readers — a repository file, and a computer

**A Repository file, opened (v3.79.0).** Press a repository file — an instruction file or
`.curator-project`, from a harness's evidence or a to-fix notice — and it opens in the right-side reader: the file's real
text, read-only, with the Curator block **framed** and marked with its own state (current /
outdated / names another project / past what the tool reads), a **"‹tool› reads up to here"** rule
drawn at the point a tool's cap cuts the file off (when it has one), and a **Copy current
instructions** button right on the frame. A file that doesn't exist yet explains what belongs there
instead of showing nothing. Only `.curator-project` and the instruction files of tools this project
actually lists can ever be opened here — never `~/.claude.json`, never a harness's MCP config, which
is a **separate, narrower allow-list** than the one Reveal uses elsewhere on this step (Reveal can
open a harness's config file in Finder; the reader can only ever show `.curator-project` and
instruction files, because those are the only files here that hold nothing another tool would call a
secret).

**A computer, opened.** Press a row of the computers table (the Agent harnesses tab's **Record**
band) and the reader shows that physical
computer's installs (the Mac app, a source checkout, each with its own name), **each tool's newest
save from it** with the exact name it saved under (flagged when it isn't the tool's own), and — for
this computer — your Personal Sync standing: last synced, anything pending, anything waiting on
GitHub for you.

### Config file states, and the bad-file rule

Every config file a check reads is now one of five states, shown in its evidence: **missing** (no
file there), **can't open** (found, but macOS refused to read it — a permission problem), **empty**
(0 bytes, or whitespace only — most often a tool that has not launched since being installed), **not
valid JSON** (present, but does not parse), or **ok**.

**A bad file (can't open / empty / not valid JSON) flags the tool only when no *other* file of that
tool names `my-curator`.** Antigravity keeps three separate config files; if one of them is empty
while another already names the bridge, the tool's row stays fine — the empty file is listed as a
note in its evidence, not a fault. Only when a bad file is the *one* place the entry could live does
it turn the row to-fix. The to-fix line names the file by its path and offers **Reveal**, with
guidance specific to the state — for an empty file, "open the tool once (it may fill the file), then
Check again"; for invalid JSON, "fix the syntax (or delete it if it is a leftover), then Check again"; for a
file that can't open, a pointer at macOS's Privacy & Security settings.

**A tool need not be running for its row to read *ok*.** The check only ever reads files already on
disk; it never asks a tool whether it is currently open. A closed tool with a valid, correctly filled
config file reads exactly the same as an open one.

### How many computers?

**Computers are grouped by physical machine, not by config folder.** A Mac running both the
downloaded app and a `git clone` of this repository used to read as two separate computers, because
each keeps its own install identity; v3.78.0 finds every Curator install on *this* Mac (the app's own
data folder, a repository folder you have set here if it is itself a Curator checkout, and the
install behind each agent harness's MCP entry) and folds them into **one** physical-computer row, with
each install named in the computers table with Pro on (its **App** column, in the Agent harnesses
tab's Other computers row — for example "Mac app 4.3.0"
and a source install), so a number that looks doubled is explained on the same row rather than left
for you to puzzle out.

Each row shows which tools saved from it, its newest save that has reached *this* computer, the
Curator version it saved with (recorded from v3.77.0 on; an older save reads *not recorded*), and —
for this computer only — its last sync. When the app's last check of GitHub found a newer handoff
from another computer waiting, the row says so and **Back up now** sits right beside it. Another
computer's own sync time is never recorded anywhere and is therefore never shown.

### Why a repository folder?

The `CLAUDE.md` / `AGENTS.md` / `GEMINI.md` block and the `.curator-project` marker live in your
project's **code checkout** — a different folder from your knowledge folder, and typically a
different path on every computer. Nothing recorded that folder before v3.77.0, so the app could not
check the block or the marker at all. The first time, the Agent harnesses tab asks for it.

**Auto-detected candidates.** Rather than a blank prompt, the folder note lists folders already found
on this computer that are probably this checkout, each with a one-click **Use**: a folder Claude Code
has opened whose `.curator-project` names this project; a folder this project's Documents/foundations
were read from; a folder a Curator hook started a session in for this project (read from the hook
activity log's new `repo` field — see below); and, once no marker-bearing folder turns up, a folder
whose git remote matches the GitHub repository your foundations mirror. Only a folder that actually
exists on this computer, under your home folder, and either names this project or matches its remote
is ever offered — nothing about any *other* folder Claude Code has opened is shown. The answer is
kept in this computer's own settings file and never synced — the same project lives at a different
path on each computer. A folder inside Documents or Desktop makes macOS ask once whether The Curator
may read it.

### What Back up now syncs

**Back up now**, wherever it appears on this page, pulls and pushes your **whole** knowledge folder —
every domain, not only this project's. The *"N files are only on this computer"* count (Agents) and
Pro's *Files not on GitHub yet* (Computers) add
up every domain's pending changes for the same reason, so it is not this project's own count; the
row also shows when the app last checked GitHub for incoming changes, and — because that check keeps
at most 20 file names — says so when the real number may be larger than the list it can name.

<a id="a-tool-that-isnt-listed"></a>

### A harness that isn't listed

Picking **Another harness…** (called *Custom tool…* before v4.2.0) from **Connect an agent harness**
asks for a name (1–40 characters: letters, digits,
spaces, dots, dashes, underscores) and adds a row for it. A name that turns out to match a tool The
Curator already knows (typing "claude code", say) joins that known row instead — nothing is ever
created twice. A genuinely custom row gets: a generic `mcpServers` JSON entry to paste into whatever
config file that harness reads; `AGENTS.md` as its instruction file, **assumed** rather than checked (its
Block cell reads *unmeasured*, never *to fix* — the app does not know this tool's convention, only
the common one); and both skills' `.zip` files. Its row turns **ready** only once it has actually
saved to this project from this computer under its own name — the same evidence-first rule every
other harness's row follows. Harnesses you name yourself are **kept per machine, never synced**
(another computer needs its own), and capped at 12.

### The states, restated

*ok*, *to fix*, *can't check here*, *not checked* (for example: no project folder set yet),
*unmeasured* (a fact nobody has measured — hooks on most harnesses, or a custom tool's instruction
file). Until a project folder is set, the repository checks do not run, so the tab lists only what
*was* checked, never "nothing to fix" about work it never did. The block counts as current when every
word matches the current **Copy agent instructions** text, however your editor wrapped the lines; a
block that differs in any word (an older version, or a hand edit) is *outdated*. **Fixed in v3.79.0:**
the "move the block to the top" line used to fire whenever a tool's whole file ran past its reading
cap, even when the block itself sat right at the top of that file and the tool would read it fine —
it now fires only when the block's own *end* runs past the cap, so an already-current, already-at-
the-top block never gets told to move. Evidence beats
configuration: if no config entry is found for Claude Code but Claude Code saved this project from
this computer, the cell says **working** — on the maintainer's Mac the entry lived only in Claude
Desktop's config, and a file-only check would have said "not configured" about a setup that works.

**What it reads, and what it never does.** It reads the agent harnesses' config files for one fact —
whether they name `my-curator` — and never shows their contents or any other server's entry (those
files hold other tools' API keys). It reads your project's marker and instruction files, and runs
read-only `git` in the folder. It writes nothing to a tool's config, a skill folder, or your
repository: every fix copies or reveals, and you paste. The app's only writes for this feature are
its own per-machine settings — the folder you set and the tools you added or named.

**Skills.** For tools whose skills live on this computer (Antigravity; opencode and Claude Code when
installed locally), each installed file is compared with the copy this app carries. Skills added to
your Claude account reach the Claude app from the account and leave no local copy, so Claude's row
says *can't check here*. **Settings › Agents → Skills** (Pro) offers `my-curator.zip` and
`curator-continuity.zip` of the current skills for that upload (the Mac app ships the skills since
v3.77.0).

**DeepSeek Harness (`dsh`).** Added to the tool list in v3.78.0, verified against its own source
(github.com/deepseek-ai/deepseek-harness): its MCP entry belongs in `~/.dsh/cordis.patch.yml` or a
profile's own `cordis.patch.yml` — never `cordis.yml`, which `dsh` empties on every launch — as one
`- insert:` item, and the check line-scans for it (there is no YAML parser in this app, so a
malformed patch file cannot itself be detected as broken, only missing, unopenable or empty). It
reads both `AGENTS.md` and `CLAUDE.md` — every existing one, not first-match — and its skills folders
are `.dsh/skills`, `.agents/skills`, `~/.dsh/skills` and `~/.agents/skills`. Its **hooks stay
unverified**: the hook file's location is itself a value inside `dsh`'s own patch config, set per
install, with no fixed place to look — unlike its MCP entry, which is why the two facts can read
differently on the same row.

**Hooks, and what was observed on 2026-09-26.** Antigravity reads hooks from a `hooks.json`. With
only the user-level `~/.gemini/config/hooks.json`, the session-start hook **ran** (it left a marker)
but that conversation called `get_project_context` itself and gave no read-back of the brief — the
injection was not seen used. With the project-level `<repo>/.agents/hooks.json`, the injection
**was** used: the agent read back the brief's directive without a tool call. So
`my-curator install-hooks antigravity` writes the project file by default. That file holds this
computer's absolute path to `my-curator`, so do not commit it: add `--git-exclude` and it is listed
in `.git/info/exclude` (local to this computer, never pushed). Whether the Stop hook fires is not
known yet — see below.

**The hook activity log.** Every `my-curator hook` run leaves one line in
`<user data>/.hook-activity.jsonl` (never synced, rotated): when, which tool, which event, a hash of
the conversation id and which field carried it, the payload's field **names** (never a value), and
what the hook decided and why. **As of v3.78.0, a session-start line also records `repo`** — the
absolute path of the folder holding the `.curator-project` marker the project was resolved from —
so the Setup check can offer that folder as a repository candidate (see "Why a repository folder?"
above). It is recorded only when the session actually resolved through a marker (never a raw working
folder), it stays in this one machine-local file exactly like the rest of the line, and no other
payload value is ever added beside it. `my-curator hook-log` prints the last 20; `my-curator doctor`
and the **Hooks** column read it (*start hook observed firing …*, *stop hook observed firing … —
asked* / *did not ask: …*, or *installed, not yet observed firing*). To see why a Stop reminder did
not appear, run a session, then `my-curator hook-log --harness antigravity`.

---

## 14. Daily workflow

Here is the recommended way to use The Curator day-to-day:

### When you find something worth keeping

1. Save the article/chapter/notes as a `.txt` or `.pdf` file
2. Open The Curator (the Mac app, or click the Dock icon / go to `http://localhost:3333`)
3. Open **Domains**, click the right domain, open its **Add** tab, drop the file in, click **Ingest**
4. In Obsidian, press `Cmd/Ctrl + R` to see the new pages appear in the graph

### When you want to recall something

1. Open The Curator
2. Open **Chat**, pick the domain from the **DOMAINS** pills, and ask your question (or continue an old conversation)
3. Get a cited answer pointing to specific wiki pages
4. Click a citation to read that page in the overlay, or open it in Obsidian for the full graph context

### When you want to explore connections

1. Open Obsidian
2. Open the Graph view
3. Click on a topic you're curious about
4. Explore what it connects to

---

## 15. Sync across computers

**Sync** — the ↻ icon in the **rail footer**, bottom left — keeps your wiki and chat history in sync across all your computers using a free, private GitHub repository. No subscription, no third-party service. Your notes never touch any server you don't control.

> 📖 **For the full sync deep-dive** (every wizard step, token permissions, conflict recovery, troubleshooting, token expiry strategy), see **[docs/sync.md](sync.md)**. The summary below is enough for most users.
>
> 🤖 **Prefer to let an AI agent do it?** If you use Claude Code, Cursor, opencode, Aider, or another coding agent, paste one prompt and it sets up sync end-to-end — see **[docs/sync-via-coding-agent.md](sync-via-coding-agent.md)**.

### The Backup page (v4.12.0)

**Backup and your computers** answers one question: *is everything safe, on every computer?*

```
 Backup and your computers ⓘ                                   [Back up now]
 Your wiki is backed up. 97 original files (412 MB) are only on this computer.
 This computer: Mac mini · Rename · 2 computers

   Mac mini ── ↑ 0 to send ──▶  GitHub  ◀── ↓ 3 to bring in ── MacBook Pro
   backed up 12 min ago         you/my-brain                  backed up 20 min ago

 ┌ 14 changes here · in 3 domains                                      › ┐   (only when there are changes)
 │ 97 original files are only on this computer · 412 MB  ○ Not in the backup · See which files › │
 │ Connected to you/my-brain · main · ✓ Token works                     › │
 └─────────────────────────────────────────────────────────────────────────┘
```

- **The headline never says "Everything is backed up" while original files are only here.** Your
  original files (the PDFs and text files in each domain's `raw/`) are never sent to GitHub — so the
  page says *"Your wiki is backed up. 97 original files (412 MB) are only on this computer."*
- **The picture**: this computer ⇄ GitHub ⇄ each other computer, with what waits to send (↑) and to
  bring in (↓, as of the last check), and when each computer last backed up. Another computer's time
  comes from **the backup's own record** — each backup notes which copy of The Curator made it — so
  a backup made before v4.12.0 says *"its last backup isn't known here yet"*.
- **◆ only when the backup needs you**: changes here not on GitHub for **3 days or more**; the last
  backup **failed** (token refused, push refused, a merge stopped); a **secret** is in the
  repository; a folder with **its own git history** is not backed up; or connected but **never
  backed up**. Changes waiting to come in, another computer's old backup and your original files are
  states, never ◆. The rail's **Backup** icon carries the same ◆ N for a need; **while changes wait
  and nothing is wrong it shows a grey count** (the number of changes not backed up yet — v4.12.1,
  replacing v4.12.0's "no badge, the count in the tooltip"); with nothing waiting, nothing. Home
  shows the same count in a chip beside its header line, and lists the need too. The rail, Home and
  this page draw from one reading of the status, so their figures agree (with a need the rail's
  ◆ counts needs and its tooltip the changes).
- **Back up now** is the violet button only when there is something to send or a need; otherwise it
  is the quiet one. It also brings in your other computers' changes. The Curator can't undo a
  backup (ⓘ).
- The original files' row says its verdict plainly — *"only on Mac mini · a lost disk loses them"* —
  and **See which files ›** opens them: one verdict at the top, then by domain with their sizes, **Show in Finder** (or
  **Show in Explorer**) per domain, **Copy the list**, and on a Mac one honest Time Machine line —
  *"Time Machine includes this folder"* or *"no backup disk is set up on this Mac"* (nothing is said
  when it can't tell). When some original file names were garbled by an older upload (*Block Labsâ€
  OCC.pdf*), the domain's **Health** tab (not this drawer) offers **Fix N garbled file names**: a preview first, then the files are
  renamed and each summary's *source* line follows; it is undone from **Wiki health › Recent
  changes** for 30 days, until a later change in that domain (a new upload counts). If one domain
  cannot be fixed, its names are put back and the outcome says so beside what was fixed. It fixes
  the names on this computer; your other computers fix their own.
- **The Connection row** opens its drawer: the repository, *your knowledge folder* with **Show in
  Finder** (Pro adds the branch and the folder's path), **Automatic backup · this computer only**
  (below), **Replace token…** and **Disconnect…** (it asks first).
- **Back up automatically while The Curator is open · every 15 min · sends only** (v4.13.0) is a
  switch in that drawer, in Simple and Pro — its one place (Home's backup chip links to it). It is
  **off** until you turn it on, it is a setting of **this computer only**, and it can be turned on
  only while the backup is connected. It **only sends** (never brings changes in, so it never
  merges); it skips a turn while a backup, an ingest, a Health fix or another write runs; and it
  **never answers a question for you** — when a send would delete files on GitHub, when GitHub
  holds changes this computer lacks, or when GitHub refuses the token, it pauses and the drawer says
  *Automatic backup paused · Back up now to decide* until you press **Back up now**. A paused
  automatic backup is a quiet state, never a ◆ of its own; the usual needs (for example *not backed
  up for 3 days*) still apply. Your other computers learn that this one backs up automatically from
  its computer file at its next backup. Details: [docs/sync.md](sync.md). How to roll a backup back with a
  git client is in its ⓘ. A finished backup says *"Backed up — sent 1 change to GitHub."* — the same unit as the *changes waiting* before it (one per changed file; GitHub's file count is in Pro)
- **Pro** adds the tabs **Now · Changes (↑N ↓M) · Connection**, each only when it holds something.
- Your computer's friendly name travels with **Back up now** — see [Your computers — their
  names](#your-computers--their-names). Tokens never travel.

### What gets synced

| Gets synced | Stays local only |
|-------------|-----------------|
| ✓ All wiki pages | ✗ Original source files (PDFs, etc.) |
| ✓ Chat conversations | ✗ Your AI provider API keys, and every other app setting |
| ✓ Domain schemas | ✗ App code |
| ✓ Working state — each project's brief, handoffs, Journal and Documents | ✗ Each agent harness's MCP entry, skills and hooks |
| ✓ Health dismissals | ✗ Your project's own code repository — `CLAUDE.md`, `AGENTS.md`, `.curator-project` travel by that project's git, never by Sync |
| ✓ Other folders and files in your knowledge folder, even if they are not domains | ✗ Files that look like secrets (`.env`, key files, `credentials.json` and similar) |
| | ✗ Any folder with its own git history (a `.git` inside it) |
| | ✗ Obsidian Bases (`*.base`) and `Untitled.md` notes |

The Sync page has a section called **What Sync does not back up**, which names these files. Before your first push you see the folders that are not domains, and you can leave them out. If a secret is already in your repository, or a folder has its own git history, the page says what to do; [docs/sync.md](sync.md) has the steps.

**Back up now** always syncs your **whole** knowledge folder, every domain, apart from the files above. For what travels by which
route when you work on one project from two computers, see
[What travels between your computers, and how](#what-travels-between-your-computers-and-how).

A sync keeps running until it finishes when you leave the Sync page: the Sync icon in the rail spins while it runs, a short note says how it ended if you are on another page, and the Sync page shows the result when you come back. Only one sync runs at a time.

### First-time setup (~3 minutes)

You only do this once. After that, syncing is two button clicks.

#### Step 1 — Create a private GitHub repository

1. Go to **[github.com/new](https://github.com/new)** (create a free account if you don't have one)
2. Name the repository anything — e.g. `my-brain`
3. Make sure **Private** is selected
4. **Leave the repo empty** — do **NOT** tick "Add a README", ".gitignore", or "license". The Curator fills the repo on the first sync; a pre-filled repo makes the first push fail.
5. Click **Create repository**
6. Copy the URL from your browser (e.g. `https://github.com/your-username/my-brain`)

#### Step 2 — Create a Personal Access Token

This is how The Curator gets permission to read and write your private repository. GitHub offers two token types — **either works**; fine-grained is more secure (scoped to one repo), classic is lower-maintenance (can never expire). Full comparison in [docs/sync.md](sync.md#step-4--create-and-enter-a-personal-access-token).

**Fine-grained token (recommended):**

1. Go to **[github.com/settings/personal-access-tokens/new](https://github.com/settings/personal-access-tokens/new)** (you may need to sign in)
2. Name it anything — e.g. `the-curator-sync` — and pick an **Expiration** (up to 1 year)
3. **Repository access** → **Only select repositories** → pick the repo you created in Step 1
4. **Permissions** → **Repository permissions** → set **Contents** to **Read and write** (this is the critical one; Metadata: Read-only is added automatically)
5. Scroll down → **Generate token** → **copy it immediately**. It starts with `github_pat_`

**Or a classic token (can be set to never expire):**

1. Go to **[github.com/settings/tokens/new](https://github.com/settings/tokens/new?scopes=repo&description=the-curator)**
2. Name it, set **Expiration** to "No expiration", tick the top-level **`repo`** scope
3. **Generate token** → **copy it immediately**. It starts with `ghp_`

#### Step 3 — Connect in the app

1. Click **Sync** in the rail footer
2. You'll see a **Connect a GitHub repository** card with three fields, all on one screen:
   - **Repository URL** — paste the URL from Step 1
   - **Personal access token** — paste the token from Step 2
   - **Starting direction** — **Push my wiki** (this machine has the knowledge; send it up), **Merge — keep both** (both sides already have content; nothing here is deleted) or **Pull an existing wiki** (you've already synced elsewhere; bring it down). [docs/sync.md](sync.md#step-5--choose-your-starting-direction) explains the three.
3. Click **Connect**

The Curator connects to GitHub, creates the initial snapshot, and confirms when done. It takes about 30 seconds once your details are entered.

### Daily workflow

**Golden rule (v2.6.0+):** click **Back up now** at the start and end of each work session. It pulls anything new from GitHub, then pushes anything new from this machine — both directions, one button. You don't have to remember which computer is "ahead".

```
Computer A (just worked here)
   ↓ click Back up now  (pulls remote first, then pushes local)
GitHub
   ↑ click Back up now  (pulls remote first, then pushes local)
Computer B (about to start here)
```

After **Back up now**, domain stats and page lists update automatically. Open **Chat** to see newly arrived conversations.

### The Sync page — what it shows

**Sync keeps one private GitHub repository as the copy of your knowledge folder that all your computers share; the page says in one sentence where that copy is, when this computer last reached it, and what is waiting in each direction.** For example:

> *Backed up to github.com/you/knowledge-backup. Last synced 2 hours ago. 22 changes here are not on GitHub yet; 3 on GitHub are not here yet.*

Under the sentence: **Back up now** (the one primary button) and **"···"** with **Replace token…** and **Disconnect…**. The page has no sidebar. With **Pro** off (Simple) you see:

| Part | What it says |
|---|---|
| **Up · this computer → GitHub** | How many files changed here since the last sync, with **N to send** — or **Ready** when everything is on GitHub. Files in a commit made here and never pushed are counted too, and named as such. A file that looks like a key or password is never sent and never counted; the row says how many there are |
| **Down · GitHub → this computer** | How many files another computer sent, "checked 4 minutes ago", with **N to bring in** — or **Nothing new**. When GitHub could not be asked it says *Could not be checked* and why, never 0 |
| **Shared Brain** | One line per Shared Brain connection, and **Open**. Shared Brain is separate from this backup |
| Questions, errors and outcomes | Above the rows, in full, in both modes: the deletion question, an error with its *Technical detail (for support)*, the Replace token form, the Disconnect confirm, *Two sync histories over one folder*, *Waiting on another write*, and the result of the last run |
| **What Sync does not back up** | The files that stay on this computer, named |
| The quiet lines | *The Curator has no revert control…* (a git client can undo a sync), where Replace token and Disconnect are, and *More in Pro: Push only and Pull only, changes by domain, the list of files.* with **Turn on Pro ›** |

With **Pro** on, the same page adds a strip of five figures and three tabs:

| Pro adds | What it holds |
|---|---|
| Figures | **Not on GitHub** · **In commits** (committed here, not pushed) · **Not here yet** · **Last synced** · **Domains** |
| **Now** | The same Up, Down and Shared Brain rows |
| **Changes** | **Back up now**, **Push only** and **Pull only**; **By domain** (Up and Down per domain); **Files**, with a filter and an **Up · Down** switch: path, change (new, changed, deleted, renamed) and domain, *Showing N of M*. The list stops at 200 files; the counts are always complete. A file on GitHub whose name looks like a key is counted but not named |
| **Connection** | The repository and **Replace token…**; the folder this backup is bound to (it cannot change while Sync is connected); the token fact *Saved on this computer. GitHub does not tell The Curator when it expires.*; **Disconnect…** |

Every question, error and outcome sits above the tabs, so no tab ever hides one. *Push only* uploads without pulling first; *Pull only* downloads without pushing. For everyday use, prefer **Back up now**.

**Every count is counted one way.** The sentence, the Up row, Pro's figures, *By domain* and *Files* agree: a file Sync would never send (a credential-shaped name, an Obsidian plugin's settings holding a key) is left out of all of them and said once, as *N files look like keys or passwords, so Sync never sends them*.

**When a count is being checked.** Coming back to Sync paints what it read last time at once, and re-reads. If the re-read takes longer than a moment, every figure painted from the old read says *checking…* — the sentence, the Up and Down chips, Pro's figures and the badge on the rail's Sync icon (dimmed) — until the new reading lands.

**If the status cannot be read** (rare: the app's own server did not answer), the page says *The sync status could not be read.* with the detail and **Try again**. It never shows *Not connected* or the connect form for a read that failed.

**"Last synced" is the time this computer last completed a sync with GitHub** — a push that actually reached it, a pull, or a connect that finished — recorded at that moment. It is **not** the date of your newest change: after a **Pull only**, for example, it is when the pull finished, not when the pulled changes were made on the other machine. An install connected before v3.72.1 reads **"not recorded"** until its next sync; that is expected, not an error.

> The **Sync** rail icon also carries a small badge with the pending count, refreshed in the background, so you can see there is something to push without opening the view.

**If Back up now is greyed out**, something else is writing to your wiki right now — an ingest, a Health fix, a Shared Brain push. The page says *Waiting on another write* and names it. Wait for that to finish; the buttons re-enable on their own. This is deliberate: a sync mid-write would commit a half-written wiki.

![An earlier Sync view on the demo workspace: a sidebar listing the domains backed up, a monitor reading CONNECTED with the repository and the last sync, and the buttons Back up now, Push only and Pull only.](images/curator-sync.png)

*This picture predates the Sync page described above (one sentence, the Up, Down and Shared Brain rows, Pro's tabs, no sidebar). It is regenerated from the synthetic demo workspace with `node scripts/screenshots.mjs`.*

### When Sync asks before deleting

*(since v4.2.1)* If a push or pull would delete more than 5 files, a whole domain, or at least 3 files that are over 10% of what Sync tracks, it stops and asks, and changes nothing: *"This sync would delete 41 pages from your GitHub backup"*, with **Cancel**, **Show the pages** and **Delete them**. One or two deleted pages never ask.

| You press | What happens |
|---|---|
| **Cancel** | Nothing is deleted, here or on GitHub, and the page says so. The next sync asks again if it still applies |
| **Show the pages** | Every page the sync would delete, in the reader |
| **Delete them** | The same sync runs, with your answer, for exactly that set of pages; if the set changed, it asks again |

The question is on the page in both modes, above everything else. It stays until you answer it: leave the Sync page and come back, and it is still there. A sync started from another page (the Projects page's Sync button) shows the same question here. To keep pages that another computer removed from GitHub, press **Cancel**, then **Disconnect…** in "···", connect again to the same repository with **Merge — keep both**, and press **Back up now**. Details and examples: [sync.md](sync.md#when-sync-asks-before-deleting).

### Another install already syncs this folder

Sometimes **Connect** answers with a card titled *Another install already syncs this folder*. It means a **different copy of The Curator** — often an older one that was run from the folder above your knowledge folder — keeps its own sync connection in a hidden folder named `.knowledge-git`, next to your knowledge folder, and that connection backs your folder up to a **different repository** from the one you typed. Connecting a second one would put two sync histories over the same files, which is how pages get silently replaced, so the card stops and names both: the folder (for example `~/.knowledge-git`) and that repository's address, on a line of its own.

It offers two ways out:

| Choose | What happens | When |
|---|---|---|
| **Use that repository instead** | The address field takes that repository and The Curator checks again. You see *This folder is already synced* with **Connect**: this computer joins that history, and your files stay as they are. The card says the address you typed, and **Cancel** puts it back | The other repository is the backup you want to keep |
| **Set that connection aside…** | A confirm names the folder and its new name. **Set it aside** renames it to `.knowledge-git-set-aside-<date>`, in the same place. Nothing is deleted and your knowledge folder is not touched. The outcome says where it went and how to undo it, and stays under the form until this computer connects; then press **Connect** for the repository you typed | The other connection is old, or not yours to keep |

**To undo a set-aside**, disconnect Sync on this computer, then rename the folder back to `.knowledge-git` (it sits next to your knowledge folder). Set aside refuses, and moves nothing, while a sync is running, while git is writing in that folder (any `*.lock` file inside it, or `gc.pid`), while a page write is going on, or when a link (even a broken one) already has the new name; each refusal says what to do. The full list is in the [error catalogue](errors.md#connecting-sync-another-install-already-syncs-this-folder).

### Setting up a second (or third) computer

On any additional computer:

1. Install the app (run the one-command installer, or `git clone` + `npm install`)
2. Open the app and add your API key (see [§5](#5-first-run--the-getting-started-panel))
3. Click **Sync** in the rail footer
4. Enter the **same repository URL** and the **same token** as before
5. Set **Starting direction** to **Pull an existing wiki**
6. Click **Connect**

The Curator downloads all your wiki pages and conversations from GitHub. Done — you don't need to create a domain first; they arrive with the pull.

**If you pressed Connect with Push my wiki by mistake** (it is the default), GitHub already has a wiki, so the push is refused and the screen offers **Merge — keep both** or **Pull an existing wiki**. Choose either; both work (v4.1.2: before, after a refused push Merge failed every time and Pull claimed it "would overwrite 0 files", leaving only Overwrite).

### What happens if you forget to sync

If you worked on Computer A without syncing, then worked on Computer B without syncing first, the app handles it gracefully:

- **Back up now** on either machine commits your local changes, merges the remote version in, then pushes — so the two machines reconcile in one click
- In most cases this resolves itself cleanly, because the two machines touched different parts of the wiki
- ⚠️ **If the same part of the same page was edited on both machines**, the merge does **not** stop to ask you: it silently keeps the **GitHub (remote)** version for the conflicting section and drops the local one from the file, while still reporting success. Your pre-merge local version is committed to local git history first, so it is recoverable — see [sync.md → What if you forget to sync?](sync.md#what-if-you-forget-to-sync) for the exact recovery commands and the full explanation. The reliable habit is to **Back up now at the start *and* end of every session.**

### When Connect does not finish *(v4.1.2)*

A connect that stops (a wrong token, a typo in the address, no network, a refused push) leaves your computer as it found it: the half-made sync history folder is removed, the token is not left behind in it, and the `.gitignore` it wrote into your knowledge folder is taken back out. Fix what the message says and press **Connect** again.

| You see | What it means | What to do |
|---|---|---|
| *"That repository address is not one Sync can use…"* | The address has spaces, is not a repository address, or is something else pasted by mistake | Paste the repository's own address, such as `https://github.com/your-name/your-wiki`. A trailing `/` or a pasted `…/tree/main` is fine |
| *"That token is not in a shape GitHub issues…"* | Part of the token, or extra spaces | Copy the whole token again (it starts with `ghp_` or `github_pat_`) |
| *"Sync is already connected on this computer…"* | Connect was sent to a connected install | To use another repository, **Disconnect** first. To change only the token, use **Replace token** |
| *"Your knowledge folder is not the one Sync backs up on this computer…"* | The knowledge folder changed after Sync was connected | Set the folder back in Settings to the folder the message names (accepted while Sync is connected), or Disconnect and connect again. Nothing was sent or received |
| *"Sync could not start because git left a lock file behind…"* (`sync-index-locked`) | A git command was stopped part-way (a crash, a laptop that slept) | Quit every Curator window, delete `index.lock` inside the `.knowledge-git` folder, then sync again |

The lock-file message has a code in the [error catalogue](errors.md#sync), with every other Sync message; the four Connect and folder sentences above are complete in themselves and carry no catalogue code.

### Replacing the token *(v3.99.2)*

GitHub tokens expire, and a fine-grained one always does. When Sync's token stops working, Sync says so in plain words, *"GitHub rejected the token saved for Sync. It has most likely expired or been deleted. Nothing was lost…"*, and opens a **Replace the GitHub token** panel right under the message. To renew a token before that happens, choose **Replace token…** in **"···"** beside **Back up now** (with Pro on, also on the **Connection** tab).

| Step | What you do | What The Curator does |
|---|---|---|
| 1 | Create a new token on GitHub ([Step 2](#step-2--create-a-personal-access-token) above) | |
| 2 | Paste it into **New personal access token** and press **Check and save** | Checks the token with GitHub first, against the repository Sync already uses. If GitHub refuses it, nothing is changed and Sync keeps the old one |
| 3 | | Saves it and says *"Token replaced. Sync uses the new token from now on."* Your sync history, repository and files stay as they are |

You do **not** need to disconnect to change a token. One thing the check cannot see: a token with **Contents: Read-only** passes it (the check only reads), and the next push then asks again for a token with **Read and write**. [docs/sync.md → Replacing the token](sync.md#replacing-the-token) lists every refusal and what it means.

### Disconnecting

If you want to remove the sync connection from one computer (without affecting GitHub or other computers):

1. Open **Sync** in the rail footer
2. Choose **Disconnect…** in **"···"** beside **Back up now** (with Pro on, also on the **Connection** tab)
3. Confirm with **Disconnect** — the panel spells it out: *"Your local wiki files stay exactly as they are — only the sync connection is removed. You can reconnect any time."*

Your GitHub repository is not changed. You can reconnect at any time. Disconnecting is not how to change the token: use [Replace token](#replacing-the-token-v3992).

If Sync stops with a message, the [error catalogue](errors.md#sync) lists every Sync message with what it means and what to do.

> **There is no commit-history or revert screen, and no card promising one.** The view used to carry a **History** area saying both were coming soon; v3.24.0 removed it, because a roadmap note on an operational panel only raises a question it cannot answer. The fact worth keeping moved behind the **ⓘ** beside the Sync title: every sync already *is* a real git commit, so nothing is missing from your data — a git client pointed at your knowledge base folder can browse and revert today. The exact commands are in [docs/sync.md](sync.md).

---

## 15b. Shared Brain

> **Where it lives (2026-12):** the rail's **Team's brain** — one list of your Shared Brains and a
> page per Shared Brain ([§7d](#7d-home-and-teams-brain)). The words on screen changed with it:
> **Send** (was Push), **Get updates** (was Pull), **Combine** (was Run synthesis), **Who wrote it**
> (was Members). The domain page's Shared Brain tab and the separate Shared Brain view are retired;
> where this section names them, read Team's brain. The mechanism below is unchanged.

**Collective wikis with a cohort or team.** Opt-in beta. **Shared Brain** is a separate feature from Personal Sync (above). Personal Sync backs up YOUR full wiki to YOUR private repo. Shared Brain lets a **group of people** contribute to a **shared wiki** without merging private data.

### How it differs from Personal Sync at a glance

| | Personal Sync | Shared Brain |
|---|---|---|
| People | 1 (just you) | Many (cohort, team) |
| What's synced | Your full wiki | Only opted-in domains |
| Repo | Your private repo | Cohort's shared private repo |
| Direction | Bidirectional | Push (contribute) + Pull (mirror) |
| Visible in your Curator | Pages are your personal wiki | New `shared-<slug>/` domain (read-only mirror) |

### When you'd want it

- **Educational cohorts** — 20 students each running their own Curator, each contributing a `work-ai` domain. The collective grows with everyone's reading; each student keeps their personal notes private.
- **Research teams** — small group with a shared `research` domain that compounds everyone's literature reviews.
- **Enterprise knowledge management** — employees with private notes plus one opted-in `work` domain feeding the company brain.

Solo users don't need this — Personal Sync handles single-user backup. Shared Brain is for **groups**.

**Which domains contribute is decided once, at join.** To add or drop a domain from what you contribute, leave the Shared Brain and join it again — there is no separate control for changing the set mid-membership. Your local `shared-<slug>/` mirror is exactly what your last **Pull** wrote: read-only, and current as of that pull rather than live.

### The two-primitives security model (read this before you start)

Two completely different concepts that beginners often confuse. Get this right and the rest is easy:

| | Invite token (`sbi_…`) | Personal Access Token (`github_pat_…`) |
|---|---|---|
| Created by | The admin, once at brain setup | **Each contributor, on their own** |
| Contains | Metadata only — repo, brain name, branch, folder slug | A GitHub credential — the contributor's identity |
| Shared with | Whole cohort (Slack, email — safe to share) | NOBODY |
| Grants access? | **No.** It's just a label. | Yes — this IS the GitHub auth |
| Per cohort | 1 (the admin generates and shares one) | N (one per contributor) |

**The admin NEVER shares their PAT** with anyone. **Each contributor creates their own** PAT and pastes it into their own Curator. The invite token is metadata-only and safe to share via Slack/email.

### Getting started

**Shared Brain lives on the domain page, and has since v3.64.0.** Open **Domains** in the rail, click a domain, and open its **Shared Brain** tab (Simple draws it once the domain is in a brain; Pro always draws it). To join or start one, press **··· › Join a Shared Brain…** or **Start a new Shared Brain…** on the domain's page *(v4.7.0)*: the wizard opens over the page with this domain already ticked, and on a fresh install the same press turns Shared Brain on first. The full Shared Brain page, with its **Enable Shared Brain (beta)** button and the two cards below, is still there — in Pro, the tab's **Open the Shared Brain page**. (Through v3.63.0 Shared Brain was a rail entry of its own, below a dividing line that no longer exists.)

Turning it on connects you to nothing. It only unlocks the view; nothing leaves your machine until you configure a brain and push a domain to it. Once enabled you choose your path:

| Path | Take this if… |
|---|---|
| **I have an invite token → Join** | You received an invite token (`sbi_...`) from your cohort admin |
| **I'm starting a new Shared Brain → Set up** | You're starting one for your cohort, team, or research group |

![The Shared Brain view, enabled but with nothing connected. Down the left, the icon rail — Chat, Domains and Context, with the theme toggle, Sync (a badge reading 15) and Settings at the foot. The sidebar reads Shared Brain with a beta pill over 'No Shared Brains connected yet.' The main column reads YOUR TEAM'S BRAIN over the title Shared Brain and offers two cards side by side: 'I have an invite token — From my cohort, team, or research group.' with a filled Join button, and 'I'm starting a new Shared Brain — Set one up for my cohort or team.' with an outlined Set up button.](images/curator-shared-brain.png)

*The choice, and nothing else — the full Shared Brain page (in Pro, a domain's **Shared Brain** tab → **Open the Shared Brain page**). This is what it looks like once Shared Brain is enabled and before you have joined or created anything — enabling it connects you to nothing, and the screen shows that by having nothing on it. The two cards sit **side by side** on a wide column and stack on a narrow one (v3.55.0). **Join is the filled button and Set up is outlined**, and that is an argument rather than a ranking: neither commits anything, but a reader holding an invite token is here to paste it, while starting a cohort of your own is a branch you take deliberately. One filled button per card or panel is the app's [button rule](#buttons--what-the-look-tells-you).*

> **v3.6.1 — invite tokens are GitHub-only, and a non-GitHub one is now refused at step 1.** Joining a Shared Brain works by accepting an invitation to a GitHub repository and creating a Personal Access Token, so only a GitHub-backed brain can issue an invite. A token describing any other storage backend is rejected on paste, with an explanation — previously it was accepted and you were walked all the way to the final step, **creating a real PAT on github.com along the way**, before saving failed with an internal message that read like the app was broken. (The non-GitHub backends still exist for cohort simulation; they are configured directly, not via an invite.)

Each brain you join or create then has its own page in **Team's brain** on the rail: one sentence about where it stands, and one row per task with its own confirm and outcome — **Send** says what it will cost as a typical range (*"about $0.015–$0.086 for 23 pages"*, a stated assumption of one summary call per page, never a measurement of your wiki), and **Combine** (an admin's; it was *Run synthesis*) its price for each difference between two people's pages. An admin runs synthesis and invites people in Simple too — a permanent **Invite someone** row opens the invite helper (the repository's Collaborators link, **Copy invite token**, and which GitHub token each person needs) at any time, not only on a new brain; rotating the admin token and removing a member are in Pro, and everything they say shows in both layouts. The checklist ticks only from what really happened: **Send your pages** when a push actually sent pages (a push that sent nothing says **Nothing was sent.** or **Nothing new to send.**, never **Sent.**; a domain whose push failed is said in the title, **Nothing was sent: 1 domain failed.** or **Sent, but 1 domain failed.**), **Invite your group** when **Copy invite token** has copied the token, **Get the group’s updates** when a pull brought pages. A read-only member (a PAT with Contents: Read only) sees **Get the group’s updates** and no Send. Team's brain lists each brain as one row. An admin token is made only when you create a Shared Brain; The Curator can't add one to an existing connection (v4.1.2). **Leave** says on its confirm what you lose: pages you have not pushed stay unpushed, and if you are the admin, your admin token goes with the connection and joining again with an invite does not bring it back. Leave is refused while that brain's push, pull, synthesis or token replace is still running.

**When the GitHub token stops working (v3.99.2).** Fine-grained GitHub tokens expire, and GitHub sends no warning. When GitHub rejects a connection's token, the card says so and opens a **Replace the GitHub token** panel right under the message (a new refusal opens it again, even after **Cancel**). To renew early, open that Shared Brain's page in **Team's brain**, open **This connection**, and press **Replace token** beside **Check now**. Paste a new token (Contents: Read and write on the brain's repository; a read-only member's needs only Read) and press **Check and save**. The Curator checks it with GitHub against that brain's repository and changes nothing unless GitHub accepts it; then only the token changes — you stay the same member with the same contributing domains, and an admin keeps their admin token. Leaving and re-joining is not the way to change a token. Details: [Shared Brain user guide](shared-brain-user-guide.md) and [error catalogue](errors.md#shared-brain-replacing-the-token).

> **Shared Brain pushes are managed here, not in Sync.** The Sync view shows a single line naming your Shared Brain and when you last pushed to it, with an **Open** button that brings you back to this view. It reports; it doesn't act. Keep the two straight: **Sync** backs up *your* wiki to *your* repo; **Shared Brain** contributes to a *cohort's* repo.

> A Shared Brain you join arrives in **Domains** as a `shared-<slug>` domain marked **RO** — read-only. You can read it and chat with it like any other domain; you cannot ingest into it, compile into it, or fix its health, because the next Pull would overwrite whatever you changed. Fix things in the personal domain you contribute *from*, then push.

### Where to go from here

The full setup walkthrough, daily workflow, troubleshooting, and admin operations live in dedicated guides — keep them open when you're working with Shared Brain:

| Doc | When to read it |
|---|---|
| 📖 **[Shared Brain User Guide](shared-brain-user-guide.md)** | Step-by-step setup for contributors AND admins. Daily push/pull workflow. Troubleshooting. **Start here.** |
| 🧠 **[Shared Brain Architecture](shared-brain.md)** | What it is conceptually, how it works internally, the engineering decisions, the v3.x roadmap (Cloudflare R2, GitHub App, EU residency). Read this if you want to understand the system, or to compare options. |
| 🔧 **[Shared Brain — Admin Operations](shared-brain-admin.md)** | Advanced admin reference: periodic synthesis cadence, contributor management, GDPR Article 17 revocation procedure, admin-token security. |
| ⚖️ **[Shared Brain — Compliance Reference](shared-brain-compliance.md)** | For organisations evaluating deployment: GDPR (PII inventory, right to erasure procedure), IP modes (contributor_retains vs organisational), EU data residency, self-assessment checklist. |

---

## 16. Settings

**Settings is one page with five tabs: General · AI model & keys · Knowledge folder · Agents · Trash. One sentence at the top says how this install stands.**

*Rebuilt in v4.6.0.* Settings used to be a list of six sections in a sidebar, each a stack of
numbered blocks. It is now one page with **tabs**, the same anatomy as a domain or a project, with a
**Simple** and a **Pro** layout ([§7c](#7c-simple-and-pro)) over the same data. Nothing you need is
ever Pro-only: every warning, cost, refusal, confirmation and outcome is on screen in Simple too.
The few tasks that are Pro's (named below) are each named on Simple's tab with **Turn on Pro ›**.

<a id="every-section-is-the-same-shape"></a>
<a id="the-page-is-four-numbered-steps"></a>

### The page — one sentence and five tabs

**Settings** is the gear icon at the **bottom of the rail** (**⌘,** in the Mac app). The top of the
page is the same in both layouts:

- the kicker **Settings** and the title;
- **one status sentence**, from what the page has read: *"Up to date — v4.6.0. Your wiki builds on
  Flash Lite 3.5 (Gemini). 2 agents connected on this computer. 3 things in the trash."* A clause the
  page cannot know yet is left out, never guessed. Other forms: *"Update available — v4.6.1 (you have
  v4.6.0)."*, *"Restart The Curator to finish the update to v4.6.1."*, *"Add an AI key to build your
  wiki."*, *"Your wiki builds on ‹fallback› for now — ‹your model› is not answering."*, *"…, 1 needs
  you."*;
- **Show setup guide**, which re-opens the first-run checklist ([§5](#5-first-run--the-getting-started-panel));
- the tabs. **Trash** carries a count when something is in it; **Agents** carries a count when an
  agent on this computer needs you.

Each tab opens with one sentence and a **How this works** link that opens its explanation in place.

| Tab | Its sentence | Was (before v4.6.0) |
|---|---|---|
| **General** | *How The Curator runs on this computer.* | General |
| **AI model & keys** | *The AI your wiki is built with, and what it costs.* | Providers & keys, and Health & scan limits (now **Spending limits** on this tab) |
| **Knowledge folder** | *Where every domain lives on this computer.* | Knowledge base |
| **Agents** | *Whether your agents can reach your knowledge from this computer.* | MCP bridge |
| **Trash** | *What you deleted, until you restore it or delete it forever.* | Trash |

**There is no sidebar.** The old sidebar's version line and its **Updates** button went with it: the
version and the update check are on **General**, in the **Software update** row. The page has no
numbered steps either.

**The tab is remembered on this computer.** Open Settings from the rail and you land on the tab you
last used. A button elsewhere in the app that sends you here lands on the tab it is about, with the
part it means in view:

| You press | You land on |
|---|---|
| The Mac or Windows update dialog's **Open Settings** | General › Software update |
| A run line's **Change model**, or Domain › Add's or Chat's "model no longer offered" notice | AI model & keys › Your AI model |
| A run line's **Add one in AI model & keys** (no key yet) | AI model & keys › Providers |
| The first-run guide's **Add an AI key → Open Settings** | AI model & keys |
| Wiki health's **Open scan limits** (a duplicate scan refused for its cost) | AI model & keys › Spending limits |
| Projects › What they read › Documents: *"Add one in Settings"* (a GitHub mirror needs a token) | Knowledge folder › GitHub read-only token |
| A to-fix line on Projects › Agents: **Open Settings › Agents** | Agents |

**What Simple and Pro change.** Simple composes answers; Pro shows the instruments. At the foot of
each tab in Simple, one quiet line says what Pro adds there, and states any setting of Pro's that is
not the default (for example *"Duplicate scans stop at 150,000 tokens — your setting."*), followed
by **Turn on Pro ›**. The Pro-only tasks are: **Test on your pages** and browsing **All models**,
the per-agent install surface (**Install for me**, **Remove**, **Restore**), changing the
**Spending limits**, **Tool activity** and **Test all 24 tools**.

### General — updates, appearance, Pro and the system check

*How The Curator runs on this computer.* Five rows, top to bottom; none is a step.

| | Simple | Pro |
|---|---|---|
| **Software update** | A state line with a status chip — *"You’re up to date · running v4.6.0 · checked 2 min ago"*, *"Not checked yet · running v4.6.0"*, *"Update available — v4.6.1 · running v4.6.0"*, *"Restart needed to finish the update to v4.6.1"*, *"Couldn’t check for updates · running v4.6.0"* — and **Check for updates**. Under it, every update box: available, downloading, ready to restart, failed, newer than the published version, wait for a running ingest | + one line, **This install**: *"Mac app · v4.6.0 on disk and running · updates from the releases page"* |
| **Going back to an earlier version** | The row and its **ⓘ** ([below](#going-back-to-an-earlier-version)) | The same |
| **Appearance** | One card: **Appearance** (Dark / Light), **Text size**, **Menu bar icon** (**Tray icon** on Windows) and **Pro** | The same |
| **System check** | **Run system check** and **Verify AI connection** with its price line, its confirm and its result; after a check, one summary line and every check that **failed** or **needs you** | + every check in a table, with its detail |
| **Setup guide** | **Show setup guide** | The same |

The quiet line in Simple: *"More in Pro: each System check line with its detail, and this install’s
facts."*

![Settings → General, as it looked before v4.6.0: a sidebar of six sections beside the main column. Software update with Check for updates and 'Going back to an earlier version'; Appearance as a card of Appearance (Dark / Light), Text size and Menu bar; System check with Run system check and Verify AI connection; Setup guide at the foot.](images/curator-settings-general.png)

*This picture predates v4.6.0: it still shows the sidebar and the section heading where the page
header and tabs now are. The rows themselves are the same.*

#### Appearance and the setup guide

The **Appearance** card holds four rows, separated by hairlines, because they belong to each other:
they change how the app presents itself **on this computer**, and none of them spends money or
writes to your wiki.

- **Appearance** — a **Dark** / **Light** pair. The same switch is the ☀/☾ button in the rail footer; either one works and they stay in step.
- **Text size** — four steps from compact to largest. It applies across the whole app and is remembered in this browser. Why it is a *density* trade rather than a zoom — icons, controls and the layout keep their size — is under the **ⓘ**.
- **Menu bar icon** — one switch, *Show the menu bar icon*. It puts a small icon in the macOS menu bar showing what your agents have just saved. While it is on, a checkbox appears under it: *Hide the Dock icon while it is showing*. **Off by default**, and it applies to the Mac app only — a browser install has no menu bar presence, and the row says so rather than hiding itself. In the Windows app the row is **Tray icon** (*Show the tray icon*). Everything it does, and the three ways a new menu bar icon can silently fail to appear, is [§6b](#6b-the-menu-bar-icon-mac-app).
- **Pro** — *"Shows full tables, more tabs and every figure on every page. Saved on this computer."* The same switch as the **Pro** item in the rail ([§7c](#7c-simple-and-pro)); either one works and they stay in step.

> **The menu bar failure note is never folded.** Turn the icon on and a short
> note appears under the row naming the three ways it can silently not show up
> — pushed behind the notch on a narrow screen, filed away by a menu bar
> organiser such as Bartender or Ice, or withheld by the *menu bar items*
> permission in System Settings → Privacy & Security. macOS gives an app no way
> to tell which, so it names all three. That note stays in the open while the
> icon is on: it is a failure mode, and failure modes do not go behind a click.

**Setup guide** — **Show setup guide**, here and in the page header, re-opens the first-run
checklist from [§5](#5-first-run--the-getting-started-panel). That panel shows on its own until
setup is finished, whether or not you have dismissed it before; dismissing it is never permanent,
and these two buttons are where it can be found again after.

> **If you have Reduce Motion switched on** (macOS **System Settings → Accessibility → Display →
> Reduce Motion**, or the equivalent on Windows/Linux), The Curator respects it. Movement is removed
> and the shade change on a press stays, so every control still confirms your press — you just
> don't see it move. The one thing that keeps turning is the **ingest progress ring**: it is the
> only sign the app is still working during a paid write that can run for minutes, and a still
> screen would be indistinguishable from a crash.

#### System check

**Settings › General › System check** confirms the **app itself** is set up correctly. It's the fastest way to answer "is everything working?" — and, when something fails, whether the problem is your setup or your AI provider. Its lede says the three things you weigh before pressing it: *"Confirms the app is set up. Free, instant, never reads your wiki."*

- **Run system check** (free, instant) checks a short list of things locally — no network call, no cost, and it never touches your wiki content: your installed version; **which install you are running** and how updates reach it; whether an AI key is configured; that your knowledge folder is writable; that your credential files are locked down (`0600`); whether your two settings files can be read (v4.1.2; it only reads them); whether `git` is available; your sync status; and your application log file. A one-line summary says how many passed and when it ran. **In Simple** you then see only the checks that **failed** or **need you**, each with its chip and its detail — nothing that needs you is ever left out. **In Pro** a table lists every check with its result (*Ready*, *Needs you*, *Failed*, or *—* for a reading such as the installed version, which is not a verdict) and its detail.

> The **Install mode** row (Pro's table) is the quickest way to answer *"am I in the Mac app or the browser install?"*. It reads either **Source install (git checkout)** — *"Updates in place from GitHub"* — or **Packaged app** — *"Updates are installed by replacing the app, not from Settings"*. It is a reading, never a failure: neither install is wrong. Pro's **This install** line under Software update says the same in one line.
>
> One gap worth knowing about: in the Mac app the **Git** row reports *"Not required by this build"* and does not warn you if `git` is missing — but **Personal Sync still needs `git`**. If Sync fails in the app on a machine that has never had developer tools installed, that is the first thing to check. See [§18](#18-troubleshooting).
- **Verify AI connection** makes one tiny request to your provider; its price is on the line under the button. It asks first — *"This makes one real API call to your active provider to confirm it responds. Estimated cost: $0.0001. Nothing else is read or written."* — and you click **Confirm — run it** or **Cancel**. On success it reports the provider, model, and response time; on failure, the exact error, so you can tell a bad key apart from a provider outage (e.g. an HTTP 503) in one click. The confirm and the result are the same in Simple and Pro.

> **System check** verifies the *app and your setup*. It's different from a domain's **Wiki health** panel ([§17](#17-wiki-health)), which scans your wiki *content* for broken links and duplicates. Rule of thumb: System check = is the app working? · Wiki health = is my wiki clean? Full details: [system-check.md](system-check.md).

#### Version and updates

The version you are running is on **General**, in the **Software update** row's state line
(*"running v4.6.0"*), and in the page's status sentence. **Check for updates** beside it asks GitHub
for the newest release; the row then says what it found, and the box under it offers what to do.
The old sidebar's **Updates** button went with the sidebar in v4.6.0; the Mac and Windows update
dialogs' **Open Settings** lands here, with this row in view.

**How you update depends on which install you have**, and it is the second of the four
real differences between them. If you are not sure which you are running, the **Software
update** row's one-sentence lede already differs per install, and with Pro on its **This install**
line names it (*Source install*, *Mac app*, *Windows app*) and how updates reach it; the **Install
mode** row of Pro's System check table says the same.

##### The browser install — updates are applied in place

> **Updates are checked *and applied* right here.** (An earlier version of this guide said applying an update still required `/old`. That was written before the v3.9.0 cutover and is wrong.)
>
> **To install an update on macOS:** **Settings › General › Check for updates**. If one is available, an install button appears and a confirmation dialog names the versions — *"The Curator will replace its own program files with the published version, reinstall dependencies and restart. Your knowledge base, API keys and sync settings are untouched. Don't quit until it finishes."* Confirm with **Install and restart**; the browser reloads on its own when the new server comes up.
>
> **If your local build is *newer* than the published one** — which happens if you're working on the code — no install button is offered at all. That is deliberate: applying the update would run `git reset --hard origin/main` and throw your newer commit away.
>
> **This is not macOS-only.** The update runs `git` and `npm`, both of which work everywhere; the one macOS-specific step — rebuilding the Dock launcher — is skipped harmlessly on other platforms. If you prefer the terminal, or the button reports an error you want to see in full: `cd ~/the-curator && git pull && npm install`, then restart the server.
>
> If the Software update row says *"Restart needed to finish the update to v…"*, files were updated but the running process hasn't been relaunched yet. Quit The Curator (right-click the Dock icon → **Quit**) and start it again.

##### The Windows app — it updates itself

The same screens as the Mac app below, from **Settings › General › Software update › Check for updates** or **Help → Check for Updates…**. What happens underneath is Windows' own:

| Step | What happens |
|---|---|
| **Download and install** | The new setup program is downloaded into `%LOCALAPPDATA%\TheCurator\updates` and checked: its size and SHA-256 against what GitHub publishes for it, and its version against the one offered |
| **Restart and finish** | The app closes, the setup program runs silently, and The Curator opens again on the new version |
| If Claude Desktop is connected | The update stops before changing anything. **Close the connection and update** ends that connection and installs; or quit Claude Desktop and press **Restart and finish** again |
| If it does not finish | A message box says so, and the app says it again when it next opens. Your data is never in the program folder; [downloading the installer](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe) again and running it repairs the app |
| If the program files are incomplete | The app does not start: *The Curator could not start*. Nothing was read or changed; [download the installer](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe) again and run it, and it finds your notes |
| Avoid | Signing out of Windows, or running the installer by hand, while The Curator is saving; and **Close the connection and update** while your agent harness is saving to your wiki. Either can cut that one save short ([the known limits](windows-app.md#updating)) |

Every message is listed in [errors.md → Updating the Windows app](errors.md#updating-the-windows-app). The details, including what has not yet been measured on a real PC, are in [windows-app.md § Updating](windows-app.md#updating).

##### The Mac app — it updates itself

**You do not download it again.** That is a first install only.

The in-place git update above does not apply here, by design: it works by pulling new
source into the folder the app is running from and reinstalling its dependencies, and
an installed application's own files are read-only. The app knows this about itself —
internally it does not have the "can update itself from source" capability, and every
code path that would have tried is switched off rather than allowed to fail halfway.
So it takes the other route: it downloads a whole new copy of itself, checks it, and
swaps it in.

```mermaid
flowchart TD
    A["Settings → General<br/>Check for updates"] --> B{"A newer release<br/>with an installer?"}
    B -->|no| C["Up to date — or one of three other<br/>answers, each worded differently"]
    B -->|yes| D["Update available<br/>v3.32.0 → v3.33.0"]
    D --> E["Download and install<br/>confirm dialog"]
    E --> F["Finding → Downloading → Checking<br/>→ Preparing → Installing"]
    F --> G["Update ready to install<br/>NOTHING HAS BEEN REPLACED"]
    G --> H["Restart and finish"]
    H --> I["Restarts into the new version.<br/>This page reloads itself.<br/>No security warning."]
    D -.->|"or do it by hand"| J["Open the download page"]
    F -.->|"anything goes wrong"| K["A named reason.<br/>The copy you are running still works."]
```

**Step by step, and what each screen means**

| Screen | What has happened | What you do |
|---|---|---|
| **Update available** — both version numbers and the release name | Nothing yet. The app read GitHub's public release list: one unauthenticated request, no credentials, no personal data | **Download and install** — or **Open the download page** if you would rather do it by hand |
| A confirm dialog | Still nothing | Confirm. It deliberately does **not** quote a download size, because nobody knows it until the server has asked; the real number appears on the progress line |
| **Downloading** — a five-step ring, with `58.2 MB of 137 MB · 43%` | Bytes are arriving into a staging folder | Nothing. Use the app; the download continues |
| **Update ready to install** | Downloaded, checked, and **sitting beside the app you are running.** Nothing has been replaced | **Restart and finish**. A few seconds |
| **Restarting** | The swap happened | Nothing — the page reloads itself |

**Four things worth knowing before you press it**

- **Navigating away does not cancel it.** Switch to Chat, or reload the page entirely,
  and the update keeps running — what you were watching is a view of the job, not the
  job. The flip side is that **there is no cancel button**.
- **It will not race your work.** Starting a **new ingest** — single or batch — while the
  download runs is refused with a clear message. In the other direction, if a write is in
  flight when you press **Restart and finish**, the app parks the update at *ready to
  install* rather than truncating a document you have paid to have read; finish it
  afterwards. (**Sync is not blocked** during the download. It is a fast, local-plus-network
  operation rather than a long paid write, so it was not given the same gate — the guard
  that stops the *swap* is the one that matters, and that one does cover it.)
- **There is no security warning on an update**, unlike a first install. A `.dmg` your
  browser downloads is quarantined by macOS; one the app fetched for itself is not.
  Measured, with the browser download kept as the control.
- **Nothing of yours is touched.** Your wiki, settings, API keys and sync configuration
  live outside the application, so replacing it leaves all of them where they were.
  There is no re-setup after an update — only after a *first* install, and only the
  three steps in [§3b](#moving-an-existing-wiki-into-the-app).

**What it checks, and the one thing it cannot**

| Checked | Against |
|---|---|
| The file arrived complete | The byte size GitHub publishes for that download |
| The file is the one GitHub published | **A sha256 fingerprint GitHub publishes alongside it** |
| The app inside is the version claimed | The version string inside the downloaded bundle |
| The bundle is internally intact | macOS's own `codesign --verify` |

What none of that can prove is that **Apple** vouches for the bytes — the app has no
Apple identity yet, so that check is an integrity check, not an authenticity one.
Authenticity rests on the published fingerprint and on the encrypted connection to
GitHub, which is why the fingerprint check is not optional and why the download can
only come from GitHub's own hosts. Nothing on the screen claims Apple checked anything.

**If it fails.** Every failure names a reason in plain language, says what was *not*
changed, and offers both **Try again** and the download page. The copy you are running
keeps working. A download that GitHub answers with a server error, or that drops on its
way out, is **tried three times** (waiting a second, then three) before anything is
reported — so a momentary blip on GitHub's side no longer costs you the whole update.
If it still fails, the message distinguishes the two cases: **GitHub answering with a
server error** — their side, wait a minute or use the release page — from a **connection
that could not be made**, where checking your own network is the right next move. The swap itself is two renames of neighbouring folders on the same disk,
so "half-replaced" is not a state that can exist — either the old app is complete or
the new one is.

**Updating from the menu bar instead.** **The Curator → Check for Updates…** does the
same update, and since **v3.41.0** it shows the same progress. Choose **Download and
Install** in the dialog and a small **Software Update** window opens with the same
five-step ring, the same byte counts and the same sentences as the panel above — it is
reading the same job. The Dock icon carries a progress bar while the download runs, and
macOS shows one notification when the app restarts.

That window is a display and nothing else: it has no buttons, and **closing it does not
cancel the update** (there is no cancel anywhere — see above). If you would rather watch
it in the app, open Settings › General mid-download and the full ring is already there,
because both screens read the same job. If something fails, the window closes and a
dialog gives the same named reason the panel would.

Before v3.41.0, this route showed nothing between the click and the restart. The menu
item's own label did move — it still does, and still says *"Downloading Update… 43%"* —
but a menu you have to pull down to read is not a progress display.

> **What has not been proven, stated rather than implied.** No automated run has ever
> replaced a real installed application: the test suite swaps a real signed *fixture*
> bundle in a temporary folder, and it genuinely replaces it, but the full download from
> GitHub against a live release has not been exercised end to end, and **these screens
> have never been rendered in a browser** — including the new Software Update window,
> whose every decision is executed by the test suite while nothing has yet drawn it.
> Treat your first update as the first real test of it.

> Through v3.40.0, the previous interface at `/old` had no in-app update path — it
> posted to the git updater, which the packaged app refused. That interface was
> deleted in v3.41.0, so there is only one interface to update from now.

> **Rosetta:** an arm64 build running under x64 emulation stays on x64. The app updates
> like for like rather than silently migrating you to another chip's build behind a
> progress bar.

#### Going back to an earlier version

**Updates only move forward.** There is no in-app rollback for either install — going
back is a step you take yourself, and it depends on which install you have.

**If you run the app from a repository checkout** (the browser install), going back
means checking out an older tagged version by hand:

| Step | What you do |
|---|---|
| 1 | Open a terminal in the app folder — `~/the-curator` unless you installed it elsewhere |
| 2 | Find the version you want on [the tags page on GitHub](https://github.com/talirezun/the-curator/tags) |
| 3 | Run `git fetch --depth 1 origin tag VERSION`, replacing `VERSION` with the tag |
| 4 | Run `git checkout VERSION`, then `npm install` |
| 5 | Restart the server |

Two things worth knowing before you do this: the installer that first set up this
checkout clones with `--depth 1`, so most tags are not already on your disk — step 3
fetches the one you name. And not every release carries a tag, so the newest tag can
lag a few releases behind the newest commit on `main`. Your knowledge base, API keys
and sync settings live outside the checkout and are never touched by `git`, so moving
between versions never risks them. To come back to the newest version afterward, just
check for updates again — the normal update flow takes you forward from wherever you
land.

**If you run the packaged Mac app**, going back means installing an older build instead
of running a git command — see [mac-app.md § Going back to an earlier
version](mac-app.md#going-back-to-an-earlier-version).

### AI model & keys — your keys, your model, what it costs

*The AI your wiki is built with, and what it costs.* Every banner comes first, in both layouts: a
**fallback** model answering in place of yours, a model **no longer offered**, a **key error**, and
a note while an ingest, compile or agent write is running (keys and the model cannot change
mid-call). Then:

| | Simple | Pro |
|---|---|---|
| **Providers** | One row per provider: its name and a short line (*"Google’s Gemini models · one key"*), a chip **Ready** or **Not connected**, the key's last four characters (*"Key ····a91F · saved on this computer"*) and **one** button, **Add key** or **Replace key**. The lock line: keys stay in a file only you can read on this computer, and go only to the provider you call | Each provider as a full row with its key field, **Connected** / **Not connected**, **Disconnect** and, on OpenRouter, **Test this key**; the local-model footnote; a figure strip above the page (Providers · Your model · Rate · Models · Lists checked · Scan ceiling) |
| **Your AI model** | The picker, with the provider and **what a typical article costs** on its line (*"Gemini · about $0.04–$0.07 for a typical article"*), the sentence that says where the choice came from, **Follow the app default**, **Cheapest measured** or **Recommended for ingest** with **Use it**, and a refused pick | + the model's id, its price per million tokens in and out, when that price was checked, a live price that differs, what the measurement found, **Change…** (every model that can build your wiki) and **Used by** (the jobs that run on it), open |
| **Chat** | One row: *"Answers on Haiku 4.5"* · *"about $0.003–$0.026 an answer"* · whether the composer remembers a pick | The Chat block: which model a new conversation starts on, how many models chat can reach, the remembered pick, and the same range |
| **Test on your pages** | Only while a test is running: its cost confirm, progress, **Stop**, result and error | Started from **All models** |
| **All models** | — | The whole catalogue: **Every model, all providers**, with search, filters, Model lists and Worth testing |
| **Spending limits** | One sentence with both limits (*"Duplicate scans stop at 200,000 tokens (the default). They send at most 500 pairs to the model (the default)."*), the rule that a scan over its limit never starts, and **Turn on Pro ›**, which lands on the inputs | The two inputs and **Save scan limits** |

The quiet line in Simple: *"More in Pro: every model from every provider with prices, Test on your
pages, which jobs use your model, model lists, and the spending limits for duplicate scans."* — and,
when a limit is not the default, *"Duplicate scans stop at 150,000 tokens — your setting."*

![Settings → Providers & keys on an install with no key yet, as it looked before v4.6.0: a sidebar of six sections; step 1, Connect a provider, with three rows — Gemini (Google), Anthropic and OpenRouter — each reading No key and Not connected with a filled Add key button, and a padlocked line about where keys live; step 2, Your AI model, reading 'Nothing builds your wiki yet. Connect a provider above…'; step 3, Chat, reading 'No models are available to chat yet.'](images/curator-providers-keys.png)

*This picture predates v4.6.0: it shows the sidebar and the numbered steps the tab replaced. What it
says is still what an install with no key says.*

<a id="1--connect-a-provider"></a>

#### Providers — your keys

To add or change a key:

1. Press **Add key** on a provider that has none, or **Replace key** on one that already does
2. Paste the key into the field that appears
3. Press **Save**

In Simple the row opens in place into the full key row while you work on it, with **Save**,
**Cancel**, **Disconnect** and every outcome; **Cancel**, **Save** and **Disconnect** close it back
to its one-line row. So every key task finishes in Simple.

Saving a key **connects** that provider. It becomes the one that builds your wiki only if nothing else already does — i.e. on your first key. After that the key is saved and your model stays where it is; change it under **Your AI model**. (If a provider has no model able to build a wiki at all, it cannot take that place in any case, and the reason is shown.)

| Button | On which row | What it does |
|---|---|---|
| **Add key** | A provider with no key | Opens the field to paste one in |
| **Replace key** | A provider that already has one | Same field, over the existing key |
| **Disconnect** | A provider that already has one | Removes that key **entirely**. Use it to drop a provider, not to pause one |
| **Test this key** | **OpenRouter only** | Asks OpenRouter about the credential. Spends nothing |

**What `Test this key` does and does not prove.** It confirms the *key*, not any particular model: The Curator asks for an exact model and never lets OpenRouter substitute one, so an individual model can still be unavailable on a key that passes.

> **Saving a second key does not move your model.** The first key you connect becomes the one that builds your wiki, because on a fresh install there is nothing to displace. After that, your model moves under **Your AI model** and nowhere else.

**A local model** — Ollama, LM Studio, llama.cpp — appears in Pro as one sentence at the foot of the providers rather than as a permanently disabled row. It will connect there once there is a base-URL setting to point it at. It does not exist yet, which is why Simple does not mention it.

> Keys are stored in `.curator-config.json` on this machine, with permissions locked to `0600`. Never committed, never sent anywhere except the provider you call. If you also have keys in `.env`, the Settings values take priority.
>
> **That file lives in a different place in each install** — in the Mac app it is under `~/Library/Application Support/The Curator/`, in the browser install it is in your install folder. So the two do **not** share keys: if you move from one to the other, you paste your key again once. That is deliberate, and the reasoning is in [§3b](#moving-an-existing-wiki-into-the-app).

The providers The Curator can call today are **Gemini**, **Anthropic** and **OpenRouter** — all three can build your wiki, and [§16b](#openrouter--one-key-two-lanes-and-a-model-list-you-refresh) explains what makes OpenRouter different from the other two. There is no **OpenAI** row: it was removed rather than shipped as a disabled row promising a feature that does not exist.

<a id="2--your-ai-model"></a>

#### Your AI model

Ingest, Wiki Health and Compile **all run on this one model**. There is nothing separate to set for each of them — one model keeps the ingest prompt cache warm and keeps one bill to read.

- **The model, by name**, in a picker that lists every model that has been measured for this job, across every provider you have connected.
- **What it costs, in Simple, is a range for a typical article** — *"about $0.04–$0.07 for a typical article"* — the same figure, from the same estimate, that a domain's **Add** tab shows before you add anything. A per-million-token rate is not shown in Simple: on a model whose price rises past a size of call, a single rate is not its price. Pro adds the rates, when the price was last checked, and a live price that differs. With no domain yet the line says the price appears once you have one; if the estimate cannot be worked out, it says so rather than leaving a blank.
- **Where the choice came from** — one of four sentences, and they are genuinely different states:

| The page says | It means |
|---|---|
| *follows the app default* | Nobody chose it. A Curator update can move you. |
| *You chose this one* | Your pick, and updates will not move you off it. A **Follow the app default** button undoes it. |
| *Set by `LLM_MODEL`* | An environment variable outranks anything you click here; a choice will not take effect until it is unset. |
| *not the one running* | You chose a model and The Curator refused it on read — it may no longer be offered, or may never have been measured for this job — and fell back. Choose again to fix it. |

- **Cheapest measured** — for the keys you have connected, which measured model costs least, and a **Use it** button when that is not the one you are on. It says *cheapest measured*, never *best*: the first is a fact and the second would be a guess. Where The Curator has measured a model as the one to use for ingest, a **Recommended for ingest** line says why, with its own **Use it**.
- **A pick that is refused** says why, directly under the model, in both layouts.

In Pro, **Change…** opens the full list — every model that can build your wiki, cheapest-first within each provider, each carrying its price and what the measurement found — and **Used by** lists the jobs that run on this model.

> **Choosing a model from another provider switches to that provider**, so the bill moves with it. That is the one consequence worth knowing before you pick across providers.

<a id="3--chat"></a>

#### Chat — what an answer costs

Chat can use **any** model you have connected, including the ones that cannot build a wiki — nothing is at stake in an answer but the cost of that answer. You choose it **per message, in the composer**, next to Send.

Simple shows one row: the model the next answer runs on and what a typical answer costs — the same
range as Chat's own quiet line ([§9](#9-chat-with-your-brain)) — and either *"the same model unless
you pick another in Chat"* or *"your pick in Chat: Haiku 4.5"*. Pro shows the Chat block: which model
a new conversation **starts on**, how many models chat can reach, and the remembered pick.

**"Starts on" holds only until you pick a model in the composer** — the composer remembers your pick on this computer, and every new chat after that starts on it (across conversations and restarts). A pick no connected provider offers any more is not shown — chat would not use it either, and new chats fall back to the start model.

<a id="4--all-models"></a>

#### All models (Pro)

*Pro only.* Simple's quiet line names it. A fold, **Every model, all providers**, because it answers "show me everything", which most people never ask. Open it and you get the whole catalogue in one table across every connected provider — name, provider and id, input and output price per million tokens, context, and whether it can build a wiki — with:

- **Filters with live counts**: All / Can build / Measured / Free, plus price bands (labelled "Input price per 1M tokens", now including **$1–$3** so nothing between the bands on either side falls through uncounted — **new in v3.72.1**). Each count is worked out by the same filter that draws the rows, so a filter that would empty the list tells you before you click it.
- **Exact prices, everywhere.** Every per-million price shown in Settings (Pro) — the catalogue table, a model's own row, the model card — is the exact figure (e.g. **$0.075**, not rounded to $0.08), the same figure Chat shows.
- **When a price was last checked.** A model's row shows when The Curator last checked its published price and, for a hand-measured OpenRouter model, when its rate was last actually billed and confirmed (*"price checked 25 Sep 2026 · measured 27 Aug 2026"*). If OpenRouter's own catalogue now quotes a different price for a model The Curator lists by hand, the row says so; if the new price is **higher**, every cost estimate for that model uses it, never the older, lower figure.
- **Search**, by name or id.
- **A count line** that also states how many ids are hidden and why — OpenRouter publishes `:batch` variants that answer 404 on every call The Curator makes, so they are excluded and the number is named rather than the list quietly being shorter than the vendor's.
- **Any row's evidence, one click in.** Each row in the table has a small arrow beside the model name. Open it and the measured note — the full one, unshortened — appears in a strip under that row, along with any result from a test you ran yourself. Closed, the row still shows everything a spending decision needs: name, id, price in and out, context, and whether it can build.
- **Test on my wiki, on the row that says you can't.** A row reading *not measured yet* now carries the button that changes that, right where the refusal is. It was previously only reachable in the per-provider list that has been removed, so the one path from "nobody has measured this" into the build lane had no home. The nine-run measurement is unchanged: it runs The Curator's real ingest prompt against your own pages, writes nothing, and you can stop it at any point — the confirm panel still states the run count, the prompt size, the time range and the cost before anything is spent. It is offered only where it can succeed: a model The Curator has already measured and found unfit stays a dead end, because a button whose only outcome is a refusal is worse than no button.
- **Worth testing for this job** — a collapsed shortlist of at most five models to *measure*, with the count on its heading so you can see there is something there without opening it. Inside is a small table: the model, what it costs in and out, its context window, one short line saying **why it is on the list**, and a **Test on my wiki** button. Everything the five rows used to repeat — that nobody has measured them, that their context clears what ingest needs — is stated once above the table. It is a filter with a sentence attached, never a ranking; the rows are in the catalogue's own order, and when nothing qualifies it says so.
- **Model lists** — one row per provider you have connected, saying how many models it contributes and, where the list is fetched rather than hand-measured, when it was last refreshed and how many loaded. Each row carries **one** control, named after its provider: **Refresh OpenRouter model list**, or **Check Gemini model availability** for the providers whose list is hand-measured and has nothing to refresh.

> **Nothing here is hidden from chat.** A model only leaves the build lane by failing a measurement, never by price.

#### If a model gets retired underneath you

AI providers retire models. When the model The Curator normally uses disappears, the app doesn't break — it automatically falls back to the next model on a short list, and everything (ingest, chat, Health, sync) keeps working.

**You are told about it.** An amber **"Using fallback model"** banner appears at the top of **Settings › AI model & keys**, above the providers, in Simple and Pro alike and never behind a disclosure — a fallback silently changes what you are billed, so it is deliberately unmissable. It names the model that is unavailable and the one actually running.

The banner usually carries a second line:

> 💰 This model costs more than your usual one — every ingest, compile and chat is billed at the higher rate until the default is restored.

Take it seriously: on Gemini, **every** model the app can fall back to is more expensive than the default — Flash 3.7 and Flash 3.6 cost $0.75 / $3.75 per 1M tokens until 31 Dec 2026 and $1.50 / $7.50 after, against Flash Lite 3.5's $0.30 / $2.50 — and a big ingest is where that shows up on your bill. While a fallback is answering, the build model card, the run line and the batch estimate all name and price the model that is **actually answering**, and the card says which model did not answer. On Anthropic the same is true if you were on the default `claude-haiku-4-5`; if you had *pinned* a pricier model ([§16b](#16b-choosing-your-ai-model)) the fallback can land you on something genuinely cheaper, in which case no cost line appears at all. The line compares what you asked for against what is actually running, so it is right either way.

**The fallback list is fixed and does not follow your pick.** It is a short per-provider list chosen for the app, not a search for the nearest match to your model. So if the model you pinned disappears, you land on that provider's fallback list rather than on something similar to your choice — one more reason the banner names both ids.

You may instead see a softer note:

> ℹ️ Pricing for this model may differ from your usual one — check your provider's pricing page before a large ingest.

That means the app doesn't have a published price for the model it landed on and won't guess. Check your provider's pricing page if you're about to ingest something large.

What to do, either way: update the app (see [Version and updates](#version-and-updates)). New releases pin a current model, and the fallback clears on the first successful call. If you'd rather not ingest anything large until then, that's a reasonable call — chat and Health are cheap enough to ignore ([§19](#19-api-keys-cost--free-tier) has the numbers).

Full detail: [model-lifecycle.md](model-lifecycle.md).

#### When the build model is no longer offered at all

A fallback is what happens *after* a call fails. Separately, The Curator can now find out **in advance** that the model building your wiki is no longer on its provider's list — either because you pressed **Check &lt;provider&gt; model availability** in *Model lists*, or because a catalogue refresh came back without it.

When that is established, three places say so, and they all point at the same single control:

- **Settings › AI model & keys** shows an amber banner above *Your AI model*, naming the model and the provider, with a **Pick another build model** button.
- **The chat composer** shows one line above the box you type in. Chat resolves the same model when you have not picked one, so the notice appears there too — and it is a notice rather than a block: chat still answers, and every answer names the model that actually ran.
- **Ingest** stops showing the ordinary red "Ingest failed" wall for this one case. It shows a headed block — *The build model is gone* — with the provider's own sentence, a line saying that retrying will fail the same way, and a button straight to **Settings › AI model & keys › Your AI model**. A batch item that fails this way shows the same thing on its row.

> **"We don't know" is not "it's gone."** If the check has never run, or the request could not be made, nothing appears anywhere. Sending you off to change a model that is perfectly fine, because a list endpoint did not answer, would be worse than saying nothing — so silence here means *unknown or fine*, never *we decided not to mention it*.

Ingest, Wiki Health and Compile all run on the one model, so there is one fix for all three: pick another under **Your AI model**.

<a id="health--scan-limits"></a>

#### Spending limits (Pro)

Called **Health & scan limits**, a section of its own, until v4.6.0. Two limits cap what a single AI
duplicate scan may cost, and they are used only by the **Compare pages for duplicates** scan you
start from a domain's Health tab ([§17](#17-wiki-health)). Nothing here affects the free structural
health scan.

**In Simple** the block says both limits in one sentence, and whether each is the default or your
setting (*"Duplicate scans stop at 150,000 tokens (your setting). They send at most 500 pairs to the
model (the default)."*), then *"A scan estimates its cost first, and does not start when the
estimate is over the ceiling."*, then *"The limits are changed in Pro."* with **Turn on Pro ›**, which
turns Pro on and puts you in the first field. A limit that is not the default is also said on the
tab's quiet line. **In Pro** the block is the two fields and **Save scan limits**; a value the app
refuses is said at the field, and still said in Simple if you switch Pro off.

When a scan is refused because its estimate is over the ceiling, its confirm on the Health tab says
so and offers **Open scan limits**, which lands here.


![Settings → Health & scan limits. Down the left, the icon rail — Chat, Domains and Context, with the theme toggle, Sync (a badge reading 15) and Settings at the foot. The main column reads CONFIGURATION over Health & scan limits. One block, Semantic-duplicate scan limits — 'Caps what one AI duplicate scan may cost.' — holds a card with two rows: Cost ceiling per scan ('Estimated input and output tokens together. Default 200,000 — ≈ $0.04 on Flash Lite 2.5, the model that builds your wiki.') with a field reading 200000 tokens, and Maximum candidate pairs per scan ('After local pre-filtering, only the top N pairs by similarity are sent to the model. Default 500.') reading 500. Below it: 'A scan estimates its cost first, and does not start when the estimate is over the ceiling.' and a Save scan limits button.](images/curator-health-limits.png)

*This picture predates v4.6.0, when the two fields were a Settings section of their own; they are
now Pro's **Spending limits** on AI model & keys.*

| Setting | Default | Raise it when … |
|---|---|---|
| **Cost ceiling per scan** | 200,000 tokens — enough for a full 500-pair scan, about **$0.03** on Gemini Flash Lite (was 50,000 tokens through v3.72.0 — that figure contradicted the 500-pair default and could refuse a scan the pair cap alone would have allowed) | a scan refuses to start on a large wiki |
| **Maximum candidate pairs per scan** | 500 | you want a wider sweep. **Lower** it for a cheaper first look at a domain you have not scanned before |

> **A ceiling refuses before you click; it does not truncate mid-scan.** A scan
> estimates its own cost first, and when that estimate is over the ceiling the
> confirm names both figures, says the scan will not start and that nothing is
> spent, and drops the **Scan** button entirely (offering **Open scan limits**
> instead) — so nothing is ever half-scanned and no partial bill
> is run up. That is the whole model.

The defaults size one run, and a large domain takes several, each moving on to pairs not checked yet ([§17](#17-wiki-health)). The hard caps that are **not**
adjustable — including the 20,000-page refusal — are in
[ai-health.md](ai-health.md#scale-caps-baked-into-the-code).

<a id="knowledge-base-folder"></a>

### Knowledge folder — where your domains live

*Where every domain lives on this computer.* Called **Knowledge base** until v4.6.0.

| | Simple | Pro |
|---|---|---|
| **Vault folder** | The path, **Choose folder**, **Copy**, every warning and refusal (a write running, Sync connected, a folder Windows refuses), the field to paste a path when no picker can open, and one sentence: *"4 domains · 5,202 pages"* | + **Domains in this folder**: each domain's pages, largest first, each with a bar |
| **GitHub read-only token** | Whether one is saved, in a sentence; **Add token** / **Replace token**, **Disconnect**, **Test** and its result; a failed test as a notice; the classic-token caution | + the token's detail: *"Saved · ends in …ab12 · fine-grained"* |

The quiet line in Simple: *"More in Pro: each domain’s pages in a table."*

**Vault folder.** Its lede is *"The folder every domain lives in. Point Obsidian at it as a vault."*,
and under the **ⓘ**: that every domain is a folder of plain markdown with no database and no index,
that opening this same folder in Obsidian with *Open folder as vault* renders the wikilinks as the
graph, and that choosing a new folder **points** The Curator at it rather than copying or moving
anything — the move itself is yours to make in Finder.

The block is one row: the path in monospace, a filled **Choose folder**
(it opens the system's folder dialog on macOS, Windows and Linux; where none can open, a
field to paste the path appears) and a plain **Copy** to paste the path into Obsidian. Under it, one
visible line — *"Moving this folder loses nothing; the graph is picked up as-is. While Sync is
connected the folder can't change: disconnect Sync first."* That one stays in the open on purpose:
it is what makes the button safe to press, not an explanation.

> **While Sync is connected, the folder can't change (v4.1.2).** Sync backs up one folder. Before
> v4.1.2, choosing another folder while connected made the next Sync treat the new folder as your
> whole wiki and remove every other domain from GitHub. Now **Choose folder**, a pasted path and
> **Domains › Use existing folder** all refuse while Sync is connected, with *"Disconnect Sync before
> you change the folder"*, and nothing changes. To use another folder: open **Sync**, choose
> **Disconnect**, change the folder, then connect Sync again (Connect shows what it would change
> before it changes anything). If the folder changes some other way (an edited settings file, a
> `--domains-path`, **Start fresh** on a damaged settings file), Sync stops before sending or receiving
> anything and says so, naming the folder it backs up; set the folder back to that one (Settings
> accepts it while Sync is connected), or Disconnect and connect again. When **Choose folder** is
> refused because Sync is connected, Settings shows the refusal and no field to paste a path: a pasted
> path follows the same rule.

> **On Windows** a chosen or pasted folder is also checked against Windows' own rules: OneDrive,
> Controlled folder access, long paths, reserved names (CON, NUL…), a whole drive, a network share,
> and, in the Windows app, its own program folder and its own working folders (`%LOCALAPPDATA%\TheCurator`
> outside `App\domains`, `%APPDATA%\The Curator`), however the path is spelled. A folder that is already
> set and breaks that rule is left alone: the Domains page says so, and you choose a folder in your user
> folder instead. A refusal says what is wrong and that nothing
> was changed; the list is in [errors.md → Choosing a folder on Windows](errors.md#choosing-a-folder-on-windows)
> and what to do about each in [windows-app.md § Choosing a folder](windows-app.md#choosing-a-folder).

**In Simple**, one sentence under the row counts what is there: *"4 domains · 5,202 pages"*.
**In Pro**, the block shows **Domains in this folder** — one line per
domain, its page count, largest first, each bar in that domain's own [identity
colour](#reading-the-screen) and measured against the largest domain. A domain
whose pages could not be counted reads *not read* instead of a bar. This is the
app's own twin of the menubar widget's Domains section (below) — the same
figures, read the same way, so a Mac-tray glance and a Settings visit never
disagree.

The **Choose folder** button greys out while anything is writing to your wiki, and
an amber banner appears **above** the block's heading saying so. That's deliberate,
and it is why the banner is not foldable — changing the folder mid-ingest would
scatter the rest of that document's pages into the new location.

**Where it starts out** is the third of the four differences between the two installs:

| | Default knowledge folder |
|---|---|
| **The Mac app** | `~/Library/Application Support/The Curator/domains` |
| **The browser install** | your install folder, e.g. `~/the-curator/domains` |

Either way you can point it anywhere you like, and **this screen is how an existing user
moves an established wiki into the Mac app** — it is step one of the three in
[§3b](#moving-an-existing-wiki-into-the-app). The Domains view has a second entrance to
the same action, labelled **Use existing folder**, in its sidebar and on the empty-state
card.

> **On macOS, Windows and Linux a folder picker opens** (on Windows since v3.87.1: Windows' own
> folder dialog, brought in front of the browser; on Linux since v3.89.1: `zenity`, `kdialog` or
> `yad`, whichever is installed). **If a picker cannot open or does not
> finish** — on a Linux computer with none of those tools, or on a PC where the dialog fails — the message that says so comes
> with a field: paste the folder's full path (File Explorer's address bar shows it; a path
> copied with *Copy as path*, quotes and all, works too) and press **Use this folder**. The
> path must be a full path to an existing folder you can read, and not one of the app's own
> program or working folders. The `DOMAINS_PATH` environment variable still works as well.

<a id="github-read-only-token-v3652"></a>

#### GitHub read-only token

**Settings › Knowledge folder › GitHub read-only token**, in both Simple and Pro. It lets a
project's Documents (Projects → What they read — see
[Foundations](#documents--the-files-that-travel-with-a-project)) mirror straight from a GitHub
repository, with no checkout on this computer. Its lede: *"Lets a project’s Documents mirror from a
GitHub repository, read-only."*

One sentence says where you stand: *"No GitHub read-only token. Project Documents need one to mirror
a repository."* or *"A GitHub read-only token is saved. Project Documents use it to mirror a
repository."* Beside it, a **Saved** / **Not saved** pill and the row's buttons.

Press **Add token**, paste a **fine-grained** personal access token and **Save** (the field is
masked). The token value itself is never shown again, on this screen or anywhere else; Pro shows its
last four characters and its kind — *"Saved · ends in …ab12 · fine-grained"*. **Replace token**
swaps in the same field; **Disconnect** removes it from this computer.

Once a token is saved, a second row appears: **Test**. Name a repository (`owner/repo`, or paste
its `https://` or `git@` address) and press **Test** — it makes one read of that repository with the
saved token and reports which repository, branch and commit it can see, or names what went wrong,
without mirroring anything. A failed test is also said as a notice above the row: *"Your saved
GitHub token did not read that repository."* No token is sent anywhere except to GitHub itself, and
never in the test's own request — Test always reads with the token already saved on this computer.

> **Create the read-only token.** A fine-grained personal access token with
> read-only access to the repositories you want to mirror — not a classic one.
> In GitHub:
> 1. **Settings → Developer settings → Personal access tokens → Fine-grained
>    tokens → Generate new token.**
> 2. **Resource owner** — the account or organisation that owns the repository.
> 3. **Repository access** — *Only select repositories*, then pick the
>    repository or repositories whose documentation you want to mirror. One
>    token can cover several.
> 4. **Permissions → Repository permissions → Contents: Read-only.** Metadata
>    read-only is added automatically. Nothing else.
> 5. **Expiry** — fine-grained tokens require one, up to a year. Set a reminder
>    to renew it.
>
> Copy the `github_pat_…` value once — GitHub shows it only at creation — and paste it here.
>
> A classic token (`ghp_…`) also works, but once one is saved the row shows a caution: with the
> `repo` scope it can read *every* repository your account owns, not just the ones you intend to
> mirror — which is why a fine-grained token is recommended,
> and why Personal Sync's own token (which needs write access, for push) is never the default here.

In the What they read tab's **Add from GitHub** panel, **READ WITH** offers
whichever of the two tokens are saved, each named by where it lives: this
read-only token (shown by its last four characters) and Personal Sync's token
(the one that syncs your knowledge folder — a classic Personal Sync token can read
every repository its account can see, which is why it is never the default).
When a read-only token is saved it is selected automatically; when none is
saved, nothing is selected and *"Add one in Settings"* takes you straight to this row, with Pro on
or off. Nothing ever falls back to Personal Sync's token without you pressing it yourself.

The token is written to `githubReadToken` in `.curator-config.json`, mode
`0600`, through the same atomic writer the API keys use. There is no field
to hand-edit the JSON with — every earlier note describing a hand-edited
`githubReadToken` predates this Settings field (v3.65.2) and is no longer the way to add one.

#### Pick the folder that CONTAINS your domains

This is the one mistake that costs people an afternoon, so it is worth thirty seconds.

A knowledge folder holds **one folder per domain**, and each of those holds a
`CLAUDE.md` and a `wiki/`. The folder to point at is the parent — the one with the
domain folders inside it.

```
the-curator/
└── domains/          ← ✅ PICK THIS ONE
    ├── articles/     ← ❌ not this
    │   ├── CLAUDE.md
    │   └── wiki/
    ├── business/
    └── projects/
```

Pick `articles` and The Curator looks inside it for domains, finds none, and shows you
an empty list — because as far as the app is concerned, that is what is there.

**And it cannot tell you which mistake you made.** This was measured: an empty folder,
somebody's Pictures folder, a folder picked one level too deep, and a drive that is not
mounted **all produce exactly the same answer — no domains — and are indistinguishable
from each other.** So rather than guess, the app tells you what it looked in:

| What you see | What it means |
|---|---|
| **No domains found there**, with *"Looking in `<path>`"* | The switch already happened. The path shown is what to check — is it the parent of your domain folders? Is the drive mounted? |
| A button: **Go back to the previous folder** | An undo, offered only in this case and when the folder could not be read |
| Your domains appear | Done. Nothing was copied, moved or converted |

Two things about that undo, because "undo" can promise more than it delivers:

- **It restores the folder setting and nothing else.** No file is moved back, because no
  file was moved in the first place — the switch only ever changed which folder the app
  looks at.
- **It does not restore a default domain.** If you had set a default domain in the old
  folder and it does not exist in the new one, that setting is left pointing at a name
  that is not there. Re-pick it in **Settings › Agents › Default domain for writes**.

The switch takes effect immediately — no restart, no reload. The **Choose folder** and
**Use existing folder** buttons grey out while anything is writing to your wiki, which
is deliberate: changing the folder mid-ingest would scatter the rest of that document's
pages into the new location.

#### Two installs, one knowledge folder

Pointing both the Mac app and a browser install at the same `domains/` folder is
supported, and it is a reasonable thing to do while you try the app. Here is what
actually happens.

```mermaid
flowchart TD
    APP["The Mac app<br/>own window · own port"] --> D[("domains/<br/>plain markdown")]
    BROWSER["The browser install<br/>localhost:3333"] --> D
    D --> G["ONE sync history<br/>.knowledge-git"]
    APP -. "keys, sync config,<br/>default domain" .-> S1["separate settings"]
    BROWSER -. "keys, sync config,<br/>default domain" .-> S2["separate settings"]
    G --> GH[("your private<br/>GitHub repo")]
```

**Shared: the folder, and — since v3.32.0 — the sync history. Not shared: every
setting, and any coordination between them while both are running.**

**Sync joins rather than splits.** If one install already syncs that folder to GitHub
and you connect the second one to the *same* repository, The Curator notices and **joins
the existing sync history instead of starting a second one.** Nothing in your folder is
changed. Point it at a *different* repository and it refuses, by name, rather than
creating two independent histories over one set of files — which is the situation where
a merge can silently replace an edited page. Details in
[sync.md → If another install already syncs this folder](sync.md#if-another-install-already-syncs-this-folder).

**Writing is not coordinated, so run one at a time.** Nothing stops both from running
simultaneously, and two copies writing one wiki at the same moment is not a case either
of them guards against. Each one protects itself, not the other.

**Since v3.46.0 the app at least SAYS so.** When a second Curator is serving the same
folder, both windows show a banner at the top of the screen:

> ⚠️ Another Curator is running over this same knowledge folder (a terminal checkout on
> port 3333). Two apps writing at once can corrupt an ingest — quit one before ingesting.

Read the banner literally. It is **advisory and nothing else**:

- It **does not stop anything.** No refusal, no disabled button, no lock. Both copies
  keep running and both can still ingest — the banner is information, not a guard,
  because running both is a legitimate thing to do while you are trying the app.
- **Dismissing it lasts for that window only.** Reopen the app, or reload the page,
  and it comes back if the other copy is still running. There is no "don't show this
  again", deliberately: the thing it reports is live, so silencing it permanently
  would silence it for a day when it mattered.
- It is checked **once when the screen loads**, not continuously. If you start the
  second copy *after* this window was already open, reload the page (or reopen the
  app) to see the banner.
- It names the **kind** of the other copy and, where it has one, its **port** — which
  together are usually enough to know which window to go and quit. The other copy's
  process id is available too, in the app's log file.

It can also be **wrong in one direction**, and only one: if a Curator was force-killed
(a crash, `kill -9`) and macOS later re-used its process id for something unrelated, the
banner can appear when nothing is actually running. A normal quit clears the record on
the way out, so this is rare. It cannot fail the other way round by design — if the app
cannot find out, it says nothing rather than guessing.

The record it reads lives in
`~/Library/Application Support/The Curator/instances/`, **not** in your `domains/`
folder — so it is never committed, never pushed, and never appears in your sync
pending-changes count.

**Ingests now say where they are.** A large source takes many AI calls, and a rate-limit
pause can add minutes of waiting per call, so a long run used to look like a hang. The
progress line now reads, for example, `Phase 2: writing content, batch 7 of 26… ·
12:07 elapsed · 41 AI calls`, and a pause says which batch it is waiting on. And before
the first AI call, a source at or near the 80,000-character limit gets a heads-up: that
is the size where the page-planning step is most likely to run out of room, and
splitting the source is much cheaper to do before an ingest than after a failed one.

> ⚠️ **The part that surprises people: closing the browser tab does NOT stop the browser
> install's server.** It keeps running in the background at near-zero CPU — that is
> documented, deliberate behaviour, and it is why clicking the Dock icon reopens
> instantly. But it means that if you close the tab and then open the Mac app, **both
> are running.**
>
> To actually stop the browser install: **right-click its Dock icon → Quit**, or press
> `Ctrl + C` in the terminal you started it from. Quitting the Mac app is `⌘Q` — and
> unlike the browser install, it asks first if a write is in flight.

**Neither install can see the other's settings.** Separate API keys, separate sync
configuration, separate default domain. The only thing they share is the folder of
markdown files — which is the whole point.

> If you use the My Curator MCP, changing this folder in the **browser install** makes the
> Claude Desktop entry stale, and its row on **Settings › Agents** reads **Needs you** — press **Fix** (or, in Pro, **Install for me**). In the **Mac
> app** it does not: the app launches the bridge through a small launcher of its own that
> reads your current setting each time, so the entry has no folder path baked into it to
> go stale. This is the fourth and last of the four differences.

<a id="mcp-bridge--connect-a-client"></a>

### Agents — whether your agents reach your knowledge

*Whether your agents can reach your knowledge from this computer.* Called **MCP bridge** until
v4.6.0. The bridge itself — My Curator, the small program your agent starts to reach your wiki —
keeps its name; only the tab is called **Agents**. It works with Claude Desktop, Claude Code, Cursor
and Antigravity (any program that runs local MCP servers); ChatGPT's web app cannot connect, because
it cannot run a local server — the limit is the transport, not the vendor. My Curator is a separate
program your agent starts on demand, so The Curator itself need not be running.

**You connect an agent from a project, not from here.** The tab opens with a notice, *"Connect
agents from a project."* — *"Projects walks you through it, one agent at a time: The Curator sets it
up for you where it can; otherwise it shows exactly what to paste."* — and its button **Connect an
agent** opens that flow on the Projects page ([Connect an agent harness](#connect-an-agent--one-flow)).

| | Simple | Pro |
|---|---|---|
| **On this computer** | One row per agent app: a chip (**Ready**, **Needs you**, **Not connected**) and one sentence (*"Reaches The Curator."*, *"Its skills are out of date."*, *"Not set up on this computer yet."*), and one button, **Fix** or **Connect**, which opens the connect flow in Projects. Every warning an agent carries is said under the rows, in plain words | An overview strip (Connected · Needs attention · Tools working · Last used) and **Agent harnesses**: **Check again**, a **Next step** card when something needs doing, and for each agent its settings file, its entry and skills, **Install for me**, **Remove** and **Restore** with a preview and a backup |
| **Skills** | — (the connect flow installs them) | One row per skill, **Download ‹skill›.zip**, and each agent's copy: *up to date*, *out of date* or *not installed* |
| **Connection test** | **Test connection** and its one result line (*"Works. My Curator started and answered with all 24 tools."* or *"Not working: …"*), and **Default domain for writes** | + **Test all 24 tools** and **Details** (the version, the knowledge folder, what is open right now) |
| **Tool activity** | — | When an agent last started My Curator, the busiest tools this week, and **All 24 tools** with one plain line each |

The quiet line in Simple: *"More in Pro: each agent’s settings file with Install for me, Remove and
Restore, the skills, Test all tools, and tool activity."* An install, remove or restore you started
in Pro also says its outcome as a message at the foot of the screen — *"Set up for 2 agents"*,
*"Nothing was changed"* with the reason — so it is still said if you switch Pro off.

**Plain words in Simple.** The setup sentences the app writes about an agent (in Projects › Agent harnesses,
the connect flow and here) come in two forms. With Pro off they say *the setup text*, *the
instruction file* and *the notes folder*; with Pro on, and in the reader, they keep the technical
words — *MCP entry*, *snippet*, *marker line*, `state/`. The same fix, in two vocabularies.

A to-fix line on Projects › Agent harnesses that needs something only this tab can show reads **Open
Settings › Agents** and lands here. Full walkthrough: [mcp-user-guide.md](mcp-user-guide.md).

<a id="default-domain-for-mcp-writes"></a>

#### Default domain for writes

In **Connection test**, in both layouts, the **Default domain for writes** fold. When you talk to
Claude Desktop via My Curator and say *"save this to my wiki"* without naming a domain, the agent
needs to know which one to use. Pick a domain, or leave it on **Ask every time** — *"Leave it on
“Ask every time” to make the agent name the domain."*

> Multi-domain users: **Ask every time** is the safer default — a mis-aimed compile writes its pages into the wrong wiki, and nothing about that is obvious afterwards. Single-domain users can set the default for smoother conversation flow.

#### The tool map — what your agents used

**Tool activity**, Pro only (Simple's quiet line names it). Where the rest of the tab is about *connecting* your agents, this one is about
what has actually happened since — every tool call any client has made,
one small local log.

**Privacy first, because that is the question a log like this raises before anything else does:**
it is kept on this machine, never synced, never uploaded. Each line records the tool's name, the
domain it touched, whether the call succeeded, and how long it took — **never what you asked,
and never what came back.** See [mcp-user-guide.md](mcp-user-guide.md) for exactly where the
file lives and how it rotates.

The block reads as two groups, **read** and **write**, one tile per tool: its name, a one-line
purpose, and a freshness dot + word on
[the same scale as everywhere else in the app](#the-freshness-dot-one-scale-everywhere) — live,
recent, today, week, dormant — computed from that tool's own last call. A **writes** chip marks
the seven tools that can change something on disk; the other seventeen carry no chip, because a
flag on every tile would say nothing. A tool nobody has called yet gets the dashed *unknown* ring
and reads **"not used since this log began · `<age>`"** — deliberately never *"never"*: the log
itself has a start date (it rotates once it passes 1 MB, keeping one previous file), so a silent
tool might simply predate the log rather than have gone genuinely unused.

Above the tiles, two readings speak to your agent's own discipline rather than to the bridge
itself: **"Last session start: `<age>` ago"** — the last time a client opened with
`get_project_context` or `get_working_state`, i.e. whether a session actually resumed from where
things stood rather than starting cold — and **"Last save: `<age>` ago"** — the last
`save_working_state` call, i.e. whether the most recent session wrote a handoff before it
stopped. Neither line is a verdict; they are the same two questions the
[Curator Continuity skill](mcp-user-guide.md#the-curator-continuity-claude-skill--session-handoff-v3170)
already asks an agent to hold itself to.

If no bridge has ever written to the log, the block says so plainly: *"No calls recorded yet.
The map fills as your agents use the bridge."*

**Busiest tools.** Above the tiles, up to eight tools your agents called most, each a depth bar
scaled to the busiest one — and named as such: a row reads *"8 calls · bar scaled to
get_project_context's 151"*, never "8 of 151 calls", which read as a share of that tool's own
calls. The window is the one the log really covers (since v3.76.0): **"Busiest · last 7 days"**
when the log is older than a week, and **"Busiest · last 5 days"** with the note *"Counted over the
last 5 days — the log begins 20 Sep"* when it is younger — the same words Agent connections uses.
Each tile's *"N uses · 7 days"* follows the same rule (*"· 5 days"*), and the tools nobody called are
*"not called by an agent in the last 5 days"*, never "this week".

**Since v3.90.0** this is **Tool activity**: *"Which of My Curator's 24 tools your agent harnesses
used in the last 7 days. Tests are not counted."* Its reading shows *last time an agent harness started My
Curator* and the five busiest tools, then *"N tools not used this week."*; the closed **All 24 tools**
fold lists every tool with one plain line of what it does and *"N uses · last ‹age›"* or *"not used
this week"*. The older tiles, session readings and *Across projects* described above are gone from
this page (handoffs are on the Projects page).

##### "Test all 24 tools" — lighting the map yourself

A fresh install's map is twenty-four dashed rings, and there is nothing you can do about that by
looking at it. Waiting for an agent to happen to call `get_backlinks` is not a plan either. So
the block carries a button — **Test all 24 tools** (the number is read from the bridge, so it
moves when the bridge does) — with one line beside it: *"Runs every tool against a throwaway
copy — nothing of yours is touched."*

That sentence is literal. The run builds a tiny fake knowledge base in your machine's temporary
folder — a handful of pages, one deliberately broken link, one orphan, one summary with its
source file, one project — starts the bridge pointed at **that**, calls all twenty-four tools
against it once, and deletes the whole thing when it finishes. Your own domains folder is neither
read nor written. It costs nothing: every tool is driven on a path that makes no AI call, so
there is no spend and no key is needed.

It takes a second or two. The outcome appears under the button and stays there — never folded
away — as a plain reading: **"24 of 24 answered · 0 refused · 0.4 s"**. If a tool refuses, it is
named with its reason; a refusal is usually a fact about your install rather than a fault, and
the common one is the duplicate-page scan declining to price itself when no AI provider is
connected. If a tool does not answer at all, it is named too, because *"23 of 24"* on its own is
not something you can act on.

Afterwards every tile carries a real reading — and each one is marked **`self-test`** before its
age, like *"self-test · 2 min"*, so a tile the button lit is never mistaken for one your agents
lit. The two readings above the tiles, *Last session start* and *Last save*, deliberately **do
not move**: a self-test is not a session start and it did not write anybody's handoff, and those
two lines are the only place in the app that answers "did my agent resume, and did it save". A
button on a settings screen must not be able to make them say yes.

Run it whenever you want to know the bridge works end to end — after connecting a client, after
moving your knowledge folder, or after an update. Once real agent traffic arrives, those tiles
lose the `self-test` mark on their own, because the mark describes the most recent call.

### Trash

*What you deleted, until you restore it or delete it forever.* Deleting a domain, a project or an
agent's notes has not erased anything since v3.73.0 — the folder is moved to The Curator's trash.
**Settings › Trash** is where you get it back. The tab shows a count when something is in it.

**Trash is the same in Simple and Pro.** Every row, **Restore**, **Delete forever** with its typed
confirmation, and every outcome are in both. Pro adds only each item's folder (where it goes back
to) and where the trash itself is kept; the quiet line in Simple says so: *"More in Pro: the folder
each item goes back to, and where the trash is kept."*

![Settings → Trash on the demo workspace. Down the left, the icon rail — Chat, Domains and Context, with the theme toggle, Sync (a badge reading 15) and Settings at the foot. The main column reads CONFIGURATION over Trash. Under 'In the trash' — 'Deleted domains, projects and handoffs wait here until you restore them or delete them forever. Nothing is emptied automatically.' — three rows, newest first, each with a Restore button and a trash icon: a handoff test-run in early-computing / exhibit-site, deleted 20 hr ago, from domains/early-computing/state/exhibit-site/test-run/, 1 saved copy; a project prototype-2025 in early-computing, deleted 2 days ago, standing brief · 0 handoffs; and a domain old-drafts (Old Drafts), deleted 3 days ago, 1 page. A closing line says the trash is on this computer only and never synced, and that a restore puts the folder back where it was; the trash folder's path is printed beneath.](images/curator-settings-trash.png)

*One of each kind — a work-stream's notes, a project and a domain — on the demo workspace. This picture predates v4.6.0: it still shows the sidebar, and says "handoff" where the rows now say "notes".*

The section lists everything in the trash, newest first. Each row says:

- **what it is** — a *domain*, a *project* (and which domain it was in) or *notes* (an agent's notes
  under one name, and which domain and project they belong to);
- **when it was deleted** — how long ago, and the exact time in UTC;
- **what it held** — pages, conversations, raw sources and projects for a domain; the standing
  brief and notes for a project; the saved copies for notes — and its size on disk;
- **where it goes back to** *(Pro)* — the folder, for example `from domains/research/state/website/`.
  Simple names the place by its owner in the row's title instead.

**Restore** puts it back where it came from, in one press. It never overwrites and never merges:

| What you see on the row | Why | What you can do |
|---|---|---|
| **Restore** | The place it came from is free | Press it. The line above the list says where it went (*"Restored the notes “main”."*, and where to find them) |
| **Restore as `<name>-restored`** | Something with that name exists there now — you made a new one after the delete. The row says so: *"Notes saved as "main" are there now."*, *"A project named "website" …"* | Press it to bring this one back under the new name, beside the other. Nothing of the existing one is touched |
| No Restore button, and a line saying the domain is gone | A project or notes whose domain was deleted too | Restore the **domain** first; its row is in the same list. Then this one |
| …saying the project is gone | Notes whose project was deleted | Restore the **project** first |
| …saying where it came from cannot be read | Notes or a project deleted before v3.76.0 whose folder name can be read more than one way (a domain or notes name that itself contains `--`) | Move it back by hand — see below |

A domain restored under a new name is renamed properly — its conversations and page headers
follow the new folder name, and its display name gains *(restored)* so you can tell the two apart.
Restore is refused while something is writing to that domain (an ingest, a compile, an MCP write);
wait for it to finish.

After a restore, the domain is back in **Domains** and a project or its notes are back in **Projects**
the next time you open them.

**The trash is on this computer only, and it never syncs.** It lives outside your domains folder on
purpose, so GitHub Sync never sees it. A restored folder is back *inside* the domains folder, so
with Personal Sync on, your next Sync carries it to GitHub and your other computers like any other
change.

**Delete forever** — the trash icon on a row — is the one thing in The Curator that erases data for
good. A card opens saying how many files and how much it frees, and that it cannot be undone (it
does not go to the Mac's Trash, and Sync never had a copy). Type the item's name exactly;
**Delete forever** stays disabled until it matches. There is no "empty the whole trash" button, on
purpose: the trash exists because one click once removed a whole domain. To clear everything at
once, delete the folders in Finder.

**Restoring by hand (the fallback).** The trash is a hidden folder, `.curator-trash`, in your
Curator data folder — with Pro on, its full path is at the foot of the tab. In Finder press **⇧⌘.** to show
hidden folders, or use **Go → Go to Folder…**. Each entry is a folder named after what it was, with
`--<date and time>` on the end:

| Entry | Move it back into | Rename it to |
|---|---|---|
| `domains/<folder name>--<time>/` | your domains folder | the folder name |
| `projects/<domain>--<project>--<time>/` | `domains/<domain>/state/` | the project name |
| `scopes/<domain>--<project>--<name>--<time>/` (notes) | `domains/<domain>/state/` (when the project is the domain's own) or `domains/<domain>/state/<project>/` | the name the notes were saved under |

A small `<entry>.origin.json` file beside a folder records where it came from; you can delete it
along with the folder.

## 16b. Choosing your AI model

> **Where this is on screen (v4.6.0).** Everything below lives on **Settings › AI model & keys**.
> The picker, its typical-article price and **Use it** are there in Simple; the per-million rates,
> the model rows, **All models**, **Model lists** and **Test on my wiki** are its Pro layout
> ([§16 → AI model & keys](#ai-model--keys--your-keys-your-model-what-it-costs)).

For most of its life The Curator ran exactly **two** models — one per provider, both the cheapest tier. That kept ingesting a large library affordable, and it is still what you get if you never touch anything. But it also meant that if you wanted more capability out of a big wiki, and were willing to pay for it on your own key, there was no way to ask.

Now there is. A list of **hand-measured models** is on offer across all three providers, and it grows as more are measured — the live list is the one in Settings, so this guide doesn't print a running total. Every model on it was measured by hand against The Curator's real ingest prompt before being offered, and **every one of them can build your wiki**. On top of that hand-measured list, an OpenRouter key can fetch a much larger **chat-only** list from OpenRouter's own catalogue; the third provider plays by slightly different rules — see [OpenRouter](#openrouter--one-key-two-lanes-and-a-model-list-you-refresh) below.

> **The defaults are `gemini-3.5-flash-lite` and `claude-haiku-4-5`.** The default moves only when it is retired. On 7 Nov 2026 Google stopped serving `gemini-2.5-flash-lite` and `gemini-2.5-flash` to new API keys (both answer "no longer available to new users"), so on a new key the old 2.5 default was silently answered by Flash Lite 3.1, at 3.1's price, while the app still named 2.5. The Gemini default is now Flash Lite 3.5. **What existing users see:** if you had picked a 2.5 model, your pick moves to Flash Lite 3.5 and a one-time note says so and gives both prices (Flash Lite 2.5 → 3.5: $0.10 / $0.40 → $0.30 / $2.50; Flash 2.5 → Flash Lite 3.5: the same $0.30 / $2.50). If you never picked a model and have a Gemini key, you see one note saying the default changed, with both prices. Nothing moves silently. (On Anthropic the default is not the cheapest model that can build: `claude-haiku-5-5` is.)
>
> **With an Anthropic key, the model card recommends Haiku 5.5 for ingest**, with its reason in one line and a Use it button. It is a recommendation from one measurement (below), not a hidden choice: every model stays in the list.
>
> **The one exception: a retired Anthropic model.** On 8 October 2026 The Curator started offering only the current Anthropic generation and the one before it — Haiku 5.5 and 4.5, Sonnet 5.5 and 5, Opus 5.5 and 5. If the model building your wiki, or the one your chat remembered, was an older one (Sonnet 4.6 or 4.5, Opus 4.8 or 4.5), it was moved **forward** to the same family's newest model — Sonnet 5.5 or Opus 5.5 — never down to the default, and a note at the top of the app says what changed until you dismiss it.

### AI jobs and the one model *(v3.67.0)*

**Settings › AI model & keys › Your AI model** is the one model every AI job in the
app runs on: Ingest, Compile, Wiki Health, Shared Brain and Suggest a reading plan. Its **Used by**
table (Pro) lists each of those jobs, where you start it, and when its cost is shown. Chat stays separate
— you pick any connected model per message, in the composer, as described above. The badge
**measured for the build lane** means The Curator measured this model by hand against its real
ingest prompt; the other jobs are the same kind of structured-output task and inherit that
measurement rather than being measured again separately.

**Under every AI action, one line says which model will run it, roughly how many tokens it takes
and what it should cost**, with a **Change model** link to Settings › AI model & keys › Your AI model — for
example *"Runs on Flash Lite 2.5 · ≈6k tokens · ≈$0.0011 · Change model"*. After the run, a second
line says what actually ran and what it cost — *"Ran on Flash Lite 2.5 · 5,812 in / 640 out ·
$0.0008"*. A model with no published price still runs; the line says *"price not published"*
instead of a dollar figure. **With no provider key saved, every AI action stays visible but
disabled**, and its line links to AI model & keys instead of showing a cost.

This applies wherever an AI action appears: Wiki health's three ✨ Quick-maintenance actions
(each still shows its own estimate before it runs and what it actually cost after), System
check's **Verify AI connection**, Chat's **Save to wiki**, Ingest's single-file and batch
estimates, and the What they read tab's **✨ Suggest with AI** reading plan.

### The principle: two jobs, not one setting with two halves

Almost every question people have about this screen dissolves once you see that the app asks a model to do **two completely different jobs**, and that the stakes are wildly lopsided between them.

```mermaid
flowchart TD
    Q{What is the model<br/>being asked to do?}

    Q -->|Build the wiki| B[THE BUILD JOB<br/>Ingest · Wiki Health · Compile]
    Q -->|Answer a question| C[THE CHAT JOB<br/>one question, one answer]

    B --> B1[ONE model, app-wide<br/>set in Settings]
    B1 --> B2[Must be a MEASURED model<br/>the app refuses the rest]
    B2 --> B3[At risk: your wiki.<br/>Bad pages are written<br/>permanently, across a document<br/>you will not re-read —<br/>and already paid for]

    C --> C1[Any model your key reaches<br/>picked in the composer]
    C1 --> C2[No measurement required]
    C2 --> C3[At risk: one answer,<br/>on screen, that you can<br/>simply ask again]
```

That asymmetry is the whole design. A bad chat answer is prose you can see and re-ask. A bad ingest writes wrong pages into the thing this app exists to protect.

| | **The build job** | **The chat job** |
|---|---|---|
| **What it covers** | Ingest, Wiki Health AI scans, Save to wiki | The chat messages you send |
| **Where you choose** | **Settings** — one list, one choice | The **model picker in the chat composer** |
| **How many models** | Exactly **one**, app-wide | One per message, changeable mid-conversation |
| **What is eligible** | Only models measured against the real ingest prompt | Anything your saved key reaches |
| **How long it lasts** | Durable — saved on this machine, survives restarts | Sticky in this browser until you change it |
| **If it goes wrong** | Pages written wrong, permanently | One answer, re-askable |

**The build job is one setting, not three — deliberately.** You cannot give ingest one model and Health another. Health scans read the same wiki ingest wrote, in the same shapes, and ask the same kind of judgement of it. Splitting them would double the decisions and the prices you have to reason about, and let your wiki be built and maintained by two models that disagree about it. It is also not a convention that could quietly drift: the parts of the app that build your wiki are written so a per-feature model override is not merely unused — it cannot be expressed, because there is no argument to carry it.

**And the two jobs cannot leak into each other.** Picking an expensive model for one hard chat question must not quietly change what your next ingest costs, and it doesn't: the composer choice is attached to a single chat request and stored in your browser. It never touches the server-side build choice.

**The build lane is one setting, not three — and that is deliberate.** You cannot give ingest one model and Health another, because there is nothing sensible to gain from it and a great deal to lose. Health scans read the same wiki that ingest wrote, in the same shapes, and ask the same kind of judgement of it — the work of noticing that two pages describe one thing is the same work as deciding they were two things in the first place. Splitting them would double the number of decisions you have to make, double the number of prices you have to reason about, and let your wiki be built and maintained by two models that disagree about it. So there is one choice, it is the one you already made when you picked a provider's model, and it covers the whole build lane.

It is also not a convention that could quietly drift. The parts of the app that build your wiki are written so that a per-model override there is not merely unused — it cannot be expressed at all, because there is no argument to pass it through. Health cannot end up on a different model from ingest unless someone first adds parameters that do not exist there today.

The split between the two lanes is about money and reversibility. Ingest is by far the biggest consumer of tokens — a batch of PDFs on Opus is a genuinely different bill from the same batch on Flash Lite. Chat is cheap and reversible: one question, one answer, and you can ask it again on another model to compare. So trying an expensive model on a single chat must not quietly change what your next ingest costs, and it doesn't — the composer choice never touches the Settings choice.

Which gives the two answers people most often want:

- **"If I pick Sonnet 5 in chat, does my next ingest cost more?"** No. Nothing you do in the composer reaches ingest, Health or Compile. The composer choice is attached to one chat request and stored in your browser; it changes nothing on the server.
- **"I chose a model under Anthropic once, but Gemini is building — what runs my ingest?"** Gemini's. **This used to be invisible, and now it is not.** Older versions kept a separate choice under each provider, so a choice made under a provider that wasn't active sat there governing nothing and saying nothing. Choosing a model is now **one act**: picking a model from the single list sets the provider and the model together, so a choice cannot land inert. Any leftover choice from the old per-provider arrangement is still on disk, and Settings now names it explicitly — it tells you which model you also chose, under which provider, that it governs nothing while your current model is building, and that picking it from the list would switch you over and put it in charge.

Two more consequences worth knowing:

- The composer choice is **sticky per browser, not per conversation.** Pick Opus in the composer and every later chat message from that browser uses Opus, across conversations and across restarts, until you pick something else. There is no "back to default" row in the composer menu — to go back, pick the default model (the cheapest one, at the top of its provider group) explicitly.
- The composer choice **overrides** the Settings choice for chat. If Settings says Sonnet 5 and the composer says Haiku 4.5, chat runs Haiku 4.5.

### Why a sticky chat choice is safe — every answer names the model that produced it

Stickiness is a real decision, not an oversight, and it cuts both ways. In its favour: picking a model for a hard question is a considered act, and silently resetting it after one message would throw that away and make you re-pick every time. Against it: a forgotten selection quietly spends more than you meant to. The cost of forgetting is **cents per message** rather than the dollars an ingest can run to, so the balance lands on respecting the choice.

But that balance only holds because of the safeguard beside it: **each answer records and displays the model that actually produced it**, so a forgotten selection cannot hide. The label is not a repeat of what you picked — it is read back from the provider's own billing information for that call, which means it survives the cases where the two differ:

- If the model you asked for is unavailable — its provider has no key saved, or it isn't one of the models on offer — the request is **not refused**. It quietly falls back to that provider's default and still answers you, and the answer says so, naming both what ran and that it differs from what you asked.
- Older messages, written before this existed, carry no recorded model. They show the provider's name and nothing more. They are **never** relabelled with whatever is currently in the dropdown — a label that guessed would be worse than no label, because you would have no way to tell a guess from a fact.

The practical upshot: you never have to remember what the dropdown says. Scroll up and the thread tells you what answered each question.

### What that small dollar figure next to the model name means

Beside the model name on each answer, you'll often see a small cost figure too — hover it and you get the exact token counts (input, output, and cached, if there were any) that produced it.

**It shows only when it can be stated as fact, and shows nothing otherwise.** If anything needed to work it out is missing — your provider didn't report usage for that call, the model isn't one this app has a published price for, or you're looking at a message from before this existed — you see no figure at all. Not "$0.00", not a dash, not an estimate. A wrong number about money is worse than an absent one, and this app has shown a real cost as `$0.00` before by accident; it isn't going to invent one on purpose.

**Why one model can cost so much more than another for the same question:** mostly the per-token price, which really is dramatically different across the models on offer — see [Cost, honestly](#cost-honestly) below for the full picture. Two real measurements from the same conversation make it concrete: the cheapest Gemini model answered for about $0.0001 (494 input / 98 output tokens); Opus 5 answered the same question for about $0.01 (998 input / 247 output tokens) — roughly **126 times more**. Opus also wrote a longer answer here, but token-for-token the price difference alone would still have made it dozens of times more expensive.

**Since v3.72.0, the figure is what the answer actually cost, not today's rate — for any answer given from that release on.** Each answer's price is recorded and fixed the moment it is written: hover it and the disclosure reads *"Priced when answered 3 days ago: $0.10 in / $0.40 out per 1M tokens"*, and that stays true no matter how the catalogue's prices move afterward. A couple of the Gemini models on offer run a temporary discount with a stated end date ([The two promotional prices](#the-two-promotional-prices)); reopen a v3.72.0-or-later answer from one of them after the discount ends and it still shows what it actually cost at the time, not the higher standing price.

**Older answers — written before an answer's price was recorded — still show today's rate, and say so.** The figure there carries a visible *"at today's price"* qualifier, because that is the only rate The Curator can still tell you: nothing rewrites the message to invent a price it never recorded, and nothing pretends today's rate is what you were actually billed. A free model's answer always just reads **free** — recorded or not, there is no rate to disclose.

### Picking, pinning, and following the default

Settings opens with a plain statement of **which model is building your wiki right now** — its provider, its model, who measured it, and, crucially, **why it is the one running**. That last part is the question the old per-provider arrangement could never answer. There are four possible reasons, and they are genuinely different situations:

| Why this model is running | What it means | What to do |
|---|---|---|
| **You chose it** | You picked this model and it is in charge. App updates will not move you off it. | Nothing. |
| **It is the app default** | You have picked nothing, so the app is running its own pinned default — the cheapest model on the active provider. A future release can move you onto a newer one. | Nothing, unless you want to take control. |
| **An environment variable is overriding everything** | A developer escape hatch (`LLM_MODEL`) is set on this machine and outranks anything clicked in Settings, by design. | If you didn't mean to, unset it and restart. |
| **You chose a model, and the engine is not using it** | Your choice could not be honoured — the model was withdrawn, pulled after a bad measurement, or is one the app refuses for building. The app fell back rather than failing. | Pick again from the list. The worst case of a refusal is that you spend *less* than you asked for, never more. |

Below that statement is **one list, not one list per provider** — every model you can build with, across every provider whose key you have saved, with the provider shown as a chip on each row. Picking a row does both halves at once: it sets the model **and** makes that provider active. That is the whole reason the list is now cross-provider — a choice cannot land somewhere it doesn't govern.

**Picking today's default counts as choosing it.** If you pick the model the app was already running by default, you are no longer following the default; you have chosen that exact model and it will stay that model. To go back to following, use the button that clears your choice — it appears only when there is something to clear.

If a model you pinned is later withdrawn — a provider retires it, or we pull it after a bad measurement — nothing breaks. The app quietly falls back to that provider's default, which is its cheapest model. The worst case of any refusal is that you spend *less* than you asked for, never more.

### Why you can't change the model during an ingest

While anything is writing to your wiki, the **Use this** buttons grey out, and the server refuses the change even if you get a click in. That refusal is correct, for three separate reasons:

1. **A half-and-half document.** The model is looked up fresh on every AI call, and a multi-phase ingest makes twenty or more calls over several minutes. A change mid-run would plan the document's structure on one model and write its pages on another.
2. **A wasted cache.** On Anthropic, The Curator reuses a cached block of shared instructions across the calls of one ingest — a saving of roughly 50–70% on those calls. A different model is a different cache, so every cached read becomes a full-price write. The saving inverts into a surcharge.
3. **Wrong arithmetic.** Cost is priced per model. Changing model mid-batch makes the spend figure — and any budget cap you set — wrong.

Wait for the run to finish. The chat composer's dropdown is unaffected and stays usable throughout — it only remembers a preference in your browser and attaches it to your next chat message; it changes nothing on the server, so there is nothing that could land mid-run.

### The honest limits — what we have measured, and what we have not

This is the part most model pickers leave out, and it is the part that should decide how much weight you put on anything else on the screen.

| | Roughly how many | What that means |
|---|---|---|
| **Models we have hand-measured** | **19** — 7 Gemini, 7 Anthropic, 5 OpenRouter routes | Run against the app's real ingest prompt, repeatedly. Everything on their row is an observation. |
| **Models reachable through an OpenRouter key** | **~200**, and the number moves daily | Their price and published capabilities come from OpenRouter. **Nothing about how well they do our job has been tested.** |
| **Models you can measure yourself** | Any OpenRouter model, on your own wiki | Your evidence, kept as a separate claim from ours. |

So the great majority of what you can pick in chat is **unmeasured — which means unmeasured, not bad.** Nobody has tested two hundred models against a specific application's prompt, and pretending otherwise would be the dishonest option.

**There is deliberately no "best" or "most capable" sort. This is a finding, not a missing feature.**

The obvious idea is to rank the catalogue by something — price, size, recency, vendor reputation — and let you sort by quality. It was tried, and the available proxies were measured to *lie*:

- One model passed **every** structural check, was genuinely **fast**, and returned **zero usable outputs in nine runs**.
- Another model failed **nine times out of nine** while its own **free sibling** — same base model, different routing — passed eight of nine. Model identity did not determine reliability; **routing** did.
- Price, parameter size, release date and vendor each pointed the *wrong way* on this evidence.

Ranking the rest by any of those would be a confident-looking guess wearing the costume of a measurement, on a screen where you are deciding how to spend your own money. So the sorts offered are ones that are simply **true** — cheapest, dearest, newest, largest context window — and a model missing the value a sort needs is **not invented one**: it keeps its place at the end, and the count tells you how many are unranked.

### Why these models — the selection criteria

Every model on the list was **probed live against The Curator's real ingest prompt, on real prose** — not against a toy *"return this JSON"* test. That matters more than it sounds: several of the defects below only appear under a realistic prompt and would have passed a simple probe green. Prices were read off the providers' **live pricing pages**, never a cached copy, because a cached table once carried a scheduled price change that had already been cancelled.

Five things were measured, and each row in the list shows what came back:

| Criterion | What it means for you |
|---|---|
| **Price** | US dollars per million tokens, in and out, **as billed today**. This is the number on the row. |
| **Maximum output tokens** | The hard ceiling on how much the model can write in one call. A bigger ceiling means a long document is less likely to be cut off mid-write. Anthropic ranges from 64,000 to 128,000 depending on the model; every Gemini model on offer is 65,536. |
| **Thinking tokens** | Some models reason before answering. **Those tokens are billed as output, and they come out of the same budget as the answer** — so a thinking model both costs more than the visible answer suggests and has less room left for the answer itself. Rows that do this are marked **thinks**. In *chat* on OpenRouter you can now watch that reasoning happen ([§9](#watching-the-answer-arrive--streaming-and-the-thinking-region)); everywhere else — ingest, Health, Compile, and chat on Anthropic or Gemini — it stays invisible. Being able to see it does not make it cheaper. |
| **JSON reliability** | Ingest asks the model for structured data. Some return clean data; some wrap it in formatting that has to be repaired first (harmless — the repair is routine); one returns data that *cannot* be repaired some of the time. |
| **Outline coverage** | How many wiki pages the model plans from the same source document. More pages means a finer-grained, better-connected wiki. This is the axis where the price and the result diverge most sharply. |

Two rules keep the list honest, and they're worth stating plainly:

- **A model is not offered for a feature it has never been measured against.** Two real, documented, priced Anthropic models are deliberately *absent* because nobody has run them against the actual ingest prompt. Guessing would mean guessing about your bill.
- **No working model is hidden.** If a model measured badly, it is shown **with the reason on screen** rather than quietly removed. Deciding for you what you may spend your own API key on isn't our call; telling you what we measured is.

### What a model row tells you

The labelling was overhauled to stop a long list reading as a wall of warnings. **The measurement vocabulary in particular collapsed from several competing labels into one chip with three values** — because on a fetched catalogue of roughly two hundred models, "we have not measured this" was true of nearly every row, and a warning that appears on almost everything stops being read at all.

**The measurement chip — one chip, three states, and it is not a quality score:**

| Chip state | What it claims | What it does **not** claim |
|---|---|---|
| **Measured by The Curator** | We ran this model against the real ingest prompt ourselves. | — |
| **Measured on your wiki** | *You* ran it, on your own pages, and it came back clean. Deliberately kept as a separate claim from ours. | That we endorse it. Your evidence and our evidence are different things and stay apart. |
| **Not measured** | Nobody has run it here. | **That it is bad.** Unmeasured is unmeasured. Most of the catalogue sits here simply because nobody has tested two hundred models. |

**Other things a row can carry:**

| Marker | Meaning |
|---|---|
| **provider chip** | Which provider the row belongs to — needed now that the build list is one cross-provider list. |
| **builds** | This model **can** build your wiki. In the *All models* table it is a chip under the name and a coloured rule down the left edge of the row, so you can see the lane without reading across to the last column — which, in a narrow window, scrolls out of view. It says nothing about price: a free model and a $25 one in the same lane look identical. |
| **building now** | The one model that **is** building your wiki. Same colour, stronger: a thicker rule, a tinted row, and the word changes. There is exactly one of these. |
| **in use** | This is what is actually running right now. |
| **your choice** | You picked this one, so an update won't move you off it. |
| **cheapest** | The least expensive model available. A reference point for the rows near it. |
| **out-performed** | Another model at **exactly the same price** measured better on every axis tested. Pick the sibling named instead — you pay the same either way. |
| **failed on your wiki** | You tested it yourself and it did not come back clean. Kept on purpose, so you don't spend the same time re-testing it next month. |
| **price** | Per million tokens in and out, as billed today — or **free**, where a model genuinely costs nothing. A promotional price that is due to rise says so. |

Below the markers, each row carries **one plain line** rather than a paragraph — at most three clauses, in a fixed order: **the reason for any warning first**, then roughly how many wiki pages the model plans from one source, then how fast it answered when measured. A clause whose measurement is missing is simply left out; it is never printed as a zero. The full measured note is still there in its entirety, one click away on the row — **except the warning reason, which never hides behind that click**, because a warning behind a click is not a warning.

> **Two labels were removed, and one rule behind them was not.** The old **caution** badge is gone — its reason now leads the plain line instead, where you actually read it. The old **chat only — not for ingest** badge is gone too, because it was true of nearly every row in a fetched catalogue and had become noise. **The rule it described is fully intact and is enforced on the server**, not merely displayed: a model that isn't fit for building still cannot become your build model, whatever any list looks like.

**What "measured" is actually nine calls of.** Every "Measured by The Curator" chip comes from the same nine runs of the real ingest prompt against a fixed set of real pages — never a synthetic benchmark — and a model measured for one job (say, ingest) carries that reading into the others (Wiki Health, Compile) rather than a second run, because they are the same task class: read a document, plan structure, write pages. **It is a screen, not a guarantee** — nine runs describe what a model tends to do, not what your next call will do.

**Settings and the chat composer deliberately show different amounts.** Settings is a screen you open to manage models and can afford a fuller row; the composer is a menu you open mid-conversation, so it keeps the warning and the speed and drops the rest. Both use the same words for the same facts, computed once in one place so the two cannot drift apart. That is intentional, not a discrepancy to fix.

![The build-lane model list in Settings › AI model & keys (Pro), opened from 'Change… every model that can build your wiki', on an install with a Gemini and an Anthropic key ('13 measured for the build lane'). Each row has an expand arrow, a display name, the model id in monospace, a provider chip and a 'measured by The Curator' chip, a line with any warning and the pages it plans per source, the price per 1M tokens with the dates the price was checked and the model measured, and a Use this button. The first row, Flash Lite 2.5 (gemini-2.5-flash-lite), is tinted green, marked 'in use' and 'Building your wiki', $0.10 in · $0.40 out, 18-20 pages. Below it Flash Lite 3.1, Flash 2.5, Flash 3.7 and Flash 3.6 (the last two noting the promotional price rises on 1 Jan 2027), Flash 3.5, then Anthropic's Haiku 4.5, Sonnet 5, Sonnet 4.6, Sonnet 4.5, Opus 5, Opus 4.8 and Opus 4.5 (with an 'out-performed' badge); rows with a caveat lead with a small warning triangle.](images/curator-model-picker.png)

*Part of the build list, on an install with a Gemini and an Anthropic key. Each row's warning leads the plain line rather than hiding behind the expand arrow, and the price is always stated with the date it was checked. The Chat section below the list is the other half of the two-lane split described above. Shown on the synthetic demo workspace; `node scripts/screenshots.mjs` regenerates it.*

### Rows are short by default now, and the note is one click away

Each model used to print its full measured note — several sentences — directly in the list. Once OpenRouter's live catalogue landed, nearly every fetched model carries a flag (none of them has been measured against ingest yet), so the list became a wall of paragraphs. Nothing was shortened or deleted: the note is unchanged and still shown in full, just no longer inline.

A collapsed row now shows only what a choice needs — the model, its id, the price billed today, any promotional-rise notice, its badges, and a short derived line (the reason for a warning, then how fast it answered when measured, when either is known). Click the row to open it and read the full note plus any other measured detail. The **warning reason never hides behind that click** — if a row is flagged, the reason is on the collapsed row itself.

**Settings and the chat composer deliberately show different amounts.** Settings is a screen you open to manage models and can afford a fuller row; the composer is a menu you open mid-conversation to switch one, so it drops the extra detail and keeps just the warning and the speed. Both use the same words for the same badges and the same underlying measurements — they just show different amounts of them. This is intentional, not a discrepancy to fix.

**Finding a model in a long list.** There is **one** list — the table under *All models*, across every provider you have connected — and its controls sit above it: search, a sort, a provider filter, and the lane and price facets with live counts. (Until recently each provider also had its own collapsed copy of that list, with its *own* search box and sort. Two searches over the same models is one search too many, and the duplicate is gone.)

- **Search** matches a model's id or name, including the vendor prefix (`moonshotai/…`) — so typing a vendor name works without a separate vendor menu.
- **Sort** offers **cheapest** (default), **dearest**, **newest**, and **largest context window**. There is deliberately no "most capable" sort — we have real capability data for a small fraction of the catalogue, and this week's own measurements showed price, size, recency and vendor each predicting the *opposite* of what actually happened on a real test (a fast, well-priced model that returned nothing usable in 9 of 9 runs; a paid model that failed where its own free sibling passed). Ranking the rest by a proxy would be a confident-looking guess dressed up as a measurement. A model with no published date or context size just isn't ranked by that sort — it keeps its normal place at the end, and the bar tells you how many.
- **Measured** narrows the list to models The Curator itself has actually run against its ingest prompt — not a model you tested yourself on your own wiki, which is a real but different measurement and stays badged separately.

### What the test panel tells you while it runs

The measurement is nine runs, and on the slowest models a single run has taken over six minutes — so what the panel says while nothing appears to be happening matters more than what it says at the end.

- **It names the run that is happening, not the runs that have finished.** It used to read **Run 0 of 9** until the first run settled, which on a slow model meant several minutes of a panel that looked stuck. It now opens on *Run 1 of 9 — waiting for the model*, with **an elapsed clock** and the point at which that call gives up. Nothing is predicted: as soon as one run has actually completed, the clock is replaced by a projection built from it.
- **A run that fails says what the provider said.** A wrong key, a rate limit, a model the router has withdrawn — these used to be one word, *FAILED*. The panel now carries the provider's own message, and a button to pick a model that has already been measured, because a model failing its probe is usually the moment to stop.
- **A run the server gives up on says so, and says what was recorded.** The probe stops itself when a model burns its whole output budget on hidden reasoning several times over, or when the provider rate-limits it. Those are different findings and they are not described the same way: a rate limit is a fact about the queue and **nothing is recorded against the model**, while a budget burn is an observation about the model on your wiki and is kept.
- **Stop still stops it**, unchanged. A cancelled run is never stored — it measured nothing, and writing a stub over a real earlier result would lose evidence you paid for.
- **It says when it has finished.** The panel used to simply vanish when the ninth run landed: nothing announced the end, and the only evidence was a lane cell changing somewhere in a two-hundred-row table. It now ends on a plain sentence — *"Done — no defect found in 9 runs. This model can now build your wiki."*, with the **Use for building** button right there, or *"Done — N of 9 runs failed; it stays chat-only."* with the reason under it — and stays on screen until you close it. The measured detail (counts, planned pages, speed, cost) is unchanged and sits directly above it. A rate-limited run says *"Done — nothing was measured"*, because that is a fact about the queue and not about the model.
- **Nothing you have open closes itself while it runs.** Each progress update repaints the screen, which used to shut every ⓘ explanation and every expanded row you had opened. Whatever you open stays open.

### Why some models are flagged

Two examples, because the principle matters more than the specifics:

**`gemini-3.5-flash-lite` builds your wiki again, and is the Gemini default (7 Nov 2026).** In Aug 2026, 2 of 9 live runs against the real ingest prompt returned structured data that nothing could repair, so it was offered for chat only. On 7 Nov 2026 it completed 12 of 12 real ingests with no such failure. That narrows the finding but does not disprove it, so a rare failed ingest is possible. The model it was compared against then, `gemini-2.5-flash`, is no longer served to new keys.

**`claude-haiku-5-5` carries its price rule on the row.** It is the cheapest Anthropic model, but its rates are five times higher on any call whose prompt is over 100,000 tokens — and the first call of an ingest into a large wiki is exactly that. The row says so unfolded, beside the price, and the app charges and estimates such calls at the higher rate.

**This is a rule, not a label — and it survived the labels being removed.** There was a time when "not for ingest" was a badge and nothing more: you could make such a model your build model anyway, and the app would let you, with the warning sitting on the same screen. That is long fixed, and it is enforced **on the server**. The badge itself has since been retired from the interface — on a fetched catalogue of ~200 models it was true of nearly every row and had become noise — but nothing about the rule changed. A model that is unfit for building still cannot become your build model, whatever the list looks like; if you had already chosen one, the app quietly builds with the default instead. And it stays fully pickable for chat, which was always the point.

### OpenRouter — one key, two lanes, and a model list you refresh

**OpenRouter is an aggregator**, not a vendor: one key, one account, and models from many different companies behind it. That is genuinely useful — it is the cheapest route into this app, and one of the models it reaches is free — and it is why it plays by slightly different rules from the other two.

**How many models that actually means here depends on the lane, and the gap is enormous.** A set of OpenRouter routes has been measured against The Curator's real ingest prompt, and only a measured model may **build your wiki** — either measured by us, or [measured by you against your own wiki](#test-a-model-on-your-own-wiki). For **chat**, the app fetches OpenRouter's own live catalogue on demand and offers everything that survives a set of structural checks. On one measured refresh (28 August 2026) that turned 387 models listed by OpenRouter into **189 added here**, taking the picker from 3 models to 192.

Those figures are a measurement, not a promise, and this guide will not print a standing number: OpenRouter's catalogue moved by **seven records inside five hours** on the day this was written. What is stable is the *method* — see [Refreshing the model list](#refreshing-the-model-list) below — and the split it produces: **OpenRouter tells us what a model costs; only we can measure whether it does our job.**

**Read this first: OpenRouter can now build your wiki — but saving its key does not switch you over to it.**

Ingest, Wiki Health scans and Compile all run on models measured against The Curator's real ingest prompt, and **several OpenRouter routes have been measured that way** (see [The measured models](#the-measured-models-and-which-to-pick) below). Since v3.16.0 you can also [measure one yourself, against your own wiki](#test-a-model-on-your-own-wiki). So:

- OpenRouter is available for **chat**, as before.
- It is now **also** available for ingest, Wiki Health and Compile.
- **Saving an OpenRouter key does not change what builds your wiki** — the same rule as Gemini and Anthropic since v3.45.0. Connecting a provider connects it; choosing a build model is what moves the lane.
- To build with it, pick one of its models under *What builds your wiki*.

**The practical consequence, stated plainly:** if you have a Gemini or Anthropic key that has been building your wiki, and you save an OpenRouter key to try a model in chat, **your next ingest is still built by exactly what built the last one**. Before v3.45.0 it was not — it silently moved to `upstage/solar-pro4`, a different model from a different vendor at a different price. If you *want* OpenRouter to build, choose one of its models deliberately; the model named under *What builds your wiki* is always the truth.

If OpenRouter is your **only** key, you can now run the whole app on it, which was not true before.

#### The measured models, and which to pick

Each was run **nine times** against The Curator's real ingest prompt — the full thing, roughly 341,000 characters assembled from a real wiki, not a toy test — and the same prompt, byte for byte, went to every candidate, so these numbers compare to each other honestly.

The three below are the ones with published numbers in this guide and cover the three reasons you'd pick differently — best all-round, cheapest, and free. More OpenRouter routes have since been measured and admitted the same way — a Kimi route and a GLM route, each with its own measured trade-off written on its row — and several that measured *clean* were still refused, because their price varies by which endpoint serves the request and this app will not quote a number it would be making up. The list in Settings is the live one, and this guide deliberately doesn't print a running count of it.

| Model | What it's for | Measured |
|---|---|---|
| **Solar Pro 4** — `upstage/solar-pro4` | **The default.** Best all-round of the three. | Clean JSON on **9 of 9** runs with no repair needed; plans a median of **23** pages per document. **$0.15 / $0.60** per 1M tokens (billed, 7 Nov 2026). |
| ~~Granite 4.0 H Micro~~ — `ibm-granite/granite-4.0-h-micro` | **Withdrawn.** OpenRouter no longer serves it (0 endpoints, checked 7 Nov 2026). A stored pick moves to Solar Pro 4, which costs more, and the app says so once. | It was clean on **9 of 9** runs but **thin**: a median of **9** pages where Solar plans 23, at **$0.017 / $0.112**. |
| ~~MiniMax M3 (free)~~ — `minimax/minimax-m3:free` | **Withdrawn.** OpenRouter removed the free version (it now 404s with a pointer to the paid `minimax/minimax-m3`). No longer offered for build or listed as free; a stored pick of it falls back to Solar Pro 4 and Settings tells you your pick is not in use. | **8 of 9** runs clean, 1 needed the repair pass, none unusable; median **21** pages. No price at all. (Historical — measured before withdrawal.) |

Two things are worth reading off that table rather than skipping:

- **Fewer planned pages means a less detailed wiki from the same document.** Granite's median of 9 against Solar's 23 was the difference between a thorough wiki and a sketch. If Solar Pro 4 itself ever disappears, GLM 5.3 Flash is the automatic backup: measured on the same prompt, and cheaper, but slow.
- **Solar Pro 4 costs $0.15 / $0.60.** It cost more than Gemini Flash Lite 2.5's $0.10 / $0.40; 2.5 is retired, and the cheapest Gemini model offered now, Flash Lite 3.1, is $0.25 / $1.50. It plans wider coverage (a median of 23 pages per document against 18–20). Its price has now moved twice without the name changing: $0.03 / $0.12, then $0.09 / $0.36, then this.
  > **This figure was wrong here until it was billed.** The table quoted **$0.03 / $0.12** — OpenRouter’s published price for the model — and a cold run’s own `usage.cost` came back at **three times that**, because what bills you is the ENDPOINT that serves the request, not the model’s headline. It is the same finding v3.16.0 recorded when it refused three otherwise-clean models on price honesty, and this guide said "roughly a third the price of Gemini" on the strength of the quoted number. It is not; it is close to level on input. **A price you have not been billed is a quotation, not a measurement.**

**A note on the free one (historical — since withdrawn).** While it was offered, it was genuinely free and genuinely useful, but free models draw on a **shared pool**, so whether one answers is not just about your account. In a ten-minute availability check during measurement (27 Aug 2026), this model answered **8 of 8** attempts while **three of its free siblings answered 0 of 8**, all reporting they were rate-limited upstream — same account, same moment. There is currently no hand-listed free model for building the wiki; free `:free` models from OpenRouter's own catalogue still appear in the **chat** model list after a catalogue sync. Combined with a large ingest being **40+ separate calls**, treat free as a real option when one is offered, not a guaranteed one.

#### What each model did on real sources (7 Nov 2026)

Three real sources on an empty domain, one run per cell, the same check on each. "Facts" are specific details picked by hand from the source (a name, a number, a version) that a reader would want kept. This is what happened, not a recommendation: pick by what your sources need and what you want to pay.

| Model | Pages, long PDF | Facts kept: long PDF · short note · text file | Cost: long PDF · short note · text file | In plain words |
|---|---|---|---|---|
| **Gemini 2.5 Flash Lite** (retired 7 Nov 2026) | 39 | 5/12 · 4/12 · 6/11 | $0.008 · $0.0009 · $0.006 | The cheapest. Many pages, about half the facts, and the most links to pages that do not exist (43 on the PDF). |
| **Gemini 3.1 Flash Lite** | 13 | 1/12 · 2/12 · 5/11 | $0.018 · $0.0025 · $0.012 | Fewest pages and fewest facts, at about the same cost as Haiku 5.5 on these. |
| **Claude Haiku 5.5** | 19 | 11/12 · 7/12 · 10/11 | $0.018 · $0.003 · $0.014 | Kept most of the facts. On a very large wiki it costs more: above 100,000 tokens in one call its price is five times higher. |
| **Claude Sonnet 5.5** | not run | – · 11/12 · – | – · $0.061 · – | The most thorough on the one source it read, at about twenty times Haiku 5.5. |

One 12,946-byte file on a 3,400-page domain cost $0.009, $0.022, $0.071 and $0.31 in the same order. **How far to trust it:** repeats vary a lot on the same model (3.1 on the short note 0-2 of 12; 2.5 Flash Lite on the PDF 1-7 of 12), so one cell is an indication. 2.5 Flash Lite ran through OpenRouter. Nothing here was measured on Opus, Sonnet 5 or Haiku 4.5 beyond a single run.

#### Facts captured on a large wiki (7 Nov 2026)

Six real sources (a product page, an article PDF, a technical proposal, a journal PDF with numbers, a business plan and a 36 KB lecture) ingested into a copy of a 3,407-page wiki, two runs per source per model. 95 facts were written down from the sources before any model ran. A fact counts only if it appears in text the ingest added. Judge A is Haiku 5.5, blind to which model wrote the text; judge B is a stricter second model (Gemini 3.7 Flash) on one run per source; a plain text match with no model gave the same order.

| Model | Facts captured (judge A) | Strict judge B | Cost per source | Time per source |
|---|---|---|---|---|
| **Claude Haiku 5.5** | 88% | 78% | $0.020 | about 87 s |
| **Gemini 3.5 Flash Lite** (the Gemini default) | 39% | 24% | $0.033 | about 13 s |
| **Gemini 3.1 Flash Lite** | 28% | 16% | $0.026 | about 16 s |

This is why the model card recommends Haiku 5.5 for ingest when you have an Anthropic key. **How far to trust it:** one wiki, six sources, wide run-to-run variance; Haiku 5.5 is a judge here as well as a contestant, though the stricter judge and the plain text match rank the models the same way.

#### Why two standards — and why it is not fussiness

The consequences are not symmetrical.

- **A bad chat answer costs you one answer, and you can see it.** It's prose, on your screen. Ask again on a different model.
- **A bad ingest writes wrong pages into your wiki, permanently, across a document you won't re-read — and you've already paid for it.** Your wiki is the thing this whole app exists to protect.

So the build lane admits only what has been measured, and the chat lane admits what your key unlocks, **labelled as unmeasured**. Two different bets, two different downsides.

#### Can the app just test a model for you? Now, mostly, yes — on your own wiki

The obvious idea — probe the model, and let it in if the probe passes — was rejected in the previous release, and one of the four reasons turned out to be about a **brand-new install** rather than about testing as such. The other three still hold, and they are why testing works the way it does.

- **A model's published capabilities say it *accepts* structured output. They cannot say the output *parses*.** *Still true, and it is why a test has to exist at all.* The Curator's own list is the proof: one Gemini model advertises structured output, honours the request, and in 2 of 9 real runs returned data that neither the parser nor the repair pass could fix. Worse, one OpenRouter model measured during this work clears **every** structural check, is genuinely fast, and returned unusable data in **9 of 9** runs.
- **A test on a fresh install would be a toy test — but that is about the *prompt*, not about testing.** A real ingest prompt is about **341,000 characters**, and only about **3,500** of that is The Curator's own scaffolding. The rest is *your* material: your wiki index, your page list, and your own source document. A brand-new install has none of it. **But if you want to build your wiki with a different model, you already have a wiki** — so your own index *is* the realistic prompt. That is exactly what a test uses, and if a domain is too thin to produce one, the app **refuses to test** rather than measuring something meaningless.
- **One run cannot see a 2-in-9 problem.** *Still true.* At that rate a single test passes a broken model about **78%** of the time. That is why **nine runs is the minimum** to promote one. Fewer runs are measured and reported honestly, with the run count — they simply do not promote anything.
- **And some of what's recorded is comparative.** *Still true, and it is the strictest rule the test obeys.* "A model at the same price measured better on every axis" is a statement about a *relationship*, which no single model's test can produce. So the test reports **facts and never a verdict**: *"9 of 9 clean, median 25 pages, 41 s average, $0.005 spent."* It does not rank models, does not recommend one, and does not write the little description you see on a row.

#### Test a model on your own wiki

If a model is offered for chat but not for building, you can measure it yourself and — if it comes back clean — use it for ingest, Wiki Health and Compile.

**What happens, in order**

1. **A free estimate first.** No AI call, no cost: the app builds the real prompt from your own wiki and tells you what a test would take. If you don't name a domain it uses the one with the **biggest index**, because a bigger wiki makes a more realistic prompt.
2. **The confirmation leads with *time*, not money.** That is deliberate, and it is the number that will surprise you. Measured across real candidates, one call took anywhere from **38 seconds to over 8 minutes**, so the estimate quotes roughly **6 minutes to an hour** for nine runs, and real runs landed across that whole span — a few minutes on the fastest candidates, three quarters of an hour on the slowest. The money stayed under a dollar either way. Money is not the binding constraint here; your afternoon is.
3. **Nine runs of your real ingest prompt.** The same prompt, byte for byte, every time — so the runs are comparable to each other — sent the same way a real ingest sends it.
4. **You can stop at any time.** Closing the panel cancels the run. A cancelled test is **not saved**, so it can never overwrite a real earlier result with a stub, and it is never recorded as the model's fault.

**How to read the result — this is the part worth understanding**

- **"Repaired" is not a failure.** Some models wrap their answer in a code block; The Curator unwraps it and carries on. `claude-haiku-4-5` — the app's own Anthropic default — does this on **3 out of 3** runs, so every Anthropic ingest already depends on that repair step. A model is only rejected for output that **couldn't be repaired**, or output that repaired fine and still wasn't usable.
- **You will never see the word "verified", and that is on purpose.** Nine clean runs are consistent with a failure rate as high as about **1 in 3** (12 runs, about 1 in 4). So the app tells you what it *observed* and how many runs it observed it over, and leaves the inference to you. A clean result reads as *no problem found*, never *passed*.
- **A rate-limited run counts as neither.** It is recorded as *not measured* — not a defect and not a pass. Free models especially draw on a shared pool, so a "no" from the queue is not a fact about the model.
- **Slowness is shown, never used to reject.** A model having a bad hour must not disqualify it forever — but a model that genuinely takes minutes per call is something you should see **before** you pin it, because an ingest is 40-plus calls. One model tested clean and took **over 8 minutes for a single call** — roughly ten times the fastest — while another answered in under a minute and was broken in **9 of 9** runs. Speed and correctness are separate things and are reported separately.
- **The cost shown is a floor.** Testing sends the *same* prompt nine times, which can pick up a discount a real ingest — new document each time, growing index — will not.

**What a passing result actually gives you.** The model becomes usable for ingest, Wiki Health and Compile **on your machine, on your evidence** — and it is badged as *you measured this*, not as *we measured this*. Those are different claims and the app keeps them apart deliberately. Two consequences follow:

- **A result is tied to a wiki, a document and a date**, and all three are shown. A model reached through an aggregator can be routed differently next month, so a measurement is a statement about a moment.
- **If the model later disappears from your model list, the promotion lapses** — but the result is **kept** and shown as no longer applicable. You paid real time for that evidence; it isn't thrown away because a refresh came back short.

**What it cannot do.** It cannot overturn a finding of ours. If The Curator has already measured a model and found it wanting, nine clean runs on your wiki do not promote it — you have sampled the good 78%, not disproved the bad 22%. And a failing result is **saved too**, on purpose: knowing a model failed 9 of 9 is worth keeping, so you don't spend the same 40 minutes again next month.

#### What's checked automatically, and what a human measures

Not everything needs a human. Some things the provider publishes, and the app reads them straight from the source:

| From OpenRouter itself | Measured here, by hand |
|---|---|
| Price, in and out | Whether the ingest output actually parses |
| Maximum output tokens | Which lane the model belongs in |
| Context window | The written reason you see on the row |
| Whether the model spends hidden reasoning tokens | |

Which makes the honest version of the rule: **the provider tells us what it costs; we measure whether it can do our job.** (The prices are not taken on faith either — the aggregator's published prices were checked against this project's own independently verified figures and matched on every model compared.)

#### What is refused automatically, before anyone measures anything

Some models are ruled out structurally, because of something the app *can't* do rather than a preference:

- **Models with no structured-output mode at all.** Ingest needs it.
- **"Auto" router models whose price is unknown until after the call.** Every price in this app is shown to you **before** you choose. A model that can't be priced in advance can't be shown honestly, so it isn't shown.
- **Moving aliases** that quietly resolve to whatever the vendor considers newest. Pin one and what you picked can change underneath you.
- **Models that can't write enough in one go** to produce an ingest outline at all.
- **Models too small to hold what the job needs.** There are **two** floors, and both are worked out from what The Curator actually sends rather than copied from a model it happens to ship. **32,768 tokens** to be offered at all — that is a chat turn (60,000 characters of your pages plus a 12,000-character index, and room for the answer). **131,072 tokens** to build a wiki — an 80,000-character source plus the index and page list is about 85,000 tokens, and planning the outline needs another 24,576 on top. Only the smaller floor turns a model away; the larger one decides whether *Use this* is offered on the row, so a model that is fine for chat and too small for ingest stays available for chat and says so.

  > **Changed in v3.45.0.** The old rule was a single 200,000-token floor, matched to `claude-haiku-4.5` because The Curator ships it. That was too high for building (which needs about 110,000) and far too high for chat (about 26,000), and it excluded 56 models that were perfectly capable of the job you were asking of them — including one The Curator itself falls back on.
- **Models retiring within the next 30 days.** One model in a measured refresh published a retirement date **three days** out. Offering it would hand you something that stops working inside the release's own lifetime.
- **Models whose price changes above a certain prompt size** — some double their rate on long prompts. Those are allowed **for chat only**, where prompts are small and bounded, and never for ingest, which is exactly where a long prompt would cross the threshold and where quoting half the real rate would matter most.

#### Refreshing the model list

The three measured models are shipped with the app. Everything else OpenRouter offers has to be **fetched**, because that catalogue changes without a release of ours — free models in particular churn from month to month.

**Where it is:** Settings › *AI model & keys* (Pro) → All models → Model lists → **Refresh OpenRouter model list**. It appears only once an OpenRouter key is saved in Settings; a key that lives only in `.env` does not count, deliberately (same rule as the model picker — a provider you Disconnected must not stay usable).

**What it does, in one click:** fetches OpenRouter's public model list, runs every entry through the structural checks described above and below, and adds the survivors to the **chat** lane. Nothing it fetches can ever reach the build lane — that is enforced in the code, not promised here, and the row for a fetched model shows the rule where the *Use this* button would otherwise be.

**What you see afterwards.** A line of counts — how many OpenRouter listed, how many met the requirements, how many were added, how many were already measured here, how many were refused — and a **Why models were left out** disclosure showing, rule by rule, how many each check removed. One measured run:

| Check | Removed | Left |
|---|---|---|
| listed by OpenRouter | — | 421 |
| structured-output mode | 59 | 362 |
| price knowable in advance | 2 | 360 |
| not a moving alias | 14 | 346 |
| not a batch-only id | 64 | 282 |
| output ceiling big enough | 61 | 221 |
| context window at least 32,768 | 1 | 220 |
| not retiring within 30 days | 2 | 218 |

Of those 218, **201 also clear the larger 131,072-token floor** and so can build a wiki as well as chat. Your own numbers will differ, and they should: this is one catalogue on one afternoon (2 September 2026), re-measured with the app's own filter after the v3.45.0 floors landed. Two rows are worth a second look. **Batch-only ids** removed 64 — those are `:batch` twins that are listed at half price and return an error on every ordinary call, so cheapest-first sorting used to put dead models near the top of your list. And the **context window** row now removes almost nothing: that is the point of the change, not a check that stopped working. It used to remove 59.

**It sticks.** The list is saved on your machine and reloaded when The Curator starts, so a refresh is not something you repeat every session. It is *re-checked* on the way back in rather than trusted because it was on disk, so a model that has since stopped qualifying is dropped rather than quietly kept. If the app could not save the list, it says so on the panel — the models work for this session and are gone after a restart, and the fix is to refresh again once you have restarted.

**A failed refresh costs you nothing.** If OpenRouter is unreachable, slow, or returns something the app cannot read, the refresh fails with a message and **your existing model list is left exactly as it was**. It is never emptied, because "OpenRouter has no models" is not a state that exists, whereas "we could not read the answer" very much is.

**Why it is sometimes refused with an error about a write in progress.** The button is disabled, and the server refuses the request outright, while an ingest, a Wiki Health fix or another write is running. That is correct behaviour, not a fault: replacing the model catalogue mid-run can change which model the next call in that run resolves to, and what the last one gets priced at. Wait for the run to finish and click again.

**The list now keeps itself current, and this fixed a real complaint.** The catalogue is fetched **automatically** when the app starts if it is missing altogether or more than **24 hours** old. Previously it was fetched *only* when you pressed the button, with no signal that it hadn't been — so chat offered a handful of models until you happened to discover a button you had no reason to look for. That is the direct cause of models **"sometimes showing and sometimes not"**. The automatic fetch is skipped while anything is writing to your wiki, and skipped if you have no OpenRouter key saved.

**When to press the button anyway.** When you want a model released in the last day; if a model you were using has disappeared — free ones come and go; or right after saving an OpenRouter key for the first time, if you'd rather not wait for a restart.

**And the honest limit on all of it.** Passing every check above means *nothing in OpenRouter's published metadata disqualifies this model*. It does not mean the model works. The catalogue can say a model **accepts** structured-output mode; it cannot say the output **parses** — the app's own list contains a model that advertises full support and returned unrepairable data in 2 of 9 real runs. That is why fetched models are marked **not measured** and are confined to chat, where a bad answer costs you one visible answer and nothing is written to your wiki.


#### Free models — real, useful, and not unlimited

Some models on OpenRouter genuinely cost nothing. Refreshing the model list will bring a good many of them in, and they are pickable in chat like any other. Five things to know:

- **A free model is never chosen for you.** It is never the pinned default and never a rung on the fallback chain the app walks when a model disappears. You can select one; nothing will select one on your behalf.
- **Availability is shared, and it varies wildly between siblings.** Free routes draw on a common upstream pool. Over one ten-round availability poll, one free model answered 8 times out of 8 while three of its siblings answered 0 out of 8 and returned "temporarily rate-limited upstream" throughout. A free model is a real option, not a guaranteed one — nothing is billed, and nothing is promised.
- **There is a daily cap on requests**, which rises once you have bought credits. This guide deliberately **does not print the numbers**: they're OpenRouter's to change, and the app shows you the real figures it reads back from your own key instead of a number written down here months ago.
- **It matters more than it sounds for ingest.** A large document is **40+ separate AI calls** — one real run measured 42. A daily cap counted in requests can therefore mean roughly *one* large ingest per day on a free account. If you hit a limit mid-ingest, that is the cap, not a broken app.
- **A negative balance blocks free models too.** Counter-intuitive, but it's how the provider works: if your account is in arrears, even free models return errors until you top up.

You'll also see nothing at all where a cost figure would normally be, on a free model. That's on purpose: a free model shows **no price**, never `$0.00`, and a dollar budget cap can't be applied to one, because a dollar cap on something free is meaningless.

#### Free models and privacy — an open question, honestly

Your prompts contain your notes and your wiki, and an aggregator routes them onward to some other vendor.

OpenRouter has an account setting governing whether your requests may go to providers that might train on your data, with separate controls for paid and free models. **Two things could not be verified when this was written, so this guide will not claim either:** whether free models *require* that permission, and what OpenRouter's own data-retention policy is.

**What the app itself sends is a measured fact, and it is this: nothing.** The Curator sends no data-collection preference on any request, so whatever you have set on your OpenRouter account is what governs, untouched. That is a deliberate choice rather than an omission. Asking OpenRouter to deny data collection was tested, and it is **accepted on paid models but refused outright on free ones** — the request comes back as a hard failure saying no provider matches that data policy. The strict setting and the free models therefore cannot be combined today, and sending it unconditionally would have broken every free-model request while looking like the model had simply vanished.

So: **this guide does not tell you free models are private, and it does not tell you they aren't.** If your sources are sensitive, treat it as a question to settle against OpenRouter's current policy before pointing chat at a free model. What the app does do on every request is refuse provider substitution — your request is served by the provider you picked the model from, not one chosen for you mid-flight.

#### Where the key is stored

Same place as the others: **Settings › AI model & keys**, saved to `.curator-config.json` on this machine with permissions locked to `0600`. Never committed, never sent anywhere except OpenRouter. (`.env` still works as a developer fallback, but a key that lives *only* there won't appear in the model picker — deliberately: a provider you Disconnected in Settings must not stay usable in chat.)

Unlike the other two, an OpenRouter key can be **checked for free**: OpenRouter publishes a way to ask about a key that costs nothing and uses no tokens, so Settings can confirm your saved key still works — and show what your account's tier and limits actually are — without spending a cent. Gemini and Anthropic have no equivalent, which is why those are verified instead by [System check](#system-check)'s explicitly cost-confirmed one-call test.

The check reports three outcomes, and the middle one matters: a key can come back as **working but out of credit**. That is not a bad key — the key authenticated, the *account* is in arrears — and it is reported that way deliberately, because telling you the key was wrong would send you off to regenerate a perfectly good one. There is also a distinct *couldn't find out* result (OpenRouter unreachable or rate-limiting the check), which is a different fact from *this key is bad* and is never shown as one.

#### One thing that no longer applies: the old interface

Through v3.40.0, [the previous interface](#the-previous-interface-is-gone-as-of-v3410) at `/old` did **not** support OpenRouter — its files were frozen, so the third provider was never added there. That interface was deleted in v3.41.0, so there is only one interface now, and it supports OpenRouter.

### The two promotional prices

`gemini-3.7-flash` and `gemini-3.6-flash` bill at **$0.75 in / $3.75 out per 1M tokens through 31 December 2026**, then **double to $1.50 / $7.50 on 1 January 2027**.

The app shows the rise beside the price, and switches over on the date by itself — you don't have to do anything, and no release has to ship on New Year's Day. But it matters for a decision you're making now: **a pinned model stays pinned.** If you choose one of these because it looks cheap today, nothing will move you off it when the price doubles. If a low price is the reason you're picking it, put a note in your calendar.

Everything about pricing here fails in the safe direction. A wrong clock, a missing record, anything at all — and you are quoted the **higher** price. Being quoted more than you're billed means you pick a cheaper model than you needed; being quoted less means you were lied to.

### Cost, honestly

Across the thirteen Gemini and Anthropic models, the span is roughly **50× on input and 62× on output** — from $0.10 / $0.40 per 1M tokens at the cheap end to $5 / $25 at the expensive one. (The OpenRouter models mostly extend that floor *downward* rather than the ceiling up: the cheapest bills $0.017 / $0.112, and one is free. **One is not below the floor** — `moonshotai/kimi-k2-0905` at $0.60 / $2.50 sits *inside* the span, dearer on both axes than the cheapest Gemini, though still well under the top of it. None of them raises the ceiling.) Choosing blind can multiply your bill without you noticing, which is why every row carries its own price and no price is hidden behind an expand.

One thing you could not possibly work out for yourself, so it belongs here:

> **The headline price understates the newest Anthropic models by about a third.** `claude-haiku-5-5`, `claude-sonnet-5-5`, `claude-sonnet-5`, `claude-opus-5-5` and `claude-opus-5` use a newer tokenizer that produced **1.33× more input tokens** than `claude-haiku-4-5` on the *same* Curator text. So Opus at $5 per 1M input tokens really costs about **$6.65 for the same page of prose — 6.6× the default, not the 5× the headline implies.** The rows show this as *"1.33× input tokens on the same text"*. It is not folded into the price, because then our table would disagree with your provider's invoice. It's measured on input only, and it compares Anthropic models to each other — it says nothing about Gemini.

> **Claude Haiku 5.5 is the cheapest Anthropic model, and its price depends on the size of each call.** Added on 8 October 2026, it costs **$0.10 / $0.50** per 1M tokens — a tenth of Haiku 4.5 — on any call whose prompt is up to **100,000 tokens**; above that, every rate of that call is **five times** higher ($0.50 / $2.50, still half of Haiku 4.5). A chat question is far below the line. An ingest into a large wiki is not: its first call carries your whole page list, and on a 3,300-page wiki that is about 120,000 tokens. The Curator handles this per call — it records which calls crossed the line and charges each one at its own rate, the batch cost estimate quotes any call that *could* cross at the higher rate, and your budget cap counts the same way. Measured on the real ingest pipeline it wrote the right pages (an article announcing a product got its own product page 4 times out of 4, like Haiku 4.5) and each ingest cost a fifth to a sixth of what Haiku 4.5 cost on the same source; into a 3,300-page wiki, with its first call over the line, it still cost less than Haiku 4.5. It *thinks* on almost every call (billed as output) and uses the newer tokenizer; both are already inside those cost figures.
>
> **Sonnet 5.5 and Opus 5.5** (also 8 October 2026) are not tiered. Sonnet 5.5 costs the same $2 / $10 as Sonnet 5 and planned wider outlines on the same source (22–25 pages against 19); Opus 5.5 costs **less** than Opus 5 ($4 / $20 against $5 / $25) and planned 27 pages where Opus 5 planned 30, for about $0.56 an ingest against $0.80. Both read cached prompt text at half the usual cache rate. Both think when they judge a call needs it — billed as output.

Also remember that a **thinks** model bills its invisible reasoning as output tokens, at the output rate. On Gemini the measured amounts ran from about 900 to 2,600 hidden tokens per call depending on the model; `claude-sonnet-5` ran adaptive reasoning on every single call measured.

### What isn't available

- **Promotion by refresh** — the fetched chat catalogue is large, but it is *unmeasured*, and a refresh can never move a model into the build lane. Promoting one is a deliberate act with nine real runs behind it: either we measure it and ship it, or [you measure it on your own wiki](#test-a-model-on-your-own-wiki). A local result is also confined to your machine — it does not travel with Sync, and it cannot overturn a finding of ours.
- **Local models** — not supported for The Curator's own calls. A **local model** is named in Settings (Pro) only as a footnote: it is not available in this build. (You *can* point a local model at your wiki through the MCP bridge — see [§13 Option C](#option-c--my-curator-mcp-frontier-model-research-plus-writes-from-v252) — but that is the model reading your wiki, not The Curator calling it.)
- **OpenAI** — the same: a placeholder row, nothing to configure.
- **Gemini Pro** — a deliberate omission rather than an oversight. It is a different price class again, and nothing on the list was found short of coverage.

### If you just want a recommendation

These are measurements, not endorsements. Your documents are not the documents that were tested, and the numbers below come from a small number of live runs.

- **The cheapest defaults are genuinely good.** `gemini-2.5-flash-lite` planned the widest outlines of any Gemini model measured — wider than models costing fifteen times more — with clean output and no hidden reasoning spend. On Gemini, paying more did not buy a better plan. If you have no specific reason to move, don't.
- **On Anthropic, the cheapest way to build is now `claude-haiku-5-5`**, and the strongest value per page planned is `claude-sonnet-5-5` — the same price as Sonnet 5, wider outlines, cheaper cached reads. Both think (billed as output) and carry the 1.33× tokenizer premium.
- **`claude-opus-5` produced the richest outlines by a wide margin** — 25–27 pages against 5–13 for the Anthropic default on the same source — at a large multiple of the cost. If there is one reason to reach for it, it is that the Anthropic default's coverage was **the most variable of anything measured**: 5 to 13 pages from the *same* document run to run, so a long document can be planned much more thinly on one run than the next.
- **A reasonable middle path:** leave Settings on a cheap default so bulk ingest stays affordable, and use the composer dropdown to ask your hardest questions of a stronger model. That is exactly the split the two controls exist for.

---

## 17. Wiki Health

**Wiki health lives inside a domain, not in a tab of its own.** Open **Domains** in the rail, click a domain, and the **Wiki health** panel is that domain page's **Health** tab (v4.4.0; through v4.3.0 it was the last of the page's six sections). That's where it belongs: a health problem is always a problem with one specific wiki, and it is the section you go looking for on the days something is wrong rather than the one you read first.

**It checks by itself.** You don't have to press anything: selecting a domain runs the free, local check and the panel fills in. At the top, **the ring counts your pages**: how many are fine, how many are in a free repair, and how many wait for your choice — *284 of 312 pages fine · 16 pages in 3 free repairs · 12 pages in 3 choices* — with *checked 2 min ago* and **Check again** beside it. The ring's centre says the share of pages that are fine, *91% healthy*, short enough to fit any wiki; it is rounded **down**, so it says *100%* only when every page is fine and *<1%* (never *0%*) when some are. The exact numbers are in the lines beside the ring. Under the ring is **one list** (next section). A clean wiki is a full ring and one line, *Nothing to look at · 8 checks · no AI*, with no button invented for you. Coming back to a domain you checked before shows its last result at once, says *checking…*, and holds every button until the fresh result is in.

> **How the ring counts.** Every issue is counted on the page it is about (a broken link on the page it is written on, a missing link back on the page that lacks it, both pages of a possible duplicate). A page with any choice waiting counts there; otherwise a page with a free repair counts there; the rest are fine. The page-list check names only its first few missing pages, so the rest are counted as *not fine* without a name: the ring never calls a page fine that might not be.

**The button says what it will do.** Once a check has produced a result for that domain the action reads **Check again**. If a check **fails** and there is no result at all, a folder that has gone away or a disk that stopped answering, it reads **Check this wiki**, and the card shows the error rather than a stale result.

Use it if your wiki starts to feel messy — broken links, duplicate entities, pages that don't show up in the graph — or as part of your regular maintenance after a batch of ingests.

> A domain's row in the Domains list carries a small dot when it has open issues, so you can see at a glance which wiki needs attention without opening each one.

> **On a read-only Shared Brain mirror**, the scan still runs but no fix buttons appear. The panel explains why: fixes here would be overwritten on the next Pull. Fix the issue in your personal contributing domain and push instead.

> 📖 **For the AI-assisted features** (finding targets for broken links, finding links for pages nothing links to, comparing pages for duplicates: what each does, what data leaves your machine, exact cost math), see **[docs/ai-health.md](ai-health.md)**. They are the **AI help** lane, below.

### The one list

Every row has the same shape: an icon, a title, one line that says what it affects (with its unit: *9 pages*, *4 pages · 4 links*), at most **one** button, and **›**, which opens the drawer.

```
 ┌───────────────────────────────────────────────────────────────┐
 │ (ring)  284 pages fine                      checked 2 min ago │
 │         16 pages in 3 free repairs              [Check again] │
 │         12 pages in 3 choices                                 │
 └───────────────────────────────────────────────────────────────┘
 ✓ Free repairs 3        no AI · nothing deleted [Repair 13 pages · free]
   Pages missing a link back · 9 pages                          ›
   Links written with a folder name · 4 pages · 4 links          ›
   The page list is out of date · 3 pages … [Preview the rebuild] ›
 YOUR CHOICES ◆3   (amber: these need you)
   Two pages may be the same · 2 pages · merging deletes 1 page [Review…]
   4 pages nothing links to                 [Suggest links | ≈ $0.003] ›
   6 links point to pages that don't exist  [Find targets  | ≈ $0.004] ›
 ○ Not checked yet
   Possible duplicates · names differ · not compared yet  [Compare 40 pairs | ≈ $0.06]
 ↶ Recent changes 2 · undo for 30 days                            ›
 ◷ Left as is 3                                                   ›
```

| Part | What it promises | What is in it |
|---|---|---|
| **Free repairs** | No AI, no cost, no page deleted | Pages missing a link back · Links written with a folder name · Summaries with untidy link lists · Broken links with a known target. **Repair N pages · free** runs these and only these (it never runs a merge). **The page list is out of date** has its own **Preview the rebuild**: it is rebuilt only after you see the preview. |
| **Your choices ◆** | Only you can tell | Two pages may be the same (**Review…** opens the review desk) · Spelling variants · Same name in two folders · Nearly the same name (**Review…** opens the drawer) · Pages nothing links to (**Suggest links**, price on the button) · Links to pages that don't exist (**Find targets**, price on the button). A row whose fix deletes a page says so: *merging deletes 1 page*. |
| **Not checked yet** | An offer, not a problem | Possible duplicates: the AI compares pages whose names differ. *○ Not checked* until you run it, *✓ Checked* once every pair was compared. |
| **Recent changes** · **Left as is** | One press away | Each opens the drawer: every change with **Undo** (all or nothing, 30 days, this computer), every item you left with **Bring back**. The drawer's line names the domain (*"1 change · Early Computing"*), and each change is one sentence in the normal face that says its page count once (*"Fixed broken links in 7 pages · 2 days ago"*). |

**Add publication dates** (a quiet row under the list, when there are any — *"12 summaries state when they were published · Add… · free"*; never in the ring or the counts, and never on a shared brain's read-only copy). Summaries added before publication dates were recorded carry only the day they were added, so "the last 5 articles" in Ask can pick an old article added last week. Where a summary's own text says when its source was published or written — a line such as *Published: April 23, 2026* or *Written on 4 May 2026*, on the summary or on its Key Facts supplement — this offers to record it. It is free (no AI) and never runs by itself: pressing the row opens a drawer with the list first — each summary, the date, and the exact line it came from (*"from its Key Facts supplement"* when the line is there), then every summary *Left out* with the reason (its text gives more than one date). Anything unclear is left out (two different dates, *03/04/2026*, a year alone, a date inside a sentence, a saved chat answer). The one button, **Add N dates**, writes one line, `published: …`, into each listed summary's front matter and changes nothing else; the drawer says *"Added N publication dates."*, and the row keeps it — *"Added N publication dates · undo in Recent changes"* — while The Curator stays open. Pressing that row opens **Recent changes**, where **Undo** puts every summary back, all or nothing, for 30 days on this computer. If a summary changed after the preview, nothing is written and the drawer offers **Check again**. Simple and Pro show the same; Pro also shows the preview's identifier. A shared brain's copy is read-only and is never changed.

**The one blue button.** While a choice waits, the first choice's button is the page's one primary button and **Repair N pages · free** is secondary beside it. With no choice waiting, **Repair N pages · free** is the primary. With nothing to do, there is none.

**The drawer.** A row's **›** opens the right-side drawer: *Your brain · Health*, the title, a line that says what it means (*◆ Merging deletes 1 page · Early Computing*), the list itself — each item with its own action, such as **Leave as is** — and the buttons at the foot. A merge's foot names what it deletes (**Merge · deletes concepts/google…**); pressing it closes the drawer and asks you **on the row** first, with the undo warning, and nothing is deleted until you say yes. *What the merge does* is listed as checks: the lines move into the page that stays under *Merged from ‹page›*, links are pointed at it, and no line is lost — checked before anything is deleted.

**Pro** draws the same list as one table — **Check · Affects · Last repair here** — with every check listed (a check with nothing open affects *nothing open* and carries a *✓ Clear* marker) and *Last repair here* from Recent changes on this computer (*repaired 2 weeks ago*, or *none here*). **Two pages may be the same** reads *Clear* only once the AI has compared every pair; until then it waits under **Not checked yet** with its priced **Compare** button, exactly as in Simple. The buttons and the primary are the same.

A long list in a drawer shows 20 items and **Show N more**.

### What it checks

| Row | What it means | Action |
|-------|---------------|--------|
| **Broken links with a known target** | A `[[wikilink]]` points to a page that doesn't exist, and the check already knows which page was meant. | **Repair N** rewrites them. Free. |
| **Broken links with no target** | The same, with no match. Often a typo, or a link to a page the AI hasn't written yet. | **Find targets for N broken links** in AI help matches them in one reviewed batch and turns the rest into plain text. Or **Leave as is**. |
| **Pages nothing links to** | An entity or concept page has no incoming links. Not necessarily an error: a page becomes connected as future ingests reference it. | **Find links for N pages nothing links to** in AI help finds a home for each in one reviewed batch. Or **Leave as is**. |
| **Links written with a folder name** | Links like `[[concepts/rag]]` instead of `[[rag]]`. Obsidian treats these as separate pages, breaking the graph. | **Repair N** removes the folder name. Free. |
| **Same name in two folders** | The same page exists in both `entities/` and `concepts/` (e.g. `entities/google.md` + `concepts/google.md`). | **Merge N** asks first, then merges the concept into the entity version and deletes the concept page, keeping all text from both ([what a merged page looks like](#what-a-merged-page-looks-like)). |
| **Nearly the same name** | Entity files that refer to the **same person/thing** but differ in hyphenation **or** an honorific prefix (`tali-rezun`, `talirezun`, `dr.-tali-rezun`). | **Merge N** asks first, then merges them into one page. See [below](#hyphen-variants--when-and-how-v301-beta3). |
| **Pages missing a link back** | A summary lists an entity or concept (under *Entities Mentioned* or *Concepts Introduced or Referenced*) but that page's *Related* section doesn't link back. | **Repair N** adds the link. Free. |
| **Summaries with untidy link lists** *(v3.84.0)* | A summary lists the same page twice, lists concepts under *Entities Mentioned*, or lists entities under *Concepts Introduced or Referenced*. See [Summary link lists](#summary-link-lists-v3840) below. | **Repair N**. Free, and no link is removed. |
| **Pages missing from the page list** *(v3.83.0)*, or **Rows in the page list with no page** when only the second is true | `index.md`, the wiki's page catalogue your AI agents read through the `get_index` tool, is missing rows for pages that exist, or still has rows for pages that are gone. See [The page list and its rebuild](#index-gaps-and-rebuild-index-v3830) below. | **Preview the rebuild**. Free, and you see it first. |

### What a press does

Every button in Wiki health answers where you pressed it.

| When you press | What you see |
|---|---|
| **Any button** | Its own label changes straight away ("Repairing…", "Saving…", "Merging…"), at the same width. It is never silent. |
| **Repair N pages · free** (and **Repair N pages · free** in one row's drawer) | No question. It runs, and the row says **Repaired N**. It runs each free row in turn and says how far it has got. It never runs the two kinds that delete a page. |
| **Merge · deletes ‹page›** in the drawer of *Same name in two folders*, *Nearly the same name* or *Spelling variants* | The drawer closes and a question opens **directly under that row**, saying how many pages go, with the undo warning; nothing is deleted until you answer yes. |
| **Leave as is** (in a row's drawer) | The row stays where it is and says *Left as is.*, with **Undo**. Nothing under it moves, so you can walk down a list. **Check again** clears those rows. When it was the last one in its row, the row goes after a moment and **Left as is** has it. |
| **Review…** on *Two pages may be the same* | Swaps the list for the review desk, one pair at a time, with both pages already on screen; **Merge** opens only once both have been on screen half a second. **Done** brings the list back. |
| **An AI button** | Its cost question opens under the row. The yes wears the cost: **Compare for ≈ $0.04**. |
| **The yes of a question**, **Add these links**, **Apply**, **Rebuild the list** | The card stays open and says what is happening, then says what happened, then leaves. |

**When it is done**, the row holds its outcome for about a second, then closes smoothly. Rows under it slide up; nothing above it moves, and the page does not scroll, even at the very end of the page. What was just done stays in the lane's heading, for example "Repaired 2 just now".

If you switch domain or leave while it runs, the outcome waits for you on that domain. **Merge N** never waits for a count: the question opens at once with the figure on screen, and the number on disk is read behind it. If that differs, the question changes in place; if nothing is left to merge, it closes and says so. Coming back to a domain shows what was known at once, with *Checking…* in the heading, and the answer replaces it in place. What runs on one domain stays on that domain: another domain's buttons work while it runs.

**When it fails**, the row says so and offers **Try again**. That stays until you act on it: it never disappears on a timer. There is no longer a coloured banner at the top of the section.

A repair can settle rows **above** the one you pressed, for instance when a new link rescues an orphan page in a list you have open. Those rows dim and say **Resolved** rather than vanish from under your pointer. After about three seconds they go by themselves, and what you pressed stays exactly where it is; they also go when you scroll, press something above them, or close their fold.

While a check re-reads the wiki, the figures stay where they are and the section's heading says *Checking…*.

**From the keyboard**, focus moves to the next row when a row leaves, and holding Enter does not press the next button. A screen reader hears progress and outcomes through one polite announcement.

**A deletion is stated on the row**, as *merging deletes 3 pages*, before you press anything. **Repair N pages · free** deletes nothing.

### The AI help lane

This is what makes health usable on a large or shared brain with **hundreds or thousands** of issues.

| Row | What it does | Cost |
|---|---|---|
| **Compare pages for duplicates** | The duplicate comparison (see below). The row says how far you are: *500 of 2,108 pairs compared*. | On the button: **Compare the next 500 ≈ $0.04** |
| **Find targets for N broken links** | Free formatting fixes first (slugifying, stripping `.md`), then the AI matches the rest to real pages when they're a clear variant, and the links that point at no real page become plain text. | On the button: **Suggest ≈ $0.0003** |
| **Find links for N pages nothing links to** | For each page, the AI finds the existing page that should most naturally link to it and writes a short relationship note into that page's *Related* section. Pages with no confident match are left for you. | On the button: **Suggest ≈ $0.0004** |

**The pattern for an AI action is always the same:** press → a question under the row names exactly what is sent and what it costs → confirm → the AI works, counting on the button (*Looking… 12 of 300*) → **you see a plan**, headed *Nothing is written yet.* → **Add these links** or **Apply** → the wiki is checked again so you watch the counts drop.

**Where the cost on Compare comes from.** It needs a pass over every page name: under a second on 3,500 pages, about 12 seconds on 18,600 (it used to be 16 seconds and 5 minutes), and the rest of the app keeps answering meanwhile. On a large domain the row counts up while it works (*Working out the cost… 45%*). When more than 100,000 pairs of names look alike, the comparison works on the 100,000 most alike, and the question that answers Compare says so (*This domain has 249,351 look-alike pairs; the 100,000 most alike are compared.*). So a domain nobody compares never pays for it: the pass runs when that row is on screen. While it runs the row says *Working out the cost…* and the button waits. What the question then shows is read again when you press, so it is true at that moment. If a merge changes the figures, the row says *About 500 of 2,108 pairs compared* until the count lands, in place, and the button keeps working. After a merge that count needs no pass over every page name, and a merge does not make the kept page's remembered answers lapse: text moved under `## Merged from` is not part of what the AI reads as its opening.

This is the difference between maintaining a 50-page personal wiki and a 3,000-page shared brain: you set the direction, the AI does the per-item judgement, and you approve the batch — instead of clicking a thousand times.

> Don't have an API key configured? **Free repairs** and **Your decision** work as ever. The AI buttons stay on screen, disabled, with a line under them linking to AI model & keys.

> **Buttons grey out while a fix is running** — including a fix you started, then navigated away from and came back to. If you see *"An earlier fix on this domain is still running. Wait for it to finish before starting another."*, that's a real operation still finishing on disk.

> **The first time you use any AI action**, a one-time notice explains what leaves your machine. You confirm once.

### Summary link lists (v3.84.0)

Every summary ends with two lists of the pages it created or touched: **Entities Mentioned** (people, products, organisations) and **Concepts Introduced or Referenced** (ideas). Before v3.84.0 The Curator put *every* page under Entities Mentioned, and a few link rewrites left the same line twice. **Summary link lists** finds the summaries where that happened, one row per summary, for example `summaries/foo.md — 3 repeated lines · 12 concepts filed under Entities`.

| What the row counts | What **Repair** does |
|---|---|
| **Repeated lines** — the same link listed twice in one list | Keeps one line |
| **Concepts filed under Entities** — a page from `concepts/` in *Entities Mentioned* | Moves the line to *Concepts Introduced or Referenced* |
| **Entities filed under Concepts** — the reverse | Moves the line to *Entities Mentioned* |

- **Free, local, no AI.** It is included in **Repair all N** and can be applied per row.
- **Every link stays on the page.** A line that carries a label or description is never dropped for being "the same link"; only an exact copy is. Nothing outside the two lists changes, and The Curator refuses to write a page if it would change them.
- **New ingests are filed correctly from the start**, so this only needs doing once on a wiki that existed before v3.84.0.
- **Expect "Missing backlinks" to jump after updating.** Concepts listed in the second list now get a link back from the summary like entities always did, so wikis that never had them show many more (the maintainer's two wikis went from 4 to 338 and from 0 to 512). They are safe fixes: **Repair all N** clears them.

### Index gaps and Rebuild index (v3.83.0)

Every wiki has an `index.md`: one row per page, with a one-line description. You rarely open it yourself, but it matters — it is the catalogue your AI agents read through the `get_index` tool to see what a wiki contains. Before v3.83.0 the index only ever **gained** rows for pages an ingest *created*, so a page that was merely updated, that was written before the index existed, or whose row was lost in a sync merge simply never appeared — and a row for a page you later deleted never went away. On large wikis that left the catalogue far behind the files: one real 3,000-page wiki had **2,705 pages missing** from its index.

**Index gaps** is the Health check that finds this. It is one row in the issue list and one issue in the count, however many pages are off.

| What the scan compares | What it reports | What Rebuild does about it |
|---|---|---|
| Every page in `entities/`, `concepts/` and `summaries/` against the index's rows | **Missing** — a page with no row | Adds a row, in sorted order, under Summaries, Entities or Concepts |
| Every row against the files | **Stale** — a row whose page no longer exists | Removes the row |
| Rows against each other | **Duplicates**; rows that **can be repointed** to the page they actually name | Merges the duplicates; repoints the rows |
| An existing row's description | — | **Keeps it exactly as written**; a new row's description comes from the page's own title or first line |

**To rebuild:** open the domain's **Wiki health** panel and press **Preview the rebuild** on the *Pages missing from the page list* row. A card opens under the row, headed **Nothing is written yet.**, telling you how many pages will be added, how many stale rows removed, how many existing descriptions are kept, and how large `index.md` will become (on that 3,000-page wiki: 146 KB to 614 KB). Click **Apply this plan** to write it, or **Discard** to walk away. The scan then re-runs and the Index gaps row disappears.

- **It is free and uses no AI.** The rebuild is deterministic: the same wiki always produces the same index.
- **The preview is a promise.** If anything in the wiki changed after you looked — a page, or the index itself — Apply refuses with *"The wiki changed since this was worked out. Press Preview the rebuild again."* The app never writes text it was handed by the browser; it re-plans from the files at the moment you click.
- **Some pages are left out, and the card says so.** A page whose file name cannot be linked (a leading or trailing space, or any of `| [ ] #`) and a concept that shares its name with an entity page (merge **Same name in two folders** first) are listed in the card rather than silently skipped.
- **It cannot be left as is, and "Repair all" never touches it.** Rebuilding is a rewrite of a whole file, so it always goes through its own preview.
- **Read-only Shared Brain mirrors are not checked.** A mirror's `index.md` is a stub the app never maintains; the Index gaps check would be red forever with nothing to do about it.
- **Since v3.83.0 it stays complete on its own.** Every ingest, every Compile and every agent's `compile_to_wiki` adds a row for **every** page it touched that the index lacks. Only a deletion, or a sync that lost a row, can open a gap again — and Health will show it.

> **If you use Obsidian:** a complete `index.md` links to every page, so it appears as one big hub in the graph and the **Orphans** toggle will stop showing anything as orphaned. Add `-file:index` to the graph's filter to leave it out. Wiki health keeps reporting real orphans — it skips `index.md`.

> **Dates on summary pages.** A summary's `created` and `date` fields are the day **The Curator ingested** the source, not the day it was written or published. For an authoring date, read the summary itself or its original source.

### How to use it (step by step)

1. Click **Domains** in the rail
2. Pick a domain — the health scan runs automatically
3. **Start with Free repairs**: **Repair all N** is free and deletes nothing
4. **Then Your decision**: the rows that delete a page say so and ask first; **Leave as is** what you mean to keep. **Then AI help**, which shows its cost on every button and previews before writing
5. After any repair the wiki is checked again so you see counts drop; when you're happy, push from **Sync**

### When to run it

- After a large batch of ingests (e.g. 10+ sources in a day)
- When a new user forks an existing knowledge base via sync and wants a clean baseline
- Periodically — once a month is plenty for active domains
- Whenever Obsidian's graph looks noisier than it should

Wiki health never touches your source files or your conversations — it only cleans the wiki itself. Running a scan is always safe and idempotent.

### Hyphen variants — when and how (v3.0.1-beta.3+)

The most common cause of hyphen-variant duplicates is an LLM picking a slightly different slug across multiple ingests of related sources. The Curator does its best to prevent this at write time (deterministic summary slug, existing-files list passed to the LLM, three dedup passes in `writePage`), but a few specific patterns can still slip through:

| Pattern | Example | Why it happens |
|---|---|---|
| **Honorific kept literally with period** | `dr.-tali-rezun.md` next to `tali-rezun.md` | The LLM occasionally preserves the dot from "Dr." when slugifying |
| **Honorific kept without period** | `dr-tali-rezun.md` next to `tali-rezun.md` | The LLM treats the title as part of the name |
| **Pure hyphenation drift** | `tali-rezun.md` next to `talirezun.md` | Different runs converge on different slug shapes for the same name |
| **Article-prefix drift** | `the-curtain.md` next to `curtain.md` | Article prefixes like "the/a/an" inconsistently included |

All four cases collapse to the same canonical slug after the scanner's normalisation, so the **Hyphen variants** section will surface them as one group regardless of the variation.

**Step-by-step fix walk-through:**

1. **Open the domain.** The **Nearly the same name** row in *Your decision* shows a count if any are detected, and how many pages a merge deletes.
2. **Open that row.** Each row shows the canonical file (kept) plus the variants that will be merged into it. Canonical selection priorities: (a) no honorific prefix; (b) most hyphens; (c) shortest length.
3. **Press Merge N on the row**, and answer its question. The Curator:
   - Adds each variant's bullets to the same-named sections of the canonical file, without repeats
   - Adds everything else the canonical file lacks under `## Merged from <variant>` ([what a merged page looks like](#what-a-merged-page-looks-like))
   - **Repoints every link in the domain that pointed at a variant onto the canonical page** ([which links](#which-links-a-merge-repoints))
   - Deletes the variant files from disk
4. **The scan re-runs.** The Hyphen variants count drops to zero — and, because the links were repointed, it does not leave a pile of new broken links behind it.

**Merges now repoint links, and the confirm dialog says how many pages will be deleted.** This changed: a merge used to delete a page and leave every `[[link]]` to it dangling, so the Hyphen-variants fix had to be followed by a Broken-links pass to clean up after itself. It doesn't any more. Both destructive fix types — **Hyphen variants** and **Cross-folder duplicates** — now rewrite inbound links before deleting anything, and their confirmation spells out the damage before you commit:

> *"This MERGES each group and DELETES the duplicate pages, then repoints every `[[link]]` that pointed at them. **3 pages will be deleted.** You can undo this in Recent changes for 30 days, on this computer only, while none of these pages has changed since."*

**Undo.** Every Wiki health change is listed under **Recent changes**, at the end of Wiki health, for 30 days, with an **Undo** button that puts every page of that change back exactly as it was, or none. It works only on the computer that made the change, and it refuses (naming the page) if any of those pages changed since — an edit, a later ingest, or a sync. Ingest and compile are not covered.

The button on those two says **Merge and delete**, not "Fix now" — the wording tells you which kind of action you're about to take. Non-destructive fixes keep the plain **Fix now**.

**Real-world example.** Two author files end up on disk: `entities/dr.-tali-rezun.md` (2.5 KB, sparse) and `entities/tali-rezun.md` (19.8 KB, populated). Both describe the same person.

- The scan flags them as a hyphen-variant group with `tali-rezun.md` as canonical
- One click on Fix adds what `tali-rezun.md` lacks, repoints every `[[dr.-tali-rezun]]` link in the domain to `[[tali-rezun]]`, and deletes `dr.-tali-rezun.md`
- The re-scan comes back clean — no stranded links to chase

**Safety:** No text is lost. The canonical file stays the base, and the merge is refused, with nothing written or deleted, if a final check finds any line of either page missing from the result.

### What a merged page looks like

Every merge that deletes a page works the same way: a duplicate pair, **Spelling variants**, **Same name in two folders**, **Nearly the same name**, and an agent using `fix_wiki_issue`. **A merge never loses text.** The page you keep stays the base, however long the other page is, and whatever the removed page said that the kept page lacks is added to it.

```markdown
---
type: concept
tags: [type/concept, gdpr, law]            <- both pages' tags
---
# Data Privacy                             <- the kept page's title and opening

The kept page's opening paragraph.

## Key Facts
- A fact from the kept page
- A fact from the removed page             <- bullets join the same-named section

## Merged from privacy-and-data-protection <- everything else the kept page lacked

### Privacy and Data Protection

The removed page's opening paragraph.

### Enforcement

| Who | What |
|---|---|
| EU  | GDPR |
```

| From the removed page | Where it goes |
|---|---|
| Tags | Added to the kept page's tags. `type` follows the kept page's folder. **Nothing else in the kept page's frontmatter changes, byte for byte**, whatever your vault keeps there: nested values, dates, `due date`, `review.status`, `größe`, `日本語` |
| Bullets under a heading the kept page also has | Into that section, without repeats |
| Bullets in a standard section the kept page lacks (Key Facts, Related, Examples and the like) | A new section of that name |
| Its title, opening paragraph, prose, tables, code blocks and every other section | Under `## Merged from <page>`, whole and in order |
| A line the kept page has only in another case (`# Nvidia` beside `# NVIDIA`) | Under `## Merged from <page>` too: a capital can be a name. Only a bare link (`- [[nvidia]]`) counts as the same line, because it names the same page |

```mermaid
flowchart TD
    R[The removed page] --> Q{What is this piece?}
    Q -- "tags" --> T[Added to the kept page's tags]
    Q -- "a bullet under a<br/>matching heading" --> B[Into that section,<br/>without repeats]
    Q -- "anything else<br/>the kept page lacks" --> M["Under ## Merged from page,<br/>whole and in order"]
    Q -- "already on the<br/>kept page, line for line" --> S[Left out: it adds nothing]
    T --> K[The kept page]
    B --> K
    M --> K
    K --> D[Links repointed,<br/>then the page is deleted]
```

Good to know:

- **Headings move down a level under `## Merged from`** (`## Enforcement` becomes `### Enforcement`), so a later ingest treats the block as one section and leaves it alone. Nothing inside a code block changes.
- **Links to a heading or a block of the deleted page still work** in almost every case: the heading is on the kept page now, one level down, and a block id (`^abc`) moves as written. When a link names a heading or block the kept page does not show, the merge's outcome says how many (*2 links name a heading or block the kept page may not have.*).
- **Merging twice repeats nothing.**
- **A bullet with its own words stays, even when its link is already listed.** `- [[alice]] left in 2005` goes under `## Merged from` if the section has `- Founded by [[alice]]`.
- **The removed page's `created` and `updated` dates are not carried.** The kept page keeps its own.
- **The text is moved, not rewritten.** `## Merged from` can read like two pages side by side, and tidying it is yours to do.
- **A later ingest of the same page follows the [ingest rules](#when-the-ai-reuses-a-page-by-its-exact-name)**: it adds what is mostly new to the kept page and does not replace its text.

#### Which links a merge repoints

Every link that names the deleted page, in every form an Obsidian vault or a plain markdown folder writes, now names the kept page. The heading, block and display text stay as you wrote them:

| Before (the deleted page is `old`) | After (the kept page is `kept`) |
|---|---|
| `[[old]]`, `[[old\|Alias]]`, `[[entities/old]]` | `[[kept]]`, `[[kept\|Alias]]`, `[[kept]]` |
| `[[old#Heading]]`, `[[old#^block-id]]`, `[[old#Heading\|Alias]]` | `[[kept#Heading]]`, `[[kept#^block-id]]`, `[[kept#Heading\|Alias]]` |
| `![[old]]`, `![[old#Heading]]` (embeds) | `![[kept]]`, `![[kept#Heading]]` |
| `[text](old.md)`, `[text](../entities/old.md#anchor)`, `[text](entities/old.md "title")` | the same link to `kept.md`, written the same way (relative stays relative) |
| `[text](My%20Old.md)`, `[text](<My Old.md>)` | encoded stays encoded, angle brackets stay |
| `[label]: ../entities/old.md` (a reference definition) | `[label]: ../entities/kept.md` |
| a property in the page's frontmatter, such as `related: "[[old]]"` | `related: "[[kept]]"`; nothing else in the frontmatter changes |
| an Obsidian canvas: a card showing `entities/old.md`, and links written in a text card | the card shows `entities/kept.md`; the text card's links follow |

Links in a table (`[[old\|Alias]]`), in another case (`[[Old]]`), without `.md` (`[text](old)`) and in a quote or callout are repointed too.

**Never changed:** a link inside a code block (fenced, or indented four spaces) or inline code (`` `[[old]]` ``), which is an example rather than a link (Wiki health does not count those as links either, so one never shows up as broken), web addresses, a different page with a similar name, and anything in `.obsidian`, `.trash` or another dot-folder. A bare `[[old]]` that reaches a different page of the same name in another folder (Health reads `entities/` first, then `concepts/`) stays, because it never named the deleted page. Every file a merge changes, canvases included, is copied first, so **Undo** in Recent changes puts it back.

**Merges done on earlier versions.** Before this fix a merge used the longer page as the base and carried over only the other page's bullets from eleven named sections. The other page's opening paragraph, its prose, tables, code blocks and any other section were not kept. If the page you chose to delete was the longer one, the page you kept lost its own title, frontmatter and prose, and the surviving file held the deleted page's text under the kept name. That text is not in your wiki any more and the app cannot bring it back. It can be recovered only from git history, and only if you use GitHub Sync and a sync committed the pages before the merge: a git client pointed at your knowledge base folder can show the earlier version of each file. Undo in Recent changes covers only changes made after it shipped, not these.

### Semantic duplicates (v2.4.5+)

In a domain's **Wiki health** panel, press **Compare the next N** on the *Compare pages for duplicates* row in **AI help** (it stays on screen even when a wiki is otherwise clean, so "nothing to fix" never claims there are no duplicates). This finds pages that the algorithm can't catch — like `[[rag]]` and `[[retrieval-augmented-generation]]`, or `[[email]]` and `[[e-mail]]`, or `[[neural-network]]` and `[[neural-networks]]`.

Unlike the other health fixes, this one:

- **Costs a small amount** — typically $0.005–$0.03 per scan on Gemini Flash Lite. A confirm card shows the estimate and how many pairs it will check before you run it. If there is nothing to check, it tells you that instead of charging you.
- **Takes several runs on a large domain.** Each run checks only the next batch of possible pairs (500 by default) and remembers the answers on this computer, so running it again moves forward instead of starting over.
- **Is opt-in and user-gated.** Nothing happens until you click, then confirm.
- **Is destructive when you merge a pair.** The duplicate file is deleted and every `[[old-slug]]` link in the domain is rewritten to the canonical slug. Its text is not: everything it said moves to the kept page ([what a merged page looks like](#what-a-merged-page-looks-like)).

What it finds waits in **Your decision → Possible duplicates**. Press **Review** and the card becomes the review desk: one pair, both pages side by side, and the decision underneath.

```text
Pair 3 of 45   12 decided · 33 left                  Previous  Next  Done
(Different names)  The AI says: "Both pages describe the protection of…"
┌ Goes away ────────────────────┐ ┌ Stays ────────────────────────────┐
│ data-privacy                  │ │ privacy-and-data-protection       │
│ concepts · 4 links · 1.1 KB   │ │ concepts · 11 links · 3.4 KB      │
│ the page's text, scrolls here │ │ the page's text, scrolls here     │
│ Read full page                │ │ Read full page                    │
│ Keep this one instead         │ │                                   │
└───────────────────────────────┘ └───────────────────────────────────┘
After the merge there is one page, privacy-and-data-protection. Lists from
data-privacy join the sections of the same name, and everything else moves
under "Merged from data-privacy". 4 links move to it.
[Keep both] [Merge into privacy-and-data-protection]   Merging deletes…
> All 45 pairs
```

**Nothing moves.** The title, the panes and the buttons stay at exactly the same place from pair to pair, at any window width, and on a phone the two pages stack. A long page scrolls inside its pane, and a long name wraps. Deciding only swaps the words.

| Button | What it does |
|---|---|
| **Merge into `<page>`** | Merges, and deletes the page marked *Goes away*. The label names the page that stays, so it changes with every pair. It opens only after this pair's comparison has been on screen for half a second (see below). |
| **Keep both** | The two pages are kept apart and this pair does not come back. The line under the buttons says so and offers **Undo**. Later, **Left as is** has it, with **Bring back**. |
| **Next** / **Previous** | Moves on, or back, among the pairs still waiting. Records nothing. |
| **Keep this one instead** | On the page marked *Goes away*: makes that one the page that stays, which decides whose title, frontmatter and opening stay at the top. Use it when the AI picked the wrong survivor. |
| **Read full page** | Opens the whole page in the reader on the right. |
| **All N pairs** | A fold under the desk. A summary comes first: how many are waiting, merged, kept and settled, and how many of each kind of name. Then a page of rows, with **Show 50 more**. A waiting row takes you to its pair. |
| **Done** | Back to the lanes, on the Review button. Nothing is lost by leaving: a pair you did not decide is still waiting. |

**When pairs share pages, the desk offers them as a family.** The title says *Family of 8 pages*, and one sentence says how many pairs among them the AI really compared, because it is usually few: a match between two pages says nothing about a third.

1. **Press the page that stays.** Nothing is merged yet. Each row gives its links, its size and how many of the others the AI compared it with. **Read** opens a page in the reader. **Keep all N apart** is for different things that only look alike: it keeps every pair the AI matched there apart, with **Undo**.
2. **The others come up one at a time**, in the same side-by-side, those the AI said are the same first. Each page says what the AI knows about it and the page that stays, and only that: it compared them and said they are the same, it compared them and said they are not, it leaned towards the same but was not sure, its answer no longer applies (another model, older text, or the app asking differently), or *"The AI never compared these two pages"*, with the page it was matched with named. The button reads **Merge `<page>` into `<stays>`**, and each press does one merge, with the same wait as a pair. **Keep both** keeps that one page apart. **Next** and **Previous** record nothing. You watch the kept page grow in its pane. **Choose again** and **Keep this one instead** work until your first decision. **All N pages** lists them all, grouped by what the AI knows, and takes you to any of them.
3. **Stop whenever you like.** **Done** after a decision shows the summary: what stayed, how its links and text grew, any page merged without an AI comparison, and what you kept or did not decide. **Go back to them** returns to the walk. **Done** again goes to the lanes; press **Review** and other decisions come first, and **Next** reaches the family you left with your choice remembered, on this computer, reloads included. After a reload it shows what is left of the walk.
4. **What is left comes back smaller.** Pages that still match one another are offered with **Review those N**: a smaller family, or an ordinary pair if there are two. If they fall into several groups the button says **Review the first N** and the rest follow. A walk with pages still waiting stays in the list, and the screen says so.

A pair that shares no page with another keeps the plain desk.

**What the desk tells you, and what it no longer does.** The grey fact is the app's own reading of the two names: *Spelling variant*, *Version numbers differ* or *Different names*. Next to it is the AI's reason, quoted as the AI's. The old high / medium / low badge is gone from the screen, because it was the model's opinion of itself and was measured wrong. It still decides the order (the ones the AI was surest of come first) and the batch rule below, so the first pairs are not proof of anything. Read them.

**Why Merge waits.** The comparison is always there, so there is no separate Preview to press. Merge opens when the comparison **for this pair, this way round,** has loaded **and** at least half of **each** page has been on screen for half a second. On a phone, where two stacked pages may not fit, they can be seen one after the other. Scrolled out of sight, the time does not run, and the line under the buttons says so:

| Line under the buttons | Why Merge is shut | What to do |
|---|---|---|
| *Merge opens once you have had both pages on screen.* | One page has not been in view | Scroll to it |
| *Move the pointer off Merge and back to press it.* | The pointer was already resting on Merge when this pair arrived | Move it off and back |
| *Merge opens in a moment, so both pages can be read.* | By touch, the wait is two seconds | Read |

To stop a rhythm of pressing the same spot, the desk has **no keyboard shortcut for either choice**, and there must never be one; after you decide, focus goes to the pair's title rather than to a button, so holding Enter does nothing; a pointer left on Merge cannot press the next pair; and neither choice is the violet button, so the page does not lean toward deleting. If you moved the pointer to read, as most people do, you meet none of this. Half a second alone did not hold: 56 clicks on one spot in 6 seconds merged 4 pages nobody had read.

**If a page changes while you are reading it** (in Obsidian, or an agent's write), the server refuses the merge and writes nothing. The desk says *"This page changed since you compared it. The comparison has been refreshed."*, shows the new text, and Merge waits its half second again. A merge also rewrites links across the domain, so the next pair's comparison is always read after it, never before.

**How far through the domain you are.** The *Compare pages for duplicates* row says where you stand, and it is there even when nothing was found:

| What you see | What it means | What to do |
|---|---|---|
| *500 of 36,333 pairs compared* | This computer has answers for those 500 | **Compare the next 500**, when you have dealt with the pairs in Your decision, or **Compare all 35,833** to finish in one go |
| *All 943 pairs compared* | Nothing left to send | Work through what is listed |
| *No pairs compared yet* | No run on this computer | **Compare the next N** |
| *No two page names look alike* | There is nothing to compare | Nothing |
| *Working out the cost…* | The pass over every page name is running; on a large domain that takes about 15 seconds | Carry on: everything else still works |
| *About 500 of 36,333 pairs compared* | The last count, while the true figures are on their way (after a merge, or when you first open a domain) | Carry on: the buttons already work |
| *20 pairs could not be compared because the AI call failed. They will be tried again next time.* | Part of the run failed | **Compare the next** tries them again |

Pairs found by earlier runs and not yet decided come back into Possible duplicates at no cost.

**Compare all remaining.** Beside **Compare the next N**, once a run has been made and more is left than one run sends, **Compare all N ≈ $x** does the rest as one job. Press it and a question opens under the row with the whole cost: how many pairs, about how many tokens, about how many dollars, and about how long.

- **It may go over your limit for one run.** That limit is about one press of Compare the next, and the question shows you the total, so one yes can be larger than it, and it says so when it is. In exchange, **it stops by itself at 120% of what you confirmed**.
- **How honest the figures are.** They are priced on your model. If that model is unavailable the app may answer on a newer one that costs more: the question says so, the job counts what is really billed, and the stop is in real dollars, so a dearer model stops it sooner. A time is only given where it has been measured, which today is Gemini 2.5 Flash Lite; on any other model the question says the time is not known. A free or unpriced model is confirmed in tokens, with no invented price.

While it runs, the row shows where it is, and you can go on working: review pairs, merge, leave the page or the domain.

| What you see on the row | What it means | What to do |
|---|---|---|
| *Comparing 4,600 of 36,333…* and, under it, *$0.21 spent · 12 new pairs found so far · about 1 hour 20 minutes left* | It is running. The job is on the server, so it carries on if you leave. Found pairs reach Possible duplicates as they land | **Pause**, or nothing |
| *Paused at 4,600 of 36,333. $0.21 spent.* | You paused it, and no more calls are made | **Resume** carries on, on the amount you already confirmed. **Stop** closes it |
| *Paused when The Curator closed, at 4,600 of 36,333.* | The app closed or restarted. The spend can read one call low. Nothing starts spending by itself, ever | **Resume** or **Stop** |
| *Paused at …*, with *Gemini says this account is out of credits…* under it | The provider refused for lack of credits (HTTP 402, or its own words for it). It pauses on the first refusal, and says whether it had compared anything before that. Whatever it compared is saved | Add credits with your provider, then **Resume** |
| *Stopped at the limit: it had spent $2.00 and would have passed $2.00, 120% of the $1.67 you confirmed.* | The stop did its job, before the call that would have passed it. Answers so far are saved | Press **Compare all** again: it shows what is left and asks you to confirm a new amount |
| *A comparison is already running in "research"…* | One job at a time, across all your domains: two would share one provider's rate limit, and one person cannot watch two meters | Wait, or pause that one |
| *3 pairs to review*, with **Review**, on this row | Pairs were found while there was no Possible duplicates row to count them. A new row would have moved the page while you were reading it | **Review**, or wait: the row appears the next time the panel is read |

While it runs, **Compare the next** and **Forget all comparisons** are not offered in that domain. A read-only Shared Brain mirror does not offer Compare all. A question has to be on screen for a moment before it can be answered, so a double tap on the row cannot land on its yes. A scan started by an agent over the MCP runs in its own process and is not seen by the job: that can repeat some pairs, never harm data.

```mermaid
flowchart LR
    A[Compare all N] --> Q[The question:<br/>count, tokens, dollars, time]
    Q -- "yes" --> R[Running.<br/>Answers saved<br/>after each batch]
    R -- "Pause" --> P[Paused]
    R -- "out of credits, or<br/>3 failed batches running" --> P
    R -- "the app closed" --> P
    P -- "Resume, only by you" --> R
    P -- "Stop" --> E[Ordinary row]
    R -- "next call would pass<br/>120% of what you confirmed" --> S[Stopped: says why]
    S -- "a new question,<br/>a new amount" --> Q
    R -- "every pair answered" --> D[All N pairs compared]
```

```mermaid
flowchart LR
    A[Every possible pair<br/>on this domain] --> B{Answered already,<br/>same model,<br/>same two openings?}
    B -- "yes" --> C[Not sent again.<br/>A duplicate is listed<br/>again, free]
    B -- "no" --> D[Queued. The next 500<br/>go to the AI]
    D --> E[Answer saved after<br/>each batch of 20]
    E --> C
```

A pair is checked again when the opening of either page changes (the AI reads only the first 500 characters of each) or when you change the model. The counts and the Spelling variants row always cover every pair. If a batch fails, nothing is remembered for it, and its pairs stay in the "still to check" count. **Forget all comparisons**, in that row's fold, forgets this domain's answers so the next scan starts over and costs money again; pairs you skipped stay skipped, and nothing in your wiki changes.

The answers live in your app data folder, not in your wiki, so they do not travel through Sync: each computer keeps its own, and losing them costs a re-check, never any data.

**How careful it is, and how that depends on the model.** The scan asks how two pages relate (the same subject, a part of the other, a version of it, an overlap, or unrelated) and only "the same subject" counts. An earlier yes-or-no question produced about a thousand cards on one large domain, about half of them not duplicates by the reference below. Measured:

| Asked on 100 real pairs | Called the same | Not the same, by the reference | Missed, by the reference | Changed between two runs |
|---|---|---|---|---|
| **Now**, Gemini 2.5 Flash Lite | 19–25 | 4–6 | 9–17 | 20 of 100 |
| **Now**, Claude Haiku 5.5 | 32 | 6 | 4 | not measured |
| **Before** (a yes-or-no question), Flash Lite | 61–68 | 31–38 | 0 | 13 of 100 |

The reference is Claude Opus 5.5, which called 30 of the 100 the same. It is a stronger reader to compare against, not the truth, and this is one sample from one wiki.

In plain words: the scan is much more careful now, and it misses more as a result. Flash Lite misses more than Haiku and changes its mind more often, so a pair can appear on one run and not on another. If that matters on a domain, use **Change model** to choose a stronger model. Answers belong to the model that gave them, so after a change every pair is checked again by the new model, and pairs the old model found leave the list until it has. That costs money again, and **Check everything again** is not needed for it.

**What it does not catch.** A pair is only considered if the two page names share a word, look alike, are spelling variants, or one is the initials of the other. `car` and `automobile` are never compared. A page whose name has `| [ ] #`, starts with a dot, contains `..`, or has a space at either end is left out too, because it could not be linked or merged safely. The AI also sees only each page's opening, so two pages that open differently can be missed.

The gate is per pair and per direction. It closes whenever you move to another pair, press **Keep this one instead**, re-check or switch domains, so a comparison you looked at for one arrangement never authorises a different one. If a merge is refused (because something else is writing to that domain), the refusal appears on the line under the buttons, with **Try again**.

**One merge can resolve several pairs (v3.53.0).** The scan pairs up every candidate rather than grouping a family of pages into one cluster, so several versions of the same page produce several overlapping pairs — eight versions produce twenty-eight pairs, and each page appears in seven of them. When you merge one of those pairs, the page it deletes is a page other pairs still name, and those pairs are then **already resolved**: there is nothing left to decide and nothing left to merge.

So the desk steps over them. The line under the buttons says how many *"other pairs settled"*, and in **All N pairs** they read *settled by another merge*, which is deliberately different from **merged** (you merged it) and **kept both** (you decided that). Nobody decided this one, an earlier merge simply settled it. It is a free, local change to the list you already paid for: the scan is not re-run, and the pairs you have not reached are untouched.

The same thing happens when you use the batch **Merge N spelling variants** button, which is where you will see it most, and when a page disappears from outside the app (you delete it in Obsidian, or an agent merges it through the MCP bridge) while a scan is open on screen.

*Before v3.53.0 this was not reported at all: those pairs stayed on screen as ordinary cards, **Preview diff** failed with "Both pages must exist to preview a merge", and **Merge** stayed greyed out behind "Preview required before Merge" — with no way forward except paying for another scan.*

**There is also a batch option, for spelling variants only**: **Merge N spelling variants**. A pair qualifies only when the AI answered with high confidence **and** the names themselves are the same word spelled differently — `hand-off` and `handoff`, `e-mail` and `email`, `neural-network` and `neural-networks`. High confidence alone is not enough, because the AI has called pairs like `gemini` and `gemini-3.1-flash-lite` high confidence. Those pairs need your own reading at the review desk. The app checks this itself when the batch runs, and also refuses a pair whose page has changed since the AI read it. Before it runs, the confirm names what will happen: *"Combines each pair's bullet sections onto the kept page, retargets every `[[wikilink]]` across the domain…"*. Plurals ending in `-ies` (`ontology`, `ontologies`) do not count as spelling variants, so those go through the desk as well.

You can tune **Cost ceiling per scan** and **Maximum candidate pairs per scan** in **Settings › AI model & keys › Spending limits** (Pro; with Pro off the tab says both values in a sentence). The defaults are 200,000 tokens and 500 pairs (the ceiling was 50,000 through v3.72.0). They set the size of **one run**, not how large a domain they suit: a 946-page domain measured 3,918 possible pairs and a 3,407-page one 36,333, so a large domain takes many runs, and every run moves forward. A scan estimates its cost first and refuses to start — before you can click Scan — when the estimate is over the ceiling.

For the full guide, see [ai-health.md](ai-health.md).

### Persistent dismissals (v2.5.1+)

Not every flagged issue is a real problem. Two pages you intentionally keep separate, an orphan you're planning to develop later, a draft with a deliberately broken link — before v2.5.1, clicking Skip just hid the issue until the next scan, and then you saw it again.

Now dismissals stick.

A **Leave as is** button appears on every row only you can judge (pages nothing links to, broken links with no target), and **Keep both** does the same job at the review desk. Press it once and the issue stops appearing on future checks. Until the next **Check again** the row stays in place with **Undo**.

**Scan details** says how many issues are being filtered out, and **Left as is (N)** at the end of *Your decision* lists everything you've set aside, with **Bring back** on each row.

**Three actions you'll see, in order of permanence:**

| Button | Where | What it does |
|---|---|---|
| **Repair N** / **Merge N** | The rows the app can do | Performs the repair now. The issue is resolved. |
| **Leave as is** / **Keep both** | Rows only you can judge · the review desk | Marks the issue as not-a-problem. Won't surface on future checks. Reversible with **Bring back**. |
| **Cancel** | Inside a question under a row | Backs out without doing anything. The underlying issue stays flagged on future checks. Use **Leave as is** if you want it gone for good. |

**Dismissals sync between your computers.** They live inside the wiki folder (`<wiki>/.health-dismissed.jsonl`), so your existing GitHub sync carries them along. Skip a 70-pair semantic scan on your laptop, sync, and the same false positives stay skipped on your desktop.

**Stale dismissals self-clean.** If you later rename a page or delete one of the files involved in a dismissed pair, the corresponding record is silently removed on the next scan — no clutter accumulates.

---

## 18. Troubleshooting

### Reading an error message *(v3.99.2)*

Every error The Curator shows is a plain sentence: **what happened**, **whether anything was lost or charged** (only when it knows for sure), and **the one thing to do next**, naming a button on that screen. Under many messages there is a second, smaller grey line:

```
Technical detail (for support): 401 {"type":"error","error":{"type":"authentication_error",…}} (code: ai-key-rejected)
```

| Part | What to do with it |
|---|---|
| The technical text | Nothing, unless you ask for help: then copy the whole line into your message. The Curator removes the tokens and keys it recognises, and your home folder's name, before showing it |
| `(code: …)` | Search the **[error catalogue](errors.md)** for it: every code has a row saying what it means and what to do |

The messages people meet most often:

| You see | What it means | What to do | In the catalogue |
|---|---|---|---|
| *"GitHub rejected the token saved for Sync…"* | Sync's GitHub token expired or was deleted. Nothing was lost | Create a new token on GitHub, then **Replace token** on the Sync page (the panel opens under the message) | [`sync-token-rejected`](errors.md#sync) |
| *"GitHub didn't accept the access token for this Shared Brain…"* | The GitHub token a Shared Brain connection uses expired or was deleted | Create a new token on GitHub, then **Replace token** on that Shared Brain's page in Team's brain (This connection; the panel opens under the message). You stay the same member | [`github-token-rejected`](errors.md#shared-brain) |
| *"[Provider] didn't accept the API key saved in The Curator…"* | The AI provider refused your key. That request was not charged | **Settings › AI model & keys › Replace key** | [`ai-key-rejected`](errors.md#ai-providers-and-keys) |
| *"Your [provider] account has run out of credit…"* | The account has no credit left. That request was not charged | Add credit on the provider's website, or switch provider in **Settings › AI model & keys** | [`ai-no-credit`](errors.md#ai-providers-and-keys) |
| *"The Curator isn't responding…"* | The page cannot reach the app: it is restarting, was closed, or the computer slept | Wait a few seconds and try again; if it does not come back, quit The Curator and open it again | [`server-unreachable`](errors.md#the-curator-itself) |
| *"The Curator was updated, but the previous version is still running…"* | The update is on disk, but the old version is still the one running | Quit The Curator and open it again | [`server-outdated`](errors.md#the-curator-itself) |

A message with **no code** was written for that one situation and explains itself (for example an ingest refused with *"Nothing was sent to the AI and nothing was charged"*, below). If a message keeps coming back, **Settings › General › Run system check**, then send the technical detail line to support.

### Mac app

**macOS refuses to open it — *"Apple could not verify 'The Curator' is free of malware"***

Expected on this preview: the app carries no Apple developer identity yet and is not
notarised. Allow it once — **System Settings → Privacy & Security**, scroll to **Security**,
**Open Anyway** next to the message about The Curator, then confirm. It opens normally from
then on, and **it does not recur on later updates**, because the app fetches those itself and
macOS only flags files a browser downloaded. Full steps and the Ventura/Sonoma variant are in
[§3](#the-mac-app-macos-only). Nothing about this is specific to your machine and nothing is
broken.

**If instead it says *"is damaged and can't be opened"*** with no Open Anyway button at all,
that is a different and older fault — builds up to `v3.30.0` shipped a broken signature.
Download `v3.31.0` or later.

**The app opens completely empty — no domains, no wiki**

That is the expected first-launch state, not a fault. The app never goes looking for a
wiki you already have; it starts empty and waits for you to say where yours is. Go to
**Settings › Knowledge folder** and point it at your existing `domains/` folder — everything
appears at once. [§3b](#moving-an-existing-wiki-into-the-app) has the three-step path.

**"The Curator is already running" when I open it**

One copy at a time, on purpose. The existing window is brought forward — check your other
Spaces or click the Dock icon. Note that closing the window with `⌘W` or the red button
only **hides** it; the app is still running. To actually stop it, quit with `⌘Q`.

**Claude Desktop can't see the MCP tools after setting up from the app**

The most likely cause is **App Translocation**: macOS runs an unsigned app that is still
sitting where it was downloaded from a randomised read-only location, and from there the
app cannot write the small launcher that Claude Desktop needs to start the bridge. The fix
is the ordinary one — **drag The Curator into `/Applications`** (the `.dmg` includes a
shortcut for exactly this), then quit and reopen it, then re-run the setup
(**Settings › Agents → Fix**, or **Projects → Connect an agent harness**). Running the app straight out of `~/Downloads` has the same
problem, for the same reason.

**I turned on the menu bar icon and nothing appeared**

Three separate things can swallow a new menu bar icon on a modern Mac, and macOS gives the app
no way to find out which one happened — so it cannot tell you. Check all three: it may be
**pushed off the edge** behind the notch (quit some other menu bar apps and look again), a
**menu bar organiser** such as Bartender or Ice may have filed it into a hidden section, or the
**menu bar items permission** in System Settings → Privacy & Security may be withholding it.
[§6b](#if-the-icon-does-not-appear) has the same list with what to do about each.

**I chose "On, hide the Dock icon" and the Dock icon is still there**

That is current behaviour, not a fault. The setting is remembered, and the app deliberately
does the safe half of it — menu bar icon on, Dock icon left alone — because the macOS call that
hides the Dock icon has a return path that is reported broken and could not be tested. See
[§6b](#what-is-not-finished-and-what-has-never-been-seen).

**Personal Sync fails in the app with a git error**

Personal Sync uses `git`, and the app does not bundle one. On a Mac that has never had
developer tools installed there may not be one. Run `xcode-select --install` in Terminal
once, then try Sync again. The **Git** row in System check does not warn you about this in
the app — see [§16 → System check](#system-check).

**Updates in the app**

The Mac app installs its own updates — **Settings → General → Check for updates**, or the
**The Curator → Check for Updates…** menu item. It downloads the new version, checks it, and
restarts into it, with **no security warning to click through**. Nothing of yours is touched.
[§16 → Version and updates](#version-and-updates) has the whole flow.

If the update fails, it says why in plain language and the copy you are running keeps working
— the new version is never put in place until every check on it has passed. The
[Releases page](https://github.com/talirezun/the-curator/releases) stays available as a manual
route if you would rather use it.

### Everything else

**A red banner says "The Curator can't read its settings file" (or "its Shared Brain connections file")** *(v4.1.2)*

A settings file is damaged: it is not valid JSON (often a hand edit with a missing comma), has the wrong shape, or this computer did not let the app open it. Before v4.1.2 the app treated such a file as empty and the next save erased everything in it. Now it never saves over it: every change is refused (*"…could not be read, so nothing was saved…"*) and a byte-for-byte copy is kept beside it in The Curator's data folder, named `<file>.unreadable-<12 letters and digits>`. The banner stays until the file can be read.

| File | What it holds | Start fresh forgets |
|---|---|---|
| `.curator-config.json` (settings file) | Your API keys, where your knowledge folder is, your other choices | All of those: set your keys again, and point Settings › Knowledge folder at your folder again. The folder itself and its pages are not touched |
| `.sharedbrain-config.json` (Shared Brain connections file) | Your Shared Brain connections and their tokens | Every connection: join each Shared Brain again. Your wiki pages and mirror domains are not touched |

Two ways out: **fix the file by hand** (open it in a text editor and correct the JSON; the banner clears when you come back to the window), or press **Start fresh** on the banner and confirm. Start fresh moves the damaged file aside (the kept copy stays) and the next save starts a new, empty one. If the banner says the app *can't open* the file, there is no Start fresh: check the file's permissions in The Curator's data folder, then quit The Curator and open it again. **System check** shows the same state in its settings-files row. In the browser install the data folder is the `the-curator` folder; for the apps see [mac-app.md](mac-app.md) and [windows-app.md](windows-app.md).

**"command not found: node" when I type `node src/server.js`**

Node.js is not installed, or the terminal can't find it. Download it from [nodejs.org](https://nodejs.org) (LTS version), install it, then close and reopen your terminal.

**"No LLM API key found" error when starting the server**

No API key is configured. Open the app in your browser and use **Settings › AI model & keys → Add key → Save** (the Getting started panel links you straight there). If you prefer to use a file, check that `.env` exists in the `the-curator` folder with `GEMINI_API_KEY=your_key_here`.

**The server starts but `http://localhost:3333` shows "This site can't be reached"**

The server stopped or crashed. Go back to your terminal and run `node src/server.js` again.

**The app animates when I switch sections, and I don't want motion**

The Curator honours your operating system's **Reduce motion** setting. Turn it on (macOS: System Settings -> Accessibility -> Display -> Reduce motion) and every animation in the app stops: the section-change transition and the wizard panels. The progress ring is the one deliberate exception -- it stops rotating, but keeps a slow fade so you can still tell that a long job is running rather than stuck.

Chat's streamed text was never an animation and is unaffected: words appear as the model writes them, and there is no blinking cursor or typing effect to switch off.

You do not need to restart the app; the change applies as soon as you switch the setting.

**The interface looks completely different / I want the old one back**

That's the redesign — it became the primary interface in v3.9.0. Nothing was migrated and nothing moved on disk: same domains, same wiki, same settings, same folder. [§7](#7-finding-your-way-around) has a table mapping every old tab to where it is now.

The old interface itself is gone as of v3.41.0 — see [§7](#the-previous-interface-is-gone-as-of-v3410). There is no fallback to switch to any more; learning the rail is the only path forward.

**The app opens to a blank page, or a panel says "could not finish loading"**

Rare, but it can happen after an update if a file didn't download completely. Instead of an empty window you'll get a panel headed **"The Curator could not finish loading"**, with the technical error at the bottom.

**Your knowledge is not affected.** Every wiki page is a plain markdown file on your disk; a startup failure in the browser interface cannot touch them, and you can open your domains folder in Obsidian or a text editor while the app is broken.

Reload the page first — a partly-downloaded file usually fixes itself. If that keeps happening, quit The Curator and open it again — the server restarts and re-serves the app files (browser install: right-click the Dock icon → **Quit**; Mac app: `⌘Q`). If it still fails, report the error shown at the bottom of the panel.

> **Through v3.40.0** this panel pointed you at the previous interface (`/old`) as a working fallback, because it was a completely separate set of files that would load even when the redesigned shell wouldn't. **v3.41.0 deleted that interface**, so the panel no longer offers it — sending a user to `/old` today would just redirect them back to `/`, the very page that failed to load, which is why that step was removed rather than left in place pointing at a loop.

**"Updates" says there's a new version but no install button appears**

Three different causes, and they look the same:

- **You are running the Mac app and no updater engine is attached** — an older build, or one whose shell failed to start its updater. Current builds show **Download and install**; if you only see *Open the download page*, that is the app telling you honestly that it cannot install this one for itself. Use the link.
- **Your local build is newer than the published one.** If you have pulled or committed ahead of `main`, no install button is offered on purpose — installing would run `git reset --hard origin/main` and discard your newer commit.
- **Something in the update itself failed** — a `git` or `npm` error, which the banner names. `cd` into the project folder and run `git pull && npm install` by hand to see the full message.

Otherwise **Settings → General → Check for updates** both checks and installs in either shell — in place from source in the browser install, and by replacing the application in the Mac app. Full explanation in [§16 → Version and updates](#version-and-updates).

**Claude says "returned no text content … usually transient — try again", and retrying never helps**

Update to v3.9.1 or later. This was a real bug, not a provider hiccup, and the error message was wrong about it being transient.

Claude can reply in several pieces, and one of them can be the model's own reasoning. The Curator was only ever reading the *first* piece — so if the model thought before answering, the app found no answer and reported one. Whether that happened depended on the model: it did not happen on the default `claude-haiku-4-5`, which is why most users never saw it, but it happened every time on `claude-sonnet-5` — the first model The Curator falls back to when your usual one is retired. In other words the failure was most likely to appear on the day the safety net was supposed to save you.

If you cannot update yet, switching the active provider to Gemini in **Settings › AI model & keys** is a working stopgap.

**Ingest spins for a very long time then fails**

- Check your internet connection (the app needs to reach Google's API)
- Check that your Gemini API key is valid at [aistudio.google.com](https://aistudio.google.com)
- Try a smaller file first (under 50 pages) to confirm the setup works

**PDF text comes out garbled or empty**

The PDF is scanned (an image of a page, not real text). Copy the text manually and save it as a `.txt` file instead.

**Pages are not showing up in Obsidian after an ingest**

Press `Cmd/Ctrl + R` in Obsidian to force a refresh, or close and reopen the vault. Obsidian does not always detect new files automatically.

**The ingest finished but there is no page for something the source was about**

See [*Why didn't the ingest create a page for X?*](#why-didnt-the-ingest-create-a-page-for-x) in §8: check the ingest's report (also in `wiki/log.md`), look for the page under a similar name or in the other folder, run Wiki health, then re-ingest or ask your agent to create it. Chat cannot tell you why — it never sees how an ingest ran.

**An ingest is refused with "Nothing was sent to the AI and nothing was charged"**

Before its first AI call, an ingest checks that it can save what it will be paid for. A wiki built elsewhere (Obsidian, Logseq, a plain folder) sometimes has a file where The Curator needs a folder (`wiki/entities`, `wiki/concepts`, `wiki/summaries`), a folder or a symbolic link where it keeps a file (`wiki/log.md`, `wiki/index.md`, the source's summary page), or a read-only folder. The message names the path and what to change; fix it and ingest again. A **missing** `log.md`, `index.md` or page folder is not a problem: the ingest creates it. (Before this check, a domain without `log.md` failed at the very last step, after the AI calls.)

If something changes under a running ingest (a sync, another app) and one page cannot be saved, the report names that page and every other page is still written. If `log.md` cannot be updated at the end, the report says so and the pages stay saved.

**"The Curator could not start" dialog appears when clicking the Dock icon**

*(Browser install, macOS Dock launcher. The Mac app does not use this launcher and cannot produce this dialog.)*

Check the log for the exact error:
```bash
cat "$HOME/Library/Logs/The Curator/curator.log"

# If the app never started at all, nothing could write that file yet —
# check the launcher's raw output instead:
cat /tmp/the-curator.log
```

The most common cause is `nohup: node: No such file or directory` — this means Node.js was upgraded or its path changed since the app was built. Rebuild the app to pick up the current path:
```bash
cd ~/the-curator
bash scripts/build-app.sh
```

Then click the Dock icon again. If the log shows a different error (e.g. a missing API key), open `http://localhost:3333` manually and the Getting started panel will point you at the fix.

**"Port 3333 is already in use" error**

*(Browser install only — the Mac app picks a free address for itself each launch and cannot hit this.)*

Another process is using port 3333. Either close that process or change the port in your `.env` file:
```
PORT=4000
```
Then restart the server and go to `http://localhost:4000` instead.

**I closed the terminal — the app stopped working**

*(Browser install only. The Mac app has no terminal behind it.)*

If you are running the server manually from Terminal, the server stops when the terminal closes. To restart: open a new terminal, navigate to the project folder (`cd the-curator`), and run `node src/server.js`. If you use the Dock app instead, this is handled automatically — just double-click The Curator icon to relaunch.

**`429 RESOURCE_EXHAUSTED` or `Rate limit exceeded` errors during ingest**

You are on Gemini's free tier and have hit a daily/per-minute quota — see [§19](#19-api-keys-cost--free-tier). The fix is either to wait (limits reset), batch your ingests across days, or enable billing in [Google AI Studio](https://aistudio.google.com/app/apikey) so you move to the paid tier (still extremely cheap — typically €1–€10/month).

---

## 19. API keys, cost & free tier

> **Read this section before you commit to using The Curator at scale.** It is the single most common source of frustration for new users.

The Curator is **free software**. The only thing that costs money is the AI provider you call for the features that actually invoke an LLM. There are three providers you can plug in — Gemini, Claude, or OpenRouter — and a clear split between which features use tokens and which don't.

The cost figures throughout this section are for **Gemini and Claude**, the two providers these numbers were originally measured across, and ingest is where nearly all the money goes. **OpenRouter can now build your wiki too**, and its pinned default is cheaper than either column here — roughly a third of the cheapest Gemini option on input. All three of its models sit below the cheap end of this section's range, and one of them is free, so treating these figures as an upper bound for OpenRouter is safe. Its own caveats — a daily request cap and shared-pool availability on free models, and what happens when an account goes into arrears — are in [§16b → OpenRouter](#openrouter--one-key-two-lanes-and-a-model-list-you-refresh).

### Which features use tokens

| ✅ Uses tokens (paid) | ❌ Free / local-only |
|---|---|
| **Ingest** — by far the biggest consumer | **Reading wiki pages** (the reader overlay, the PAGES list) |
| **Chat** — every message + reply | **Domain management** (create / rename / delete) |
| **Wiki health — ✨ Ask AI on broken links** (Phase 1) | **GitHub Sync** (Back up now / Push only / Pull only) |
| **Wiki health — ✨ Ask AI on orphan pages** (Phase 2) | **Wiki health structural scan** + deterministic fixes (folder-prefix, hyphen variants, cross-folder dedup, missing backlinks) |
| **Wiki health — Semantic duplicate scan** (Phase 3, opt-in & cost-gated) | **Settings**, **API key management**, **updates** |
| **Save to wiki** (Compile to Wiki until v4.5.0) — turning a conversation into wiki pages (opt-in & cost-gated since v3.27.0) | **All three cost estimates** — batch ingest, semantic-dupe scan and Save to wiki. Each is computed locally with no AI call and no network request |
| | **My Curator MCP server** (local bridge — free; the *frontier model* you connect to it bills you separately on its own plan) |
| | **Projects** and the **menu bar icon** — both read plain files on your own disk. No AI call, no network request, no cost |

So when you see a bill, the dominant line item is **ingest**. Chat, Compile and Health Ask-AI are negligible by comparison; everything else is genuinely free.

**Three of those paid actions ask before they spend**, and none of the three costs anything to ask: batch ingest quotes a cost before the queue starts, the semantic-duplicate scan quotes one before it scans, and — since v3.27.0 — [Save to wiki quotes one before it saves](#what-it-costs-before-it-costs-it-v3270). Single-file ingest and chat do not: they are the two you invoke deliberately and repeatedly, and a dialog on every message would be noise. Chat instead says a typical price, as a range, in [the quiet line](#the-quiet-line-under-the-composer) before you send, and the real cost on every answer.

### Provider comparison

| | **Google Gemini 2.5 Flash Lite** | **Anthropic Claude Haiku 4.5** |
|---|---|---|
| Default in The Curator | ✅ Yes (overall default) | ✅ Yes (the Anthropic default) |
| Free tier | 15 RPM · 1,000 RPD · 250k TPM | ❌ No free tier |
| Paid input price | **$0.10 / 1M tokens** | $1.00 / 1M tokens |
| Paid output price | **$0.40 / 1M tokens** | $5.00 / 1M tokens |
| Context window | **1,048,576 tokens (~1M)** | 200,000 tokens |
| Cost vs Gemini | 1× | ~10× more expensive |
| Where to get a key | [aistudio.google.com](https://aistudio.google.com/app/apikey) | [console.anthropic.com](https://console.anthropic.com/) |

> Gemini has a free tier *and* the cheapest paid tier *and* the largest context window. That is why it is the default. Claude Haiku 4.5 is the right choice if you specifically want Anthropic — for example because you already have a corporate Anthropic account, or you prefer Anthropic's privacy stance — but expect a roughly 10× higher bill for the same workload.

> **OpenRouter is absent from this comparison because it was not measured the same way, not because it cannot do the work.** It **can** run ingest as of this release, and its pinned default (`upstage/solar-pro4`, $0.03/$0.12 per 1M tokens) is cheaper on both axes than either column above. What is missing is a like-for-like end-to-end cost run of the kind the two columns are built from, so putting a third column here would be comparing a measured figure against an estimate. Its per-model prices, coverage and free-tier caveats are in [§16b → OpenRouter](#openrouter--one-key-two-lanes-and-a-model-list-you-refresh).

> ⚠️ **Every number on this page assumes the defaults.** These two models are the cheapest on their provider, and you can now choose a different one ([§16b](#16b-choosing-your-ai-model)). Across the fourteen Gemini and Anthropic models the span is roughly **50× on input and 62× on output**, so picking a stronger model rescales every figure below it. (Most OpenRouter models sit below the cheap end of that span; `moonshotai/kimi-k2-0905` at $0.60 / $2.50 is the exception and sits inside it.) Two extras the headline price doesn't show: a model marked **thinks** bills invisible reasoning at the output rate, and the newest Anthropic models count about **1.33× more input tokens** for the same text. If you change your Settings model, treat the tables below as a baseline to multiply, not as your bill.

### What the Gemini free tier actually gives you

After the [December 2025 quota changes](https://ai.google.dev/gemini-api/docs/rate-limits), free-tier Gemini 2.5 Flash Lite is limited to:

- **15 requests per minute (RPM)**
- **1,000 requests per day (RPD)** — resets at midnight Pacific Time
- **250,000 tokens per minute (TPM)**

In Curator terms:

- A single small-article ingest = ~1–4 LLM calls. So you can ingest **10 small articles per minute** before hitting RPM, or **maybe 200–400 articles per day** before hitting RPD.
- A single book ingest can be 50–100 calls (multi-phase). The free tier will likely **fail mid-book** with `429 RESOURCE_EXHAUSTED`. In our testing, a 100-page PDF reliably exhausted the free-tier daily quota in one go.
- Chat usage adds ~1 call per message.

**TL;DR for free tier:** fine for trying the app and ingesting a few articles; not viable for serious or batch use. **Enable billing.**

### What pay-as-you-go actually costs (real numbers)

**Author's own usage** (Tali, project creator) for one month of heavy use on Gemini Flash Lite:

- **~50 articles** ingested (each ≥10 pages)
- Daily chat usage on top
- **Total bill: ~€5**

That averages out to **~€0.10 per article** — including the wiki growing larger over time (which makes each ingest call read more existing context). Most casual users will pay closer to €1–€3/month.

**Estimated cost on Anthropic Haiku 4.5** for the same workload:

- ~10× input cost · ~12.5× output cost
- Realistic monthly bill: **€40–€60**

### Per-ingest math (back-of-envelope)

For a typical 10-page article on a small or fresh domain:

| | Gemini 2.5 Flash Lite | Claude Haiku 4.5 |
|---|---|---|
| Input tokens (article + existing entity/concept page names) | ~10k | ~10k |
| Output tokens (5–15 wiki pages, frontmatter, links) | ~5k | ~5k |
| Cost per ingest | **~$0.003** (≈€0.003) | **~$0.035** (≈€0.03) |
| Cost per 100 ingests | ~$0.30 | ~$3.50 |

**The index page (`index.md`) is sent to the AI on the planning step** — since v3.83.0 only up to 150,000 characters of it. Under that size (every wiki except a very large one) it goes exactly as it always did, character for character. Over it, the AI is sent every section heading plus the rows for the pages most related to the source you are ingesting, with one line saying how many rows were left out; the full list of page names is still sent, so linking is not affected. Nothing is reported in the ingest result when this happens, because nothing the AI wrote is dropped. The cap exists because a *complete* index on a very large wiki would not fit in the AI's reading window. *Background:* in v3.0.16 an earlier attempt to remove it was tried and then reverted before release once live testing showed prompt caching (below) delivered roughly twice the saving with none of the open questions, so it wasn't worth the trade-off. If you're comparing notes with an earlier description of this release, that removal is not what shipped. This table's numbers are unaffected by v3.0.16 for that reason.

**A related, separate safety net:** on a genuinely huge domain (thousands of pages in one folder), the list of existing page names sent to the AI is capped to the most relevant ones so the request never overflows what the AI can read — this is a rare safety net, not something that fires on a normal-sized wiki, and it will show up as the *"This domain has grown large enough that the AI request had to be trimmed…"* note in §8's ingest-report reference below if it ever does.

**Prompt caching (Anthropic only) — this is where v3.0.16's real cost saving comes from.** For a multi-page document that needs two or more AI calls (a "multi-phase" ingest — see [§8](#8-ingest-a-source)), the batch requests are now ordered so their shared instructions form a stable block, and Claude reuses a cached copy of that block across calls instead of paying full price on every one — the content sent is identical either way, just reordered. Measured live across several ingests: roughly **50–70% less input-token cost** on the calls that could reuse the cache (the exact number depends on how many batches share it), and **-30.3%** on the total ingest cost for a typical multi-batch document. A short, single-call ingest gets no caching benefit — there's nothing to reuse it against. Gemini needs no such feature: it caches automatically and the saving already shows up in Google's own reported price. This table's numbers assume no caching (the worst case, and still accurate for a short article); the small per-call overhead from the LLM-not-found fallback chain (v2.4.0+) is also ignored.

### Practical guidance

1. **Start on Gemini free tier** to make sure the app is right for you (1–5 ingests, browse the wiki, try Chat).
2. **As soon as you want to ingest a batch or a book, enable billing in Google AI Studio.** No credit card = no scaling. The bill will almost always be under €10/month for personal use.
3. **Use Claude Haiku 4.5 only if you specifically need Anthropic.** It is 10× the price for ~equivalent quality on this workload.
4. **Set an AI Studio budget alert** on your Google Cloud project (e.g. €20/month) so you can't be surprised.
5. **Don't worry about chat cost** — it's a fraction of ingest cost. Multi-turn conversations on a 2,000-page wiki cost cents.

### What about MCP / Health / semantic dupe scans?

- **My Curator MCP** runs entirely on your machine and **costs you nothing** in API fees — it's just a local bridge to your wiki files (reading and, since v2.5.2, writing) and never calls an AI model itself. The frontier model you connect *to* it (Claude Desktop, etc.) bills you separately on its own plan.
- The **Wiki health** structural scan is local and **free**.
- **Wiki health Phase 1 / 2 (✨ Ask AI)** uses your configured provider; ~$0.0001–0.0005 per click. Trivial.
- **Wiki health Phase 3 (semantic dupe scan)** is **opt-in and cost-gated**. A 500-pair scan on Gemini Flash Lite costs ~$0.03; a confirm card shows the estimate before you run it. See [docs/ai-health.md](ai-health.md).

---

## 20. Install with a coding agent

Don't want to run a single terminal command? If you already have a CLI-aware AI coding agent — **Claude Code**, **Cursor**, **Augment**, **Cline**, **Aider**, **GitHub Copilot CLI**, or any other agent that can run shell commands — paste the prompt below into the agent and let it do the install for you.

This is the **easiest way to install on Linux**, where the one-line installers don't apply. **On Windows you may not need an agent at all:** the [one-line installer](#windows-one-line-installer) is a single paste into PowerShell. If you prefer an agent, give it this instead:

```
Please install "The Curator" on this Windows PC for me. Open Windows PowerShell (not cmd) and run exactly this one command, then wait for it to finish (2 to 5 minutes):

irm https://raw.githubusercontent.com/talirezun/the-curator/main/install.ps1 | iex

It installs everything itself (its own Node.js and git, no admin rights) and opens the app in the browser. Do not install Node.js or git separately. Do not ask me for my API key — I will paste it into the app's Settings myself. Afterwards tell me where it was installed and which two icons were created.
```

For Linux and macOS, use the prompt below.

### Copy-paste prompt

```
Please install "The Curator" on this machine for me.

Project: https://github.com/talirezun/the-curator
User Guide: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md

Steps:
1. Verify git and Node.js are installed (the current Node LTS recommended, 18 is the minimum); if not, install them (Homebrew on macOS, system package manager on Linux).
2. git clone https://github.com/talirezun/the-curator.git into the user's home directory.
3. cd the-curator && npm install
4. On macOS: bash scripts/build-app.sh to build "The Curator.app", then move/copy it to /Applications and remind me to drag it from Finder into my Dock.
5. On Linux: skip the .app build; explain how to start the server (`CURATOR_NO_OPEN=1 npm start`, stopped with Ctrl+C) and remind me to open http://localhost:3333.
6. Open the URL once the server is running so I can complete the in-app setup (API key + first domain).
7. Tell me what to do if I want to enable GitHub sync (point me to docs/sync.md).

Do not edit any files outside ~/the-curator. Do not commit anything to my git config. Do not ask me for my API key — I will paste it into the app's Settings myself. After the install finishes, summarise what you did in 5 bullet points.
```

### What you should know

- Most agents will ask before running `npm install` and before launching the server. Approve those — they're the install.
- If the agent doesn't have permission to install Node.js system-wide, it will tell you. On Linux, `sudo apt install nodejs npm` (or your distro's equivalent) is enough.
- After the install, the **Getting started** panel in the browser walks you through the rest. It asks which path you are setting up first; the second-brain path is API key, first domain, first ingest. The agent should not need to touch any of that.
- The agent doesn't replace this guide — when you want to understand what the app actually does, [§4 (API keys)](#4-get-your-api-key-gemini-claude-or-openrouter), [§13 (three ways to talk to your knowledge)](#13-three-ways-to-talk-to-your-knowledge-chat--obsidian--mcp), and [§19 (cost)](#19-api-keys-cost--free-tier) are the most important sections.

### Updating with a coding agent

On a Mac, the Settings → Update button is `git pull && npm install && bash scripts/build-app.sh`. Any coding agent can do the equivalent on any platform:

```
Please update The Curator at ~/the-curator: cd into it, run `git pull && npm install`,
and on macOS also run `bash scripts/build-app.sh`. Then restart the server.
(On Windows with the one-line installer, just run the one-line install command again.)
```

---

## 21. Further reading

| | |
|-|-|
| 📖 [Knowledge Immortality (essay)](../research/articles/knowledge-immortality-second-brain.md) | The why — what a second brain is, why markdown matters, and a section-by-section walkthrough of every part of the app |
| 🔌 [My Curator MCP Guide](mcp-user-guide.md) | Connect the wiki to Claude Desktop / VS Code / LM Studio for frontier-model research |
| 🧹 [AI Wiki Health Guide](ai-health.md) | Phase 1 / 2 / 3 details: broken-link rescue, orphan rescue, semantic duplicate detection — what data leaves your machine and what each call costs |
| 🧠 [Working state](working-state.md) | Carrying build context between sessions, agents, models and machines — the full reference behind [§13b](#13b-working-state--carrying-context-between-sessions) |
| 🩺 [System Check](system-check.md) | Settings → General → System check — confirm the app setup is correct + an optional AI connection test |
| 🔁 [Sync Guide](sync.md) | The full GitHub sync workflow — including team-shared brains and conflict recovery |
| 📁 [Domains](domains.md) | The full reference — managing domains, the CLAUDE.md schema, how domains relate to each other (siloed by default), custom templates for specialised topics |
| 🔄 [Model Lifecycle](model-lifecycle.md) | What happens when a provider retires a model — fallback chain explained, plus the full measured catalogue behind [§16b](#16b-choosing-your-ai-model) |
| 🍎 [The Mac app](mac-app.md) | Installing, launching and running the packaged macOS application, including the optional menu bar icon |
| 📊 [Menu bar widget — the design pass](roadmap-menubar-widget.md#0a-status--what-shipped-what-deviated-what-is-still-a-plan) | Why the menu bar icon is shaped the way it is, what shipped, and the parts that were designed and not built (for developers) |
| 🧭 [Mac app decisions](desktop-app-decisions.md) | Every decision behind the Mac app, with its reasoning and whether code exists for it yet |
| 🛠 [API Reference](api-reference.md) | REST API endpoints (for developers) |
| 🏗 [Architecture](architecture.md) | System design (for developers) |
| ⚙ [Ingestion Pipeline](ingestion-pipeline.md) | The deep dive on the most critical code path — every safeguard, every failure mode, the quality contract, Mermaid diagrams (for developers) |
